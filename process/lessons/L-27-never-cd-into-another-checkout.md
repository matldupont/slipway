---
id: L-27
date: 2026-09-21
rule: Never cd into another checkout, even to read; parallel relative cd commands compound.
failure: A relative `cd` in parallel tool calls lands a commit in another checkout.
enforcement:
  status: prose
  pointer: process/slipway-rules.md#Agents
  review-by: +180d
---

Use git -C and confirm the repository root in the same call as the commit.

Reviewed 2026-12-21 (#811): the rules say it; no hook or check stops a `cd` into another checkout; extended to +180d.
