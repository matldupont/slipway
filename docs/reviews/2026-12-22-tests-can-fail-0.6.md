# Adversarial review — F-13 tests can fail 0.6

Reviewed: dev/features/tests-can-fail.md @ e60b655c
Version line: Version: 0.6 (2026-12-22)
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

e60b655c is the head of a draft branch, not `main`. This session did not write or edit the document.

**The brief.** Most care on what 0.6 changed: proof by hand of a Swift test (D-067, #817), the mechanical entry on a
Swift-only change, and #816's lines on Swift test files. The rest of the document was read for contradictions with
those changes. This is the only round.

**What was read.** In full: the target, D-057, D-066 and D-067, `ci/checks/lib/tests-by-hand.mjs`,
`ci/checks/lib/swift-tests.mjs`, `ci/checks/lib/mutation-tests.mjs`, `ci/checks/lib/yaml-list.mjs`. In part: D-037, the
0.5 review, `ci/mutation.mjs`, `ci/checks/meta/mt1-tests-can-fail.mjs`, `ci/checks/lib/mt1-messages.mjs`,
`ci/checks/lib/mutation-git.mjs`, `ci/checks/lib/skips.mjs`, the by-hand tests and fixtures, `BOOTSTRAP.md` §4,
`process/intake.md` and `process/cold-review.md` on this step. `docs/product/FRAME.md` is the unfilled template in
slipway, so the document is read against `SLIPWAY.md`'s thesis, as it cites it.

**What was run.** `pnpm tests-can-fail`'s own command, in temporary projects made with the step's test helper and its
stand-in runner. No Swift tool was run: what Swift does with a disabled test is stated from how it is documented.

**Not argued.** D-067's two owner answers, which are placeholders on purpose, and the picks in D-037, D-057 and D-066.

**What held.** A full record passes, and one entry short fails, naming the test. An entry for another version of the
file proves nothing. A proven file does not pass an unproven one beside it. The mechanical entry excuses a Swift-only
change in the pull request that adds it, and the next one fails and says the entry is spent.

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
| AR-1 | 2 security findings are open (1 S1, 1 S3). Their detail went to the session that asked for this review | S1 | owner | #817 | |
| AR-2 | The Threat model's promise still counts two cases and says a pull request with none judged fails; 0.6 adds a third case and lets such a pull request pass | S2 | owner | #817 | |
| AR-3 | §4 does not place `not-proven` in `nothing-judged` or in the two shares; its table gives a result the code does not | S2 | owner | #817 | |
| AR-4 | A disabled or commented-out Swift test needs an entry saying how it failed, which no one can write truthfully; no way out is named | S2 | owner | #817 | |
| AR-5 | Hygiene: a value cut at ` #`, warnings from merged records, D-067 with no `Amends:` line, the Fit and `Verified against:` | S3 | owner | — | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — 2 security findings, counted only

**Where:** F-13. 1 is S1 and 1 is S3. Neither is fixed at the reviewed commit.

**Proposed resolution.** Settle both before #817 merges, or record the count in Known limitations with an issue number.

### AR-2 — The Threat model's promise was not moved with 0.6

**Where:** F-13 Threat model (802–806) and Contract §4 (618–619), against §4 (604–605, 610–611) and Acceptance
(1150–1157).

The promise says of tests the step does not judge: "naming is all it promises for those, but for two cases". The
second case is "a pull request with new tests and none judged fails (§4)". §4 repeats it: "a pull request the step
could judge nothing of is not a pass (D-037)". 0.6 makes both statements false:

- A `not-proven` test fails the pull request by itself, "whatever else was judged". That is a third case.
- A pull request with only Swift tests, each with an entry, exits 0. The step ran and judged none of them, as its own
  line says: "this step ran none of them". The Acceptance block asks for that exit 0.

The promise is the sentence a reader trusts, and D-067 changed what it guarantees.

**Proposed resolution.** Say three cases, the third being a test a record of its file leaves out. Say that a pull
request with new tests, none judged and none proven by hand, fails. Make the same change to §4's last clause.

### AR-3 — §4 does not say what `not-proven` does to `nothing-judged` or to the shares

**Where:** F-13 Contract §4 (608, 611–618, 625–629), against Acceptance (1159–1163).

The table's last row fires `nothing-judged` when there is "at least one new test, none in `tests`, and one in
`notJudged` for a reason the owner did not give". `not-proven` is in `notJudged`, and the list of reasons that never
make `nothing-judged` leaves it out. So for a Swift-only pull request with one entry missing, the table gives two
findings. The step gives one: a run with a partial record and no Vitest test printed `not-proven` alone.

The fixture `by-hand-partial` cannot tell the two readings apart, since it holds a judged Vitest test.

The shares have the same gap. §4 lists the reasons in the first share and those "in the second only", and
`not-proven` is in neither list. The code counts it in the second only.

**Proposed resolution.** Add to §4 that `not-proven` never makes `nothing-judged`, being its own finding, and that it
counts in the second share only. Pin it with a record that has no judged test.

### AR-4 — A test that cannot run needs a record of how it failed

**Where:** F-13 Contract §3.3 (324–325, 330–332, 336–338) and §5 `not-proven` (717–718); D-067, "every test recorded".

Each entry gives "`output` (the line the test failed with)". "Each test the step finds in the file, old ones
included", needs one. §3.3 says "a commented-out test needs an entry too". A test marked `.disabled` is found as well.
Neither runs in the version of the file the entry names, so neither has a line it failed with.

A run on a file with one live test proven, one disabled and one commented out failed on the last two. Each was told:
"Run it against broken code, see it fail, and add its entry". Enabling the test first makes another version of the
file, and the entry must name the final one. `process/intake.md` says never to write an entry for a test that was not
seen to fail. So the honest author is stuck, and a made-up line turns the step green. A record rests on its author's
word alone, so a rule that asks for a false one costs more here than elsewhere.

A Vitest test whose own call says skip is only a warning (§3.8), so the two runners also differ with no reason given.

**Proposed resolution.** State the way out in §3.3 and in the `not-proven` fix: delete the commented-out test, and
excuse the file with a date when a test in it is disabled. Naming a disabled test `skipped`, as for Vitest, is the
larger choice, and the owner's.

### AR-5 — Hygiene

**Where:** F-13, at the lines each bullet gives; D-067.

- **§3.3 (326–327)** says a line holding both kinds of quote is "kept whole", bare or inside either kind. A space and
  a `#` end it: `it's "x" #1 failed` written bare is read as `it's "x"`, with no error. Say so, or refuse the line.
- **§3.3 and Known limitations** do not say what happens to entries after their pull request merges. Every later pull
  request that changes a test gets one warning per file they name. `BOOTSTRAP.md` and `process/intake.md` say to
  remove them with the next record; the Contract does not.
- **D-067** has no `Amends: F-13` line, which `process/slipway-rules.md` asks of a decision that changes a feature.
  D-037 and D-057 have one.
- **Fit (122–126)** does not name `ci/checks/lib/tests-by-hand.mjs` or `ci/checks/lib/swift-tests.mjs`, both new.
- **Contract (130)** still reads "Verified against: 66a455b 2026-11-02", before every file 0.6 describes.

**Proposed resolution.** Fix each in the pull request that carries 0.6.
