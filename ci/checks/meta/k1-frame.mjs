#!/usr/bin/env node
// K1 — frame before build.
//
// docs/product/FRAME.md says whose job the product does, the one question it answers, and
// what could kill it. K1 makes the frame a precondition of building, in three tiers:
//
// Always, milestone or not:
//   frontmatter/unreadable a header line holds a lone carriage return, which readers can split two ways (#495)
//   status/unknown         `status` is not draft or framed
//   parked/incomplete      a [PARKED: …] question is missing its working assumption, the cost if it
//                          is wrong, or where it is tracked (#12, owner/repo#12, OD-3, D-7). Read in every docs/**/*.md
//                          but TEMPLATE.md, the files status lists parked questions from (lib/doc-files.mjs, #612)
//   parked/deadline        a parked question has two `by` parts, or a `by` part that names no milestone
//   parked/unread          FRAME.md holds a parked marker and is not a regular file at that exact name, or is
//                          reached through a link, so its parked questions are not read as FRAME.md's.
//   parked/unclosed        a line opens a parked marker and does not close it: status reads a question on one line
//                          only, so a wrapped marker would be read by neither. An opener alone in
//                          inline code fails too, and its message says how to write it as prose.
//   risk/header            the Risks table has no readable column for ID, Category, Threshold or Result:
//                          a renamed header whose template position another column holds, or whose
//                          position an added column has shifted. Reported before any milestone, since
//                          once one is underway the risk findings below would read the wrong cells.
//   risk/no-threshold      a risk has a Result but no Threshold — the bar was set after the
//                          test, so the test could not fail. Not for a value risk settled by
//                          experience: its `Wrong if:` line is its bar. Experience settles only a value
//                          risk, so on any other risk it is an ordinary Result, and the message says why.
//   risk/experience-rationale
//                          a value risk's Result starts with `experience` but names none of the three
//                          reasons: table stakes, creator is the user, domain expertise (D-019)
//   risk/no-refutation     a value risk is settled by experience, but no `Wrong if:` line in its
//                          evidence says what would prove it wrong
//
// Once any milestone is closed, every parked question names the milestone it must be answered by (#612):
//   parked/deadline        it has no `by M<n>` part, or its part names a closed or killed milestone, or one no file in
//                          docs/milestones has. Closing a milestone a question names fails here until the question is
//                          answered, or the owner names a later milestone for it (/close-milestone §2).
//
// Once any milestone is active or closed, the frame must be finished:
//   status/draft           a milestone is underway but FRAME.md is still `status: draft`
//   section/<Name>         Job story, The question it answers, or Risks is missing or empty
//   job/shape              the job story is not "When …, I want to …, so I can …"
//   placeholder/present    a template placeholder or [NEEDS CLARIFICATION] is still in the text
//   risk/untracked         a value risk has no Result and names no tracker: the issue, D- or OD- entry
//                          where its test is being run (FRAME's Tracker column, or a `Tracked:` line in
//                          its evidence file). Untested is fine while the skeleton is built; untested
//                          with nobody running the test is how a risk is forgotten.
//
// Once a milestone that is not the walking skeleton (kind other than `skeleton`) is active
// or closed, every value risk must have been tested:
//   risk/unresolved        a risk tagged value has no Result (a PD-<n> override counts, and so does
//                          experience with what would prove it wrong written down). A `kind: test` milestone
//                          is not held by a risk its `tests:` line names: it exists to run that test. It is
//                          held by every other untested value risk, and it frees no other milestone.
//
// A `kind: test` milestone (#477), shaping, active or closed (killed needs nothing):
//   risk/test-target       its `tests:` line is missing or empty, or names a word that is not a RISK-n id, a
//                          risk FRAME's Risks table does not have, or a risk that is not a value risk; or,
//                          while shaping or active, a risk that already has a Result. A shaping milestone
//                          whose `tests:` still holds a template placeholder is not read yet. Active or closed,
//                          it names the decision that started it on a `decided: PD-<n>` (or D-<n>) line: an entry
//                          whose first heading clause is decided or accepted, with a `Starts: <this id> · RISK-n`
//                          line naming the same risks as `tests:` (decisions.mjs → testStart). Declaring one is
//                          the owner's call (D-047). Only then does it free those risks.
//   risk/test-unfinished   it is closed, and a value risk it tests still has no Result
//
// Once the first milestone past the skeleton, or a later one, is active or closed, with or without a `Resolves by` column:
//   risk/existential       an untested existential risk (its Impact cell starts with the word) is due after the first
//                          milestone past the skeleton, at no milestone, or is not in the PRD's table, and that
//                          milestone or a later one is active or closed (D-065, lib/first-bet.mjs, which status warns
//                          from before then). A test milestone started for the risk, or a killed one, is not that
//                          milestone. A risk reported as risk/unresolved or risk/overdue is not reported twice. Unlike
//                          risk/overdue, it needs no Resolves by column: with none, or no PRD, nothing schedules the test,
//                          so the risk is due at the first bet, and deleting the column never turns this off.
//
// Where the PRD's risk table has a `Resolves by` column, its deadlines hold too, for every category:
//   risk/overdue           the PRD says `before Mn`, Mn or a later milestone is active or closed, and
//                          FRAME records no Result (a PD-<n> override counts) — or has no row for the risk
//                          at all. A value risk already reported as risk/unresolved is not reported twice.
//                          Deadlines that name no milestone (`with RISK-1`, `before first live charge`)
//                          are not checked here.
//
// An open question ([NEEDS CLARIFICATION]) in a planning document other than FRAME.md and the PRD (D-065,
// lib/open-questions.mjs, which status lists them from):
//   question/open          in a milestone's file, once that milestone is active or closed; in a feature doc, once a
//                          milestone that built the feature is closed; in any other document, once any milestone is
//                          closed. Never in docs/reviews/: a review is a record. One finding per file.
//
// A question you can build without is parked, not unresolved:
//
//   [PARKED: which channels? · assume: SDLA network only · if wrong: the sample is not strangers · #12 · by M3]
//
// Parked questions do not block the frame. The working assumption, the cost and the tracker are what
// make that honest, so K1 requires all three. The `by` part is the backstop: once a milestone has closed, a parked
// question with no milestone to be answered by could stay parked until the project ends, so K1 asks for one. A question with no honest working assumption stays
// [NEEDS CLARIFICATION] and blocks — that is the point of the distinction.
//
// WHY: when no document names the question the product answers, scope follows the
// loudest idea, the primary user drifts between PRD revisions, and the feature that
// justified the work waits behind everything else. Agents make building cheap; they do not make it
// right. The riskiest assumption is tested before production code, against a bar written
// down first.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { frontmatter, isUnreadable } from '../lib/frontmatter.mjs';
import { CODE_SPAN, placeholderLines, placeholderText, plain, section } from '../lib/markdown.mjs';
import { readDecisions, testStart } from '../lib/decisions.mjs';
import { existentialRisks } from '../lib/first-bet.mjs';
import { compareMilestones, MILESTONE_ID, milestoneId, readMilestones, TESTS_MAX, testsLine } from '../lib/milestones.mjs';
import { openQuestions, questionDeadlines, readDocs } from '../lib/open-questions.mjs';
import { excerpt, report } from '../lib/report.mjs';
import { EXPERIENCE, filled, readDeadlines, readRisks, TRACKER } from '../lib/risks.mjs';

