// scripts/mutation.test.mjs, part: ci/tests-by-hand.yaml, the record of tests proven by hand (#817) — what a full, a
// partial, an old and an unneeded record do to a run and its verdict, and how each entry is read. Which entries count
// against the base is by-hand-base.part.mjs.

import assert from 'node:assert/strict';
import { rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { readByHand } from '../../ci/checks/lib/tests-by-hand.mjs';
import { excuse, start, SWIFT, swift, VITEST } from './by-hand-project.mjs';
import { testFile } from './project.mjs';

test('a commit that adds only a Swift test and a record of each new test exits 0, counts them and says what each record says', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a', 'b') });
  assert.equal(p.step().status, 1, 'with no record it fails, as before');
  p.prove(p.entries(SWIFT, ['a', 'b']));
  const { status, out } = p.step();
  assert.equal(status, 0, out);
  assert.ok(out.includes('2 new tests: 0 passed, 0 failed, 2 proven by hand, 0 not judged.'), out);
  assert.ok(out.includes('2 tests proven by hand, on the word of `ci/tests-by-hand.yaml`'), out);
  assert.ok(out.includes(`Proven by hand on 2026-12-22: \`${SWIFT}\` › "b" — broke: Cart.total returned 0; failed with: Expectation failed: (total → 0) == 6`), out);
});

test('a record that leaves out one new test exits 1 and names it, beside a judged Vitest test and an other-runner entry too', (t) => {
  const p = start(t);
  p.config({ tests: { v: { failsWhen: [{ file: 'pkgs/app/src/cart.ts', line: 2, has: 'a + b' }] } } });
  p.commit({ [SWIFT]: swift('a', 'b'), [VITEST]: testFile(['v']), ...excuse('tests-can-fail#other-runner') });
  assert.equal(p.step().status, 0, 'with no record the entry covers it, as before');
  p.prove(p.entries(SWIFT, ['a']));
  const { status, out } = p.step();
  assert.equal(status, 1, out);
  assert.ok(out.includes(`\`${SWIFT}\` › "b" has no proof by hand`), out);
  assert.ok(!out.includes('"a" has no proof'), out);
});

test('an entry proves one test: a name two suites share needs two', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a', 'a') });
  p.prove(p.entries(SWIFT, ['a']));
  assert.deepEqual(p.run().record.notJudged.map((n) => [n.name, n.why]), [['a', 'not-proven']]);
  p.prove(p.entries(SWIFT, ['a', 'a']));
  assert.equal(p.step().status, 0);
});

test('a record for a test the step can judge excuses nothing: the test is judged, and the record is named as not needed', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['v']).replace('add(1, 2)', '3') });
  p.prove(p.entries(VITEST, ['v']));
  const { record } = p.run();
  assert.deepEqual([record.tests.map((x) => x.name), record.byHand, record.handUnused.map((u) => u.why)], [['v'], [], ['not-needed']]);
  assert.equal(p.step().status, 1, 'it kills nothing, so it still fails');
});

test('a record for another version of the file, or for a file not changed, proves nothing and is named once', (t) => {
  const OLD = 'ios/AppTests/OldTests.swift';
  const p = start(t, { [OLD]: swift('o') });
  p.commit({ [SWIFT]: swift('a', 'b') });
  const old = p.entries(SWIFT, ['a', 'b']) + p.entries(OLD, ['o']);
  p.commit({ [SWIFT]: `${swift('a', 'b')}// edited\n` });
  p.prove(old);
  const { record } = p.run();
  assert.deepEqual(record.notJudged.map((n) => n.why), ['other-runner']);
  assert.deepEqual(record.handUnused.map((u) => [u.file, u.why]), [[SWIFT, 'other-version'], [OLD, 'not-changed']]);
  const { status, out } = p.step();
  assert.equal(status, 1);
  assert.ok(out.includes(`blob: ${p.git(['hash-object', SWIFT]).trim()}`), out);
});

