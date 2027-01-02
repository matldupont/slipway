// scripts/mutation.test.mjs, part: the names a test file gives `it` and `test` (ci/checks/lib/test-names.mjs, §2 of
// dev/features/tests-can-fail.md, #658): each root, each form that is followed, the uses that are not, and where
// Vitest places the test of each form.

import assert from 'node:assert/strict';
import test from 'node:test';
import { spans } from '../../ci/checks/lib/mutants.mjs';
import { newTests, skippedEntry, unreportedEntry } from '../../ci/checks/lib/mutation-tests.mjs';
import { MOST_TEXT, TOO_LONG_REASON } from '../../ci/checks/lib/test-calls.mjs';

const VITEST = "import { it, test, expect } from 'vitest';\n";
const MODULE = "import * as v from 'vitest';\n";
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
  ['a default value', "const suite = (check = it) => {\n  check('x', f);\n};", 1],
  ['a name given in the course of giving another', "let a;\nconst b = (a = it);\na('x', f);\nb('y', f);", 2],
  ['a choice called at once', "(on ? it : it.skip)('x', f);", 1],
  ['a TypeScript assertion', "const check = it as any;\ncheck('x', f);", 1],
  ['a modifier whose name is a text', "it['skip']('x', f);\nit[`only`]('y', f);", 2],
  ['test.extend', "const fixtureTest = test.extend({ db: f });\nfixtureTest('x', f);\nfixtureTest.beforeEach(f);\nfixtureTest.afterAll(f);\nfixtureTest.aroundEach(f);", 1],
  ['test.extend on its own result', "const a = test.extend({});\nconst b = a.extend({});\nb.each([1])('x', f);", 1],
  ['test.extend called at once', "test.extend({})('x', f);", 1],
  ['test.override and test.scoped', "const a = test.override({ db: f });\na('x', f);\ntest.scoped({ db: f })('y', f);", 2],
  ['the rows of a table, named', "const rows = it.each([1, 2]);\nrows('x %i', f);", 1],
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
    ["import { 'it' as check } from 'vitest';\n", "check('x', f);"],
    [MODULE, "v.it('x', f);\nuse(v.expect);\nv.vi.fn();"],
    [MODULE, "v['it']('x', f);"],
    [MODULE, "const { it: check, expect } = v;\ncheck('x', f);"],
    ["import v from 'vitest';\n", "v.test('x', f);"],
    ["import v = require('vitest');\n", "v.test('x', f);"],
    ['', "const { it: check, vi } = await import('vitest');\ncheck('x', f);"],
    ['', "const v = await import(`vitest`);\nv.it('x', f);"],
    ['', "const { test: check } = require('vitest');\ncheck('x', f);"],
    ['', "const { test: check } = await vi.importActual('vitest');\ncheck('x', f);"],
    ['', "const { test: check } = await vi.importMock('vitest');\ncheck('x', f);"],
    ['', "const { it: check } = import.meta.vitest;\ncheck('x', f);"],
    ['', "const check = it;\ncheck('x', f);"],
    ["import type { it as check } from 'vitest';\n", "const check = it;\ncheck('x', f);"],
    ["import { type it } from 'vitest';\n", "const check = it;\ncheck('x', f);"],
    ['declare const it: any;\n', "const check = it;\ncheck('x', f);"],
  ]) {
    const r = read(code, head);
    assert.deepEqual([r.tests.length, followed(r), r.unfollowed], [1, 1, null], head + code);
  }
});

test('spans() reads a test call through the global object, by each of its names (#658)', () => {
  for (const code of [
    "globalThis.it('x', f);", "window.it('x', f);", "self.test('x', f);", "global.it('x', f);", "globalThis.globalThis.it('x', f);",
    "globalThis['it']('x', f);", "(globalThis as any).it('x', f);", "const g = window;\ng.it('x', f);", "const { it: check, fetch } = globalThis;\ncheck('x', f);",
  ]) {
    const r = read(code, '');
    assert.deepEqual([r.tests.length, followed(r), r.unfollowed], [1, 1, null], code);
  }
});

