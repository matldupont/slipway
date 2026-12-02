// scripts/mt1.test.mjs, part: #722's relief. A call of a changed test file the head places no test in, that the pull
// request did not change, and that sits at the same place in the base's file, unchanged byte for byte, with no test the
// base's run places in it, was out before this pull request: `out-at-base`, a warning, never a finding, and never what
// makes nothing-judged. The place is found by a whitespace-sensitive diff of the file, so a call that ran on the base
// never takes the evidence of a dead one with the same text (#726's review). Inert stand-in fixtures, judged by MT1 --run.

import assert from 'node:assert/strict';
import test from 'node:test';
import { CART, project, testFile } from '../mutation/project.mjs';
import { CHANGED, FILE, mt1, removeAll } from './run.part.mjs';

const OLD = { failsWhen: CHANGED };
const routed = (o) => project({ base: { 'pkgs/app/src/cart.ts': CART, [FILE]: o.base ?? testFile(['old']) }, config: { tests: { old: OLD }, ...o.config } });
// The stand-in, like Vitest here, collects no test from a call behind an `if`: such a call is out on the base and the head.
const gated = (mod = '') => `if (process.env.NOT_SET) it${mod}('adds', () => {\n  expect(add(1, 2)).toBe(3);\n});\n`;
const ONE = "if (process.env.NOT_SET) it('adds', () => { expect(add(1, 2)).toBe(3); });\n";
const OUT = [0, [], [`${FILE}#not-judged/out-at-base`]];
const BOTH = [1, [`${FILE}#left-out`], [`${FILE}#not-judged/out-at-base`]];
const LEFT = [1, [`${FILE}#left-out`], []];
const judged = (r) => [r.status, [...new Set(r.ids)], [...new Set(r.warned)]];
// The base and head of one test file, judged.
const judge = (t, base, head, o = {}) => {
  const p = o.project ? o.project(base) : routed({ base, config: o.config });
  removeAll(t, p);
  p.commit({ [FILE]: head, ...o.also });
  return mt1(p);
};

// A call that makes one row for each line of rows.ts holding `row:`, at line 9 on rows.ts and at line 13 on a table
// that is not there.
const ROWS = 'pkgs/app/src/rows.ts';
const EACH = "it.each(rows)('row %i', (r) => {\n  expect(add(1, 2)).toBe(3);\n});\n";
const ROWS_ONE = "export const rows = [\n  'row:1',\n];\n";
const ROWS_NONE = 'export const rows = [\n];\n';
const tabled = (file, config = {}) => project({ base: { 'pkgs/app/src/cart.ts': CART, [ROWS]: ROWS_ONE, [FILE]: file }, config: { tests: { old: OLD }, rowsFrom: { 'row %i@9': { file: ROWS, has: 'row:' }, 'row %i@13': { file: 'pkgs/app/src/none.ts', has: 'row:' } }, ...config } });

test('an untouched test call the base also places no test in is out-at-base: named by its line, never a finding (#722)', (t) => {
  const base = `${testFile(['old'])}\n${gated()}`;
  const p = routed({ base });
  removeAll(t, p);
  p.commit({ [FILE]: `${base}// touched\n` });
  const r = mt1(p);
  assert.deepEqual([r.status, r.ids, r.warned], [0, [], [`${FILE}#not-judged/out-at-base`]], r.out);
  assert.match(r.json.warnings[0].detail, /the runner reports no test in the call at line 8, nor in the same call, at line 8, on the base branch\.$/);
  assert.match(r.json.warnings[0].fix, /^Make it run, keep it out in `ci\/tests-can-fail\.yaml`, or remove it/);
  // The same call with a line of its own changed is this pull request's: a left-out finding, though the base left it out.
  p.commit({ [FILE]: `${testFile(['old'])}\n${gated().replace('add(1, 2)', 'add(2, 1)')}` });
  const changed = mt1(p);
  assert.deepEqual([changed.status, changed.ids, changed.warned], [1, [`${FILE}#left-out`], []], changed.out);
  // Moved above the old test with its text kept, its lines are in the diff: it is this pull request's too.
  p.commit({ [FILE]: `${testFile([])}${gated()}\n${testFile(['old']).slice(testFile([]).length)}` });
  const moved = mt1(p);
  assert.deepEqual([moved.status, moved.ids, moved.warned], [1, [`${FILE}#left-out`], []], moved.out);
});

