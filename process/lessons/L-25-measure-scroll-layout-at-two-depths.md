---
id: L-25
date: 2026-09-21
rule: Scroll-dependent layout is measured in a real browser at two scroll depths.
failure: Sticky or scroll-linked behaviour passes component tests and fails in the page, which has a scroll range the tests lack.
enforcement:
  status: prose
  pointer: docs/testing-strategy.md#Layout
  review-by: +240d
---

Component tests have no scrollport.

Reviewed 2026-12-21 (#811): the testing strategy's Layout section says it; component tests still have no scroll range; extended to +240d.
