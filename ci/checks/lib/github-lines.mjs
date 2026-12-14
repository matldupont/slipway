// What status makes of the GitHub read (F-17 §5–§7, dev/features/parallel-plan.md): whether to read, the read itself (a
// child killed at 5 seconds), and from its model the leaves and work in progress the planner takes, the online Next pick,
// the closed list of what waits on the owner (§6), claims, and the GitHub line. Everything printed here is built from
// numbers, validated ids and fixed words: no text GitHub returns is printed (§7).

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLEARS, numberList } from '../../work-order.mjs';
import { BUDGET_MS, REASONS } from './github-state.mjs';
import { overlap } from './issue-body.mjs';
import { thing } from './owed.mjs';
import { trustedGit } from './manifest.mjs';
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
  let out;
  try {
    out = JSON.parse(String(r.stdout ?? '').trim().split('\n').at(-1));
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
// Whether `dir` or a folder above it holds a .git, as git finds its checkout. Read from the disk, since git just failed.
function inCheckout(dir) {
  for (let d = resolve(dir); ; d = dirname(d)) {
    if (existsSync(join(d, '.git'))) return true;
    if (dirname(d) === d) return false;
  }
}
const claimRe = (n) => new RegExp(`(^|/)i${n}-`);

// Whether local branch `name` claims #n (AR-3, the owner, 2026-12-13: "Claim commit, for local branches"): only when a
// commit above the base has the subject `claim #n`, so a review or question session's branch named for a ticket claims
// nothing. The base is origin/HEAD, else origin/main. A read that fails, no base, or the bound reached first: it claims,
// since a false claim is the safe mistake.
const LOG_BOUND = 500;
const baseOf = (root) =>
  ['refs/remotes/origin/HEAD', 'refs/remotes/origin/main'].find((ref) => {
    try {
      trustedGit(root, ['rev-parse', '--verify', '--quiet', ref]);
      return true;
    } catch {
      return false;
    }
  });
const above = (root, base, name, format) => trustedGit(root, ['log', `--max-count=${LOG_BOUND}`, `--format=${format}`, `${base}..refs/heads/${name}`, '--']).split('\n').filter(Boolean);
export function holdsClaim(root, name, n) {
  try {
    const base = baseOf(root);
    if (!base) return true;
    const subjects = above(root, base, name, '%s');
    return subjects.length >= LOG_BOUND || subjects.includes(`claim #${n}`);
  } catch {
    return true;
  }
}

// Whether local branch `name`'s claim of #n is surely the owner's: the branch tracks origin, and its `claim #n` commit has
// `git config user.email` as its author. Only such a claim is named as the owner's open work (the owner, 2026-12-14:
// "Only what is surely yours"). Any doubt, a failed read among them, is not surely: the claim still holds, unnamed.
export function ownClaim(root, name, n) {
  try {
    if (trustedGit(root, ['config', '--get', `branch.${name}.remote`]).trim() !== 'origin') return false;
    const email = trustedGit(root, ['config', 'user.email']).trim();
    const base = baseOf(root);
    if (!email || !base) return false;
    return above(root, base, name, '%ae%x09%s').includes(`${email}\tclaim #${n}`);
  } catch {
    return false;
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
// a local branch holds #n's claim commit (holdsClaim), and `mine(name, n)` whether that claim is surely the owner's
// (ownClaim); `now` is a Date.
export function fromGitHub(data, { cur, itemOf = new Map(), owes = new Set(), local = [], holds = () => true, mine = () => false, now = new Date() }) {
  const id = cur?.id ?? 'the active milestone';
  const leafSet = new Set(data.leaves.map((l) => l.n));
  const openLeaf = new Set(data.leaves.filter((l) => l.status === 'open').map((l) => l.n));
  const named = new Set(data.prs.flatMap((p) => p.names));
  const things = [];

  // Claims (§5): a branch names an open leaf (AR-1); more than 100 remote branches, or local branches git cannot list,
  // claim every open leaf.
  const claimed = new Map();
  const ownClaimed = new Set();
  const everyLeaf = data.branchesMore || local === null;
  local ??= [];
  for (const l of data.leaves) {
    if (l.status !== 'open') continue;
    if (local.some((b) => claimRe(l.n).test(b.name) && holds(b.name, l.n) && mine(b.name, l.n))) ownClaimed.add(l.n);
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
    ...data.prs.map((p) => ({ key: `pr:${p.n}`, files: p.files })),
    ...data.leaves.filter((l) => claimed.has(l.n) && !inPr(l.n)).map((l) => ({ key: `leaf:${l.n}`, files: l.touches })),
  ];
  // The open work Next names, only what is surely the owner's: leaves an open pull request of theirs names or their own
  // claim commit holds, then their pull requests that name no open leaf. Any other claim holds its leaf, unnamed.
  const wipLeaves = data.leaves.filter((l) => l.status === 'open' && (inPr(l.n) || ownClaimed.has(l.n))).map((l) => l.n);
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
    if (!p.draft && p.rollup === 'green' && p.mergeable && !p.changesRequested) things.push(owe('merge', { key: `merge:${p.n}`, ...blocks }, `Merge #${p.n} yourself. It is ready and its checks are green. An agent asks you and never merges it.`));
    if (!p.draft && p.rollup === 'red') things.push({ ...owe('red-check', { key: `red-check:${p.n}`, files: p.files, ...blocks }, `Look at the red check on #${p.n}. It is marked ready and a check failed.`), self: `pr:${p.n}` });
    for (const o of p.owed) {
      const fid = typeof o.fid === 'string' && F_ID.test(o.fid) ? o.fid : 'the doc';
      const version = typeof o.version === 'string' && VERSION.test(o.version) ? o.version : 'a version';
      things.push({ ...owe('review-owed', { key: `review-owed:${p.n}:${fid}`, words: `#${p.n} going ready, which the pull-request check holds` }, `Run /review-doc in a fresh session on #${p.n}'s branch. Its feature doc (${fid}) is at ${version}, and no review names that version.`), self: `pr:${p.n}` });
    }
    if (p.unchecked) things.push(owe('review-unchecked', { key: `review-unchecked:${p.n}` }, `Check by hand that #${p.n}'s feature doc has a current review. Status would have to read too many of its files.`));
  }
  const inside = data.shaped.filter((n) => leafSet.has(n));
  const outside = data.shaped.filter((n) => !leafSet.has(n));
  for (const n of inside) things.push(owe('needs-shape', { key: `needs-shape:${n}`, rank: 1, words: CLOSING }, `Shape #${n} in a fresh session with /log-feature #${n}. It reshapes #${n} in place and asks you its open questions.`));
  const outCount = Math.max(outside.length, data.counts.shapeMine - inside.length);
  if (outCount > 3) things.push(owe('needs-shape', { key: 'needs-shape:grouped' }, `Shape the ${outCount} issues of yours marked needs-shape (${outside.slice(0, 3).map((n) => `#${n}`).join(', ')} and ${outCount - 3} more), each in a fresh session with /log-feature #n.`));
  else for (const n of outside) things.push(owe('needs-shape', { key: `needs-shape:${n}` }, `Shape #${n} in a fresh session with /log-feature #${n}. It reshapes #${n} in place and asks you its open questions.`));

  const allDone = data.items.length > 0 && data.items.every((i) => i.found && !i.unplannable && !i.elsewhere) && data.leaves.length > 0 && data.leaves.every((l) => l.status !== 'open');
  return { leaves, inProgress, anyReady: leaves.some((l) => l.ready), pick: pick ? pick.n : null, pickFiles: pick?.touches ?? null, wip, allDone, things };
}

// What an owed row of an item waits on (#706): the item issue's open Blocked by numbers when GitHub was read, else unknown.
// `elsewhere`: the item's issue is in another repository, which the read does not cover.
export function itemWaits(gh, issue, elsewhere = false) {
  if (gh?.state !== 'read') return WAIT_UNKNOWN;
  const i = elsewhere ? null : gh.data.items.find((x) => x.issue === issue);
  if (!i?.found) return WAIT_UNREAD_ISSUE;
  const open = i.blockers.filter((b) => !CLEARS.has(b.status)).map((b) => b.n);
  return open.length ? numberList(open) : null;
}

// The Needs attention line when the read failed (§5).
export const notReadThing = (gh) => owe('github-unread', { key: 'github-unread' }, `${gh.action}. Status did not read GitHub this time (${gh.reason}), so open pull requests and issues are not listed.`);
