import Testing
@Test(.enabled { func inner() -> Bool { true }; return inner() }) func hidden() {}
@Test func beside() {}
