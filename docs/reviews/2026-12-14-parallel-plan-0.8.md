# Adversarial review — F-17 parallel plan 0.8

Reviewed: dev/features/parallel-plan.md @ 6043360e0000ee84c36bb4df08dfb7c922433b40
Version line: Version: 0.8 (2026-12-14)
Supersedes: docs/reviews/2026-10-23-parallel-plan-0.1.md
Supersedes: docs/reviews/2026-10-25-parallel-plan-0.2.md
Supersedes: docs/reviews/2026-10-26-parallel-plan-0.3.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.4.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.5.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.6.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.7.md
Review date: 2026-12-14
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document, and has no context from its author. F-17 has one ID and numbered
Contract sections, so each finding is located by `F-17 §n` (or the section name) and the line range at 6043360. This is
the only review round of #771.

**Scope.** The 0.7 to 0.8 change (`git diff origin/main..HEAD -- dev/features/parallel-plan.md`) and whether that text
matches the code built in `ci/`, this branch's `ci/status.mjs` included. The one behaviour change in the branch is the
Wait and Clear rows.

**What was read.** F-17 at 6043360. `decisions.md` D-050. The 0.7 review. The bodies of #771 and #772, and the titles
of #781 and #784, with `gh`, as data. Slipway's own `docs/product/FRAME.md` is the unfilled template, so there is no
question to check F-17 against; it serves epic #379. F2 prints no line for this doc.

**How the code claims were checked.** In a working tree with no change to the target or to `ci/`, at 6043360:
`ci/status.mjs` (40–60, 380–797), `ci/checks/lib/github-lines.mjs`, `github-state.mjs`, `plan.mjs`, `owed.mjs`,
`next-form.mjs`, `steps.mjs`, `ci/work-order.mjs` (`realGh()`), `ci/checks/meta/i1-issue-shape.mjs`, `touches()` in
`ci/checks/lib/issue-body.mjs`, and the tests in `scripts/github-state.test.mjs` that the findings name.
`node scripts/github-state.test.mjs`: 38 pass, 0 fail.

**What holds.** The Wait and Clear rows pass `[]` for their files, and the Wait row passes `nobody`, which
`ownerBusy()` reads as free (`ci/status.mjs:627`, `:635`, `:636`; `owed.mjs`). Two new tests hold that file-writing
work is offered beside them. From the 0.7 review: the 4,900 ms wording (AR-3), the local-branch read outside the budget
(AR-4), the second example line (AR-7), the `odd-id` row and the `shape`, `item-not-found` and `lesson` cells (AR-8),
and the Fit's line range and counts (AR-9) now match the code. The caps paragraph's two new causes and the query's
`nodes { number body repository }` match `github-state.mjs`. §9's new sentinel entry is held by the test at
`scripts/github-state.test.mjs:168`–`186`. The Threat model's "never narrow a hold below the changed paths" matches
`prOf()`. The I1 exception in Known limitations matches `touchesOf()` and I1. No security finding.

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
| AR-1 | The Wait row prints "You." while its who is `nobody`, so In parallel can list a "(you)" item beside it | S2 | owner | none | |
| AR-2 | The close row omits that each item's own issue must be closed; as built that state gives the Clear row | S2 | author | none | #772 |
| AR-3 | §5's all-or-nothing paragraph now says both that a `b{k}` alias is kept and that any other `NOT_FOUND` fails | S3 | author | none | #786 |
| AR-4 | What an open pull request holds, and what the read keeps of a body, are stated too narrowly in three places | S3 | author | none | #786 |
| AR-5 | "The Clear row writes no file" is asserted; clearing an outside blocker writes files the plan cannot see | S3 | owner | none | |
| AR-6 | Acceptance and §9 do not ask for what 0.8 and #774 changed | S3 | author | none | #786 |
| AR-7 | §2's table and §5's quoted lines still differ from the code in a few words | S3 | author | none | #786 |
| AR-8 | The new `Verified against:` line names a commit that does not hold the Wait and Clear code | S3 | author | none | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — The Wait row says "You." and the plan treats nobody as busy

**Where:** F-17 §4, line 296 (the Wait row); §1, "Who and the person rule", lines 170–173.

The row reads: "`Wait for the open work on {id}. … You.` | nobody: waiting takes none of the owner's time (#771)".
The code does both (`ci/status.mjs:635`). The printed Next line ends "You.", and the plan is then free to take one of
the owner's things. The new test asserts exactly that pair: the Wait line, and `(you) Open question:` in In parallel.
A reader sees two things marked as theirs, against §1: "Status never offers two of the owner's things at once, the main
step included (the owner, Q1)."

The likely reason the words stayed is that the Next form needs a last sentence starting `You`, `Yours`, `Agent` or
`A fresh session` (`next-form.mjs`, `WHO`), so no sentence can say nobody. The doc does not say that.

