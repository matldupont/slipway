---
id: L-37
date: 2026-09-21
rule: Record git-artefact conventions once, then check the templates actually honour them.
failure: A convention is stated in the docs while the templates still violate it.
enforcement:
  status: declined
  review-by: 2027-04-05
  trigger: the first recorded commit or PR convention, such as a banned trailer string
---

Needs a banned-strings check over templates and process docs once a convention exists.

Reviewed 2026-11-20 (#686): the trigger has not fired; extended to 2027-01-19.

Reviewed 2026-12-24 (#812): the trigger has fired, as `process/writing.md` rule 8 records a title convention. No check holds the templates to it; #461 would check titles and commit subjects only. Extended, to decide then.
