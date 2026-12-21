---
id: L-34
date: 2026-09-21
rule: Every hook command uses an absolute path, and is tested with sh -c.
failure: A hook that fails silently (no PATH) looks identical to one that ran and printed nothing.
enforcement:
  status: prose
  pointer: process/harness/README.md#Hooks
  review-by: +180d
---

Hooks run under /bin/sh, which reads none of your shell configuration.

Reviewed 2026-12-21 (#811): the harness README says it; the shipped hook commands are inline `sh` programs, and the harness tests run the Stop and SessionStart ones under `/bin/sh -c`; nothing checks a hook a project adds; extended to +180d.
