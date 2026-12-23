import Testing
func testAll<V>(_ v: V) {}
@Test(.enabled { true }) func hidden() {}
@Test func beside() {}