test('old entries left beside a full new proof are only named to remove, and the proof counts', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a') });
  const old = p.entries(SWIFT, ['a']);
  p.commit({ [SWIFT]: `${swift('a')}// edited\n` });
  p.prove(old, p.entries(SWIFT, ['a']));
  const { status, out } = p.step();
  assert.equal(status, 0, out);
  assert.ok(out.includes('Remove the entries whose `blob:` is not the present one.') && !out.includes('Run each test against broken code again'), out);
});

test('an entry for a path that is not a Swift test is told so, never that the file is judged or not changed', (t) => {
  const p = start(t);
  const spec = 'ios/Checks/CartSpec.swift';
  p.commit({ [SWIFT]: swift('a'), [spec]: swift('s'), 'pkgs/other/package.json': '{ "name": "other" }\n', 'pkgs/other/x.test.ts': testFile(['x']) });
  p.prove(p.entries(SWIFT, ['a']), p.entries(spec, ['s']), p.entries('pkgs/other/x.test.ts', ['x']));
  assert.deepEqual(p.run().record.handUnused.map((u) => [u.file, u.why, u.detail]), [[spec, 'not-needed', 'not-swift'], ['pkgs/other/x.test.ts', 'not-needed', 'not-swift']]);
  assert.ok(p.step().out.includes(`The proof by hand for \`${spec}\` proves nothing: only a Swift test can be proven by hand`));
});

test('a change of mode alone is no change to prove, and a link under a Swift test name proves nothing', (t) => {
  const OLD = 'ios/AppTests/OldTests.swift';
  const p = start(t, { [OLD]: swift('o') });
  p.git(['update-index', '--chmod=+x', OLD]);
  p.git(['commit', '-qm', 'mode']);
  p.git(['checkout', '-q', '--', '.']);
  p.prove(p.entries(OLD, ['o']));
  assert.deepEqual(p.run().record.handUnused.map((u) => [u.file, u.why]), [[OLD, 'not-changed']]);
  // The link's own text reads as a test, and its blob is that text's.
  p.write({ [SWIFT]: '' });
  rmSync(join(p.root, SWIFT));
  symlinkSync('@Test func a()', join(p.root, SWIFT));
  p.git(['add', '-A']);
  p.git(['commit', '-qm', 'link']);
  p.prove(p.entries(SWIFT, ['a'], p.git(['rev-parse', `HEAD:${SWIFT}`]).trim()));
  const { record } = p.run();
  assert.deepEqual([record.byHand, record.handUnused.map((u) => u.why)], [[], []]);
  assert.deepEqual(record.notJudged.map((n) => [n.file, n.why]), [[SWIFT, 'record-no-test']]);
  assert.equal(p.step().status, 1);
});

test('a record for a file the step cannot read, or finds no test in, fails the pull request: alone, beside a proven file, beside a judged test and with an other-runner entry', (t) => {
  const BAR = 'ios/AppTests/BarTests.swift';
  const p = start(t);
  p.config({ tests: { v: { failsWhen: [{ file: 'pkgs/app/src/cart.ts', line: 2, has: 'a + b' }] } } });
  const cases = [
    ['func helper() {}\n', 'record-no-test', 'finds no test in the file'],
    ['@Test func helper() {}\n@`Test` func b() {}\n', 'record-unreadable', 'cannot read the file: line 2, an `@Test` is written another way'],
  ];
  const fails = (why, says, count) => {
    const { status, out } = p.step();
    assert.equal(status, 1, out);
    assert.ok(out.includes(`${SWIFT}#${why}`) && out.includes(says) && !out.includes('nothing-judged'), out);
    assert.ok(out.includes(count), out);
  };
  for (const [text, why, says] of cases) {
    p.commit({ [SWIFT]: text });
    p.prove(p.entries(SWIFT, ['helper']));
    const { record } = p.run();
    assert.deepEqual([record.notJudged.map((n) => [n.file, n.name, n.why]), record.handUnused, record.byHand], [[[SWIFT, null, why]], [], []]);
    fails(why, says, '1 new tests: 0 passed, 0 failed, 1 not judged. MT1: Not judged for a reason this step causes: 0 of 1. Not judged for any reason: 1 of 1.');
    p.commit({ [BAR]: swift('b') });
    p.prove(p.entries(SWIFT, ['helper']), p.entries(BAR, ['b']));
    fails(why, says, '1 proven by hand, 1 not judged.');
    p.commit({ [VITEST]: testFile(['v']), ...excuse('tests-can-fail#other-runner') });
    fails(why, says, '1 passed, 0 failed, 1 proven by hand, 1 not judged.');
    p.prove(p.entries(BAR, ['b']), p.entries(SWIFT, ['helper'], 'abc'));
    assert.deepEqual(p.run().record.notJudged.map((n) => n.why), ['other-runner'], 'entries for another version of the file only');
    p.prove(p.entries(SWIFT, ['helper']), p.entries(BAR, ['b']));
    p.commit(excuse(`tests-can-fail#${SWIFT}`));
    assert.equal(p.step().status, 0, 'the file excused by name');
    p.commit({ [BAR]: null, [VITEST]: null, 'ci/exceptions.yaml': null, 'ci/tests-by-hand.yaml': null });
  }
});

