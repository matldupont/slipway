// scripts/mutation.test.mjs, part: which packages ci/mutation.mjs can judge and how it runs them (§3.3) — a workspace
// with no Vitest, the other-runner entry, a test script it cannot read and the run: entry that states it, a file in
// no package, a package on another runner, and a checkout under a folder named `test`.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { CART, project, testFile } from './project.mjs';

const FILE = 'pkgs/app/src/cart.test.ts';
const EXCEPTION = (id) => `exceptions:\n  - id: ${id}\n    expires: 2099-01-01\n    reason: tests run by another runner\n    owner: test\n`;

test('with no package on Vitest, a changed test file stops the run, unless the other-runner entry names it not judged', (t) => {
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART }, pkg: { devDependencies: {} } });
  t.after(() => p.remove());
  p.commit({ [FILE]: testFile(['a']) });
  let { status, record } = p.run();
  assert.equal(status, 2);
  assert.equal(record.stopped, '`pkgs/app/src/cart.test.ts` was added or changed, and no package here uses Vitest, the only test runner this step can judge.');
  p.commit({ 'ci/exceptions.yaml': EXCEPTION('tests-can-fail#other-runner') });
  ({ status, record } = p.run());
  assert.equal(status, 0);
  assert.deepEqual(record.notJudged.map((n) => [n.file, n.why]), [[FILE, 'other-runner']]);
});

test('a test script that is not a plain call stops the run quoting it; a run: entry states the call and the test is judged', (t) => {
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART }, test: 'cross-env CI=1 vitest run' });
  t.after(() => p.remove());
  p.commit({ [FILE]: testFile(['a']) });
  let { status, record } = p.run();
  assert.equal(status, 2);
  assert.equal(record.stopped, "`app`'s `test` script is not a plain call to the test runner, so this step cannot tell which tests it runs: cross-env CI=1 vitest run. Write the call in `ci/tests-can-fail.yaml`: `- package: app` and `run: vitest run …` or `run: node … node_modules/vitest/vitest.mjs run …`.");
  p.commit({ 'ci/tests-can-fail.yaml': 'entries:\n  - package: app\n    run: vitest run\n  - package: app\n    run: node node_modules/vitest/vitest.mjs run --project unit\n' });
  ({ status, record } = p.run());
  assert.equal(status, 0, record.stopped);
  assert.deepEqual(record.runs.map((r) => r.call), ['vitest run', 'node node_modules/vitest/vitest.mjs run --project unit']);
  assert.deepEqual(record.tests.map((x) => [x.name, x.state]), [['a', 'judged']]);
});

test('a test file in no package is named; a package on another runner: its data is not a test, its kept-out folder is kept-out', (t) => {
  const p = project({ base: {
    'pkgs/app/src/cart.ts': CART,
    'pkgs/other/package.json': JSON.stringify({ name: 'other', private: true }),
  } });
  t.after(() => p.remove());
  p.commit({
    'root.test.ts': testFile(['root']),
    'pkgs/other/__tests__/data.json': '{}\n',
    'pkgs/other/src/other.test.ts': testFile(['other']),
    'pkgs/other/e2e/flow.test.ts': testFile(['flow']),
    'ci/tests-can-fail.yaml': 'entries:\n  - package: other\n    keep-out: e2e\n    reason: browser tests\n',
  });
  const { status, record } = p.run();
  assert.equal(status, 0, record.stopped);
  assert.deepEqual(Object.fromEntries(record.notJudged.map((n) => [n.file, n.why])), {
    'root.test.ts': 'no-package',
    'pkgs/other/src/other.test.ts': 'other-runner',
    'pkgs/other/e2e/flow.test.ts': 'kept-out',
  });
  assert.deepEqual(record.notTests, [{ file: 'pkgs/other/__tests__/data.json' }]);
  assert.deepEqual(record.neverRun, []);
});

test('a checkout under a folder named test makes no file test support: the support list reads the path inside the repository', (t) => {
  const parent = join(mkdtempSync(join(tmpdir(), 'mutation-')), 'test');
  mkdirSync(parent);
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART }, parent });
  t.after(() => rmSync(join(parent, '..'), { recursive: true, force: true }));
  p.commit({ [FILE]: testFile(['a']) });
  const { record } = p.run();
  assert.deepEqual([record.support, record.tests[0].subjects], [[], ['pkgs/app/src/cart.ts']]);
});

const MT1 = fileURLToPath(new URL('../../ci/checks/meta/mt1-tests-can-fail.mjs', import.meta.url));

test('a commit that adds only a Swift test is named not judged and fails, on Vitest or not, in a package or not; the other-runner entry makes it a warning (#816)', (t) => {
  for (const [file, pkg] of [['pkgs/app/FooTests.swift', {}], ['pkgs/app/FooTests.swift', { devDependencies: {} }], ['ios/AppTests/Foo.swift', {}]]) {
    const p = project({ base: { 'pkgs/app/src/cart.ts': CART }, pkg });
    t.after(() => p.remove());
    const step = () => {
      const r = spawnSync(process.execPath, [MT1, '--run'], { cwd: p.root, encoding: 'utf8', timeout: 120_000 });
      return { status: r.status, out: r.stdout.replace(/\s+/g, ' ') };
    };
    p.commit({ [file]: 'import Testing\n@Test func a() { let x = 1; #expect(x == 1) }\n' });
    const { record } = p.run();
    assert.equal(record.stopped, null);
    assert.deepEqual(record.notJudged.map((n) => [n.file, n.why]), [[file, 'other-runner']]);
    const red = step();
    assert.equal(red.status, 1, red.out);
    assert.ok(red.out.includes(`Not judged: \`${file}\` — it has the name or folder of a Swift test`), red.out);
    p.commit({ 'ci/exceptions.yaml': EXCEPTION('tests-can-fail#other-runner') });
    const green = step();
    assert.equal(green.status, 0, green.out);
    assert.ok(green.out.includes(`Not judged: \`${file}\` — it has the name or folder of a Swift test`), green.out);
  }
});

