# Adversarial review — F-17 parallel plan 0.6

Reviewed: dev/features/parallel-plan.md @ 146eef388a5980eb19764a579386aa8f63df5c35
Version line: Version: 0.6 (2026-12-14)
Supersedes: docs/reviews/2026-10-23-parallel-plan-0.1.md
Supersedes: docs/reviews/2026-10-25-parallel-plan-0.2.md
Supersedes: docs/reviews/2026-10-26-parallel-plan-0.3.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.4.md
Supersedes: docs/reviews/2026-11-04-parallel-plan-0.5.md
Review date: 2026-12-14
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

146eef3 is the head of `docs/i755-f17-tables`. This session did not write or edit the document, and has no context
from its author. F-17 has one ID and numbered Contract sections, so each finding is located by `F-17 §n` (or the
section name) and the line range at 146eef3. All five earlier reviews of this path are superseded. This is the only
review round of #755: there is no second.

**Scope.** 0.6 is an as-built update. It brings F-17 up to date with #706 (the optional parts of an `Owed:` line),
#671 (a review owed again goes first in Needs attention) and #541 (the GitHub read, claims and the online Next rows).
The whole document was read, with most care on whether the changed text matches the built code. The 0.5 → 0.6 change
(`git diff 027b5ac 146eef38 -- dev/features/parallel-plan.md`) was read to know which text moved.

**What was read.** F-17 in full at 146eef3. `decisions.md` D-050 (1372–1429) and D-062. `docs/milestones/TEMPLATE.md`
line 53 (the `Owed:` line's parts). `process/lessons/L-18`. #755 and its comments, and #761's body, with `gh`, as data.
Slipway's own `docs/product/FRAME.md` is the unfilled template, so step 1 of the review (does it serve the question)
has no question to check against; F-17 serves epic #379. F2 prints no line for this doc, so its Fit is filled.

**How the code claims were checked.** Every file was read at 146eef3 with `git show`: `ci/status.mjs` (170–250,
400–795), `ci/checks/lib/github-lines.mjs`, `ci/checks/lib/github-state.mjs`, `ci/checks/lib/plan.mjs`,
`ci/checks/lib/owed.mjs`, `ci/checks/lib/steps.mjs` (`STEPS`), `ci/checks/lib/spec-review.mjs` (`owedReviews()`) and
`scripts/github-state.test.mjs` (test names, and the tests at 216, 274, 298, 424 and 453). `git grep` found the
`self` rule's origin and the reasons table's origin in #541's commits (c93691f, c7e7aa8), and #671's tests in
`scripts/r1.test.mjs` and two `ci/fixtures/status/` cases.

**What holds.** Each of #755's asks is in the text and matches the code: §2's owed-check row (who with `by: you`,
waits on `after`, the item issue's open `Blocked by` numbers or an unknown issue, `result on #m`); §4's owed-checks
row (`{ and its wait is over}`, `where its row says`, who); §4's Which-row order (ready leaf, shaping, owed checks,
close, Clear, Finish, Wait, GitHub not read), which is `next()`'s order at `ci/status.mjs:596`–`636`; the Finish row
naming only the owner's pull requests (`wip`, `github-lines.mjs:166`–`167`); the Wait row's text and who; the Clear row
"whatever else is open"; §5's claim-commit rule (`holdsClaim()`, its base, its 500-commit bound and its fail-closed
cases); §6's waits column (no §6 kind sets `waits`, `owed.mjs:59`–`62`); and #671's lead lines and section move
(`ci/status.mjs:687`–`761`). The findings below are what does not hold.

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
| AR-1 | §3 rule 3 has no `self` exemption: as written, a red check on the owner's pull request is never offered, and the code offers it | S2 | author | step 5 (the page reads `plan()`) | |
| AR-2 | §5's reasons table is not as built: a seventh reason and a changed action are missing | S2 | author | step 5 (the page uses §5's reason words) | |
| AR-3 | The owner's answers of 2026-12-13 and 2026-12-14, and #671's ranking, change F-17 with no decision; D-050 and Out of scope still say the opposite | S2 | owner | none | |
| AR-4 | The Wait and Clear rows have unknown files, and Wait's who is `you`: online, In parallel is then empty, which Known limitations says only of offline | S2 | owner | none | |
| AR-5 | §1 still says the main step's who is read "never from `STEPS`", and lacks `yours`; the Build map's step-1 wording (AR-13 of the 0.2 review) was never applied | S3 | author | none | |
| AR-6 | The owed-checks Next row's condition lost "has check lines", and its list shows two numbers where the code prints three | S3 | author | none | |
| AR-7 | Fit puts the 2-day constant in the wrong file, and `github-lines.mjs` is named nowhere in the doc | S3 | author | none | |
| AR-8 | §5 says local branches are read "online and offline"; as built they are read only after a successful GitHub read | S3 | author | none | |
| AR-9 | The quiet-claim rule says a zero `closedByPullRequestsReferences` count means no open pull request is linked; a `Part of` or stacked pull request is not counted | S3 | author | none | |
| AR-10 | §5 does not say that sub-issues and closing issues in another repository are held back, or that such an item keeps the milestone from reading as done | S3 | author | none | |
| AR-11 | §4 says a feature doc owed again keeps its own line; a shipped feature doc gets the generic `(fresh session)` line | S3 | author | none | |
| AR-12 | No Acceptance line and no §9 case for 0.6's new behaviour, though the tests exist | S3 | author | none | |
| AR-13 | §4's example block prints text the code does not: "It blocks M2 closing" and "(counted, not read)" | S3 | author | none | |
| AR-14 | Known limitations still says the 5-second budget has no measurement; #761 recorded one, and the Build map asked for it in Changes | S3 | author | none | |
| AR-15 | 0.6's code claims carry no `Verified against:` line (L-18) | S3 | author | none | |
| AR-16 | An `after` wait never clears, and offline every owed row waits on an unknown issue; F-17 states neither consequence | S3 | author | none | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — §3 rule 3 has no `self` exemption

