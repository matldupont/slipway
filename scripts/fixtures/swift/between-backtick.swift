import Testing
@Test(.tags(.`default`)) func hidden() {}
@Test func beside() {}
extension Tag { @Tag static var `default`: Self }
