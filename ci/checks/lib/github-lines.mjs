// What status makes of the GitHub read (F-17 §5–§7, dev/features/parallel-plan.md): whether to read, the read itself (a
// child killed at 5 seconds), and from its model the leaves and work in progress the planner takes, the online Next pick,
// the closed list of what waits on the owner (§6), claims, and the GitHub line. Everything printed here is built from
// numbers, validated ids and fixed words: no text GitHub returns is printed (§7).

import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLEARS, numberList } from '../../work-order.mjs';
import { BUDGET_MS, REASONS } from './github-state.mjs';
import { overlap } from './issue-body.mjs';
import { thing } from './owed.mjs';
import { diskTop, trustedGit } from './manifest.mjs';
import { WHOLE } from './plan.mjs';

const CHILD = join(dirname(fileURLToPath(import.meta.url)), 'github-state.mjs');
const CLOSING = 'the active milestone closing';
const NOTHING = 'nothing status tracks';
const QUIET_MS = 2 * 86_400_000;
const F_ID = /^F-\d{1,9}$/;
const VERSION = /^\d{1,4}(?:\.\d{1,4}){0,3}$/;

// The sentence an owed row says when GitHub was not read, so its wait on its issue's Blocked by is unknown (#706, #541);
// and when GitHub was read but its issue is in another repository or not found.
export const WAIT_UNKNOWN = 'an unknown issue, since status did not read GitHub';
export const WAIT_UNREAD_ISSUE = 'an unknown issue, since status could not read its issue';
export const WAIT_CUT = "an unknown issue, since a line over 500 characters in its issue hides its Blocked by part: shorten that line";

// Whether this run reads GitHub (§5 When): on --hook and --online, never under CI, a fixed test clock or the turn-end
// refresh. `{ read: false, why }` says why not, in the words the GitHub line prints.
export function shouldRead(args, env = process.env) {
  if (args.includes('--refresh-run')) return { read: false, why: 'turn-end refresh' };
  if (env.CI || env.CHECK_TODAY || env.CHECK_NOW) return { read: false, why: 'offline run' };
  if (!args.includes('--hook') && !args.includes('--online')) return { read: false, why: 'offline run' };
  return { read: true };
}

// The read, as a child with one budget for every call; killed at the limit. `items` are digits from milestone markers.
// The budget holds the child's start and its kill too: 100 ms of it are kept for those (owner, 2026-12-14).
const SPAWN_MS = 100;
export function readOnline(root, items) {
  const r = spawnSync(process.execPath, [CHILD, root, items.filter(WHOLE).join(',')], { encoding: 'utf8', timeout: BUDGET_MS - SPAWN_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 << 20 });
  if (r.error?.code === 'ETIMEDOUT' || r.signal === 'SIGKILL') return unread('timeout');
  return parseRead(r.stdout);
}

// The read a child printed, from its last line: what readOnline() makes of it, and status --plan of the line piped to it.
export function parseRead(stdout) {
  let out;
  try {
    out = JSON.parse(String(stdout ?? '').trim().split('\n').at(-1));
  } catch {
    return unread('error');
  }
  if (out?.ok === true) return { state: 'read', data: out };
  return unread(typeof out?.failed === 'string' && Object.hasOwn(REASONS, out.failed) ? out.failed : 'error');
}
const unread = (key) => ({ state: 'unread', reason: REASONS[key][0], action: REASONS[key][1] });

// Local branches that name a ticket, with their last commit's date: `[{ name, date }]`. Read online and offline; no name
// is ever printed. A folder with no .git has none; null when git cannot list them, and every open leaf is then claimed
// (AR-3 fails closed).
export function localBranches(root) {
  try {
    return trustedGit(root, ['for-each-ref', '--format=%(committerdate:iso-strict) %(refname:short)', 'refs/heads'])
      .split('\n')
      .map((l) => l.match(/^(\S+) (.+)$/))
      .filter(Boolean)
      .map((m) => ({ date: m[1], name: m[2] }));
  } catch {
    return inCheckout(root) ? null : [];
  }
}
// Whether `dir` or a folder above it holds a .git, as git finds its checkout: from the real path.
function inCheckout(dir) {
  let start;
  try {
    start = realpathSync.native(dir);
  } catch {
    start = resolve(dir);
  }
  return diskTop(start) !== null;
}
const claimRe = (n) => new RegExp(`(^|/)i${n}-`);

