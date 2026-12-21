---
id: L-35
date: 2026-09-21
rule: Before trusting a workflow resume, confirm it resumes in the same transcript directory.
failure: Resuming a workflow from a moved session silently re-runs completed work.
enforcement:
  status: prose
  pointer: process/slipway-rules.md#Agents
  review-by: +180d
---

Salvage from the journal instead of re-running.

Reviewed 2026-12-21 (#811): the rules say it, and a workflow still resumes only within its session; extended to +180d.
