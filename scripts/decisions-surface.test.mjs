#!/usr/bin/env node
// What shows the decisions record (F-15 §5 and §6, build step 3): DC1 run as a command, the stray condition lines the
// reader finds, and the lines `pnpm status` prints from it (ci/checks/lib/decision-lines.mjs). The status fixtures under
// ci/fixtures/status/decisions-* pin each line whole through S1; these pin what a fixture cannot show cheaply: the
// caps, which ids and paths may be printed, and DC1's green runs. Every decision id here is invented, every file inert
// text in a temporary folder. Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { decisionLines } from '../ci/checks/lib/decision-lines.mjs';
import { parseDecisions, readDecisions, testStart } from '../ci/checks/lib/decisions.mjs';
import { openDecisions } from '../ci/checks/lib/open-decisions.mjs';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DC1 = join(SRC, 'ci/checks/meta/dc1-decisions.mjs');
const inTree = (files, fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'decisions-surface-'));
  try {
    for (const [p, body] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), body);
    }
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const dc1 = (dir, env = {}) => {
  const r = spawnSync(process.execPath, [DC1, dir], { encoding: 'utf8', env: { ...process.env, CHECK_JSON: '1', ...env } });
  const json = JSON.parse(r.stdout.split('\n').find((l) => l.startsWith('@@json ')).slice(7));
  return { exit: r.status, findings: json.findings.map((f) => f.where), warnings: json.warnings.map((w) => w.where), details: json.findings.map((f) => f.detail), fixes: json.findings.map((f) => f.fix), out: r.stdout };
};
const record = (md) => inTree({ 'decisions.md': md }, (dir) => dc1(dir));
const lines = (files, today = '2026-03-10') => inTree(files, (dir) => decisionLines(readDecisions(dir), today));
const milestone = (id, status, items) => `---\nid: ${id}\nstatus: ${status}\n---\n\n# ${id} — x\n\n## Contents\n\n${items.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n`;

test('DC1 is green on every shape the reader reads without a position (§5\'s green cases)', () => {
  const greens = [
    '## PD-1 — t *(decided 2026-03-01)*\n\nAmends: F-07, F-09\nReopens when: F-07 is reviewed\nCloses when: M2 is closed\n',
    '## PD-1 — t *(decided 2026-03-01)*\n\nReopened 2026-03-01: x\n\n## PD-2 — u\n\nClosed 2026-03-02: x\n\n## PD-3 — v\n\nReviewed 2026-03-03: stands — x\n',
    '## PD-1 — t *(decided 2026-03-01 · reopens when M2 is activated · closes if M3 closes · provisional until F-07 is reviewed)*\n',
    '## PD-1 — t *(decided 2026-03-01)*\n\nReopened 2026-03-05: x\n',
    '## PD-1 — t\n\n- Reopens when: F-07 has a doc\n**Amends:** F-07\n',
    '## PD-1 — t\n\n```\nAmends: F-07\n```\n',
    '## PD-1 — t\n\nSee item 4 for the details, and `D-044` in a span.\n',
    '## PD-1 — t\n\nQuoted, `M2 item 4`, and:\n\n```\nM2 item 4\n```\n',
    '## PD-1 — t\n\nA span `that\ncrosses M2 item 4` a break.\n',
    '## PD-1 — t\n\n​Amends: F-07\n',
    `## PD-1 — t\n\nAmends: F-07 ${'x'.repeat(600)}\n`,
    '## D-44 — t\n\nAmends: F-07\n\n## D-4 — u\n\n## D-440 — v\n',
    '## PD-1 — t\n\nWe revisit this when the vendor moves; it does not reopen intake.\n',
    '# Decisions\n\nNo entries yet.\n',
  ];
  for (const md of greens) {
    const r = record(md);
    assert.equal(r.exit, 0, `${md}\n${r.out}`);
    assert.deepEqual(r.findings, [], md);
  }
});

test('DC1 prints the two counts as one info line: ids only, never red, none when empty (build step 4)', () => {
  const info = (md) => record(md).out.split('\n').find((l) => l.startsWith('DC1: info'));
  assert.equal(info('## PD-1 — t\n\nWe revisit this when the vendor moves.\n\n## PD-2 — u\n\nCloses when: #12 lands\n\n## PD-3 — v\n\nReopens when: F-07 has a doc\n'), 'DC1: info — in prose only: PD-1 (1); waiting on an issue: PD-2 (1)');
  assert.equal(info('## PD-1 — t\n\nBody.\n'), 'DC1: info — in prose only: none; waiting on an issue: none');
  const crowd = record(Array.from({ length: 25 }, (_, i) => `## PD-${i + 1} — t\n\nWe revisit this when it hurts.\n`).join('\n')).out;
  assert.match(crowd, /^DC1: info — in prose only: PD-1, .*PD-20 and 5 more \(25\); waiting on an issue: none$/m);
  const r = record('## PD-1 — t\n\nWe revisit this when `a\u001b[31mhostile` text.\n\nCloses when: #12 lands\n');
  assert.deepEqual([r.exit, r.out.includes('\u001b')], [0, false]);
});

test('DC1 fails a position after a span that crossed a line break and closed; it names the first match only', () => {
  const r = record('## PD-3 — t\n\na span `that\ncrosses` a break, then M2 item 4, and item 5 of M2\n');
  assert.deepEqual([r.exit, r.findings], [1, ['decisions.md#decision/position/PD-3']]);
  assert.match(r.details[0], /^A decision names M2 item 4 \(line 4\), but there is no such item to read a feature from\.$/);
});