// A Result quoted in a finding, cut like a parked question, by code point so a character is never split.
// report() escapes what it prints.
const quote = (s) => {
  const chars = Array.from(s);
  return chars.length > 60 ? `${chars.slice(0, 60).join('')}…` : s;
};

const root = process.argv[2] ?? '.';
const rel = 'docs/product/FRAME.md';
const path = join(root, rel);
const UNIT = 'frame document';

if (!existsSync(path)) {
  process.exit(report({ id: 'K1', claim: '', scanned: 0, unit: UNIT, broken: `${rel} does not exist` }));
}

const md = readFileSync(path, 'utf8');
// Comments blanked, a marker whole inside inline code dropped (lib/markdown.mjs, shared with F1).
const text = placeholderText(md);
const fm = frontmatter(md) ?? {};
const { milestones } = readMilestones(root);
const underway = milestones.filter((m) => m.fm && (m.fm.status === 'active' || m.fm.status === 'closed'));
const pastSkeleton = underway.filter((m) => m.fm.kind !== 'skeleton');
// What each test milestone is started for (#477): decisions.md is read only when there is one.
let decisionsByKey;
const decisionOf = (key) => (decisionsByKey ??= new Map(readDecisions(root).entries.map((e) => [e.key, e]))).get(key);
const starts = new Map(milestones.map((m) => [m, m.fm ? testStart(m.fm, decisionOf) : null]));

