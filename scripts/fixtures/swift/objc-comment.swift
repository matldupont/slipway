import XCTest
final class XComment: XCTestCase {
  @objc /* c */ (testHidden) func hidden() {}
  func testBeside() {}
}
