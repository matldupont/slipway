# Adversarial review — F-17 parallel plan 0.14

Reviewed: dev/features/parallel-plan.md @ ce4c806ec4ea33d8725d1fd43f17122f326516b2
Version line: Version: 0.14 (2026-12-22)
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
Review date: 2026-12-22
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document, and has no context from its author. F-17 has one ID and numbered
Contract sections, so each finding is located by `F-17 §n` (or the section name) and the line range at ce4c806e.

**Scope.** The whole document, with most care on what 0.14 changed (`git diff be84d0ea ce4c806e`): the three
`item-held` texts about another repository in §4, §9's #796 clause, four Acceptance cases and one `Verified against:`
line.

**What was read.** F-17 at ce4c806e in full, D-065, the 0.13 review, the registers of the 0.10 to 0.12 reviews,
`.claude/skills/close-milestone/SKILL.md`, `fromGitHub()` in `ci/checks/lib/github-lines.mjs`, its callers in
`ci/status.mjs`, `KINDS['item-held']` in `ci/checks/lib/owed.mjs` and the backstop test in `scripts/plan.test.mjs`.
Slipway's own `docs/product/FRAME.md` is the unfilled template and `docs/domain-invariants.md` has no rows, so there
is no question or invariant to check F-17 against. Of the lessons, only the list of names was read. F2 passes.

**What was run.** `node --test scripts/github-state.test.mjs`: 51 pass. A throwaway copy of that test file, since
deleted, printed status's lines for seven roots the tests do not hold; the findings quote it as "the run".

**What holds.** The three §4 texts match the code word for word, the closed-issue form included. The two kinds of line
say `/close-milestone` in one sentence. The first three new Acceptance cases match what the #787 tests assert. No S0 or
S1 finding, and no security finding.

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
| AR-1 | "Once every issue of {id} is closed, run /close-milestone by hand" is wrong advice when an item is unstarted or a check is owed, and it prints in both cases | S2 | author | none | #796 |
| AR-2 | `/close-milestone` does not know these lines: it says to settle every line about this milestone closing, which these never allow, and it never looks at the other repository's issue | S2 | author | none | #827 |
| AR-3 | `item-held`'s backstop says none is needed because status reads it from GitHub; §4 now says status never sees that close (older than 0.14) | S2 | owner | none | #827 |
| AR-4 | The new Acceptance cases: one contradicts another, one is false of the printed line and can pass on no line, and "if it is still open" is held by none | S3 | author | none | #796 |
| AR-5 | The new `Verified against:` names be84d0ea, which holds the old wording | S3 | author | none | #796 |
| AR-6 | An item with a sub-issue in another repository and an open pull request of yours matches two texts in §4; the one printed says to close the issue and never names the pull request (older than 0.14) | S3 | author | none | #827 |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — The new sentence leaves out unstarted items and owed checks

**Where:** F-17 §4, "What holds the close row, in words", line 389; Acceptance, lines 1000–1002.

"Once every issue of {id} is closed, run /close-milestone by hand." The same paragraph prints the line "whatever row
Next is". Two of those rows make the condition too weak:

- **An unstarted item.** It has no issue yet, so every issue can be closed while a slice is not built. In the run, M2
  with every issue closed, item 4 in another repository and item 5 unstarted gives Next "Start item 5 of M2 …" and,
  below it, "Once every issue of M2 is closed, run /close-milestone by hand."
- **An owed check on a closed item issue.** In the run, #11 closed with one owed check gives the owed-check line and
  the same sentence. MS1 `checks/owed` fails a milestone closed in that state, and `/close-milestone` §2 calls it a
  gate line without evidence.

§4's other rows carry the missing half: the owed-checks row and the "GitHub not read" row both say "run
/close-milestone once its gate is green". The row that says "Every issue of it is closed" comes only after shaping. The
sentence is addressed to a person acting without status's help, so it is the one that most needs the full condition.
The old text was weaker still; 0.14 set out to say how the milestone closes, and Acceptance now pins this wording.

**Proposed resolution.** One sentence true in every case, for example: "Once every item of {id} is done and its gate is
green, run /close-milestone by hand." It changes §4's three texts, the last Acceptance case, the code and its tests.

### AR-2 — The skill the line sends the owner to does not know the line

**Where:** F-17 §4, line 389; `.claude/skills/close-milestone/SKILL.md` §2, lines 49–51, and §4 step 3, lines 118–134.

