# Adversarial review — F-17 parallel plan 0.15

Reviewed: dev/features/parallel-plan.md @ 949d97c660becadaa82f0481c62ebc053eca935c
Version line: Version: 0.15 (2026-12-22)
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
Supersedes: docs/reviews/2026-12-21-parallel-plan-0.13.md
Supersedes: docs/reviews/2026-12-22-parallel-plan-0.14.md
Review date: 2026-12-22
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document, and has no context from its author. F-17 has one ID and numbered
Contract sections, so each finding is located by `F-17 §n` (or the section name) and the line range at 949d97c6.

**Scope.** The whole document, with most care on what changed since main (`git diff be84d0ea 949d97c6`): the
`item-held` texts about another repository in §4, §9's #796 clause and four Acceptance cases.

**What was read.** F-17 at 949d97c6 in full, D-050, D-065, the 0.14 review, issues #796 and #827,
`.claude/skills/close-milestone/SKILL.md`, `process/intake.md` → Deferred check, `fromGitHub()` in
`ci/checks/lib/github-lines.mjs`, `next()` and the check rows in `ci/status.mjs`, and the #772, #787 and #796 tests.
The other earlier reviews were not re-read. Slipway's own frame and invariants are unfilled templates, so there is no
question or invariant to check F-17 against. Of the lessons, only the names were read. F2 names no problem with F-17.

**What was run.** `node --test scripts/github-state.test.mjs`: 52 pass. A throwaway copy of that file, since deleted,
printed status's lines for six roots the tests do not hold; the findings quote it as "the run".

**What holds.** The new sentence, "Once every item of {id} is done and {id}'s gate is green, run /close-milestone by
hand.", is true beside every Next row that can appear with it: an unstarted item, the owed checks, the Close row, the
Clear row and the ended appetite. The ready-leaf, Finish, Wait and GitHub-not-read rows cannot appear with it. The three §4
texts match the code word for word. No S0 or S1 finding, and no security finding.

**The 0.14 review's findings.**

| 0.14 finding | Now |
|---|---|
| AR-1, the condition was too weak | settled: the sentence waits on every item and on the gate |
| AR-2, `/close-milestone` does not know the lines | carried by #827, and in Known limitations |
| AR-3, the backstop's reason | carried by #827, and in Known limitations |
| AR-4, the Acceptance cases | settled but for the last case's Given, AR-2 below |
| AR-5, `Verified against:` | settled: it says the wording is new in the pull request |
| AR-6, which text wins | carried by #827, and in Known limitations |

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
| AR-1 | An item in another repository that owes a check gets two lines that contradict each other: keep its issue open until the check has run, and close it now (older than 0.14) | S2 | author | none | #827 |
| AR-2 | The last new Acceptance case promises a line for an item issue that §4 says gets none: one that owes a check, or has over 50 sub-issues | S3 | author | none | #827 |
| AR-3 | An item issue that owes a check and has a sub-issue in another repository: Next ends "Then run /close-milestone" and no line names the sub-issue (older than 0.14) | S3 | author | none | #827 |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — "Close it there" beside an owed check on the same item

**Where:** F-17 §4, "What holds the close row, in words", line 390; `fromGitHub()`'s `away` lines in
`ci/checks/lib/github-lines.mjs`. Older than 0.14: 0.11 wrote "Close it there".

In the run, every issue here is closed and item 4, in another repository, has one `Owed:` line. Needs attention prints:

- "An item's issue stays open until then; reopen it if it was closed." (the owed checks' header)
- "(you or an agent) other repo · item 4 · 1 owed."
- "(you) Check item 4 of M2: … Close it there if it is still open. … It can start now, after the steps above."

The first and the last give opposite orders about one issue. The new last sentence does not help: it governs
`/close-milestone`, not the closing of the issue. For an issue in this repository §4 avoids this twice: one that owes
a check "keeps the owed-check line: neither gets a second", and the plain line adds "do it once the owed checks have
run". The code applies neither to `away`, and §4 does not say whether its rule covers an item in another repository.

**Proposed resolution.** Give such an item only its owed-check line, as an item issue here: status passes `away`
without the items that owe a check, and §4 says "an item, in either repository, that owes a check". Its `item-held`
line comes back once the check has passed. This edits the Contract, and Acceptance's cases need "that owes no check".
To leave the version alone, add it to #827 and to Known limitations instead.

### AR-2 — The last new Acceptance case is false for two kinds of item issue

**Where:** F-17 Acceptance, lines 1005–1009, and the older case at lines 987–992.

"Given no open leaf, a live item in another repository, and an item issue, open or closed, with a sub-issue in another
repository … Then each has one `item-held` line". §4 says an item issue with more than 50 sub-issues, or one that owes a
check, gets none. In the run, #11 with such a sub-issue gets no `item-held` line when it owes a check, open or closed,
nor when it has 51 sub-issues. The 0.14 review's AR-4 found the same gap in the first new case, and 0.15 bounded only
that one. The code follows §4, so only the case is wrong.

**Proposed resolution.** Add to the Given: "with at most 50 sub-issues and no check owed". The older case takes the same
words. This edits Acceptance.

### AR-3 — A sub-issue in another repository goes unnamed while its item owes a check

**Where:** F-17 §4, line 390 ("so the list is whole when another row leads"); Known limitations, the owed-check row.
Older than 0.14 (#787).

In the run, #11 is open, owes one check and has a sub-issue in another repository. Next ends "Then run
/close-milestone once its gate is green", and nothing printed says #11 has a sub-issue elsewhere. The line appears only
once the check has passed and status runs again, so an owner who follows Next straight through never sees it. Known
limitations covers this row only where "another item's issue is open or in another repository", and says a line names
each. Here the item is the same one, and no line does.

**Proposed resolution.** One sentence in Known limitations: an item issue that owes a check has its sub-issue in
another repository named only once the check has passed. That edits no Contract, Acceptance or Verify.
