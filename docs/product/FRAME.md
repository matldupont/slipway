---
status: draft
---

# <Product> — Frame

> Step 1 of the slipway path (`SLIPWAY.md`). One page: whose job this product does, the single question it
> answers, and what could kill it. Written before the PRD, and before any production code.
> `/kickoff` drafts it by asking one question at a time.
>
> A check reads it. While `status: draft` it may hold placeholders and open questions. Set
> `status: framed` when none remain; no milestone can start before that. Once a milestone is
> underway, every untested **value** risk names a Tracker; no milestone past the walking skeleton
> can start until every value risk has a Result.
>
> An open question is written `[NEEDS CLARIFICATION: <question>]` and **blocks**. A question you can
> honestly build without is **parked** instead, and does not block:
>
> `[PARKED: <question> · assume: <what we build on> · if wrong: <the cost> · #12 · by M2]`
>
> All three parts are required — assumption, cost, tracker (an issue, or a decision's id). `by M2` names the
> milestone it must be answered by; once any milestone has closed, the frame check (`K1`) requires it. `/clarify`
> walks them; `pnpm status` lists both kinds with their text.

## Job story

When <…situation…>, I want to <…motivation…>, so I can <…outcome…>.

The situation is a moment, not a persona. The outcome is what changes in the person's life,
not a feature.

Front end: <…where people use this: a web app, a phone app — or none, for an API or a tool with no screens…>

## The question it answers

<…the one question a user brings to the product, in their words…>

Every MVP feature must serve this question. A feature that does not is a later bet.

## Four forces

| Force | What it is for this job |
|---|---|
| Push — what's wrong with today | <…> |
| Pull — what the new way promises | <…> |
| Anxiety — what makes switching scary | <…> |
| Habit — what they do instead, today | <…spreadsheet, another app, nothing…> |

Habit is the real competitor. Name it precisely.

## Non-users

Who this is deliberately not for, and why.

## Press release

Half a page, written as if launch day happened. Headline, who it's for, the problem, how it
solves it, one customer quote, how to start. If it cannot say why this beats the habit above,
the idea is not ready.

<…>

## Hard questions

Five questions a skeptic would ask, answered honestly. At least one is "why is this better
than <habit>?" and one is "why would someone pay?"

1. <…>

## Risks

The assumptions that could kill the product. Category is one of **value** (will they want
it), **usability** (can they use it), **feasibility** (can we build it), **viability** (does
it work as a business), **ethical** (could it do harm). Test the riskiest first, as cheaply
as possible — interviews, a concierge run done by hand, a fake door — before building.

Write the Threshold **before** the test: a Result with no Threshold fails the build. When experience
already settles a value risk, write `experience: table stakes`, `experience: creator is the user` or
`experience: domain expertise` in Result, and a `Wrong if:` line in its evidence file saying what would
prove it wrong: that line is its bar, so it needs no Threshold. To build ahead of the evidence, record a decision in `decisions.md` (cost if wrong, and what reopens it) and put its id in
Result — it counts as one. The PRD's Resolves by column says when each risk is due; once that milestone
is underway, a risk of any category with neither fails the build. Tracker names where the test is being
run — an issue (#14), or a decision's id — so `pnpm status` can tell a scheduled test from one nobody has
started; every untested value risk needs one once a milestone is underway.

| ID | Assumption | Category | Impact if wrong | Cheapest test | Threshold (set before) | Result | Tracker |
|---|---|---|---|---|---|---|---|
| RISK-1 | <…> | value | <…> | <…> | <…> | | |

Evidence — interview notes and test results — lives in `docs/product/evidence/`.
