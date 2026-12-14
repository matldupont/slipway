# Adversarial review — F-17 parallel plan 0.7

Reviewed: dev/features/parallel-plan.md @ acf61d08781fcc6f94ec3adefc1e1c1b05c6d9ba
Version line: Version: 0.7 (2026-12-14)
Supersedes: docs/reviews/2026-10-23-parallel-plan-0.1.md
Supersedes: docs/reviews/2026-10-25-parallel-plan-0.2.md
Supersedes: docs/reviews/2026-10-26-parallel-plan-0.3.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.4.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.5.md
Supersedes: docs/reviews/2026-12-14-parallel-plan-0.6.md
Review date: 2026-12-14
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

acf61d0 is the head of `docs/i764-f17-0-7`. This session did not write or edit the document, and has no context from
its author. F-17 has one ID and numbered Contract sections, so each finding is located by `F-17 §n` (or the section
name) and the line range at acf61d0. All six earlier reviews of this path are superseded. This is the only review
round of #764.

**Scope.** 0.7 settles the 0.6 review's findings that sit inside the Contract and Acceptance (#764). It changes no
behaviour; AR-4 of the 0.6 review is declined to #771. The whole document was read, with most care on the 0.6 → 0.7
change (`git diff a1b9622 acf61d0 -- dev/features/parallel-plan.md decisions.md docs/milestones/TEMPLATE.md`) and on
whether the text matches the built code.

**What was read.** F-17 in full at acf61d0. `decisions.md` D-050 (lines 1372–1440). `docs/milestones/TEMPLATE.md`
line 53. The 0.6 review. #764's body, #535's and #771's state, and #761's title, with `gh`, as data. Slipway's own
`docs/product/FRAME.md` is the unfilled template, so step 1 of the review (does it serve the question) has no
question to check against; F-17 serves epic #379. F2 prints no line for this doc, so its Fit is filled.

**How the code claims were checked.** Every file was read at acf61d0 with `git show`: `ci/status.mjs` (1–80,
195–232, 336–375, 400–795), `ci/checks/lib/github-lines.mjs`, `ci/checks/lib/github-state.mjs`,
`ci/checks/lib/plan.mjs`, `ci/checks/lib/owed.mjs`, `ci/checks/lib/steps.mjs`, `ci/work-order.mjs` (29, 44–70, 94,
119), `package.json` (`status`, `meta`) and `scripts/github-state.test.mjs` (its test names, and the tests at 60–108,
188, 203–240, 281–350 and 431–470). Each name the Fit gives was found with `git grep -F` at acf61d0. The code under
`ci/` and `scripts/` is the same at acf61d0 as at a1b9622, the sha 0.7's `Verified against:` line names.

**What holds.** Each 0.6 finding 0.7 claims is in the text and matches the code: `self` and `{ key, files }`
(`plan.mjs:79`–`88`); the seven reasons and their actions (`github-state.mjs:24`–`32`); §1's who and `yours`
(`owed.mjs:13`, `steps.mjs:11`); the owed-checks row's condition and its three numbers (`ci/status.mjs:606`–`622`);
`github-lines.mjs` named in Fit and §5, and `QUIET_MS` in it (`:20`); the linked count's closing-keyword meaning; a
shipped feature doc owed again (`spec-review.mjs` `owedReviews()`, `ci/status.mjs:694`); the first In parallel line
and the GitHub line of §4's example (`plan.mjs:40`–`41`, `github-lines.mjs:112`); the child's 4,900 ms
(`github-lines.mjs:40`–`42`); the `after` wait (`ci/status.mjs:480`); §3's offline main step
(`ci/status.mjs:604`–`636`); the five new Acceptance blocks, each held by a test (`scripts/github-state.test.mjs:281`,
`:431`, `:460`, and the `feature-review-owed` status case). D-050's new dated line records the three rules in the
owner's words and names the Declined item it excepts, and §8 names that line. The template's sentence now says status
never checks or clears an `after` part, which is what `ci/status.mjs:480` does. The findings below are what does not hold.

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
| AR-1 | §2 and D-050 say an open pull request's files include its issue's `Touches:`; as built, only its changed paths count | S2 | owner | step 5 (the page reads the same plan inputs) | |
| AR-2 | The close row's new "no item issue … in another repository" is not built: such an item is never read, and close is still offered | S2 | author | none | |
| AR-3 | Acceptance and §9 still say the child is killed at 5 seconds, and one Acceptance block names "another person's claim", which status cannot tell | S3 | author | none | |
| AR-4 | §5's "at most 5 seconds more than the same root offline" no longer holds: local branches are now read after the child, outside the budget | S3 | author | none | |
| AR-5 | D-050 still says "Local branches are read with git, always" | S3 | owner | none | |
| AR-6 | §5's caps and its all-or-nothing exception are not as built in four edge cases | S3 | author | none | |
| AR-7 | §4's example still prints a second In parallel line the code does not | S3 | author | none | |
| AR-8 | §2's table is not `owed.mjs`'s `KINDS`: `odd-id` has no row, and three rows' files or ranks differ | S3 | author | none | |
| AR-9 | Fit names a stale line range and says the "and N more" counts are computed in `github-state.mjs` | S3 | author | none | |
| AR-10 | Step 4's timed run, a condition of marking its pull request ready, was never run as the Build map words it | S3 | owner | none | |
| AR-11 | Changes are out of order, and the Build map paragraph on AR-13's wording misdates one fix and still reads as pending | S3 | author | none | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — An open pull request's files leave out its issue's `Touches:`

