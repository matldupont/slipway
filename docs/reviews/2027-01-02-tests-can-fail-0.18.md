# Adversarial review — F-13 tests can fail 0.18

Reviewed: dev/features/tests-can-fail.md @ b68ac67a
Version line: Version: 0.18 (2027-01-02)
Supersedes: docs/reviews/2027-01-02-tests-can-fail-0.17.md
Supersedes: docs/reviews/2027-01-02-tests-can-fail-0.16.md
Supersedes: docs/reviews/2027-01-02-tests-can-fail-0.15.md
Supersedes: docs/reviews/2026-12-29-tests-can-fail-0.14.md
Supersedes: docs/reviews/2026-12-23-tests-can-fail-0.10.md
Supersedes: docs/reviews/2026-12-23-tests-can-fail-0.9.md
Supersedes: docs/reviews/2026-12-23-tests-can-fail-0.8.md
Supersedes: docs/reviews/2026-12-22-tests-can-fail-0.7.md
Supersedes: docs/reviews/2026-12-22-tests-can-fail-0.6.md
Supersedes: docs/reviews/2026-11-02-tests-can-fail-0.5.md
Supersedes: docs/reviews/2026-11-02-tests-can-fail-0.4.md
Supersedes: docs/reviews/2026-10-13-tests-can-fail-0.3.md
Supersedes: docs/reviews/2026-10-12-tests-can-fail-0.2.md
Supersedes: docs/reviews/2026-10-09-tests-can-fail-unversioned.md
Review date: 2027-01-02
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

b68ac67a is the next head of draft pull request #904, for #658. This session did not write or edit the document or the code.

**The brief.** The whole document, hardest on what the reviews of 0.16 and 0.17 did not read closely: §3.1 to §3.4, §3.6 to §3.9, §6 to §8, the
Swift and by-hand rules, and whether Acceptance holds them.

**What was read.** The document in full. In full too: `ci/mutation.mjs`, `ci/checks/meta/mt1-tests-can-fail.mjs`, and in `ci/checks/lib/`
`mutation-tests.mjs`, `mutation-judge.mjs`, `mutation-compare.mjs`, `mutation-calls.mjs`, `mutation-processes.mjs`, `runner-call.mjs`,
`runner-output.mjs`, `mt1-messages.mjs`, `tests-by-hand.mjs`, `swift-tests.mjs` and `mutants.mjs`. In part: `mutation-git.mjs`, `workspace.mjs`,
`skips.mjs`, D-037, D-067, `BOOTSTRAP.md`, `process/intake.md`, the tests of the step, and the earlier reviews.

**What was run.** All of it with the code of b68ac67a, on made-up projects and the stand-in runner.

- 11 small projects through `pnpm tests-can-fail`'s own command (AR-1, AR-2, AR-4, AR-5, AR-6, AR-7).
- 2 made-up lists of changes through the function that orders them (AR-3).
- 23 short Swift texts through the reader, for the rules of §3.3.
- `by-hand.part.mjs`, `packages.part.mjs`, `limits.part.mjs` and `swift-names.part.mjs` of `scripts/mutation/`: 49 tests, all green.

**The reviews of 0.16 and 0.17.** Their 16 findings are in #903. 0.18 answers none of them, so they still stand and are not repeated here.

**What held.**

- 0.18's own change. The code prints the words of §5, and the sentence and its fix are under 160 characters without the path.
- The Swift rules of §3.3. Each of the 23 texts gave the names, or the `kind`, that the rules ask for.
- The by-hand rules: one entry for each test, the present blob, entries counted whole, and a fault on the base.
- §3.6: 3 levels, the closed list of support names, and a helper as a path to product code.
- §3.10 names each field that the run returns. §6's limits and the class of its two files are as written.
- §8's recordings: a listing, a passed result and each kind of failure it names, for Vitest 4 and for 5.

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
| AR-1 | A changed test file outside every package is red, and no excuse reaches it | S2 | | | #903 |
| AR-2 | `kills-nothing` says that a test passed when it failed | S2 | | | #903 |
| AR-3 | The pull request's own lines are not tried first | S2 | | | #903 |
| AR-4 | The Contract does not say which arguments of a `test` script stop the run, and nor does the message | S2 | | | #903 |
| AR-5 | A new major version of Vitest stops a project, and §8 says something else | S2 | | | #903 |
| AR-6 | The mechanical entry cannot be used again until an earlier pull request takes the old one out | S3 | | | #903 |
| AR-7 | The scenario on a commit that changes no test file is not true of a source change | S3 | | | #903 |
| AR-8 | Two messages of §5 do not fit its own rules | S3 | | | #903 |
| AR-9 | Four sentences that the code does not follow, or that leave a case out | S3 | | | #903 |

## Findings

### AR-1 — A changed test file outside every package is red, and no excuse reaches it

**Where:** F-13 §3.3 (lines 384–385), §3.7 (lines 669–673 and 683–687), §4 (lines 805–816), §5 (lines 885–887), and Build map step 3 (lines 1844–1846).

