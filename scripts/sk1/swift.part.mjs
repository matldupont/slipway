// scripts/sk1.test.mjs, part: Swift test files (#816) — which files are read, which lines are skips, and that `verify`
// counts them.

import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import test from 'node:test';
import { isSwiftTest, markersIn, swiftMarkersIn } from '../../ci/checks/lib/skips.mjs';
import { run, sk1, workspace } from './workspace.mjs';

test('a Swift test file is known by its name or its folder, and never inside a folder of fetched packages (#816)', () => {
  for (const path of ['FooTests.swift', 'ios/FooTest.swift', 'Tests/Helper.swift', 'ios/AppUITests/Login.swift', 'pkg/test/a.swift']) assert.ok(isSwiftTest(path), path);
  for (const path of ['Foo.swift', 'Sources/Testing.swift', 'FooTests.m', 'Tests/data.json', 'ios/.build/checkouts/dep/Tests/DepTests.swift', 'ios/Pods/Dep/DepTests.swift', 'Carthage/Checkouts/D/DTests.swift', 'DerivedData/a/DTests.swift', 'SourcePackages/checkouts/d/DTests.swift', 'FooTests.swift/readme.md']) assert.ok(!isSwiftTest(path), path);
});

test("each of Swift's four skips is a marker, linked or not, and no other text is; a JavaScript test file is not read for them (#816)", () => {
  for (const line of ['@Test(.disabled("x")) func a() {}', '@Test(.disabled(if: isCI)) func a() {}', '@Test(.disabled ("x")) func a() {}', 'throw XCTSkip("x")', 'try XCTSkipIf(isCI)', 'try XCTest.XCTSkipUnless(ok)']) {
    assert.deepEqual(swiftMarkersIn(`\n${line}\n${line} // #7`), [{ line: 2, kind: 'skip', linked: false }, { line: 3, kind: 'skip', linked: true }], line);
  }
  for (const line of ['@Test func a() { #expect(x) }', 'let disabled = (1)', 'XCTSkipped()', 'myXCTSkip()', 'XCTAssertTrue(ok)']) assert.deepEqual(swiftMarkersIn(line), [], line);
  assert.deepEqual(markersIn('button.disabled(true); XCTSkip("x")'), []);
  const t0 = Date.now();
  for (const line of ['.disabled'.repeat(200000), `.disabled${' '.repeat(2000000)}`, 'XCTSkip_'.repeat(200000)]) swiftMarkersIn(line);
  assert.ok(Date.now() - t0 < 1000);
});

test('verify --plan exits 0 for a package whose only test file is Swift, and counts it; one with no test file still fails (#816)', () => {
  const pkg = '{"name":"app","scripts":{"check":"x","test":"x"}}';
  const plan = (files) => {
    const root = workspace({ 'packages/app/package.json': pkg, ...files });
    const r = run('ci/verify.mjs', root, '--plan');
    rmSync(root, { recursive: true });
    return r;
  };
  const swift = plan({ 'packages/app/FooTests.swift': 'throw XCTSkip("x")\n' });
  assert.equal(swift.status, 0, swift.stdout);
  assert.match(swift.stdout, /markers — app: 1 in 1 test files \(1 to fix\)/);
  const none = plan({ 'packages/app/Foo.swift': 'let a = 1\n', 'packages/app/.build/checkouts/dep/Tests/DepTests.swift': 'throw XCTSkip("x")\n' });
  assert.equal(none.status, 1, none.stdout);
  assert.match(none.stdout, /a Swift one is named/);
});

test("a folder above the package makes none of its Swift files a test, as for JavaScript (#816)", () => {
  const root = workspace({ 'pnpm-workspace.yaml': 'packages:\n  - "tests/*"\n', 'tests/app/package.json': '{"name":"app","scripts":{"check":"x","test":"x"}}', 'tests/app/Sources/Foo.swift': 'let a = 1\n' });
  const r = run('ci/verify.mjs', root, '--plan');
  rmSync(root, { recursive: true });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /markers — app: 0 test files/);
});

test("a package whose own folder is the tests folder has its Swift files read (#816)", () => {
  const root = workspace({ 'packages/AppTests/package.json': '{"name":"app-tests","scripts":{"check":"x","test":"x"}}', 'packages/AppTests/Login.swift': '@Test(.disabled("x")) func a() {}\n' });
  const r = sk1(root);
  rmSync(root, { recursive: true });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /packages\/AppTests\/Login\.swift:1#skip\/no-issue/);
});
