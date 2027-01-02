// scripts/mt1.test.mjs, part: #722's relief. A call of a changed test file the head places no test in, that the pull
// request did not change, whose text (whitespace aside) names one call of the head's file and one of the base's, when
// that base call has the same text byte for byte, says no skip, and has no test the base's run places in it, was out
// before this pull request: `out-at-base`, a warning, never a finding, and never what makes nothing-judged. A text two
// calls share, on either side, relieves nothing (#726's review). Inert stand-in fixtures, judged by MT1 --run.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { spans } from '../../ci/checks/lib/mutants.mjs';
import { outAtBase } from '../../ci/checks/lib/mutation-base.mjs';
import { newTests } from '../../ci/checks/lib/mutation-tests.mjs';
import { CART, project, testFile } from '../mutation/project.mjs';
import { CHANGED, FILE, mt1, removeAll } from './run.part.mjs';

const OLD = { failsWhen: CHANGED };
const routed = (o) => project({ base: { 'pkgs/app/src/cart.ts': CART, [FILE]: o.base ?? testFile(['old']) }, config: { tests: { old: OLD }, ...o.config } });
// The stand-in, like Vitest here, collects no test from a call behind an `if`: such a call is out on the base and the head.
const gated = (mod = '') => `if (process.env.NOT_SET) it${mod}('adds', () => {\n  expect(add(1, 2)).toBe(3);\n});\n`;
const ONE = "if (process.env.NOT_SET) it('adds', () => { expect(add(1, 2)).toBe(3); });\n";
const OUT = [0, [], [`${FILE}#not-judged/out-at-base`]];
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
  assert.match(r.json.warnings[0].detail, /the runner reports no test in the call at line 8, nor in the call with its text on the base branch, at line 8\.$/);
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
const IMPORT = `${testFile(['old'])}\nimport { rows } from './rows';\n`;
const DEEP = EACH.replace('  expect', '    expect');
test('a text two calls of the base share relieves neither, kept, deleted, slid or reindented (#722, #726)', (t) => {
  // The call at line `ran` reads rows.ts, and the one at line `dead` a table that is not there.
  const at = (ran, dead) => (file) => project({ base: { 'pkgs/app/src/cart.ts': CART, [ROWS]: ROWS_ONE, [FILE]: file }, config: { tests: { old: OLD }, rowsFrom: { [`row %i@${ran}`]: { file: ROWS, has: 'row:' }, [`row %i@${dead}`]: { file: 'pkgs/app/src/none.ts', has: 'row:' } } } });
  const slidProject = at(10, 14);
  const relieved = [];
  for (const [what, base, head, made = tabled] of [
    ['both kept', twins(), `${twins()}// touched\n`],
    ['the dead one first, the one that ran deleted', twins(), `${IMPORT}${EACH}`, at(13, 9)],
    ['the dead one deleted', twins(), `${IMPORT}${EACH}`],
    ['the dead one deleted, two blank lines above', twins(['\n\n', '']), `${IMPORT}\n\n${EACH}`, at(11, 15)],
    ['the one that ran deleted above the dead one', twins(['// ran\n', '// dead\n']), `${IMPORT}// dead\n${EACH}`, at(10, 15)],
    ['the dead one and the line above it deleted', `${IMPORT}\n${EACH}// m\n${EACH}\n// tail\n`, `${IMPORT}\n${EACH}\n// tail\n`, slidProject],
    ['the one that ran reindented into the dead one\'s text', `${IMPORT}${EACH}\n${DEEP}`, `${IMPORT}${DEEP}\n${DEEP}`],
    ['the one that ran reindented into the dead one\'s text, the dead one deleted', `${IMPORT}${EACH}\n${DEEP}`, `${IMPORT}${DEEP}`],
  ]) {
    const r = judge(t, base, head, { project: made, also: { [ROWS]: ROWS_NONE } });
    if (JSON.stringify(judged(r)) !== JSON.stringify(LEFT)) relieved.push(`${what}: ${JSON.stringify(judged(r))}`);
  }
  assert.deepEqual(relieved, []);
});

test('a copy of a dead call uncommented by the pull request leaves both left out: two calls of the head share the text (#722, #726)', (t) => {
  const r = judge(t, `${testFile(['old'])}\n${gated()}/*\n${gated()}*/\n`, `${testFile(['old'])}\n${gated()}${gated()}`);
  assert.deepEqual(judged(r), LEFT, r.out);
  // A copy that differs only in whitespace is a copy too: the head's texts are counted with whitespace taken out.
  const deep = gated().replace('  expect', '    expect');
  const spaced = judge(t, `${testFile(['old'])}\n${gated()}/*\n${deep}*/\n`, `${testFile(['old'])}\n${gated()}${deep}`);
  assert.deepEqual(judged(spaced), LEFT, spaced.out);
  // Two dead calls with one text on one line are two calls of one text too.
  const two = "if (process.env.NOT_SET) it('a', () => {}); if (process.env.NOT_SET) it('a', () => {});\n";
  const line = judge(t, `${testFile(['old'])}\n${two}`, `${testFile(['old'])}\n${two}// touched\n`);
  assert.deepEqual(judged(line), LEFT, line.out);
});

