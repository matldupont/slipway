#!/usr/bin/env node
// DC1 — a decision names the feature it changes, never a milestone item by its position (F-15 §5,
// dev/features/owed-decisions.md).
//
// Shaping reorders a milestone's Contents, and a decision that says "M2 item 4" then points at another item with
// nothing to say so. The feature id stays put: `Amends: F-07` under the decision, which `pnpm status` reads.
//
//   decisions.md#decision/position/<id>     exit 1: the entry's heading or body says `M<n> item <k>`, `M<n>'s item <k>`,
//                                           `M<n> Contents item <k>`, `M<n>'s Contents item <k>` or `item <k> of M<n>`,
//                                           outside code spans and fenced blocks (a quoted shape explains the rule), with
//                                           `M<n>` an `M2` or an inserted `M1.1` (#476). One
//                                           finding per entry, at its first match in a milestone that is not closed or
//                                           killed (those items never move); the detail names the feature that item
//                                           builds today, read from the milestone, says to quote the item's words when it
//                                           cites none, or says there is no such item
//   decisions.md#decision/open/<id>         exit 1: an open decision with no readable Reopens when: or Closes when:, once a
//                                           milestone past the skeleton is active or closed. One marked `open — reopened
//                                           YYYY-MM-DD` waits for such a milestone whose appetite starts after that date, when
//                                           it is a real day and not after today. An id over nine digits prints as line-<n>
//   decisions.md#decision/uncited/<id>/<F-n>  exit 1: an Amends: feature nothing names, once a milestone that builds it closed (a moved
//                                           item does not count)
//   decisions.md#decision/unreadable/<id>   a condition or Amends: line status cannot read, the entries status groups in its
//                                           Unreadable line: a warning, and exit 1 once any milestone is closed
//   decisions.md#decision/stray             condition lines under no decision, by line number: the same two steps
//   <folder>#decision/folder                exit 1: a planning folder that is a link, under one or not a folder, so the
//                                           decisions that read it are not checked
//                                           (these five are D-064; status lists each from the same readers)
//   decisions.md#decision/starts/<id>       a Starts: line that cannot be read, so it starts no test milestone: a warning,
//                                           never red (K1 names it on the milestone it should start, #503)
//   info line                               never red: the decisions that say when they reopen or close in prose only, and those
//                                           waiting on an issue status cannot see, by id and nothing else (build step 4)
//   broken                                  exit 2: no decisions.md, or one that is not a regular file. A project is
//                                           seeded with it, and a check that cannot see passes nothing
//
// The record is read through lib/decisions.mjs, the one reader status uses too, and the milestones through
// readMilestones(). A detail prints ids, numbers and a milestone's file name, never the record's text.
//
//   node ci/checks/meta/dc1-decisions.mjs <root>

import { today as localToday } from '../lib/clock.mjs';
import { fid, readDecisions } from '../lib/decisions.mjs';
import { citedFeatures, contents, milestoneId, readMilestones } from '../lib/milestones.mjs';
import { openDecisions, overdueDecisions } from '../lib/open-decisions.mjs';
import { report } from '../lib/report.mjs';
import { readPlain } from '../lib/review-header.mjs';

const root = process.argv[2] ?? '.';
const record = readDecisions(root);
const unit = `decisions.md (${record.entries.length} ${record.entries.length === 1 ? 'entry' : 'entries'})`;
if (record.missing) process.exit(report({ id: 'DC1', claim: '', scanned: 0, unit, broken: `decisions.md ${record.missing}` }));

const { milestones } = readMilestones(root);
const withId = (id) => milestones.filter((x) => milestoneId(x.fm?.id) === id);
const milestone = (id) => withId(id)[0];
// A closed or killed milestone is never reshaped, so its items cannot move (the owner, 2026-10-15). Every document with
// the id must be, so a second, closed one (`id: M01` beside `id: M1`) settles nothing; MS1 fails the pair as id/duplicate.
const settled = (id) => withId(id).length > 0 && withId(id).every((m) => ['closed', 'killed'].includes(m.fm.status));
const item = (id, k) => {
  const m = milestone(id);
  const it = m && contents(m.md).find((i) => i.n === k);
  return it ? { file: m.file, features: [...new Set(citedFeatures(it.text.slice(0, 500)))] } : null;
};

const findings = [];
for (const e of record.entries) {
  const p = e.positions.find((x) => !settled(x.milestone));
  if (!p) continue;
  const at = `${p.milestone} item ${p.item}`;
  const detail = `A decision names ${at} (line ${p.line}), and items move when a milestone is reshaped.`;
  const noItem = `A decision names ${at} (line ${p.line}), but there is no such item to read a feature from.`;
  const found = item(p.milestone, p.item);
  const fs = found?.features.map(fid).join(', ');
  // An item with no feature is named by its words (the owner, 2026-10-15): the detail says so, and prints none of them.
  const fix = !found
    ? `Write \`Amends: F-<n>\` for the feature that item built, and name it in place of ${at}.`
    : fs
      ? `Write \`Amends: ${fs}\` under that decision, and name the feature in place of ${at}, which builds it today.`
      : `Say what the item does in place of "${at}", or cite its feature once it has one.`;
  findings.push({ where: `decisions.md#decision/position/${e.id}`, detail: found ? detail : noItem, fix });
}

