---
id: L-41
date: 2026-09-21
rule: A component-test harness paints no page around the component; split behaviour assertions from composited measurements.
failure: A measurement taken in a component harness uses a background or context the real page never has.
enforcement:
  status: prose
  pointer: docs/testing-strategy.md#Instruments
  review-by: +240d
---

Name which instrument owns which measurement.

Reviewed 2026-12-21 (#811): the testing strategy's Instruments section says it; which instrument owns a measurement is judgment; extended to +240d.