test('a lone dead call keeps its relief when whitespace outside its text changes, and loses it when its text changes (#722)', (t) => {
  for (const [what, head, want] of [
    ['its body reindented', gated().replace('  expect', '    expect'), LEFT],
    ['spaces after its last line', gated().replace('});\n', '});  \n'), OUT],
    ['a space before it on its first line', gated().replace(') it(', ')  it(')],
  ]) {
    const r = judge(t, `${testFile(['old'])}\n${gated()}`, `${testFile(['old'])}\n${head}`);
    assert.deepEqual(judged(r), want ?? OUT, `${what}\n${r.out}`);
  }
});

// A one-line dead call at line 10 of the base, between comment lines `// a`, `// b` above and `// c`, `// d` below.
const around = (above, below = '// c\n// d\n') => `${testFile(['old'])}\n${above}${ONE}${below}`;
test('a lone dead call keeps its relief when lines around it are added or removed, named at its base line (#722)', (t) => {
  for (const [head, line] of [
    [around('// a\n'), 9],
    [around('// a\n// b\n', '// d\n'), 10],
    [`${testFile(['old'])}// new 1\n// new 2\n\n// a\n${ONE}// c\n// d\n`, 11],
  ]) {
    const r = judge(t, around('// a\n// b\n'), head);
    assert.deepEqual(judged(r), OUT, `${head}\n${r.out}`);
    assert.match(r.json.warnings[0].detail, new RegExp(`call at line ${line}, nor in the call with its text on the base branch, at line 10\\.$`));
  }
});

test('a base file the step cannot read gives no relief, and a call the head puts under a skip is the owner\'s skip (#722, #726)', (t) => {
  // The base does not parse; the head fixes it. The call is unchanged and out on both sides.
  const broken = judge(t, `${testFile(['old'])}\nconst x = ;\n${gated()}`, `${testFile(['old'])}\nconst x = 1;\n${gated()}`);
  assert.deepEqual(judged(broken), LEFT, broken.out);
  const skipped = judge(t, `${testFile(['old'])}\n${gated()}`, `${testFile(['old'])}\ndescribe.skip('d', () => {\n${gated()}});\n`);
  assert.deepEqual(judged(skipped), [0, [], [`${FILE}#not-judged/skipped`]], skipped.out);
});

// How many texts `fn` takes the whitespace out of (`bare`), with what `fn` gives. A count of work, never a time, so a
// loaded machine changes nothing (#778). One past `limit` stops `fn`: a text is being compared with every call again.
async function bared(limit, fn) {
  const real = String.prototype.replace;
  let count = 0;
  String.prototype.replace = function (what, by) {
    if (what instanceof RegExp && what.source === '\\s+' && ++count > limit) throw new Error(`more than ${limit} texts had their whitespace taken out: the work is no longer once per call`);
    return real.call(this, what, by);
  };
  try {
    return [await fn(), count];
  } finally {
    String.prototype.replace = real;
  }
}

// Once per call is 2 texts for each; the pairwise count of #727 is 2 for each pair of calls.
test('the calls of a file are counted once: 10,000 one-line calls, and a shared text is still not once (#727)', async () => {
  // Line 10002 ran and line 10003 did not: a text a dead call shares with one that ran is not once either.
  const text = `${ONE.repeat(10000)}if (process.env.NOT_SET) it('alone', () => {});\n${"it('pair', () => {});\n".repeat(2)}`;
  const read = spans('a.test.ts', text);
  const calls = 10003;
  const [{ unreported }, count] = await bared(3 * calls, () => newTests([{ name: 'pair', line: 10002, column: 1 }], read, { added: new Set(), removedAfter: [] }, text));
  assert.ok(count >= calls, `${count} texts counted: the count no longer sees the work`);
  assert.deepEqual([unreported.length, unreported.filter((c) => c.once).map((c) => c.line)], [10002, [10001]]);
});

// Once per base call is 2 texts for each; #758's filter over every base call for each held call is 2 for each pair.
test('the calls of a base file are counted once: 2,000 held calls against 2,000 are relieved (#758)', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mt1-held-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // Ten lines each keep the file under the most text the step reads of one (#658).
  const body = '  expect(add(1, 2)).toBe(3);\n'.repeat(10);
  const texts = Array.from({ length: 2000 }, (_, i) => `it('dead ${i}', () => {\n${body}})`);
  const file = 'pkgs/app/src/cart.test.ts';
  const at = join(dir, file);
  mkdirSync(dirname(at), { recursive: true });
  writeFileSync(at, texts.map((text) => `if (process.env.NOT_SET) ${text};\n`).join(''));
  // The runner stands in: its report loads the file and places no test in it.
  const run = async (argv) => {
    const out = argv.find((a) => a.startsWith('--outputFile=')).slice('--outputFile='.length);
    writeFileSync(out, JSON.stringify({ testResults: [{ name: at, status: 'passed', assertionResults: [] }] }));
    return { timedOut: false };
  };
  const ctx = { dir, copy: dir, env: {}, groups: { run }, callLimit: () => 1000, checkpoint: () => {} };
  const unit = { argv: [], pkg: { dir: 'pkgs/app', name: 'app' }, version: '5.0.3', call: { args: [] } };
  const held = texts.map((text, i) => ({ unit, file, from: file, line: i + 1, text, entry: { file, why: 'narrowed' } }));
  const [out, count] = await bared(3 * texts.length, () => outAtBase(ctx, held, async () => new Set([file])));
  assert.ok(count >= texts.length, `${count} texts counted: the count no longer sees the work`);
  assert.deepEqual([out.length, out.filter((e) => e.why === 'out-at-base').length], [2000, 2000]);
});
