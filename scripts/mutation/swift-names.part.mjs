// scripts/mutation.test.mjs, part: the test names ci/checks/lib/swift-tests.mjs reads in a Swift test file (#817).

import assert from 'node:assert/strict';
import test from 'node:test';
import { swiftTestNames } from '../../ci/checks/lib/swift-tests.mjs';

const names = (text) => swiftTestNames(text).names;

test('each @Test names its function, past its traits, its display name, attributes and comments', () => {
  assert.deepEqual(names('@Test func a() {}\n@Test("func no") func b() {}\n@Testing.Test func c() {}\n'), ['a', 'b', 'c']);
  assert.deepEqual(names('@Suite struct S {\n  @Test(arguments: [1, 2]) // func old\n  @MainActor\n  /* func older */ func `adds two`(n: Int) async {}\n}\n'), ['adds two']);
  assert.deepEqual(names('@testable import App\nfunc helper() {}\n'), []);
});

test('each XCTest method is named, a commented-out one too, and one also marked @Test is named once', () => {
  assert.deepEqual(names('class A: XCTestCase {\n  func testOne() {}\n  func helper() {}\n  // func testOld() {}\n}\n'), ['testOne', 'testOld']);
  assert.deepEqual(names('@Test func testZ() {}\n'), ['testZ']);
});

test('a name two suites share is there twice, so each needs its own proof', () => {
  assert.deepEqual(names('struct A { @Test func adds() {} }\nstruct B { @Test func adds() {} }\n'), ['adds', 'adds']);
});

test('an @Test with no function to name makes the file unreadable, by its line', () => {
  for (const text of ['\n@Test\n', '\n@Test @Test func a() {}\n', '\n@Test /* func a() {}\n']) {
    assert.deepEqual(swiftTestNames(text), { unreadable: 'the @Test at line 2 has no function this step can name' });
  }
});

test('what the reader cannot follow makes the file unreadable, never the next function taken for the test', () => {
  const next = '\nfunc helper() {}\n';
  for (const text of ['@Test(#"a 5" screen"#) func real() {}', '@Test(#"C:\\"#) func real() {}', '@Test("""\n a " b\n """) func real() {}', '@Test("\\("func x(")") func real() {}', '@Test(arguments: [/"/]) func real() {}', '@Test /* a /* b */ func old() */ func real() {}']) {
    assert.deepEqual(swiftTestNames(text + next), { unreadable: 'the @Test at line 1 has no function this step can name' }, text);
  }
  for (const text of ['@Testing/**/.Test func real() {}', '@Testing.// x\nTest func real() {}', '@/**/Test func real() {}']) assert.match(swiftTestNames(text + next).unreadable, /the attribute at line 1 has a comment inside it/, text);
  assert.match(swiftTestNames('@Test // x\r func real() {}\nfunc helper() {}\n').unreadable, /the @Test at line 1/, 'a comment ended by a lone CR');
  assert.deepEqual(names('@Test // x\r\nfunc real() {}\r\n'), ['real'], 'CRLF is read');
});

test('an @Test in backticks or after a space makes the file unreadable, beside plain ones too', () => {
  for (const odd of ['@`Test`', '@`Testing`.Test', '@Testing.`Test`', '@ Test']) {
    assert.match(swiftTestNames(`${odd} func b() {}\n`).unreadable, /the @Test at line 1 is written in backticks or with a space/, odd);
    assert.match(swiftTestNames(`@Test func a() {}\n${odd} func b() {}\n@Test func c() {}\n`).unreadable, /the @Test at line 2 is written/, odd);
  }
});

test('a method XCTest runs by an @objc name makes the file unreadable, unless its own name says test or it is an @Test', () => {
  assert.deepEqual(swiftTestNames('func testA() {}\n@objc(testReal) func real() {}\n'), { unreadable: 'this step cannot read the name of the test function at line 2', func: true });
  assert.deepEqual(names('@objc(testReal) func testA() {}\n@Test @objc(testB) func b() {}\n@objc(other) func c() {}\n'), ['testA', 'b']);
});

test('the word func counts only on its own, and an escaped quote does not end a string', () => {
  assert.deepEqual(names('@Test(.tags(.my_func, .function)) func a() {}\n'), ['a']);
  assert.deepEqual(names('@Test("a \\" func no(") func a() {}\n'), ['a']);
});

test('a function whose name is not plain letters, digits and _ makes the file unreadable, never a test nobody is asked about', () => {
  for (const name of ['`test two words`', 'testAdds\u{1f600}', 'testCafe\u0301', 'testAll<T>']) {
    assert.deepEqual(swiftTestNames(`func testOne() {}\nfunc ${name}() {}\n`), { unreadable: 'this step cannot read the name of the test function at line 2', func: true }, name);
  }
  assert.match(swiftTestNames('@Test func adds\u{1f600}() {}\n').unreadable, /the @Test at line 1/);
  assert.match(swiftTestNames('@Test func \u{1f600}() { func inner() {} }\n').unreadable, /the @Test at line 1/);
  assert.deepEqual(names('@Test func `test two words`() {}\n'), ['test two words'], 'an @Test may have any name in backticks');
});

test('a long file costs its length', () => {
  const started = Date.now();
  for (const text of ['@Test '.repeat(3e5), '@Test /*'.repeat(2e5), `@Test ${'"\\"'.repeat(5e5)}`, `@Test ${'f'.repeat(2e6)}`, `func${' '.repeat(2e6)}`, '@Testing '.repeat(3e5), '@objc(test '.repeat(2e5), `@${' '.repeat(2e6)}`, `@Test ${'/* */'.repeat(4e5)}`]) swiftTestNames(text);
  assert.ok(Date.now() - started < 5000);
});
