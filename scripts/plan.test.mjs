#!/usr/bin/env node
// The planner and the owed things it ranks (F-17 §1 to §3, dev/features/parallel-plan.md; #538). One test per rule of §3,
// then the owner's order, the shaping rules (AR-4, AR-6 of the 0.3 review) and the wording that rides this step. Every
// owed thing here is built by owed.mjs from its kind's row, so a fact the table gets wrong fails a test too.
// Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { unfilledRows } from '../ci/checks/lib/agent-rows.mjs';
import { existentialRisks } from '../ci/checks/lib/first-bet.mjs';
import { openQuestions, questionDeadlines } from '../ci/checks/lib/open-questions.mjs';
import { PRIOR_SINCE, readRegister, readsPrior, untrackedSevere } from '../ci/checks/lib/register.mjs';
import { placeholderText } from '../ci/checks/lib/markdown.mjs';
import { STEPS } from '../ci/checks/lib/steps.mjs';
import { form, isKey, KIND_ORDER, KINDS, line, ownerBusy, thing, WHO } from '../ci/checks/lib/owed.mjs';
import { citationFor, decisionThings } from '../ci/checks/lib/decision-lines.mjs';
import { resolveDecision } from '../ci/checks/lib/decision-ref.mjs';
import { CAP, near, OFFLINE, plan } from '../ci/checks/lib/plan.mjs';

// An owed thing of a kind, with files and what a case changes.
const owe = (kind, f = {}) => thing(kind, { text: `${kind} text.`, files: [], ...f });
const AGENT_MAIN = { who: 'agent', files: ['apps/**'] };
const OWNER_MAIN = { who: 'you', files: ['docs/PRD.md'] };
const run = (o) => plan({ main: AGENT_MAIN, owed: [], leaves: [], inProgress: [], shape: null, online: true, ...o });
const keys = (xs) => xs.map((t) => t.key);
const leaf = (n, f = {}) => ({ n, title: `leaf ${n}`, ready: true, claimed: false, touches: [`src/l${n}/**`], ...f });

test('waits: a thing waiting on a key still in the run, or on a phrase, is not offered; on a key that left the run, it is', () => {
  const cite = owe('owed-citation', { key: 'owed-citation:D-1:F-6', files: ['dev/features/a.md'] });
  const review = (waits) => owe('feature-review', { key: 'feature-review:a', waits, waitsWords: 'the citation below', files: ['docs/reviews/**'] });
  assert.deepEqual(keys(run({ owed: [cite, review(cite.key)] }).parallel), ['owed-citation:D-1:F-6']);
  assert.deepEqual(keys(run({ owed: [review(cite.key)] }).parallel), ['feature-review:a']);
  assert.deepEqual(keys(run({ owed: [review('its doc')] }).parallel), []);
  assert.equal(run({ owed: [review('its doc')] }).rest[0].startable, false);
});

test('unknown files: a thing whose files are null is never offered, and is still startable', () => {
  const r = run({ owed: [owe('design', { files: null })] });
  assert.deepEqual(r.parallel, []);
  assert.equal(r.rest[0].startable, true);
});

test('overlap: files that meet the main step, work in progress or a pick already taken keep a thing out; [] meets nothing', () => {
  const t = (key, files, kind = 'design') => owe(kind, { key, files });
  assert.deepEqual(keys(run({ owed: [t('a', ['apps/web/x.ts'])] }).parallel), [], 'main step');
  assert.deepEqual(keys(run({ owed: [t('a', ['docs/a.md'])], inProgress: [['docs/**']] }).parallel), [], 'work in progress');
  assert.deepEqual(keys(run({ owed: [t('a', ['docs/a.md']), t('b', ['docs/a.md'])] }).parallel), ['a'], 'a pick already taken');
  assert.deepEqual(keys(run({ owed: [t('a', [])], inProgress: [['docs/**']] }).parallel), ['a'], 'no files at all');
  assert.deepEqual(keys(run({ owed: [t('a', ['docs/a.md'])], inProgress: [null] }).parallel), [], 'work in progress with unknown files meets everything');
  assert.deepEqual(keys(plan({ main: { who: 'agent', files: null }, owed: [t('a', ['docs/a.md'])], online: true }).parallel), [], 'a main step with unknown files');
});

test('the person rule: the owner is never offered two things, the main step included', () => {
  const you = (key) => owe('open-decision', { key, rank: 2, files: [`${key}.md`] });
  assert.deepEqual(keys(run({ owed: [you('a'), you('b')] }).parallel), ['a'], 'one owner thing beside an agent step');
  assert.deepEqual(keys(plan({ main: OWNER_MAIN, owed: [you('a')], online: true }).parallel), [], 'an owner step');
  const both = owe('shape', { key: 'shape:x', files: ['x.md'] });
  assert.deepEqual(keys(plan({ main: { who: 'you and an agent', files: [] }, owed: [both], online: true }).parallel), []);
  const either = (key) => owe('risk-tracker', { key, files: [`${key}.md`] });
  assert.deepEqual(keys(plan({ main: OWNER_MAIN, owed: [either('a'), either('b')], online: true }).parallel), ['a', 'b'], '`you or an agent` is agent work');
});

test('rank 5 blocks nothing status tracks: never offered, never startable', () => {
  const r = run({ owed: [owe('decision-closes', { files: ['decisions.md'] })] });
  assert.deepEqual(r.parallel, []);
  assert.equal(r.rest[0].startable, false);
});

test('the cap counts the main step: at most 2 picks, and the rest stay startable', () => {
  assert.equal(CAP, 3);
  const t = (key) => owe('owed-check', { key, files: [`${key}.md`] });
  const r = run({ owed: ['a', 'b', 'c', 'd'].map(t) });
  assert.deepEqual(keys(r.parallel), ['a', 'b']);
  assert.deepEqual(r.rest.map((x) => [x.key, x.startable]), [['c', true], ['d', true]]);
});

test('the order within a rank: ranks soonest first, §2\'s table order inside a rank, a date first in rank 4', () => {
  const t = (kind, key, f = {}) => owe(kind, { key, files: [`${key}.md`], ...f });
  const lesson = (key, date) => t('lesson', key, { date, who: 'agent' });
  const owed = [lesson('late', '2026-12-01'), lesson('soon', '2026-11-05'), t('design', 'design'), t('prd-review', 'review'), t('owed-check', 'check')];
  const r = plan({ main: { who: 'agent', files: [] }, owed, online: true });
  assert.deepEqual(keys(r.parallel), ['check', 'review'], 'rank 1 before rank 2, the table\'s prd-review before design');
  assert.deepEqual(r.rest.map((x) => x.key), ['late', 'soon', 'design'], 'rest keeps the order it came in');
  const lessons = plan({ main: { ...AGENT_MAIN, files: [] }, owed: owed.slice(0, 2), online: true });
  assert.deepEqual(keys(lessons.parallel), ['soon', 'late'], 'in rank 4 the earlier date comes first');
  assert.ok(KIND_ORDER.indexOf('prd-review') < KIND_ORDER.indexOf('design'));
});