test('spans() says nothing of the global object where it has nothing to do with a test (#658)', () => {
  for (const code of [
    'globalThis.fetch = f;\ndelete globalThis.fetch;', "vi.spyOn(globalThis, 'fetch');", "Object.defineProperty(window, 'matchMedia', { value: f });",
    'for (const k of keys) globalThis[k] = 1;', 'for (const k of keys) delete (globalThis as any)[k];', 'const { location: { href } } = window;',
    "if (typeof window === 'undefined') f();", 'const get = () => window;\nget().x;', "const url = new URL('./x', import.meta.url);",
  ]) assert.deepEqual([read(code, '').unfollowed, read(code, '').tests.length], [null, 0], code);
});

test('spans() names a use of the global object that can reach it or test unseen (#658)', () => {
  for (const code of ["globalThis[name]('x', f);", 'use(window[name]);', 'const { fetch, ...rest } = globalThis;', 'const { [name]: check } = globalThis;', 'const { it: { only } } = globalThis;', 'globalThis[name] = it;', 'globalThis[name] += 1;', 'const was = globalThis[name];', 'use(globalThis.it);']) {
    assert.deepEqual(read(code, '').unfollowed, [1], code);
  }
});

test('spans() reads the test function Vitest hands a suite, by any name the suite gives it (#658)', () => {
  for (const code of [
    "describe('s', (check) => {\n  check('x', f);\n});", "describe.only('s', function (check) {\n  check('x', f);\n});", "describe.skipIf(off)('s', (check) => {\n  check('x', f);\n});",
    "suite.runIf(on)('s', { retry: 1 }, (check) => {\n  check('x', f);\n});", "const body = (check) => {\n  check('x', f);\n};\ndescribe('s', body);", "const block = on ? describe : describe.skip;\nblock('s', (check) => {\n  check('x', f);\n});",
    "it.describe('s', (check) => {\n  check('x', f);\n});",
  ]) assert.deepEqual([read(code).tests.length, followed(read(code)), read(code).unfollowed], [1, 1, null], code);
  assert.deepEqual(read("describe('s', (check) => {\n  use(check);\n});").unfollowed, [3]);
  assert.deepEqual(read("describe('s', (...given) => {});").unfollowed, [2]);
  assert.deepEqual(read("describe('s', ({ skip }) => {});").unfollowed, [2]);
});

test('a suite named by a function or a class of the file is read by its own function only (#658)', () => {
  for (const named of ["function parse(text) {\n  return text.split(',');\n}", 'function parse(cb) {\n  return cb(1);\n}', 'const parse = (text) => use(text);']) {
    const r = read(`${named}\ndescribe(parse, () => {\n  it('a', f);\n});`);
    assert.deepEqual([r.tests.length, followed(r), r.unfollowed], [1, 0, null], named);
  }
  const both = read("function parse(text) {\n  return text.trim();\n}\ndescribe(parse, (check) => {\n  check('x', f);\n});");
  assert.deepEqual([followed(both), both.unfollowed], [1, null]);
});

test('a table of suites hands a row, not the test function, and a table with `it` as a row is named (#658)', () => {
  for (const form of ['each', 'for']) {
    assert.deepEqual([read(`describe.${form}(rows)('%s', (row) => {\n  use(row);\n  row('x');\n});`).unfollowed, read(`describe.${form}(rows)('%s', (row) => {\n  row('x');\n});`).tests.length], [null, 0]);
    assert.deepEqual(read(`describe.${form}([it, it.skip])('%s', (row) => {\n  row('x', f);\n});`).unfollowed, [2]);
  }
});

test('spans() names the line of each use of it or test in no form it follows (#658)', () => {
  for (const code of [
    '[it, it.skip].forEach(f);', 'cases(it);', 'const o = { it };', 'const o = { run: test };', 'const o = { ...it };', "it[name]('x', f);", "it.call(null, 'x', f);", 'const check = it.bind(null);', 'class S { m = it; }',
    'const { skip } = it;', 'const { ...rest } = it;', 'const [check] = [it];', 'const each = it.each;', 'use(it.each);', 'const w = () => () => it;', 'async function g() { return it; }', 'function* g() { return it; }', 'function* g() { yield it; }',
    'o.check = it;', '`${test}`;', 'const check = wrap(it);', 'new Runner(it);', 'throw it;', 'for (const check of it) f();', "test.describe2('x', f);",
    'import check = it;', 'namespace N { export const check = it; }', 'namespace N { export function itIf() { return it; } }', 'enum E { A = it as any }', 'export = it;',
  ]) assert.deepEqual(read(`f();\n${code}`).unfollowed?.[0], 3, code);
  assert.deepEqual(read('a(it);\nb(test);').unfollowed, [2, 3]);
  // A type-only import and a `declare` are gone when the file runs, so `it` is still Vitest's.
  for (const head of ["import type { it } from './types';\n", "import { type it } from './types';\n", 'declare const it: any;\n']) assert.deepEqual(read("it.unknown('x', f);", head).unfollowed, [2], head);
  // Each line once, however many uses it holds.
  assert.deepEqual(read('a(it, it, test);\nb(test);').unfollowed, [2, 3]);
  // A call the step reads beside one is still read.
  assert.equal(read("a(it);\nit('x', f);").tests.length, 1);
});