test('a function named null is a test like any other, and its entry proves it', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('null') });
  p.prove(p.entries(SWIFT, ['null']));
  assert.deepEqual(p.run().record.byHand.map((h) => h.name), ['null']);
  assert.throws(() => readByHand(p.read('ci/tests-by-hand.yaml').replace('test: null', "test: ''")), /has no `test:`/);
});

test('an entry for a test the file does not hold is named, and the tests proven stay proven', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a') });
  p.prove(p.entries(SWIFT, ['a', 'gone']));
  const { status, out } = p.step();
  assert.equal(status, 0, out);
  assert.ok(out.includes('names a test the file does not hold, or holds once: "gone"'), out);
});

test('a proven Swift file does not make another one with no record pass', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a'), 'ios/AppTests/BarTests.swift': swift('b') });
  p.prove(p.entries(SWIFT, ['a']));
  assert.equal(p.step().status, 1);
});

test('the mechanical entry excuses a change that touches only Swift tests, in the pull request that adds it and no other', (t) => {
  const p = start(t, { [SWIFT]: swift('a') });
  p.commit({ [SWIFT]: swift('b'), ...excuse('tests-can-fail#mechanical') });
  const first = p.step();
  assert.equal(first.status, 0, first.out);
  assert.ok(first.out.includes('excused as a mechanical change until 2099-01-01'), first.out);
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: swift('c') });
  assert.equal(p.step().status, 1);
});

test('a record not committed is not read; one that cannot be read stops the run', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a') });
  p.write({ 'ci/tests-by-hand.yaml': `entries:\n${p.entries(SWIFT, ['a'])}` });
  assert.deepEqual(p.run().record.byHand, []);
  p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${p.entries(SWIFT, ['a'])}    ouput: x\n` });
  const { status, out } = p.step();
  assert.equal(status, 2, out);
  assert.ok(out.includes('ci/tests-by-hand.yaml: line 8: cannot read'), out);
});

const one = (o) => `entries:\n  - file: a.swift\n    blob: abc\n    test: a\n    date: 2026-12-22\n    broke: x returned 0\n${o}`;
test('each field is asked for, and a blank one counts as missing', () => {
  for (const o of ['', '    output:\n', "    output: ''\n", '    output: null\n', '    output: "--"\n', '    output: |\n']) assert.throws(() => readByHand(one(o)), /line 2: the entry has no `output:`/, JSON.stringify(o));
  assert.throws(() => readByHand('entries:\n  - file: a.swift\n'), /has no `blob:` and no `test:` and no `date:` and no `broke:` and no `output:`/);
});

test('a date that is not a real day stops the run', () => {
  for (const day of ['yesterday', '2026-9-30', '2026-02-30', '22/12/2026']) assert.throws(() => readByHand(one('    output: x\n').replace('2026-12-22', day)), /line 2: `date:` is not a real day/, day);
});

test('an output line holding both kinds of quote is kept whole, bare or inside either kind', () => {
  const line = `Expectation failed: "it's" == 'b'`;
  for (const o of [line, `'${line}'`, `"${line}"`]) assert.equal(readByHand(one(`    output: ${o}\n`))[0].output, line, o);
  assert.throws(() => readByHand(one(`    output: "a' failed\n`)), /opens with a quote and has no closing quote/);
});