**Where:** F-17 §2, lines 211–215 ("Work in progress"); `decisions.md` D-050, line 1389 ("Safe to run beside it");
Open questions, Q1, lines 908–911.

§2 says: "An open pull request's files are its issue's `Touches:` entries together with its changed paths (the owner,
Q1: `Touches:` is a guess made at filing; the diff is what happened)." D-050 records the same rule.

The code keeps only the changed paths. `fromGitHub()` builds work in progress as one `{ key: 'pr:{n}', files: p.files }`
per pull request, and adds a leaf's `Touches:` only for a claimed leaf that no pull request names
(`github-lines.mjs:153`–`156`, the `!inPr(l.n)` filter). The Next pick reads the same list (`:161`–`163`). So once the
owner opens a pull request for #13, #13's `Touches:` stops holding its files. A draft whose diff has not yet reached
those files holds nothing there, and a leaf whose `Touches:` overlaps them can be offered as Next or In parallel. That
is the collision Q1's union exists to stop.

No test holds the union. `scripts/github-state.test.mjs:188` checks only that a changed path holds a leaf back. 0.7's
`Verified against: a1b9622` line says 0.7's code claims were read in `github-lines.mjs`; this one was not changed, but
it is a code claim in the Contract and it does not hold.

**Proposed resolution.** The owner chooses. Either Q1 and D-050 stand: §2 says the union is not built yet, Known
limitations gains one line, and a follow-up issue builds it (a behaviour change, out of this round's scope). Or the
owner amends Q1: §2 and D-050 say changed paths only, and Known limitations names the early-draft gap.

### AR-2 — An item issue in another repository does not hold the close row

**Where:** F-17 §4, line 294 (the close row); §5, lines 389–394 ("What is read", the item issues).

0.7 writes the close row's condition as "every leaf done or dropped, and no item issue or sub-issue in another
repository (online)". The sub-issue half is built: `allDone` requires every item's `elsewhere` count to be 0
(`github-lines.mjs:201`), and `scripts/github-state.test.mjs:321` holds it.

The item-issue half is not. Status drops every Contents item whose marker names another repository before the read
(`ci/status.mjs:438`, `!m.repo`), so such an item is never in `data.items` and `allDone` never sees it. A milestone
whose items in this repository are all closed gets "Run /close-milestone for {id}. Every issue of it is closed." while
an item in another repository is still open. No test covers that case. The 0.6 review (AR-10) proposed only "no
sub-issue in another repository"; the item-issue words are new in 0.7.

**Proposed resolution.** Write the row as built: "every leaf done or dropped, and no sub-issue in another repository".
Add a Known limitations line: an item whose issue is in another repository is not read, and does not hold the close
row. File a follow-up for whether it should, since that changes what status does.

### AR-3 — Acceptance and §9 wording after 0.7

**Where:** F-17 §9, lines 547–548; Acceptance, lines 772–773 and 832–833.

§5 now says the child "gets 4,900 ms of it … and is killed with `SIGKILL` at that limit". §9 still says "the child is
killed at 5 seconds", and so does the Acceptance block "Given a stub that answers after 6 seconds".

The new block "Given no ready issue, and the owner's open pull request or another person's claim / Then Next is the
Clear row" says "another person's". Status cannot tell whose a claim is: a remote branch claims by its name alone
(§5), and the test behind the block uses a remote `i15-x` with no author (`scripts/github-state.test.mjs:460`–`469`).

**Proposed resolution.** "the child is killed at its 4,900 ms limit, and status exits 0 within 5 seconds plus the time
the same root takes offline", in both places. "Given no ready issue, and the owner's open pull request or a claim".

### AR-4 — The 5-second bound and the local branch read

**Where:** F-17 §5, lines 337–340 ("How") and 447–448 (Claims).

§5 says: "Status's own offline work runs before and after it, so a run takes at most 5 seconds more than the same root
offline." 0.7 also says local branches are read "only after GitHub was read". Together these are not true. After a
read succeeds, status runs `git for-each-ref` and then, for each local branch whose name matches an open leaf,
`holdsClaim()`: up to two `rev-parse` calls and one `git log` of up to 500 commits (`github-lines.mjs:58`–`68`,
`:86`–`101`, called from `ci/status.mjs:445`–`446`). That work is in status's own process, outside the child's
budget, and an offline run does none of it. A checkout with many leftover ticket branches pays it on every session
start.

**Proposed resolution.** "a run takes at most 5 seconds more than the same root offline, plus reading the local
branches". Add one Known limitations line: the local branch read is outside the budget, and costs a few git runs per
branch named for an open ticket.

### AR-5 — D-050 still reads local branches always

**Where:** `decisions.md` D-050, line 1398 ("One read, on two occasions"); F-17 §5, lines 447–448.

D-050 says "Local branches are read with git, always." 0.7's §5 says they are read "only after GitHub was read:
offline there are no leaves to claim". The 0.6 review's AR-8 proposed bringing D-050's sentence along with AR-3; 0.7's
new line under D-050 covers the claim commit and not this. A reader of D-050 gets the read wrong. The code's own
comment at `github-lines.mjs:55` ("Read online and offline") has the same old wording; that file is not this review's
to change.

**Proposed resolution.** Add one clause to D-050's 2026-12-14 line: local branches are read only once GitHub was read.
The owner says whether that needs their words or is recorded as built.

### AR-6 — §5's caps and all-or-nothing exception, as built

**Where:** F-17 §5, lines 345–351 (All or nothing), 414–418 (call 3) and 420–432 (Caps).

Four behaviours differ from §5's text:

- A pull request with more than 100 changed files, or with any changed path outside `^[A-Za-z0-9._/-]{1,200}$`, has
  unknown files (`github-state.mjs:123`–`124`). §5 names only the first cause.
- Either cause also gives a `review-unchecked` line, "Check by hand that #{n}'s feature doc has a current review.
  Status would have to read too many of its files.", whether or not the pull request changes a feature doc
  (`github-state.mjs:149`–`152`). `scripts/github-state.test.mjs:298`–`299` asserts it for a 101-file pull request
  whose files hold no doc. §5 gives the line only for a pull request needing more than 20 blobs.
- A closing issue in another repository makes `merge` and `red-check` say "and more" (`github-state.mjs:134`,
  `github-lines.mjs:184`). §5 says "and more" only for more than 20 closing issues.
- `realGh()` keeps an answer whose every error is a `NOT_FOUND` on any alias under `repository` that answers `null`
  (`ci/work-order.mjs:44`–`48`), call 3's `b{k}` blob aliases included. §5 says only an item-issue alias of call 1 or a
  `p{n}` alias of call 2, and that any other `NOT_FOUND` fails the read.

**Proposed resolution.** Write the first, third and fourth as built in §5. For the second, write it as built and file a
follow-up for the line's words when status cannot see whether a feature doc changed, since that changes what status
prints.

### AR-7 — §4's example, second In parallel line

**Where:** F-17 §4, line 271.

The example's second line reads "(you or an agent) Run the owed check on M2 item 4 (#12) and post the result on #12. …
It blocks M2 closing. It waits on nothing." The code prints "(you or an agent) Run the owed check and comment its result
on its issue: #12 · item 4 · 1 owed. It blocks the active milestone closing. It waits on …" (`ci/status.mjs:427`,
`:473`, `:481`; `owed.mjs:47`). The 0.6 review's AR-13 named only the first line; 0.7 fixed that one.