test('a Swift test takes its own excuse and its folder\'s keep-out before other-runner, and does not stop the test beside it being judged (#816)', (t) => {
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART } });
  t.after(() => p.remove());
  p.commit({
    [FILE]: testFile(['a']),
    'pkgs/app/ATests.swift': '\n', 'pkgs/app/BTests.swift': '\n', 'pkgs/app/UITests/C.swift': '\n',
    'ci/exceptions.yaml': EXCEPTION('tests-can-fail#pkgs/app/BTests.swift'),
    'ci/tests-can-fail.yaml': 'entries:\n  - package: app\n    keep-out: UITests\n    reason: run in Xcode\n',
  });
  const { status, record } = p.run();
  assert.equal(status, 0, record.stopped);
  assert.deepEqual(Object.fromEntries(record.notJudged.map((n) => [n.file, n.why])), { 'pkgs/app/ATests.swift': 'other-runner', 'pkgs/app/BTests.swift': 'excused', 'pkgs/app/UITests/C.swift': 'kept-out' });
  assert.deepEqual(record.tests.map((x) => [x.name, x.state]), [['a', 'judged']]);
  assert.deepEqual(record.compared, []);
});

test('a Swift file under a test name still has its package\'s Vitest tests compared, added or deleted, as one may read it as data; a change of mode alone judges nothing (#816, D-057)', (t) => {
  const data = 'pkgs/app/tests/cases.swift';
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, [FILE]: testFile(['a']), [data]: 'let a = 1\n', 'pkgs/app/BTests.swift': '\n' } });
  t.after(() => p.remove());
  p.commit({ 'pkgs/app/tests/more.swift': 'let b = 2\n' });
  let { record } = p.run();
  assert.deepEqual([record.runs.length, record.compared.length, record.notJudged.map((n) => n.why)], [1, 1, ['other-runner']], record.stopped);
  p.git(['reset', '-q', '--hard', 'main']);
  p.commit({ [data]: null });
  ({ record } = p.run());
  assert.deepEqual([record.runs.length, record.compared.length, record.notJudged], [1, 1, []], record.stopped);
  p.git(['reset', '-q', '--hard', 'main']);
  p.git(['update-index', '--chmod=+x', 'pkgs/app/BTests.swift']);
  p.git(['commit', '-q', '-m', 'mode']);
  ({ record } = p.run());
  assert.deepEqual([record.changedTestFiles, record.notJudged], [['pkgs/app/BTests.swift'], []], record.stopped);
});

test('the mechanical entry is not called spent in the pull request that adds it when only a Swift test changed, and is in the next one (#817)', (t) => {
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART }, pkg: { devDependencies: {} } });
  t.after(() => p.remove());
  const out = () => spawnSync(process.execPath, [MT1, '--run'], { cwd: p.root, encoding: 'utf8', timeout: 120_000 }).stdout.replace(/\s+/g, ' ');
  p.commit({ 'pkgs/app/FooTests.swift': '@Test func a() {}\n', 'ci/exceptions.yaml': EXCEPTION('tests-can-fail#mechanical') });
  assert.ok(!out().includes('counted only in the pull request that added it'), out());
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ 'pkgs/app/FooTests.swift': '@Test func b() {}\n' });
  assert.ok(out().includes('counted only in the pull request that added it'), out());
});

test('a Swift file the step cannot read counts as having no record, whatever its record leaves out: a warning beside a judged test or an other-runner entry, and a failure alone (#817)', (t) => {
  const SWIFT = 'ios/AppTests/FooTests.swift';
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART }, config: { tests: { v: { failsWhen: [{ file: 'pkgs/app/src/cart.ts', line: 2, has: 'a + b' }] } } } });
  t.after(() => p.remove());
  const step = () => spawnSync(process.execPath, [MT1, '--run'], { cwd: p.root, encoding: 'utf8', timeout: 120_000 });
  p.commit({ [SWIFT]: '@Test(#"a name"#) func real() {}\n@Test func b() {}\n' });
  const blob = p.git(['hash-object', SWIFT]).trim();
  const record = { 'ci/tests-by-hand.yaml': `entries:\n  - file: ${SWIFT}\n    blob: ${blob}\n    test: real\n    date: 2026-12-22\n    broke: x returned 0\n    output: failed\n` };
  p.commit(record);
  assert.equal(step().status, 1, 'alone');
  p.commit({ 'ci/exceptions.yaml': EXCEPTION('tests-can-fail#other-runner') });
  const excused = step();
  assert.deepEqual([excused.status, excused.stdout.includes(SWIFT)], [0, true], 'with the entry');
  p.commit({ 'ci/exceptions.yaml': null, 'pkgs/app/src/cart.test.ts': testFile(['v']) });
  const beside = step();
  assert.deepEqual([beside.status, beside.stdout.includes(SWIFT)], [0, true], 'beside a judged test');
  assert.match(beside.stdout, /proves nothing, since the @Test at line 1/);
});
