#!/usr/bin/env node
// work-order — the owner's page for the active milestone: which issues are ready, which can run side by side, and
// the command each starts with (F-07, dev/features/work-order.md). Written to the owner's temp dir, never published.
//
//   node ci/work-order.mjs [root] [--out <file>]     write the page, print its path
//   ... --watch [--every <seconds>]                   then rewrite it every 60 s (15 at least); an open tab reloads itself
//   ... --serve [--port <n>]                          --watch, and print http://127.0.0.1:<port>/ to click (#183)
//
// collect(root, gh) reads the settings, the milestone and GitHub into a model; render(model) makes the page. It reads
// GitHub as status does, and its Next section is status's own plan from that read (F-17 §10): `status.mjs --plan`.
// `gh` is a function (args) -> stdout, so a test answers from fixtures. Zero dependencies (D-004).

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentRow, today as localToday, zone } from './checks/lib/clock.mjs';
import { hasPlaceholder } from './checks/lib/frontmatter.mjs';
import { escapeShown } from './checks/lib/html.mjs';
import { designation } from './checks/lib/issue-body.mjs';
import { readGitHub, REASONS } from './checks/lib/github-state.mjs';
import { trustedEnvAt } from './checks/lib/manifest.mjs';
import { plain } from './checks/lib/markdown.mjs';
import { contents, marker, owing, readableItems, readMilestoneModel, readMilestones } from './checks/lib/milestones.mjs';
import { escapeControl, excerpt } from './checks/lib/report.mjs';
import { readReviews } from './checks/lib/spec-review.mjs';

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
// status, from this file's folder and never the project's, and how long it may take over a plan.
const STATUS = join(dirname(fileURLToPath(import.meta.url)), 'status.mjs');
const PLAN_MS = 60_000;

class Stop extends Error {}

export function settings(root) {
  const own = existsSync(join(root, 'dev', 'skill-configuration.md')) && !existsSync(join(root, '.slipway', 'manifest.json'));
  const file = own ? join('dev', 'skill-configuration.md') : 'AGENT.md';
  const repo = agentRow(root, 'Issue repo', 'Skill Configuration', file);
  if (!REPO.test(repo) || repo.split('/').some((s) => /^\.+$/.test(s))) throw new Stop('set Issue repo in AGENT.md (owner/name)');
  const product = agentRow(root, 'Product name', 'Skill Configuration', file);
  return { repo, product: product && !product.startsWith('<') ? product : null };
}

// `gh` for real: a fixed argument array, never a shell, found on a PATH without the repository's or node_modules'
// entries, run from outside the repository. GitHub answers a number it holds nothing for with data, that alias null
// and a NOT_FOUND error whose path names it, exit 1: that answer is used. Any other error, or a NOT_FOUND on an alias
// that has data, is not (#607).
const notFoundOnly = (r) => {
  const repo = r.data?.repository;
  return Boolean(repo) && r.errors?.length > 0 && r.errors.every((x) => x.type === 'NOT_FOUND' && Array.isArray(x.path) && x.path.length === 2 && x.path[0] === 'repository' && typeof x.path[1] === 'string' && Object.hasOwn(repo, x.path[1]) && repo[x.path[1]] === null);
};
export function realGh(root) {
  const env = trustedEnvAt(root);
  return (args) => {
    try {
      return execFileSync('gh', args, { cwd: tmpdir(), env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 });
    } catch (e) {
      try {
        const r = JSON.parse(e.stdout);
        if (notFoundOnly(r)) return e.stdout;
      } catch {}
      throw e;
    }
  };
}

