#!/usr/bin/env node
// github-state — the online part of `pnpm status` (F-17 §5, dev/features/parallel-plan.md; D-050): one read of the owner's
// GitHub work, run as a child that status kills at 5 seconds. All or nothing: it prints one JSON object, and the data in
// it only when every call succeeded; any failure prints `{ "failed": <reason key> }`, never gh's own words.
//
//   node ci/checks/lib/github-state.mjs <root> [<item issue numbers, comma separated>]
//
// GitHub holds other people's text. Nothing of a title, a label, a branch name, a check or a body leaves this file: the
// model holds numbers, booleans, validated ids and versions, and changed paths and the `Touches:` entries of the issues
// a pull request closes, which status uses only for the overlap test and never prints (§7). Every line of text is cut at 500 characters before a pattern reads it, bar readCut(), which compares a Links part with and without the cut. Of a pull request
// by anyone but the owner, two fields are read, for a count (#535's), and nothing else. The one exception is `text`, which
// the work-order page asks for in its own process: each read issue's title and body, which the child never asks for.

import { realpathSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blockerOf, realGh, settings, statusOf } from '../../work-order.mjs';
import { notPassed } from './head-checks.mjs';
import { blockers, LINE_CAP as CAP_LINE, readCut, touches } from './issue-body.mjs';
import { WHOLE } from './plan.mjs';
import { reviewProvenance, versionLines } from './review-header.mjs';
import { readReviews, reviewedNow, SPEC_PATH } from './spec-review.mjs';

export const BUDGET_MS = 5000;
// The reason words of §5, and the action each asks for, keyed by what the child prints.
export const REASONS = {
  timeout: ['timed out after 5 seconds', 'Run pnpm status again'],
  'no-gh': ['gh is not installed', 'Install gh'],
  'signed-out': ['gh is not signed in', 'Sign in with gh auth login'],
  'no-repo': ['Issue repo is not set', 'Set Issue repo in AGENT.md'],
  'repo-unreadable': ['Issue repo was not found, or your gh login cannot read it', 'Check Issue repo in AGENT.md, then run gh auth status'],
  'too-many-prs': ['more than 100 open pull requests of yours', 'Open your pull requests on GitHub'],
  error: ['GitHub answered with an error', 'Run pnpm status again; if it fails again, run gh auth status'],
};

class Fail extends Error {
  constructor(key) {
    super(key);
    this.key = key;
  }
}

const cut = (t, mark = '') => (typeof t === 'string' ? t.split(/\r\n|[\n\r\u2028\u2029]/).map((l) => (l.length > CAP_LINE ? l.slice(0, CAP_LINE) + mark : l)).join('\n') : '');
// `Touches:` and `Blocked by:` from a cut body. A part the cut changes is unknown, never a shorter list (#774, #781).
const touchesOf = (body) => {
  const { short, parts } = readCut(body);
  return parts.includes('Touches') ? null : touches(short);
};
const blockersOf = (body) => {
  const { short, parts } = readCut(body);
  return parts.includes('Blocked by') ? { numbers: [], unfiled: true, cut: true } : { ...blockers(short), cut: false };
};
const COUNT = (n) => Number.isSafeInteger(n) && n >= 0;
const OID = /^[0-9a-f]{40}$/;
const SAFE_PATH = /^[A-Za-z0-9._/-]{1,200}$/;
const REVIEW_PATH = /^docs\/reviews\/[A-Za-z0-9._-]{1,100}\.md$/;
const F_ID = /^# (F-\d{1,9})\b/m;
const VERSION = /^Version:\s*(\d{1,4}(?:\.\d{1,4}){0,3})(?!\d)/;
const BLOBS = 20;

// gh's failure, as one reason key. The stderr is matched, never kept.
function failureOf(e) {
  if (e instanceof Fail) return e;
  if (e?.code === 'ENOENT') return new Fail('no-gh');
  if (e?.status === 4 || (e?.status === 1 && /HTTP 401/.test(String(e?.stderr ?? '')))) return new Fail('signed-out');
  try {
    const r = JSON.parse(e?.stdout ?? '');
    if (r?.data?.repository === null && r.errors?.some((x) => x?.type === 'NOT_FOUND' && Array.isArray(x.path) && x.path.length === 1 && x.path[0] === 'repository')) return new Fail('repo-unreadable');
  } catch {}
  return new Fail('error');
}

// One GraphQL call: the query and its variables as separate arguments (`-f` a string, `-F` a number), never interpolated.
function graphql(gh, query, vars) {
  const args = ['api', 'graphql', '-f', `query=${query}`];
  for (const [k, v] of Object.entries(vars)) args.push(typeof v === 'number' ? '-F' : '-f', `${k}=${v}`);
  let out;
  try {
    out = gh(args);
  } catch (e) {
    throw failureOf(e);
  }
  try {
    const r = JSON.parse(out);
    if (!r || typeof r !== 'object' || !r.data) throw new Error('shape');
    return r.data;
  } catch {
    throw new Fail('error');
  }
}

