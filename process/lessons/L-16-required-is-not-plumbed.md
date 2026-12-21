---
id: L-16
date: 2026-09-21
rule: A required parameter makes the compiler name every call site, not answer it; table each caller's value.
failure: The cheapest value that satisfies a new required parameter reproduces the bug at a call site and still compiles.
enforcement:
  status: prose
  pointer: process/cold-review.md#L-16
  review-by: +210d
---

Compiling is not the same as being plumbed.

Reviewed 2026-12-21 (#811): the checklist asks for a table per call site; the compiler still only names the sites; extended to +210d.
