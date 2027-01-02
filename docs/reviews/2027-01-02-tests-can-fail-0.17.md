# Adversarial review — F-13 tests can fail 0.17

Reviewed: dev/features/tests-can-fail.md @ e24474c1
Version line: Version: 0.17 (2027-01-02)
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

e24474c1 is the head of draft pull request #904, for #658. Its base on `main` is 1350fc55, which holds 0.16. This session did not write
or edit the document or the code.

**The brief.** The whole document, hardest on what 0.17 changed: §2, §3.5, §3.10, §4, §5, Acceptance, Known limitations, the Build map and
the Changes entry.

**What was read.** The document, and the change from 1350fc55 to e24474c1. In full: `ci/checks/lib/test-names.mjs`, `mutants.mjs`,
`test-calls.mjs`, `mutation-tests.mjs`, `mutation-base.mjs`, `mt1-messages.mjs`, `ci/mutation.mjs`, `scripts/mutation/names.part.mjs`,
`scripts/mt1/names.part.mjs` and the fixture `not-followed`. In part: `ci/checks/lib/mutation-compare.mjs`, `runner-output.mjs`, `BOOTSTRAP.md`
and `decisions.md`. Also #658, the body of #904 and the review of 0.16.

**What was run.** All of it with the code of e24474c1, on made-up texts and the stand-in runner.

- 21 short texts through `spans()`, for the rules of §2.
- 4 small projects through `pnpm tests-can-fail`'s own command (AR-2, AR-3).
- `scripts/mutation/names.part.mjs`: 44 tests, all green.

**The review of 0.16.** Its findings are in #903. 0.17 changes none of the lines they quote, so they still stand and are not repeated here.

**What held.**

- Every example of §2, but for the one in AR-1: each is followed, named in `unfollowed`, or left out of it, as the text says.
- The record's `lines`, the row of §4 and the words of §5 for both new findings. The code prints the same words.
- §3.5 on the base's run: a test through another name there relieves no call, and a call through one that was out there is relieved.
- The numbers in Acceptance: 36 recorded calls, 1,000,000 characters, and 2 lines in the fixture's record. Each scenario has a test.
- The files that Build map step 10 names, against the pull request's own list.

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
| AR-1 | The two closed lists of §2 are not the lists the code follows | S2 | | | #903 |
| AR-2 | A file whose every test goes through another name can be `never-run`, with words that do not fit | S2 | | | #903 |
| AR-3 | A `.skip` written on the call is refused for a reason that is not true of it, and the fix does not help | S2 | | | #903 |
| AR-4 | "Nothing else ties it to a version" is no longer true | S2 | | | #903 |
| AR-5 | The limit on a test file's text is said to do more than it does | S3 | | | #903 |
| AR-6 | The new red has no decision, and Known limitations names half of what it costs | S3 | | | #903 |
| AR-7 | "Each use" claims more than Known limitations allows | S3 | | | #903 |
| AR-8 | Three details of the places and the roots are off | S3 | | | #903 |
| AR-9 | Fit and `Verified against:` were not moved | S3 | | | #903 |

## Findings

### AR-1 — The two closed lists of §2 are not the lists the code follows

**Where:** F-13 §2 (lines 244–271).

§2 says that the step starts "from a closed list of roots" and "follows a closed list of forms". A closed list is the Contract: a reader takes what
is not on it as refused. The code differs both ways.

One thing is on both lists and is refused. `import()` is a root, and "a property by its name" is a form. Yet
`(await import('vitest')).it('x', f)` is in `unfollowed`, so the file is red. The same call on a name that holds the import is followed. The code has a
reason, in a comment: Vite moves the place of such a call. §2 does not give it.

These are followed, and are on neither list:

- `vi.importMock()`, beside `vi.importActual()`;
- a name taken out of all of Vitest by a pattern: `const { it: check } = v`;
- the last part of a sequence, `(0, check)(…)`, and a TypeScript assertion, `it as any`;
- an `it` or `test` of another library or file. It is a root, and §2 says so only in its last sentence, after the closed list.

A pattern on `it` itself, `const { skip } = it`, is refused. §2 does not say that either.

