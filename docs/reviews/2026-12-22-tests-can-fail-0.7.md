# Adversarial review — F-13 tests can fail 0.7

Reviewed: dev/features/tests-can-fail.md @ 899949c4
Version line: Version: 0.7 (2026-12-22)
Supersedes: docs/reviews/2026-12-22-tests-can-fail-0.6.md
Supersedes: docs/reviews/2026-11-02-tests-can-fail-0.5.md
Supersedes: docs/reviews/2026-11-02-tests-can-fail-0.4.md
Supersedes: docs/reviews/2026-10-13-tests-can-fail-0.3.md
Supersedes: docs/reviews/2026-10-12-tests-can-fail-0.2.md
Supersedes: docs/reviews/2026-10-09-tests-can-fail-unversioned.md
Review date: 2026-12-22
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

899949c4 is the head of a draft branch, not `main`. This session did not write or edit the document, and had not
reviewed it before.

**The brief.** The whole document, with most care on what changed since e60b655c: an entry of `ci/tests-by-hand.yaml`
counts only in the pull request that adds it. This is the last round.

**What was read.** In full: the target, the 0.6 review, D-037, D-057, D-066, D-067, `ci/checks/lib/tests-by-hand.mjs`,
`ci/checks/lib/swift-tests.mjs`, `ci/checks/lib/mutation-tests.mjs`, `ci/checks/lib/mutation-git.mjs`,
`ci/checks/lib/yaml-list.mjs`, `ci/checks/meta/mt1-tests-can-fail.mjs`, and the by-hand and Swift-name tests. In part:
`ci/mutation.mjs`, `ci/checks/lib/mt1-messages.mjs`, `ci/checks/lib/skips.mjs`, `ci/checks/lib/gate-files.mjs`,
`process/harness/settings.json`, `BOOTSTRAP.md`, `process/intake.md`. `docs/product/FRAME.md` was not read: the 0.6 review
records it as the unfilled template in slipway.

**What was run.** The step's own command, in temporary projects made with its test helper and its stand-in runner; the
by-hand and Swift-name test parts, `scripts/mt1.test.mjs` and PC1, all green. No Swift tool, no real Vitest and no full
`pnpm meta` was run.

**Not argued.** D-067's two owner answers, which are placeholders on purpose, the `## Decisions` section added to the 0.6
review, and that a file with a disabled Swift test cannot be proven by hand.

**What held.** With an entry already on the base, a proven test taken out and put back fails. It still fails when the
entries are reordered, requoted, given a comment or have their fields in another order, and when one of two equal
entries is removed. A test file renamed with the same content fails on its old entries. A branch that merges `main` after
the entry landed there gets no proof from it. The mechanical entry is called spent in the next pull request that changes a Swift test. In
every run where an entry counted, `ci/tests-by-hand.yaml` was in the pull request's diff.

**The 0.6 findings.** AR-3, AR-4 and AR-5 are settled in the document, and in the code where they touch it. AR-2 is settled
but for one clause (AR-1 below). AR-1 was given as a count: the case the brief describes is closed, and this review cannot
speak for the other one, whose detail it was not given.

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
| AR-1 | The Threat model and §4 say a pull request with no test judged or proven fails unless the owner gave the reason; one whose only new test is skipped passes | S2 | owner | #817 | #826 |
| AR-2 | 1 security finding is open (S3). Its detail went to the session that asked for this review | S3 | owner | — | #817 |
| AR-3 | Fit says steps 1 to 3 are built and the verdict is planned; steps 4 and 5 are built too | S3 | owner | — | #817 |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — The third case of the promise leaves out the skipped test

**Where:** F-13 Threat model (819–824) and Contract §4 (634–635), against §4 (626–629, 644–645), Acceptance (1167) and
D-037 (amended 2026-10-13).

The Threat model promises: "a pull request with new tests, none judged and none proven by hand, fails unless the owner
gave the reason (§4)". §4 ends on the same words: it "is not a pass (D-037) unless the owner gave the reason".

§4 also names two reasons that never make `nothing-judged` and that the owner did not give. "Neither does `skipped`,
which is the test's own text. Neither does `out-at-base`". It lists both apart from "the reasons the owner gave" when it
counts the shares. Acceptance asks for exit 0 on a record whose new tests are all skipped, and D-037 says a skipped test
never counts against a pull request.

A run shows it. A pull request added one test file with one test, `it.skipIf(…)`, which the stand-in runner listed and
then reported as skipped. The step exited 0 with "1 new tests: 0 passed, 0 failed, 1 not judged." No file the owner is
asked about had changed.

The behaviour is the one D-037 picked. The promise is what is wrong, and it is the sentence a reader trusts. 0.7
rewrote it to answer AR-2 of the 0.6 review.

**Proposed resolution.** In both places, end the clause: "unless the owner gave the reason, or each test left is skipped by
its own text or was already out at the base". No code changes.

### AR-2 — 1 security finding, counted only

**Where:** F-13. It is S3, and it is not fixed at the reviewed commit.

**Proposed resolution.** Settle it on #817, or record the count in Known limitations with an issue number.

### AR-3 — Fit describes a build two steps behind

**Where:** F-13 Fit (97–98, 101–102, 110–112, 117–122), against Changes (1527, 1530).

Fit opens "Steps 1–3 are built (#630, #631, #632)", and has the verdict "Planned: will report through `report()`". The
Changes list says step 4 was built in #633 and step 5 in #634, and the verdict, its green fixture and the root script are
in the reviewed commit. 0.7 added a "Built (#817)" line between the Planned ones, so a reader is told that a record is
built for a verdict that is not.

**Proposed resolution.** Say steps 1 to 5 are built, and turn each Planned line and each "will be" under Numbers into what
the build does.