const findings = [];
// The risks reported as risk/unresolved, so a PRD deadline is not reported twice for one (risk/overdue).
const unresolved = new Set();
const overdue = new Set();
const add = (where, detail) => findings.push({ where, detail });

// A parked question carries its working assumption, the cost if it is wrong, and a tracker; once a milestone has closed,
// also the milestone it must be answered by (#612). Read in every file status lists parked questions from
// (lib/doc-files.mjs), each with comments blanked and a marker whole inside inline code dropped, as FRAME.md is.
const closedAny = milestones.some((m) => m.fm?.status === 'closed');
// Every status an id has: two files with one id (MS1's id/duplicate) count as closed when either is.
const statusOf = new Map();
for (const m of milestones) if (milestoneId(m.fm?.id)) statusOf.set(milestoneId(m.fm.id), [...(statusOf.get(milestoneId(m.fm.id)) ?? []), m.fm.status]);
const ended = (id) => ['closed', 'killed'].find((s) => statusOf.get(id).includes(s));
const BY = new RegExp(`^by\\s+(${MILESTONE_ID})$`, 'i');
// Parked questions are read through no link, as status reads them (docFiles()). A FRAME.md reached through one is said
// to be unread, never passed in silence.
const docs = readDocs(root);
if (!docs.some((d) => d.path === rel) && /\[PARKED:/.test(text)) {
  add('FRAME.md#parked/unread', `${rel} is not a regular file at that exact name, or is reached through a link, so its parked questions are not read as ${rel}'s: make it a regular file at that exact name`);
}
for (const { path: relFile, lines } of docs) {
  // One line at a time, as status reads them: a marker left open on one line never takes in the next one.
  for (const [i, line] of lines.entries()) for (const m of line.matchAll(/\[PARKED:([^\]]*)\]/g)) {
    const body = m[1];
    const at = `${relFile}:${i + 1}`;
    const shown = `"${excerpt(body)}" (${at})`;
    const missing = [
      !/\bassume:\s*\S/i.test(body) && 'assume: <what you build on>',
      !/\bif wrong:\s*\S/i.test(body) && 'if wrong: <the cost>',
      !TRACKER.test(body) && 'a tracker (an issue like #12, or a decision id from decisions.md or the PRD)',
    ].filter(Boolean);
    if (missing.length) add(`${relFile === rel ? 'FRAME.md' : at}#parked/incomplete`, `parked question ${shown} is missing ${missing.join(', ')}`);
    // The question is the first part; a later part that starts with `by` is its deadline.
    const bys = body.split('·').slice(1).map((p) => p.trim()).filter((p) => /^by(?![-\w])/i.test(p));
    const by = bys.length === 1 ? BY.exec(bys[0])?.[1] : undefined;
    const id = by && milestoneId(by);
    const why = bys.length > 1
      ? `has ${bys.length} by parts: keep one, the milestone the owner says it is due by`
      : bys.length === 1 && !id
        ? `has a by part that names no milestone: write the milestone the owner says as by M<n>, as in by M3 or by M1.1`
        : !closedAny
          ? null
          : !id
            ? 'names no milestone it must be answered by, and a milestone has closed: ask the owner which milestone it is due by, and add it as a by M<n> part'
            : !statusOf.has(id)
              ? `is due by ${id}, which no file in docs/milestones has: ask the owner which milestone it is due by`
              : ended(id)
                ? `is due by ${id}, which is ${ended(id)}: answer it, or ask the owner for a later milestone to name in its by part`
                : null;
    if (why) add(`${at}#parked/deadline`, `parked question ${shown} ${why}`);
  }
  // A marker opened and not closed on its line: read by nothing, so never a silent pass. An opener that sits only in
  // inline code still fails, and is told as the prose it most likely is.
  const opens = (s) => s.replace(/\[PARKED:[^\]]*\]/g, '').includes('[PARKED:');
  for (const [i, line] of lines.entries()) if (opens(line)) {
    const at = `${relFile}:${i + 1}`;
    add(`${at}#parked/unclosed`, opens(line.replace(/``[^\n]*?``/g, '').replace(CODE_SPAN, ''))
      ? `a parked question opens on ${at} and has no closing ] on that line: keep it on one line, as pnpm status reads it, so its parts are checked`
      : `inline code on ${at} holds [PARKED: with no closing ]: if it explains the syntax, put the whole marker, closing ] included, inside the inline code; if it is a question, take it out of the inline code and close it on that line`);
  }
}