**Proposed resolution.** Add the five to the lists. Add one sentence: a call on the same line as the import it awaits is not followed, since Vite
moves its place. Say that nothing is followed out of a pattern on `it` or `test`.

### AR-2 — A file whose every test goes through another name can be `never-run`

**Where:** F-13 §3.5 (lines 520–529), and §5 (lines 869–871).

§3.5 says that the listing can leave out a test, "on Vitest 5, which reads files without running them, one called through another name". It also says
that a file the listing holds nothing of is `never-run`. Put together, a changed file whose tests all go through `test.extend` is `never-run` on
Vitest 5, though 0.17 names that as a form the step follows.

The case that was run: a new file with one test, through `const check = it.extend({})`, with the stand-in set to list as Vitest 5 does. It was exit 1
with `never-run`. The message gives two causes: "no test run picks it up", "or every test in it is skipped". Neither was true. The fix says to rename
it, to remove the skip, or to keep it out. None of them helps. With the same test in the listing, the run passed.

Each of 0.17's scenarios that runs MT1 on a test through another name has a judged `it(…)` test beside it, so none meets this.

**Proposed resolution.** Say it in §3.5 and in Known limitations. Give the message its third cause, and the fix its way out: call one test as `it(…)`.
Add one Acceptance line for a file with no other test. Reading the clean run's report before the file is called `never-run` would end the
case, and is a larger change.

### AR-3 — A `.skip` written on the call is refused for a reason that is not true of it

**Where:** F-13 §2 (line 260), §3.5 (lines 538–545), and §5 (lines 906–909).

§2 says: "Such a call is never read as skipped: what its name holds can be chosen as the file runs." That is a reason for `const check = on ? it : it.skip`.
It is none for a `.skip` on the call itself. In `dbTest.skip('x', f)` the test is skipped whatever `dbTest` holds, and the words are the owner's own.
§4 says that `skipped` "is the test's own text" and never fails a pull request by itself.

The case that was run: a judged test, and beside it `check.skip('adds', …)` with `const check = it.extend({})`. It was exit 1 with `left-out`: "the run
skips it; the step cannot read its call". The fix was to set an env value, to remove "the filter, `.only` or hook skipping it", to keep the file out,
or to excuse it. Nothing tells the person that the same test written `it.skip(…)` passes. §5's not-judged line has that advice, and this finding does
not print it.

0.16 had the same verdict, since it could not read the call at all. 0.17 reads the call, and keeps the verdict with a reason that fits only part of it.

**Proposed resolution.** Read `.skip` and `.todo` on the call as the owner's words, through another name too. Or keep the rule, and give it its
true reason. Then give this `left-out` a fix of its own: write the test as `it.skip(…)`.

### AR-4 — "Nothing else ties it to a version" is no longer true

**Where:** F-13 §2 (lines 233–240), "The test runner" (lines 165–168), and §8 (lines 1019–1031).

The Contract says of the runner's output: "It reads three things the runner prints", and "Nothing else ties it to a version, and §8 says how each of
the three is held." 0.17 adds a fourth. The places of a TypeScript file are "the places Vitest 5.0.3 gives on Vite 8 and Vitest 4.1.8 on Vite 7". They
differ between the two, so the step now depends on the version of Vite too. "The test runner" does not name it.

§8 is not changed. It does not say where these places are recorded (they are in `scripts/mutation/names.part.mjs`, not under
`scripts/fixtures/vitest/`), or what happens when a release moves them. §8's promise is that such a release "is named as that and not as a fault in
the pull request". Here it is not: a moved place belongs to no call, so the call is a `left-out` finding on the pull request. That is red and
never a pass, which is the safe side, but the message blames the wrong thing.

**Proposed resolution.** Say "four things" and name the places. Add to §8 where they are recorded, for which versions of Vite, and that a place that
moves shows as `left-out`. Add that line to Known limitations.

### AR-5 — The limit on a test file's text is said to do more than it does

**Where:** F-13 §2 (lines 241–243).

