---
id: L-24
date: 2026-09-21
rule: After a pinned install in CI, assert the resolved binary; N identical auto-filed issues are one cause.
failure: A tool upgrade "succeeds" while the command still resolves the old binary.
enforcement:
  status: prose
  pointer: process/cold-review.md#L-24
  review-by: +240d
---

The install succeeding and the command changing are different facts.

Reviewed 2026-12-21 (#811): the checklist asks it; no check reads a CI install step for a binary assertion; extended to +240d.
