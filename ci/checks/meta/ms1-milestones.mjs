#!/usr/bin/env node
// MS1 — milestones.
//
// A milestone is a bet: a time budget (appetite), what is deliberately out (no-gos), a gate
// that can go red, and the condition under which you stop. MS1 checks each milestone
// document in docs/milestones/ and the set as a whole:
//
//   frontmatter/missing    no YAML frontmatter
//   frontmatter/unreadable a header line holds a lone carriage return, which readers can split two ways (#495)
//   field/missing          no `id` or `status`
//   id/unreadable          `id:` holds keys under it, not text, so every reader skips the milestone (D-065)
//   agent/unfilled         a milestone is active or closed, and a row of AGENT.md only the owner can fill still holds
//                          its placeholder (D-065)
//   status/unknown         not one of: shaping active closed killed
//   kind/unknown           `kind` set, but not one of: skeleton mvp release bet test
//   id/duplicate
//   appetite/missing       active, closed and killed milestones need `appetite`
//   appetite/invalid       appetite is not YYYY-MM-DD..YYYY-MM-DD (start <= end)
//   section/<Name>         active, closed and killed milestones need No-gos, Gate and Kill
//                          criteria written — empty or still holding a placeholder fails
//   retro/missing          a closed or killed milestone has no Retro
//   consolidation/empty    a closed milestone has a `## Consolidation` section that is empty or still holds a
//                          placeholder, whatever the recorded count (#49)
//   consolidation/missing  more closed milestones have no `## Consolidation` section than `consolidation` in
//                          ci/baselines.json allows (none when the key is absent). Sync records the count once, for
//                          milestones closed before the section existed
//   consolidation/unreadable  ci/baselines.json cannot be read, or its `consolidation` is not a whole number
//   appetite/overrun       active past the last day of its appetite, with no extension — the
//                          circuit breaker: by default a bet does not get more time
//   extended/unresolved    `extended:` is not a decision id (PD-<n> or D-<n>), or names one decisions.md
//                          has no heading for, or whose heading is still open (an open stub extends nothing)
//   wip/exceeded           more than one milestone is active
//   template/fields        TEMPLATE.md lost a field or section MS1 reads
//   file/unreadable        a `*.md` in docs/milestones/ that is a link, a folder or another entry that is not a
//                          regular file, or reached through a link; or docs/milestones/ itself a link, under
//                          one, or not a folder. It is never opened, so nothing reads it as a milestone
//   summary/drift          a milestone's `summary:` differs from its row in the table under
//                          PRD `## 10. …` › `### Milestones`, or has no row there. Only milestones
//                          that declare a non-empty `summary:` are compared, so a repo without the
//                          field stays green
//   milestones/header      a milestone declares `summary:` but that table has no readable
//                          Milestone and One line columns to compare it with
//   checks/owed:<id>#<n>   a closed milestone whose Contents item n still owes a check it moved to
//                          after merge: an `Owed:` line, or a `Ran: … fail` line with no bug named and
//                          no later pass (F-09). A named bug is read by its shape, open or closed: no
//                          check reads the network, and /close-milestone reads its state (D-030). A killed
//                          milestone is exempt: its work stopped
//   checks/unreadable:<id>#<n>  in any milestone, a shaping one included: a check line under item n
//                          that is neither `Owed: {check} — {environment}` nor `Ran: {check} —
//                          {environment} {yyyy-mm-dd} pass|fail {URL of a comment on the item's
//                          issue}` (the wrong case, a bullet, no indent, a pull request's comment,
//                          another issue's), or any check line under an item with no ` · #n` marker.
//                          After {environment} an Owed: line may carry ` · after #n` or ` · after deploy`,
//                          ` · by: you` and ` · → #n`, in that order; a Ran: line should keep only the last two
//                          (· after still reads, and is checks/ran-after). With → the URL is a comment on #n.
//                          A line nothing can read is owed, never a pass
//   checks/ran-after:<id>#<n>  a `Ran:` line under item n that keeps ` · after` (#782). Red in a shaping or active
//                          milestone. A closed or killed milestone's is a warning, and a closed one's is also red
//                          when the closed milestones hold more such lines together than `ran-after` in
//                          ci/baselines.json allows (none when the key is absent): sync records the count once
//   ran-after/unreadable   ci/baselines.json cannot be read, or its `ran-after` is not a whole number
//
// Warnings — printed, never red:
//
//   estimate/over-appetite the midpoint of a shaping or active milestone's hours in PRD §9 is
//                          more than its appetite can hold: appetite days / 7 × the top of
//                          §9's `Capacity: <n>–<m> h/week`
//   estimate/capacity      §9's estimate table has hours but no readable Capacity line
//   estimate/header        §9 has a table with no readable Milestone and Hours columns
//   estimate/unreadable/<id> an Hours cell that is not empty, not a placeholder, and not `n`,
//                          `n–m` or `n to m`
//   estimate/unknown/<id>  a §9 row names no milestone file (a Total row excepted)
//   order/appetite         two milestones next to each other in id order (M1, M1.1, M2, M10) whose
//                          appetites start the other way round: numbers run in time order (#476)
//
// A PRD with no §9 table compares nothing and says nothing: the table is optional. §9 and §10
// are found by number, so `## 9. Estimates` and `## 10. Milestones` still read.
//
// WHY: milestones left open after their work ends, and new surfaces started while a launch
// gate sits open, are how scope creeps when building is cheap. An open milestone nobody is
// working, or a bet that silently runs long, needs something that fires. The PRD's milestone
// one-liners and estimates restate what the milestone files say; restated facts drift apart.
//
// Shaping milestones are drafts: only frontmatter is checked. Dates are inclusive;
// CHECK_TODAY overrides today for fixtures.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unfilledRows } from '../lib/agent-rows.mjs';
import { frontmatter, hasPlaceholder, isUnreadable } from '../lib/frontmatter.mjs';
import { plain, section, table } from '../lib/markdown.mjs';
import { consolidationSection, contents, marker, MILESTONE_KINDS, MILESTONE_STATUSES, milestoneId, milestoneKey, moved, oddId, owing, parseAppetite, ranAfter, ranAfterCount, readMilestones, unconsolidatedCount } from '../lib/milestones.mjs';
import { today as localToday } from '../lib/clock.mjs';
import { codeSpan, excerpt, report } from '../lib/report.mjs';
import { readPlain } from '../lib/review-header.mjs';
import { resolveDecision } from '../lib/decision-ref.mjs';
import { BASELINES, compare, CONSOLIDATION_KEY, isCount, RAN_AFTER_KEY, readBaselines } from '../lib/ratchet.mjs';

