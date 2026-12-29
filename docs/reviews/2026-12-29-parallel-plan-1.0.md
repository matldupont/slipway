# Adversarial review — F-17 parallel plan 1.0

Reviewed: dev/features/parallel-plan.md @ 3b6fd1dc9be868367a1992e904aae3bd658fdb2b
Version line: Version: 1.0 (2026-12-29)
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
Supersedes: docs/reviews/2026-12-22-parallel-plan-0.15.md
Supersedes: docs/reviews/2026-12-25-parallel-plan-0.16.md
Review date: 2026-12-29
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document. F-17 has one ID and numbered Contract sections, so each finding is
located by `F-17 §n` (or the section name) and the line range at 3b6fd1dc.

**Scope, set by the owner.** 1.0 is "as built". This review checks the text against the code, in one round. Where the
two disagree the code wins and the text is corrected, unless the code is shown to be wrong. Design, scope and wording
are not reviewed for their own sake. Each finding says which side is wrong.

**What was read.** F-17 at 3b6fd1dc in full; `ci/status.mjs`, `ci/work-order.mjs`, `.github/workflows/ci.yml`, and in
`ci/checks/lib/`: `plan.mjs`, `owed.mjs`, `github-state.mjs`, `github-lines.mjs`, `gh.mjs`, `head-checks.mjs`,
`steps.mjs`, `milestones.mjs`, `issue-body.mjs`, `open-questions.mjs`, `open-decisions.mjs`, `first-bet.mjs`,
`register.mjs`, `decision-lines.mjs`, `check-lines.mjs`, `spec-review.mjs`, `lessons.mjs`, `doc-files.mjs`, `html.mjs`.
Of the tests, `plan-shared` and `github-state-offline` in full, and the case names and some bodies of the others. Also
D-050, most of F-07 0.4, and Phase 1 of `/work-ticket`. The check scripts behind §2's backstop column were not read:
`scripts/plan.test.mjs` holds that column to the codes they report.

**What was run,** on an export of 3b6fd1dc: `plan`, `github-state`, `github-state-offline`, `plan-shared` and
`work-order` tests, and S1 over its fixtures. All passed. `skills` tests passed too, in the working tree. A throwaway
script called the planner, the GitHub lines and `status --plan` with inert inputs; the findings quote it. `pnpm meta`,
PC1 and the timed `pnpm status` of the Verify block were not run.

**What holds.** The Next table and the order of its rows, the `item-held` lines, the reasons table, the claim rules,
the three `merge` rows, the fold, the read's fields and caps, and the page's `--plan` call match the code, bar the
findings below. No S0 or S1 finding, and no security finding.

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
| AR-1 | Text wrong: the `other-account` line is described as built, and nothing prints it | S2 | author | none | #885 |
| AR-2 | Code wrong: `status --plan` gives a plan from some reads of the wrong shape, where §10 says it refuses | S2 | author | none | #885 |
| AR-3 | Text wrong: a line cut at 500 characters gets a status line and an I1 warning, and the document says neither exists | S2 | author | none | #885 |
| AR-4 | Text wrong: not every lesson review due within 30 days is in the one line | S3 | author | none | #885 |
| AR-5 | Text wrong: shaping takes a place by how many builds are offered, not by how many are ready | S3 | author | none | #885 |
| AR-6 | Text wrong: "It can start now" is also printed on things left out for their files | S3 | author | none | #885 |
| AR-7 | Text wrong: a pull request that changes only a review has no file read | S3 | author | none | #885 |
| AR-8 | Text wrong: claiming is the last step of `/work-ticket`'s Phase 1, not its first act | S3 | author | none | #885 |
| AR-9 | Text wrong: §9 lists two claim cases that no test of status holds | S3 | author | none | #885 |
| AR-10 | Text wrong: status never shows `#n not found`; only the page does | S3 | author | none | #885 |
| AR-11 | Text wrong: names, line numbers and small facts the build left behind | S3 | author | none | #885 |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — The `other-account` line is described as built, and nothing prints it

**Where:** F-17 §2, line 236; §5, lines 496–497 and 585–588; §9, lines 697–698; Known limitations, lines 855–857;
Acceptance, lines 1022–1025; Verify, line 1145.