const LEAF = 'number state stateReason body closedByPullRequestsReferences(includeClosedPrs:false){totalCount}';
const PR = `... on PullRequest{number isDraft mergeable reviewDecision headRefOid baseRefOid body closingIssuesReferences(first:20){totalCount nodes{number body repository{nameWithOwner}}} files(first:100){totalCount nodes{path}} commits(last:1){nodes{commit{statusCheckRollup{state contexts(first:100){totalCount nodes{... on CheckRun{name conclusion startedAt}}}}}}}}`;

function call1(gh, repo, items, text) {
  const [owner, name] = repo.split('/');
  const vars = { owner, name, mine: `repo:${repo} is:pr is:open author:@me`, shape: `repo:${repo} is:issue is:open label:needs-shape author:@me` };
  items.forEach((n) => (vars[`i${n}`] = n));
  const decl = ['$owner:String!', '$name:String!', '$mine:String!', '$shape:String!', ...items.map((n) => `$i${n}:Int!`)].join(',');
  const leaf = text ? `title ${LEAF}` : LEAF;
  const aliases = items.map((n) => `i${n}:issue(number:$i${n}){${leaf} subIssues(first:50){totalCount nodes{${leaf} repository{nameWithOwner}}}}`).join(' ');
  const q = `query(${decl}){viewer{login} mine:search(query:$mine,type:ISSUE,first:100){issueCount nodes{${PR}}} shaped:search(query:$shape,type:ISSUE,first:100){issueCount nodes{... on Issue{number}}} repository(owner:$owner,name:$name){isTemplate pullRequests(states:OPEN,first:100){totalCount nodes{isCrossRepository author{login}}} issues(states:OPEN,labels:["needs-shape"]){totalCount} refs(refPrefix:"refs/heads/",first:100,orderBy:{field:TAG_COMMIT_DATE,direction:DESC}){totalCount nodes{name target{... on Commit{committedDate}}}} ${aliases}}}`;
  return graphql(gh, q, vars);
}

function call2(gh, repo, numbers) {
  const [owner, name] = repo.split('/');
  const vars = { owner, name };
  numbers.forEach((n) => (vars[`p${n}`] = n));
  const decl = ['$owner:String!', '$name:String!', ...numbers.map((n) => `$p${n}:Int!`)].join(',');
  const q = `query(${decl}){repository(owner:$owner,name:$name){${numbers.map((n) => `p${n}:issueOrPullRequest(number:$p${n}){__typename ... on Issue{state stateReason} ... on PullRequest{state}}`).join(' ')}}}`;
  return graphql(gh, q, vars).repository ?? {};
}

function call3(gh, repo, expressions) {
  const [owner, name] = repo.split('/');
  const vars = { owner, name };
  expressions.forEach((e, k) => (vars[`b${k}`] = e));
  const decl = ['$owner:String!', '$name:String!', ...expressions.map((_, k) => `$b${k}:String!`)].join(',');
  const q = `query(${decl}){repository(owner:$owner,name:$name){${expressions.map((_, k) => `b${k}:object(expression:$b${k}){... on Blob{text}}`).join(' ')}}}`;
  const r = graphql(gh, q, vars).repository ?? {};
  return expressions.map((_, k) => (typeof r[`b${k}`]?.text === 'string' ? r[`b${k}`].text : null));
}

