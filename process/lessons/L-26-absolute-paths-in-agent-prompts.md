---
id: L-26
date: 2026-09-21
rule: State the absolute working path in every spawned-agent prompt, twice, and run git status in that tree afterwards.
failure: A spawned agent given a relative working path acts in the wrong repository.
enforcement:
  status: prose
  pointer: process/slipway-rules.md#Agents
  review-by: +180d
---

A relative-path instruction is not a guarantee about the agent's actual working directory.

Reviewed 2026-12-21 (#811): the rules and /work-ticket say it; no check reads an agent's prompt; extended to +180d.