- §2 says "The most text read of a test file is 1,000,000 characters" and "so no file holds the step up". The limit is in `spans()` alone.
  `imports()` read the imports of a test file over the limit, and `mutants()` read a source file of 1.2 million characters.
- §2 says that a longer file the step only compares "is judged with no finding for its length, and its `expect` lines are not known". It does not say
  what follows. With no `expect` lines, a `TypeError` inside an `expect(…)` counts for nothing (§3.9). So such a test can be `only-crashes`, and the
  fix tells its writer to "Put the check inside an `expect(...)`", where it already is. No Acceptance line or test holds this sentence.
- §3.5 lists the base files that relieve no call. A base file that `spans()` cannot read is one of them in the code, and the list leaves it out.

**Proposed resolution.** Write "`spans()` reads at most 1,000,000 characters", and drop "so no file holds the step up". Say what a compared file
over the limit can be told, and pin it with one test. Add the unread base file to §3.5's list.

### AR-6 — The new red has no decision, and Known limitations names half of what it costs

**Where:** F-13 §3.5 (line 632), and Known limitations (lines 1292–1294).

§3.5 makes a use the step cannot follow a finding "for the same reason (#658)". The reason it points to is "the owner's call, #684", which was about a
file the step cannot read at all. This one is about a file it reads, whose tests can all be judged. It turns honest files red in each project that
takes this version. The document names no owner's answer for it, and `decisions.md` holds none.

Known limitations says that a file is red when it "passes `it` to a function, or keeps it in an object". A file that reads `globalThis[name]` is red
too, with no `it` on that line. §5 has the words for it, and Known limitations does not.

**Proposed resolution.** Name the decision where §3.5 says "for the same reason", and record it in `decisions.md` if it is not there. Add the global read by a
computed key to the line in Known limitations.

### AR-7 — "Each use" claims more than Known limitations allows

**Where:** F-13 §2 (line 261), and Known limitations (line 1291).

§2 says that `unfollowed` "holds the line of each use in none of the forms". Known limitations says: "Some tests made through a function are not all
seen", counted in #658. Both cannot be read at face value. The header of `ci/checks/lib/test-names.mjs` is more careful: it "names the uses it meets".

"Some tests … are not all seen" is also hard to read.

**Proposed resolution.** Write "the line of each use it meets in none of the forms", and point to Known limitations there. Write there: "The step does
not see every test that is made through a function."

### AR-8 — Three details of the places and the roots are off

**Where:** F-13 §2 (lines 233–240 and 247).

- The paragraph is "Places in a TypeScript file", and says "that call has two more points". `spans()` gives the same two points in a `.js` file.
- The last link of a choice is "that part's name, its property or its closing `)`". For `(on ? it : it['skip'])(…)` it is the closing `]`. The recorded
  places hold that call.
- "`it` and `test` from `vitest`, or where no import gives them". A parameter or a loop's name called `test` is given by no import, and is not a root.
  Acceptance says so.

**Proposed resolution.** Say that the points are given in every file, and are needed in a TypeScript one. Write "its closing `)` or `]`". Write "or
where nothing in the file gives them".

### AR-9 — Fit and `Verified against:` were not moved

**Where:** F-13 Fit (lines 97 and 126), and the Contract (line 135).

- Fit's "New:" line names each new file of the step. `ci/checks/lib/test-names.mjs` is not on it. "Steps 1–9 are built" will be one short when this is
  merged.
- The line is "Verified against: 248bcfca". The Contract was changed on top of 1350fc55, and the pull request says that the code was read there.

**Proposed resolution.** Add the file and step 10 to Fit. Move the line to 1350fc55 if its claims were read again there.

## Not checked

- Not run: `pnpm meta`, `pnpm verify`, PC1, the other suites and a real Vitest. The recorded places and the listing of Vitest 5 were taken from the
  document and its tests.
- Not read: the lessons, `docs/domain-invariants.md`, D-037 and D-067 in full, and of the 13 earlier reviews all but 0.16's. `docs/product/FRAME.md`
  is the unfilled template.
- The Swift rules of §3.3, the compare and the attributes were read and not run. 0.17 does not change them.
- The open findings that #658 counts are not listed here.