§3.7 says: "An unexpired entry in `ci/exceptions.yaml` with the id `tests-can-fail#<test file>` leaves that file's tests not judged, `excused`". It
names no exception. The code asks first whether the file is in a package. When it is in none, the file is `no-package`, and its entry is never read.

The case that was run: a workspace whose root is no package, and a pull request that adds only `scripts/a.test.mjs`, a test for Node's own
runner. It was exit 1 with `nothing-judged`. The fix says to "excuse a test file in `ci/exceptions.yaml` with a date". With that entry added,
the run was the same, word for word. It was the same with `tests-can-fail#mechanical`, though §3.7 says that "every new test of the pull request"
is then `mechanical`. It was the same with `tests-can-fail#other-runner`. A `keep-out:` names a file of a package, so it cannot name this one.

So the one way out is to move the file. The Build map carried the other answer from the review of 0.3: such a file "is named and counted and is no
finding by itself". The test behind that line has other changed tests beside it and reads only the reason, so it stays green. §4 does not
place `no-package` either. It is in neither list of reasons for the two shares.

**Proposed resolution.** Read the file's entry and the mechanical one before `no-package`, as the code does for a Swift file. Place `no-package` in §4.
Add one scenario: a pull request that changes only such a file is red, and is exit 0 with its dated entry.

### AR-2 — `kills-nothing` says that a test passed when it failed

**Where:** F-13 §3.9 (lines 719–724), §3.10 (lines 748–749), §4 (line 789), §5 (lines 858–860), Known limitations (lines 1190–1191), and Build map
step 3 (lines 1821–1823).

§5's words are: "passed on all {n} changes made to the code it imports". §4 prints them for each test with `failedOn` null and no crash. Two kinds of
failure leave a test like that, and it did not pass on those changes:

- A failure that timed out. §3.9 says that it does not count. The record keeps nothing of it.
- A failure whose first word is not an error's name. The record keeps how many, and the last word. No message reads either field.

Both were run. In each, the test failed on a change to the line it checks. In each, the message was "passed on all 5 changes", with the fix "Write an
assertion on what the code returns or does". The test may have that assertion already.

The second kind is in the table of §3.9 the other way round. The table says that "any error not named below" counts, and it names no such failure below.
Only the Build map says that it "counts for nothing and is named". It is named in the record, which nobody reads.

Known limitations adds a third version. It says that a test whose only effect is to break the file's loading, or hang it, "is named
`kills-nothing`". When that is true of every change, §3.6 says `every-change-dropped`.

**Proposed resolution.** Add the row to §3.9's table. Give `kills-nothing` other words when the test failed in a way that does not count: how many
times, and the last word or "timed out". Keep the count of time-outs in the record. Name both outcomes in Known limitations.

### AR-3 — The pull request's own lines are not tried first

**Where:** F-13 §3.6 (line 656), §3.9 (lines 705–711), and Build map step 3 (lines 1836–1837).

§3.9 says: "the pull request's own lines first, then by kind as in §2, taking turns across the subjects". §3.6 says it again. The code goes by kind
first. Every `body` change comes before any other change, and own lines come first only inside each kind and each subject. Two lists were run:

- One subject with 4 functions, where the pull request adds the last line. That line has a `body` change and an `operator` change. The `operator` one
  came last, after the `body` changes of the 3 old functions.
- Two subjects, one old with 20 functions and one all new with 40. The 30 turns went 15 to each. So 15 changes to old lines were tried, and 25
  `body` changes on the pull request's own lines were not.

The second is where it costs. A test of a new function past the cap is `kills-nothing`, while turns went to code the pull request did not touch. The
document's order would have tried 30 of the 40. The test for this order has one own line with one `body` change, so both orders pass it.
No Acceptance line holds the order.

**Proposed resolution.** Pick one. Order own lines across subjects before the rest, as the text says. Or write what the code does: by kind, then in
turns across the subjects, with own lines first in each. Then add one scenario with two subjects and a cap.

### AR-4 — The Contract does not say which arguments stop the run

**Where:** F-13 §3.3 (lines 325–348), and Build map step 3 (lines 1827–1830).

The table says that `vitest [run] [arguments]` is read as "the runner, with those arguments". The text below it lists what is not read: a character, a
first word, a `node` path, and some odd names of flags. It then speaks of "a refused option", and no sentence says which options are refused.

`vitest run --coverage` and `vitest run src` fit the table and break none of the listed rules. Both were exit 2. The code refuses 8 flags by name, each word
left behind as a filter, each path that leaves the package, and some flags written together. Only the Build map names part of this, as work to check.
The acceptance block on `runnerCall()` has none of them.

The message does not help. It says that the script "is not a plain call to the test runner", and quotes it. The reader of the script knows the
reason, such as "it leaves src behind as a filter", and the step drops it. For a `run:` entry with the same fault, the message does give the reason.

**Proposed resolution.** List in §3.3 the options and the words that are refused, each with its reason in a few words. Print the reason in the message.
Add `vitest run --coverage` and `vitest run src` to the acceptance block.

### AR-5 — A new major version of Vitest stops a project

**Where:** F-13 "The test runner" (lines 165–168), §8 (lines 1028–1030), §5 (lines 988–989), Known limitations (line 1186), and Build map step 3 (lines
1821–1823).