const REQUIRED_SECTIONS = ['No-gos', 'Gate', 'Kill criteria'];
const TEMPLATE_KEYS = ['id', 'status', 'kind', 'appetite'];

const root = process.argv[2] ?? '.';
const today = localToday(root);
const { dir, files, milestones, refused } = readMilestones(root);
const decisionsPath = join(root, 'decisions.md');
const decisions = existsSync(decisionsPath) ? readFileSync(decisionsPath, 'utf8') : '';
// `extended:` must be a decision id with a heading in decisions.md (lib/decision-ref.mjs): `extended: .*` names none.
// Read as DS1 reads `design:`, with { decided: true }: an open stub (`*(open — week 1)*`) is no extension (#513).
const extension = (id) => resolveDecision(decisions, id, { decided: true });
const hasDecision = (id) => extension(id).ok;
const written = (s) => s !== null && s.trim() !== '' && !hasPlaceholder(s);

const findings = refused.map((path) => ({
  where: `${path}#file/unreadable`,
  detail: path.endsWith('.md') ? `${codeSpan(path)} is a link, is reached through one or is not a regular file, so it is not read as a milestone: make it a regular file` : `${codeSpan(path)} is a link, sits under one or is not a folder, so no milestone in it is read: make it a plain folder`,
}));
const seen = new Map();
const active = [];
const unconsolidated = [];
const closedRanAfter = [];
const warnings = [];

if (files.includes('TEMPLATE.md')) {
  const md = readFileSync(join(dir, 'TEMPLATE.md'), 'utf8');
  const fm = frontmatter(md) ?? {};
  const lost = [
    ...TEMPLATE_KEYS.filter((k) => fm[k] === undefined),
    ...[...REQUIRED_SECTIONS, 'Retro'].filter((s) => section(md, s, 2) === null).map((s) => `## ${s}`),
  ];
  if (lost.length) findings.push({ where: 'TEMPLATE.md#template/fields', detail: `missing ${lost.join(', ')}` });
}