export const statusOf = (i) => (i.state === 'CLOSED' ? (i.stateReason === 'NOT_PLANNED' || i.stateReason === 'DUPLICATE' ? 'dropped' : 'done') : 'open');
// A blocker read by issuesOrPulls: an issue as statusOf has it, a pull request by its state, nothing as unknown.
export const blockerOf = (x) => {
  if (x?.__typename === 'Issue') return statusOf(x);
  if (x?.__typename === 'PullRequest') return x.state === 'MERGED' ? 'pr-merged' : x.state === 'CLOSED' ? 'pr-closed' : 'pr-open';
  return 'unknown';
};
export const CLEARS = new Set(['done', 'dropped', 'pr-merged']);
// "#a, #b, #c and 2 more": the first three numbers, then how many are left.
export const numberList = (ns) => `${ns.slice(0, 3).map((n) => `#${n}`).join(', ')}${ns.length > 3 ? ` and ${ns.length - 3} more` : ''}`;
// What an open leaf's blockers ask of the owner (F-07 0.3): its unknown numbers in one finding, and each pull request
// closed unmerged. A leaf not open holds nothing, so it gets none.
function findings(l) {
  if (l.status !== 'open') return [];
  const unknown = l.blockers.filter((b) => b.status === 'unknown').map((b) => b.n);
  const closed = l.blockers.filter((b) => b.status === 'pr-closed').map((b) => b.n);
  return [
    ...(l.cut ? [`Shorten the line over 500 characters in #${l.n}'s issue, its Links line or one with a long HTML comment. What blocks #${l.n} cannot be read until then.`] : []),
    ...(unknown.length ? [`Correct or remove ${numberList(unknown)} on #${l.n}'s Blocked by line. GitHub holds no issue or pull request by ${unknown.length > 1 ? 'those numbers' : 'that number'} in this repository.`] : []),
    ...closed.map((n) => `PR #${n} closed unmerged; check the wait.`),
  ];
}

// "2026-03-11 07:00 EDT": the instant in the project's zone (AGENT.md Timezone; unset reads the machine's).
function stamp(now, tz) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' }).formatToParts(now);
  } catch {
    throw new Stop(`AGENT.md Timezone "${tz}" is not an IANA zone (America/Toronto) or local`);
  }
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')} ${get('timeZoneName')}`;
}

// The GitHub read status makes (F-17 §5, lib/github-state.mjs), with no time limit, since the page is run by hand, and with
// the titles and bodies the page shows. A failure names §5's reason words, never `gh`'s own.
function readShared(root, gh, items) {
  try {
    return readGitHub(root, gh, items, readReviews(root), { text: true });
  } catch (e) {
    if (!Object.hasOwn(REASONS, e.key)) throw e;
    throw new Stop(`gh failed (see gh auth status): ${REASONS[e.key][0]}`);
  }
}

// status's plan from the read the page made, so the two name the same main step and the same picks in the same order. The
// read is piped in as the read's child prints it, without the titles and bodies; status reads GitHub no second time.
// Anything but a whole plan is a failure with fixed words: never a plan of the page's own, and never status's offline one.
const isText = (v) => typeof v === 'string';
function statusPlan(root, data, { status, timeout }) {
  const r = spawnSync(process.execPath, [status, '--plan', resolve(root)], { input: `${JSON.stringify({ ok: true, ...data })}\n`, encoding: 'utf8', timeout, killSignal: 'SIGKILL', stdio: ['pipe', 'pipe', 'ignore'], maxBuffer: 16 << 20 });
  let p = null;
  try {
    if (r.status === 0) p = JSON.parse(r.stdout);
  } catch {}
  if (!(p && (p.reviews === null || isText(p.reviews)) && isText(p.main?.text) && Array.isArray(p.picks) && p.picks.every((x) => isText(x?.line)) && Array.isArray(p.leaves))) throw new Stop('pnpm status gave no plan; run pnpm status');
  return p;
}

