// scripts/mt1.test.mjs, part: a test file that gives `it` or `test` another name, judged by MT1 --run on inert stand-in
// projects (#658; §2, §3.5 and §4 of dev/features/tests-can-fail.md). What is followed is judged like `it(…)`, what is
// left out through another name is red, and a use of `it` the step cannot follow is red with a way out.

import assert from 'node:assert/strict';
import test from 'node:test';
import { CART, project, testFile } from '../mutation/project.mjs';
import { MOST_TEXT } from '../../ci/checks/lib/test-calls.mjs';
import { CHANGED, EXCEPTION, FILE, mt1, removeAll } from './run.part.mjs';
import { judge, rec, test as judged } from './records.mjs';

const KILLS = { failsWhen: CHANGED };
const TESTS = Object.fromEntries(['old', 'adds', 'one', 'two', 'three'].map((name) => [name, KILLS]));
const start = (t, base, config = {}) => {
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, [FILE]: base }, config: { tests: TESTS, ...config } });
  removeAll(t, p);
  return p;
};
const verdict = (p, files) => {
  p.commit(files);
  const r = mt1(p);
  return { ...r, is: [r.status, r.ids, r.warned] };
};
const OLD = testFile(['old']);
const call = (name, title = 'adds') => `${name}('${title}', () => {\n  expect(add(1, 2)).toBe(3);\n});\n`;
const OFF = 'if (process.env.NOT_SET) ';

// The stand-in collects no test from a call behind an `if`, in its listing or its report, as Vitest does not.
for (const [what, names] of [
  ['a second name', 'const check = it;\n'],
  ['a name a condition chooses', 'const check = process.env.CI ? it : it.skip;\n'],
  ['test.extend', 'const check = it.extend({});\n'],
]) {
  test(`a test through ${what} is judged with no warning, and one left out is a finding that names its line (#658)`, (t) => {
    const p = start(t, OLD, { aliases: ['check'], unlistedAliases: true });
    let r = verdict(p, { [FILE]: `${OLD}${names}${call('check')}` });
    assert.deepEqual(r.is, [0, [], []], r.out);
    r = verdict(p, { [FILE]: `${OLD}${names}${OFF}${call('check')}` });
    assert.deepEqual(r.is, [1, [`${FILE}#left-out`], []], r.out);
    assert.match(r.json.findings[0].detail, /the runner reports no test in the call at line 8\.$/);
  });
}

test('a test made with the function a suite is handed is judged with no warning, and one left out is a finding (#658)', (t) => {
  const p = start(t, OLD, { aliases: ['check'], unlistedAliases: true });
  const suite = (off) => `${OLD}describe('s', (check) => {\n${off}${call('check')}});\n`;
  let r = verdict(p, { [FILE]: suite('') });
  assert.deepEqual(r.is, [0, [], []], r.out);
  r = verdict(p, { [FILE]: suite(OFF) });
  assert.deepEqual(r.is, [1, [`${FILE}#left-out`], []], r.out);
  assert.match(r.json.findings[0].detail, /the runner reports no test in the call at line 8\.$/);
});

test('a test file over the most text the step reads is a finding that says to split it (#658)', (t) => {
  const p = start(t, OLD);
  const r = verdict(p, { [FILE]: `${OLD}${'// more\n'.repeat(MOST_TEXT / 8)}` });
  assert.deepEqual(r.is, [1, [`${FILE}#unreadable`], []], r.out);
  const [f] = r.json.findings;
  assert.match(f.detail, /was not read, so a test the run leaves out of it cannot be seen: it is over 1,000,000 characters, the most this step reads of a test file\.$/);
  assert.match(f.fix, /^Split it into smaller test files, or excuse the file in `ci\/exceptions\.yaml` with a date\.$/);
  for (const said of [f.detail.replace(FILE, ''), f.fix]) assert.ok(said.length <= 160, `${said.length}: ${said}`);
});

test('it used in a way the step cannot follow is a finding beside judged tests, and a dated entry excuses its file (#658)', (t) => {
  const p = start(t, OLD);
  let r = verdict(p, { [FILE]: `${OLD}const all = [it];\n` });
  assert.deepEqual(r.is, [1, [`${FILE}#unreadable`], []], r.out);
  const says = `uses \`it\`, \`test\` or a computed key of a global in a way this step cannot follow, at line 7.`;
  assert.ok(r.json.findings[0].detail.endsWith(` ${says}`), r.json.findings[0].detail);
  r = verdict(p, { [FILE]: `${OLD}const was = globalThis[process.env.NOT_SET];\n` });
  assert.deepEqual(r.is, [1, [`${FILE}#unreadable`], []], r.out);
  assert.ok(r.json.findings[0].detail.endsWith(` ${says}`), r.json.findings[0].detail);
  r = verdict(p, { 'ci/exceptions.yaml': EXCEPTION(`tests-can-fail#${FILE}`) });
  assert.deepEqual(r.is, [0, [], [`${FILE}#not-judged/excused`]], r.out);
});

test('a base file with a test through another name relieves no call, as before its name was followed (#658, #722)', (t) => {
  const base = `${OLD}const check = it;\n${call('check', 'one')}${OFF}${call('it')}`;
  const p = start(t, base, { aliases: ['check'] });
  const r = verdict(p, { [FILE]: `${base}// touched\n` });
  assert.deepEqual(r.is, [1, [`${FILE}#left-out`], []], r.out);
});

test('a call through another name that was out on the base too is relieved, as any other call is (#658, #722)', (t) => {
  const base = `${OLD}const check = it;\n${OFF}${call('check')}`;
  const p = start(t, base, { aliases: ['check'] });
  const r = verdict(p, { [FILE]: `${base}// touched\n` });
  assert.deepEqual(r.is, [0, [], [`${FILE}#not-judged/out-at-base`]], r.out);
});

test('the finding says how many more places there are, and its two sentences fit (#658)', () => {
  const found = (lines) => judge(rec({ changedTestFiles: [FILE], tests: [judged()], unreadable: [{ file: FILE, reason: 'x', test: true, lines }] })).findings[0];
  const f = found([12, 40, 41]);
  assert.match(f.detail, /at line 12 and 2 more\.$/);
  assert.equal(f.fix, 'Write `it(...)` or `test(...)` itself, or through a name or function of this file, and the key as text, or excuse the file in `ci/exceptions.yaml` with a date.');
  // No file the step reads has more than 1,000,000 characters, so neither number is longer than these.
  const longest = found(Array(1_000_000).fill(1_000_000));
  assert.match(longest.detail, /at line 1000000 and 999999 more\.$/);
  for (const said of [longest.detail.replace(FILE, ''), f.fix]) assert.ok(said.length <= 160, `${said.length}: ${said}`);
});
