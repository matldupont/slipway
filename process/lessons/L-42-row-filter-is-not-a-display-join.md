---
id: L-42
date: 2026-09-21
rule: An ownership filter on rows does not scope a display join; scope the read path and assert both halves.
failure: A query filters rows by owner but joins display data without the same scope, and leaks data across users.
enforcement:
  status: prose
  pointer: process/cold-review.md#L-42
  review-by: +240d
---

Scope every join that brings in display data, not only the row filter.

Reviewed 2026-12-21 (#811): the checklist asks every joined read to scope by owner; no check knows which data is owned; extended to +240d.