export function collect(root, gh, { status = STATUS, timeout = PLAN_MS } = {}) {
  const { repo, product } = settings(root);
  const now = process.env.CHECK_NOW ? new Date(process.env.CHECK_NOW) : new Date();
  const updatedAt = stamp(now, zone(root));
  const base = { product, repo, updatedAt, milestone: null, next: [] };
  const m = readMilestoneModel(root, localToday(root)).find((x) => x.status === 'active');
  if (!m) return base;
  const md = readMilestones(root).milestones.find((x) => x.file === m.file).md;
  const all = contents(md);
  const items = all
    .filter((i) => !hasPlaceholder(i.text) && !i.text.trim().startsWith('<'))
    .map((i) => {
      const at = marker(i.text);
      // What the item still owes (F-09): a check moved to after merge, an unreadable check line, a failed run.
      const owes = owing(i).map((c) => (c.kind === 'ran' ? `failed ${excerpt(c.check)}` : `owes ${excerpt(c.kind === 'owed' ? c.check : c.line)}`));
      return { n: i.n, text: plain((at ? at.before : i.text.trimEnd()).replace(/\s+/g, ' ')), issue: at ? at.issue : null, foreign: at?.repo ?? null, owes };
    });
  const seen = readShared(root, gh, readableItems(all).map(({ m: at }) => at.issue));
  const { text, ...data } = seen;
  const plan = statusPlan(root, data, { status, timeout });
  const planned = new Map(plan.leaves.map((x) => [x.n, x]));
  const byIssue = new Map(seen.items.map((x) => [x.issue, x]));
  const byNumber = new Map(seen.leaves.map((x) => [x.n, x]));
  const leaf = (n) => {
    const x = byNumber.get(n);
    const { title, body } = text.get(n);
    // Only the owner's open pull requests are read (F-17 §5): anyone else's holds nothing.
    const pr = x.status === 'open' ? seen.prs.filter((p) => p.names.includes(n)).sort((a, b) => a.n - b.n)[0] : null;
    const taken = planned.get(n);
    // Claimed and no pull request to show: a branch holds it (status's claim rule, F-17 §5).
    return { n, title, status: pr ? 'pr' : x.status, pr: pr ? { n: pr.n, draft: pr.draft } : null, claimed: !pr && x.status === 'open' && Boolean(taken?.claimed), ready: Boolean(taken?.ready && !taken.claimed), unfiled: x.unfiled && !x.cut, cut: x.cut, touches: x.touches, designation: designation(body), blockers: x.blockers };
  };
  const built = new Map(seen.leaves.map((x) => [x.n, leaf(x.n)]));
  for (const i of items) {
    if (i.issue === null || i.foreign) continue;
    const top = byIssue.get(i.issue);
    // Closed sub-issues do not finish an item whose own issue is still open (#775).
    i.open = top.found && top.status === 'open';
    i.unplannable = Boolean(top.unplannable);
    i.elsewhere = top.elsewhere > 0;
    i.leaves = !top.found ? [{ n: i.issue, missing: true }] : top.leaves.map((n) => built.get(n));
    // The item's issue is its only row: the row says what is owed, whatever the issue's state.
    if (i.leaves.length === 1 && i.leaves[0].n === i.issue && !i.leaves[0].missing && i.owes.length) i.leaves[0].owes = i.owes;
  }
  for (const l of built.values()) l.findings = findings(l);
  // The lesson reviews' line first when it takes status's Next, then the main step, then the picks beside it. A ticket is a
  // card with its command, a shaping step a card with /log-feature, and every other step status's own line.
  const entry = (kind, n, line) => (kind === 'leaf' && built.has(n) ? built.get(n) : kind === 'shape' && plan.shape ? { shape: plan.shape.n } : { line });
  const next = [
    ...(plan.reviews ? [{ line: plan.reviews }] : []),
    entry(plan.main.issue ? 'leaf' : plan.main.kind, plan.main.issue, plan.main.text),
    ...plan.picks.map((x) => entry(x.kind, x.n, x.line)),
  ];
  const c = m.clock;
  const clock = !c ? null : c.overrun ? 'Past its time budget' : c.day < 1 ? `Starts ${m.appetite.start}` : `day ${c.day} of ${c.of}`;
  return { ...base, others: seen.counts.others, milestone: { id: m.id, title: m.title, summary: m.summary, clock, items }, next };
}

const e = escapeShown;
const code = (t) => `<code>${e(t)}</code>`;
const link = (repo, n, kind = 'issues') => `<a href="https://github.com/${repo}/${kind}/${Number(n)}">#${Number(n)}</a>`;
const touchText = (l) => (l.touches ? `Touches ${l.touches.map(e).join(', ')}` : 'Touches: not listed');
const words = { open: 'open', done: 'done', dropped: 'dropped', unknown: 'unknown', 'pr-open': 'pull request, open', 'pr-merged': 'pull request, merged', 'pr-closed': 'pull request, closed unmerged' };

