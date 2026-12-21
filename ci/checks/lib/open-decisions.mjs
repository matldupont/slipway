// The decisions still open in decisions.md, and which of them are overdue: the one reader `pnpm status` lists them from and
// DC1 fails them from (D-064, #791), so the two never disagree on what is open. No package dependencies, no process.exit.
//
// Open is a `## D-<n> — title *(open…)*` heading at column 0. Read one line at a time, by position after the id: a pattern
// that ran across a line break and retried from every space took the square of a long run of spaces, and status runs in a
// hook with no time limit. `title` and `status` are the record's text: a caller quotes them through excerpt() or not at all.

import { compareMilestones, milestoneId, parseAppetite } from './milestones.mjs';

const HEAD = /^##[ \t]+((P?D)-(\d+))[ \t]+—[ \t]/;
const REOPENED = /^open — reopened (\d{4}-\d{2}-\d{2})(?!\d)/;

// `{ id, key, line, title, status }` for each open decision, in file order; `status` is the text inside `*(…)*`.
export function openDecisions(md) {
  return md.split(/\r?\n/).flatMap((text, i) => {
    const head = text.match(HEAD);
    if (!head) return [];
    const rest = text.slice(head[0].length);
    const at = rest.indexOf('*(open');
    const close = at < 0 ? -1 : rest.indexOf(')', at);
    const title = at < 0 ? '' : rest.slice(0, at).trim();
    if (!title || close < 0 || rest[close + 1] !== '*') return [];
    return [{ id: head[1], key: `${head[2]}-${Number(head[3])}`, line: i + 1, title, status: rest.slice(at + 2, close) }];
  });
}

// The active and closed milestones past the skeleton. A `kind: test` one can run before the skeleton or beside it (#477), so it
// counts only once every skeleton is before it in milestone order and has ended. Any other kind counts, a missing or unknown
// one too, and so does a test milestone with no skeleton or no readable id to compare: what cannot be told is not let through.
function pastSkeleton(milestones) {
  const read = milestones.filter((m) => m.fm);
  const skeletons = read.filter((m) => m.fm.kind === 'skeleton');
  const behind = (s, m) => {
    const [a, b] = [milestoneId(s.fm.id), milestoneId(m.fm.id)];
    return !a || !b || (compareMilestones(a, b) < 0 && ['closed', 'killed'].includes(s.fm.status));
  };
  return read.filter((m) => ['active', 'closed'].includes(m.fm.status) && m.fm.kind !== 'skeleton' && (m.fm.kind !== 'test' || skeletons.every((s) => behind(s, m))));
}

// The open decisions a milestone past the skeleton has overtaken, each with that milestone as `past`. One whose entry holds
// a readable Reopens when: or Closes when: condition says when it returns, so it is not overdue, even once that event has
// happened: status then asks for the re-read (decision-reopens). One marked
// `open — reopened YYYY-MM-DD` is overtaken only by a milestone whose appetite starts after that date: the work under way
// when it reopened is not stopped by it. An appetite that cannot be read starts after nothing here; MS1 fails it
// (appetite/missing, appetite/invalid). `entries` are readDecisions()'s, `milestones` readMilestones()'s.
export function overdueDecisions(open, entries, milestones) {
  const past = pastSkeleton(milestones);
  if (!past.length) return [];
  const deferred = new Set(entries.filter((e) => e.conditions.some((c) => c.kind !== 'changes' && c.readable)).map((e) => e.line));
  return open.filter((o) => !deferred.has(o.line)).flatMap((o) => {
    const reopened = o.status.match(REOPENED)?.[1];
    const by = reopened ? past.find((m) => typeof m.fm.appetite === 'string' && parseAppetite(m.fm.appetite)?.start > reopened) : past[0];
    return by ? [{ ...o, past: by }] : [];
  });
}
