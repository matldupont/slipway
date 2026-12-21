---
id: L-05
date: 2026-09-21
rule: Never assert absence from a scoped or truncated search; state the command and scope.
failure: An absence claim drawn from a truncated or scoped search becomes the basis of a decision, and the thing exists.
enforcement:
  status: prose
  pointer: process/cold-review.md#L-05
  review-by: +180d
---

Absence is universally quantified; presence is not. A truncated search can only ever support presence.

Reviewed 2026-12-21 (#811): the checklist asks for the command and scope; the harness hook only warns on a truncated grep; extended to +180d.