test('DC1 reads the item a position names from the milestone: its F-ids, or that it cites none', () => {
  const md = '## PD-3 — t\n\nAs item 2 of M2 says.\n';
  inTree({ 'decisions.md': md, 'docs/milestones/M2-a.md': milestone('M2', 'shaping', ['x (F-01)', 'y (F-07, F-9)']) }, (dir) => {
    assert.match(dc1(dir).fixes[0], /^Write `Amends: F-07, F-09` under that decision, and name the feature in place of M2 item 2, which builds it today\.$/);
  });
  inTree({ 'decisions.md': md, 'docs/milestones/M2-a.md': milestone('M2', 'shaping', ['x (F-01)', 'y, no feature']) }, (dir) => {
    assert.match(dc1(dir).fixes[0], /^Say what the item does in place of "M2 item 2", or cite its feature once it has one\.$/);
  });
  inTree({ 'decisions.md': md, 'docs/milestones/M2-a.md': milestone('M2', 'shaping', ['x (F-01)']) }, (dir) => {
    assert.match(dc1(dir).fixes[0], /^Write `Amends: F-<n>` for the feature that item built, and name it in place of M2 item 2\.$/);
  });
});

test('DC1 skips a position in a closed or killed milestone, whose items never move; it fails the first one elsewhere', () => {
  const ms = { 'docs/milestones/M1-a.md': milestone('M1', 'closed', ['x (F-01)']), 'docs/milestones/M3-c.md': milestone('M3', 'killed', ['z (F-03)']) };
  inTree({ 'decisions.md': '## PD-1 — t\n\nAs M1 item 1 and item 1 of M3 said.\n', ...ms }, (dir) => assert.deepEqual([dc1(dir).exit, dc1(dir).findings], [0, []]));
  const open = { ...ms, 'docs/milestones/M2-b.md': milestone('M2', 'shaping', ['y (F-02)']) };
  inTree({ 'decisions.md': '## PD-1 — t\n\nAs M1 item 1 said, and M2 item 1.\n', ...open }, (dir) => {
    const r = dc1(dir);
    assert.deepEqual([r.exit, r.findings], [1, ['decisions.md#decision/position/PD-1']]);
    assert.match(r.details[0], /^A decision names M2 item 1 \(line 3\)/);
    assert.match(r.fixes[0], /in place of M2 item 1, which builds it today/);
  });
  // A milestone with no file is not settled: the position still fails.
  inTree({ 'decisions.md': '## PD-1 — t\n\nAs M9 item 1 said.\n', ...ms }, (dir) => assert.equal(dc1(dir).exit, 1));
});

// #476: an inserted milestone's items are read as M2's are, and M1.1 is not M1, nor M10 M1.
test('DC1 reads an M1.1 position from M1.1, not M1; it skips a closed M1.1; M10 is its own milestone', () => {
  const ms = { 'docs/milestones/M1-a.md': milestone('M1', 'closed', ['x (F-01)', 'w (F-04)']), 'docs/milestones/M1.1-b.md': milestone('M1.1', 'shaping', ['y (F-02)', 'z (F-07)']) };
  inTree({ 'decisions.md': '## PD-3 — t\n\nAs M1.1 item 2 says.\n', ...ms }, (dir) => {
    const r = dc1(dir);
    assert.deepEqual([r.exit, r.findings], [1, ['decisions.md#decision/position/PD-3']]);
    assert.match(r.details[0], /^A decision names M1\.1 item 2 \(line 3\)/);
    assert.match(r.fixes[0], /^Write `Amends: F-07` under that decision, and name the feature in place of M1\.1 item 2, which builds it today\.$/);
  });
  const closed = { ...ms, 'docs/milestones/M1.1-b.md': milestone('M1.1', 'closed', ['y (F-02)']) };
  inTree({ 'decisions.md': '## PD-3 — t\n\nAs M1.1 item 1 says.\n', ...closed }, (dir) => assert.deepEqual([dc1(dir).exit, dc1(dir).findings], [0, []]));
  inTree({ 'decisions.md': '## PD-3 — t\n\nAs M10 item 1 says.\n', ...ms, 'docs/milestones/M10-c.md': milestone('M10', 'shaping', ['v (F-10)']) }, (dir) => {
    assert.match(dc1(dir).fixes[0], /Amends: F-10` under that decision, and name the feature in place of M10 item 1/);
  });
});

test('DC1 reads an id as the readers do: `m1.1` is M1.1; a closed `M01` beside an open M1 settles nothing', () => {
  inTree({ 'decisions.md': '## PD-3 — t\n\nAs M1.1 item 1 says.\n', 'docs/milestones/M1.1-b.md': milestone('m1.1', 'shaping', ['y (F-02)']) }, (dir) => {
    assert.match(dc1(dir).fixes[0], /Amends: F-02` under that decision, and name the feature in place of M1\.1 item 1/);
  });
  const decoy = { 'docs/milestones/0-decoy.md': milestone('M01', 'closed', ['z (F-09)']), 'docs/milestones/M1-a.md': milestone('M1', 'shaping', ['x (F-01)']) };
  inTree({ 'decisions.md': '## PD-3 — t\n\nAs M1 item 1 says.\n', ...decoy }, (dir) => {
    assert.deepEqual([dc1(dir).exit, dc1(dir).findings], [1, ['decisions.md#decision/position/PD-3']]);
  });
});

