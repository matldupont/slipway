// scripts/mutation.test.mjs, part: the names a test file gives `it` and `test` (ci/checks/lib/test-names.mjs, §2 of
// dev/features/tests-can-fail.md, #658): each form that is followed, the uses that are not, and the test a followed
// call or a local function did not make.

import assert from 'node:assert/strict';
import test from 'node:test';
import { spans } from '../../ci/checks/lib/mutants.mjs';
import { newTests, skippedEntry, unreportedEntry } from '../../ci/checks/lib/mutation-tests.mjs';

const VITEST = "import { it, test, expect } from 'vitest';\n";
const read = (code, head = VITEST) => spans('a.test.ts', head + code);
const followed = (r) => r.tests.filter((t) => t.via).length;

// Each form §2 lists, with the number of test calls made through it.
const FORMS = [
  ['a second name', "const check = it;\ncheck('x', f);\ncheck.only('y', f);", 2],
  ['a second name of a second name', "const a = it;\nconst check = a;\ncheck('x', f);", 1],
  ['a name given later', "let check;\ncheck = it;\ncheck('x', f);", 1],
  ['a name given again', "let check = it;\nif (ci) check = it.skip;\ncheck('x', f);", 1],
  ['a name a condition chooses', "const check = on ? it : it.skip;\ncheck('x', f);", 1],
  ['a name that may hold nothing', "const check = on && it;\ncheck?.('x', f);", 1],
  ['a choice called at once', "(on ? it : it.skip)('x', f);", 1],
  ['a TypeScript assertion', "const check = it as any;\ncheck('x', f);", 1],
  ['test.extend', "const fixtureTest = test.extend({ db: f });\nfixtureTest('x', f);\nfixtureTest.beforeEach(f);", 1],
  ['test.extend on its own result', "const a = test.extend({});\nconst b = a.extend({});\nb.each([1])('x', f);", 1],
  ['test.extend called at once', "test.extend({})('x', f);", 1],
  ['the rows of a table, named', "const rows = it.each([1, 2]);\nrows('x %i', f);", 1],
  ['a form, named', "const each = it.each;\neach([1])('x', f);", 1],
  ['a condition given as a template', "it.skipIf`a`('x', f);", 1],
  ['a local function that returns one', "const itIf = (c) => (c ? it : it.skip);\nitIf(on)('x', f);\nitIf(off)('y', f);", 2],
  ['a local function with two returns', "function itIf(c) {\n  if (c) return it;\n  return it.skip;\n}\nitIf(on)('x', f);", 1],
];
for (const [what, code, n] of FORMS) {
  test(`spans() reads a test call through ${what} (#658)`, () => {
    const r = read(code);
    assert.deepEqual([r.tests.length, followed(r), r.unfollowed], [n, n, null]);
  });
}

test('spans() reads a test call through a name given by an import, wherever Vitest comes from (#658)', () => {
  for (const [head, code] of [
    ["import { it as check } from 'vitest';\n", "check('x', f);"],
    ["import { test as check } from './fixtures';\n", "check('x', f);"],
    ["import * as v from 'vitest';\n", "v.it('x', f);\nuse(v.expect);"],
    ['', "const { it: check, vi } = await import('vitest');\ncheck('x', f);"],
    ['', "const { test: check } = require('vitest');\ncheck('x', f);"],
    ['', "const check = it;\ncheck('x', f);"],
    ['', "globalThis.it('x', f);\nvi.spyOn(globalThis, 'fetch');"],
  ]) {
    const r = read(code, head);
    assert.deepEqual([r.tests.length, followed(r), r.unfollowed], [1, 1, null], head + code);
  }
});

test('spans() names the line of each use of it or test in no form it follows (#658)', () => {
  for (const code of ['[it, it.skip].forEach(f);', 'cases(it);', 'const o = { it };', 'const o = { run: test };', "it['skip']('x', f);", "it.call(null, 'x', f);", 'const check = it.bind(null);', 'class S { m = it; }', 'const { skip } = it;', 'const w = () => () => it;', 'async function g() { return it; }', 'o.check = it;', '`${test}`;', 'const check = wrap(it);', 'new Runner(it);']) {
    assert.deepEqual(read(`f();\n${code}`).unfollowed?.[0], 3, code);
  }
  assert.deepEqual(read('a(it);\nb(test);').unfollowed, [2, 3]);
  assert.deepEqual(read('run(v);', "import * as v from 'vitest';\n").unfollowed, [2]);
  assert.deepEqual(read("const { vi, ...rest } = await import('vitest');", '').unfollowed, [1]);
  // A call the step reads beside one is still read.
  assert.equal(read("a(it);\nit('x', f);").tests.length, 1);
});

test('spans() takes no other value for it or test, and asks nothing of one that is only looked at (#658)', () => {
  for (const [code, head = VITEST] of [
    ['rows.map((test) => use(test));\nfor (const it of rows) use(it);\n{\n  const test = 1;\n  use(test);\n}'],
    ['const o = { test: 1, it: 2 };\nuse(o.test, o);\nclass A { #it = 1; test() {} }'],
    ['type T = typeof it;\nfunction g(a: typeof test): void {}\ninterface I { it: T }'],
    ["if (it) f();\nconst on = typeof test === 'function';\nexport { it };"],
    ['const { describe, beforeEach } = test;'],
    ['use(test);', "import test from './data.json';\n"],
    ['use(test);', 'const test = { a: 1 };\n'],
    ["use(describe);\nuse(check);", "import { describe } from 'vitest';\nimport { check } from './check';\n"],
  ]) assert.deepEqual([read(code, head).unfollowed, read(code, head).tests.length], [null, 0], head + code);
});

