# Adversarial review — F-17 parallel plan 0.10

Reviewed: dev/features/parallel-plan.md @ 8e2557ccdd37310470ebffedd2d11bfe78fac044
Version line: Version: 0.10 (2026-12-15)
Supersedes: docs/reviews/2026-10-23-parallel-plan-0.1.md
Supersedes: docs/reviews/2026-10-25-parallel-plan-0.2.md
Supersedes: docs/reviews/2026-10-26-parallel-plan-0.3.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.4.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.5.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.6.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.7.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.8.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.9.md
Review date: 2026-12-15
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document, and has no context from its author. F-17 has one ID and numbered
Contract sections, so each finding is located by `F-17 §n` (or the section name) and the line range at 8e2557c.

**Scope.** One round, the 0.9 to 0.10 change (issue #612): the `backstop` column on §2's table and the two paragraphs
after it (backstop, `blocks.milestone`); §3's `plan()` signature, its `milestones` input and "Later milestones fold";
§4's fold line in the example block and the paragraph after In parallel; the three new Acceptance blocks; the changed
Verify comment; the new `Verified against:` line; the Changes line. The rest of the doc was read for contradictions
with that change only.

**What was read.** F-17 at 8e2557c, read as `git show`. The 0.9 review. The 2026-12-15 line under D-050 in
`decisions.md`. Slipway's own `docs/product/FRAME.md` is the unfilled template, so there is no question to check F-17
against; it serves epic #379. F2 prints no line for this doc.

**How the code claims were checked.** At 8e2557c, read with `git show` and `git grep`: `ci/checks/lib/plan.mjs`
(`near()`, `laterThan`, `plan()`), `ci/checks/lib/owed.mjs` (`KINDS` and each `backstop`, `thing()`'s `milestone`),
`ci/status.mjs` (where `design`, `existential`, `risk-test` and `register` set `milestone`, and the fold line),
`ci/checks/meta/k1-frame.mjs` (`parked/deadline`), `ci/checks/meta/ms1-milestones.mjs` (its finding codes), and
`designBefore`'s rule as status's comment states it. Every check code the backstop column names was searched for in
`ci/checks`. The working tree was clean and equal to 8e2557c. `node scripts/plan.test.mjs`: 35 pass, 0 fail.
`node ci/checks/meta/s1-status.mjs ci/fixtures/status`: PASS, 103 fixtures.

**What holds.** `near()` is as §3 and §4 define it: the active milestone and the next after it that is neither closed
nor killed, or with none active the first shaping one and the next; ids sort by `compareMilestones`, so M1.1 sits
between M1 and M2. `laterThan` folds a thing only when every id it names is held by shaping milestones alone, none
near; an id no file has, or a closed or killed one, is listed in full, as §3 says. A thing waiting on a folded thing
still waits, since `clear()` reads every key, the folded ones included. The fold line's wording, its `1 item` and
`a later milestone` forms, its id order and its taking the place of `nothing` match status. The four kinds §2 names
set `milestone` where §2 says: `design` its own milestone, `existential` the first bet, `risk-test` the shaping
milestones it holds only while no milestone past the skeleton is underway, `register` its Blocks cell. Each new
Acceptance block about the fold has a fixture (`attention-folded`, `attention-unfolded`) that can go red. The fold
adds nothing to what status prints but a count and ids `milestoneId()` returns, so §4's output rules hold. No security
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
| AR-1 | A missing design item is folded until the milestone before its own goes active, when the only places left to add it are the active milestone or a new inserted one | S2 | owner | none | declined |
| AR-2 | §10 does not say the page passes `milestones` to `plan()`; without it nothing folds there, and the page and status can name different picks | S2 | author | Build map step 5 | #786 |
| AR-3 | The new Acceptance block on backstops cannot fail on a wrong backstop: its test accepts any string shaped like a check code | S2 | author | none | #612 |
| AR-4 | The owed-checks row's backstop names MS1 `checks/failed`, which MS1 does not report; and `checks/unreadable` is not limited to a closed milestone | S3 | author | none | #612 (owed.mjs), #786 (§2) |
| AR-5 | The new `Verified against:` line names d23f9b0, which holds none of the code it says was read (second round running) | S3 | author | none | #786 |
| AR-6 | Lines outside the change still say Needs attention has one exception, and §8 does not name D-050's 2026-12-15 line; near is defined three times | S3 | author | none | #786 |
| AR-7 | Verify and §9 do not name the two new status fixtures, and the plan.test line lost its `(step 1)` | S3 | author | none | #786 |
| AR-8 | A parked question now names the milestone it is due by, yet `parked` carries no `blocks.milestone`, so it never folds | S3 | owner | none | #786 |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — A missing design item is folded past the point where it can still go in a milestone of its own

**Declined (2026-12-15, #612).** The design line offers the milestone's own item 1 as well as an earlier milestone:
"add one to an earlier milestone, or as its item 1", and `designBefore` (`ci/checks/lib/design.mjs`) counts the
target's own first design item before it looks at any earlier milestone. A folded M3 design item can still go in as
M3's item 1 while M3 shapes, so it is not left without a place.

**Where:** F-17 §2, "The milestone a thing blocks" (lines 220–223), and §3, "Later milestones fold" (lines 280–287).

§2 gives a `design` thing its own milestone: "`design` its milestone". §3 justifies the window with "A milestone's
activation is a deadline, so what it needs shows before it goes active". That holds for the Gate's accessibility line,
which is written in the milestone itself. It does not hold for the design item. Status's own line says the item
belongs elsewhere: "{id} has no design item before it: add one to an earlier milestone", and `designBefore` counts an
item only in an earlier milestone. Take the new Acceptance's own plan: M1 active, M2 shaping, M3 shaping with no design
item. M3's lines fold. They show only once M2 goes active (the second new block: "with M1 closed and M2 active, both
M3 lines are listed in full"). By then M1 is closed and M2 is active, so the item can go only into the active
milestone's Contents, which the one-active-milestone rule keeps closed to new work, or into an inserted M2.1. Before
0.10 the line showed while M2 was still shaping, where the item could be added at no cost.

**Proposed resolution.** Give the `design:…:item` thing the milestone *before* the one it designs for (the latest
earlier milestone that is not closed or killed), or never fold the item line and fold only the Gate line. Add an
Acceptance block: M1 active, M2 shaping, M3 shaping with no design item, and M3's item line is listed.

### AR-2 — The page's call to `plan()` is not given `milestones`

**Where:** F-17 §3, the `plan()` signature and its inputs (lines 241–248); §10, "Next" (lines 660–662); D-050's "One
plan, shared".

§3 adds `milestones: every milestone's { id, status }` as an input, and `plan()` defaults it to `[]`. With `[]`,
`near()` is empty and `laterThan` folds nothing. §10 says only "The page's Next shows `plan()`'s main step and picks,
in its order". It does not say the page passes `milestones`. A page that calls `plan()` as §10 reads today would offer
as a pick a rank-2 thing status folds, for example M3's design lines, and the two would name different work. That
breaks "the same main step and picks, in the same order", which `scripts/plan-shared.test.mjs` holds only for the
fixture it runs.

**Proposed resolution.** In §10, say the page passes every milestone's id and status, as status does, and renders
`later` as status's one fold line (or says why not). Make `plan-shared.test.mjs`'s fixture hold a folded thing.
Consider making `milestones` required, so a caller that forgets it fails instead of folding nothing.

### AR-3 — The backstop Acceptance block cannot fail on a wrong backstop

**Where:** F-17 Acceptance, "Given each kind in KINDS" (lines 801–802); Verify, the `plan.test.mjs` line (line 935).

The block reads "Then it has a backstop: a check, none needed and why, or #791". Its test matches each `backstop`
against `none needed: \S`, `follow-up: #791`, or `[A-Z]+\d+ [a-z-]+/[a-z-]+`. Any string shaped like a check code
passes, whether or not that check reports that code; any non-blank word passes as the reason. AR-4 is one such
backstop that passes today. The backstop column's purpose is to say what goes red while a kind is open, and nothing
tests that it would.

**Proposed resolution.** Have the test read each named check's file and require the code to appear there (as this
review's `git grep` did), or keep the codes as data each check exports. Write the block as "a check that reports the
named code".

### AR-4 — `checks/failed` is not an MS1 code

**Where:** F-17 §2, the `owed-check`, `failed-check`, `unreadable-check` row's backstop (line 206).

The row says "MS1 `checks/owed`, `checks/failed`, `checks/unreadable` on a closed milestone". MS1 reports
`checks/owed` and `checks/unreadable`. A `Ran: … fail` line with no bug named is reported under `checks/owed`, not a
code of its own; `checks/failed` is not in `ci/checks/meta/ms1-milestones.mjs`. MS1's `checks/unreadable` fires "in any
milestone, a shaping one included", not only a closed one.

**Proposed resolution.** Write "MS1 `checks/owed` (an owed line, or a failed run with no bug named) on a closed
milestone; `checks/unreadable` on any milestone", here and in `KINDS`.

### AR-5 — The new `Verified against:` names a commit without the code it describes

**Where:** F-17 Contract, the first `Verified against:` line (lines 105–106).

"Verified against: d23f9b0 2026-12-15 — 0.10's code claims, read in `ci/status.mjs`, `ci/checks/lib/owed.mjs`,
`plan.mjs` and `ci/checks/meta/k1-frame.mjs`." At d23f9b0, `plan.mjs` has no `near()` and no `later`, `owed.mjs` has no
`backstop`, and `k1-frame.mjs` has no `parked/deadline`. The code is in 450775e4 and 58b64d26 on this branch. A reader
re-verifying at d23f9b0 would find every 0.10 claim false. The 0.9 review raised the same point (its AR-6).

**Proposed resolution.** Name the commit that holds the code (58b64d26, or the merge commit once it lands). Since this
is the second round in a row, consider a rule: a `Verified against:` sha must contain each path and symbol the line names.

### AR-6 — Unchanged lines contradict the fold, and near is written three times

**Where:** F-17 §4, "Needs attention keeps today's kind order … bar one case (#671)" (line 353); Known limitations,
"Needs attention keeps today's kind order, bar a review owed again (§4)" (line 751); Out of scope, "Ranking Needs
attention, bar a review owed again (§4)" (line 993); Open questions Q2, "the rest stay in Needs attention marked
startable" (lines 1004–1005); §8 (lines 550–552); §3 line 280, §4 lines 316–317.

D-050's new line calls the fold "the second exception to 'ranking Needs attention'". The doc still names one exception
in three places. Q2 still records that every startable thing not taken stays in Needs attention, but a folded rank-2
thing no longer does. §8 lists D-050's later dated line and its three rules, not the 2026-12-15 one. Near is defined in
§3, again in §4 and again in D-050, in slightly different words ("in id order" appears only in §3).

**Proposed resolution.** Name the fold beside #671 in lines 353, 751 and 993; add "or folded (§3)" to Q2's answer or a
dated note under it; add the 2026-12-15 line to §8. Define near once, in §3, and have §4 point to it.

### AR-7 — Verify and §9 do not name the fold's fixtures

**Where:** F-17 Verify (lines 935–936); §9, Status fixtures (lines 556–570).

The new fold Acceptance blocks are held by `ci/fixtures/status/attention-folded` and `attention-unfolded`. §9's
fixture table does not list them, and the S1 Verify line still says "the five new ones included". The `plan.test.mjs`
line's new comment dropped its `(step 1)`, which every other line carries.

**Proposed resolution.** Add both fixtures to §9's table with what they hold and expect, say "the five new ones and
#612's two" on the S1 line, and restore `(step 1)`.

### AR-8 — A parked question's due milestone does not take part in the fold

**Where:** F-17 §2, "The milestone a thing blocks" (lines 220–223); the `parked` row (line 207).

#612 also made K1 require a parked question to name the milestone it is answered by (`by M<n>`), and the `parked`
row's backstop is that check. §2 lists the four kinds that carry `blocks.milestone`, and `parked` is not one of them.
A question parked "by M5" is listed in full while M5's design lines fold into one count. That may be intended, since a
parked line asks nothing now, but the doc does not say so.

**Proposed resolution.** Either give `parked` its `by` milestone so it folds with the rest, or add a sentence to §2
saying why a parked line is always listed.