§8 says that an output which is not as recorded is exit 2, "so a runner release that moves a field is named as that and not as a fault in the
pull request". A reader takes from this that a new release works until it moves a field. It does not. The step refuses each major version it has no
recording of, before any call to the runner. Only the Build map says so.

The case that was run: a package on Vitest 6.0.0, and a pull request that changes only a readme in that package. It was exit 2. The
message was: "`app` has Vitest 6.0.0, and this step was written for Vitest 4 and 5. It reads the runner's output only as recorded for those." It gives
no next action, and §5 does not have its words.

By reading the code, no entry in `ci/exceptions.yaml` avoids this once the pull request changes more in that package than excused test files. So the one that
moves a project to the next major is red, and so is each later one that changes code there. It lasts until slipway ships a recording and the project takes it. Known
limitations has "Vitest 4 and 5 only", and not this cost.

**Proposed resolution.** State the rule in §8, and the cost in Known limitations. Give the message its action: take the newest slipway, and until then the
owner decides. Put its words in §5.

### AR-6 — The mechanical entry cannot be used again at once

**Where:** F-13 §3.7 (lines 683–690), and §3.3 (line 422).

§3.7 says that the entry counts "when this pull request's diff adds the line holding that id". The code does not read the diff. It asks whether
the base has an entry with that id. So an old entry on the default branch stops the next one. A second rename that gives the entry a new reason and a new date
was run: the entry was "spent", and the tests were judged. Taking the old entry out and writing a new one in the same pull request is no better, since
the base still has the id.

The author needs an earlier pull request that only takes the old entry out. Neither §3.7, the message nor `BOOTSTRAP.md` says so. §3.3 also says that a
by-hand entry is compared "as the mechanical entry does". That one is compared whole, so an edited by-hand entry counts as new.

**Proposed resolution.** Write "when the base has no entry with that id". Say that an old entry is taken out and merged first. In §3.3, drop the
comparison with the mechanical entry, or say where the two differ.

### AR-7 — A commit that changes no test file can call the runner

**Where:** F-13 Acceptance (lines 1411–1415).

The scenario is given "a commit that changes no test file". It says that "the stand-in runner is never called and nothing is installed". Since #685, a
change to a source file can run the tests that use it, on the base and on the head (§3.5). A commit that changes only `cart.ts` was run: it was
exit 0, and 1 test file was run on both. The test behind the scenario changes a file under `docs/`, and its name says "and nothing a package holds".

**Proposed resolution.** Write "a commit that changes no test file and nothing in a package". This is not the readme scenario, which #903 has.

### AR-8 — Two messages of §5 do not fit its own rules

**Where:** F-13 §5 (lines 854–856, 899–902 and 910–913), and Changes (lines 2129–2131).

- **A use the step cannot follow.** 0.18 took out "so a test left out there cannot be seen". The other three `unreadable` messages each say why the file
  is red, and this one no longer does. Changes gives the length "with its path" as the reason, and §5 now says that the path is not counted.
  Without the path there is room for a short reason.
- **`excuse-expired`.** §5 says "the excuse for a package off Vitest". The code prints "the excuse for tests off Vitest, Swift ones included". It also prints
  the bad date, which §5 leaves out. With a date that is no real day, the sentence for `#other-runner` is over 180 characters, with no
  path in it. §5 allows 160.

**Proposed resolution.** End the first with "so a test there can be missed". Take the code's words for the second into §5, and shorten them to fit.

### AR-9 — Four sentences that the code does not follow, or that leave a case out

- **§3.8 (lines 692–693).** "When a new test is red, the same test files are run once more, in the same order". The code runs again only the files
  that hold a red test. D-037 has the same words as §3.8.
- **§3.1 (lines 298–301).** The diff "names the changed calls of a file whose places are not trusted" and the files changed only in whitespace. It has two more
  uses: which unchanged calls can be relieved (§3.5), and which lines of a subject are the pull request's own (§3.9).
- **§3.1 (line 294).** The base is `origin/<default>`. The code takes the local default branch when there is no `origin`, and is exit 2 with neither.
  Only the Build map says this.
- **§4 (lines 827–831).** The list of count lines leaves out three that the code prints: the test files compared, the ones not run as kept out or
  excused, and the tracked files with changes not committed. §1 asks `/work-ticket` to copy each count line.

**Proposed resolution.** In §3.8, write "each file with a red test is run once more", or run them all. Add the missing uses, the fallback and the count
lines where they belong.

## Not checked

- Not run: `pnpm meta`, `pnpm verify`, PC1, the long suites, a real Vitest and a real Swift.
- Not run: the processes, the signals and the clean-up of §1, and the compare's swap of the base's files (§3.5). Their code was read.
- Not run: a pull request on Vitest 6 with an excuse. AR-5 says so from the code.
- §2's names and places were read and not tried again, since the review of 0.17 did that.
- Not read: `docs/domain-invariants.md`, most of the lessons, and the older reviews but for the parts on these sections. `docs/product/FRAME.md`
  was not opened.
- The open findings that #658 counts are not listed here.