**Proposed resolution.** Copy the second line from the code's output too.

### AR-8 — §2's table and `KINDS`

**Where:** F-17 §1, line 137 ("a key from §2's or §6's table"); §2, lines 177–204; §4, line 289.

§1 says every owed thing's kind is a key from §2's or §6's table. `odd-id` is not: status prints it for a milestone
whose `id:` is not text (`ci/status.mjs:262`), and `owed.mjs:37` says "Not in §2". Three rows also differ from
`KINDS`:

- `shape`: §2 and §4 say "the milestone's file"; the code writes `docs/milestones/**`, both feature doc folders,
  `docs/PRD.md` and `decisions.md` (`owed.mjs:52`).
- `item-not-found`: §2 says "the active milestone's file"; the code writes `docs/milestones/**` (`owed.mjs:65`).
- `lesson`: §2 says "its date (4)"; a lesson whose date is slipway's, and an unreadable reviews file, are rank 5
  (`ci/status.mjs:520`, `:526`).

The wider file sets are the safe mistake, so nothing collides that should not; the text still does not match.

**Proposed resolution.** Add an `odd-id` row (`you`, nothing (5), nothing, the milestone's file). Write the `shape` and
`item-not-found` files and the `lesson` rank as built.

### AR-9 — Fit's line range and the "and N more" counts

**Where:** F-17 Fit, lines 79–80 (Reuses) and 88–90 (Numbers).

"The `--refresh` pattern in `ci/status.mjs:43`–`48`" is at `ci/status.mjs:48`–`56` at acf61d0. "The counts on the GitHub
line … and the 'and N more' counts are computed once, in `ci/checks/lib/github-state.mjs`." The GitHub line's counts
are. The "and N more" counts are not: `numberList()` (`ci/work-order.mjs:94`), the grouped `needs-shape` line
(`github-lines.mjs:198`), the owed-checks row (`ci/status.mjs:617`) and the Finish row (`:631`) each compute their own.

**Proposed resolution.** Fix the range. Write the Numbers line as built, or say that each list's "and N more" is
counted where the list is built.

### AR-10 — Step 4's timed run

**Where:** F-17 Build map step 4, lines 877–880; Verify, lines 848–850; Known limitations, lines 701–702.

The Build map makes one timed run "in a repository with an active milestone and sub-issues" a condition of marking step
4's pull request ready, with "its time and counts in this doc's Changes", and says "Over 5 seconds, the step stops and
asks the owner". Step 4 shipped (#541). Known limitations records one run of slipway itself, which has no active
milestone, so that run asked no item issue, no `Blocked by` number and no sub-issue. Changes holds no time.

The 5-second budget is all or nothing. Its only measurement does not exercise the read the feature exists for: naming
the next ticket of an active milestone. Call 3 alone can ask up to 20 blobs for each of 100 pull requests in one call.
Nothing in the doc says the owner waived the run.

**Proposed resolution.** The owner chooses: run it once in a test repository with an active milestone and sub-issues,
and record its time and counts (numbers only) in Changes; or record that step 4 shipped without it, and move Verify's
`time pnpm status` line to a follow-up issue.

### AR-11 — Changes order and the AR-13 paragraph

**Where:** F-17 Changes, lines 968–975; Build map, lines 886–889.

The 0.7 entry (line 968) sits above the 0.6 entry (line 975); every other entry is in date and version order.

The Build map paragraph now says "Both are applied in 0.7." The step-1 wording was applied in 0.7. The step-4 waits
column came in 0.6: 0.6's Changes line names "§6's waits column … (#541)". The paragraph's last sentence, "The doc's
text is corrected in the step that touches it", still reads as pending.

**Proposed resolution.** Move the 0.7 entry below 0.6's. Write "Step 4's came in 0.6, step 1's in 0.7", and drop the
last sentence.