const here = (x, repo) => typeof x?.repository?.nameWithOwner === 'string' && x.repository.nameWithOwner.toLowerCase() === repo.toLowerCase();
const blobOk = (oid, path) => OID.test(oid) && SAFE_PATH.test(path) && !path.split('/').some((s) => s === '..' || s === '.') && (SPEC_PATH.test(path) || REVIEW_PATH.test(path));
const refsIn = (body) => [...cut(body).matchAll(/\b(?:closes|fixes|resolves|part of)\s+#(\d{1,9})(?!\d)/gi)].map((m) => Number(m[1]));
const fidOf = (doc) => cut(doc).match(F_ID)?.[1] ?? null;
const versionOf = (lines) => (lines.length === 1 ? cut(lines[0]).match(VERSION)?.[1] ?? null : null);

// A pull request of the owner's, as status may hold it. An issue it closes in another repository is held back, as a
// sub-issue there is: its number would read as this repository's #n. `held` is what it holds in progress: its changed
// paths and the `Touches:` entries of the issues it closes. Unknown (null) when its paths are, when one of those issues
// has no readable `Touches:`, or when one was not read (past 20). An issue in another repository adds nothing: its
// entries name that repository's files.
// `notPassed` is the needed checks that have not passed on the head commit (head-checks.mjs), our own words for them; null
// when GitHub gave no whole list of its checks (past 100, or absent) or did not say whether the repository is a template.
function prOf(p, repo, template) {
  const files = p.files?.totalCount > 100 || !Array.isArray(p.files?.nodes) ? null : p.files.nodes.map((f) => f?.path);
  const safe = files && files.every((f) => typeof f === 'string' && SAFE_PATH.test(f)) ? files : null;
  const checks = p.commits?.nodes?.[0]?.commit?.statusCheckRollup;
  const rollup = checks?.state;
  const contexts = checks?.contexts;
  const whole = Array.isArray(contexts?.nodes) && contexts.totalCount === contexts.nodes.length;
  const nodes = p.closingIssuesReferences?.nodes ?? [];
  const closing = nodes.filter((x) => here(x, repo) && WHOLE(x.number));
  const closes = closing.map((x) => x.number);
  const total = p.closingIssuesReferences?.totalCount ?? 0;
  const elsewhere = nodes.filter((x) => typeof x?.repository?.nameWithOwner === 'string' && !here(x, repo)).length;
  const unread = total > closes.length + elsewhere;
  const named = closing.map((x) => touchesOf(x.body));
  const held = safe && !unread && named.every((t) => t !== null) ? [...new Set([...safe, ...named.flat()])] : null;
  return {
    n: p.number,
    draft: p.isDraft === true,
    mergeable: p.mergeable === 'MERGEABLE',
    changesRequested: p.reviewDecision === 'CHANGES_REQUESTED',
    rollup: rollup === 'SUCCESS' ? 'green' : rollup === 'FAILURE' || rollup === 'ERROR' ? 'red' : null,
    notPassed: whole ? notPassed(contexts.nodes, template) : null,
    closes,
    closesMore: total > closes.length,
    names: [...new Set([...closes, ...refsIn(p.body)])].filter(WHOLE),
    files: safe,
    held,
    head: typeof p.headRefOid === 'string' ? p.headRefOid : '',
    base: typeof p.baseRefOid === 'string' ? p.baseRefOid : '',
  };
}

// For each pull request that changes a feature doc: whether a review names the doc's head `Version:` line, read from the
// reviews the pull request changes and those in this checkout (`local`, spec-review's readReviews()).
function reviews(gh, repo, prs, local) {
  const asks = [];
  for (const p of prs) {
    p.owed = [];
    p.unchecked = false;
    if (p.files === null) {
      p.unchecked = 'paths';
      continue;
    }
    const docs = p.files.filter((f) => SPEC_PATH.test(f));
    if (!docs.length) continue;
    const revs = p.files.filter((f) => REVIEW_PATH.test(f));
    const want = [...docs.flatMap((d) => [[p.head, d], [p.base, d]]), ...revs.map((r) => [p.head, r])];
    if (want.length > BLOBS || want.some(([o, f]) => !blobOk(o, f))) {
      p.unchecked = 'reads';
      continue;
    }
    asks.push({ p, docs, revs, want });
  }
  const all = asks.flatMap((a) => a.want.map(([o, f]) => `${o}:${f}`));
  const texts = all.length ? call3(gh, repo, all) : [];
  let k = 0;
  for (const { p, docs, revs } of asks) {
    const got = (n) => texts.slice(k, (k += n));
    const pairs = docs.map(() => got(2));
    const changed = got(revs.length)
      .map((t) => (t === null ? null : reviewProvenance(cut(t))))
      .filter((r) => r?.reviewed && r.version)
      .map((r) => ({ path: posix.normalize(r.reviewed.path), version: r.version }));
    docs.forEach((path, i) => {
      const [head, base] = pairs[i];
      if (head === null) return;
      const at = versionLines(cut(head));
      const moved = base === null || at.join('\n') !== versionLines(cut(base)).join('\n');
      if (moved && !reviewedNow(cut(head), path, [...changed, ...local], at)) p.owed.push({ fid: fidOf(head), version: versionOf(at) });
    });
  }
}

// The read. `items` are the active milestone's item issue numbers from this repository; `local` the reviews in this
// checkout. Throws Fail on any failure; returns the model on success. With `text`, the model also holds `text`: the
// title and body of each read issue, by number.
export function readGitHub(root, gh, items = [], local = [], { text = false } = {}) {
  let repo;
  try {
    repo = settings(root).repo;
  } catch {
    throw new Fail('no-repo');
  }
  const asked = [...new Set(items)].filter(WHOLE);
  const d = call1(gh, repo, asked, text);
  const viewer = d.viewer?.login;
  const mine = d.mine;
  const r = d.repository;
  if (typeof viewer !== 'string' || !mine || !Array.isArray(mine.nodes) || !r?.pullRequests || !r.refs || !r.issues || !d.shaped) throw new Fail('error');
  // Counts are printed, so each must be a whole number, as every other value printed is.
  if (![mine.issueCount, r.pullRequests.totalCount, r.issues.totalCount, r.refs.totalCount, d.shaped.issueCount].every(COUNT)) throw new Fail('error');
  if (mine.issueCount > 100) throw new Fail('too-many-prs');
  const prs = mine.nodes.filter((p) => WHOLE(p?.number)).map((p) => prOf(p, repo, r.isTemplate));

  // The active milestone's issues and their sub-issues, as work-order reads them (F-07).
  const known = new Map();
  const itemsOut = asked.map((n) => {
    const top = r[`i${n}`];
    if (!top) return { issue: n, found: false, leaves: [] };
    // A sub-issue in another repository is held back: its number would read as this repository's #n.
    const all = top.subIssues?.nodes ?? [];
    const subs = all.filter((x) => here(x, repo));
    for (const x of [top, ...subs]) if (WHOLE(x?.number)) known.set(x.number, x);
    const unplannable = (top.subIssues?.totalCount ?? 0) > 50;
    return { issue: n, found: true, status: statusOf(top), blockers: blockersOf(top.body).numbers, cut: blockersOf(top.body).cut, unplannable, elsewhere: all.length - subs.length, leaves: unplannable ? [] : (all.length ? subs : [top]).filter((x) => WHOLE(x?.number)).map((x) => x.number) };
  });
  const parsed = new Map([...known.values()].map((x) => [x.number, blockersOf(x.body)]));
  const need = [...new Set([...parsed.values()].flatMap((b) => b.numbers))].filter((n) => !known.has(n));
  const later = need.length ? call2(gh, repo, need) : {};
  const state = (n) => (known.has(n) ? statusOf(known.get(n)) : blockerOf(later[`p${n}`]));
  const leafNumbers = [...new Set(itemsOut.flatMap((i) => i.leaves))];
  const leaves = leafNumbers.map((n) => {
    const x = known.get(n);
    const b = parsed.get(n);
    return { n, status: statusOf(x), touches: touchesOf(x.body), blockers: b.numbers.map((m) => ({ n: m, status: state(m) })), unfiled: b.unfiled, cut: b.cut, linked: x.closedByPullRequestsReferences?.totalCount ?? 0 };
  });
  for (const i of itemsOut) if (i.found) i.blockers = i.blockers.map((m) => ({ n: m, status: state(m) }));

  // Remote branches: matched here against the leaves' claim pattern, so no branch name leaves this file.
  const refs = r.refs.nodes ?? [];
  const branchesMore = r.refs.totalCount > 100;
  const remote = {};
  for (const l of leafNumbers) {
    const re = new RegExp(`(^|/)i${l}-`);
    const dates = refs.filter((b) => typeof b?.name === 'string' && re.test(b.name.slice(0, CAP_LINE))).map((b) => Date.parse(b.target?.committedDate ?? '')).filter(Number.isFinite);
    if (dates.length) remote[l] = new Date(Math.max(...dates)).toISOString();
  }

  reviews(gh, repo, prs, local);
  const everyone = r.pullRequests;
  const shapedNodes = (d.shaped.nodes ?? []).map((x) => x?.number).filter(WHOLE);
  return {
    prs: prs.map(({ head, base, ...p }) => p),
    counts: {
      mine: mine.issueCount,
      others: Math.max(0, everyone.totalCount - mine.issueCount),
      shapeMine: d.shaped.issueCount,
      shapeOthers: Math.max(0, r.issues.totalCount - d.shaped.issueCount),
      // #535's count: pull requests from this repository's branches by another account. Read, never printed here.
      otherAccount: (everyone.nodes ?? []).filter((p) => p?.isCrossRepository === false && p.author?.login !== viewer).length,
    },
    shaped: shapedNodes,
    items: itemsOut,
    leaves,
    remote,
    branchesMore,
    ...(text ? { text: new Map([...known].map(([n, x]) => [n, { title: String(x.title ?? ''), body: String(x.body ?? '') }])) } : {}),
  };
}

// The child: prints the model, or the reason it has none. Exit 0 either way: status never fails on GitHub.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const root = process.argv[2] ?? '.';
  const items = (process.argv[3] ?? '').split(',').filter((s) => /^\d{1,9}$/.test(s)).map(Number);
  let out;
  try {
    out = { ok: true, ...readGitHub(root, realGh(root), items, readReviews(root)) };
  } catch (e) {
    out = { failed: e instanceof Fail ? e.key : 'error' };
  }
  process.stdout.write(JSON.stringify(out) + '\n');
}
