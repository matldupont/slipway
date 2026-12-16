# Adversarial review — F-17 parallel plan 0.12

Reviewed: dev/features/parallel-plan.md @ 2352f54278e8c4278e444074a522ee03a5a305d8
Version line: Version: 0.12 (2026-12-16)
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
Review date: 2026-12-16
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

This session did not write or edit the document, and has no context from its author. F-17 has one ID and numbered
Contract sections, so each finding is located by `F-17 §n` (or the section name) and the line range at 2352f542.

**Scope.** One round, the 0.11 to 0.12 change only (`git diff origin/main...HEAD -- dev/features/parallel-plan.md`),
wording for #786. The rest of the doc was read for contradictions with that change only.

**What was read.** F-17 at 2352f542. The 0.8 and 0.10 reviews, for the findings 0.12 says it takes. D-050 in
`decisions.md`. The body of #786, with `gh`, as data. Slipway's own `docs/product/FRAME.md` is the unfilled template, so
there is no question to check F-17 against. F2 prints no line for this doc.

**How the code claims were checked.** At 2352f542, with `git show` and `git grep`: `notFoundOnly()` in
`ci/work-order.mjs`, `ci/checks/lib/github-state.mjs`, `ci/checks/lib/github-lines.mjs`, `KINDS` in
`ci/checks/lib/owed.mjs`, the MS1 codes in `ci/checks/meta/ms1-milestones.mjs`, the K1 `parked` codes, the two
`attention-*` fixtures, and the backstop test in `scripts/plan.test.mjs`. In the clean working tree at the same commit:
`node scripts/github-state.test.mjs` 50 pass, 0 fail; `node scripts/plan.test.mjs` 36 pass, 0 fail.

**What holds.** The `open-decision` cell, the split `unplannable` row and the two quoted "It blocks nothing status
tracks" lines match `KINDS` and what `form()` prints. The unknown-paths `review-unchecked` line is the text
`github-lines.mjs` prints for `unchecked: 'paths'`, and the too-many-blobs line is the other branch. The owed-checks
backstop names the two codes MS1 reports, each with the right reach. `parked` carries no `blocks.milestone` and is
rank 5. §9's two fixture rows match the fixtures' `expect.json`, and its backstop-test clause matches the test. The
sentinel block's closing issue is planted by the existing test. §10 now names `milestones` as an input the page passes.
§8's 2026-12-15 sentence and §4's pointer to §3 for near match their sources. No S0, S1 or S2 finding, and no security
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
| AR-1 | The all-or-nothing paragraph now credits the owner's 2026-11-04 amendment with a wider exception than D-050 records | S3 | author | none | |
| AR-2 | "Any answer without that shape fails the read" includes an answer with no errors, and a kept shape can still fail the read | S3 | author | none | |
| AR-3 | "or when one has no readable `Touches:`" is false for a closing issue in another repository | S3 | author | none | |
| AR-4 | The two new Acceptance `And` lines promise In parallel for any file-writing item, which the planner does not do | S3 | author | none | |
| AR-5 | §4 and Known limitations still name one exception to Needs attention's order; only Out of scope gained the fold | S3 | author | none | |
| AR-6 | Verify's S1 line lost its `(step 2)`, the slip the 0.10 review's AR-7 asked to undo on the line above it | S3 | author | none | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — The owner's amendment is narrower than the rule now hung on it

**Where:** F-17 §5, "All or nothing", lines 396–400.

The new text reads: "One answer is not a failure (#607; D-050's all or nothing, as the owner amended it on 2026-11-04):
a call whose every error has type `NOT_FOUND` and a `path` of `["repository", alias]`, for an alias the answer gives as
`null`." 0.11 said what the owner excepted; 0.12 deletes that clause and puts the code's wider shape directly after the
citation. D-050's line (`decisions.md:1414`) says: "all or nothing excepts a not-found item issue and a not-found
Blocked by number". A reader now takes the any-alias rule, `b{k}` included, as the owner's decision. It is what
`realGh()` does, not what the owner said.