for (const { file: f, md, fm } of milestones) {
  const add = (rule, detail) => findings.push({ where: `${f}#${rule}`, detail });
  if (!fm) { add('frontmatter/missing', 'no YAML frontmatter: start the file with the block shown in docs/milestones/TEMPLATE.md'); continue; }
  if (isUnreadable(fm)) { add('frontmatter/unreadable', 'a line in its frontmatter holds a carriage return with no line feed after it, so readers disagree on its keys: save the file with LF or CRLF line endings'); continue; }
  if (!fm.id || !fm.status) { add('field/missing', 'needs id: and status: in its frontmatter (docs/milestones/TEMPLATE.md shows both)'); continue; }
  if (oddId(fm)) {
    findings.push({ where: `${f}#id/unreadable`, detail: 'Its id: line holds keys under it, not text, so nothing reads this file as a milestone.', fix: 'Write the id on one line, as `id: M<n>`.' });
    continue;
  }
  // Compared as the readers compare it, so `M01` and `m1` are M1 (#476): every reader takes the first by id order.
  const same = milestoneId(fm.id) ?? fm.id;
  if (seen.has(same)) add('id/duplicate', `id ${fm.id} is also used by ${seen.get(same)} — give one of them the next free number`);
  else seen.set(same, f);
  if (!MILESTONE_STATUSES.includes(fm.status)) {
    add('status/unknown', `"${fm.status}" is not one of ${MILESTONE_STATUSES.join(', ')}`);
    continue;
  }
  if (fm.kind && !MILESTONE_KINDS.includes(fm.kind)) add('kind/unknown', `"${fm.kind}" is not one of ${MILESTONE_KINDS.join(', ')}`);
  if (fm.extended && !hasDecision(fm.extended)) {
    add('extended/unresolved', extension(fm.extended).why === 'open'
      ? `${fm.extended} is not marked decided or accepted in decisions.md (a decision still open extends nothing): the owner decides it there, or name the extension's own decided decision in extended:`
      : `${fm.extended} is not a heading in decisions.md: record the extension there, or fix the id in extended:`);
  }
  for (const item of contents(md)) {
    const at = marker(item.text);
    for (const c of item.checks.filter((c) => c.kind === 'unreadable')) {
      add(`checks/unreadable:${fm.id}#${item.n}`, `"${excerpt(c.line, 120)}" is not a check line anything can read: ${at ? `write it, indented under its item (500 characters at most when it has a part), as "Owed: {check} — {environment}[ · after #n| · after deploy][ · by: you][ · → #n]" or "Ran: {check} — {environment}[ · by: you][ · → #n] {yyyy-mm-dd} pass|fail {link to the comment on ${at.repo ? "the item's issue, which is in another repository" : `#${at.issue}`}, or, with a → #n part, on #n in that item's repository}"` : moved(item.text) ? `item ${item.n} was moved to another milestone, so it owes nothing here: move this line, indented under its item, to the item it moved to, which needs a " · #n" marker: this item's, when it has one, so a Ran: link still reads`  : `item ${item.n} has no issue yet (its line does not end with · #n), so nothing can owe a check for it`}`);
    }
    const kept = ranAfter(item);
    if (kept.length) {
      const reported = { where: `${f}#checks/ran-after:${fm.id}#${item.n}`, detail: `"${excerpt(kept[0].line, 120)}" records a run and still says what the check waited on.`, fix: 'Delete the " · after …" part from each Ran: line under this item.' };
      (fm.status === 'closed' || fm.status === 'killed' ? warnings : findings).push(reported);
      if (fm.status === 'closed') closedRanAfter.push({ where: reported.where, lines: kept.length });
    }
    const owes = owing(item).filter((c) => c.kind !== 'unreadable');
    if (fm.status === 'closed' && owes.length) {
      add(`checks/owed:${fm.id}#${item.n}`, `a closed milestone still owes ${owes.length} check(s) on item ${item.n}, the first "${excerpt(owes[0].check)}": run it and record the result as a Ran: line${owes[0].kind === 'ran' ? ', or name the bug filed for the failure on its line, or, when the owner accepts the result, remove its line in a pull request that records that decision' : ''}, or reopen the milestone`);
    }
  }
  if (fm.status === 'shaping') continue;

  if (fm.status === 'active') active.push(f);
  const appetite = parseAppetite(fm.appetite);
  if (!fm.appetite) add('appetite/missing', `a ${fm.status} milestone needs appetite: YYYY-MM-DD..YYYY-MM-DD`);
  else if (!appetite) add('appetite/invalid', `"${fm.appetite}" is not YYYY-MM-DD..YYYY-MM-DD with start <= end`);
  else if (fm.status === 'active' && appetite.end < today && !(fm.extended && hasDecision(fm.extended))) {
    add('appetite/overrun', `appetite ended ${appetite.end}: cut scope and close it, kill it, or record an extension as a decision in decisions.md and name that decision in the milestone's \`extended:\` line`);
  }
  for (const s of REQUIRED_SECTIONS) {
    if (!written(section(md, s, 2))) add(`section/${s}`, `## ${s} is missing, empty or still a placeholder`);
  }
  if ((fm.status === 'closed' || fm.status === 'killed') && !written(section(md, 'Retro', 2))) {
    add('retro/missing', `a ${fm.status} milestone needs a Retro: planned vs shipped, what was cut, what was learned`);
  }
  if (fm.status === 'closed') {
    const consolidation = consolidationSection(md);
    if (consolidation === null) unconsolidated.push(f);
    else if (!written(consolidation)) add('consolidation/empty', '## Consolidation is empty or still a placeholder: run the consolidation step of /close-milestone and write what became of each item it lists, or that it listed none');
  }
}