test('spans() names each use of all of Vitest that can hand `it` or `test` on unseen (#658)', () => {
  for (const code of ['run(v);', "v[name]('x', f);", 'const { vi, ...rest } = v;', 'const { [name]: check } = v;', 'const { it: { only } } = v;', 'const o = { ...v };', 'use(v.it);']) {
    assert.deepEqual(read(code, MODULE).unfollowed, [2], code);
  }
  for (const code of ["const { vi, ...rest } = await import('vitest');", "import('vitest').then(({ it: check }) => check('x', f));", "import('vitest').catch(f);", "import('vitest').finally(f);", "(await import('vitest')).it('x', f);", 'run(import.meta.vitest);']) {
    assert.deepEqual(read(code, '').unfollowed, [1], code);
  }
});

test('spans() follows it or test of another library or file, and reads a property Vitest does not have as no use of it (#658)', () => {
  const OTHER = "import { test } from './fixtures';\n";
  for (const [code, n, head = OTHER] of [
    ["const check = on ? test : test.skip;\ncheck('x', f);", 1],
    ["const check = test;\ncheck('x', f);", 1, "import test from './fixtures';\n"],
    ["check('x', f);", 1, "import { test as check } from './fixtures';\n"],
    ["const check = test.extend({});\ncheck('x', f);", 1, 'const test = base.extend({});\n'],
    ["test.prop([a])('x', f);\ntest.use({ a: 1 });\nconst { step } = test;", 0],
    ["test.scoped('x', f);\nuse(test.scoped('y', f));", 0],
  ]) assert.deepEqual([followed(read(code, head)), read(code, head).unfollowed], [n, null], head + code);
  assert.deepEqual(read('run(test);', OTHER).unfollowed, [2]);
  assert.deepEqual(read('test[name](f);', OTHER).unfollowed, [2]);
});

test("a file's own it and test are read the same in any order, and a use of one that makes a test is named (#658)", () => {
  // Each gives the other, and only one is called.
  const given = ['test = base.extend({});', 'it = test.skip;'];
  for (const lines of [given, [...given].reverse()]) {
    for (const declared of ['let it, test;', 'let test, it;']) {
      const code = `${["import { base } from './base';", declared, ...lines].join('\n')}\n`;
      assert.deepEqual(read(`${code}test('a', f);\nrun(it);`, '').unfollowed, [6], code);
      assert.deepEqual(read(`${code}it('a', f);\nrun(test);`, '').unfollowed, [6], code);
      assert.deepEqual(read(`${code}run(it, test);`, '').unfollowed, null, code);
    }
  }
  // Both reach one call, with Vitest's own beside it or not.
  const IT = "import it from './a';\n";
  const TEST = "import test from './b';\n";
  for (const head of ["import { it } from 'vitest';\n" + TEST, TEST + "import { it } from 'vitest';\n", IT + TEST, TEST + IT]) {
    assert.deepEqual(read("(on ? it : test)('x', f);\nrun(test);\nrun(it);", head).unfollowed, [4, 5], head);
    assert.deepEqual(read("const check = on ? it : test;\ncheck('x', f);\nrun(test);", head).unfollowed, [5], head);
  }
});

