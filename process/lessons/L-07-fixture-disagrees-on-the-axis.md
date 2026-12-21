---
id: L-07
date: 2026-09-21
rule: A regression fixture must disagree on the axis the bug lives on, generated at the boundary.
failure: A fixture that shares the disputed assumption (units, origin, timezone) passes however many cases it generates.
enforcement:
  status: prose
  pointer: docs/testing-strategy.md#Fixtures
  review-by: +240d
---

A fixture that shares the disputed assumption cannot observe the defect, however many cases it generates.

Reviewed 2026-12-21 (#811): the testing strategy's Fixtures section says it; which axis a fixture must disagree on is judgment; extended to +240d.
