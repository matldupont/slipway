import XCTest
final class XObjcTicks: XCTestCase {
  @`objc`(testHidden) func hidden() {}
  func testBeside() {}
}
