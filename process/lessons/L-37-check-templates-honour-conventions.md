---
id: L-37
date: 2026-09-21
rule: Record git-artefact conventions once, then check the templates actually honour them.
failure: A convention is stated in the docs while the templates still violate it.
enforcement:
  status: declined
  review-by: 2027-06-18
  trigger: the first recorded commit or PR convention, such as a banned trailer string
---

Needs a banned-strings check over templates and process docs once a convention exists.

Reviewed 2026-11-20 (#686): the trigger has not fired; extended to 2027-01-19.

Reviewed 2026-12-24 (#812): no banned-string convention is recorded yet; extended.