// The rows of AGENT.md the skills read, while a milestone is underway. A file that is no plain file is read as none, as status
// reads it.
const underway = milestones.find((m) => m.fm?.status === 'active' || m.fm?.status === 'closed');
const unfilled = underway ? unfilledRows(readPlain(root, 'AGENT.md') ?? '') : [];
if (unfilled.length) {
  findings.push({
    where: 'AGENT.md#agent/unfilled',
    detail: `${unfilled.join(', ')} in AGENT.md still ${unfilled.length > 1 ? 'hold placeholders' : 'holds a placeholder'}, and ${milestoneId(underway.fm.id) ?? 'a milestone'} is ${underway.fm.status}.`,
    fix: 'Fill each of these rows with the value the owner gives.',
  });
}

// What closed milestones may still hold, against the count the project recorded for what it held before the check
// existed. No key is a count of 0. A file or a key that cannot be read is a finding, never a pass. `count` is the
// shared number sync records; a refused milestone file is a finding of its own, so then `read`, from the files that
// were read, is what is compared.
function ratchet({ key, count, read, unreadable, what, above }) {
  const n = count(root) ?? read;
  if (!n) return;
  let allowed = null;
  try {
    const baselines = readBaselines(root);
    allowed = Object.hasOwn(baselines, key) ? baselines[key] : 0;
  } catch { /* reported below */ }
  const outcome = compare(n, allowed, isCount);
  if (outcome === 'none') findings.push({ where: `${BASELINES}#${unreadable}`, detail: `${BASELINES} cannot be read, or its ${key} count is not a whole number, so the ${what} cannot be compared with it`, fix: `Make ${BASELINES} a plain file of plain JSON, with the ${key} number that \`git log -p ${BASELINES}\` shows it held; raising it is the owner's call.` });
  else if (outcome === 'above') findings.push(...above(n, allowed));
}
ratchet({
  key: CONSOLIDATION_KEY, count: unconsolidatedCount, read: unconsolidated.length,
  unreadable: 'consolidation/unreadable', what: 'closed milestones with no ## Consolidation section',
  above: (n, allowed) => unconsolidated.map((f) => ({ where: `${f}#consolidation/missing`, detail: `${n} closed milestone(s) have no ## Consolidation section and ${allowed} may.`, fix: 'Run the consolidation step of /close-milestone for the milestone being closed, and write its section.' })),
});
ratchet({
  key: RAN_AFTER_KEY, count: ranAfterCount, read: closedRanAfter.reduce((sum, c) => sum + c.lines, 0),
  unreadable: 'ran-after/unreadable', what: 'Ran: lines that keep · after in closed milestones',
  above: (n, allowed) => closedRanAfter.map(({ where }) => ({ where, detail: `${n} Ran: line(s) in closed milestones still say what the check waited on and ${allowed} may.`, fix: 'Delete the " · after …" part from each Ran: line that gained one since the count was recorded.' })),
});