**Where:** F-17 §3, lines 239–240 (rule 3) and 218–224 (`plan()`'s inputs); §1 lines 131–141 (the owed thing's shape).

Rule 3 says a candidate's files must overlap "none of the main step's, none of any work in progress, and none of a
pick already taken". A `red-check` thing's files are its pull request's changed files (§6, line 469). That pull
request is work in progress (§2, line 206). So by §3 as written, a red check can never be offered In parallel.

The code differs. `plan.mjs:88` skips a work-in-progress entry whose key equals the candidate's `self`, and
`github-lines.mjs:193` and `:197` set `self: pr:{n}` on `red-check` and `review-owed`. `inProgress` is taken as
`{ key, files }` entries (`plan.mjs:10`–`12`), which §3 line 223 does not describe. The rule came from #541 (AR-5 of
its review; commit c93691f), and `scripts/github-state.test.mjs:216` holds it: "a red check on your pull request runs
beside an agent main step on other files". The 0.6 Changes line claims §4 and §5 as built for #541, but this §3 rule
is not in the doc. Step 5 builds the page on `plan()`, so a reader taking §3 as the contract gets a different plan.

**Proposed resolution.** Add `self` to §1's shape ("the key of the work in progress this thing acts on, or absent"),
and to rule 3: "none of any work in progress except the work the thing acts on itself (a red check or a review its
own pull request owes)". Describe `inProgress` as `{ key, files }` entries in §3's inputs.

### AR-2 — §5's reasons table is not as built

**Where:** F-17 §5, lines 352–359 (the reasons table).