**Proposed resolution.** Keep the one rule as built, and give each part its source: "The owner excepted a not-found
item issue and a not-found `Blocked by` number (#607, D-050, 2026-11-04). `realGh()` keeps those by shape, so it keeps
any answer whose every error …".

### AR-2 — The failure sentence is wider than the code, and "not a failure" is too

**Where:** F-17 §5, "All or nothing", lines 397–401.

"Any answer without that shape fails the read". An answer with no errors at all is without that shape, and it is the
success case. In the other direction, "One answer is not a failure: a call whose every error has type `NOT_FOUND` …
for an alias the answer gives as `null`. … whatever the alias": `realGh()` keeps such an answer, but `readGitHub()`
then throws `Fail('error')` when the null alias under `repository` is `pullRequests`, `refs` or `issues`
(`github-state.mjs:216`). Kept by `realGh()` and not a failure are two different things.

**Proposed resolution.** "An answer with errors is kept by `realGh()` only when every error … . Any other answer with
an error fails the read. A kept answer still fails the read when it lacks a field the model needs."

### AR-3 — A closing issue in another repository does not make a hold unknown

**Where:** F-17 §5, the per pull request list, lines 490–492.

"what it holds (its changed paths and the `Touches:` entries of the issues it closes; unknown when its changed paths
are, when a closing issue was not read, or when one has no readable `Touches:`)". `prOf()` tests `Touches:` only on
closing issues in this repository, and does not count one elsewhere as unread (`github-state.mjs:138`–`144`): "An issue
in another repository adds nothing". As written, a pull request closing another repository's issue with no `Touches:`
line holds every file. It holds its changed paths only. The 0.8 review's AR-4 named this point beside the two that
were taken.

**Proposed resolution.** "its changed paths and the `Touches:` entries of the issues of this repository it closes; …
or when one of those has no readable `Touches:`".

### AR-4 — The Wait and Clear `And` lines can fail on correct code

**Where:** F-17 Acceptance, lines 948 and 955.

"And a file-writing item status owes, sharing no file with the claim, is listed in In parallel" (and the Clear twin,
"sharing no file with work in progress"). §3's rule needs more than that: rank 1 to 4, waits on nothing, the person
rule and the cap; and §4 never offers a review owed again. An open decision writes `decisions.md`, shares no file and
is rank 5, so it is never listed, and these lines say it is. The two tests that hold this use a rank-3 doc's review and
question (`scripts/github-state.test.mjs:623`–`655`).

**Proposed resolution.** "And a file-writing item status owes that §3 can offer (the review of a feature doc, say),
sharing no file with …, is listed in In parallel".

### AR-5 — Two of the three "bar one" lines were not changed

**Where:** F-17 §4, "Needs attention keeps today's kind order", line 364; Known limitations, line 773.

0.12's Changes line says it takes the 0.10 review's AR-6, which named three places. Out of scope now reads "bar a
review owed again (§4) and the fold of what blocks only later milestones (§3, §4)". §4 still reads "so a list reads as
before with its facts added, bar one case (#671)", and Known limitations still reads "Needs attention keeps today's kind
order, bar a review owed again (§4); only In parallel is ranked." With the fold, a list does not read as before: lines
leave it and a count is added last.

**Proposed resolution.** Add "and the fold of what blocks only later milestones (§3, the fold line above)" to line 364
and the same to line 773.

### AR-6 — One Verify line gained its step and the next lost its own

**Where:** F-17 Verify, line 966.

0.12 restores "(step 1, #612)" on the `plan.test.mjs` line and, in the same edit, rewrites the S1 line from "every
status case, the five new ones included  (step 2)" to "every status case, attention-folded and -unfolded included",
with no step. The other step-owned lines carry theirs, and the five step-2 cases are no longer mentioned.

**Proposed resolution.** "every status case, the five new ones and #612's two included  (step 2, #612)".