// Whether local branch `name` claims #n (AR-3, the owner, 2026-12-13: "Claim commit, for local branches"): only when a
// commit above the base has the subject `claim #n`, so a review or question session's branch named for a ticket claims
// nothing. The base is origin/HEAD, else origin/main. A read that fails, no base, or the bound reached first: it claims,
// since a false claim is the safe mistake.
const LOG_BOUND = 500;
export function holdsClaim(root, name, n) {
  try {
    const base = ['refs/remotes/origin/HEAD', 'refs/remotes/origin/main'].find((ref) => {
      try {
        trustedGit(root, ['rev-parse', '--verify', '--quiet', ref]);
        return true;
      } catch {
        return false;
      }
    });
    if (!base) return true;
    const subjects = trustedGit(root, ['log', `--max-count=${LOG_BOUND}`, '--format=%s', `${base}..refs/heads/${name}`, '--']).split('\n').filter(Boolean);
    return subjects.length >= LOG_BOUND || subjects.includes(`claim #${n}`);
  } catch {
    return true;
  }
}

// An owed thing of `kind` saying `text`, as status builds its own.
const owe = (kind, f, text) => thing(kind, { ...f, text });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The GitHub line under Where things stand.
export function githubLine(gh, why) {
  if (gh?.state === 'read') {
    const c = gh.data.counts;
    return `- GitHub: read · ${plural(c.mine, 'open pull request', 'open pull requests')} of yours, ${c.others} by other people (counted) · ${plural(c.shapeMine, 'issue', 'issues')} of yours marked needs-shape, ${c.shapeOthers} by other people`;
  }
  return `- GitHub: not read (${gh?.state === 'unread' ? gh.reason : why})`;
}