function leafHtml(repo, l) {
  if (l.missing) return `<li>#${Number(l.n)} not found</li>`;
  const pr = l.status === 'pr' ? `PR #${Number(l.pr.n)}${l.pr.draft ? ' (draft)' : ''}` : null;
  const state = pr ?? (l.claimed ? 'claimed by a branch' : words[l.status]);
  const status = l.owes ? [pr ?? (l.claimed ? state : null), ...l.owes].filter(Boolean).join(' · ') : state;
  const wait = l.blockers.map((b) => `${link(repo, b.n, b.status.startsWith('pr-') ? 'pull' : 'issues')} (${words[b.status]})`);
  return [
    `<li><p>${link(repo, l.n)} ${e(l.title)} · <b>${e(status)}</b></p>`,
    wait.length || l.unfiled ? `<p class="meta">${[wait.length && `Blocked by ${wait.join(', ')}`, l.unfiled && 'Waits on work not filed yet'].filter(Boolean).join(' · ')}</p>` : '',
    ...l.findings.map((f) => `<p>${e(f)}</p>`),
    l.status === 'open' && !l.owes && !l.claimed ? `<p>${code(`/work-ticket ${Number(l.n)}`)}</p>` : '',
    l.designation ? `<details><summary>Model and effort</summary><p>${e(l.designation)}</p></details>` : '',
    '</li>',
  ].join('');
}

function itemHtml(repo, milestone, i) {
  const head = `<h3><span class="id">${i.n}.</span> ${e(i.text)}${i.owes.length ? ` · ${e(i.owes.join(' · '))}` : ''}</h3>`;
  if (i.foreign) return `<article>${head}<p class="meta">in ${e(i.foreign)}; not read</p></article>`;
  if (i.issue === null) return `<article>${head}<p>${code(`/log-feature ${milestone.id}#${i.n}`)}</p></article>`;
  const open = i.leaves.filter((l) => l.missing || l.owes || l.status === 'open' || l.status === 'pr');
  const shut = i.leaves.filter((l) => !open.includes(l));
  return [
    `<article>${head}`,
    i.unplannable ? `<p>Split ${e(milestone.id)} item ${i.n}. Its issue has more than 50 sub-issues, so status cannot plan it.</p>` : '',
    i.elsewhere ? `<p>A sub-issue of ${link(repo, i.issue)} is in another repository, which is not read.</p>` : '',
    `<ul>${open.map((l) => leafHtml(repo, l)).join('')}</ul>`,
    shut.length ? `<details><summary>${shut.length} done or dropped</summary><ul>${shut.map((l) => leafHtml(repo, l)).join('')}</ul></details>` : '',
    '</article>',
  ].join('\n');
}

const finished = (i) => i.issue !== null && !i.foreign && !i.open && !i.owes.length && !i.unplannable && !i.elsewhere && i.leaves.every((l) => !l.missing && (l.status === 'done' || l.status === 'dropped'));