§5 says: "When the count call 1 makes is above 0, Needs attention prints one `other-account` line in the owner's words".
It does not. `github-state.mjs:277` makes the count and `owed.mjs:73` holds the kind's row, but no code builds the line.
`fromGitHub()` given a read with `otherAccount: 2` returns no owed thing. The words "opened by another account" and
"100 or more" are in no file under `ci/` or `scripts/`, so the §9 case and the Acceptance case have no test either.
#535, the issue that builds the line, is open.

This matters more than a missing line. The document says of it: "This is what brings back D-050's declined trust of
other accounts, so no trigger rests on memory." Today nothing on screen brings it back.

**Proposed resolution.** Correct the text, since #535 is open and tracked. Say in §5 that the count is read and the line
is not built until #535, and mark the §2 row, the §9 bullet, the Acceptance case and the Known limitations sentence the
same way. Take "#535's count" off the Verify comment.

### AR-2 — `status --plan` gives a plan from some reads of the wrong shape

**Where:** F-17 §10, lines 765–767. **The code is wrong at the reviewed commit.**

§10 says under "fails closed": "It checks that the read says `ok`; a read of the wrong shape ends the run the same way."
At 3b6fd1dc the only shape check is that something later throws. Two reads that should have been refused were not:

- `{"ok":true,"leaves":[],"prs":[],"items":[],"shaped":[],"counts":{},"remote":{}}` exits 0 with a plan.
- The same with one leaf whose number is the text `x` exits 0, and the main step reads "Start #x in a fresh session with
  /work-ticket x."

The page always pipes a whole read whose numbers were checked, so no user meets this today. The text states the intended
rule and the code misses it, so this is a bug and not a wording fault.

**Proposed resolution.** Fix the code. Commit 20279084, made on this branch while the review ran, checks the lists, `remote`,
`branchesMore` and the four counts first; with it, both reads above exit 1 with no plan. That commit takes the values inside the
lists as they come, so §10 should say the check covers the lists and counts, not each value.

### AR-3 — A line cut at 500 characters gets a status line and a warning the document denies

**Where:** F-17 §5, lines 518–525; Known limitations, lines 845–848.

Known limitations says of a `Touches:` list past character 500: "status reads it as unknown and I1 warns of nothing, until
#781." #781 is closed, and I1 now warns (`links/cut/touches` and `links/cut/blocked-by`, `i1-issue-shape.mjs:286`).

The same work added a line status prints, and the Contract does not have it. When the cut hides a leaf's `Blocked by:`
part, `github-lines.mjs:179` prints a second form of `blocker-unknown`: "Shorten the line over 500 characters in #{n}'s
issue, its Links line or one with a long HTML comment. Status cuts lines there, so it cannot read what blocks #{n}." §5
gives one wording for that kind. F-07 0.4 does list the page's version.

**Proposed resolution.** Correct the text: add the line to §5's list, with the rule that the leaf is held, and rewrite the
limitation to say I1 warns.

### AR-4 — Not every lesson review due within 30 days is in the one line

**Where:** F-17 §2, line 232; §4, lines 399–403.

The `lesson` row says "one line for every review due within 30 days". The code groups only lessons whose status is
`prose` or `declined` (`status.mjs:538`–`554`). Any other lesson gets a line of its own, "Review the lesson (PL-1) by
2026-12-31.", and never takes the Next line. On a root with one lesson of each sort, both due in two days, status
printed both lines and Next named only the prose one. The row's backstop, L1 `review/due`, does not cover the other
sort: the code's own comment says L1 reads no date for it.

§4's form of the line also leaves out `, {n} past due`, printed when some reviews are late and others are not.

**Proposed resolution.** Correct the text in the row and in §4.

### AR-5 — Shaping takes a place by how many builds are offered

**Where:** F-17 §3, lines 311–315.

"Shaping takes a place only when fewer than three builds are ready: with no ready leaf, the main step shapes the first
unstarted item". Both halves differ from the code.

- The planner counts places taken, not leaves ready. With three ready leaves whose files meet, it offered shaping beside
  the first. `plan.mjs:91`–`93` says "offered", and `plan.test.mjs:139` pins the case where all three are claimed.
- The main step shapes whenever no ready leaf can be offered, not only when none is ready (`status.mjs:651`–`699`). §4's
  row order, line 405, has this right.

**Proposed resolution.** Correct the text to "offered". D-050 records the owner's rule with the word "ready" too, so
the owner should see that the built rule is the wider one.