// The plan's inputs and the lines from a read. `cur` is the active milestone { id, file }; `itemOf` maps an item issue to
// its Contents number; `owes` holds the item issues whose check lines still owe something; `holds(name, n)` says whether
// a local branch holds #n's claim commit (holdsClaim); `away` lists the number of each live item whose issue is in another
// repository; `now` is a Date.
export function fromGitHub(data, { cur, itemOf = new Map(), owes = new Set(), away = [], local = [], holds = () => true, now = new Date() }) {
  const id = cur?.id ?? 'the active milestone';
  const leafSet = new Set(data.leaves.map((l) => l.n));
  const openLeaf = new Set(data.leaves.filter((l) => l.status === 'open').map((l) => l.n));
  const named = new Set(data.prs.flatMap((p) => p.names));
  const things = [];

  // Claims (§5): a branch names an open leaf (AR-1); more than 100 remote branches, or local branches git cannot list,
  // claim every open leaf.
  const claimed = new Map();
  const everyLeaf = data.branchesMore || local === null;
  local ??= [];
  for (const l of data.leaves) {
    if (l.status !== 'open') continue;
    const dates = [...local.filter((b) => claimRe(l.n).test(b.name) && holds(b.name, l.n)).map((b) => Date.parse(b.date)), ...(data.remote[l.n] ? [Date.parse(data.remote[l.n])] : [])].filter(Number.isFinite);
    if (dates.length || everyLeaf) claimed.set(l.n, dates.length ? Math.max(...dates) : null);
  }
  for (const [n, last] of claimed) {
    const l = data.leaves.find((x) => x.n === n);
    if (last !== null && now.getTime() - last > QUIET_MS && !named.has(n) && l.linked === 0) {
      things.push(owe('stale-claim', { key: `stale-claim:${n}`, words: `#${n} being offered` }, `A stale branch holds #${n}: resume it or delete it. It has had no commit for 2 days, and no open pull request is linked to #${n}.`));
    }
  }
  if (data.branchesMore) things.push(owe('branches-unread', { words: 'every ticket being offered' }, 'Delete the merged branches on GitHub. The repository has more than 100 branches, so status cannot tell which tickets are free.'));

  // The leaves as the planner takes them, and what is in progress: the owner's pull requests and the claimed leaves.
  const inPr = (n) => named.has(n);
  const leaves = data.leaves.map((l) => ({
    n: l.n,
    touches: Array.isArray(l.touches) ? l.touches : null,
    claimed: claimed.has(l.n) || inPr(l.n),
    ready: l.status === 'open' && !l.unfiled && !owes.has(l.n) && l.blockers.every((b) => CLEARS.has(b.status)),
  }));
  const inProgress = [
    ...data.prs.map((p) => ({ key: `pr:${p.n}`, files: p.held })),
    ...data.leaves.filter((l) => claimed.has(l.n) && !inPr(l.n)).map((l) => ({ key: `leaf:${l.n}`, files: l.touches })),
  ];
  // The open work Next names, only the owner's open pull requests (the owner, 2026-12-14: "Yes, name only my pull
  // requests"): the leaves they name, then those naming no open leaf. A claim holds its leaf and is never named.
  const wipLeaves = data.leaves.filter((l) => l.status === 'open' && inPr(l.n)).map((l) => l.n);
  const wip = [...wipLeaves, ...data.prs.filter((p) => !p.names.some((n) => openLeaf.has(n))).map((p) => p.n)];
  const busy = inProgress.map((w) => w.files);
  // A leaf whose files are unknown overlaps all work, so it is picked only when nothing is in progress (§4).
  const pick = leaves.find((l) => l.ready && !l.claimed && (l.touches ? !busy.some((f) => overlap(l.touches, f)) : busy.length === 0));

  // Blockers of open leaves (#607): unknown numbers, and pull requests closed unmerged.
  for (const l of data.leaves) {
    if (l.status !== 'open') continue;
    const unknown = l.blockers.filter((b) => b.status === 'unknown').map((b) => b.n);
    const closed = l.blockers.filter((b) => b.status === 'pr-closed').map((b) => b.n);
    const words = `#${l.n} being offered`;
    if (unknown.length) things.push(owe('blocker-unknown', { key: `blocker-unknown:${l.n}`, words }, `Correct or remove ${numberList(unknown)} on #${l.n}'s Blocked by line. GitHub holds no issue or pull request by ${unknown.length > 1 ? 'those numbers' : 'that number'} in this repository.`));
    if (l.cut) things.push(owe('blocker-unknown', { key: `blocker-unknown:${l.n}:cut`, words }, `Shorten the line over 500 characters in #${l.n}'s issue, its Links line or one with a long HTML comment. Status cuts lines there, so it cannot read what blocks #${l.n}.`));
    if (closed.length) things.push(owe('blocker-closed', { key: `blocker-closed:${l.n}`, words }, `#${l.n} is held: PR ${numberList(closed)} closed unmerged; check the wait.`));
  }
  for (const i of data.items) {
    const k = itemOf.get(i.issue) ?? 'number unreadable';
    if (!i.found) things.push(owe('item-not-found', { key: `item-not-found:${i.issue}` }, `Check item ${k} of ${id}: its issue #${i.issue} is not in this repository, as GitHub reads it. Correct the item's marker in the milestone file.`));
    else if (i.unplannable) things.push(owe('unplannable', { key: `unplannable:${i.issue}`, who: 'you or an agent' }, `Split ${id} item ${k}. Its issue has more than 50 sub-issues, so status cannot plan it.`));
  }

  // §6: the owner's pull requests and needs-shape issues. What a pull request blocks is what its closing issues block.
  for (const p of data.prs) {
    const closesLeaf = p.closes.some((n) => openLeaf.has(n));
    const blocks = closesLeaf ? { rank: 1, words: CLOSING } : { rank: 5, words: NOTHING };
    if (p.closesMore) blocks.words = `${blocks.words}, and more`;
    // Green covers only the checks that reported, so the merge line also needs each needed check passed on the head commit.
    if (!p.draft && p.rollup === 'green' && p.mergeable && !p.changesRequested) {
      const left = Array.isArray(p.notPassed) ? p.notPassed : null;
      const text = left === null
        ? `Check on GitHub that every required check passed on #${p.n} before you merge it. Status could not read which checks ran.`
        : left.length
          ? `Do not merge #${p.n} yet: ${left.map((c) => `\`${c}\``).join(' and ')} ${left.length > 1 ? 'have' : 'has'} not passed on its head commit. Re-run all jobs of its CI run, or push a commit.`
          : `Merge #${p.n} yourself. It is ready and its checks are green. An agent asks you and never merges it.`;
      things.push(owe('merge', { key: `merge:${p.n}`, ...blocks }, text));
    }
    if (!p.draft && p.rollup === 'red') things.push({ ...owe('red-check', { key: `red-check:${p.n}`, files: p.held, ...blocks }, `Look at the red check on #${p.n}. It is marked ready and a check failed.`), self: `pr:${p.n}` });
    for (const o of p.owed) {
      const fid = typeof o.fid === 'string' && F_ID.test(o.fid) ? o.fid : 'the doc';
      const version = typeof o.version === 'string' && VERSION.test(o.version) ? o.version : 'a version';
      things.push({ ...owe('review-owed', { key: `review-owed:${p.n}:${fid}`, words: `#${p.n} going ready, which the pull-request check holds` }, `Run /review-doc in a fresh session on #${p.n}'s branch. Its feature doc (${fid}) is at ${version}, and no review names that version.`), self: `pr:${p.n}` });
    }
    if (p.unchecked) things.push(owe('review-unchecked', { key: `review-unchecked:${p.n}` }, p.unchecked === 'paths' ? `Check by hand whether #${p.n} changes a feature doc and, if it does, that the doc has a current review. Status cannot read all of its changed paths.` : `Check by hand that #${p.n}'s feature doc has a current review. Status would have to read too many of its files.`));
  }
  const inside = data.shaped.filter((n) => leafSet.has(n));
  const outside = data.shaped.filter((n) => !leafSet.has(n));
  for (const n of inside) things.push(owe('needs-shape', { key: `needs-shape:${n}`, rank: 1, words: CLOSING }, `Shape #${n} in a fresh session with /log-feature #${n}. It reshapes #${n} in place and asks you its open questions.`));
  const outCount = Math.max(outside.length, data.counts.shapeMine - inside.length);
  if (outCount > 3) things.push(owe('needs-shape', { key: 'needs-shape:grouped' }, `Shape the ${outCount} issues of yours marked needs-shape (${outside.slice(0, 3).map((n) => `#${n}`).join(', ')} and ${outCount - 3} more), each in a fresh session with /log-feature #n.`));
  else for (const n of outside) things.push(owe('needs-shape', { key: `needs-shape:${n}` }, `Shape #${n} in a fresh session with /log-feature #${n}. It reshapes #${n} in place and asks you its open questions.`));

  const allDone = data.items.length > 0 && data.items.every((i) => i.found && i.status !== 'open' && !i.unplannable && !i.elsewhere) && data.leaves.length > 0 && data.leaves.every((l) => l.status !== 'open');
  // Item issues left open when no leaf is open (#772), so every sub-issue status holds is closed. `closable` leaves out one
  // whose sub-issues status does not all hold, and one an open pull request of the owner's names.
  const open = openLeaf.size ? [] : data.items.filter((i) => i.found && i.status === 'open');
  const openItems = open.map((i) => i.issue);
  const closable = open.filter((i) => !i.unplannable && !i.elsewhere && !inPr(i.issue)).map((i) => i.issue);
  // What keeps the close row from naming an item, one line each (#787), while no leaf is open, whatever row Next is. The
  // item the Close row names has its line too, so the list is whole when another row leads. An item issue with a check owed
  // has the owed-check line, and one over 50 sub-issues the unplannable line: neither gets a second.
  if (!openLeaf.size) {
    // Status never sees the close in another repository, so each such line stays and says how the milestone closes (#796).
    const byHand = `Once every item of ${id} is done and ${id}'s gate is green, run /close-milestone by hand.`;
    away.forEach((k, at) => things.push(owe('item-held', { key: `item-held:away:${at}` }, `Check item ${k} of ${id}: its issue is in another repository, which status does not read. Close it there if it is still open. ${byHand}`)));
    const owing = data.items.some((x) => x.found && x.status === 'open' && owes.has(x.issue));
    // A closed item issue with a sub-issue in another repository holds the close row too, so it is listed with the open ones.
    for (const i of data.items.filter((x) => x.found && (x.status === 'open' || x.elsewhere))) {
      if (i.unplannable || owes.has(i.issue)) continue;
      const k = itemOf.get(i.issue) ?? 'number unreadable';
      const by = data.prs.filter((p) => p.names.includes(i.issue)).map((p) => p.n);
      const text = i.elsewhere
        ? `Check #${i.issue} (item ${k} of ${id}): it has a sub-issue in another repository, which status does not read. Close that one if it is still open${i.status === 'open' ? `, then close #${i.issue}` : ''}. ${byHand}`
        : by.length
          ? `Finish ${numberList(by)}, which ${by.length === 1 ? 'names' : 'name'} #${i.issue} (item ${k} of ${id}). Then close #${i.issue}, or file what is left on it as a sub-issue.`
          : `Close #${i.issue} (item ${k} of ${id}), or file what is left on it as a sub-issue. Every sub-issue of it is closed${owing ? '; do it once the owed checks have run' : ''}.`;
      things.push(owe('item-held', { key: `item-held:${i.issue}` }, text));
    }
  }
  return { openItems, closable, leaves, inProgress, anyReady: leaves.some((l) => l.ready), pick: pick ? pick.n : null, pickFiles: pick?.touches ?? null, wip, allDone, things };
}

// What an owed row of an item waits on (#706): the item issue's open Blocked by numbers when GitHub was read, else unknown.
// `elsewhere`: the item's issue is in another repository, which the read does not cover.
export function itemWaits(gh, issue, elsewhere = false) {
  if (gh?.state !== 'read') return WAIT_UNKNOWN;
  const i = elsewhere ? null : gh.data.items.find((x) => x.issue === issue);
  if (!i?.found) return WAIT_UNREAD_ISSUE;
  if (i.cut) return WAIT_CUT;
  const open = i.blockers.filter((b) => !CLEARS.has(b.status)).map((b) => b.n);
  return open.length ? numberList(open) : null;
}

// The Needs attention line when the read failed (§5).
export const notReadThing = (gh) => owe('github-unread', { key: 'github-unread' }, `${gh.action}. Status did not read GitHub this time (${gh.reason}), so open pull requests and issues are not listed.`);