test('status fires M1.1 is active from M1.1, never from M1', () => {
  const md = '## PD-1 — t *(decided 2026-03-01)*\n\nReopens when: M1.1 is active\n';
  const fired = (status) => lines({ 'decisions.md': md, 'docs/milestones/M1-a.md': milestone('M1', 'active', ['x']), 'docs/milestones/M1.1-b.md': milestone('M1.1', status, ['y']) });
  assert.ok(fired('active').some((l) => l.includes('Its condition has happened (M1.1 is active)')), fired('active').join('\n'));
  assert.ok(!fired('shaping').some((l) => l.includes('Its condition has happened (M1')), fired('shaping').join('\n'));
});

test('DC1 warns on an unreadable condition and stays green before a milestone closes; it prints no record text', () => {
  const r = record('## PD-1 — SECRETTITLE *(decided 2026-03-01)*\n\nReopens when: SECRETWORD happens\n\n## PD-2 — t\n\nCloses when: #12 lands\n');
  assert.deepEqual([r.exit, r.findings, r.warnings], [0, [], ['decisions.md#decision/unreadable/PD-1']]);
  assert.equal(/SECRET/.test(r.out), false);
  assert.match(r.out, /A decision \(line 1\) has a condition or Amends: line that status cannot read\./);
  assert.match(r.out, /Fix: Say which event or date brings it back, in the form status reads \(the owner's call if it is open\), or move it into the entry's prose if it is already made\./);
});

// D-064 (#791): what the record owes fails at a milestone event. The fixtures under known-bad/dc1 pin each red; these pin
// the last state before it.
const staged = (id, status, { kind = 'bet', appetite = '2026-02-02..2026-02-27', items = ['x (F-01)'] } = {}) => milestone(id, status, items).replace('\n---\n', `\nkind: ${kind}\nappetite: ${appetite}\n---\n`);
const at = (md, ...ms) => inTree({ 'decisions.md': md, ...Object.fromEntries(ms.map((m, i) => [`docs/milestones/M${i}.md`, m])) }, (dir) => { const r = dc1(dir); return [r.findings, r.warnings]; });

test('DC1 fails an open decision once a milestone past the skeleton is active or closed, never before', () => {
  const open = '## PD-1 — SECRETTITLE *(open — week 1)*\n\nBody.\n';
  const red = [['decisions.md#decision/open/PD-1'], []];
  assert.deepEqual(at(open), [[], []]);
  for (const s of ['shaping', 'active', 'closed']) assert.deepEqual(at(open, staged('M1', s, { kind: 'skeleton' })), [[], []], `skeleton ${s}`);
  for (const s of ['shaping', 'killed']) assert.deepEqual(at(open, staged('M2', s)), [[], []], s);
  for (const s of ['active', 'closed']) assert.deepEqual(at(open, staged('M2', s)), red, s);
  // A kind that is missing is not the skeleton: the check never passes what it cannot read.
  assert.deepEqual(at(open, milestone('M2', 'active', ['x'])), red);
  assert.equal(inTree({ 'decisions.md': open, 'docs/milestones/M2.md': staged('M2', 'active') }, (dir) => /SECRET/.test(dc1(dir).out)), false);
});

test('DC1 counts a test milestone as past the skeleton only once the skeleton is before it in order and has ended', () => {
  const open = '## PD-1 — t *(open — week 1)*\n';
  const red = ['decisions.md#decision/open/PD-1'];
  const test_ = (id, s) => staged(id, s, { kind: 'test' });
  const skeleton = (id, s) => staged(id, s, { kind: 'skeleton' });
  for (const s of ['active', 'closed']) assert.deepEqual(at(open, test_('M1', s), skeleton('M2', 'closed'))[0], [], `before it, ${s}`);
  for (const s of ['shaping', 'active']) assert.deepEqual(at(open, skeleton('M1', s), test_('M1.1', 'active'))[0], [], `skeleton ${s}`);
  for (const s of ['closed', 'killed']) assert.deepEqual(at(open, skeleton('M1', s), test_('M1.1', 'active'))[0], red, `skeleton ${s}`);
  assert.deepEqual(at(open, test_('M1', 'active'))[0], red, 'no skeleton to compare with');
  assert.deepEqual(at(open, skeleton('M1', 'active'), test_('launch-test', 'active'))[0], red, 'an id that cannot be compared');
  assert.deepEqual(at(open, skeleton('walking', 'active'), test_('M1.1', 'active'))[0], red, 'a skeleton whose id cannot be compared');
});

test('an open decision whose named event has happened stays green here: status asks for the re-read (D-064, known limitation)', () => {
  assert.deepEqual(at('## PD-1 — t *(open — week 1)*\n\nReopens when: 2020-01-01 passes\n', staged('M2', 'active')), [[], []]);
});

test('DC1 leaves an open decision that says when it returns, on a line or in its heading; an unreadable one does not count', () => {
  const m2 = staged('M2', 'active');
  assert.deepEqual(at('## PD-1 — t *(open — week 1)*\n\nReopens when: 2027-01-31 passes\n', m2)[0], []);
  assert.deepEqual(at('## PD-1 — t *(open — week 1 · closes when M4 is closed)*\n', m2)[0], []);
  assert.deepEqual(at('## PD-1 — t *(open — week 1)*\n\nReopens when: the vendor moves\n', m2), [['decisions.md#decision/open/PD-1'], ['decisions.md#decision/unreadable/PD-1']]);
  assert.deepEqual(at('## PD-1 — t *(open — week 1)*\n\nAmends: F-07\n', m2)[0], ['decisions.md#decision/open/PD-1']);
});

test('DC1 waits for a reopened decision until a milestone whose appetite starts after that day', () => {
  const md = '## PD-1 — t *(open — reopened 2026-02-10)*\n\nReopened 2026-02-10: open again\n';
  const red = ['decisions.md#decision/open/PD-1'];
  assert.deepEqual(at(md, staged('M2', 'active'))[0], []);
  assert.deepEqual(at(md, staged('M2', 'closed'), staged('M3', 'shaping', { appetite: '2026-03-02..2026-03-27' }))[0], []);
  assert.deepEqual(at(md, staged('M2', 'closed'), staged('M3', 'active', { appetite: '2026-02-10..2026-03-27' }))[0], []);
  assert.deepEqual(at(md, staged('M2', 'closed'), staged('M3', 'active', { appetite: '2026-02-11..2026-03-27' }))[0], red);
});

test('a reopened date that is no real day, or is after today, is no exemption; today itself is one (AR-8)', () => {
  const found = (date) => inTree({ 'decisions.md': `## PD-1 — t *(open — reopened ${date})*\n`, 'docs/milestones/M2.md': staged('M2', 'active') }, (dir) => dc1(dir, { CHECK_TODAY: '2026-03-10' }).findings);
  for (const date of ['2026-03-10', '2026-02-10']) assert.deepEqual(found(date), [], date);
  for (const date of ['2026-03-11', '2099-01-01', '2026-02-30', '2026-02-99']) assert.deepEqual(found(date), ['decisions.md#decision/open/PD-1'], date);
});

// AR-1 of the 0.5 review: open is read from the record's entries, so a heading written another way never passes in silence.
const SHAPES = ['### PD-1 — t *(open — week 1)*', '## PD-1: t *(open — week 1)*', '## PD-1 — t *(Open — week 1)*', '## PD-1 — t *(open — week 1 (see D-005))*', '## PD-1 - t *(open — week 1)*', '## PD-1 t *( open)*', '## PD-1 — t *(open — week 1', '## PD-1 — A *(design)* step *(open)*', `## PD-1 — ${'x'.repeat(600)} *(open)*`, '## PD-1 — t _(open — week 1)_'];

test('DC1 and status both read an open decision whatever its heading level, mark, case or inner bracket', () => {
  for (const h of SHAPES) assert.deepEqual(at(`${h}\n`, staged('M2', 'active'))[0], ['decisions.md#decision/open/PD-1'], h.slice(0, 80));
  for (const h of ['## PD-1 — t *(decided 2026-03-01)*', '## PD-1 — t *(accepted)*', '## PD-1 — t, still open', '## PD1 — t *(open)*', '## Notes *(open)*']) assert.deepEqual(at(`${h}\n`, staged('M2', 'active'))[0], [], h);
  const dir = mkdtempSync(join(tmpdir(), 'decisions-surface-'));
  try {
    cpSync(join(SRC, 'ci/fixtures/status/decisions-control'), dir, { recursive: true });
    writeFileSync(join(dir, 'decisions.md'), SHAPES.map((h, i) => h.replace('PD-1', `PD-${i + 1}`)).join('\n\n'));
    const out = spawnSync(process.execPath, [join(SRC, 'ci/status.mjs'), dir], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-03-10' } }).stdout;
    SHAPES.forEach((h, i) => assert.match(out, new RegExp(`\\(you\\) Decide "[^"]+" \\(PD-${i + 1}, open`), h.slice(0, 80)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the title and status of an open decision are as written; an id over nine digits is listed by its line', () => {
  const read = (md) => openDecisions(md, parseDecisions(md).entries).map(({ id, title, status }) => [id, title, status]);
  assert.deepEqual(read('## PD-3 — Which map — ours? *(open — week 1)*\n\n### PD-4: Cash *(Open — week 2 (see D-005))*\n'), [['PD-3', 'Which map — ours?', 'open — week 1'], ['PD-4', 'Cash', 'Open — week 2 (see D-005)']]);
  assert.deepEqual(read('## PD-5 — Keys _(open — week 3)_\n'), [['PD-5', 'Keys', 'open — week 3']]);
  const long = `# x\n\n## PD-${'1'.repeat(2000)} — t *(open)*\n`;
  assert.deepEqual(read(long), [['line-3', 't', 'open']]);
  const r = inTree({ 'decisions.md': long, 'docs/milestones/M2.md': staged('M2', 'active') }, (dir) => dc1(dir));
  assert.deepEqual([r.findings, r.out.includes('1111111111')], [['decisions.md#decision/open/line-3'], false]);
});

test('a Contents item is read whole: a feature or a decision named past 500 characters of its joined lines counts', () => {
  const md = '## PD-1 — t *(decided 2026-03-01)*\n\nAmends: F-07\n';
  const long = `x${'\n   six words on a wrapped line'.repeat(30)}`;
  assert.deepEqual(at(md, staged('M2', 'closed', { items: [`${long}\n   (F-07) · #12`] }))[0], ['decisions.md#decision/uncited/PD-1/F-07']);
  assert.deepEqual(at(md, staged('M2', 'closed', { items: [`${long}\n   (F-07, PD-1) · #12`] }))[0], []);
  const built = { items: ['x (F-07)'] };
  const two = { 'decisions.md': md, 'docs/milestones/M2.md': staged('M2', 'closed', built), 'docs/milestones/M3.md': staged('M3', 'closed', built) };
  assert.deepEqual(inTree(two, (dir) => readDecisions(dir).owedAtClose().map((o) => o.milestone)), ['M2'], 'the first milestone that built it is named');
});

// How many times `fn` looks in a set or adds to one. A count of work, never a time, so a loaded machine changes nothing
// (#778). One past `limit` stops `fn`: what an item names is being compared pair by pair again.
const setWork = (limit, fn) => {
  const { has, add } = Set.prototype;
  let count = 0;
  const counted = (real) => function (x) {
    if (++count > limit) throw new Error(`more than ${limit} set operations: the work no longer grows with the text`);
    return real.call(this, x);
  };
  Object.assign(Set.prototype, { has: counted(has), add: counted(add) });
  try {
    return fn();
  } finally {
    Object.assign(Set.prototype, { has, add });
  }
};

// Status reads the milestones in every session's hook, with no time limit (#791). Each shape is 4,000 ids or items, and
// pair by pair is 1,000,000 operations or more.
test('a long Contents item, and many items and decisions on one feature, are read once each, never pair by pair', () => {
  const n = 4_000;
  const list = (count, f) => Array.from({ length: count }, (_, i) => f(i));
  const amending = (count, f) => list(count, (i) => `## PD-${i + 1} — t *(decided 2026-03-01)*\n\nAmends: ${f(i)}\n`).join('\n');
  const many = n / 4;
  const shapes = {
    'one item of distinct ids': [amending(1, () => 'F-07'), [list(n, (i) => `F-${i + 10} PD-${i + 100_000}`).join(' ')]],
    'one item of distinct ids, its features amended': [amending(many, (i) => `F-${i + 10}`), [list(n, (i) => `F-${i + 10} PD-${i + 100_000}`).join(' ')]],
    'one item repeating a feature many decisions amend': [amending(many, () => 'F-07'), [list(n, (i) => `F-07 PD-${i + 100_000}`).join(' ')]],
    'many items citing one feature many decisions amend': [amending(many, () => 'F-07'), list(n, (i) => `x (F-07, PD-${i + 100_000})`)],
    'many items that each name every decision and every feature it amends': [amending(40, () => list(40, (i) => `F-${i + 10}`).join(', ')), list(n / 40, () => `x (${list(40, (i) => `F-${i + 10} PD-${i + 1}`).join(' ')})`)],
    'many items, and many decisions amending other features': [amending(many, (i) => `F-${i + 10_000}`), list(n, (i) => `x (F-${i + 10}, PD-${i + 100_000})`)],
  };
  for (const [name, [md, items]] of Object.entries(shapes)) {
    inTree({ 'decisions.md': md, 'docs/milestones/M2.md': staged('M2', 'closed', { items }) }, (dir) => {
      assert.doesNotThrow(() => setWork(20 * n, () => { const r = readDecisions(dir); r.unreadFolders(); r.owedAtClose(); }), name);
    });
  }
});

test('an open decision is the owner\'s to answer or put off, and the fix says so', () => {
  const fix = inTree({ 'decisions.md': '## PD-1 — t *(open)*\n', 'docs/milestones/M2.md': staged('M2', 'active') }, (dir) => dc1(dir).fixes[0]);
  assert.equal(fix, "Name the event or date that brings it back on a `Reopens when:` line under its heading, or answer it: either is the owner's call (/clarify asks).");
});

test('the fix for an unreadable line is for the line it is: a condition, an Amends: line, or both', () => {
  const fix = (md) => inTree({ 'decisions.md': `## PD-1 — t *(decided 2026-03-01)*\n\n${md}\n`, 'docs/milestones/M1.md': staged('M1', 'closed') }, (dir) => dc1(dir).fixes[0]);
  const [condition, amends, both] = ['Reopens when: the moon is full', 'Amends: the booking page', 'Amends: the booking page\nReopens when: the moon is full'].map(fix);
  assert.match(condition, /^Say which event or date brings it back, /);
  assert.equal(amends, 'Name each feature it changes as `F-<n>` on its `Amends:` line, with nothing else on that line.');
  assert.match(both, /^Name each feature it changes as `F-<n>` on its `Amends:` line, and say which event or date brings it back/);
  for (const f of [condition, amends, both]) assert.ok(f.length <= 160, f);
});

test('an item moved to another milestone was not built by the one it left; the one it moved to counts (AR-3)', () => {
  const md = '## PD-1 — t *(decided 2026-03-01)*\n\nAmends: F-07\n';
  const m2 = staged('M2', 'closed', { items: ['x (F-07) · moved to M3#1'] });
  for (const s of ['shaping', 'active']) assert.deepEqual(at(md, m2, staged('M3', s, { items: ['x (F-07)'] }))[0], [], s);
  assert.deepEqual(at(md, m2, staged('M3', 'closed', { items: ['x (F-07)'] }))[0], ['decisions.md#decision/uncited/PD-1/F-07']);
});

test('DC1 fails an uncited amendment once a milestone that builds the feature is closed; a citation clears it', () => {
  const md = '## PD-1 — t *(decided 2026-03-01)*\n\nAmends: F-07\n';
  const builds = { items: ['x (F-07)'] };
  for (const s of ['shaping', 'active', 'killed']) assert.deepEqual(at(md, staged('M2', s, builds))[0], [], s);
  assert.deepEqual(at(md, staged('M2', 'closed'))[0], [], 'a closed milestone that builds another feature');
  assert.deepEqual(at(md, staged('M2', 'closed', builds))[0], ['decisions.md#decision/uncited/PD-1/F-07']);
  assert.deepEqual(at(md, staged('M2', 'closed', { items: ['x (F-07, PD-1)'] }))[0], []);
  const doc = { 'docs/features/F-07.md': '# F-07 — x\n\nPD-1 changed this.\n' };
  inTree({ 'decisions.md': md, 'docs/milestones/M2.md': staged('M2', 'closed', builds), ...doc }, (dir) => assert.deepEqual(dc1(dir).findings, []));
});

test('DC1 only warns on an unreadable or stray condition until a milestone is closed; a linked folder always fails', () => {
  const md = 'Closes when: M3 is closed\n\n## PD-1 — t *(decided 2026-03-01)*\n\nReopens when: SECRETWORD happens\n';
  const both = ['decisions.md#decision/unreadable/PD-1', 'decisions.md#decision/stray'];
  for (const s of ['shaping', 'active', 'killed']) assert.deepEqual(at(md, staged('M1', s)), [[], both], s);
  assert.deepEqual(at(md, staged('M1', 'closed', { kind: 'skeleton' })), [both, []]);
  inTree({ 'decisions.md': '## PD-1 — t\n', 'elsewhere/a.md': 'x\n', 'docs/a.md': 'x\n' }, (dir) => {
    symlinkSync('../elsewhere', join(dir, 'docs/features'));
    assert.deepEqual([dc1(dir).exit, dc1(dir).findings], [1, ['docs/features#decision/folder']]);
  });
});

test('a decision whose closing condition has happened fails nothing: status only reminds (D-064)', () => {
  assert.deepEqual(at('## PD-1 — t *(decided 2026-03-01)*\n\nCloses when: M2 is closed\n', staged('M2', 'closed')), [[], []]);
});

test("DC1 is green on slipway's own record", () => {
  const r = dc1(SRC);
  assert.deepEqual([r.exit, r.findings], [0, []], r.out);
});

test('strays: a labelled line in no entry, fenced too once an entry has begun; a fenced example above the first is not one', () => {
  const strays = (md) => parseDecisions(md).strays;
  assert.deepEqual(strays('# Decisions\n\n```\nAmends: F-07\nReopens when: F-07 has a doc\n```\n\n## PD-1 — t\n\nAmends: F-07\n'), []);
  assert.deepEqual(strays('# Decisions\n\nAmends: F-07\n\n## PD-1 — t\n'), [3]);
  assert.deepEqual(strays('## PD-1 — t\n\n## Notes\n\nCloses when: M2 is closed\n```\nAmends: F-07\n```\n'), [5, 7]);
  assert.deepEqual(strays('## PD1 — t\n\nReopens when: M2 is active\n'), [3]);
  assert.deepEqual(strays('## PD-1 — t\n\n```markdown\n## Example\nAmends: F-07\n```\n\nCloses when: M2 is closed\n'), [5, 8]);
  // Under a level-3 heading the entry goes on; a lookalike label is prose wherever it sits.
  assert.deepEqual(strays('## PD-1 — t\n\n### Notes\n\nAmends: F-07\n\n## Notes\n\n- Amends: F-07\n**Closes when:** M2 is closed\n'), []);
  inTree({ 'decisions.md': '## PD1 — t\n\nReopens when: M2 is active\n' }, (dir) => assert.deepEqual(readDecisions(dir).strays, [3]));
  // A heading with no id it can read that holds a clause opening is a stray too, at any level; one with none is not.
  assert.deepEqual(strays('## PD-1 — t\n\n## PD3 — u *(decided 2026-03-01 · reopens when M2 is active)*\n\n### PD4 — v, provisional until the vendor signs\n\n## Week 1 — decide before M1 closes\n'), [3, 5]);
  assert.deepEqual(strays('# Decisions\n\n```\n## PD3 — u *(decided 2026-03-01 · reopens when M2 is active)*\n```\n\n## PD-1 — t\n'), []);
  // Inside an entry too (the cold review of #475, round 2): a typo'd `### PD3` is read as PD-1's body and is a stray.
  const inEntry = parseDecisions('## PD-1 — t\n\nReopens when: M2 is active\n\n### PD3 — u *(decided 2026-03-01 · reopens when M3 is active)*\n\n### Notes\n');
  assert.deepEqual([inEntry.strays, inEntry.entries.length, inEntry.entries[0].conditions.length], [[5], 1, 1]);
  // The clause opening is read on the whole line, past the cut at 500 characters.
  assert.deepEqual(strays(`## PD-1 — t\n\n## Notes ${'x'.repeat(600)} reopens when M2 is active\n`), [3]);
});

test('a folder above a folder the reader reads (docs, dev) that is a link is named unread, never read through', () => {
  inTree({ 'decisions.md': '## PD-1 — t\n\nAmends: F-06\nReopens when: M2 is active\n', 'elsewhere/features/six.md': '# F-06 — x\n', 'elsewhere/milestones/M2-a.md': milestone('M2', 'active', ['x (F-06)']) }, (dir) => {
    symlinkSync(join(dir, 'elsewhere'), join(dir, 'dev'));
    symlinkSync(join(dir, 'elsewhere'), join(dir, 'docs'));
    const r = readDecisions(dir);
    assert.deepEqual(r.owed().map((o) => o.docs), [[]]);
    assert.deepEqual(r.fired('2026-03-10'), []);
    assert.deepEqual(r.unreadFolders(), ['dev/features', 'docs/features', 'docs/milestones', 'docs/reviews']);
  });
});

test('status lines: none without a record; the Unreadable and stray lines cap at 20, then say how many more', () => {
  assert.deepEqual(decisionLines(readDecisions(join(tmpdir(), 'no-such-root-for-decisions')), '2026-03-10'), []);
  const many = Array.from({ length: 23 }, (_, i) => `## PD-${i + 1} — t\n\nReopens when: the moon is full\n`).join('\n');
  const [u] = lines({ 'decisions.md': many });
  assert.match(u, /^\(you or an agent\) Say what should bring each decision back, or which feature it changes\. 23 decisions say /);
  assert.match(u, /\(PD-1, PD-2, .*PD-19, PD-20 and 3 more\)/);
  assert.equal(u.includes('PD-21'), false);
  const strays = Array.from({ length: 22 }, () => 'Amends: F-07').join('\n');
  const [s] = lines({ 'decisions.md': `# Decisions\n\n${strays}\n` });
  assert.match(s, /^\(you or an agent\) Move each condition line in decisions\.md under its decision's heading, .* Lines 3, 4, .*, 22 and 2 more hold conditions under no decision heading /);
  assert.match(lines({ 'decisions.md': '# Decisions\n\nAmends: F-07\n' })[0], /Line 3 holds a condition under no decision heading .* correct a heading's id, .* It blocks the checks, once a milestone closes\. It waits on nothing\.$/);
});

test('status lines: every line says who acts first, then what it blocks and what it waits on, in the writing standard\'s form, and prints no record text', () => {
  const files = {
    'decisions.md': [
      '## PD-1 — SECRETTITLE *(decided 2026-03-01)*\n\nAmends: F-06\nReopens when: 2026-03-01 passes\nCloses when: M2 is closed',
      '## PD-2 — t *(decided 2026-03-01 · provisional until SECRETWORD)*',
      '## PD3 — SECRETTITLE\n\nAmends: F-07',
    ].join('\n\n'),
    'dev/features/six.md': '# F-06 — SECRETDOC\n\nVersion: 0.1\n',
    'docs/milestones/M2-a.md': milestone('M2', 'closed', ['x (F-06)']),
    'docs/reviews': 'a file where the folder goes',
  };
  const out = lines(files);
  const kind = (l) => [['Owed citation', /^\(you or an agent\) Write what the decision /], ['Decision reopens', /^\(you\) Re-read the decision /], ['Decision closes', /^\(you or an agent\) Close the decision /], ['Unreadable condition', /^\(you or an agent\) Say what should bring /], ['Stray condition line', /^\(you or an agent\) Move each condition line /], ['Unread folder', /^\(you or an agent\) Make /]].find(([, re]) => re.test(l))?.[0];
  assert.deepEqual(out.map(kind), ['Owed citation', 'Decision reopens', 'Decision closes', 'Unreadable condition', 'Stray condition line', 'Unread folder']);
  for (const l of out) {
    assert.match(l, / It blocks [^.]+\. It waits on [^.]+\.$/, l);
    assert.equal(/SECRET/.test(l), false, l);
    // F-16 rule 3: no dash between clauses and no semicolon outside a quoted span.
    assert.equal(/ — /.test(l.replace(/"[^"]*"/g, '')), false, l);
    assert.equal(/;/.test(l), false, l);
  }
});

test('status lines: an id or a path outside the printable shape is never printed', () => {
  const owed = (docs) => decisionLines({ missing: null, strays: [], owed: () => [{ id: 'PD-1', feature: 6, docs }], fired: () => [], unreadable: () => [], unreadFolders: () => [] }, '2026-03-10');
  assert.match(owed(['dev/features/a.md', 'dev/features/a b.md', 'docs/features/../x.md'])[0], /into dev\/features\/a\.md, the feature's doc\. It amends/);
  assert.match(owed(['dev/features/sub/a.md'])[0], /into the feature's doc\. It amends/);
  const odd = decisionLines({ missing: null, strays: [], owed: () => [{ id: 'PD-1\n- Next: x', feature: 6, docs: [] }], fired: () => [{ id: 'X-1', kind: 'reopens', where: 'line', events: [{ said: 'M2 is active' }] }], unreadable: () => [{ id: 'PD-1 x' }], unreadFolders: () => ['docs/other', '../x'] }, '2026-03-10');
  assert.deepEqual(odd, []);
});

test("status lines: AR-1, the current review is said to cover the decision only when the doc names it", () => {
  const rec = '## PD-1 — a\n\nReopens when: F-07 is reviewed\n\n## PD-2 — b\n\nAmends: F-08\nReopens when: F-08 is reviewed\n';
  const doc = (n, body = '') => `# F-${n} — x\n\nVersion: 0.2\n${body}`;
  const review = (path) => `# Review\n\nReviewed: ${path} @ abc1234\nVersion line: Version: 0.2\n`;
  const out = lines({ 'decisions.md': rec, 'dev/features/seven.md': doc('07'), 'dev/features/eight.md': doc('08', '\nPD-2 is in its Contract.\n'), 'docs/reviews/a.md': review('dev/features/seven.md'), 'docs/reviews/b.md': review('dev/features/eight.md') });
  assert.equal(out.length, 2);
  assert.match(out[0], /^\(you\) Re-read the decision \(PD-1\) and say whether it still holds\. Its condition has happened \(F-07 is reviewed\)\. /);
  assert.match(out[1], /^\(you\) Re-read the decision \(PD-2\) and say whether it still holds\. Its condition has happened \(F-08 is reviewed, and that review already covers the decision\)\. /);
});

test("slipway's own record: §10's Amends lines are in place, and status owes nothing from it but D-044's two citations and one each for D-052 and D-053", () => {
  const r = readDecisions(SRC);
  const amends = Object.fromEntries(r.entries.map((e) => [e.id, e.conditions.filter((c) => c.kind === 'changes').flatMap((c) => c.features)]));
  const want = { 'D-015': [1], 'D-017': [2], 'D-018': [4], 'D-019': [5], 'D-020': [6], 'D-022': [7], 'D-024': [9], 'D-027': [10], 'D-036': [12], 'D-037': [13], 'D-042': [14], 'D-044': [4, 6], 'D-045': [15], 'D-046': [16] };
  for (const [id, fs] of Object.entries(want)) assert.deepEqual(amends[id], fs, id);
  assert.deepEqual([r.strays, r.unreadable(), r.fired('2999-01-01').map((f) => f.id), r.unreadFolders()], [[], [], [], []]);
  // D-044's citations are the honest debt its prose records; one in each doc clears them, and nothing else may be owed.
  // D-052 and D-053 amend F-16, which stays at 0.6 until its as-built rewrite (#552) names them (the owner, 2026-10-27):
  // pinned exactly, so the rewrite fails this line and drops them.
  const later = r.owed().filter((o) => o.id !== 'D-044');
  assert.deepEqual(later.map((o) => [o.id, o.feature, o.docs]), [['D-052', 16, ['dev/features/plain-language.md']], ['D-053', 16, ['dev/features/plain-language.md']]]);
});

// #503: a malformed Starts: line is named by K1 as malformed and warned by DC1 as unreadable, on one fixture. Never red in DC1.
test('a malformed Starts: line is named by K1 as malformed and by DC1 as unreadable', () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'ci');
  const run = (check) => spawnSync(process.execPath, [join(dir, 'checks', 'meta', check), join(dir, 'fixtures', 'known-bad', 'k1', 'test-bad-target')], { encoding: 'utf8' });
  const flat = (s) => s.replace(/\s+/g, ' ');
  assert.match(flat(run('k1-frame.mjs').stdout), /PD-1's Starts: line on decisions\.md line 9 cannot be read: the form is "Starts: M<n> · RISK-n, RISK-n", alone on its line, and the owner says which milestone it starts K1 · M1\.20#risk\/test-target/);
  assert.match(flat(run('dc1-decisions.mjs').stdout), /Warning: A decision has a Starts: line \(line 9\) that cannot be read, so it starts no test milestone\. .*DC1 · decisions\.md#decision\/starts\/PD-1/);
});

// #503: which milestone a line that cannot be read is said for, and what DC1 says once per decision.
test('a Starts: line that cannot be read is said for the milestone it names or for any when it names none, never from a fence', () => {
  const cause = (lines, id) => {
    const [e] = parseDecisions(`# Decisions\n\n## PD-1 — x *(decided 2026-07-30)*\n\n${lines}\n`).entries;
    return testStart({ id, kind: 'test', tests: 'RISK-1', decided: 'PD-1' }, () => e).causes.join();
  };
  assert.match(cause('Starts: next week', 'M1.1'), /line 5 cannot be read/, 'a line naming no milestone');
  assert.match(cause('Starts: M1.1 RISK-1', 'M1.1'), /line 5 cannot be read/, 'a line naming this milestone');
  assert.match(cause('Starts: M1.2 RISK-1', 'M1.1'), /has no "Starts: M1\.1/, 'a line naming another milestone');
  assert.match(cause('```\nStarts: next week\n```', 'M1.1'), /has no "Starts: M1\.1/, 'a line in a fence is an example');
});

test('DC1 warns once for a decision, with the first line and how many cannot be read', () => {
  inTree({ 'decisions.md': '# Decisions\n\n## PD-1 — x *(decided 2026-07-30)*\n\nStarts: M1.1 RISK-1\nStarts: M1.2 RISK-1\n' }, (root) => {
    const out = spawnSync(process.execPath, [DC1, root], { encoding: 'utf8' }).stdout;
    assert.equal(out.match(/^Warning: /gm)?.length, 1, out);
    assert.match(out, /A decision has 2 Starts: lines that cannot be read, the first on line 5/);
  });
});
