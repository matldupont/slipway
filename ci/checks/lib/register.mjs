// A review's findings register (docs/reviews/TEMPLATE.md → Register): `| ID | Finding | Sev | Owner | Blocks |
// Tracker |`. The one reader of it, used by `pnpm status` and R1. Columns are found by their header, as the risks table's
// are, so a review written before the Tracker column existed still parses. A Tracker cell counts as filled by the
// rule the risks table uses (lib/risks.mjs): it names an issue, a PRD open decision or a decision.

import { plain, section, table } from './markdown.mjs';
import { MILESTONE_ID, milestoneId } from './milestones.mjs';
import { filled, TRACKER } from './risks.mjs';

const COLUMNS = [
  ['id', /^id$/i],
  ['sev', /^sev/i],
  ['blocks', /^block/i],
  ['tracker', /^track/i],
];

// The severity is the cell's first word: `S1`, and also `S1 / money` or `S0 (blocker)`.
const SEVERITY = /^(S[0-3])(?![\w])/i;

// A Tracker cell longer than this is not read: the patterns that read it can retry the rest of the text from every
// position, so a review in a pull request could make status slow with one long cell. Such a cell counts as not
// tracked, so the error is one extra line, never a finding left out. No other cell is cut: a cut could split a
// token and name another milestone.
const MAX_TRACKER = 200;

// `state` is one of
//   none        the review has no Register section, or the section holds no table
//   unparsed    a table with no ID or Sev header
//   ok          `rows` holds one entry per row with a severity cell; `hasTracker` is false when the table has no Tracker
//               header; `skipped` counts the rows whose severity cell reads none of S0 to S3
// A row: `{ id, sev, blocks, tracked }`. `id` and `blocks` are the cells as written (plain text); `sev` is S0 to
// S3, or null when the cell reads none of them (`High`, `P0`): such a row counts as severe, the safe mistake (AR-3 of
// F-17 0.13's review), so writing another word never takes a finding out of the check; `tracked` is true when the Tracker cell is filled with a tracker. A row with an empty Sev cell (the
// template's row) is no finding. Only the first table of the section is read.
export function readRegister(md) {
  const t = table(section(md, 'Register', 2) ?? '');
  if (!t) return { state: 'none', rows: [], hasTracker: false, skipped: 0 };
  const at = Object.fromEntries(COLUMNS.map(([key, re]) => [key, t.header.findIndex((h) => re.test(h))]));
  const hasTracker = at.tracker >= 0;
  if (at.id < 0 || at.sev < 0) return { state: 'unparsed', rows: [], hasTracker, skipped: 0 };
  const rows = [];
  let skipped = 0;
  for (const c of t.rows) {
    if (c.every((x) => /^:?-+:?$/.test(x))) continue; // a stray separator line
    const said = plain(c[at.sev] ?? '');
    const sev = said.match(SEVERITY)?.[1].toUpperCase() ?? null;
    if (!said) continue;
    if (!sev) skipped++;
    const tracker = hasTracker ? c[at.tracker] ?? '' : '';
    rows.push({
      id: plain(c[at.id] ?? ''),
      sev,
      blocks: at.blocks >= 0 ? plain(c[at.blocks] ?? '') : '',
      tracked: tracker.length <= MAX_TRACKER && filled(tracker) && TRACKER.test(plain(tracker)),
    });
  }
  return { state: 'ok', rows, hasTracker, skipped };
}

// The milestone ids a Blocks cell names, as `M<n>` and `M<n>.<k>` tokens only: free text is never guessed at. A
// full stop after an id ends a sentence (`blocks M1.`), and `M1.1.1` names no milestone.
const NAMED = new RegExp(`\\b${MILESTONE_ID}\\b(?![.\\d]*\\.\\d)`, 'g');
export const milestonesNamed = (blocks) => [...new Set([...blocks.matchAll(NAMED)].map((m) => m[0]))];

// The S0 and S1 findings of a register (readRegister()'s) with no tracker, and those whose severity reads none of S0 to S3, each with what holds it (D-065, #791): the one
// reader status lists them from and R1 fails them from. A register with no Tracker column tracks nothing, so each of
// them counts. `milestones` is `[{ id, status }]`, ids as milestoneId() gives them.
//   { row, held, past }   `held` the milestones its Blocks cell names that a file has and that are active or closed;
//                         `past` the closed milestone whose event has happened, or null while none has: the
//                         first closed one it names; or, when it names none that can still close (no id, an id no file
//                         has, or a killed one), the first closed milestone there is
export function untrackedSevere(register, milestones) {
  const closed = milestones.filter((m) => m.status === 'closed');
  const byId = new Map(milestones.map((m) => [m.id, m]));
  return register.rows.filter((row) => !row.tracked && (row.sev === 'S0' || row.sev === 'S1' || row.sev === null)).map((row) => {
    const named = milestonesNamed(row.blocks).map((id) => byId.get(milestoneId(id))).filter((m) => m && m.status !== 'killed');
    const past = (named.length ? named : closed).find((m) => m.status === 'closed');
    return { row, held: named.filter((m) => m.status === 'active' || m.status === 'closed'), past: past ?? null };
  });
}

// A review of an earlier PRD version (AR-2 of F-17 0.13's review, D-065). Moving the PRD's version must not drop its
// untracked severe findings, so R1 and status still read such a review when it was written on or after CARRY_SINCE, the
// day D-065 was decided (scripts/plan.test.mjs holds the two equal), or when its `Review date:` cannot be read: what cannot
// be told is not let through. Older reviews are not read, so a sync turns no project red on findings nobody planned.
export const CARRY_SINCE = '2026-12-21';
const REVIEW_DATE = /^Review date:[ \t]*(\d{4}-\d{2}-\d{2})(?!\d)/m;
const isDay = (d) => { const t = new Date(`${d}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };
export function readsPrior(md) {
  const head = md.split(/^## /m)[0];
  const d = head.match(REVIEW_DATE)?.[1];
  return !d || !isDay(d) || d >= CARRY_SINCE;
}
// The rows of an earlier version's register still owed: those no current review carries. A current review carries a finding
// when its register has a row with the same ID whose severity is S0, S1 or unread, so that row is checked in its place.
export function notCarried(prior, current) {
  const carried = new Set(current.flatMap((r) => r.rows.filter((x) => x.sev !== 'S2' && x.sev !== 'S3').map((x) => x.id)));
  return { ...prior, rows: prior.rows.filter((row) => !carried.has(row.id)) };
}