§4 now says "Status never sees a close in another repository, so these lines stay after it". Each one ends "It blocks
the active milestone closing." The skill says: "Closing also fails what `pnpm status` lists as due "once a milestone
closes" or as this milestone closing … settle each of those lines in this pull request." An agent that follows the
skill reads a line that blocks this close, cannot clear it, and stops, or edits the item's marker to make it go away.
No check fails on it, so the skill's sentence is also untrue of it.

The other half is missing too. The skill reads issues only in `{repo}`, and says nothing of an item or sub-issue in
another repository (`git grep` for "another repository" in it finds nothing). The condition "every issue is closed" is
therefore checked by nobody: not by status, which does not read it, not by the skill, and not by MS1, which reads
files. A milestone can close over work still open elsewhere, with every check green.

**Proposed resolution.** One sentence in the skill's §2: an `item-held` line about another repository stays after the
close; look at that issue, or ask the owner whether it is closed, say what was found, and go on when it is. The skill
is an owner-only file. F-17 needs no edit for it, though §4 could point there.

### AR-3 — The backstop's reason is false for the lines about another repository

**Where:** F-17 §2, `item-held` row, line 229; `KINDS['item-held']` in `ci/checks/lib/owed.mjs`; Acceptance, lines
874–875. Older than 0.14 (0.11 wrote it, before 0.14 stated the opposite in §4).

The cell says "none needed: status reads it from the milestone file and GitHub on every online run". §4 says of two of
the four cases that status "does not read" the other repository and "never sees a close" there. The marker is read; the
thing that would settle it is not. D-065 gave `item-not-found` the owner's no on the same reason, on a card. For
`item-held` nobody was asked, and here the reason does not hold. The test that guards backstops accepts any text after
"none needed:", so it cannot catch this.

**Proposed resolution.** Say what is true: "none needed: status names it on every online run; whether an issue in
another repository is closed is the owner's to check at the close". If the owner should choose that no check holds it,
record the no as D-065 does. The cell and `KINDS` change together.

### AR-4 — The new Acceptance cases do not fit each other or the printed line

**Where:** F-17 Acceptance, lines 988–1002.

- Case 1, "two item issues open with no open leaf, and the Close row naming the first", promises "an `item-held` line
  for each". Case 3 says an item issue over 50 sub-issues has none. In the run, #11 open and #16 open with 51
  sub-issues meets case 1's Given, the Close row names #11, and #16 has only its `unplannable` line.
- Case 4 says each line "ends "Once every issue of M2 is closed, run /close-milestone by hand."". By §1 every line
  goes on: "It can start now, after the steps above. It blocks the active milestone closing. It waits on nothing." The
  test rightly looks inside the line.
- Case 4's Given has no "no open leaf", though with one open no such line is printed, and "each of their lines" holds
  when there are none. Only the older case at lines 982–986 asks for the line to exist.
- 0.14's other half, "if it is still open", is in no Acceptance case. A build that keeps "Close it there." and adds the
  last sentence passes all four. The tests do hold it.

**Proposed resolution.** Case 1: "each with at most 50 sub-issues". Case 4: "Given no open leaf, a live item …", "Then
each has one `item-held` line, which says to close that issue if it is still open, and then …".

### AR-5 — The new `Verified against:` names a commit with the old wording

**Where:** F-17 Contract, line 105. "be84d0ea 2026-12-22 — 0.14's code claims, read in
`ci/checks/lib/github-lines.mjs`." At be84d0ea that file prints "Close it there, then run /close-milestone." and none
of 0.14's three texts. A reader who checks the claim there finds it false. The 0.10 and 0.11 reviews found the same
slip (AR-5 in each).

**Proposed resolution.** Add what 0.13's line has: "The wording 0.14 changes is new in the pull request that carries
it." A commit that holds the code works too.

### AR-6 — Two texts fit one item, and the pull request goes unnamed

**Where:** F-17 §4, line 389. Older than 0.14 (#787). An open item issue can have a sub-issue in another repository and
be named by an open pull request of yours. The paragraph gives each case a text, one line per item, and no order. In
the run, #11 with both, and pull request #20 naming it, prints only "Close that one if it is still open, then close
#11." It tells the owner to close an issue whose pull request is still open, and does not name #20.

**Proposed resolution.** State the order in §4, and either have the text name the pull request first or add this case
to Known limitations.
