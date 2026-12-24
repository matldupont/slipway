---
id: L-60
date: 2026-09-21
rule: Check the installed harness config.
failure: deferred component, not yet built
enforcement:
  status: declined
  review-by: 2027-04-05
  trigger: the harness config being installed at bootstrap
---

A meta check over the installed .claude settings: no allow entry for destructive git operations, and every hook command absolute and resolvable.

Reviewed 2026-11-20 (#686): the trigger has not fired; extended to 2027-01-19.

Reviewed 2026-12-24 (#812): the trigger has fired, as bootstrap installs the harness, and no check is built or filed. Extended, to decide then.