// The PRD restates each milestone twice: a one-liner in §10 and an estimate in §9.
const prdPath = join(root, 'docs', 'PRD.md');
const prd = existsSync(prdPath) ? readFileSync(prdPath, 'utf8') : null;
const squash = (s) => s.replace(/\s+/g, ' ').trim();
const column = (header, re) => header.findIndex((h) => re.test(h));
// Hours as a range: `50`, `~50 h`, `40–60`, `40-60h`, `40 to 60 hours`, `1,200`. The whole cell
// must read, so `40 to 60` is never taken as 40. Whitespace is squashed first so no pattern
// below can backtrack over a run of it.
const N = '(\\d+(?:\\.\\d+)?)';
const H = '(?: ?(?:h|hrs?|hours?))?';
const HOURS = new RegExp(`^~? ?${N}${H}(?: ?(?:[–-]|to) ?~? ?${N}${H})?$`, 'i');
const CAPACITY = new RegExp(`${N}(?: ?(?:[–-]|to) ?${N})? ?(?:h|hrs?|hours?) ?(?:/|per|a) ?w(?:ee)?k`, 'i');
const toRange = (m) => (m ? { low: Number(m[1]), high: Number(m[2] ?? m[1]) } : null);
// Cells and lines are capped before any regex runs, so a pathological one costs nothing.
const hoursIn = (cell) => toRange(squash(plain((cell ?? '').slice(0, 100)).replace(/,/g, '')).match(HOURS));
const round = (n) => Math.round(n * 10) / 10;
const named = new Map(milestones.filter((m) => m.fm?.id).map((m) => [m.fm.id, m]));
const withSummary = [...named.values()].filter((m) => typeof m.fm.summary === 'string' && m.fm.summary.trim());

if (prd && withSummary.length) {
  // Scoped to §10: another `### Milestones` elsewhere in the PRD is not this table.
  const t = table(section(section(prd, /10\.\s+.*milestones/, 2) ?? '', 'Milestones', 3));
  const idAt = t ? column(t.header, /^(milestone|id)$/i) : -1;
  const lineAt = t ? column(t.header, /^(one line|summary)$/i) : -1;
  if (idAt < 0 || lineAt < 0) {
    findings.push({ where: 'docs/PRD.md#milestones/header', detail: 'no table under ## 10. Story map and milestones › ### Milestones with Milestone and One line columns, so no summary: can be compared' });
  } else {
    const rows = new Map(t.rows.map((c) => [plain(c[idAt] ?? ''), c[lineAt] ?? '']));
    for (const { file, fm } of withSummary) {
      const add = (detail) => findings.push({ where: `${file}#summary/drift`, detail });
      if (!rows.has(fm.id)) add(`the PRD's Milestones table (§10) has no ${fm.id} row — add one copied from its summary: "${fm.summary}"`);
      else if (squash(rows.get(fm.id)) !== squash(fm.summary)) {
        add(`the PRD says "${squash(rows.get(fm.id))}", summary: says "${squash(fm.summary)}" — correct the one that is wrong, then copy summary: into the PRD's Milestones table (§10)`);
      }
    }
  }
}

