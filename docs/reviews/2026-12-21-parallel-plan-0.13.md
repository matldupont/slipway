# Adversarial review — F-17 parallel plan 0.13

Reviewed: dev/features/parallel-plan.md @ 08871ed49bd42d238f1eea606d4cf28ab4d47de6
Version line: Version: 0.13 (2026-12-21)
Supersedes: docs/reviews/2026-10-23-parallel-plan-0.1.md
Supersedes: docs/reviews/2026-10-25-parallel-plan-0.2.md
Supersedes: docs/reviews/2026-10-26-parallel-plan-0.3.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.4.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.5.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.6.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.7.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.8.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.9.md
Supersedes: docs/reviews/2026-12-15-parallel-plan-0.10.md
Supersedes: docs/reviews/2026-12-15-parallel-plan-0.11.md
Supersedes: docs/reviews/2026-12-16-parallel-plan-0.12.md
Review date: 2026-12-21
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document, and has no context from its author. F-17 has one ID and numbered
Contract sections, so each finding is located by `F-17 §n` (or the section name) and the line range at 08871ed4.

**Scope.** The whole document, with most care on what 0.13 changed (its Changes line; `git diff e69ca8ef 08871ed4`):
§1's rank 2, §2's rows and Backstop paragraph, "A line a check will fail on says so", "What each check of D-065
reads", the F-15 sentence, §9's #791 clause, four Known limitations and three Acceptance blocks. The checks 0.13
promises are not built at this commit, so the promise is judged for gaps, contradictions and ways to pass it without
doing the work.

**What was read.** F-17 at 08871ed4. D-064 and D-065 in `decisions.md`, and the same commit's changes to `SLIPWAY.md`,
`docs/PRD.md` §8 and `dev/features/owed-decisions.md`. The 0.12 review. Slipway's own `docs/product/FRAME.md` is the
unfilled template, so there is no question to check F-17 against. F2 prints no line for this doc. Issues #378 and
#818 are open (`gh issue view`).

**How the code claims were checked.** At 08871ed4, with `git show` and `git grep`: `KINDS` in
`ci/checks/lib/owed.mjs`, `readRegister()` in `ci/checks/lib/register.mjs`, `prdReviews`, the register lines, the
existential lines and `questionBlocks` in `ci/status.mjs`, `docFiles()` in `ci/checks/lib/doc-files.mjs`, the
unreadable line in `ci/checks/lib/decision-lines.mjs`, and the codes DC1 reports. `decision/open` exists in DC1;
`question/open`, `risk/existential`, `register/untracked`, `agent/unfilled` and `id/unreadable` are not in the
reviewed commit, as the Contract says.

**What holds.** Every row that named #791 now names a check, the owner's no or #378, and each matches D-064 or D-065:
`agent-rows`, `odd-id`, `existential`, `open-decision`, `owed-citation`, the split `decision-*` rows, `open-question`,
`item-not-found` and `prd-approve`. The `decision-closes` row is the owner's no in D-064, word for word in `KINDS`.
The Known limitation that `dev/features/` is not read matches `docFiles()`. The existential limitation matches
status: with no Resolves by column, `deadlines` is null and no line is printed. No S0 or S1 finding, and no security
finding.

## Severity

| Level | Meaning |
|---|---|
| S0 | Can invalidate the business or the build. Resolve before writing code. |
| S1 | Loses money, breaks correctness, or breaches a stated principle. Fix in the spec before the affected phase. |
| S2 | A real defect or contradiction. Cheap now, expensive later. |
| S3 | Inconsistency or hygiene. Batch these. |

## Register

| ID | Finding | Sev | Owner | Blocks | Tracker |
|---|---|---|---|---|---|
| AR-1 | A line whose check is red now ranks with deadlines months away, below every ready build and shaping, so Next sends an agent to a ticket that cannot go green | S2 | author | none | |
| AR-2 | R1 `register/untracked` reads only reviews of the PRD's current version; D-065 holds every review's severe findings | S2 | author | none | |
| AR-3 | A finding whose severity reads none of S0–S3 escapes R1 and ranks 5, with no decision behind that | S2 | author | none | |
| AR-4 | Acceptance says every event-checked line names the event; §2 gives feature-doc questions and owed citations other words | S2 | author | none | |
| AR-5 | "Each kind D-064 or D-065 gave a check at a milestone event" names no list, so a test of two kinds passes it | S2 | author | none | |
| AR-6 | K1 `risk/existential` turns off when one PRD column is deleted or one Impact word changed, and nothing says so | S2 | author | none | |
| AR-7 | The `blocks.milestone` list was not extended to a milestone file's open question, so a far milestone's questions never fold | S3 | author | none | |
| AR-8 | "bar the register row that blocks the active milestone and what blocks a feature's work first (3)" reads as rank 3 for the register row | S3 | author | none | |
| AR-9 | The red state is worded four ways; the rule and Acceptance give a fifth | S3 | author | none | |
| AR-10 | The `open-decision` cell's reopened clause has no verb for its milestone | S3 | author | none | |
| AR-11 | "fixed or parked" on first sync; D-065 says fixed, and D-064's count before release is not carried | S3 | author | none | |
| AR-12 | "the Impact cell" reads as the PRD's; status reads FRAME's | S3 | author | none | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — A red gate ranks with a far deadline, below building and shaping