test('an untouched test call the base places a test in and the head does not stays a left-out finding (#722)', (t) => {
  // The call makes one row for each line of rows.ts holding `row:`: the base has one, the head none.
  const ROWS = 'pkgs/app/src/rows.ts';
  const each = "import { rows } from './rows';\nit.each(rows)('row %i', (r) => {\n  expect(add(1, 2)).toBe(3);\n});\n";
  const base = `${testFile(['old'])}\n${each}`;
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, [ROWS]: "export const rows = [\n  'row:1',\n];\n", [FILE]: base }, config: { tests: { old: OLD }, rowsFrom: { 'row %i': { file: ROWS, has: 'row:' } } } });
  removeAll(t, p);
  p.commit({ [ROWS]: 'export const rows = [\n];\n', [FILE]: `${base}// touched\n` });
  const r = mt1(p);
  assert.deepEqual([r.status, r.ids, r.warned], [1, [`${FILE}#left-out`], []], r.out);
  assert.match(r.json.findings[0].detail, /the runner reports no test in the call at line 9\.$/);
});

test('a base report that places a test in no call the step reads gives no relief (#722, #726)', (t) => {
  const base = `${testFile(['old'])}\nimport { rows } from './rows';\n${EACH}`;
  const p = tabled(base, { placeAt: { 'row 1': { line: 3, column: 1 } } });
  removeAll(t, p);
  p.commit({ [ROWS]: ROWS_NONE, [FILE]: `${base}// touched\n` });
  const r = mt1(p);
  assert.deepEqual([r.status, r.ids, r.warned], [1, [`${FILE}#left-out`], []], r.out);
});

test('a call the base skipped, unskipped by the pull request around it and still out, stays left out (#722, #726)', (t) => {
  const inside = (open) => `${testFile(['old'])}\n${open}('d', () => {\n${gated()}});\n`;
  const p = routed({ base: inside('describe.skip') });
  removeAll(t, p);
  p.commit({ [FILE]: inside('describe') });
  const r = mt1(p);
  assert.deepEqual([r.status, r.ids, r.warned], [1, [`${FILE}#left-out`], []], r.out);
});

// Two calls with one text, lines 9-11 reading rows.ts and 13-15 a table that is not there: on the base, the first runs
// one row and the second none. The head empties rows.ts, so neither runs there.
const twins = (pre = ['', '']) => `${testFile(['old'])}\nimport { rows } from './rows';\n${pre[0]}${EACH}\n${pre[1]}${EACH}`;
test('of two calls with one text, only the one out on the base is relieved; the one that ran stays left out (#722, #726)', (t) => {
  const r = judge(t, twins(), `${twins()}// touched\n`, { project: tabled, also: { [ROWS]: ROWS_NONE } });
  assert.deepEqual(judged(r), BOTH, r.out);
  assert.match(r.json.warnings[0].detail, /call at line 13, nor in the same call, at line 13, on the base branch\.$/);
  // The dead one deleted, the one that ran is left: no relief.
  const gone = judge(t, twins(), `${testFile(['old'])}\nimport { rows } from './rows';\n${EACH}`, { project: tabled, also: { [ROWS]: ROWS_NONE } });
  assert.deepEqual(judged(gone), LEFT, gone.out);
});