if (prd) {
  const estimate = section(prd, /9\.\s+Estimates?/, 2);
  const t = table(estimate);
  const idAt = t ? column(t.header, /^(milestone|id)$/i) : -1;
  // `Hours` beats `Estimate`, which beats any header naming hours: `Estimate basis | Hours` reads Hours.
  const hoursAt = t ? [/^hours?\b/i, /^estimate/i, /hours/i].map((re) => column(t.header, re)).find((n) => n >= 0) ?? -1 : -1;
  const capacityLine = (estimate ?? '').split(/\r?\n/).find((l) => /^[ \t>*_-]*Capacity\b/i.test(l));
  const capacity = toRange(squash(plain((capacityLine ?? '').slice(0, 200)).replace(/,/g, '')).match(CAPACITY));
  if (t && (idAt < 0 || hoursAt < 0)) {
    warnings.push({ where: 'docs/PRD.md#estimate/header', detail: 'the estimate table in the PRD (§9) has no Milestone and Hours columns, so no estimate is compared with its appetite' });
  } else if (t) {
    const rows = t.rows.map((c) => ({ id: plain(c[idAt] ?? ''), cell: c[hoursAt] ?? '', hours: hoursIn(c[hoursAt]) }));
    for (const r of rows.filter((r) => !r.hours && r.cell && !hasPlaceholder(r.cell))) {
      warnings.push({ where: `docs/PRD.md#estimate/unreadable/${r.id}`, detail: `cannot read hours "${r.cell.slice(0, 60)}" — write n, n–m or n to m` });
    }
    for (const r of rows.filter((r) => r.id && !named.has(r.id) && !/^total\b/i.test(r.id))) {
      warnings.push({ where: `docs/PRD.md#estimate/unknown/${r.id.slice(0, 40)}`, detail: `no milestone file has id: ${r.id.slice(0, 40)} — the first column must be the milestone's id` });
    }
    const estimated = rows.filter((r) => r.hours);
    if (estimated.length && !capacity) {
      warnings.push({ where: 'docs/PRD.md#estimate/capacity', detail: 'the PRD estimates hours (§9) but has no `Capacity: <n>–<m> h/week` line, so no estimate is compared with its appetite' });
    }
    for (const { id, hours } of capacity ? estimated : []) {
      const m = named.get(id);
      const appetite = parseAppetite(m?.fm.appetite);
      if (!appetite || !['shaping', 'active'].includes(m.fm.status)) continue;
      const days = (Date.parse(appetite.end) - Date.parse(appetite.start)) / 86_400_000 + 1;
      const holds = (days * capacity.high) / 7;
      const mid = (hours.low + hours.high) / 2;
      if (mid > holds) {
        warnings.push({
          where: `${m.file}#estimate/over-appetite`,
          detail: `PRD §9 estimates ${hours.low === hours.high ? hours.low : `${hours.low}–${hours.high}`} h (midpoint ${round(mid)}); the appetite holds at most ${round(holds)} h (${days} days at ${capacity.high} h/week) — cut scope, lengthen the appetite, or re-estimate`,
        });
      }
    }
  }
}

// Numbers run in time order (#476): readMilestones() gives the milestones in id order, so two neighbours whose
// appetites start the other way round were numbered out of order. A warning, never red: the dates may be the slip.
const dated = milestones.filter((m) => milestoneKey(m.fm?.id) && MILESTONE_STATUSES.includes(m.fm.status) && parseAppetite(m.fm.appetite));
for (const [a, b] of dated.slice(1).map((m, i) => [dated[i], m])) {
  const [x, y] = [parseAppetite(a.fm.appetite).start, parseAppetite(b.fm.appetite).start];
  if (y < x) {
    warnings.push({
      where: `${b.file}#order/appetite`,
      detail: `${b.fm.id} starts ${y}, before ${a.fm.id} (${a.file}) starts ${x}: numbers run in time order, so correct the appetite that is wrong, or give a milestone inserted between two others the id M<n>.<k> (process/slipway-rules.md)`,
    });
  }
}

if (active.length > 1) {
  findings.push({ where: 'docs/milestones#wip/exceeded', detail: `${active.length} milestones are active (${active.join(', ')}); one at a time` });
}

const byStatus = MILESTONE_STATUSES.map((s) => [s, milestones.filter((m) => m.fm?.status === s).length])
  .filter(([, n]) => n)
  .map(([s, n]) => `${n} ${s}`)
  .join(', ');
process.exit(
  report({
    id: 'MS1',
    claim: `every milestone is shaped, at most one is active, none has outrun its appetite unextended, and every summary: matches the PRD${underway ? ", and AGENT.md's rows only the owner can fill are filled" : ''} (${byStatus || 'none'}; ${withSummary.length} with summary:)`,
    scanned: files.length + refused.length,
    unit: 'milestone documents',
    findings,
    warnings,
  })
);