**Where:** F-17 §1, the rank table, line 177; §2, "A line a check will fail on says so", lines 234–237; §3, lines
311–316; §4, "Which row, on an active milestone".

0.13 makes rank 2 "a milestone going active …, or the checks, now or at a milestone event", and says of a line before
and after its event: "Both are rank 2". So `odd-id` ("the checks, red until it is done"), `decision-folder` (always
red) and any line past its event sit in one rank with `agent-rows` before any milestone is active, and with a
register finding whose milestone closes next quarter. Within a rank the order is §2's table order, not urgency. §3
puts every ready leaf (rank 1) and shaping ahead of every rank-2 thing, and the cap of 3 can leave a red line out of
In parallel altogether. §4 has no Next row for a red check.

K1, MS1, R1 and DC1 run in `pnpm meta`, which CI runs on every pull request (`.github/workflows/ci.yml`). While one
is red, the ticket Next offers cannot land: its pull request inherits the red, and an agent told never to weaken a
gate is stuck. 0.13 is the change that makes
these lines red in a project's tree for the first time (Known limitations: "goes red on its first sync").

**Proposed resolution.** Rank a line whose check fails now at 1, ahead of the ready leaves, with its words "the
checks, which stay red until this is done". Keep a line before its event at 2. Or add a Next row, ahead of a ready
leaf, for "the checks are red: fix {line} first". Add a plan test: a red `odd-id` beside a ready leaf is the main step
or the first pick.

### AR-2 — The register check covers the PRD's reviews only; D-065 covers every review

**Where:** F-17 §2, "What each check of D-065 reads", R1 `register/untracked`, lines 253–255; Known limitations,
lines 839–840.

F-17: "an S0 or S1 finding with no tracker, in a review of the PRD's current version". D-065: "A severe review
finding with no tracker fails once the milestone it blocks has closed." `SLIPWAY.md`'s new R1 row: "each of its
severe findings has a tracker". Neither narrows to the PRD. Status reads only `prdReviews` today (`ci/status.mjs`,
`registers` from `prdReviews`), and 0.13 moves that limit into the check without a decision. A milestone's review or
a feature doc's review can carry an S0 that blocks M2, and nothing ever fails on it.

The second limitation is a way to pass without the work: "Moving the version drops its untracked findings from status
and from R1, until the next review names them." A PRD edit that moves its `Version:` and a fresh review with an empty
register turn `register/untracked` green; the old findings sit in a superseded file nobody reads.

**Proposed resolution.** Either read the register of every review that is current (not superseded) for its document,
as D-065 and the R1 row say, or record the PRD-only scope in D-065 and in `SLIPWAY.md`. For the version move: keep a
superseded review's untracked S0 and S1 findings due until the review that supersedes it names each one (tracked,
carried or declined).

### AR-3 — An unreadable severity escapes the check, with no decision

**Where:** F-17 §2, `register` row, line 205.

The row ranks "a severity nothing can read" at 5, "nothing status tracks". `readRegister()` counts such a row as
`skipped` and never as S0 or S1, so R1 `register/untracked` cannot fail on it. The backstop cell cites "the owner's no
(D-065) for a register nothing can read". D-065 says that of a whole register, not a row: a register with ten readable
rows and one written `High` is readable. Writing `Critical` or `P0` in the Sev cell moves a finding out of every check
and to the bottom of Needs attention. §2's own rule says "`nothing status tracks` is only for a line no check fails
on", which is true here only because no check reads it.

**Proposed resolution.** Count a finding whose severity reads none of S0–S3 as severe for R1, the safe mistake, and
give its line the register's rank. Or take it to the owner as a named exception in D-065 and cite that in the
backstop cell.

### AR-4 — Acceptance promises event words that §2 does not give

**Where:** F-17 Acceptance, lines 865–867; §2, `owed-citation` row (line 212) and `open-question` row (line 217);
"A line a check will fail on says so", lines 234–237.

