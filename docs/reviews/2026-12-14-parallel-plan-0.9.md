# Adversarial review — F-17 parallel plan 0.9

Reviewed: dev/features/parallel-plan.md @ af1be39c346bd569244bd686d7f3f861c15979f4
Version line: Version: 0.9 (2026-12-14)
Supersedes: docs/reviews/2026-10-23-parallel-plan-0.1.md
Supersedes: docs/reviews/2026-10-25-parallel-plan-0.2.md
Supersedes: docs/reviews/2026-10-26-parallel-plan-0.3.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.4.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.5.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.6.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.7.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.8.md
Review date: 2026-12-14
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document, and has no context from its author. F-17 has one ID and numbered
Contract sections, so each finding is located by `F-17 §n` (or the section name) and the line range at af1be39.

**Scope.** The 0.8 to 0.9 change (issue #772): §4's new row that closes an item issue, the owed-checks row's new
clause, the close row's new conditions, the "Which row" sentence, the four new Acceptance blocks, the two changed Known
limitations lines, the `Verified against:` line and the Changes line. The rest of the doc was read for contradictions
with that change only.

**What was read.** F-17 at af1be39, read as `git show`. The 0.7 and 0.8 reviews. The body of #772, with `gh`, as data.
Slipway's own `docs/product/FRAME.md` is the unfilled template, so there is no question to check F-17 against; it
serves epic #379. F2 prints no line for this doc.

**How the code claims were checked.** At af1be39, read with `git show` and `git grep`: `ci/status.mjs` (`next()`,
560–660, and the `owingIssues` set), `ci/checks/lib/github-lines.mjs` (`fromGitHub()`), `ci/checks/lib/github-state.mjs`
(how an item's `leaves`, `elsewhere` and `unplannable` are set), `marker()`, `moved()` and `owing()` in
`ci/checks/lib/milestones.mjs` and `check-lines.mjs`, and the #772 tests in `scripts/github-state.test.mjs`. The
working tree was clean and equal to af1be39. `node scripts/github-state.test.mjs`: 41 pass, 0 fail. Three states the
doc leaves open were run through that file's own stubbed `gh` and fixtures, from a copy outside the repository; their
Next lines are quoted below.

**What holds.** The new row's conditions are as built: no open leaf (`openLeaf.size`), an open, found item issue of
this repository, none of the open item issues owing a check (`owingIssues`: an owed or unreadable line, or a failed
run with no bug named), and the named issue not over 50 sub-issues, with no sub-issue in another repository and named by no open pull
request of the owner's (`closable`). An item with no sub-issues is its own leaf, so "Every sub-issue of it is closed"
is true whenever the row prints. The owed-checks clause matches `openOwed`. The order in "Which row" matches `next()`.
The close row's other-repository hold is built, and dropping `!moved(...)` from it in af1be39 changes nothing, since
`marker()` returns null for a moved item. Each new Acceptance block has a test that can go red. The Close row prints
only a number read from the milestone file and checked against GitHub's answer, so §7 holds. No security finding.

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
| AR-1 | When the close row or the Close row is held back, Next falls to the Clear row, which points an agent at lines that do not exist; Known limitations says the owner runs /close-milestone instead | S2 | owner | none | #787 |
| AR-2 | The owed-checks row passes over an open, closable item issue and ends "Then run /close-milestone", and no line names that issue | S3 | owner | none | #787 |
| AR-3 | The Close row does not say which issue it names when several qualify, and its limitation names branches but not a collaborator's linked pull request | S3 | author | none | #787 |
| AR-4 | The close row's "an item that moved aside" reads as one more case that holds the row, not the exception it is | S3 | author | none | #787 |
| AR-5 | §9's list of Next rows and its recorded-answer cases do not name the Close row or the other-repository hold | S3 | author | none | #787 |
| AR-6 | The new `Verified against:` line names a commit that holds none of the #772 code | S3 | author | none | |
| AR-7 | The Changes line ties "AR-2 of the 0.7 review" to the wrong clause | S3 | author | none | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — Held-back close rows fall to a Clear row that has nothing below it

**Where:** F-17 §4, lines 300–302 (the Clear, Close and close rows) and 308 ("Which row"); Known limitations, lines
732–733; Acceptance, lines 839–843.

The limitation says: "An item whose issue is in another repository is not read, so it holds the close row even once
that issue is closed … The owner runs `/close-milestone` by hand." Nothing tells the owner that. With every issue
closed and one live item marked `other/repo#7`, Next is
"Clear what holds M2's open issues. None is ready, and the lines below say what each waits on. Agent, one issue per
session." Needs attention is "- nothing". The Clear row sends an agent to lines that do not exist, and says nothing of
the item that actually holds the milestone.

The Close row's own exclusions end the same way. With item #11 open over closed sub-issues and the owner's draft pull
request saying `Part of #11`, Next is the same Clear line, and Needs attention is again "- nothing". A sub-issue in
another repository gives that line too. The Finish row would name the pull request, but Clear comes first.

The Acceptance blocks for these cases say only what Next is not ("does not say to run /close-milestone", "contains no
'Close #'"), so the tests pass while Next says this.

**Proposed resolution.** Give each held case a line that names what holds it. One way: an owed thing in Needs
attention, "(you) Check {id} item {k} by hand: its issue is in another repository, which status does not read", and the
same for an item issue an open pull request of yours names. A cheaper way: take the Clear row only when an open leaf
exists, so these cases reach Finish or a new line. Then make each Acceptance block say what Next is. Either changes
what status prints, so it is the owner's call and may be a follow-up issue rather than a 0.10.

### AR-2 — An open item issue is passed over without a word

**Where:** F-17 §4, line 303 (the owed-checks row's clause "an item with no check line is passed over …").

An item with no check line is passed over whether or not its own issue is open and closable. With #11 owing one check
and #16 open over closed sub-issues with no check line, Next is "Run the 1 owed check on #11. … Then run
/close-milestone once its gate is green. You or an agent." No line names #16. The next run, once the check is
recorded, gives "Close #16", so the state recovers. Meanwhile, the line tells the reader that the gate is the only
thing left. The test at `scripts/github-state.test.mjs` for this pair asserts only that no "Close #" is printed.

**Proposed resolution.** Pass over only items whose issue is closed or not read, or add the open item issues to the
sentence ("then close #16"). Or keep the behaviour and add one Known limitations line saying the owed-checks row names
no open item issue.

### AR-3 — Which issue the Close row names, and what it does not read

**Where:** F-17 §4, line 301; Known limitations, lines 734–735.

"The named issue has no sub-issue in another repository …" never says which issue is named when several qualify. The
code takes the first in Contents order (`live.map(...).find(...)`).

The limitation says the row "reads no branch". It also reads no pull request but the owner's. Linked pull requests
are counted only for leaves (`linked`), and an item with sub-issues is not a leaf. So a collaborator's open pull
request that closes #11 does not stop "Close #11".

**Proposed resolution.** Add "the first such item in Contents order" to the row, and "nor a pull request of anyone
else's" to the limitation.

### AR-4 — "an item that moved aside"

**Where:** F-17 §4, line 302 (the close row).

"no sub-issue or item issue in another repository, an item that moved aside". Read as written, the trailing phrase
lists a third thing that holds the row. The code and the test say the opposite: a moved item never holds it. The row
also does not mention that an item over 50 sub-issues holds it (`!i.unplannable` in `allDone`).

**Proposed resolution.** "… and no sub-issue or item issue in another repository, bar an item moved to another
milestone, and no item over 50 sub-issues".

### AR-5 — §9 does not ask for 0.9

**Where:** F-17 §9, lines 584–585 (the "Next rows (#541)" bullet) and 577–579.

§9's list of recorded-answer cases names the Wait, Finish and Clear rows. It does not name the Close row, the
owed-checks clause or the other-repository hold, all of which have tests in `scripts/github-state.test.mjs`. The 0.8
review's AR-6 raised the same gap for the Wait and Clear rows.

**Proposed resolution.** Add one bullet: "an item issue open over closed sub-issues: named for closing, or its owed
checks named, never both; an item in another repository holds the close row until it moves."

### AR-6 — The `Verified against:` sha

**Where:** F-17 Contract, lines 105–106.

"Verified against: 58cdccb 2026-12-14 — 0.9's code claims, read in `ci/status.mjs`, `ci/checks/lib/github-lines.mjs`
and `github-state.mjs`." 58cdccb is the merge of #785, before this branch. `git grep -F closable 58cdccb -- ci/` finds
nothing. There the Close row, the owed-checks clause and the other-repository hold do not exist, so 0.9's claims are
false at that commit. The 0.8 review's AR-8 found the same pattern.

**Proposed resolution.** Name this branch's code commit (c090107 with af1be39's one-line change), or add "bar §4's #772
rows, built in this change".

### AR-7 — The Changes line's attribution

**Where:** F-17 Changes, lines 1025–1027.

"an item issue in another repository holds the close row; §4's close row says each item's own issue is closed, as #767
built it (AR-2 of the 0.7 review)." The 0.7 review's AR-2 is the other-repository hold. "Each item's own issue is
closed" is the 0.8 review's AR-2. As punctuated, the reference attaches to the second.

**Proposed resolution.** "an item issue in another repository holds the close row (AR-2 of the 0.7 review); §4's close
row says each item's own issue is closed, as #767 built it (AR-2 of the 0.8 review)."
