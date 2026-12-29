# Adversarial review — F-17 parallel plan 0.16

Reviewed: dev/features/parallel-plan.md @ d15ec929a5e6a6399424d6cf9295e256dae82311
Version line: Version: 0.16 (2026-12-25)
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
Review date: 2026-12-25
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document, and has no context from its author. F-17 has one ID and numbered
Contract sections, so each finding is located by `F-17 §n` (or the section name) and the line range at d15ec929.

**Scope.** The 0.16 change only (`git diff 29fb3504 d15ec929 -- dev/features/parallel-plan.md`), and whether it fits
the rest of the document: the needed checks on a pull request's head commit, the two new `merge` rows, the wider read
in §5, their §9 and Acceptance cases, the Known limitations line, `Verified against:` and the Changes entry. What
earlier versions settled is not reargued.

**What was read.** F-17 at d15ec929, the 0.15 review, D-068, issue #871, `ci/checks/lib/head-checks.mjs`,
`github-state.mjs`, `github-lines.mjs`, `plan.mjs`, the `merge` row in `owed.mjs`, `.github/workflows/ci.yml`, the
part of the change in `/pr-review`'s `compute.ts`, the stub and the new and sentinel tests in
`scripts/github-state.test.mjs`. Slipway's frame is an unfilled template, so there is no question to check F-17
against. Of the lessons, only the names were read. F2 names no problem with F-17.

**What was run.** A throwaway script in a scratch folder ran status with the stub `gh` on three roots; AR-3 quotes it.
`node ci/checks/lib/github-state.mjs .` ran once against GitHub, read-only: GitHub accepted the new query. No test
suite was run.

**What holds.** The query in §5 is the one in the code. `meta` and `verify` are jobs of `ci.yml`, and `verify` is
skipped on a template repository. The three §6 texts match the code. A check name never reaches status's lines: the
read keeps only its own two words. `/pr-review` imports the same function. The §9 bullet for the needed checks has a
test for each state it names. No S0 or S1 finding, and no security finding.

One point of this review was passed to the owner privately.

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
| AR-1 | Changes says the next version takes lesson reviews (#741) into the Contract; 0.16 is that version and does not | S2 | author | none | |
| AR-2 | Check names are new GitHub text in the read, but no sentinel case plants one, and the Threat model says the test plants text everywhere | S2 | author | none | |
| AR-3 | The first new Acceptance case is false in three states its Given allows | S3 | author | none | |
| AR-4 | The needed checks are matched by name alone, and the document does not say what follows | S3 | author | none | |
| AR-5 | The "Do not merge" row is the owner's alone, though an agent can do both of its actions | S3 | author | none | |
| AR-6 | Three small gaps in wording: the 100-check cap, `Verified against:`, and Fit's New list | S3 | author | none | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — 0.16 is "the next version", and lesson reviews are still not in the Contract

**Where:** F-17 Changes, lines 1260–1265; §2's `lesson` row, line 226; §4's Next line table.

The 2026-12-24 entry says of #741: "built ahead of the Contract, whose `lesson` row and Next line table do not say it
yet: the next version takes it in." 0.16 is the next version. It changes neither. At d15ec929, `ci/status.mjs` puts
lesson reviews on the Next line and prints the displaced step under `**Then:**`. §4 lists the Next line's cases and
has none for this. §2's row still reads "Review the lesson". So a reader of 0.16 gets a promise that has lapsed, and a
Contract that disagrees with the code.

**Proposed resolution.** Either take #741 into §2 and §4 in this version's line of work, or add a Changes line saying
0.16 does not take it in and naming the issue that will. The second moves no `Version:`.

### AR-2 — No case holds that a check name is never printed

**Where:** F-17 §9, lines 677–681; Acceptance, lines 989–992; Threat model, lines 783–785 and 798–800.

§7 lists "a check name" among the things status never prints. Before 0.16 the read took no check name. It now takes
each one. §9 says a sentinel is planted "where GitHub's text reaches the child", then lists the places. A check name
is not among them, in §9, in Acceptance, or in the test. The Threat model says: "The sentinel test of §9 plants text
everywhere it flows … and holds it." That is no longer true. The code is right today, since it prints its own two
words, but a later change to print the name GitHub returned would break no case.

The "Bounded" line lists each cap on the read and does not list the new one, 100 checks a pull request.

**Proposed resolution.** Add "a check name" to §9's list and to the Acceptance case, with a check whose name is a
sentinel in the sentinel test. Add "100 checks each" to "Bounded". This edits §9 and Acceptance.

### AR-3 — The first Acceptance case needs three more conditions

**Where:** F-17 Acceptance, lines 973–976, beside the case at lines 978–979.

"Given a ready, green, mergeable pull request of the owner's whose head commit has no successful `verify` … Then Needs
attention has "(you) Do not merge #{n} yet: `verify` has not passed …"". The Given allows three states where this is
false:

- A template repository. The next case says the line is then "Merge #{n} yourself".
- No successful `meta` either. The line then reads "`meta` and `verify` have not passed".
- A pull request that closes an open issue of the active milestone, beside an agent main step. The row is rank 1 and
  writes no file, so it is a pick. In the run, it printed under **In parallel**, not under Needs attention. With a
  pull request that closes nothing, it printed under Needs attention.

The code follows §3 and §6, so only the case is wrong.

**Proposed resolution.** Add to the Given: "in a repository not marked as a template, with `meta` passed". Change the
Then to "status prints …", or add "that closes no issue of the milestone". This edits Acceptance.

### AR-4 — The checks are matched by name alone

**Where:** F-17 §6, lines 590–596; Known limitations, lines 809–810.

§6 calls the needed checks "`meta` and `verify`, two jobs of `ci.yml`". The read matches each run by its name. One thing
follows that the document does not say: a project whose CI names those jobs otherwise gets "Do not merge" on each ready,
green pull request. Neither action in the line clears it.

Known limitations says only that the line looks for those two checks alone.

**Proposed resolution.** One sentence in Known limitations: status knows the two checks by name, so a renamed job
always holds the line. That edits no Contract, Acceptance or Verify.

### AR-5 — Who acts on "Do not merge"

**Where:** F-17 §6, line 584, beside the `red-check` row; §1's person rule.

The second `merge` row is `you`. Its action is "Re-run all jobs of its CI run, or push a commit", and an agent can do
both. The `red-check` row, the nearest case, is "you or an agent". As `you`, the row takes the owner's one place in In
parallel. While the owner is busy, it is never offered, so a fix an agent could make waits for the owner. The first
and third rows are rightly the owner's: one merges, and the other asks for a look before a merge.

**Proposed resolution.** Make the second row "you or an agent", or say in §6 why it stays the owner's. The first edits
the Contract.

### AR-6 — Three small gaps in wording

**Where:** F-17 §5, lines 522–523; `Verified against:` above §1; Fit, "New", lines 96–101.

- §5 says "A pull request with more than 100 checks on its head commit gets the third `merge` row". A draft or red one
  gets no `merge` row. Add "that would otherwise get a `merge` row".
- The new `Verified against:` line names `github-state.mjs` and `github-lines.mjs`. §6 also states what `ci.yml` holds:
  its two jobs, and that `verify` never runs on a template. Name `ci.yml` there too.
- "New" lists the planner and the two GitHub modules. It does not list `ci/checks/lib/head-checks.mjs`, which 0.16
  adds and §6 names.

**Proposed resolution.** Take all three with the next edit that moves the version. The second and third move none.