Acceptance: "Given each kind D-064 or D-065 gave a check at a milestone event, just before that event … Then its line
says which event the checks wait for". §2 gives `owed-citation` (D-064, DC1 `decision/uncited`) the words "the
feature's review and build (3)" before its milestone closes, and an open question in a feature doc (D-065, K1
`question/open`) "the feature's review (3)". Neither names the event. The rule paragraph allows "the milestone itself,
going active or closing", and exempts "what blocks a feature's work first (3)" from rank 2 only, not from naming the
event. A build that follows §2 fails this Acceptance; one that follows Acceptance changes two rows §2 fixes.

**Proposed resolution.** Say which wins. Either the two lines gain the event ("the feature's review (3), and the
checks once {id} closes"), or the Acceptance block names them as the exception.

### AR-5 — The #791 acceptance and test name no list of kinds

**Where:** F-17 §9, lines 633–634; Acceptance, lines 865–870.

"for each kind D-064 and D-065 gave a check, status's line and the check just before the event and at it". Neither
place lists the kinds, and nothing ties the test to `KINDS`. A test of `odd-id` and `agent-rows` alone meets the words.
This is 0.13's central promise, and its checks are not built yet, so the list is what a reviewer of the build will
hold it to. From §2 the set is `agent-rows`, `existential`, `open-decision`, `owed-citation`, `decision-unreadable`,
`decision-stray`, `open-question` (each file class) and `register`.

**Proposed resolution.** List the kinds in §9, or have the test take every `KINDS` entry whose `backstop` names a
check with "once", and fail on one it has no fixture for.

### AR-6 — The existential check is switched off by one edit an agent can make

**Where:** F-17 §2, K1 `risk/existential`, lines 249–252; Known limitations, lines 837–838.

"Read only where the PRD's risk table has a Resolves by column and the Impact cell starts with the word." An agent
facing a red `risk/existential` can delete the column or write `Fatal:` in the Impact cell, and K1 and status both go
quiet. The Known limitation records it; D-065 does not ("An untested existential risk fails once its first bet is
active or closed"), and nothing reports that a project that had the column lost it. This is the case the brief asks
about: the check can be passed without testing the risk.

**Proposed resolution.** K1 fails (or at least warns) when FRAME has an untested risk whose Impact starts with
"existential" and the PRD has no Resolves by column, once the first bet is active. Or put the limitation in D-065 so
the owner has chosen it.

### AR-7 — A milestone file's open question carries no milestone, so it never folds

**Where:** F-17 §2, "The milestone a thing blocks", lines 258–262; `open-question` row, line 217.

0.13 gives an open question in a milestone's file "that milestone going active (2)". The paragraph that says which
kinds carry `blocks.milestone` still lists `design`, `existential`, `risk-test` and `register` only. Built as listed,
M9's open questions are rank 2, never in `later`, and offered In parallel ahead of near work.

**Proposed resolution.** Add `open-question` for a milestone's file, carrying that milestone's id.

### AR-8 — The rank exception reads as rank 3 for the register row

**Where:** F-17 §2, line 237. "Both are rank 2, bar the register row that blocks the active milestone and what blocks
a feature's work first (3)." The table gives that register row rank 1. **Proposed resolution.** "…bar the register
row that blocks the active milestone (1) and what blocks a feature's work first (3)."

### AR-9 — Five wordings of the red state

**Where:** F-17 §2, lines 200, 210–212, 216, 234–237; Acceptance, line 870. The rule fixes "the checks, which stay red
until this is done"; rows say "red from then on", "the checks, red", "red until it is done"; Acceptance says "the
checks stay red until it is done"; status today prints "the checks, which stay red until it has a result" for a risk.
A fixture compares lines whole. **Proposed resolution.** One phrase, quoted once, and the rows point at it.

### AR-10 — The reopened clause has no verb

**Where:** F-17 §2, `open-decision` row, line 211. "the checks, once a milestone past the skeleton is active, or, for
one marked reopened, starts after that date". **Proposed resolution.** "…or, for one marked reopened, once such a
milestone that starts after that date is active", as D-064 says.

### AR-11 — "or parked" on first sync

**Where:** F-17 Known limitations, line 841. "until each item is fixed or parked (D-065)". D-065 says "until each item
is fixed", and only an open question can be parked. D-064's "counted on a real project before the merge" is not
carried for D-065's kinds. **Proposed resolution.** "fixed (D-065), or parked where it is a question".

### AR-12 — Whose Impact cell

**Where:** F-17 §2, line 250; Known limitations, line 837. "the PRD's risk table has a Resolves by column and the
Impact cell starts with the word" reads as the PRD table's cell. Status reads FRAME's (`r.impact` from FRAME's risks;
`docs/PRD.md` §8: "FRAME's Impact starts with `existential`"). **Proposed resolution.** "and FRAME's Impact cell".