if (isUnreadable(fm)) {
  add('FRAME.md#frontmatter/unreadable', 'a line in its frontmatter holds a carriage return with no line feed after it, so readers disagree on its keys: save the file with LF or CRLF line endings');
} else if (fm.status !== 'draft' && fm.status !== 'framed') {
  add('FRAME.md#status/unknown', `status "${fm.status ?? ''}" is not draft or framed`);
}

if (underway.length) {
  const names = underway.map((m) => m.fm.id).join(', ');
  if (fm.status === 'draft') add('FRAME.md#status/draft', `${names} underway while docs/product/FRAME.md is still a draft: finish it and set status: framed`);
  for (const s of ['Job story', 'The question it answers', 'Risks']) {
    const body = section(md, s, 2);
    if (body === null || body === '') add(`FRAME.md#section/${s}`, `## ${s} is missing or empty`);
  }
  const job = section(md, 'Job story', 2);
  if (job && !/\bwhen\b[\s\S]*\bwant\b[\s\S]*\bso\b/i.test(job)) {
    add('FRAME.md#job/shape', 'the job story must read "When …, I want to …, so I can …"');
  }
  const open = placeholderLines(text);
  if (open.length) add('FRAME.md#placeholder/present', `line${open.length > 1 ? 's' : ''} ${open.join(', ')} of docs/product/FRAME.md still hold${open.length > 1 ? '' : 's'} a placeholder or [NEEDS CLARIFICATION]: answer or park each (/clarify), then set status: framed`);
}

// Risk table rows, read by column header: | RISK-n | … | Category | … | Threshold | Result | Tracker |
const { rows: risks, missing } = readRisks(root, md);
if (missing.length) {
  add('FRAME.md#risk/header', `the Risks table in docs/product/FRAME.md has no readable ${missing.join(', ')} column: use the template's headers (ID … Category … Threshold … Result … Tracker)`);
}

