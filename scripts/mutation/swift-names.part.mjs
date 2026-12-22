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
  for (const text of ['@Test '.repeat(3e5), '@Test /*'.repeat(2e5), `@Test ${'"\\"'.repeat(5e5)}`, `@Test ${'f'.repeat(2e6)}`, `func${' '.repeat(2e6)}`]) swiftTestNames(text);
  assert.ok(Date.now() - started < 5000);
});
