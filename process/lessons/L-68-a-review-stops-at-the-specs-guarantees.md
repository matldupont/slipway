---
id: L-68
date: 2026-09-23
rule: Run another cold-review round only for a finding that breaks a guarantee (the baseline, the invariants, the acceptance, a stated threat model); environment edge cases are limitations or follow-ups, and a review that keeps finding them means the change holds surface it should not.
failure: PR #20 (template sync step 2) went three refute-by-default rounds without converging. Each round found a deeper case in one `git ls-remote` call the spec had added to new-project (tokens, prompts, askpass helpers, forks), five follow-ups were filed, and the round cap was the only stop. The spec had no threat model, so every finding read as FIX. Moving the network call out of new-project removed the whole class.
enforcement:
  status: prose
  pointer: process/cold-review.md#When to stop
  review-by: +240d
---

A review with no bar finds a new layer every round. The bar is the GUARANTEES block in `/work-ticket` (its baseline holds with no threat model); a review never writes a threat model, and a spec being shaped states one before it is built.

Reviewed 2026-12-21 (#811): cold review and /work-ticket hold one stop rule; a test pins its text, not whether a session follows it; extended to +240d.