for (const r of risks) {
  // Settled by experience: one of three reasons, and what would prove it wrong. A reason off the list is
  // reported alone, not also as missing its refutation or its Threshold.
  if (r.claimsExperience && !r.experience) {
    add(`${r.id}#risk/experience-rationale`, `is settled by experience, but "${quote(plain(r.result))}" is not one of: table stakes, creator is the user, domain expertise — write which one in the Result column of docs/product/FRAME.md's Risks table, or clear it and run a test`);
  } else if (r.experience && !r.refutation) {
    add(`${r.id}#risk/no-refutation`, `is settled by experience (${r.experience.rationale}), but its evidence names nothing that would prove it wrong — add a \`Wrong if:\` line under ${r.id} in docs/product/evidence/ (its ${r.id}-… file, or its \`### ${r.id}\` heading in a shared one), or run a test`);
  }
  if (r.tested && !r.claimsExperience && !filled(r.threshold)) {
    const why = EXPERIENCE.test(plain(r.result ?? '')) ? ` (experience settles only a value risk, and ${r.id} is ${quote(plain(r.category ?? '')) || 'uncategorised'})` : '';
    add(`${r.id}#risk/no-threshold`, `has a Result but no Threshold${why}: the bar must be written before the test — write the Threshold it was measured against, or clear the Result and run the test again`);
  }
  // A test milestone is not held by a risk it names (#477); it is held by every other one.
  const holders = pastSkeleton.filter((m) => !starts.get(m)?.released.includes((r.id ?? '').toUpperCase()));
  if (holders.length && r.value && !r.tested) {
    unresolved.add((r.id ?? '').toUpperCase());
    // A test milestone frees only itself (#529): the holders that are one can take the risk, and no test milestone frees the others.
    const testers = holders.filter((m) => m.fm.status === 'active' && starts.get(m));
    const others = holders.filter((m) => !testers.includes(m));
    const named = (list) => list.map((m) => m.fm.id).join(', ');
    const route = [
      testers.length && `The owner can name ${r.id} on the tests: and Starts: lines of ${named(testers)} (D-047), which frees no other milestone.`,
      others.length && `A \`kind: test\` milestone frees only itself, so running the test in one does not clear this for ${named(others)} (D-047).`,
    ].filter(Boolean).join(' ');
    add(`${r.id}#risk/unresolved`, `value risk untested while ${named(holders)} is underway: record its Result in FRAME's Risks table, or record a decision in decisions.md to build ahead (cost if wrong, and what reopens it) and put its id in the Result. ${route}`);
  }
  if (underway.length && r.value && !r.tested && !r.tracker) {
    add(`${r.id}#risk/untracked`, `value risk has no Result and no tracker while ${underway.map((m) => m.fm.id).join(', ')} ${underway.length > 1 ? 'are' : 'is'} underway: name the issue running its test in FRAME's Tracker column (#n), or in a \`Tracked: #n\` line in its docs/product/evidence/ file`);
  }
}

// A test milestone names the value risks it runs and the decision that started it, and closes only once each risk has a
// Result.
for (const m of milestones.filter((x) => x.fm && ['shaping', 'active', 'closed'].includes(x.fm.status))) {
  const t = testsLine(m.fm);
  if (!t || (t.placeholder && m.fm.status === 'shaping')) continue;
  const where = `${m.fm.id}#risk/test-target`;
  if (t.placeholder) {
    add(where, `is ${m.fm.status}, and its tests: line still holds a template placeholder: name the value risks it runs (tests: RISK-1)`);
    continue;
  }
  const causes = [];
  if (m.fm.status === 'active' || m.fm.status === 'closed') causes.push(...starts.get(m).causes);
  if (t.long) causes.push(`its tests: line is longer than ${TESTS_MAX} characters, so it is not read: name only the risk ids`);
  else if (!t.ids.length && !t.other.length) causes.push('it has no tests: line naming the value risks it runs (tests: RISK-1)');
  if (t.other.length) causes.push(`"${quote(t.other.join(' '))}" is not a RISK-n id`);
  const untested = [];
  for (const id of t.ids) {
    const r = risks.find((x) => (x.id ?? '').toUpperCase() === id);
    if (!r) causes.push(`${id} is not in FRAME's Risks table`);
    else if (!r.value) causes.push(`${id} is not a value risk, and K1 holds no milestone for one: test it without a test milestone`);
    else if (r.tested && m.fm.status !== 'closed') causes.push(`${id} already has a Result, so there is nothing left to test: ${m.fm.status === 'active' ? `close ${m.fm.id} in the change that records it` : `kill ${m.fm.id}, or name only untested risks`}`);
    else if (!r.tested) untested.push(id);
  }
  if (causes.length) add(where, `a test milestone names, on its tests: line, untested value risks from FRAME, and on its decided: line the decision that started it: ${causes.join('; ')}`);
  if (m.fm.status === 'closed' && untested.length) {
    add(`${m.fm.id}#risk/test-unfinished`, `is closed, but ${untested.join(', ')} ${untested.length > 1 ? 'have' : 'has'} no Result: record each in FRAME's Risks table, or reopen ${m.fm.id}`);
  }
}

