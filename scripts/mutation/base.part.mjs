// scripts/mutation.test.mjs, part: #722's relief. A call of a changed test file the head places no test in, that the
// pull request did not change, is held for the base's run of that file. A base run that hangs, writes no report or does
// not load the file is never a pass: the run stops, or ends at its limit.

import assert from 'node:assert/strict';
import test from 'node:test';
import { CART, project, testFile } from './project.mjs';

const FILE = 'pkgs/app/src/cart.test.ts';
const gated = "if (process.env.NOT_SET) it('adds', () => {\n  expect(add(1, 2)).toBe(3);\n});\n";
const BASE = `${testFile(['old'])}\n${gated}`;
const TOUCHED = `${BASE}// touched\n`;
// Holds where line 11 lacks `// touched`: on the base only.
const atBase = { file: FILE, line: 11, has: '// touched' };
const KILL = { failsWhen: [{ file: 'pkgs/app/src/cart.ts', line: 2, has: 'return a + b' }] };
const ways = /excuse `pkgs\/app\/src\/cart\.test\.ts` in `ci\/exceptions\.yaml`/;

test('a base run of a changed test file that writes no report, or does not load it, stops the run: never a pass (#722)', (t) => {
  for (const [rule, said] of [
    [{ noResultWhen: [atBase] }, /wrote no report of `pkgs\/app\/src\/cart\.test\.ts` on the base branch, so this step cannot tell which of the calls/],
    [{ tests: { old: { ...KILL, loadFailsWhen: [atBase] } } }, /on the base branch did not load it, so this step cannot tell which of the calls/],
  ]) {
    const p = project({ base: { 'pkgs/app/src/cart.ts': CART, [FILE]: BASE }, config: { tests: { old: KILL }, ...rule } });
    t.after(() => p.remove());
    p.commit({ [FILE]: TOUCHED });
    const { status, record } = p.run();
    assert.equal(status, 2, JSON.stringify(record?.notJudged));
    assert.match(record.stopped, said);
    assert.match(record.stopped, ways);
  }
});

test('a base run of a changed test file that hangs ends the run at its limit, out of time: never a pass (#722)', (t) => {
  // Each run on the base is a changed one for the stand-in, and sleeps past the run's limit.
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, [FILE]: BASE }, config: { tests: { old: KILL, base: { failsWhen: [atBase] } }, changedRunSleepMs: 30_000 } });
  t.after(() => p.remove());
  p.commit({ [FILE]: TOUCHED });
  const { record } = p.run(['--limit-seconds', '8']);
  assert.equal(record.outOfTime, true, JSON.stringify(record));
  assert.deepEqual(record.tests.map((x) => [x.name, x.state]), [['old', 'out-of-time']]);
  assert.deepEqual(record.notJudged.map((n) => [n.why, n.detail]), [['narrowed', 'the runner reports no test in the call at line 8, and time ran out before the runs on the base branch ended']]);
  assert.deepEqual(record.uncompared, []);
});

test('a renamed file is run on the base at its old path; with no base run of the file the call stays left out (#722)', (t) => {
  const MOVED = 'pkgs/app/src/moved.test.ts';
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, [FILE]: BASE }, config: { tests: { old: KILL } } });
  t.after(() => p.remove());
  p.commit({ [FILE]: null, [MOVED]: TOUCHED });
  let { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.notJudged.map((n) => [n.file, n.why]), [[MOVED, 'out-at-base']]);
  // The base's call lists nothing of the file (its stand-in config, as committed there, leaves it unlisted).
  const q = project({ base: { 'pkgs/app/src/cart.ts': CART, [FILE]: BASE }, config: { tests: { old: KILL }, unlisted: [FILE] } });
  t.after(() => q.remove());
  q.config({ tests: { old: KILL } }).commit({ [FILE]: TOUCHED });
  ({ status, record } = q.run());
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.notJudged.map((n) => [n.file, n.why]), [[FILE, 'narrowed']]);
  // A renamed file whose base run writes no report is excused by its path on the head, the one the excuse is read by.
  // flag.ts lacks `head` on the base only, so only the base run writes no report.
  const FLAG = 'pkgs/app/src/flag.ts';
  const r = project({ base: { 'pkgs/app/src/cart.ts': CART, [FILE]: BASE, [FLAG]: 'export const at = "base";\n' }, config: { tests: { old: KILL }, noResultWhen: [{ file: FLAG, line: 1, has: 'head' }] } });
  t.after(() => r.remove());
  r.commit({ [FILE]: null, [MOVED]: TOUCHED, [FLAG]: 'export const at = "head";\n' });
  ({ status, record } = r.run());
  assert.equal(status, 2, JSON.stringify(record?.notJudged));
  assert.match(record.stopped, /wrote no report of `pkgs\/app\/src\/cart\.test\.ts` on the base branch/);
  assert.match(record.stopped, /excuse `pkgs\/app\/src\/moved\.test\.ts` in `ci\/exceptions\.yaml` with `id: tests-can-fail#pkgs\/app\/src\/moved\.test\.ts`/);
});