### AR-6 — "It can start now" is also printed on things left out for their files

**Where:** F-17 §3, lines 350–352.

"a startable thing left out by the cap or the person rule carries `It can start now, after the steps above.`" The code sets
it on every thing of rank 1 to 4 that waits on nothing (`plan.mjs:140`). That includes one left out because its files
meet work in progress, and one whose files are unknown, such as each `item-held` line. §1, lines 179–181, states the
rule as built.

**Proposed resolution.** Correct §3 to match §1.

### AR-7 — A pull request that changes only a review has no file read

**Where:** F-17 §5, lines 526–530.

Call 3 is described as made "For each of the owner's pull requests whose changed paths include a feature doc or a file under
`docs/reviews/`". The code skips a pull request with no feature doc among its paths (`github-state.mjs:181`–`182`), whatever
reviews it changes.

**Proposed resolution.** Correct the text: drop "or a file under `docs/reviews/`". The rest of the sentence already says
which reviews are read.

### AR-8 — Claiming is the last step of Phase 1, not the first act

**Where:** F-17 §9, lines 739–740; Acceptance, lines 1106–1108.

"`/work-ticket`'s first act, before any code, pushes a branch". The skill claims in step 10 of Phase 1: "The claim push
comes at the end of Phase 1, once every check passed and before any code, so a run that stops in Phase 1 leaves no
claim." `skills.test.mjs:1483` holds it as the last check of that phase. "Before any code" is still true.

**Proposed resolution.** Correct both places to "at the end of its first phase, before any code".

### AR-9 — §9 lists two claim cases that no test of status holds

**Where:** F-17 §9, line 717.

Among the `github-state` tests §9 lists: "`i150-z` and `xi15-` do not" claim #15. `github-state.test.mjs` has neither name. `i150` is
in `skills.test.mjs` only, where it tests the branch form in `process/intake.md`, and `xi15` is in no test. The pattern
in the code is right (`github-lines.mjs:85`), so a change to it would go unnoticed.

**Proposed resolution.** Correct the text, or add the two names to a claims test. The second is cheaper than the sentence
explaining why they are missing.

### AR-10 — Status never shows `#n not found`

**Where:** F-17 §5, line 464; §9, lines 706–707.

"A not-found item issue (call 1, #607) shows as F-07 shows it, `#n not found`". Only the page prints that
(`work-order.mjs:151`). Status prints the `item-not-found` line alone, and §9 files the claim under status's tests.

**Proposed resolution.** Correct the text: the page shows `#n not found`, and status prints the line.

### AR-11 — Names, line numbers and small facts the build left behind

**Where:** F-17 Fit, lines 63, 79, 81–82 and 91; §2, lines 213 and 224; §8, lines 632–633; §9, lines 740–746; §10, line 758;
Threat model, lines 818–820.

- Fit puts `realGh()` in `ci/work-order.mjs`. It is in `ci/checks/lib/gh.mjs`, which Fit does not list.
- Fit gives the `--refresh` pattern at `ci/status.mjs:50`–`55`. It is at `:70`–`78`.
- Fit says the page escapes with `escapeHtml()`. It uses `escapeShown()`.
- Fit says "work-order's `PICKS` becomes it". No `PICKS` is left in the code.
- §2's `risk-test` row cites `riskBlocksSentence`, a name no code has. The words come from `riskBlockedWords`.
- §2's `owed-citation` row leaves out that, when no doc carries the feature, the line blocks "the feature's shaping" and
  its files are unknown. When one does, the files are the doc and `docs/milestones/**`, not one or the other.
- §8 says F-07 names D-050 "in its Open questions now, and in its Contract at Build map step 5". Step 5 is done.
- §9 says `/work-ticket` "has 4 lines of room under the cap" and `/log-feature` is "at its 300-line cap", with the `#n`
  form on line 14. They are at 300 and 299 lines, and the form is on line 13.
- §10 says a failed page run names `gh auth status`. With no `Issue repo` it says `set Issue repo in AGENT.md
  (owner/name)` instead, as F-07 records.
- The Threat model's "Bounded" bullet says "One 5-second budget" and "lines cut at 500 characters before any pattern". The
  page's read has no time limit (§10), `readCut()` reads the uncut Links lines to compare them, and the page reads the
  designation from the whole body.

**Proposed resolution.** Correct each in the change that takes the findings above.