**Proposed resolution.** The owner chooses. Either say in the row why the sentence and the who differ ("`You.` is the
form's who, the person to watch; the person rule reads `nobody`"), or change the last words of the row to something
that does not claim the owner's time, which changes the form in F-16 and the code.

### AR-2 — The close row is wrong about an open item issue

**Where:** F-17 §4, line 298 (the close row) and line 297 (the Clear row).

"every leaf done or dropped, and no sub-issue in another repository (online)" gives `Run /close-milestone`. The code
also requires each item's own issue to be found, not open and not over the sub-issue cap (`github-lines.mjs:201`).
With every sub-issue closed and the item's issue open, status prints the Clear row, and
`scripts/github-state.test.mjs:398`–`407` asserts that (#767). The Clear row's words then say "the lines below say what
each waits on", and no line may name that issue.

#772's Acceptance already carries both: the row's wording and the behaviour. 0.8 edited this row and left the clause
out, and Known limitations says nothing of the case.

**Proposed resolution.** Nothing new to file. In this version, either add "each item's own issue is closed" to the row,
or decline it in one line that names #772.

### AR-3 — The `NOT_FOUND` exception contradicts itself

**Where:** F-17 §5, "All or nothing", lines 349–357.

The paragraph defines the one answer that is not a failure as errors naming "an item-issue alias of call 1 or a `p{n}`
alias of call 2", ends "Any other error, beside it or alone, a `NOT_FOUND` on any other path … fails the read", and in
between, new in 0.8, says "a `b{k}` blob alias of call 3 answered `NOT_FOUND` and `null` is kept too". A `b{k}` alias
is on another path. The new sentence matches `notFoundOnly()` in `ci/work-order.mjs:46`–`49`; the two around it do not.

**Proposed resolution.** Write one rule, as built: every error is a `NOT_FOUND` whose path is `["repository", alias]`
and whose alias the answer gives as `null`; then say which aliases are expected to answer that way.

### AR-4 — What is held and what is kept, stated short

**Where:** F-17 §5, lines 444–450; Known limitations, lines 725–727.

- "what it holds (its changed paths and the `Touches:` entries of the issues it closes, unknown when one has none
  readable)". `prOf()` also makes it unknown when the changed paths are unknown, or when a closing issue was not read
  (past 20). A closing issue in another repository adds nothing to it.
- "Nothing else of a body than those numbers and a closing issue's `Touches:` entries, and nothing of a title, a label,
  a branch name or a check, reaches status." The read also keeps each leaf's `Touches:` entries and the leaves' and
  items' `Blocked by:` numbers, all from bodies (`readGitHub()`), as the Threat model says.
- Known limitations lists two causes of "holds every file" and the cure "adding a `Touches:` line to the issue frees
  the rest". More than 100 changed files, or one changed path outside the safe pattern, also holds every file, and no
  `Touches:` line frees it. 0.8 adds those causes to the caps paragraph only.

**Proposed resolution.** "unknown when its paths are, when a closing issue was not read, or when one has no readable
`Touches:`". "Nothing else of a pull request's or a closing issue's body …, and of a leaf's or item's body only the
`Touches:` entries and `Blocked by:` numbers". Add the two path causes to the limitation.

### AR-5 — Clearing can write files nobody sees

**Where:** F-17 §4, line 297 (the Clear row), files "none"; §2, "Work in progress".

The Clear row is an agent step: "Clear what holds {id}'s open issues." One thing that holds a leaf is an open
`Blocked by:` issue outside the milestone. Clearing that means building it, with files nobody knows. Work in progress
holds only the owner's pull requests and claimed leaves (`github-lines.mjs:150`–`156`), so until that build has a pull
request, the picks offered beside Clear are tested against nothing of it. Before 0.8 the unknown files refused every
file-writing pick. #771 states "Neither row writes a file … Clear is reading what holds each issue" as its premise, and
the doc records the result without the reason. The exposure is small: with no ready leaf, the picks are owed things,
mostly doc files.

**Proposed resolution.** Keep the behaviour and add one Known limitations line: the Clear row is taken as reading what
holds each issue; building an outside blocker counts as work in progress only once it has a pull request.

### AR-6 — 0.8's changes have no Acceptance line

**Where:** Acceptance, lines 846–855; §9, lines 580–581; Acceptance's sentinel block.

The Wait and Clear blocks say only which Next line prints. None says that the step writes no file, that a file-writing
item is listed beside it, or that waiting leaves the owner free, and §9's "Next rows" bullet says none of it either.
Two tests in `scripts/github-state.test.mjs` hold it, so it can go red; the doc does not ask for it. §9's sentinel list
gained a closing issue's title, body and `Touches:` line, and the Acceptance sentinel block did not. Neither asks for
#774's hold (a closing issue's `Touches:` added to the changed paths), which is built and tested.

**Proposed resolution.** Add "and a file-writing item it owes is listed in In parallel" to the Wait and Clear blocks,
and the closing issue to the sentinel block. Acceptance edits move `Version:`, so either do it before this pull request
merges or decline it in one line.

### AR-7 — Small words in §2 and §5

**Where:** F-17 §2, lines 195 and 204; §5, the quoted lines at 372–374 and 432–433.

- The table's `unplannable` row group says `you`. §5's own quoted line says `(you or an agent)`, and the code overrides
  the kind's `you` with it (`github-lines.mjs`, the `unplannable` thing).
- `open-decision` says "nothing status reads"; `KINDS` says "nothing status tracks".
- The quoted `github-unread` and `review-unchecked` lines say "It blocks nothing."; the code prints "It blocks nothing
  status tracks."

**Proposed resolution.** Copy the words from `KINDS` and give `unplannable` its own cell.

### AR-8 — The `Verified against:` sha

**Where:** F-17 Contract, lines 105–106.

"Verified against: 745d614 2026-12-14 — 0.8's code claims, read in `ci/status.mjs` …". 745d614 is `main`. There the
Wait and Clear rows pass `null` files and the Wait row passes `you`, so the two claims 0.8 is named for are false at
that commit. Someone who re-reads the code at that sha finds the doc wrong.

**Proposed resolution.** Add "bar §4's Wait and Clear rows, built in this change (`ci/status.mjs`)". The line's sha and
date move no `Version:`, but this added clause sits in the Contract: keep it on the `Verified against:` line.
