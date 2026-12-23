import XCTest
final class XInside: XCTestCase {
  @objc( testHidden) func hidden() {}
  func testBeside() {}
}