// PRD deadlines: `before Mn` is due once Mn, or any later milestone (M1.1 is later than M1), is underway — a skipped or killed
// Mn does not defer it — whatever the risk's category.
const prdPath = join(root, 'docs', 'PRD.md');
const deadlines = existsSync(prdPath) ? readDeadlines(readFileSync(prdPath, 'utf8')) : null;
for (const [id, d] of deadlines ?? []) {
  const due = d.before && underway.find((m) => compareMilestones(m.fm.id, d.before) >= 0);
  if (!due) continue;
  const r = risks.find((x) => (x.id ?? '').toUpperCase() === id);
  if (r?.tested || unresolved.has(id)) continue;
  overdue.add(id);
  add(`${id}#risk/overdue`, r
    ? `the PRD says it resolves ${d.cell}, and ${due.fm.id} is ${due.fm.status}: record its Result in FRAME, or record a decision in decisions.md to build ahead (cost if wrong, and what reopens it) and put its id in the Result`
    : `the PRD says it resolves ${d.cell}, and ${due.fm.id} is ${due.fm.status}, but FRAME's Risks table has no ${id} row: add one with its Threshold, then its Result`);
}

// An existential risk whose test is not due before the first bet, once a bet is underway (D-065).
const freed = (m, r) => Boolean(starts.get(m)?.released.includes((r.id ?? '').toUpperCase()));
const byFm = new Map(milestones.filter((m) => m.fm).map((m) => [m.fm, m]));
for (const { risk, past } of existentialRisks({ risks, deadlines, fms: [...byFm.keys()], frees: (f, r) => freed(byFm.get(f), r) })) {
  const id = (risk.id ?? '').toUpperCase();
  if (!past || unresolved.has(id) || overdue.has(id)) continue;
  findings.push({
    where: `${risk.id}#risk/existential`,
    detail: `This existential risk is untested, and ${milestoneId(past.id) ?? 'a milestone past the skeleton'} is ${past.status}.`,
    fix: "Record its test's Result in FRAME's Risks table, or the id of the owner's decision to build ahead (cost if wrong, and what reopens it).",
  });
}

// The open questions whose document is past its milestone event (D-065).
const dueOf = questionDeadlines(root, milestones);
for (const { path: file, lines } of docs) {
  const { past } = dueOf(file);
  const open = past ? [...new Set(openQuestions(lines).map((q) => q.line))] : [];
  if (!open.length) continue;
  findings.push({
    where: `${file}#question/open`,
    detail: `${open.length > 1 ? 'Lines' : 'Line'} ${open.slice(0, 10).join(', ')}${open.length > 10 ? ` and ${open.length - 10} more` : ''} ${open.length > 1 ? 'hold open questions' : 'holds an open question'}, and ${past.id ?? 'a milestone'} is ${past.status}.`,
    fix: "Answer each one with the owner, or park it with the owner's assumption, the cost if wrong and its tracker (/clarify does both).",
  });
}

// The untested value risks a test milestone underway names and no other milestone holds: green does not mean they were tested.
const underTest = pastSkeleton.length ? risks.filter((r) => r.value && !r.tested && !unresolved.has((r.id ?? '').toUpperCase())).map((r) => r.id) : [];

process.exit(
  report({
    id: 'K1',
    claim: underway.length
      ? `the frame is finished, every untested value risk names a tracker, every risk settled by experience names its reason and what would prove it wrong${pastSkeleton.length ? `, every value risk was tested against a bar set first or settled by experience${underTest.length ? `, except ${underTest.join(', ')}, which only ${underTest.length > 1 ? 'their' : 'its'} test milestone holds` : ''}` : ''}${deadlines ? `, every risk the PRD's Resolves by has made due has a Result` : ''}${closedAny ? ', and every parked question names a milestone it must be answered by that is neither closed nor killed' : ''}, and no document whose milestone event has passed holds an open question (${risks.length} risks)`
      : `no milestone is underway, so only the frame's shape, its Thresholds and its risks settled by experience are checked (${risks.length} risks)`,
    scanned: 1,
    unit: `${UNIT} (${milestones.length} milestones read, ${docs.length} docs read for open and parked questions)`,
    findings,
  })
);
