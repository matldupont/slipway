# Adversarial review — F-13 tests can fail 0.14

Reviewed: dev/features/tests-can-fail.md @ eb801981
Version line: Version: 0.14 (2026-12-29)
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
Review date: 2026-12-29
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

eb801981 is the head of the branch that builds #847's first pull request. `main` is 2fc4d7ee and holds 0.10. This session did not
write or edit the document or the code, and had not reviewed them before.

**The brief.** Everything that changed from 0.10 to 0.14, judged against the rest of the document and against the code of eb801981.
Changes says that 0.11, 0.12 and 0.13 were drafts and were not published. "Main too" below means that 2fc4d7ee does the same.

**What was read.** In full: the change to the document, to "Out of time" in `BOOTSTRAP.md`, and to the code and its tests; Problem to
Acceptance of the document; `ci/mutation.mjs`, `ci/checks/lib/mt1-messages.mjs`, `ci/checks/meta/mt1-tests-can-fail.mjs` and the
`ci/checks/lib/mutation-*.mjs` files; #847 and #855. In part: the Build map, the older Changes entries and D-057. Not read: the ten
earlier reviews past the first part of 0.10's, `docs/product/FRAME.md`, D-037 and the lessons.

**What was run.** All of it on made-up projects and the stand-in runner, outside this repository.

- 26 made-up pull requests, on both commits. They add, delete, rename and empty source and test files, add only types, use two tests of
  one name, hold a call for relief, or are excused as mechanical. Each was run once whole. Then it was run again with time ending in
  each of its runner calls in turn. That is 279 runs on each commit, and 128 of those at eb801981 ended in the compare.
- 2 runs of the verdict with a real 60-second limit, and 3 runs on a test that starts and stops its own process (AR-1).
- 7 small projects on which files are compared, and the new fixture through MT1.
- 12 breaks of the new code, one at a time, each against the tests that name #847. Every break turned one red. The held call's own test
  in `scripts/mutation/base.part.mjs` was run alone, and passes.

Not run: `pnpm meta`, `pnpm verify`, PC1, any test file whole, and a real Vitest.

**What held.**

- No run that was red on `main` was green at eb801981, in all 279 pairs. Both commits made the same runner calls in the same order, and
  each run that ended in time compared the same files.
- Every run that ended in the compare was red. Outside AR-1 it exited 1, and named each file not compared and each new test found so far.
- The longest `not-compared` message is 130 characters without its path, and its fix is 146. Both are inside the 160 of §5.
- Each new Acceptance line can fail, and has a test.

**Not argued.** That the compare runs before any new test is judged (the owner, 2026-12-24). That comparing fewer files is a later pull
request. That #855 takes the open cases of "the compare can miss a new test".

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
| AR-1 | Time can end the compare on exit 2, which names no file, no test and not the limit (main too) | S2 | | | |
| AR-2 | When time ends in a held call's base run, one run gives two opposite fixes | S2 | | | |
| AR-3 | The budget warning says to run again, beside findings that say not to | S2 | | | |
| AR-4 | "Each new test is `out-of-time`" is wider than the code | S3 | | | |
| AR-5 | A run that judged its tests can say it judged none (main too) | S3 | | | |
| AR-6 | Two sentences on what makes the step compare more files are not true of every case | S3 | | | |
| AR-7 | At a limit of 7200, the first half of the new fix cannot be done | S3 | | | |
| AR-8 | One finding of the class counted in #855 | S3 | | | #855 |
| AR-9 | The owner's answer of 2026-12-24 is in no decision | S3 | | | |

## Findings

### AR-1 — Time can end the compare on exit 2, with the names hidden

**Where:** F-13 §3.5 "When time runs out while it compares" (lines 513–518), §4's exit 2 (lines 735–736), Known limitations "The compare
can take the whole limit" (lines 1070–1073).

Known limitations says: "The run is then red, and names what it did not compare and the new tests it did not reach." It does not always.

A test can start a process outside the runner's group and stop it at its own end, as a test of a server does. With enough time, such a
project passes: exit 0. With time ending inside that test's run, the step kills the runner, so the test never stops its process. §1's
check then finds that process, stops it, and ends the run on exit 2. The whole verdict is:

> 1 processes this check started were still running and were stopped. Run `pnpm tests-can-fail` again; if it says this again, a test
> starts a process that leaves its group.

The record holds the 2 files not compared, and `outOfTime` is true. The verdict returns at `stopped` before it reads either. So the reader
is told to run again, and then to blame a test. Neither helps, since the limit is the cause. #847 asks that a run whose compare alone
passes the limit "names each test file it did not compare and each of its own new tests as out of time".

The run is red, so nothing passes that should not. `main` does the same. It is a finding here because 0.14 is what promises the names.

**Proposed resolution.** When `outOfTime` is true and processes were left, print the time findings too, or say in the message that time
ran out first and give the higher limit as the fix. Or name the case in Known limitations. Add one test: a run that passes with time, and
ends in the compare without it.

### AR-2 — A held call's base run gives two opposite fixes

**Where:** F-13 §5 `out-of-time` and `not-compared` (lines 773–785), Changes 2026-12-29 (lines 1786–1791).