test('spans() takes no other value for it or test, and asks nothing of one that is only looked at (#658)', () => {
  for (const [code, head = VITEST] of [
    ['rows.map((test) => use(test));\nfor (const it of rows) use(it);\n{\n  const test = 1;\n  use(test);\n}'],
    ['const o = { test: 1, it: 2 };\nuse(o.test, o);\nclass A { #it = 1; test() {} }'],
    ['type T = typeof it;\nfunction g(a: typeof test): void {}\ninterface I { it: T }'],
    ["if (it) f();\nconst on = typeof test === 'function';\nexport { it };"],
    ['use(it ? 1 : 2);\nuse(it && 1);\nuse((it, 1));'],
    ['const { describe, beforeEach } = test;'],
    ['use(test);', "import test from './data.json';\n"],
    ['use(test);', 'const test = { a: 1 };\n'],
    ['try {\n  f();\n} catch (it) {\n  use(it);\n}'],
    ["use(describe);\nuse(check);", "import { describe } from 'vitest';\nimport { check } from './check';\n"],
  ]) assert.deepEqual([read(code, head).unfollowed, read(code, head).tests.length], [null, 0], head + code);
});

test('a file that uses neither it nor test, or calls them as it always did, is read as before (#658)', () => {
  const r = read("describe('s', () => {\n  it('a', () => {});\n  it.skip('b', () => {});\n});\nfunction f() {}");
  assert.deepEqual([r.tests.map((t) => [t.first, t.skip, 'via' in t]), r.unfollowed], [[[3, false, false], [4, true, false]], null]);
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

test('a call through another name is never read as skipped, with a skip on the call itself too (#658)', () => {
  const r = read("const check = it;\ncheck.skip('a', f);\ncheck.skipIf(on)('b', f);\nit.skip('c', f);");
  assert.deepEqual(r.tests.map((t) => [t.via === true, t.skip]), [[true, false], [true, false], [false, true]]);
});

test('a test skipped through another name stays one whose skip the step cannot read, inside describe.skip too (#658)', () => {
  const text = `${VITEST}const later = it.skip;\nlater('a', f);\ndescribe.skip('s', () => {\n  later('b', f);\n});\n`;
  const found = newTests([placed(text, 3, 'later', 'a', 'skipped'), placed(text, 5, 'later', 'b', 'skipped')], spans('a.test.ts', text), NONE, text);
  assert.deepEqual(found.groups.map((g) => skippedEntry('a.test.ts', g)).map((e) => [e.why, e.detail]), Array(2).fill(['narrowed', 'the run skips it, in a call this step cannot read for a skip']));
});

test('a call inside a local function is read, and the tests it makes belong to it (#658)', () => {
  const text = `${VITEST}const check = (name) => it(name, f);\ncheck('a');\ncheck('b');\n`;
  const found = newTests(['a', 'b'].map((n) => placed(text, 2, 'it(name', n)), spans('a.test.ts', text), NONE, text);
  assert.deepEqual([found.groups.map((g) => [g.line, g.read]), said(found)], [[[2, true], [2, true]], []]);
  assert.deepEqual(said(newTests([], spans('a.test.ts', text), NONE, text)), ['the runner reports no test in the call at line 2']);
});

test('in a file whose places are not trusted, each changed call through another name keeps the warning (#658, #655)', () => {
  const text = `${VITEST}const other = it;\nother('c', f);\nother('d', f);\nconst q = css\`a\`;\n`;
  const found = newTests([], spans('a.test.ts', text), { added: new Set([4]), removedAfter: [] }, text);
  assert.equal(found.untrusted, 'a tagged template');
  assert.deepEqual(said(found).map((d) => /^this step cannot tell whether .* at line (\d+), since a tagged template/.exec(d)?.[1]), ['4']);
});

// Where real Vitest places the test of each call in a TypeScript file, recorded with Vitest 5.0.3 on Vite 8.3.4 and
// Vitest 4.1.8 on Vite 7.3.5: the line, counted from the call's own first, and the column, for each Vite.
const MADE = `${VITEST}const on = true;\nconst itIf = (c) => (c ? it : it.skip);\n`;
const PLACES = [
  ["it.each([1, 2])('x %i', f);", [1, 16], [1, 15]],
  ["it.runIf(true)('x', f);", [1, 15], [1, 14]],
  ["it.skipIf(!on)('x', f);", [1, 15], [1, 14]],
  ["it.runIf(on).each([1])('x', f);", [1, 23], [1, 22]],
  ["test.for([1])('x', f);", [1, 14], [1, 13]],
  ["it.concurrent('x', f);", [1, 4], [1, 4]],
  ["itIf(on)('x', f);", [1, 9], [1, 8]],
  ["itIf(on).each([1])('x', f);", [1, 19], [1, 18]],
  ["test.extend({ a: 1 })('x', f);", [1, 22], [1, 21]],
  ["test.extend({ a: 1 }).concurrent('x', f);", [1, 23], [1, 23]],
  ["(on ? it : it.skip)('x', f);", [1, 19], [1, 15]],
  ["(on ? it.skip : it)('x', f);", [1, 19], [1, 17]],
  ["(on && it)('x', f);", [1, 10], [1, 8]],
  ["(it ?? test)('x', f);", [1, 12], [1, 8]],
  ["(0, it)('x', f);", [1, 7], [1, 5]],
  ["(on ? it : it.skipIf(true))('x', f);", [1, 27], [1, 26]],
  ["(on ? it : test.extend({ a: 1 }))('x', f);", [1, 33], [1, 32]],
  ["(on ? it : itIf(false))('x', f);", [1, 23], [1, 22]],
  ["(on ? it : on ? test : it.skip)('x', f);", [1, 31], [1, 27]],
  ["(on ? it : it.skip).concurrent('x', f);", [1, 21], [1, 21]],
  ["(on ? it : it.skip).each([1])('x', f);", [1, 30], [1, 29]],
  ["(on\n  ? it\n  : it.skip\n)('x', f);", [3, 12], [3, 8]],
  ["(\n  0, it\n)('x', f);", [2, 8], [2, 6]],
  ["it.runIf(true) ('x', f);", [1, 15], [1, 14]],
  ["it.runIf(true)\n  ('x', f);", [1, 15], [1, 14]],
  ["((on ? it : it.skip))('x', f);", [1, 20], [1, 16]],
  ["(on ? it : it.skip )('x', f);", [1, 19], [1, 15]],
  ["(itIf(on) as any)('x', f);", [1, 10], [1, 9]],
  ["itIf(on)!('x', f);", [1, 9], [1, 8]],
  ["(on ? it : (it.skip as any))('x', f);", [1, 28], [1, 16]],
  ["((on ? it : it.skip) as any)('x', f);", [1, 20], [1, 16]],
  ["it['skip']('x', f);", [1, 11], [1, 10]],
  ["(on ? it : it['skip'])('x', f);", [1, 22], [1, 21]],
  ["it?.('x', f);", [1, 1], [1, 1]],
  ["it.runIf(true)?.('x', f);", [1, 15], [1, 14]],
  ["(on ? it : it.skip)?.('x', f);", [1, 19], [1, 15]],
];
const FIRST = MADE.split('\n').length;
const found = (code, line, column) => {
  const text = MADE + code;
  return newTests([{ name: 'x', status: 'passed', line: FIRST + line - 1, column }], spans('a.test.ts', text), NONE, text);
};
// Inside a block, Vite 8 places a call through a name in parentheses at the first of them, and Vite 7 at the name. An
// optional call and a call through a property have the name's place on both. Each place was recorded from real Vitest,
// 5.0.3 on Vite 8 and 4.1.8 on Vite 7, and its line counts from the call's own.
const IN_BLOCK = [
  ["(it)('x', f);", [1, 1], [1, 2]],
  ["(check)('x', f);", [1, 1], [1, 2]],
  ["(check as any)('x', f);", [1, 1], [1, 2]],
  ["((check))('x', f);", [1, 1], [1, 3]],
  ["((check) as any)('x', f);", [1, 1], [1, 3]],
  ["((check as any) as any)('x', f);", [1, 1], [1, 3]],
  ["(check)!('x', f);", [1, 1], [1, 2]],
  ["( check )('x', f);", [1, 1], [1, 3]],
  ["(<any>check)('x', f);", [1, 1], [1, 7]],
  ["(check as any)?.('x', f);", [1, 2], [1, 2]],
  ["(\n  check as any\n)('x', f);", [1, 1], [2, 3]],
  ["(v.it as any)('x', f);", [1, 4], [1, 4]],
];
test('a test belongs to a call through a name in parentheses inside a block, on Vite 8 and Vite 7 (#658)', () => {
  const head = `${VITEST}${MODULE}describe('s', () => {\nconst check = it;\n`;
  for (const [code, ...places] of IN_BLOCK) {
    const text = `${head}${code}\n});\n`;
    for (const [line, column] of places) {
      const r = newTests([{ name: 'x', status: 'passed', line: 4 + line, column }], spans('a.test.ts', text), NONE, text);
      assert.deepEqual([r.groups.map((g) => g.read), r.unreported.length], [[true], 0], code);
    }
  }
  // The parenthesis is no place of a call through a property: Vitest gives none there.
  const text = `${head}(v.it)('x', f);\n});\n`;
  assert.equal(newTests([{ name: 'x', status: 'passed', line: 5, column: 1 }], spans('a.test.ts', text), NONE, text).groups[0].read, false);
});

for (const [vite, at] of [['8', 1], ['7', 2]]) {
  test(`a test belongs to its call at the place Vitest gives it in a TypeScript file, on Vite ${vite} (#658)`, () => {
    for (const row of PLACES) {
      const r = found(row[0], ...row[at]);
      assert.deepEqual([r.groups.map((g) => g.read), r.unreported.length], [[true], 0], row[0]);
    }
  });
}

test('a place inside an outer call\'s callee leaves that outer call named (#658)', () => {
  // The test is the inner call's, and the outer one made none.
  const inner = "it.each([itIf(on)('inner', f)])('outer', f);";
  const r = found(inner, 1, inner.indexOf(")('inner'") + 1);
  assert.deepEqual([r.groups.map((g) => g.read), r.unreported.map((c) => c.text)], [[true], [inner.slice(0, -1)]]);
  // Nothing between a call's points is one.
  const rows = "it.each([1, 2])('x', f);";
  assert.deepEqual([found(rows, 1, rows.indexOf('1') + 1)].map((n) => [n.groups[0].read, n.unreported.length]), [[false, 1]]);
});

test('when the step does not follow the last part of a choice, a test placed there leaves the call named (#658)', () => {
  for (const [code, column] of [
    ["(on ? it : other(itIf(on)('inner', f)))('outer', f);", "(on ? it : other(itIf(on)('inner', f))".length],
    ["(on ? it : other)('outer', f);", '(on ? it : o'.length],
    ["(on ? it : o.other)('outer', f);", '(on ? it : o.o'.length],
  ]) {
    const r = found(code, 1, column);
    assert.deepEqual([r.groups.map((g) => g.read), r.unreported.some((c) => c.text === code.slice(0, -1))], [[false], true], code);
  }
  // The `)` that ends the choice is the call's own, whatever its last part is: Vite 8 places the test there.
  const own = found("(on ? it : other)('x', f);", 1, '(on ? it : other)'.length);
  assert.deepEqual([own.groups.map((g) => g.read), own.unreported.length], [[true], 0]);
  // A last part that is `it` or `test` of another file is followed as Vitest's own is.
  const text = "import { test } from './fixtures';\n(on ? test : test.only)('x', f);";
  const other = newTests([{ name: 'x', status: 'passed', line: 2, column: '(on ? test : test.o'.length }], spans('a.test.ts', text), NONE, text);
  assert.deepEqual([other.groups.map((g) => g.read), other.unreported.length], [[true], 0]);
  // Nor is the end of its line a place of the call.
  const lines = '(on\n  ? it\n  : other\n)(\'outer\', f);';
  assert.deepEqual([found(lines, 3, '  : other'.length + 1)].map((n) => [n.groups[0].read, n.unreported.length]), [[false, 1]]);
});

test('a test file over the most text the step reads is not read, and the reason says so (#658)', () => {
  const call = "it('x', f);\n";
  const text = VITEST + call;
  assert.equal(spans('a.test.ts', text + ' '.repeat(MOST_TEXT - text.length)).tests.length, 1);
  assert.deepEqual(spans('a.test.ts', text + ' '.repeat(MOST_TEXT - text.length + 1)), { unreadable: TOO_LONG_REASON });
  assert.ok(TOO_LONG_REASON.includes(MOST_TEXT.toLocaleString('en-US')));
});

test('many names, uses, suites and functions are read without a crash (#658)', () => {
  assert.equal(read(`const check = it;\n${"check('x', f);\n".repeat(20000)}`).tests.length, 20000);
  assert.equal(read(`const check = it${'.only'.repeat(20000)};\ncheck('x', f);`).tests.length, 1);
  assert.equal(read(`p${".a(it('x', f))".repeat(20000)};`).tests.length, 20000);
  assert.equal(read("describe('s', (check) => { check('x', f); });\n".repeat(10000)).tests.length, 10000);
  const chain = Array.from({ length: 5000 }, (_, i) => `const c${i} = ${i ? `c${i - 1}` : 'it'};`).join('\n');
  assert.equal(read(`${chain}\nc4999('x', f);`).tests.length, 1);
});
