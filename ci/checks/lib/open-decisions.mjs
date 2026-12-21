// The decisions still open in decisions.md, and which of them are overdue: the one reader `pnpm status` lists them from and
// DC1 fails them from (D-064, #791), so the two never disagree on what is open. No package dependencies, no process.exit.
//
// Open is an entry of readDecisions() with a `*(open…)*` or `_(open…)_` status in its heading, case folded, whatever
// the heading's level or the mark after its id (AR-1 of the 0.5 review). An unclosed one counts: what cannot be told is
// not let through. The status is found by one search over the whole line, never a pattern: one that retried from every
// space took the square of a long run of them, and status runs in a hook with no time limit. `title` and `status` are
// the record's text: a caller quotes them through excerpt() or not at all.

import { isDay } from './decision-text.mjs';
import { LEAD, visible } from './feature-docs.mjs';
import { compareMilestones, milestoneId, parseAppetite } from './milestones.mjs';

const MAX = 500;
// Read on a line cut at MAX. An id of ten digits or more is no entry: its decision is still listed, by its line.
const HEAD = new RegExp(`${LEAD}P?D[-\\u2010-\\u2015\\u2212]`);
const LONG_ID = new RegExp(`${LEAD}P?D-\\d{10}`);
const REOPENED = /^open - reopened (\d{4}-\d{2}-\d{2})(?!\d)/i;

// Where the status that says open starts, just past its `*(` or `_(`; -1 when none does.
const openAt = (text) => {
  for (let at = text.indexOf('(', 1); at >= 0; at = text.indexOf('(', at + 1)) {
    if ('*_'.includes(text[at - 1]) && /^[ \t]{0,20}open/i.test(text.slice(at + 1, at + 25))) return at + 1;
  }
  return -1;
};
const statusOf = (text, at) => {
  const end = text.indexOf(`)${text[at - 2]}`, at);
  return text.slice(at, end < 0 ? undefined : end).trim();
};
// The words between the id and the status, without the mark that follows the id.
const titleOf = (text, at) => {
  let from = text.slice(0, MAX).match(HEAD)?.[0].length ?? 0;
  while (text[from] >= '0' && text[from] <= '9') from++;
  return text.slice(from, at - 2).trim().replace(/^[\u2010-\u2015\u2212:-]/, '').trim();
};

// `{ id, line, title, status, reopened }` for each open decision, in file order. `entries` are readDecisions()'s. `id` is
// `line-<n>` for an id too long to be one, `status` the text inside `*(…)*` as written, and `reopened` the date of
// `open — reopened YYYY-MM-DD`, not yet checked, or null.
export function openDecisions(md, entries) {
  const written = md.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const ids = new Map(entries.map((e) => [e.line, e.id]));
  return visible(md).flatMap(({ line, text }) => {
    const id = ids.get(line) ?? (LONG_ID.test(text.slice(0, MAX)) ? `line-${line}` : null);
    const at = id ? openAt(text) : -1;
    if (at < 0) return [];
    // The words are the line's as written; its folded form only when the status cannot be found there.
    const raw = written[line - 1];
    const rawAt = openAt(raw);
    const [from, start] = rawAt < 0 ? [text, at] : [raw, rawAt];
    return [{ id, line, title: titleOf(from, start), status: statusOf(from, start), reopened: statusOf(text, at).match(REOPENED)?.[1] ?? null }];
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

// The open decisions a milestone past the skeleton has overtaken, each with that milestone as `past`. One whose entry
// holds a readable Reopens when: or Closes when: condition says when it returns, so it is not overdue, even once that
// event has happened: status then asks for the re-read (decision-reopens). One marked `open — reopened YYYY-MM-DD` is
// overtaken only by a milestone whose appetite starts after that date: the work under way when it reopened is not
// stopped by it. A date that is no real day, or is after `today`, waits for nothing (AR-8). An appetite that cannot be
// read starts after nothing here; MS1 fails it (appetite/missing, appetite/invalid). `entries` are readDecisions()'s,
// `milestones` readMilestones()'s, `today` clock.mjs's.
export const overdueDecisions = (open, entries, milestones, today) => decisionDeadlines(open, entries, milestones, today).filter((o) => o.past);

// The same for every open decision, so status says of each line what DC1 does with it: `past` is null until then,
// `deferred` is whether a readable condition says when it returns, and `after` is the date it was marked reopened on, or null.
export function decisionDeadlines(open, entries, milestones, today) {
  const past = pastSkeleton(milestones);
  const conditions = new Set(entries.filter((e) => e.conditions.some((c) => c.kind !== 'changes' && c.readable)).map((e) => e.line));
  return open.map((o) => {
    const deferred = conditions.has(o.line);
    const after = o.reopened && isDay(o.reopened) && o.reopened <= today ? o.reopened : null;
    const by = after ? past.find((m) => typeof m.fm.appetite === 'string' && parseAppetite(m.fm.appetite)?.start > after) : past[0];
    return { ...o, deferred, after, past: (!deferred && by) || null };
  });
}