The table lists six reasons. `github-state.mjs:24`–`32` has seven. The missing row is `repo-unreadable`: reason
`Issue repo was not found, or your gh login cannot read it`, action `Check Issue repo in AGENT.md, then run gh auth
status`, given when call 1 answers `repository: null` with a `NOT_FOUND` on `["repository"]` (`failureOf()`, line 58).
The `GitHub answered with an error` action is also different: the code says `Run pnpm status again; if it fails again,
run gh auth status` (#541 round 1, c7e7aa8; `scripts/github-state.test.mjs:308`), the table `Run pnpm status again`.

§5 says "The reason is one of fixed words", and §10 says the page will use "§5's reason words". A table that is short
one row and one action is a Contract that the build does not match.

**Proposed resolution.** Add the `repo-unreadable` row, and change the error row's action to the built words.

### AR-3 — The December answers change F-17 with no decision, and D-050 says the opposite

**Where:** F-17 §5 Claims, lines 432–436 ("the owner, 2026-12-13"); §4, line 296 ("the owner, 2026-12-14"); §4,
line 310 (#671); §8, lines 485–495; Out of scope, line 856.

Three rules in 0.6 rest on owner answers that no decision records:

- A local branch claims only with a `claim #n` commit above the base (the owner, 2026-12-13). D-050 (line 1410–1412)
  still says "a local or remote branch of that name claims the ticket as an open pull request does".
- Only the owner's open pull requests are named in Next (the owner, 2026-12-14).
- A review owed again leads Needs attention and moves it above In parallel (#671). D-050's Declined list (line 1420–1421)
  holds "ranking Needs attention", and F-17's own Out of scope still lists "Ranking Needs attention" (line 856).

The rules say to record a decision when it is made, and a decision that changes a feature says so with `Amends:`.
For #607 this was done with a dated line under D-050 (line 1404). §8 describes D-050 and does not mention the
December answers. A reader of D-050 today gets the claim rule wrong.

**Proposed resolution.** The owner records the three answers. Either add a dated line under D-050, as #607's was, or a
new decision with `Amends: F-17`, and §8 names it. Change Out of scope to "Ranking Needs attention, bar a review owed
again (§4)". Whether the claim-commit change needs the owner's words, or only a pointer to #761's body, is the
owner's call.

### AR-4 — The Wait and Clear rows leave In parallel empty online

**Where:** F-17 §4, lines 286–287 (the Wait and Clear rows); §3, lines 238–241 (rules 2 to 4); Known limitations,
lines 655–656.

Both rows give the main step's files as unknown. By §3 rule 3 and `overlap()`, unknown meets every file, so no
candidate that writes a file is taken (`plan.mjs:80`, `:88`). The Wait row's who is `you`, so the owner is busy by
§1's person rule, and no owner thing is taken either (`plan.mjs:89`). Under Wait, the owner is told to wait, and status
offers nothing else: not a risk test, an open question in the PRD, or an owed check. Under Clear, it offers nothing that
writes a file.

Known limitations (line 655–656) says only "Offline … an agent main step with unknown files offers no file-writing
thing beside it". Online, the same happens for these two rows. Both are common states: Clear is the row whenever no
leaf is ready. Escalated to S2 because these are the states #445 asked about: "what can safely … be done next in
parallel".

**Proposed resolution.** Give the Wait row files `[]` and a who that is not the owner's work, so the owner's other
work can be offered beside it; it asks nothing of anyone. For the Clear row, either name files `[]` too (clearing a
`Blocked by` line edits GitHub, not the tree) or add one Known limitations line that says both rows offer nothing that
writes a file, as an accepted cost.

### AR-5 — §1's who rule and the AR-13 wording that was due in step 1

**Where:** F-17 §1, line 135 (the who list) and lines 162–164 (the person rule); Build map, lines 841–844.

§1 says the owner is busy when "the main step's who, read from §4's table (never from `STEPS`), is `you`, `yours` or
`you and an agent`". §4 (line 298–299) says the cases outside its table take who "from `STEPS`", and `next()` does so
(for example `STEPS[2].who`, which is `yours`). So "never from `STEPS`" is false. The who list on line 135 has no
`yours`; `owed.mjs:13` does.

The Build map's paragraph "From the 0.2 review, wording that rides a step" (line 841–844) said step 1 would fix both,
and step 4 would add §6's waits column. 0.6 added the column. Step 1 shipped long ago, and its wording is still not
applied. The paragraph still reads as pending.

**Proposed resolution.** Apply AR-13's step-1 wording to §1: add `yours` to the list, and say the main step's who
comes "from §4's table, which takes `STEPS` for the cases it does not list". Mark the Build map paragraph done, or drop it.

### AR-6 — The owed-checks Next row's condition and its list

**Where:** F-17 §4, line 289 (the owed-checks row).

0.5 said "every started item has check lines and at least one owes an `Owed:` line". 0.6 says "every started item has
nothing left but `Owed:` lines, at least one". Read plainly, an item with no check line at all has nothing left, so it
qualifies. In the code it does not: `ci/status.mjs:610`–`613` gives such an item `null`, and the row is not chosen,
since that item "may still be open" (line 607). A check line under a moved or placeholder item (`stray`, line 612)
also keeps the old row; §4 does not say so.

The row's text shows `{#a, #b, and M more}`. The code prints up to three numbers before "and M more"
(`at.slice(0, 3)`, line 617).

**Proposed resolution.** Write the condition as built: "no leaf offered, no unstarted item, every started item not
moved has check lines and all of them are `Owed:`, at least one, and no check line sits under a moved or placeholder
item". Show the list as `{#a, #b, #c, and M more}`.

### AR-7 — Fit names the wrong file for one number, and misses `github-lines.mjs`

**Where:** F-17 Fit, lines 92 (Numbers) and 96–100 (New).

"The 2 days after which a quiet claiming branch is named stale is one constant in `ci/checks/lib/github-state.mjs`."
The constant is `QUIET_MS` in `ci/checks/lib/github-lines.mjs:20`. `github-state.mjs` has no such constant.

`github-lines.mjs` holds status's side of the read: whether to read, the child, local branches and the claim commit,
the plan's inputs, every §5 and §6 line, the Next row inputs and an owed row's wait. The doc names it nowhere. A
reader looking for §5's Claims or §6's lines in `github-state.mjs`, as Fit and §5's heading say, will not find them.

**Proposed resolution.** Fix the Numbers line. Name `github-lines.mjs` under New, and in §5's opening ("status runs
`github-state.mjs` as a child; `github-lines.mjs` turns its answer into lines and the plan's inputs").

### AR-8 — Local branches are not read offline

**Where:** F-17 §5 Claims, lines 437–438; §9, line 557 ("offline, the same branch claims").

"Local branches are read with `git for-each-ref refs/heads` through `trustedGit()`, online and offline." D-050 says
the same ("Local branches are read with git, always"). As built, `localBranches()` and `holdsClaim()` run only inside
`fromGitHub()`, which status calls only when the read succeeded (`ci/status.mjs:440`–`447`). Offline, nothing reads a
local branch. There is no visible effect today, since offline there are no leaves to claim (§3, line 222). But §9's
case "offline, the same branch claims" cannot be tested as written: the test at
`scripts/github-state.test.mjs:196` checks only that no `stale-claim` line is printed.

**Proposed resolution.** Say local branches are read when GitHub was read. Change §9's case to "offline, no
`stale-claim` line". Bring D-050's sentence along in the same change as AR-3.

### AR-9 — A zero linked count does not mean no open pull request is linked

**Where:** F-17 §5, lines 446–448 (quiet claims); Threat model, lines 637–638.

"… the leaf's `closedByPullRequestsReferences` count is 0, so no one's open pull request is linked to it (AR-2)." #761's
body records a live check on 2026-12-13: the count holds only pull requests linked by a closing keyword, into the
default branch. A collaborator's `Part of #n` pull request, or a stacked one, is not counted. So a quiet claim on a
leaf a collaborator is working on can still be called stale. The Threat model's "A linked pull request of theirs only
keeps a quiet claim from being called stale" has the same gap.

**Proposed resolution.** Write it as built: "the count of open pull requests linked to it by a closing keyword is 0".
Add a Known limitations line: a collaborator's `Part of` or stacked pull request does not keep a claim from being
called stale; the owner's own are read by body, so theirs do.

### AR-10 — Other-repository sub-issues and closing issues

**Where:** F-17 §5 "What is read", lines 369–372 and 381–384; §4, line 288 (the close row).

Call 1 reads `repository { nameWithOwner }` on each closing issue and each sub-issue (`github-state.mjs:83`, `:90`).
One in another repository is held back: its number would read as this repository's (`:114`, `:126`, `:210`). An item
with such a sub-issue never reads as done (`elsewhere`, `github-lines.mjs:208`). §5 lists neither field nor the rule, and the close row says only "every leaf done or dropped". `scripts/github-state.test.mjs:314` and `:448` hold
the behaviour.

**Proposed resolution.** Add the field to §5's call 1, one sentence for the hold-back, and "no sub-issue in another
repository" to the close row's condition.

### AR-11 — A shipped feature doc owed again

**Where:** F-17 §4, line 310.

"For the PRD or a feature doc it is that kind's own line with new text." The feature doc's own line is
`feature-review`, which status builds only for the docs `owedReviews()` lists, and that list leaves out shipped docs
(`spec-review.mjs:45`–`48`). A shipped feature doc whose reviews all name an older version gets the generic line
(`ci/status.mjs:694`), with "It blocks nothing status tracks".

**Proposed resolution.** "For the PRD, or a feature doc not shipped, …".

### AR-12 — No Acceptance line or §9 case for 0.6's new behaviour

**Where:** F-17 Acceptance, lines 686–793; §9, lines 524–557.

0.6 adds Contract text for five behaviours. Only the claim commit gained an Acceptance word (line 766) and a §9 case
(line 553). These have neither:

- an owed row's wait on its item issue's `Blocked by`, and on an unknown issue offline (#706);
- a review owed again leading Needs attention, above In parallel (#671);
- the Wait row;
- the Clear row "whatever else is open";
- the Finish row naming only the owner's pull requests.

Each has a test: `scripts/github-state.test.mjs:274` (owed wait), `:424` (Wait and own-only naming), `:453` (Clear),
and `scripts/r1.test.mjs:552`–`554` with `ci/fixtures/status/feature-review-owed` (#671). So the build is held, and the
doc does not say so. The 0.6 Changes line also does not mention the Acceptance edit it makes.

**Proposed resolution.** One Given/Then for each, worded as the test checks it, and one §9 bullet each. Add
"Acceptance" to the 0.6 Changes line.

### AR-13 — §4's example block prints text the code does not

**Where:** F-17 §4, lines 264 and 271.

The first In parallel line ends "It blocks M2 closing.". A leaf pick prints "It blocks the active milestone closing."
(`plan.mjs:41`). The GitHub line reads "2 by other people (counted, not read)"; the code prints "(counted)"
(`github-lines.mjs:119`).

**Proposed resolution.** Copy both from the code's output.

### AR-14 — The 5-second budget was measured

**Where:** Known limitations, lines 680–681; Build map step 4, lines 832–835; Changes, line 923.

Known limitations says "The 5-second budget has no measurement yet". Step 4 (#541) shipped, and #761's Verification
records a timed `pnpm status` on slipway: GitHub read, 1.7 s. The Build map asked for "its time and counts in this
doc's Changes"; 0.6's Changes line has none. The child's own timeout is now 4,900 ms (the owner, 2026-12-14), so its
start and kill fit the budget; §5 says only "killed with `SIGKILL` at the limit".

**Proposed resolution.** Replace the limitation with the slipway figure and a pointer to #761's Verification. Record
no figure from any other project. Say in §5 that the child gets 4,900 ms of the 5 seconds.

### AR-15 — No `Verified against:` line for 0.6

**Where:** F-17 Contract, line 104 (`bff0897 2026-10-25`) and §5, line 318 (`833f538 2026-11-04`).

0.6 rewrites code-state claims in §2, §4 and §5 to match code that merged after both lines: #706, #671 and #541, the
last at 027b5ac. No line records that 0.6's claims were read against the code at a sha. L-18: "re-verify code-state
claims against main and date them".

**Proposed resolution.** Add `Verified against: 027b5ac 2026-12-14` for 0.6, naming the files read (`ci/status.mjs`,
`github-lines.mjs`, `github-state.mjs`, `plan.mjs`, `owed.mjs`). A `Verified against:` sha and date can change without
moving `Version:`.

### AR-16 — An owed row's wait, offline and with `after`

**Where:** F-17 §2, line 191 (the owed-check row's waits); §3, line 237 (rule 1); Known limitations.

Two consequences of the built waits are not said anywhere:

- An `after #m` or `after deploy` wait is a fixed phrase (`ci/status.mjs:480`). By rule 1 a fixed phrase is an open
  wait (`plan.mjs:62`). So the row is never offered In parallel and never marked startable until the owner removes
  the part, even when GitHub was read and #m is closed. `docs/milestones/TEMPLATE.md` line 53 says "Status does not
  check that until it reads GitHub", which suggests the read checks it. It does not.
- With no `after`, an owed row offline waits on "an unknown issue, since status did not read GitHub". Every run with no
  read is offline, the turn-end refresh among them, so `STATE.md` after a turn never offers an owed check beside Next.

**Proposed resolution.** Add both to Known limitations, or to §2's waits cell. File a follow-up for the template's
sentence ("Status never clears this part; remove it once the wait is over"), since this review edits no other file.