test('a thing with a next line goes before the main step: main is unchanged, it is never a pick, and the owner is busy (#741)', () => {
  const lesson = { ...owe('lesson', { key: 'lesson:due', files: ['r.yaml'] }), next: 'Answer 1 lesson review.' };
  const mine = owe('prd-approve', { key: 'mine', files: ['mine.md'] });
  const same = owe('owed-check', { key: 'same', files: ['r.yaml'] });
  const other = owe('owed-check', { key: 'other', files: ['o.md'] });
  const main = { ...AGENT_MAIN, files: [] };
  const r = plan({ main, owed: [lesson, mine, same, other], online: true });
  assert.equal(r.main, main);
  assert.equal(r.first, lesson);
  assert.deepEqual(keys(r.parallel), ['other'], 'no second owner thing, and none that writes its files');
  assert.deepEqual(r.rest.map((x) => x.key), ['lesson:due', 'mine', 'same'], 'it stays in the list');
  const without = plan({ main, owed: [{ ...lesson, next: undefined }, mine], online: true });
  assert.equal(without.first, null);
  assert.deepEqual(keys(without.parallel), ['mine']);
});

test('the owner\'s order: beside an agent step, an untested value risk is taken and an open question in the PRD is marked startable', () => {
  const risk = owe('risk-test', { key: 'risk-test', files: ['docs/product/evidence/**', 'docs/product/FRAME.md'] });
  const question = owe('open-question', { key: 'open-question:docs/PRD.md:9', rank: 2, words: "the PRD's approval", files: ['docs/PRD.md'] });
  const r = run({ owed: [question, risk] });
  assert.deepEqual(keys(r.parallel), ['risk-test']);
  assert.deepEqual(r.rest.map((x) => [x.key, x.startable]), [['open-question:docs/PRD.md:9', true]]);
});

test('a shaping main step: it is the owner\'s work too, so an owner thing with no overlap is not taken', () => {
  const t = owe('risk-test', { files: ['docs/product/evidence/**'] });
  const r = plan({ main: { who: 'you and an agent', files: ['docs/milestones/**', 'docs/PRD.md'], kind: 'shape' }, owed: [t], shape: { id: 'M2', n: 1 }, online: true });
  assert.deepEqual(r.parallel, []);
  assert.equal(r.rest[0].startable, true);
});

test('the skeleton: not taken beside a main step that writes package.json, taken beside one that writes docs/product only', () => {
  const skeleton = owe('skeleton', { key: 'skeleton:M1', files: ['docs/milestones/M1.md', 'apps/web/**', 'package.json', 'pnpm-lock.yaml'] });
  assert.deepEqual(plan({ main: { who: 'you', files: ['package.json'] }, owed: [skeleton], online: true }).parallel, []);
  assert.deepEqual(keys(plan({ main: { who: 'you', files: ['docs/product/**'] }, owed: [skeleton], online: true }).parallel), ['skeleton:M1']);
});

test('offline: every pick ends with the sentence that says pull requests were not read; online none does', () => {
  const owed = [owe('owed-check', { key: 'a', files: ['a.md'] }), owe('owed-check', { key: 'b', files: ['b.md'] })];
  const off = run({ owed, leaves: [leaf(1)], online: false });
  assert.equal(off.parallel.length, 2);
  for (const p of off.parallel) assert.ok(p.text.endsWith(` ${OFFLINE}`), p.text);
  assert.ok(owed.every((t) => !t.text.includes(OFFLINE)), 'the input is not changed');
  for (const p of run({ owed }).parallel) assert.ok(!p.text.includes(OFFLINE));
  assert.equal(OFFLINE, 'Status did not read open pull requests, so check them for the same files first.');
});

