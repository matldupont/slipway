import Testing
@Test
#if DEBUG
@MainActor
#endif
func hidden() {}
@Test func beside() {}