// What the record still owes, each at its milestone event (D-064). A milestone is named by its id in its plain shape.
const at = (m) => milestoneId(m.fm.id) ?? 'A milestone';
for (const o of overdueDecisions(openDecisions(readPlain(root, 'decisions.md') ?? '', record.entries), record.entries, milestones, localToday(root))) {
  findings.push({
    where: `decisions.md#decision/open/${o.id}`,
    detail: `A decision (line ${o.line}) is still open and does not say when it returns, and ${at(o.past)} is ${o.past.fm.status}.`,
    fix: "Name the event or date that brings it back on a `Reopens when:` line under its heading, or answer it: either is the owner's call (/clarify asks).",
  });
}
for (const o of record.owedAtClose()) {
  findings.push({
    where: `decisions.md#decision/uncited/${o.id}/${fid(o.feature)}`,
    detail: `${o.milestone ?? 'A milestone'} built ${fid(o.feature)} and is closed, and nothing for that feature names the decision that changes it.`,
    fix: "Write what the decision changes into the feature's doc, and name the decision there.",
  });
}
for (const dir of record.unreadFolders()) {
  findings.push({
    where: `${dir}#decision/folder`,
    detail: `${dir} is a link, sits under one or is not a folder, so the decisions that read it are not checked.`,
    fix: `Put a plain folder back at ${dir} and at each folder above it, from git and never by copying what a link points to.`,
  });
}

// A line nothing can read never fires. It is a warning while the first milestones run, and fails once one has closed.
const warnings = [];
const late = milestones.some((m) => m.fm?.status === 'closed') ? findings : warnings;
late.push(...record.unreadable().map((u) => ({
  where: `decisions.md#decision/unreadable/${u.id}`,
  detail: `A decision (line ${u.line}) has a condition or Amends: line that status cannot read.`,
  fix: !u.amends
    ? "Say which event or date brings it back, in the form status reads (the owner's call if it is open), or move it into the entry's prose if it is already made."
    : u.returns
      ? "Name each feature it changes as `F-<n>` on its `Amends:` line, and say which event or date brings it back (the owner's call if it is open)."
      : 'Name each feature it changes as `F-<n>` on its `Amends:` line, with nothing else on that line.',
})));
if (record.strays.length) {
  const n = record.strays.length;
  late.push({
    where: 'decisions.md#decision/stray',
    detail: `${n > 1 ? 'Lines' : 'Line'} ${record.strays.slice(0, 20).join(', ')}${n > 20 ? ` and ${n - 20} more` : ''} of decisions.md ${n > 1 ? 'hold conditions' : 'holds a condition'} under no decision heading that can be read.`,
    fix: "Move each one under its decision's heading, or correct the id or the fence that cut that heading off.",
  });
}

// A malformed Starts: line is not a condition, so the lines above never name it (#503). One warning per decision; K1 holds
// the milestone. A line in a closed ``` fence is an example. A well-formed line that a comment or a fence above it keeps
// unread is not warned about here.
for (const e of record.entries) {
  const [first, ...more] = e.starts.filter((s) => s.malformed);
  if (!first) continue;
  warnings.push({
    where: `decisions.md#decision/starts/${e.id}`,
    detail: more.length
      ? `A decision has ${more.length + 1} Starts: lines that cannot be read, the first on line ${first.line}, so they start no test milestone.`
      : `A decision has a Starts: line (line ${first.line}) that cannot be read, so it starts no test milestone.`,
    fix: 'Write it as `Starts: M<n> · RISK-n`, alone on its line, when the owner started one.',
  });
}

// The two counts /close-milestone's retro reads, ids only: a prose condition nothing reads, and an issue closed by hand.
const ids = (xs) => (xs.length ? `${xs.length > 20 ? `${xs.slice(0, 20).join(', ')} and ${xs.length - 20} more` : xs.join(', ')} (${xs.length})` : 'none');
console.log(`DC1: info — in prose only: ${ids(record.proseCount())}; waiting on an issue: ${ids(record.awaitingIssue())}`);

process.exit(
  report({
    id: 'DC1',
    claim: 'no decision names a milestone item by its position outside code, and none is open, uncited or unreadable past its milestone event; before a milestone closes, a line status cannot read is only warned',
    scanned: 1,
    unit,
    findings,
    warnings,
  })
);
