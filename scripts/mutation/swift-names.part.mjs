// scripts/mutation.test.mjs, part: the test names ci/checks/lib/swift-tests.mjs reads in a Swift test file (F-13 §3.3, §8,
// #817), on the files of scripts/fixtures/swift/ and what `swift test list` printed for them. No test here runs Swift.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { UNREADABLE_FIX } from '../../ci/checks/lib/mt1-messages.mjs';
import { swiftTestNames } from '../../ci/checks/lib/swift-tests.mjs';

const DIR = new URL('../fixtures/swift/', import.meta.url);
const FILES = readdirSync(DIR).filter((f) => f.endsWith('.swift')).map((f) => f.slice(0, -'.swift'.length));
const read = (name) => swiftTestNames(readFileSync(new URL(`${name}.swift`, DIR), 'utf8'));
const names = (text) => swiftTestNames(text).names;
const kindOf = (text) => swiftTestNames(text).unreadable?.kind;

// What the runner listed for a file, compared without its module, suite, argument labels and backticks (§8). Each file is
// a module of its own, `M_` and its name. A raw name can hold a `(`, so the labels are what follows the last one.
const LISTED = readFileSync(new URL('swift-test-list.txt', DIR), 'utf8').split('\n').filter((l) => l.startsWith('M_'));
const listed = (name) => LISTED.filter((l) => l.startsWith(`M_${name.replaceAll('-', '_')}.`))
  .map((l) => l.slice(l.indexOf('.') + 1).replace(/^(?:[^`/]*\/)+/, '').replace(/\([^(]*\)$/, '').replaceAll('`', ''));

// Every rule of §3.3 that makes a file unreadable and every way a search ends in one: the rule, §5's kind for it, the
// file that breaks only that rule beside a plain test, and the line the reader stops at.
const UNREADABLE = [
  ['the file: a control character', 'character', 'character-form-feed', 2],
  ['the file: a carriage return with no line feed', 'character', 'character-return', 2],
  ['the file: U+2028 or U+2029', 'character', 'character-line-separator', 2],
  ['the attribute: backticks', 'attribute', 'attribute-ticks', 2],
  ['the attribute: backticks on its module', 'attribute', 'attribute-ticked-module', 2],
  ['the attribute: a space in it', 'attribute', 'attribute-space', 2],
  ['the attribute: a space or line end at its mark', 'attribute', 'attribute-space-module', 2],
  ['the attribute: a block comment in it', 'comment', 'attribute-comment', 2],
  ['the attribute: a comment asked for before a mark', 'comment', 'attribute-comment-first', 2],
  ['the attribute: a line comment in it', 'comment', 'attribute-line-comment', 2],
  ['the attribute: another module, its name outside L, N and _', 'attribute', 'attribute-other-module', 2],
  ['the attribute: another module, its name raw', 'attribute', 'attribute-raw-module', 2],
  ['between: a character not listed', 'between', 'between-closure', 2],
  ['between: a backslash outside a string', 'between', 'between-key-path', 2],
  ['between: a lone /', 'between', 'between-division', 2],
  ['between: an #if', 'between', 'between-condition', 3],
  ['between: a backtick', 'between', 'between-backtick', 2],
  ['between: a raw string', 'between', 'between-raw-string', 2],
  ['between: a multi-line string', 'between', 'between-multi-line-string', 2],
  ['between: code in a string', 'between', 'between-interpolation', 2],
  ['between: a comment in a comment', 'between', 'between-nested-comment', 2],
  ['between: a comment that opens as the first closes', 'between', 'between-shared-star', 2],
  ['between: a comment opened on a line read as empty', 'between', 'between-comment-line', 2],
  ['between: another @Test', 'between', 'between-mention', 4],
  ['the name: a mark', 'function', 'name-combining-mark', 2],
  ['the name: an emoji', 'function', 'name-emoji', 2],
  ['the name: a tab after func', 'function', 'name-tab', 2],
  ['the name: no space before it', 'function', 'name-ticks-close', 2],
  ['the name: a comment after it', 'function', 'name-comment-after', 2],
  ['the name: a comment before it', 'comment', 'name-comment-before', 2],
  ['an XCTest method: generic', 'function', 'xctest-generic', 3],
  ['an XCTest method: an emoji in its name', 'function', 'xctest-emoji', 3],
  ['an XCTest method: backticks', 'function', 'xctest-ticks', 3],
  ['an XCTest method: a raw name', 'function', 'xctest-raw', 3],
  ['an XCTest method: another space after func', 'function', 'xctest-no-space', 3],
  ['an XCTest method: a comment after its name', 'function', 'xctest-comment-after', 3],
  ['the search for a function: a block comment', 'comment', 'func-block-comment', 3],
  ['the search for a function: a line comment', 'comment', 'func-line-comment', 3],
  ['@objc: a name in brackets', 'objc', 'objc-name', 3],
  ['@objc: a space in the brackets', 'objc', 'objc-space-inside', 3],
  ['@objc: a line end before the bracket', 'objc', 'objc-line-end', 3],
  ['@objc: backticks and brackets', 'objc', 'objc-ticks', 3],
  ['@objc: a name on a class', 'objc', 'objc-on-a-class', 2],
  ['@objc: a comment after it', 'comment', 'objc-comment', 3],
  ['@objc: backticks and no brackets', 'attribute', 'objc-ticks-plain', 3],
  ['@objc: a comment inside it', 'comment', 'objc-comment-before', 3],
  ['two places: the first is reported', 'function', 'two-places', 2],
  ['between: no function', 'between', 'no-function', 3],
  ['between: a func inside brackets', 'between', 'func-in-brackets', 2],
  ['between: a func after a .', 'between', 'func-after-a-dot', 2],
  ['between: a bracket that closes first', 'between', 'bracket-closes', 2],
  ['between: a string left open', 'between', 'unclosed-string', 2],
  ['between: a comment left open', 'between', 'unclosed-comment', 3],
  ['between: an unknown escape', 'between', 'unknown-escape', 2],
  ['the name: a digit first', 'function', 'name-digit', 2],
  ['the name: no ( or < after it', 'function', 'name-no-bracket', 2],
];
// §3.3 and the runner differ on purpose here: text that is no test, a branch that is off, a test the class inherits.
const DIFFERS = {
  'differs-block-comment': ['gone', 'beside'],
  'differs-string': ['testShown', 'beside'],
  'differs-after-code': ['testOld', 'beside'],
  'differs-helper': ['testArgument', 'testStatic', 'testBeside'],
  'differs-if-branch': ['off', 'beside'],
  'differs-inherited': ['testBase', 'testSub'],
};
// Each of these breaks a rule in a way Swift refuses too, so the runner lists nothing for it.
const NOT_SWIFT = ['no-function', 'func-in-brackets', 'func-after-a-dot', 'bracket-closes', 'unclosed-string', 'unclosed-comment', 'unknown-escape', 'name-digit', 'name-no-bracket', 'objc-line-end', 'xctest-raw'];

test('each Swift file that breaks a listed rule is unreadable, with that rule\'s kind and the line the reader stopped at', () => {
  for (const [rule, kind, name, line] of UNREADABLE) {
    const { unreadable } = read(name);
    assert.deepEqual([unreadable?.kind, unreadable?.line], [kind, line], `${rule} (${name})`);
    assert.ok(`line 12345, ${unreadable.reason}`.length <= 79, unreadable.reason);
  }
  assert.equal(new Set(UNREADABLE.map(([rule]) => rule)).size, UNREADABLE.length, 'one file a rule');
  assert.deepEqual([...new Set(UNREADABLE.map(([, kind]) => kind))].sort(), Object.keys(UNREADABLE_FIX).sort(), 'each kind of §5\'s table, and no other');
});

test('every other Swift file gives the names the runner listed, and no file is left out of either list', () => {
  const broken = new Set(UNREADABLE.map(([, , name]) => name));
  for (const name of FILES) {
    const seen = listed(name);
    if (!NOT_SWIFT.includes(name)) assert.ok(seen.length, `the runner listed no test of ${name}: record the listing again`);
    if (!broken.has(name)) assert.deepEqual([...(read(name).names ?? [])].sort(), [...(DIFFERS[name] ?? seen)].sort(), name);
  }
  assert.deepEqual([...broken, ...Object.keys(DIFFERS), ...NOT_SWIFT].filter((name) => !FILES.includes(name)), [], 'a file named here is gone');
  assert.equal(LISTED.length, FILES.reduce((n, name) => n + listed(name).length, 0), 'the listing holds a test of no file');
});

test('a file whose lines end with a carriage return and a line feed gives the same answer', () => {
  for (const name of FILES) {
    const text = readFileSync(new URL(`${name}.swift`, DIR), 'utf8');
    assert.deepEqual(swiftTestNames(text.replaceAll('\n', '\r\n')), swiftTestNames(text), name);
  }
});

test('a line that is only a comment is read as empty, and never hides or loses a test', () => {
  assert.deepEqual(names('// @Test func gone() {}\n  // func testGone() {}\n\t// @Test func tabbed() {}\n'), []);
  assert.deepEqual(names('// see /* here\n@Test func a() {}\n'), ['a'], 'one that opens a block comment');
  assert.deepEqual(names('/*\n// */ @Test func a() {}\n'), ['a'], 'one that closes a block comment');
  assert.deepEqual(names('// \\({ @Test func a() {} }())\n'), ['a'], 'one that may hold code in a string');
});

test('a function two @Tests name is one test, and a name two suites share is there twice', () => {
  assert.deepEqual(names('@Test // see the @Test docs\nfunc a() {}\n'), ['a']);
  assert.deepEqual(names('struct A { @Test func adds() {} }\nstruct B { @Test func adds() {} }\n'), ['adds', 'adds']);
});

test('the first place in the file is the one reported, whichever search finds it', () => {
  assert.equal(kindOf('func testAll<T>(_ t: T) {}\n@Test({}) func a() {}\n'), 'function');
  assert.equal(kindOf('@Test({}) func a() {}\nfunc testAll<T>(_ t: T) {}\n'), 'between');
  assert.equal(kindOf('@objc(b) func a() {}\n@Test({}) func c() {}\n'), 'objc');
  assert.equal(kindOf('@Test({}) func c() {}\n@objc(b) func a() {}\n\u0007'), 'between');
});

test('a mention in a comment after code is named by its own line, beside the line of the test it meets', () => {
  const { unreadable } = swiftTestNames('import Testing\nlet one = 1 // see the @Test docs\n@Test func a() {}\n');
  assert.deepEqual([unreadable.line, unreadable.reason], [3, 'the `@Test` on line 2 meets another before its function']);
});

test('brackets open at the end of a line are kept: a mention inside them does not answer for the test', () => {
  assert.equal(kindOf('@Test( // @Test\nfunc a() {}\n'), 'between');
  assert.equal(kindOf('let x = 1 // @Test\n// more\n  + 2 // @Test(\nfunc a() {}\n'), 'between');
  assert.equal(kindOf('@Test /* @Test\nx // @Test(\n// */\nfunc a() {}\n'), 'between', 'a third search meets the second, which met the first');
});

test('an attribute with more than one mark is read back to its `@`', () => {
  assert.equal(kindOf('@A.B.Test func a() {}\n'), 'attribute');
  assert.equal(kindOf('@A::B.Test func a() {}\n'), 'attribute');
});

test('a generic @Test function is read, though Swift takes none', () => {
  assert.deepEqual(names('@Test func a<T>(_ t: T) {}\n'), ['a']);
});

test('a word that only looks like a part of a test is none', () => {
  assert.deepEqual(names('@testable import App\nlet a = Kind.Test\nlet b = x.func\nfunc helper() {}\nfunc nottest() {}\nvar objc = 1\n'), []);
  assert.deepEqual(names('Test\n'), []);
  assert.deepEqual(names('@Tests func a() {}\n@MyTest func b() {}\n@objcMembers (x)\nlet myfunc = 1, funcs = 2\n'), []);
  assert.deepEqual(names(''), []);
});

test('a long file costs its length', () => {
  // The process's own time, so a busy machine does not fail it.
  const started = process.cpuUsage();
  for (const text of ['@Test '.repeat(1e5), '@Test /*'.repeat(1e5), `@Test ${'"\\"'.repeat(2e5)}`, `func${' '.repeat(1e6)}`, '@objc(test '.repeat(1e5), `@${' '.repeat(1e6)}Test`, `@Test ${'/* */'.repeat(2e5)}`, '.Test'.repeat(1e5), '`.Test'.repeat(1e5), `${'@Test // '.repeat(1e5)}\nfunc a() {}`, '@Test func a() {}\n'.repeat(5e4),
    // Many mentions on lines of their own, and many on one line with a long gap after it, with and without a function.
    `${'let x = 1 // @Test\n'.repeat(1e4)}func a() {}\n`, `${'f( // @Test\n'.repeat(1e4)}func a() {}\n`, `${'( // @Test\n'.repeat(1e4)}}\n`, `${'( // @Test\n'.repeat(1e3)}${'a'.repeat(2e5)}\n}\n`, `@Test ${'// @Test '.repeat(5e4)}\n${' '.repeat(5e5)}func a() {}\n`, `@Test ${'// @Test( '.repeat(5e4)}\n${'a'.repeat(5e5)} func a() {}\n`]) swiftTestNames(text);
  assert.ok(process.cpuUsage(started).user < 10e6);
});
