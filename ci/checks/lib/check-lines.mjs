// The `Owed:` and `Ran:` lines under a milestone's Contents items (F-09): which lines are check lines, how one is read
// and what an item still owes. milestones.mjs contents() reads the items and calls these.

import { UNSAFE } from './report.mjs';

// A check line (F-09, dev/features/deferred-checks.md §1) is an indented line starting `owed:` or `ran:`, in any
// letter case, with or without a bullet, a task box or emphasis around the word, and whatever invisible characters
// sit in front of it: the line is tested on a copy with every invisible and format character removed (the joiner
// and the variation selectors report.mjs keeps for emoji included), then trimmed, then cut. The copy is for
// detection only. It is never part of `text`, so the marker still ends the item; it goes to `checks`, read or
// `unreadable`. The same line at column 0, straight after an item or its indented lines, is a forgotten indent:
// unreadable, never dropped. Any other column-0 line is ignored as before.
const CHECK_LINE = /^(?:[-*+]\s+)?(?:\[[ xX]\]\s+)?[*_`]{0,3}(?:owed|ran)[*_`]{0,3}:/i;
const INVISIBLE = new RegExp(`${UNSAFE.source}|[\\u200d\\ufe0e\\ufe0f]`, 'gv');
export const CHECK_MAX = 500;

export const isCheckLine = (line) => CHECK_LINE.test(line.replace(INVISIBLE, '').trimStart().slice(0, CHECK_MAX));
// A line too long to read whole must not lose a part to the cut and keep the rest (#706).
export const partsCut = (line, cut) => line.trim().length > CHECK_MAX && [line, cut].some((l) => NEAR_PART.test(l.slice(l.lastIndexOf(' — ') + 3)));

// One check line, already trimmed and cut, under an item whose marker is `at`. Exactly one of
//   Owed: {check} — {environment}{parts}
//   Ran: {check} — {environment}{parts} {yyyy-mm-dd} pass|fail {comment URL}[ · bug #{n}]
// or null. {parts} is `[ · after #{n}| · after deploy][ · by: you][ · → #{n}]` (#706). The URL is a comment on the
// issue the `→` part names, else the one the marker names (and in its repository, when the marker names one):
// a pull request's comment, another issue's or any other address is not a recorded run. Read by splitting from
// the end, never by a pattern that could backtrack over the line.
// The optional parts after a check line's environment, each at most once, in this order (#706).
const PARTS = /^(?: · after (?:#([1-9]\d{0,8})|(deploy)))?(?: · by: (you))?(?: · → #([1-9]\d{0,8}))?$/;
// One of those parts left inside the environment: a missing or mistyped ` · `. Unreadable, so owed.
const NEAR_PART = /·|→|->|(?<![a-z])(?:by:|by\s+you(?![a-z])|after\s*(?:#|deploy(?![a-z])))/i;
// A part written before the ` — `, where it would be read as the check's text and lost.
const MISPLACED = /·\s*(?:after\s*(?:#|deploy(?![a-z]))|by:|→)/i;
// `{ env, after?, by?, record? }` for the text after the ` — `, or null when a part is nearly one. `after` is an
// issue number or 'deploy'; a part the line does not have is left out.
function readParts(tail) {
  const at = tail.indexOf(' · ');
  const env = (at < 0 ? tail : tail.slice(0, at)).trim();
  const m = PARTS.exec(at < 0 ? '' : tail.slice(at));
  if (!env || !m || NEAR_PART.test(env)) return null;
  const [, n, deploy, by, record] = m;
  return { env, ...(n || deploy ? { after: n ? Number(n) : deploy } : {}), ...(by ? { by } : {}), ...(record ? { record: Number(record) } : {}) };
}
const COMMENT_URL = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d{1,9})#issuecomment-\d{1,20}$/;
function isDay(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const day = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === date;
}
export function readCheck(line, at) {
  const kind = line.startsWith('Owed: ') ? 'owed' : line.startsWith('Ran: ') ? 'ran' : null;
  if (!kind) return null;
  let rest = line.slice(line.indexOf(' ') + 1);
  const run = { date: null, result: null, url: null, bug: null };
  if (kind === 'ran') {
    const bug = rest.match(/ · bug #([1-9]\d{0,8})$/);
    if (bug) rest = rest.slice(0, -bug[0].length);
    const words = rest.split(' ');
    if (words.length < 4) return null;
    [run.date, run.result, run.url] = words.slice(-3);
    run.bug = bug ? Number(bug[1]) : null;
    if (!isDay(run.date) || !['pass', 'fail'].includes(run.result)) return null;
    rest = words.slice(0, -3).join(' ');
  }
  const dash = rest.lastIndexOf(' — ');
  const check = dash < 0 ? '' : rest.slice(0, dash).trim();
  const parts = dash < 0 ? null : readParts(rest.slice(dash + 3).trim());
  if (!check || !parts || MISPLACED.test(check)) return null;
  if (kind === 'ran') {
    const url = run.url.match(COMMENT_URL);
    if (!url || Number(url[2]) !== (parts.record ?? at.issue)) return null;
    if (at.repo && at.repo.toLowerCase() !== url[1].toLowerCase()) return null;
  }
  return { kind, check, ...parts, ...run, line };
}

// The checks an item still owes: every `Owed:` line, every unreadable check line (a line that cannot be read is
// never a pass), and every failed run with no bug named and no pass for the same check text on a later line.
// Read from the last line up, in one pass, so a long list costs no more per line than a short one.
export function owing(item) {
  const passed = new Set();
  const owes = [];
  for (const c of (item.checks ?? []).toReversed()) {
    if (c.kind !== 'ran') owes.push(c);
    else if (c.result === 'pass') passed.add(c.check);
    else if (c.bug === null && !passed.has(c.check)) owes.push(c);
  }
  return owes.reverse();
}
