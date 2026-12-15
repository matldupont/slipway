# Adversarial review — F-17 parallel plan 0.11

Reviewed: dev/features/parallel-plan.md @ 4b8873b2f9486b6471a7020e33fa8642e35cd4be
Version line: Version: 0.11 (2026-12-15)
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
Review date: 2026-12-15
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document, and has no context from its author. F-17 has one ID and numbered
Contract sections, so each finding is located by `F-17 §n` (or the section name) and the line range at 4b8873b.

**Scope.** One round, the 0.10 to 0.11 change (issue #787): the `item-held` row of §2's table; §4's two changed
Close-row rows and the new paragraph "What holds the close row, in words"; §9's changed Next-rows bullet; the Known
limitations lines that moved; the new Acceptance block; the new `Verified against:` line; the Changes line. The rest
of the doc was read for contradictions with that change only. Issue #787 was read as data.

**What was read.** F-17 at 4b8873b, read as `git show`. The 0.9 review (the source of AR-1 to AR-5 that #787 closes)
and the 0.10 review. Slipway's own `docs/product/FRAME.md` is the unfilled template, so there is no question to check
F-17 against; it serves epic #379. F2 prints no line for this doc.

**How the code claims were checked.** At 4b8873b, read with `git show` and `git grep`: `fromGitHub` and its new
`item-held` block in `ci/checks/lib/github-lines.mjs`; `away` and the Close and Clear rows in `ci/status.mjs`;
`KINDS['item-held']` in `ci/checks/lib/owed.mjs`; `readGitHub`'s `unplannable` and `elsewhere` in
`ci/checks/lib/github-state.mjs`; `marker` and `moved` in `ci/checks/lib/milestones.mjs`; `numberList` in
`ci/work-order.mjs`; `plan()`'s rule that unknown files are never offered. The five new tests in
`scripts/github-state.test.mjs` were read and run (47 pass, 0 fail, three runs), as were `scripts/plan.test.mjs`
(36 pass) and S1 (105 fixtures). Each Acceptance claim was then tried against its test by mutating a scratch copy of
the tree outside the repository (the working tree was never touched): twelve one-line mutations of the new code, of
which five survived (AR-2, AR-3, AR-4). Two further scenarios were run on that copy through the test file's own
helpers (AR-1, AR-3).

**What holds.** The `away` list takes live items marked with another repository and leaves out a placeholder, and a
moved item has no marker at all, so it is never read and holds nothing, as §4 says. `closable` and `allDone` are as
the two rewritten rows say: the first closable item in Contents order is named, and an item over 50 sub-issues holds
the row. The `item-held` line texts match §4's quoted forms, `numberList` names three pull requests and counts the
rest, and every line holds numbers and the fixed words. The kind's rank 1, `CLOSING` words and `files: null` match §2's
row, and `plan()` never offers a thing whose files are unknown. The owed-check row is Next beside the held lines and
the issue that owes the check gets no second line. The Known limitations lines that were removed are the ones the
change makes false, and the new one about a collaborator's pull request is true. Each of the five #787 acceptance
lines and AR-1 to AR-5 of the 0.9 review has a place in the doc. No security finding: the lines print numbers only.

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
| AR-1 | A closed item issue with a sub-issue in another repository holds the close row and still gets no line, the case #787 exists for; §4's paragraph claims it | S2 | author | none | |
| AR-2 | "Never offered In parallel" and "in Needs attention" cannot fail: the tests read every line of the output, and `files: []` for the kind passes them | S2 | author | none | |
| AR-3 | The line is withheld from the first closable item even when Next does not name it, and the branch for "an item owes a check" is held by no test | S3 | author | none | |
| AR-4 | Three §4 claims have no test that can go red: no second line for an over-50 item, "names" against "name", and "and N more" | S3 | author | none | |
| AR-5 | The new `Verified against:` names 4b120a8, which holds none of the code it says was read (third round running) | S3 | author | none | |
| AR-6 | The new §4 paragraph is one 241-word paragraph carrying four cases, and its last sentence is false for AR-1's case | S3 | author | none | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — A closed item issue with a sub-issue in another repository holds the close row with no line

**Where:** F-17 §4, "What holds the close row, in words" (line 343), and the Close rows (lines 332–333); Acceptance,
the new block (lines 896–900); `ci/checks/lib/github-lines.mjs`, the `item-held` block.

§4's second row says the milestone-closing row needs "no sub-issue or item issue in another repository". The new
paragraph then lists "an item issue with a sub-issue in another repository" among the holds that get a line, with no
state attached. The code gives a line only to an item issue that is open (`open = data.items.filter(... status ===
'open')`), but `allDone` holds the row on `i.elsewhere` whatever the issue's state. Run at 4b8873b with every issue
closed and #11's closed sub-issue in `other/repo`: Next is "Clear what holds M2's open issues. None is ready, and the
lines below say what each waits on. …" and Needs attention is "- nothing". That is the symptom #787's first paragraph
describes ("Needs attention names nothing"), left standing. The Acceptance block says "an open item issue with a
sub-issue in another repository", so it holds only the open half and the paragraph over-claims.

**Proposed resolution.** Give a line to any item issue that has a sub-issue in another repository, open or closed
(`Check #{n} (item {k} of {id}): it has a sub-issue in another repository, which status does not read. Close that one,
then run /close-milestone.` for a closed one), and add the closed case to the Acceptance block and §9. Or say in §4 and
in Known limitations that a closed item issue's sub-issue elsewhere is still unnamed, and why.

### AR-2 — "Never offered In parallel" and the section are not tested

**Where:** F-17 Acceptance, the new block's last line (line 900); §2, the `item-held` row's files cell (line 217);
`scripts/github-state.test.mjs`, `heldLines`.

The block ends "Needs attention has an `item-held` line naming that item (or the pull request), and it is never
offered In parallel". The helper `heldLines` keeps every output line that starts `- (you) Check item`, `Check #`,
`Close #` or `Finish #`, from anywhere in the output. A line in In parallel would pass it. With
`'item-held'`'s `files: null` changed to `files: []`, which makes `plan()` free to offer it beside Next, all five new
tests and the 47 in the file still pass. The doc's stated reason it stays out ("unknown: never offered In parallel")
has no test of its own.

**Proposed resolution.** Have the test read the lines between `## Needs attention` and the next heading, and assert
the held line is there and the `## In parallel` section (when printed) has none. Or hold it in `scripts/plan.test.mjs`,
which has a backstop test per kind: `item-held` has unknown files and so is never taken.

### AR-3 — The first closable item gets no line even when Next does not name it

**Where:** F-17 §4, the new paragraph's first sentence, "whatever row Next is" (line 343); `fromGitHub`,
`const named = open.some(owes) ? null : closable[0]`.

The code assumes the first closable item is the one Next names, and leaves it out. Next names it only on the Close
row, which §4 reaches only when no item is unstarted and no stray check line stands. With an unstarted item 4 and #11
and #16 both open over closed sub-issues, Next is "Start item 4 of M2 in a fresh session …", Needs attention has a line
for #16 and none for #11. The paragraph says each item that keeps Next from naming a close "gets one line, whatever
row Next is". Which of the two is closed first is then unsaid. Separately, mutating `named` to `closable[0]` with no
owed condition, so that a closable item is left unnamed when another item owes a check, leaves all tests green: the
branch that drops a line for the first closable item when a check is owed elsewhere is held by nothing. (The owed case
the test does hold has #11 as both closable and owing, so `owes` skips it anyway.)

**Proposed resolution.** Have `fromGitHub` skip the first closable item only when Next is the Close row, which status
knows when it builds the plan; pass `named` in as status does `away`. Add a case with an unstarted item, and one with
the later item owing the check and #11 open.

### AR-4 — Three §4 claims have no test that can fail

**Where:** F-17 §4 (line 343); `scripts/github-state.test.mjs`.

Mutations of the new code that left every test green: dropping the `i.unplannable` skip (so an item over 50
sub-issues gets a second, wrong line beside its `Split … item` line); changing `by.length === 1 ? 'names' : 'name'`
to `'names'`; dropping the placeholder filter on `away`. §4 states the first as "neither gets a second", quotes the
second in its example, and limits the third to live items. A fourth, the three-pull-request cap ("naming up to three
pull requests"), is shown by no case: the tests name one pull request each.

**Proposed resolution.** One case with an item over 50 sub-issues (`subTotal` in the stub) beside an ordinary open
item: one `Split` line and no `item-held` for it. One case with four pull requests naming #11: `Finish #20, #21, #22 and
1 more, which name #11`. One `<`-placeholder item marked with another repository.

### AR-5 — The `Verified against:` sha holds none of the code

**Where:** F-17 Contract, the first `Verified against:` line (lines 105–106).

"Verified against: 4b120a8 2026-12-15 — 0.11's code claims, read in `ci/status.mjs`, `ci/checks/lib/github-lines.mjs`
and `ci/checks/lib/owed.mjs`." 4b120a8 is the merge of #792, the base of this branch. `git grep -F item-held 4b120a8 --`
finds nothing, and neither `away` nor the rewritten Close-row clauses exist there. A reader re-verifying at that sha
finds every 0.11 claim false. The 0.9 review's AR-6 and the 0.10 review's AR-5 raised the same point; the 0.10 line
(d23f9b0) is still above it, also without its code, so two lines now stand that cannot be re-verified.

**Proposed resolution.** Name the commit that holds the code. A commit cannot name itself, so either record it on the
next commit ("Verified against: <sha of the feat commit>") or name the branch's feat commit once it is pushed. Consider
dropping the older line when a newer one covers the same files.

### AR-6 — One long paragraph, and a closing sentence that is not always true

**Where:** F-17 §4, "What holds the close row, in words" (line 343).

The paragraph is 241 words in one block: four hold cases, five quoted line forms, two exclusions and a closing
sentence. Its second sentence runs to about 110 words. `process/writing.md` asks for one idea per sentence. Its last
sentence, "The Clear row's 'the lines below say what each waits on' is then true when only the close row is held",
is false for AR-1's case, where only the close row is held and no line says what holds it.

**Proposed resolution.** Make it a short table of kind of hold, its line, and the order, with the two exclusions in a
sentence each below it. Reword the last sentence once AR-1 is resolved, or drop it, since the lines either exist or
they do not.