test('three ready leaves offer no shaping; one ready leaf with an unstarted item offers it beside the leaf while the owner is free', () => {
  const three = plan({ main: { who: 'agent', files: leaf(1).touches, issue: 1 }, leaves: [leaf(1), leaf(2), leaf(3)], shape: { id: 'M2', n: 4 }, online: true });
  assert.deepEqual(keys(three.parallel), ['leaf:2', 'leaf:3']);
  const one = plan({ main: { who: 'agent', files: leaf(1).touches, issue: 1 }, leaves: [leaf(1)], shape: { id: 'M2', n: 4 }, online: true });
  assert.deepEqual(keys(one.parallel), ['shape:M2#4']);
  assert.match(one.parallel[0].text, /\/log-feature M2#4/);
  const busy = plan({ main: { who: 'you', files: ['docs/PRD.md'] }, leaves: [leaf(1)], shape: { id: 'M2', n: 4 }, online: true });
  assert.deepEqual(keys(busy.parallel), ['leaf:1'], 'the owner is busy, so only the agent leaf');
});

test('a main step that shapes the item is not offered again as a pick', () => {
  const r = plan({ main: { who: 'agent', files: ['elsewhere/**'], kind: 'shape' }, shape: { id: 'M2', n: 1 }, online: true });
  assert.deepEqual(r.parallel, []);
});

test('AR-4: three ready leaves, all claimed, and an unstarted item: shaping is offered beside the "Finish the open work" step', () => {
  const claimed = [1, 2, 3].map((n) => leaf(n, { claimed: true }));
  const r = plan({ main: { who: 'agent', files: ['src/l1/**'] }, leaves: claimed, shape: { id: 'M2', n: 4 }, inProgress: [['src/l1/**']], online: true });
  assert.deepEqual(keys(r.parallel), ['shape:M2#4']);
});

test('a line whose check is red now is rank 1, taken ahead of the ready leaves; one before its event stays rank 2', () => {
  const odd = owe('odd-id', { key: 'odd-id:M3' });
  const late = owe('agent-rows', { key: 'agent-rows', words: 'the checks, which stay red until this is done' });
  const soon = owe('agent-rows', { key: 'agent-rows:soon' });
  assert.deepEqual([odd, late, soon].map((t) => t.blocks.rank), [1, 1, 2]);
  const r = plan({ main: { who: 'agent', files: ['src/l1/**'], issue: 1 }, owed: [soon, odd], leaves: [leaf(1), leaf(2), leaf(3)], online: true });
  assert.equal(r.parallel[0].key, 'odd-id:M3');
  assert.ok(!keys(r.parallel).includes('agent-rows:soon'));
});

test('AR-6: a rank-1 merge is taken ahead of the ready leaves and shaping, and the person rule leaves shaping out', () => {
  const merge = owe('merge', { key: 'merge:7', rank: 1, words: 'the active milestone closing', files: [] });
  const two = plan({ main: { who: 'agent', files: ['src/l1/**'], issue: 1 }, owed: [merge], leaves: [leaf(1), leaf(2), leaf(3)], online: true });
  assert.deepEqual(keys(two.parallel), ['merge:7', 'leaf:2']);
  const r = plan({ main: { who: 'agent', files: ['src/l1/**'], issue: 1 }, owed: [merge], leaves: [leaf(1)], shape: { id: 'M2', n: 4 }, online: true });
  assert.deepEqual(keys(r.parallel), ['merge:7']);
});

test('a ready leaf as the main step, a second ready leaf, an unstarted item and an untested existential risk: the leaf and shaping are taken, the risk is startable', () => {
  const risk = owe('existential', { key: 'existential:RISK-1', files: ['docs/PRD.md', 'docs/product/FRAME.md'] });
  const r = plan({ main: { who: 'agent', files: leaf(1).touches, issue: 1 }, owed: [risk], leaves: [leaf(1), leaf(2)], shape: { id: 'M2', n: 4 }, online: true });
  assert.deepEqual(keys(r.parallel), ['leaf:2', 'shape:M2#4']);
  assert.deepEqual(r.rest.map((x) => [x.key, x.startable]), [['existential:RISK-1', true]]);
});

test('a claimed leaf, an unready leaf and the main step\'s own leaf are never picks', () => {
  const r = plan({ main: { who: 'agent', files: leaf(1).touches, issue: 1 }, leaves: [leaf(1), leaf(2, { claimed: true }), leaf(3, { ready: false }), leaf(4)], online: true });
  assert.deepEqual(keys(r.parallel), ['leaf:4']);
});

test('the main step\'s own leaf is never a pick, even when its files meet nothing', () => {
  const r = plan({ main: { who: 'agent', files: ['elsewhere/**'], issue: 1 }, leaves: [leaf(1)], online: true });
  assert.deepEqual(r.parallel, []);
});

test('a leaf number or milestone id that is not a whole number or an M<n> id is never put in a command', () => {
  const r = plan({ main: AGENT_MAIN, leaves: [leaf('15; rm'), leaf(1.5), leaf(0)], shape: { id: 'M2; x', n: 1 }, online: true });
  assert.deepEqual(r.parallel, []);
  assert.deepEqual(plan({ main: AGENT_MAIN, shape: { id: 'M2', n: '1 x' }, online: true }).parallel, []);
  assert.deepEqual(keys(plan({ main: AGENT_MAIN, shape: { id: 'M1.1', n: 2 }, online: true }).parallel), ['shape:M1.1#2']);
});

test('a thing that writes no file is offered beside a main step whose files are unknown', () => {
  const merge = owe('merge', { key: 'merge:7', rank: 1, who: 'agent', files: [] });
  assert.deepEqual(keys(plan({ main: { who: 'agent', files: null }, owed: [merge], online: true }).parallel), ['merge:7']);
});

test('offline, a pick that carries the line it printed before also ends with the sentence', () => {
  const t = { ...owe('owed-check', { key: 'a', files: ['a.md'] }), line: 'row.' };
  const off = run({ owed: [t], online: false }).parallel[0];
  assert.equal(line(off), `row. ${OFFLINE}`);
  assert.equal(line(run({ owed: [t] }).parallel[0]), 'row.');
});

test('issue numbers past 9999 are offered; a non-string milestone id, and files that are not an array, are refused', () => {
  assert.deepEqual(keys(plan({ main: AGENT_MAIN, leaves: [leaf(10234)], online: true }).parallel), ['leaf:10234']);
  const id = { toString: () => 'M2' };
  assert.deepEqual(plan({ main: AGENT_MAIN, shape: { id, n: 1 }, online: true }).parallel, []);
  assert.deepEqual(plan({ main: { who: 'agent', files: null }, leaves: [leaf(5, { touches: '' })], online: true }).parallel, []);
});

test('offline, a pick whose line is null still ends with the sentence on the line it prints', () => {
  const t = { ...owe('owed-check', { key: 'a', files: ['a.md'] }), line: null };
  assert.ok(line(run({ owed: [t], online: false }).parallel[0]).includes(OFFLINE));
  assert.ok(!line(run({ owed: [t], online: false }).parallel[0]).startsWith('null'));
});

test('two things that share a key: a pick does not take its twin out of the rest', () => {
  const a = owe('open-question', { key: 'k', rank: 2, who: 'agent', files: ['a.md'] });
  const b = owe('open-question', { key: 'k', rank: 2, who: 'agent', files: ['a.md'] });
  const r = run({ owed: [a, b] });
  assert.equal(r.parallel.length, 1);
  assert.equal(r.rest.length, 1);
});

test('a feature review finds the decision citation for its feature, whose key carries the padded F-07', () => {
  const record = { missing: null, strays: [], owed: () => [{ id: 'PD-1', feature: 7, docs: [] }, { id: 'PD-2', feature: 12, docs: [] }], fired: () => [], unreadable: () => [], unreadFolders: () => [] };
  const things = decisionThings(record, '2026-03-10');
  assert.equal(citationFor(things, [7])?.key, 'owed-citation:PD-1:F-07');
  assert.equal(citationFor(things, [3, 12])?.key, 'owed-citation:PD-2:F-12');
  assert.equal(citationFor(things, [8]), undefined);
});

test('the person rule reads the main step\'s who from §4\'s table: `yours` and `you and an agent` are the owner\'s, and STEPS gives the other cases', () => {
  assert.ok(ownerBusy('you') && ownerBusy('yours') && ownerBusy('you and an agent'));
  assert.ok(!ownerBusy('agent') && !ownerBusy('you or an agent') && !ownerBusy('fresh session'));
  assert.deepEqual(STEPS.filter((s) => ownerBusy(s.who)).map((s) => s.n), [0, 1, 2, 3, 6, 7]);
  const t = owe('open-decision', { rank: 2, files: ['decisions.md'] });
  assert.deepEqual(plan({ main: { who: STEPS[2].who, files: [] }, owed: [t], online: true }).parallel, []);
  assert.deepEqual(keys(plan({ main: { who: STEPS[5].who, files: [] }, owed: [t], online: true }).parallel), ['open-decision']);
});

test('owed things: every kind has a known who and a rank, §1\'s form rebuilds a line, and a key wait needs its words', () => {
  for (const [kind, k] of Object.entries(KINDS)) {
    assert.ok(WHO.includes(k.who), kind);
    assert.ok([1, 2, 3, 4, 5].includes(k.rank), kind);
    assert.ok(k.words, kind);
  }
  assert.throws(() => thing('no-such-kind', { files: [] }), /no kind/);
  assert.throws(() => thing('constructor', { files: [] }), /no kind/);
  assert.throws(() => thing('lesson', { text: 't' }), /needs its files/);
  assert.throws(() => thing('feature-review', { text: 't', waits: 'owed-citation:D-1:F-6' }), /waitsWords/);
  assert.equal(isKey('owed-citation:D-1:F-6'), true);
  assert.equal(isKey('its doc'), false);
  assert.equal(isKey('GitHub'), false);
  const t = thing('owed-check', { key: 'owed-check:#12:4', text: 'Run the check.', files: [] });
  assert.equal(form(t), '(you or an agent) Run the check. It blocks the active milestone closing. It waits on nothing.');
  assert.equal(line(t), form(t));
  assert.equal(line({ ...t, line: 'as before' }), 'as before');
  assert.equal(form(thing('parked', { text: 'Parked: q.' })), 'Parked: q. It blocks nothing status tracks. It waits on its tracker.');
});

test('file sets that are not arrays: a leaf, an owed thing, the main step or work in progress with one is treated as unknown, and nothing throws', () => {
  const main = { who: 'agent', files: ['apps/**'] };
  const ok = owe('owed-check', { key: 'ok', files: ['ok.md'] });
  const r = plan({ main, owed: [ok], leaves: [leaf(5, { touches: '' }), leaf(6, { touches: { 0: 'x' } }), leaf(7)], online: true });
  assert.deepEqual(keys(r.parallel), ['ok', 'leaf:7'], 'the leaves with no array of files are left out, the leaf and thing with one are kept');
  const bad = { ...owe('owed-check', { key: 'bad', files: [] }), files: 'docs/**' };
  assert.deepEqual(keys(plan({ main, owed: [bad, ok], online: true }).parallel), ['ok']);
  assert.deepEqual(keys(plan({ main, owed: [ok], inProgress: ['docs/**', { length: 1 }], online: true }).parallel), [], 'work in progress that is not an array of files meets everything');
  assert.deepEqual(keys(plan({ main: { who: 'agent', files: 'apps/**' }, owed: [ok], online: true }).parallel), [], 'a main step whose files are not an array');
  assert.deepEqual(keys(plan({ main, owed: [ok], inProgress: 'docs/**', online: true }).parallel), [], 'work in progress that is not a list meets everything');
  assert.deepEqual(keys(plan({ main, owed: [ok], inProgress: null, online: true }).parallel), []);
  assert.deepEqual(keys(plan({ main, owed: [ok], online: true }).parallel), ['ok'], 'no work in progress given is none');
  assert.deepEqual(keys(plan({ main: { who: 'agent', files: [5] }, owed: [ok], online: true }).parallel), [], 'a file set holding a non-path');
  assert.deepEqual(keys(plan({ main, owed: [ok], leaves: [leaf(8, { touches: [null] })], inProgress: [[7]], online: true }).parallel), []);
  assert.deepEqual(plan({ main, shape: { id: 'M2', n: 1, files: 'docs/**' }, online: true }).parallel, [], 'a shaping item whose files are not an array');
});

test('offline, a pick with no line at all carries the sentence in the form it prints and does not start with undefined', () => {
  const t = owe('owed-check', { key: 'a', files: ['a.md'] });
  assert.ok(!('line' in t));
  const off = run({ owed: [t], online: false }).parallel[0];
  assert.ok(!('line' in off), 'no line is made up');
  assert.equal(line(off), `(you or an agent) ${t.text} ${OFFLINE} It blocks the active milestone closing. It waits on nothing.`, 'the sentence stands before It blocks (F-17 §3)');
  assert.ok(!line(off).startsWith('undefined'));
  const shaping = run({ shape: { id: 'M2', n: 4 }, online: false }).parallel[0];
  assert.ok(shaping.text.endsWith(OFFLINE) && !('line' in shaping));
  assert.ok(line(shaping).includes(OFFLINE) && !line(shaping).startsWith('undefined'));
});

test('the file sets the kinds write are the wide ones: a narrower set lets a pick overlap a file it writes', () => {
  const has = (kind, ...paths) => paths.forEach((p) => assert.ok(KINDS[kind].files.includes(p), `${kind} writes ${p}`));
  has('design', 'docs/milestones/**');
  assert.ok(!readFileSync(new URL('../ci/status.mjs', import.meta.url), 'utf8').includes("going active\`, files:"), 'status leaves design to its row');
  has('shape', 'docs/milestones/**', 'docs/features/**', 'dev/features/**', 'docs/PRD.md', 'decisions.md');
  has('needs-shape', 'docs/features/**', 'dev/features/**', 'docs/milestones/**', 'decisions.md');
  const cite = decisionThings({ missing: null, strays: [], owed: () => [{ id: 'PD-1', feature: 7, docs: ['dev/features/a.md'] }], fired: () => [], unreadable: () => [], unreadFolders: () => [] }, '2026-03-10')[0];
  assert.deepEqual(cite.files, ['dev/features/a.md', 'docs/milestones/**']);
});

// #612: what holds each kind while it is open, and the fold of what blocks only a later milestone.
// #791's acceptance: each of these has a check at a milestone event or the owner's recorded no, never `none needed:`.
const ISSUE_791 = ['prd-approve', 'agent-rows', 'register', 'existential', 'odd-id', 'open-decision', 'owed-citation', 'decision-closes', 'decision-unreadable', 'decision-stray', 'decision-folder', 'open-question', 'item-not-found'];
test('every kind names its backstop: a check, none needed and why, or the owner\'s no; #791\'s kinds a check or the no', () => {
  for (const kind of ISSUE_791) assert.ok(KINDS[kind], `${kind} is a kind`);
  for (const [kind, k] of Object.entries(KINDS)) {
    assert.equal(typeof k.backstop, 'string', kind);
    if (ISSUE_791.includes(kind)) assert.doesNotMatch(k.backstop, /^none needed:/, `${kind}: #791 needs a check or the owner's no`);
    assert.match(k.backstop, /^(?:none needed: \S|the owner's no \(D-\d+\): \S|[A-Z]+\d+ [a-z-]+\/[a-z-]+|the pull request's own failing check$)/, kind);
    // A recorded no names a decision that is in the record, and decided.
    for (const [, no] of k.backstop.matchAll(/the owner's no \((D-\d+)\)/g)) assert.ok(resolveDecision(readFileSync('decisions.md', 'utf8'), no, { decided: true }).ok, `${kind}: ${no} is not a decided decision`);
    // A named check reports each code it is said to hold the kind with: a segment is `{ID} {code}[ and {code}]…`.
    for (const segment of k.backstop.replace(/\(.*?\)/g, '').split(';')) {
      const id = segment.trim().match(/^([A-Z]+\d+) /)?.[1];
      if (!id) continue;
      const file = readdirSync('ci/checks/meta').find((f) => f.startsWith(`${id.toLowerCase()}-`) && f.endsWith('.mjs'));
      assert.ok(file, `${kind}: no check ${id}`);
      const source = readFileSync(`ci/checks/meta/${file}`, 'utf8');
      for (const [code] of segment.matchAll(/\b[a-z]+\/[a-z-]+\b/g)) assert.ok(source.includes(code), `${kind}: ${id} reports no ${code}`);
    }
  }
  assert.match(KINDS['decision-reopens'].backstop, /for an issue event only; follow-up: #818 for the other events$/, 'P1 holds issue events only');
  assert.match(KINDS.parked.backstop, /^K1 parked\/deadline/);
});

const M = (spec) => spec.split(' ').map((s) => { const [id, status] = s.split(':'); return { id, status }; });

test('near: the active milestone, or with none the first shaping one, and the next in order neither closed nor killed; M1.1 sits between M1 and M2', () => {
  assert.deepEqual([...near(M('M1:closed M2:active M3:shaping M4:shaping'))], ['M2', 'M3']);
  assert.deepEqual([...near(M('M1:active M1.1:shaping M2:shaping'))], ['M1', 'M1.1']);
  assert.deepEqual([...near(M('M1:active M1.1:killed M1.2:closed M2:shaping M3:shaping'))], ['M1', 'M2']);
  assert.deepEqual([...near(M('M3:shaping M2:active M1:closed'))], ['M2', 'M3'], 'order is the ids\', not the list\'s');
  assert.deepEqual([...near(M('M1:active'))], ['M1']);
  assert.deepEqual([...near(M('M1:shaping M2:shaping M3:shaping'))], ['M1', 'M2'], 'none active: the first shaping one and the next');
  assert.deepEqual([...near(M('M1:closed M2:killed M3:shaping M3.1:killed M4:shaping M5:shaping'))], ['M3', 'M4']);
  assert.deepEqual([...near([])], []);
  assert.deepEqual([...near([null, { id: 'X1', status: 'active' }, { id: 7 }])], []);
});

test('later: a thing whose every milestone is later than near folds; it is never a pick and never in rest', () => {
  const ms = M('M1:closed M2:active M3:shaping M4:shaping');
  const far = owe('design', { key: 'design:far', milestone: ['M4'] });
  const both = owe('design', { key: 'design:both', milestone: ['M3', 'M4'] });
  const plain = owe('design', { key: 'design:plain' });
  const r = run({ owed: [far, both, plain], milestones: ms });
  assert.deepEqual(keys(r.later), ['design:far']);
  assert.ok(!keys(r.parallel).includes('design:far') && !keys(r.rest).includes('design:far'));
  assert.deepEqual(keys([...r.parallel, ...r.rest]).sort(), ['design:both', 'design:plain'], 'one near milestone keeps it in full');
  assert.equal(r.parallel.length + r.rest.length + r.later.length, 3, 'nothing is dropped');
});

test('later: a milestone no file has, a closed or a killed one, or two files for one id with another status, never folds', () => {
  const ms = M('M1:closed M2:active M3:shaping M4:killed M5:shaping M5:active');
  for (const id of ['M9', 'M1', 'M4', 'M5', 'bad']) {
    const t = owe('register', { key: `register:${id}`, milestone: [id] });
    assert.deepEqual(run({ owed: [t], milestones: ms }).later, [], id);
  }
  assert.deepEqual(run({ owed: [owe('design', { key: 'd', milestone: ['M4'] })] }).later, [], 'no milestones read');
});

test('later: a shaping milestone before near, or with nothing near, is never later', () => {
  const ms = M('M1:closed M1.1:shaping M2:active M3:shaping M4:shaping');
  for (const id of ['M1.1', 'M3']) assert.deepEqual(run({ owed: [owe('design', { key: id, milestone: [id] })], milestones: ms }).later, [], id);
  assert.deepEqual(keys(run({ owed: [owe('design', { key: 'M4', milestone: ['M4'] })], milestones: ms }).later), ['M4']);
  assert.deepEqual(run({ owed: [owe('design', { key: 'x', milestone: ['M4'] })], milestones: M('M1:closed M4:killed') }).later, []);
});

test('later: a thing waiting on a folded thing still waits on it', () => {
  const ms = M('M1:active M2:shaping M3:shaping');
  const folded = owe('design', { key: 'design:m3', milestone: ['M3'] });
  const waiting = owe('feature-review', { key: 'feature-review:a', waits: 'design:m3', waitsWords: 'the design line', files: ['docs/reviews/**'] });
  const r = run({ owed: [folded, waiting], milestones: ms });
  assert.deepEqual(keys(r.later), ['design:m3']);
  assert.deepEqual(keys(r.parallel), []);
  assert.equal(r.rest[0].startable, false);
});

// #791 (D-065): status and the check that fails a kind read it through one reader, so just before the event the line
// says which event the checks wait for and the check is quiet, and at the event the line says they are red and it fails.
const inTree = (files, fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'deadline-'));
  try {
    for (const [p, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), text);
    }
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const node = (dir, script, ...more) => spawnSync(process.execPath, [script, dir, ...more], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-03-10', CHECK_JSON: '1', CI: '' } });
const codes = (dir, check) => [...node(dir, `ci/checks/meta/${check}.mjs`).stdout.matchAll(/^ {2}[A-Z]+\d+ · \S*#(\S+)$/gm)].map((m) => m[1]);
const lineOf = (dir, start) => node(dir, 'ci/status.mjs').stdout.split('\n').find((l) => l.includes(start));
const stage = (id, status, kind, body = '1. A walk (F-01) · #12') => `---\nid: ${id}\nstatus: ${status}\nkind: ${kind}\nappetite: 2026-03-01..2026-03-14\n---\n\n# ${id}\n\n## Contents\n\n${body}\n`;
const RED = 'It blocks the checks, which stay red until this is done.';
const FRAME = (rows) => `---\nstatus: framed\n---\n\n# Frame\n\n## Job story\n\nx\n\n## The question it answers\n\nx\n\n## Risks\n\n| ID | Assumption | Category | Impact if wrong | Cheapest test | Threshold | Result | Tracker |\n|---|---|---|---|---|---|---|---|\n${rows}\n`;
const PRD = (rows = '') => `# PRD\n\nStatus: draft\nVersion: 0.3.0\n\n## 8. Risks\n\n| ID | Risk | Spike (issue) | Resolves by |\n|---|---|---|---|\n${rows}\n`;
const REVIEW = (rows) => `# Review\n\nReviewed: docs/PRD.md @ abc1234\nVersion line: Version: 0.3.0\n\n## Register\n\n| ID | Finding | Sev | Owner | Blocks | Tracker |\n|---|---|---|---|---|---|\n${rows}\n`;
const AGENT = '| Setting | Value |\n|---|---|\n| Timezone | `<IANA zone>` |\n';
const APP = { 'package.json': '{"name":"x"}', 'pnpm-workspace.yaml': 'packages:\n  - apps/*\n', 'apps/web/package.json': '{"name":"web"}' };

test('each kind D-065 gave a check: before the event the line names it and the check is quiet; at it both are red', () => {
  const frame = { 'docs/product/FRAME.md': FRAME('| RISK-1 | a | feasibility | Existential: x | t | u | | #9 |') };
  const Q = '[NEEDS CLARIFICATION: which?]';
  const cases = [
    { kind: 'agent-rows', name: 'agent rows', start: 'Fill each unfilled AGENT.md row', check: 'ms1-milestones', code: 'agent/unfilled', files: { 'AGENT.md': AGENT, ...APP }, now: { M1: ['shaping', 'skeleton'] }, past: { M1: ['active', 'skeleton'] } },
    { kind: 'register', name: 'a finding that names a milestone', start: 'Review finding', check: 'r1-review-provenance', code: 'register/untracked', files: { 'docs/PRD.md': PRD(), 'docs/reviews/a.md': REVIEW('| AR-1 | a | S1 | o | M2 | |') }, before: 'It blocks M2 closing.', now: { M1: ['closed', 'skeleton'], M2: ['shaping', 'bet'] }, past: { M1: ['closed', 'skeleton'], M2: ['closed', 'bet'] } },
    { kind: 'register', name: 'a finding that names none', start: 'Review finding', check: 'r1-review-provenance', code: 'register/untracked', files: { 'docs/PRD.md': PRD(), 'docs/reviews/a.md': REVIEW('| AR-1 | a | S0 | o | none | |') }, before: 'It blocks the checks, once a milestone closes.', now: { M1: ['active', 'skeleton'] }, past: { M1: ['closed', 'skeleton'] } },
    { kind: 'register', name: 'a finding whose milestone was killed', start: 'Review finding', check: 'r1-review-provenance', code: 'register/untracked', files: { 'docs/PRD.md': PRD(), 'docs/reviews/a.md': REVIEW('| AR-1 | a | S0 | o | M2 | |') }, before: 'It blocks the checks, once a milestone closes.', now: { M1: ['active', 'skeleton'], M2: ['killed', 'bet'] }, past: { M1: ['closed', 'skeleton'], M2: ['killed', 'bet'] } },
    { kind: 'existential', name: 'an existential risk', start: 'Existential risk', check: 'k1-frame', code: 'risk/existential', files: { ...frame, 'docs/PRD.md': PRD('| RISK-1 | a | #9 | before M3 |') }, before: 'It blocks the first bet (M2) going active.', now: { M1: ['active', 'skeleton'], M2: ['shaping', 'bet'] }, past: { M1: ['closed', 'skeleton'], M2: ['active', 'bet'] } },
    { kind: 'open-question', name: "a milestone's question", start: 'Open question', check: 'k1-frame', code: 'question/open', files: frame, before: 'It blocks M2 going active.', now: { M1: ['active', 'skeleton'], M2: ['shaping', 'bet', Q] }, past: { M1: ['closed', 'skeleton'], M2: ['active', 'bet', Q] } },
    { kind: 'open-question', name: "a feature doc's question", start: 'Open question', check: 'k1-frame', code: 'question/open', files: { ...frame, 'docs/features/a.md': `# F-02 — x\n\nVersion: 0.1\n\n${Q}\n` }, before: "It blocks the feature's review.", now: { M1: ['closed', 'skeleton'], M2: ['active', 'bet', '1. x (F-02)'] }, past: { M1: ['closed', 'skeleton'], M2: ['closed', 'bet', '1. x (F-02)'] } },
    { kind: 'open-question', name: "another document's question", start: 'Open question', check: 'k1-frame', code: 'question/open', files: { ...frame, 'docs/notes.md': Q }, before: 'It blocks the checks, once a milestone closes.', now: { M1: ['active', 'skeleton'] }, past: { M1: ['closed', 'skeleton'] } },
    { kind: 'open-decision', name: 'an open decision', start: 'Decide', check: 'dc1-decisions', code: 'decision/open/PD-1', files: { 'decisions.md': '## PD-1 — t *(open)*\n' }, before: 'It blocks the checks, once a milestone past the skeleton is active.', now: { M1: ['closed', 'skeleton'], M2: ['shaping', 'bet'] }, past: { M1: ['closed', 'skeleton'], M2: ['active', 'bet'] } },
    { kind: 'decision-unreadable', name: 'an unreadable condition', start: 'Say what should bring', check: 'dc1-decisions', code: 'decision/unreadable/PD-1', files: { 'decisions.md': '## PD-1 — t *(decided 2026-03-01)*\n\nReopens when: the moon is full\n' }, before: 'It blocks the checks, once a milestone closes.', now: { M1: ['active', 'skeleton'] }, past: { M1: ['closed', 'skeleton'] } },
    { kind: 'decision-stray', name: 'a stray condition', start: 'Move each condition line', check: 'dc1-decisions', code: 'decision/stray', files: { 'decisions.md': '# Decisions\n\nAmends: F-07\n' }, before: 'It blocks the checks, once a milestone closes.', now: { M1: ['active', 'skeleton'] }, past: { M1: ['closed', 'skeleton'] } },
    { kind: 'owed-citation', name: 'an uncited decision', start: 'Write what the decision', check: 'dc1-decisions', code: 'decision/uncited/PD-1/F-07', files: { 'decisions.md': '## PD-1 — t *(decided 2026-03-01)*\n\nAmends: F-07\n', 'docs/features/a.md': '# F-07 — x\n\nVersion: 0.1\n' }, before: "It blocks the feature's review and build.", now: { M1: ['active', 'skeleton', '1. x (F-07)'] }, past: { M1: ['closed', 'skeleton', '1. x (F-07)'] } },
  ];
  // The kinds whose check waits for a milestone event (`once` or `when` in its backstop) come from KINDS, so a kind added
  // later cannot be left out of this test: each has a case here and a known-bad fixture. BEFORE are the kinds whose check
  // came before D-064 (F-17 0.12 and earlier), whose words §2 gave then (AR-5 of F-17 0.13's review).
  const BEFORE = ['prd-review', 'risk-test', 'risk-tracker', 'feature-review', 'design', 'design-frame', 'parked'];
  const due = Object.entries(KINDS).filter(([k, v]) => !BEFORE.includes(k) && /\b[A-Z]{1,3}\d+ [a-z]+\/[a-z/-]+ (once|when)\b/.test(v.backstop)).map(([k]) => k);
  assert.deepEqual(due.filter((k) => !cases.some((c) => c.kind === k)), [], 'a kind with a check at a milestone event and no case here');
  assert.ok(due.length >= 8, `the kinds read from KINDS: ${due}`);
  const bad = readdirSync('ci/fixtures/known-bad', { recursive: true }).filter((f) => f.endsWith('expected.json')).flatMap((f) => JSON.parse(readFileSync(join('ci/fixtures/known-bad', f), 'utf8')).findings ?? []);
  for (const c of cases) assert.ok(bad.some((w) => w.includes(`#${c.code.split('/').slice(0, 2).join('/')}`)), `${c.name}: no known-bad fixture reports ${c.code}`);
  const tree = (c, ms = {}) => ({ ...c.files, ...Object.fromEntries(Object.entries(ms).map(([id, m]) => [`docs/milestones/${id}.md`, stage(id, ...m)])) });
  for (const c of cases) {
    if (c.now) {
      inTree(tree(c, c.now), (dir) => {
        // Before a milestone is active, step 0 is the Next line and asks for the rows itself.
        if (c.before) assert.ok(lineOf(dir, c.start)?.includes(c.before), `${c.name}, before: ${lineOf(dir, c.start)}`);
        const r = node(dir, `ci/checks/meta/${c.check}.mjs`);
        assert.equal(r.stderr, '', c.name);
        const json = JSON.parse(r.stdout.split('\n').find((l) => l.startsWith('@@json ')).slice(7));
        assert.deepEqual(json.findings.filter((f) => f.where.includes(`#${c.code}`)), [], `${c.name}, before: the check is quiet`);
      });
    }
    inTree(tree(c, c.past), (dir) => {
      assert.ok(lineOf(dir, c.start)?.includes(RED), `${c.name}, at the event: ${lineOf(dir, c.start)}`);
      assert.ok(codes(dir, c.check).includes(c.code), `${c.name}, at the event: ${c.check} reports ${c.code}, got ${codes(dir, c.check)}`);
    });
  }
});

test('lines whose check fails always, or never, say so; an open decision is offered a date and never the prose exit', () => {
  inTree({ 'docs/milestones/M1.md': '---\nid:\n  a: M1\nstatus: active\n---\n\n# x\n' }, (dir) => {
    assert.ok(lineOf(dir, 'has an id: line').includes(RED));
    assert.deepEqual(codes(dir, 'ms1-milestones'), ['id/unreadable'], 'one finding, and nothing else is read from the file');
  });
  const deferred = { 'decisions.md': '## PD-1 — t *(open)*\n\nReopens when: 2027-01-01 passes\n', 'docs/milestones/M2.md': stage('M2', 'active', 'bet') };
  inTree(deferred, (dir) => {
    assert.ok(lineOf(dir, 'Decide').includes('It blocks nothing until its condition happens.'), lineOf(dir, 'Decide'));
    assert.deepEqual(codes(dir, 'dc1-decisions'), []);
  });
  // A register nothing can read, a killed milestone's question and a review's: no check holds them (D-065).
  inTree({ 'docs/PRD.md': PRD(), 'docs/reviews/a.md': REVIEW('| AR-1 | a | S1 | o | M1 | #3 |').replace('| ID |', '| Name |'), 'docs/milestones/M1.md': stage('M1', 'closed', 'skeleton') }, (dir) => {
    assert.ok(lineOf(dir, 'cannot be read').includes('It blocks nothing status tracks.'));
    assert.deepEqual(codes(dir, 'r1-review-provenance').filter((x) => x.startsWith('register')), []);
  });
  const text = decisionThings({ missing: null, strays: [], owed: () => [], fired: () => [], unreadable: () => [{ id: 'PD-1' }], unreadFolders: () => [] }, '2026-03-10')[0].text;
  assert.match(text, /When no event fits, an open decision takes a date, and one already made has its condition moved into the entry's prose\.$/);
});

test('an unfilled AGENT.md row is read backticked or bare; a filled row, a renamed one and any other row are not', () => {
  assert.deepEqual(unfilledRows('| Timezone | `<zone>` |\n|Issue repo (GitHub)|<o/r>|\n| Product name | Walkies <beta> |\n| Conventions doc | `<path>` |\n| GitHub project |   `<n>`|\r\n'), ['Timezone', 'Issue repo', 'GitHub project']);
  assert.deepEqual(unfilledRows(''), []);
});

test('an open question is read on its line, closed or not; one whole in inline code or a comment is not a question', () => {
  const at = (md) => openQuestions(placeholderText(md).split(/\r?\n/)).map((q) => [q.line, q.body.trim()]);
  assert.deepEqual(at('a [NEEDS CLARIFICATION: one] b [NEEDS CLARIFICATION two]\r\n[NEEDS CLARIFICATION: open\n[NEEDS CLARIFICATION]'), [[1, 'one'], [1, 'two'], [2, 'open'], [3, '']]);
  assert.deepEqual(at('`[NEEDS CLARIFICATION: x]` <!-- [NEEDS CLARIFICATION: y]\n[NEEDS CLARIFICATION: z] -->'), []);
  // One match takes the rest of an unclosed line, so a line of openings is read once, never from each of them.
  assert.equal(openQuestions(['[NEEDS CLARIFICATION: '.repeat(4_000)]).length, 1);
});

test('a question is held by its own document: a moved item, another feature and a killed milestone hold nothing', () => {
  const ms = (...list) => list.map(([id, status, body]) => ({ file: `${id}.md`, fm: { id, status }, md: stage(id, status, 'bet', body) }));
  inTree({ 'docs/features/a.md': '# F-7 — x\n', 'docs/features/none.md': '# Notes\n' }, (dir) => {
    const past = (path, ...list) => questionDeadlines(dir, ms(...list))(path).past?.id ?? null;
    assert.equal(past('docs/features/a.md', ['M1', 'closed', '1. x (F-07) · moved to M2#1'], ['M2', 'active', '1. x (F-07)']), null, 'moved out, not yet built');
    assert.equal(past('docs/features/a.md', ['M1', 'closed', '1. x (F-08)'], ['M2', 'closed', '1. x (F-07)']), 'M2');
    assert.equal(past('docs/features/none.md', ['M1', 'closed']), 'M1', 'a doc with no feature id is any other document');
    assert.equal(past('docs/reviews/a.md', ['M1', 'closed']), null);
    assert.equal(past('docs/milestones/M2.md', ['M1', 'closed'], ['M2', 'killed']), null);
    assert.equal(questionDeadlines(dir, ms(['M2', 'killed']))('docs/milestones/M2.md').by, 'never', 'so status says it blocks nothing');
    assert.equal(past('docs/PRD.md', ['M1', 'closed']), null, 'F1 holds the PRD');
  });
});

test('the milestones are read once however many feature docs ask, and only when one does', () => {
  let reads = 0;
  const m = { file: 'M1.md', fm: { id: 'M1', status: 'closed' }, get md() { reads++; return stage('M1', 'closed', 'bet', '1. x (F-1)'); } };
  inTree(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`docs/features/f${i}.md`, `# F-${i + 1} — x\n`])), (dir) => {
    const dueOf = questionDeadlines(dir, [m]);
    dueOf('docs/notes.md');
    assert.equal(reads, 0);
    const past = Array.from({ length: 30 }, (_, i) => dueOf(`docs/features/f${i}.md`).past?.id ?? null);
    assert.deepEqual([past[0], past[1], reads], ['M1', null, 1]);
  });
});

test('an existential risk: the word starts the Impact cell, a killed or started test milestone is no bet, and a later bet still counts', () => {
  const r = (impact, f = {}) => ({ id: 'RISK-1', impact, tested: false, ...f });
  const read = (risk, fms, before = null, frees = () => false) => existentialRisks({ risks: [risk], deadlines: new Map([['RISK-1', { before, cell: '' }]]), fms, frees }).map((x) => [x.firstBet, x.past?.id ?? null])[0] ?? null;
  const M1 = { id: 'M1', kind: 'skeleton', status: 'closed' };
  const bet = (id, status, kind = 'bet') => ({ id, status, kind });
  for (const word of ['Existential', 'existential: x', '**Existential** — x', '“Existential”']) assert.deepEqual(read(r(word), [M1, bet('M2', 'active')]), ['M2', 'M2'], word);
  for (const word of ['not existential', 'existentially odd', '', undefined]) assert.equal(read(r(word), [M1, bet('M2', 'active')]), null, String(word));
  assert.equal(read(r('Existential', { tested: true }), [M1, bet('M2', 'active')]), null);
  assert.equal(read(r('Existential'), [M1, bet('M2', 'active')], 'M2'), null, 'due before the first bet: risk/overdue holds it');
  assert.deepEqual(read(r('Existential'), [M1]), ['M2', null], 'no bet written yet');
  assert.deepEqual(read(r('Existential'), [M1, bet('M2', 'killed', 'test'), bet('M3', 'active')]), ['M3', 'M3']);
  assert.deepEqual(read(r('Existential'), [M1, bet('M2', 'active', 'test'), bet('M3', 'shaping')], null, (fm) => fm.id === 'M2'), ['M3', null], 'its own test milestone is no bet');
  assert.deepEqual(read(r('Existential'), [M1, bet('M2', 'killed'), bet('M3', 'active')]), ['M2', 'M3'], 'a killed first bet does not defer it');
  assert.deepEqual(read(r('Existential'), [M1, bet('later', 'active')]), ['M2', 'later'], 'an id that cannot be compared is not let through');
  assert.deepEqual(existentialRisks({ risks: [r('Existential')], deadlines: null, fms: [M1, bet('M2', 'active')], frees: () => false }).map((x) => x.past.id), ['M2'], 'no Resolves by column: nothing schedules the test, so it is due at the first bet');
  // Deleting the column, or the PRD, turns neither K1 nor status quiet (AR-6 of F-17 0.13's review).
  const frame = FRAME('| RISK-1 | a | feasibility | Existential: x | t | u | | #9 |');
  const ms = { 'docs/milestones/M1.md': stage('M1', 'closed', 'skeleton'), 'docs/milestones/M2.md': stage('M2', 'active', 'bet') };
  for (const prd of [PRD().replace('| Resolves by |', '|').replace('|---|---|---|---|', '|---|---|---|'), null]) {
    inTree({ 'docs/product/FRAME.md': frame, ...ms, ...(prd ? { 'docs/PRD.md': prd } : {}) }, (dir) => {
      assert.ok(codes(dir, 'k1-frame').includes('risk/existential'), `${prd ? 'no column' : 'no PRD'}: ${codes(dir, 'k1-frame')}`);
      assert.ok(lineOf(dir, 'Existential risk')?.includes(RED), lineOf(dir, 'Existential risk'));
      assert.ok(lineOf(dir, 'Existential risk').includes('nothing in the PRD schedules its test'), 'it says why, never that the row is missing');
    });
  }
});

test('an untracked severe finding is held by the milestone it names, else by any; S2, a tracker and a missing column', () => {
  const past = (rows, ...ms) => untrackedSevere(readRegister(REVIEW(rows)), ms.map(([id, status]) => ({ id, status }))).map((x) => x.past?.id ?? null);
  assert.deepEqual(past('| A | a | S1 | o | m2, M3 | |', ['M1', 'closed'], ['M2', 'active'], ['M3', 'shaping']), [null]);
  assert.deepEqual(past('| A | a | S1 | o | M2, M3 | |', ['M2', 'active'], ['M3', 'closed']), ['M3'], 'any one it names');
  assert.deepEqual(past('| A | a | S1 | o | M9 | |', ['M1', 'closed']), ['M1'], 'an id no file has can never close');
  assert.deepEqual(past('| A | a | S2 | o | M1 | |\n| B | b | S0 | o | M1 | D-012 |', ['M1', 'closed']), []);
  assert.deepEqual(past('| A | a | High | o | M1 | |\n| B | b | P0 | o | M1 | #4 |', ['M1', 'closed']), ['M1'], 'a severity that reads none of S0 to S3 counts as severe');
  assert.equal(readRegister(REVIEW('| A | a | High | o | M1 | |')).state, 'ok', 'a register whose only finding has such a severity is still read');
  assert.deepEqual(untrackedSevere({ rows: [{ id: 'A', sev: 'S0', blocks: '', tracked: false }], hasTracker: false }, [{ id: null, status: 'closed' }]).map((x) => x.past), [{ id: null, status: 'closed' }], 'a closed milestone with no readable id counts');
});

test('a review of an earlier PRD version is read when written on or after the day of D-065, or when its date cannot be read', () => {
  const decided = readFileSync('decisions.md', 'utf8').match(/^## D-065 — .*\*\(decided (\d{4}-\d{2}-\d{2})\)\*$/m)?.[1];
  assert.equal(PRIOR_SINCE, decided, "the day R1 starts reading earlier reviews is D-065's own");
  const dated = (d) => `# R\n\nReviewed: docs/PRD.md @ a\n${d === null ? '' : `Review date: ${d}\n`}\n## Register\n`;
  assert.deepEqual(['2026-12-20', '2026-12-21', '2027-01-02', null, 'soon', '2026-02-30', '2026-12-210'].map((d) => readsPrior(dated(d))), [false, true, true, true, true, true, true]);
  assert.equal(readsPrior(`${dated(null)}\nReview date: 2026-01-01\n`), true, 'a date below the header is not the review\'s');
  // Status lists what R1 fails, file by file, on the known-bad fixture.
  const dir = 'ci/fixtures/known-bad/r1/register-earlier';
  const out = spawnSync(process.execPath, ['ci/status.mjs', dir], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-12-24', CI: '' } }).stdout;
  const listed = ['after.md', 'before.md', 'undated.md', 'same-id.md', 'current.md'].filter((f) => out.split('\n').some((l) => l.includes('Review finding') && l.includes(f)));
  assert.deepEqual(listed, ['after.md', 'undated.md', 'same-id.md'], 'a newer row with the same ID clears nothing');
});

test('a register with no Tracker column says what its severe findings do, and nothing when it has none', () => {
  const bare = (rows) => `# Review\n\nReviewed: docs/PRD.md @ abc1234\nVersion line: Version: 0.3.0\n\n## Register\n\n| ID | Finding | Sev | Blocks |\n|---|---|---|---|\n${rows}\n`;
  const said = (rows, status) => inTree({ 'docs/PRD.md': PRD(), 'docs/reviews/a.md': bare(rows), 'docs/milestones/M1.md': stage('M1', status, 'skeleton') }, (dir) => [lineOf(dir, 'no Tracker column').match(/It blocks [^.]*\./)[0], codes(dir, 'r1-review-provenance').includes('register/untracked')]);
  assert.deepEqual(said('| A | a | S1 | M1 |', 'active'), ['It blocks the checks, once a milestone closes.', false]);
  assert.deepEqual(said('| A | a | S1 | M1 |', 'closed'), [RED, true]);
  assert.deepEqual(said('| A | a | S2 | M1 |', 'closed'), ['It blocks nothing status tracks.', false]);
});

test('an existential risk already reported as overdue is not reported twice', () => {
  const files = { 'docs/product/FRAME.md': FRAME('| RISK-1 | a | feasibility | Existential: x | t | u | | #9 |'), 'docs/PRD.md': PRD('| RISK-1 | a | #9 | before M3 |'), 'docs/milestones/M1.md': stage('M1', 'closed', 'skeleton'), 'docs/milestones/M2.md': stage('M2', 'closed', 'bet'), 'docs/milestones/M3.md': stage('M3', 'active', 'bet') };
  assert.deepEqual(inTree(files, (dir) => codes(dir, 'k1-frame')).filter((c) => c.startsWith('risk/')), ['risk/overdue']);
});