test('a file that uses neither it nor test, or calls them as it always did, is read as before (#658)', () => {
  const r = read("describe('s', () => {\n  it('a', () => {});\n  it.skip('b', () => {});\n});\nfunction f() {}");
  assert.deepEqual([r.tests.map((t) => [t.first, t.skip, 'via' in t]), r.helpers, r.unfollowed], [[[3, false, false], [4, true, false]], [], null]);
});

// Where the runner places a test: at the name `what` starts with, on its line.
const placed = (text, line, what, name = what, status = 'passed') => ({ name, status, line, column: text.split('\n')[line - 1].indexOf(what) + 1 });
const NONE = { added: new Set(), removedAfter: [] };
const said = (found) => found.unreported.map((c) => unreportedEntry('a.test.ts', c).detail);

test('a call through another name that the runner places no test in is named by its line, as one of it is (#658)', () => {
  const text = `${VITEST}const check = it;\ncheck('ran', f);\nif (off) check('left', f);\n`;
  const found = newTests([placed(text, 3, 'check')], spans('a.test.ts', text), NONE, text);
  assert.deepEqual(found.groups.map((g) => g.read), [true]);
  assert.deepEqual(said(found), ['the runner reports no test in the call at line 4']);
});

test('a test skipped through another name stays one whose skip the step cannot read, inside describe.skip too (#658)', () => {
  const text = `${VITEST}const later = it.skip;\nlater('a', f);\ndescribe.skip('s', () => {\n  later('b', f);\n});\n`;
  const found = newTests([placed(text, 3, 'later', 'a', 'skipped'), placed(text, 5, 'later', 'b', 'skipped')], spans('a.test.ts', text), NONE, text);
  assert.deepEqual(found.groups.map((g) => skippedEntry('a.test.ts', g)).map((e) => [e.why, e.detail]), Array(2).fill(['narrowed', 'the run skips it, in a call this step cannot read for a skip']));
});

const HELPED = `${VITEST}const check = (name) => it(name, f);\ncheck('a');\ncheck('b');\nif (off) check('c');\n`;
const inHelper = (text, names) => names.map((n) => placed(text, 2, 'it(name', n));
test('a local function that makes tests is counted: fewer tests than uses names it, and as many names nothing (#658)', () => {
  const at = (names, added = []) => said(newTests(inHelper(HELPED, names), spans('a.test.ts', HELPED), { added: new Set(added), removedAfter: [] }, HELPED));
  assert.deepEqual(at(['a', 'b']), ['the runner reports no test for 1 of the 3 uses of `check`, the function at line 2 that makes them']);
  assert.deepEqual(at(['a', 'b', 'c']), []);
  assert.deepEqual(at(['a', 'b', 'c', 'c 2']), [], 'one use may make more than one');
  // None at all: the call inside is named already, and the uses too once the diff touches one.
  assert.deepEqual(at([]), ['the runner reports no test in the call at line 2']);
  assert.equal(at([], [5]).length, 2);
});

test('a use of a local function counts when it is passed on, and through another function; its own and an export do not (#658)', () => {
  const uses = (code) => Object.fromEntries(read(code).helpers.map((h) => [h.name, [h.uses.length, h.calls.length]]));
  assert.deepEqual(uses("function suite() {\n  it('a', f);\n  it('b', f);\n}\ndescribe('s', suite);\nsuite();"), { suite: [2, 2] });
  assert.deepEqual(uses('const inner = (n) => it(n, f);\nconst outer = (n) => inner(n);\nouter(1);\nouter(2);'), { inner: [1, 1], outer: [2, 1] });
  assert.deepEqual(uses('export function rec(n) {\n  if (n) rec(n - 1);\n  it(n, f);\n}\nrec(2);'), { rec: [1, 1] });
  assert.deepEqual(uses('function never() {\n  it(1, f);\n}\nexport { never };'), {});
});

test('in a file whose places are not trusted, each changed use and call through another name keeps the warning (#658, #655)', () => {
  const text = `${HELPED}const other = it;\nother('d', f);\nconst q = css\`a\`;\n`;
  const found = newTests([], spans('a.test.ts', text), { added: new Set([5, 7]), removedAfter: [] }, text);
  assert.equal(found.untrusted, 'a tagged template');
  assert.deepEqual(said(found).map((d) => /^this step cannot tell whether .* at line (\d+), since a tagged template/.exec(d)?.[1]).sort(), ['5', '7']);
});

test('many names, uses and functions are read without a crash (#658)', () => {
  assert.equal(read(`const check = it;\n${"check('x', f);\n".repeat(20000)}`).tests.length, 20000);
  assert.equal(read(`const check = it${'.only'.repeat(20000)};\ncheck('x', f);`).tests.length, 1);
  const chain = Array.from({ length: 500 }, (_, i) => `function h${i}(n) { ${i ? `h${i - 1}(n)` : 'it(n, f)'}; }`).join('\n');
  assert.equal(read(`${chain}\nh499('x');`).helpers.length, 500);
});
