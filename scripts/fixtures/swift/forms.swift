import Foundation
import Testing
import XCTest

@Test func plain() {}
@Testing.Test func qualified() {}
@Testing::Test func selected() {}
@Test() func brackets() {}
@Test("a func b() \"q\" \\ \u{41}", .disabled("x")) func strings() {}
@Test(arguments: [1, -2], [3 + 4 * 5 % 6 & 7 | 8 ^ 9 & ~1]) func operators(_ a: Int, _ b: Int) {}
@Test(.enabled(if: 1 < 2 && 2 > 1 || !true ? true : false)) func conditions() async throws {}
@Test @MainActor
  // a comment with func in it
  /* and another, func */
  func after() {}
@available(macOS 14, *) @Test nonisolated func before () {}
@Test func `raw name 1`() {}
@Test func `func x(`() {}
@Test func `ticked`() {}
@Test func `test a thing`() {}
@Test func
  nextLine
  () {}
@Test func été() {}
@Test func _under9() {}

struct Suite {
  @Test func plain() {}
  @Test(.tags(.critical)) func tagged() {}
}
@propertyWrapper struct Flag: Sendable { let wrappedValue: Bool; var projectedValue: Bool { wrappedValue } }
struct Flags: Sendable { @Flag var on = true }
@Test(.enabled(if: Flags().$on)) func projected() {}
extension Tag { @Tag static var critical: Self }

final class Old: XCTestCase {
  func testOne() {}
  func test() {}
  func testTwo () async throws {}
  @MainActor func testThree() {}
  func
  testFour() {}
  func testÉ() {}
  @objc func helper() {}
  @objc dynamic func testFive() {}
}