test('the one that ran deleted above its dead twin, the dead one keeps its relief at its new line (#722, #726)', (t) => {
  // Lines 10-12 ran on the base and 15-17 did not; the head keeps only the second, at lines 10-12.
  const config = { tests: { old: OLD }, rowsFrom: { 'row %i@10': { file: ROWS, has: 'row:' }, 'row %i@15': { file: 'pkgs/app/src/none.ts', has: 'row:' } } };
  const project_ = (file) => project({ base: { 'pkgs/app/src/cart.ts': CART, [ROWS]: ROWS_ONE, [FILE]: file }, config });
  const r = judge(t, twins(['// ran\n', '// dead\n']), `${testFile(['old'])}\nimport { rows } from './rows';\n// dead\n${EACH}`, { project: project_, also: { [ROWS]: ROWS_NONE } });
  assert.deepEqual(judged(r), OUT, r.out);
  assert.match(r.json.warnings[0].detail, /call at line 10, nor in the same call, at line 15, on the base branch\.$/);
});

test('a call that ran, reindented into its dead twin\'s text, stays left out: whitespace is a change of place (#722, #726)', (t) => {
  const deep = EACH.replace('  expect', '    expect');
  const r = judge(t, `${testFile(['old'])}\nimport { rows } from './rows';\n${EACH}\n${deep}`, `${testFile(['old'])}\nimport { rows } from './rows';\n${deep}\n${deep}`, { project: tabled, also: { [ROWS]: ROWS_NONE } });
  assert.deepEqual(judged(r), BOTH, r.out);
  assert.match(r.json.warnings[0].detail, /call at line 13,/);
});

test('a copy of a dead call uncommented by the pull request stays left out: no call sits at its place on the base (#722, #726)', (t) => {
  const r = judge(t, `${testFile(['old'])}\n${gated()}/*\n${gated()}*/\n`, `${testFile(['old'])}\n${gated()}${gated()}`);
  assert.deepEqual(judged(r), BOTH, r.out);
  assert.match(r.json.warnings[0].detail, /call at line 8,/);
  assert.match(r.json.findings[0].detail, /call at line 11\.$/);
});

test('a call out at the base with any whitespace changed on its lines stays left out, though the step\'s diff ignores it (#722, #726)', (t) => {
  for (const [what, head] of [
    ['its body reindented', gated().replace('  expect', '    expect')],
    ['spaces after its last line', gated().replace('});\n', '});  \n')],
    ['a space before it on its first line', gated().replace(') it(', ')  it(')],
  ]) {
    const r = judge(t, `${testFile(['old'])}\n${gated()}`, `${testFile(['old'])}\n${head}`);
    assert.deepEqual(judged(r), LEFT, `${what}\n${r.out}`);
  }
});

test('two calls on one line give no relief to either (#722, #726)', (t) => {
  const two = "if (process.env.NOT_SET) it('a', () => {}); if (process.env.NOT_SET) it('b', () => {});\n";
  const r = judge(t, `${testFile(['old'])}\n${two}`, `${testFile(['old'])}\n${two}// touched\n`);
  assert.deepEqual(judged(r), LEFT, r.out);
});

// A one-line dead call at line 10 of the base, between comment lines `// a`, `// b` above and `// c`, `// d` below.
const around = (above, below = '// c\n// d\n') => `${testFile(['old'])}\n${above}${ONE}${below}`;
test('lines added or removed next to a call move its place on the base by exactly what they added and removed (#722)', (t) => {
  for (const [what, head, line] of [
    ['`// b` removed directly above: after head line 8, so head line 9 is base line 10', around('// a\n'), 9],
    ['`// c` removed directly below: after head line 10, the call\'s own, so it stays at 10', around('// a\n// b\n', '// d\n'), 10],
    ['two lines added at the top and `// b` removed directly above: head line 11 is base line 10', `${testFile(['old'])}// new 1\n// new 2\n\n// a\n${ONE}// c\n// d\n`, 11],
  ]) {
    const r = judge(t, around('// a\n// b\n'), head);
    assert.deepEqual(judged(r), OUT, `${what}\n${r.out}`);
    assert.match(r.json.warnings[0].detail, new RegExp(`call at line ${line}, nor in the same call, at line 10, on the base branch\\.$`), what);
  }
});