// `refresh` (seconds) asks an open tab to reload itself, with a tag and no script; `failed` is why the last
// refresh did not happen, shown above a page whose content is the last good one.
export function render(model, { refresh, failed } = {}) {
  const { repo, product, milestone: m } = model;
  const title = `${product ? `${product} ` : ''}work order`;
  const body = [];
  const updated = failed === undefined ? `Updated ${e(model.updatedAt)}` : `Last updated ${e(model.updatedAt)}; the latest refresh failed: ${e(failed)}`;
  if (!m) body.push(`<p class="meta">${updated}</p>`, '<p>No milestone is active. Run <code>pnpm status</code> for the next step.</p>');
  else {
    const others = model.others ? `${Number(model.others)} open pull request${model.others === 1 ? '' : 's'} by other people, not read` : '';
    body.push(`<p class="meta">${[m.clock && e(m.clock), `${updated} from ${e(repo)}`, others].filter(Boolean).join(' · ')}</p>`);
    body.push(`<h2>Next</h2>`);
    body.push(model.next.map((l) => {
      if (l.line !== undefined) return `<article><p>${e(l.line)}</p></article>`;
      if (l.shape !== undefined) return `<article><p>Shape item ${l.shape}</p><p>${code(`/log-feature ${m.id}#${l.shape}`)}</p></article>`;
      return `<article><p>${link(repo, l.n)} ${e(l.title)}</p><p class="meta">${touchText(l)}</p><p>${code(`/work-ticket ${l.n}`)}</p>${l.designation ? `<p class="meta">${e(l.designation)}</p>` : ''}</article>`;
    }).join('\n'));
    body.push('<h2>Items</h2>');
    body.push(...m.items.filter((i) => !finished(i)).map((i) => itemHtml(repo, m, i)));
    const done = m.items.filter(finished);
    if (done.length) body.push(`<h2>Finished</h2>\n<details><summary>${done.length} finished</summary>${done.map((i) => itemHtml(repo, m, i)).join('\n')}</details>`);
  }
  const heading = m ? `<h1>${product ? `${e(product)} · ` : ''}<span class="id">${e(m.id)}</span>${m.title ? ` ${e(m.title)}` : ''}</h1>${m.summary ? `<p>${e(m.summary)}</p>` : ''}` : `<h1>${e(title)}</h1>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
${refresh ? `<meta http-equiv="refresh" content="${Number(refresh)}">\n` : ''}<title>${e(title)}</title>
<style>
:root { color-scheme: light dark; --bg: #f7f7f5; --fg: #1d1d1b; --muted: #5f5f5a; --card: #ffffff; --line: #deded8; --accent: #2f5d8a; }
@media (prefers-color-scheme: dark) { :root { --bg: #161615; --fg: #ececea; --muted: #a3a39c; --card: #1f1f1d; --line: #34342f; --accent: #8bb4dc; } }
html { scrollbar-gutter: stable; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; overflow-wrap: anywhere; }
main { max-width: 46rem; margin: 0 auto; padding: 2rem 1rem 3rem; }
h1 { font-size: 1.4rem; margin: 0 0 0.5rem; }
h2 { font-size: 0.8rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); margin: 2rem 0 0.75rem; }
h3 { font-size: 1rem; margin: 0 0 0.25rem; }
.id, a { color: var(--accent); }
article { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 0.75rem 1rem; margin: 0 0 0.75rem; }
article p, li p { margin: 0.25rem 0 0; }
ul { margin: 0; padding-left: 1.25rem; }
.meta { color: var(--muted); font-size: 0.9rem; }
code { user-select: all; background: var(--bg); border: 1px solid var(--line); border-radius: 4px; padding: 0.1rem 0.35rem; }
details { margin: 0.5rem 0 0; }
summary { cursor: pointer; color: var(--muted); }
</style>
</head>
<body>
<main>
${heading}
${body.join('\n')}
</main>
</body>
</html>
`;
}

const USAGE = 'usage: node ci/work-order.mjs [root] [--out <file>] [--watch [--every <seconds>]] [--serve [--port <n>]]\n';
export const MIN_EVERY = 15;
export const DEFAULT_PORT = 4747;
const MAX_EVERY = 86400;

// [root] [--out <file>] [--watch] [--every <seconds>] [--serve] [--port <n>] -> the settings, or an error line.
// `--every` is whole seconds, MIN_EVERY or more, and only means something with `--watch`; `--serve` implies
// `--watch`; `--port` is 1 to 65535 and only means something with `--serve`; an unknown flag is refused, not ignored.
export function parseArgs(args) {
  const o = { root: '.', out: undefined, watch: false, every: 60, serve: false, port: undefined };
  let every = false;
  let root = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--watch') o.watch = true;
    else if (a === '--serve') o.serve = true;
    else if (a === '--out' || a === '--every' || a === '--port') {
      const v = args[++i];
      if (v === undefined || v.startsWith('--')) return { error: USAGE };
      if (a === '--out') o.out = v;
      else if (a === '--port') {
        if (!/^\d{1,5}$/.test(v) || Number(v) < 1 || Number(v) > 65535) return { error: 'work-order: --port is a whole number, 1 to 65535\n' };
        o.port = Number(v);
      } else {
        if (!/^\d{1,6}$/.test(v) || Number(v) < MIN_EVERY || Number(v) > MAX_EVERY) return { error: `work-order: --every is whole seconds, ${MIN_EVERY} to ${MAX_EVERY}\n` };
        every = true;
        o.every = Number(v);
      }
    } else if (a.startsWith('--') || root) return { error: USAGE };
    else {
      o.root = a;
      root = true;
    }
  }
  if (o.serve) o.watch = true;
  if ((every && !o.watch) || (o.port !== undefined && !o.serve)) return { error: USAGE };
  return o;
}