Changes says §5 has "one advice when the compare used the time". Take a pull request that changes only a test file, and that file holds a
call for relief (#722). No file is picked, so `uncompared` is empty. Time ends in the base run of the held call. With a real 60-second
limit, one run printed both:

- on the test, `out-of-time`: "Run `pnpm tests-can-fail` again, and if it stops here every time read "Tests can fail" in `BOOTSTRAP.md`."
- on the call, `left-out`: "Set a higher `time-limit-seconds` in `ci/tests-can-fail.yaml`, or read "Out of time" in `BOOTSTRAP.md` for
  what makes the step compare more files."

The code picks the first by `uncompared.length`, and the second by the end of the call's reason. The document states each rule and does not
see that they meet. The second also sends the reader to what makes the step compare more files, and this run compared none.
`scripts/mutation/base.part.mjs` holds this record and does not read its fixes.

**Proposed resolution.** Give both the same fix. One test for it: time ran out in the compare or in a held call's base run. Read the
fixes in the base test.

### AR-3 — The budget warning says to run again

**Where:** F-13 §4's warnings (lines 721–722), §5 `out-of-time` (lines 775–776), the second new Acceptance block (line 1288).

§5 says of a run with a file not compared that "a second run stops at the same place", so its fix is a higher limit. The Acceptance block
says of the three messages that "none says to run again". The same run has a fourth message. Its time is over the budget of 2 minutes, so
MT1 also warns:

> The check that new tests can fail took 600 seconds, over its budget of 120. Fix: Run `pnpm tests-can-fail` again, and if it is slow every
> time read "Tests can fail" in `BOOTSTRAP.md`.

With the default limit of 10 minutes, every run that ends in the compare prints this warning first. The new fixture prints it too. The
tests do not see it, since they read the findings and not the warnings. On `main` the two said the same thing, so the contradiction is
new.

**Proposed resolution.** Leave the budget warning out when time ran out, since the finding already gives the limit. Or give it the same
fix. Then have the test read findings and warnings.

### AR-4 — "Each new test is `out-of-time`" is wider than the code

**Where:** F-13 §3.5 (lines 514–516), Known limitations (lines 1072–1073), Changes 2026-12-29 (lines 1787–1788).

§3.5 says: "So each new test is `out-of-time`, the ones the compare had found included". Three kinds of new test are not:

- one its own call skips stays `skipped`;
- every one is `mechanical` in a pull request with that excuse, and the run is red by `not-compared` alone;
- one inside a file not compared is not known, so it is not named at all. The summary then says "No new test was found before time ran
  out."

The code is right in each. Known limitations has the same fault: it says that the run names "the new tests it did not reach".

**Proposed resolution.** "So each new test found so far that would have been judged is `out-of-time`." Say that a skipped or mechanical one
keeps its reason, and that a new test in a file not compared is not known.

### AR-5 — A run that judged its tests can say it judged none

**Where:** F-13 §4's table (line 695), §5 `out-of-time` (lines 776–778).

Time can end in the last run of all, the one after a file's changes (§3.9). The compare is done, `uncompared` is empty, and each test that
failed on a change stays `judged`. So no test is `out-of-time`. The new row then gives the finding on the run: "The check ran out of time
(10 minutes) before it judged any new test". The summary of the same run says "1 new tests: 1 passed, 0 failed, 0 not judged."

The run is red, which is right: the test was never run again untouched. The sentence is false. `main` prints it too. It is raised here
because 0.14 rewrote both the row and the sentence.

**Proposed resolution.** Say "before it finished", or mark such a test `out-of-time`. Give the case a test.

### AR-6 — Two sentences on what makes the step compare more files

**Where:** `BOOTSTRAP.md` "Out of time" (the second item of its list), F-13 §3.5 "What picked each file" (lines 509–512).

- `BOOTSTRAP.md` says that "a file deleted from" a package compares every test file in it. A deleted test file does not. With only a test
  file deleted, nothing was compared. With `routes.ts` changed too, only the test file that imports it was.
- §3.5 says that a `package` pick with no whole-package cause is picked by "each changed file of the package that no unchanged test file
  reaches". When another package is compared whole, the step does not look at what that package's test files reach. A changed file that
  only they reach is then read as reached by none. So it picks more files than the sentence says, and can be named as what picked them.

Neither lets a test pass. Both can send a reader to the wrong file.

**Proposed resolution.** In `BOOTSTRAP.md`: "or a file deleted from it that is not a test file". In §3.5, add that test files of a package
compared whole are not looked at for this.

### AR-7 — At a limit of 7200, the new fix cannot be done

**Where:** F-13 §5 `not-compared` (lines 779–785), §6 (line 871).

The fix starts "Set a higher `time-limit-seconds`". The highest value is 7200, and a higher one stops the run on exit 2. A project already
at 7200 is told to do what the step refuses. The way out is in `BOOTSTRAP.md`, "At 7200, split the pull request", which the second half of
the fix points to for another reason.

**Proposed resolution.** At 7200, print the split as the fix. Or accept it, and say so in §5.

### AR-8 — One finding of the class counted in #855

One finding of the class counted in #855. Detail with the orchestrator.

Shortened before publishing; the full text is with the orchestrator.

### AR-9 — The owner's answer is in no decision

**Where:** F-13 Known limitations (line 1070), Changes 2026-12-29 (lines 1786–1787), D-057.

The document cites "the owner's answer, 2026-12-24" twice for the order of a run. `decisions.md` has no such answer. D-057, which set up
the compare, holds the owner's other answers on it word for word, and its last one is from 2026-12-01. This one is quoted only in #847,
"Today's order". `process/slipway-rules.md` says: "Record decisions in `decisions.md` when they are made, not afterwards." The answer itself
is not argued.

**Proposed resolution.** Add one dated line to D-057 with the owner's words, and have the document cite D-057.
