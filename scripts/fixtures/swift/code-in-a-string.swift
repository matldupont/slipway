import XCTest
let text: String = """
// \({ final class XInner: XCTestCase { func testInside() {} }; return String(describing: XInner.self) }())
"""
final class XOuter: XCTestCase {
  func testBeside() { _ = text }
}