// Write through <file>.tmp and a rename, so a reader never sees half a page.
function writeAtomic(file, html) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, html);
  try {
    renameSync(`${file}.tmp`, file);
  } catch (err) {
    rmSync(`${file}.tmp`, { force: true });
    throw err;
  }
}

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
};

// The page on the loopback address, for the owner's own browser (#183, D-022). One fixed file is read on each GET or
// HEAD of `/`; no request value is ever joined to a path. A Host other than this server's own address is refused, so a
// web page on another site cannot reach the page through a name that resolves to 127.0.0.1. `port` undefined takes
// DEFAULT_PORT and falls back to a free one when it is taken; a number that is taken rejects.
export function serve(file, { port } = {}) {
  let bound;
  const server = createServer((req, res) => {
    const host = String(req.headers.host ?? '').toLowerCase();
    const answer = (code, headers = {}, text = '') => {
      res.writeHead(code, { ...HEADERS, 'Content-Length': Buffer.byteLength(text), ...headers });
      res.end(req.method === 'HEAD' ? undefined : text);
    };
    if (host !== `127.0.0.1:${bound}` && host !== `localhost:${bound}`) return answer(403, { 'Content-Type': 'text/plain; charset=utf-8' }, 'forbidden\n');
    if (req.method !== 'GET' && req.method !== 'HEAD') return answer(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }, 'method not allowed\n');
    if (req.url !== '/' && !req.url.startsWith('/?')) return answer(404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'not found\n');
    let page;
    try {
      page = readFileSync(file, 'utf8');
    } catch {
      return answer(503, { 'Content-Type': 'text/plain; charset=utf-8' }, 'the page is not written yet\n');
    }
    answer(200, {}, page);
  });
  const listen = (n) =>
    new Promise((ok, no) => {
      const failed = (err) => no(err);
      server.once('error', failed);
      server.listen(n, '127.0.0.1', () => {
        server.off('error', failed);
        bound = server.address().port;
        ok({ server, port: bound, url: `http://127.0.0.1:${bound}/` });
      });
    });
  if (port !== undefined) return listen(port).catch((err) => Promise.reject(err.code === 'EADDRINUSE' ? new Stop(`port ${port} is taken`) : err));
  return listen(DEFAULT_PORT).catch((err) => (err.code === 'EADDRINUSE' ? listen(0) : Promise.reject(err)));
}

const why = (err) => escapeControl(err instanceof Stop ? err.message : `stopped on an error: ${err.message}`);

// After the first page: every `every` seconds collect again and rewrite it. A refresh that fails leaves the last
// good content in place, says so on the page and on stderr, and the loop goes on. `sleep` and `rounds` are for tests.
export async function keepFresh(root, gh, file, every, { model, sleep = (s) => new Promise((r) => setTimeout(r, s * 1000)), rounds = Infinity, say = (t) => process.stderr.write(t) } = {}) {
  for (let n = 0; n < rounds; n++) {
    await sleep(every);
    let failed;
    try {
      model = collect(root, gh);
    } catch (err) {
      failed = why(err);
    }
    try {
      writeAtomic(file, render(model, { refresh: every, failed }));
    } catch (err) {
      failed = `could not write the page: ${why(err)}`;
    }
    if (failed !== undefined) say(`work-order: the latest refresh failed: ${failed}\n`);
  }
}

async function main(argv) {
  const o = parseArgs(argv.slice(2));
  if (o.error) {
    process.stderr.write(o.error);
    return 2;
  }
  try {
    const gh = realGh(o.root);
    const model = collect(o.root, gh);
    const file = resolve(o.out ?? join(tmpdir(), 'work-order', `${model.repo.replace('/', '-')}.html`));
    writeAtomic(file, render(model, o.watch ? { refresh: o.every } : {}));
    const listener = o.serve ? await serve(file, { port: o.port }) : null;
    process.stdout.write(`${listener ? listener.url : file}\n`);
    if (o.watch) {
      process.on('SIGINT', () => {
        listener?.server.closeAllConnections();
        listener?.server.close();
        rmSync(`${file}.tmp`, { force: true });
        process.exit(130);
      });
      await keepFresh(o.root, gh, file, o.every, { model });
    }
    return 0;
  } catch (err) {
    process.stderr.write(`work-order: ${why(err)}\n`);
    return 1;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = await main(process.argv);
