import XCTest
final class XObjc: XCTestCase {
  @objc(testHidden) func hidden() {}
  func testBeside() {}
}
