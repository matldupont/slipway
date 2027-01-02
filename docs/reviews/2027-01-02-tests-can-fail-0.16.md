# Adversarial review — F-13 tests can fail 0.16

Reviewed: dev/features/tests-can-fail.md @ d4689720
Version line: Version: 0.16 (2027-01-02)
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

d4689720 is the head of draft pull request #902, for #901. Its base on `main` is 248bcfca, which holds 0.15. This session did not write or
edit the document or the code.

**The brief.** The whole document, hardest on what 0.16 changed: §3.2, §3.3, §3.7, §5, §7, Known limitations, Acceptance and the Build map.

**What was read.** The document in full, and the change from 248bcfca to d4689720. In full: `ci/mutation.mjs`,
`ci/checks/lib/mutation-git.mjs`, `ci/checks/lib/yaml-list.mjs`, `ci/checks/lib/tests-by-hand.mjs`,
`ci/checks/meta/mt1-tests-can-fail.mjs` and `scripts/mutation/as-shown.part.mjs`. In part: `ci/checks/lib/mutation-compare.mjs`,
`ci/checks/lib/runner-call.mjs`, `ci/checks/lib/mt1-messages.mjs`, `BOOTSTRAP.md` and `process/intake.md`. Also D-016, D-057, #901, #658,
the body of #902 and the review of 0.15.

**What was run.** All of it on made-up projects and the stand-in runner, outside this repository, with the code of d4689720.

- 8 small projects, in 13 states.
- 17 short texts through the list reader, as the head's copy and as the base's. 5 more through the readers of the other two lists.
- `scripts/mutation/as-shown.part.mjs` against a copy with changed messages (AR-4).

**The review of 0.15.** AR-2, AR-3, AR-5, AR-6, AR-8, AR-9 and AR-11 are answered in the text. AR-1 to AR-7 below are about what those answers
leave, or about lines beside them.

**What held.**

- §3.3's rules on the four kinds of character and on a line break. The reader did as they say on each text tried, on the head and on the base.
- §3.2's two early ends, and the read of the head's exceptions that comes before them.
- A `ci` folder that is a link: the run prints nothing about it, as §3.3 says.
- The line that Known limitations gives to take the attributes off one `package.json`. The run went on with it.
- These claims of `Verified against:`, read at 248bcfca: the two baselines, the gated names, the three prefixes that the check on
  exceptions leaves alone, what a fixture may set, the vendor folder and the `meta` script's two fixtures.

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
| AR-1 | After the default branch is mended, an older branch is still told to mend it | S2 | | | #903 |
| AR-2 | Only this document says who merges the red pull request, and a project does not get this document | S2 | | | #903 |
| AR-3 | The readme scenario is not true of every readme it covers | S3 | | | #903 |
| AR-4 | §5 asks for the action of the row, and its scenario takes the action of any row | S3 | | | #903 |
| AR-5 | §5 says that every line gives a next action, and some stops give none | S3 | | | #903 |
| AR-6 | "Stops every pull request" leaves out the early end of §3.2 | S3 | | | #903 |
| AR-7 | Two sentences point at the wrong things | S3 | | | #903 |

## Findings

### AR-1 — After the default branch is mended, an older branch is still told to mend it

**Where:** F-13 §3.7 (lines 631–639), and §5's table (lines 909–910).

§3.7 says: "For the base's copy the message says that the fault is on the default branch." The step does not read the default branch. It
reads the merge base. The next paragraph of §3.7 knows the difference: "a later pull request is judged when its branch holds that merge." The
message and the table do not.

The case that was run: a branch is cut, the default branch is then mended, and the branch adds a test. The run was exit 2. It said
"That line is in the file on the default branch", which was no longer true. It said to mend it in another pull request, and there was nothing
left to mend. After the default branch was merged in, the same branch was judged.

§5 has the right words for the other list: "if it is not fixed yet, then merge the default branch into this one."

**Proposed resolution.** Say in both rows, and in both messages: mend it if it is not mended yet, then merge the default branch into this one.
Say "the commit this branch was cut from" where the text now says "the default branch". Add one Acceptance line for the older branch.

### AR-2 — Only this document says who merges the red pull request

**Where:** F-13 §3.7 (lines 636–639), Known limitations (line 1268), and Build map step 9 (lines 1926–1927).

§3.7 says: "So it is red (§1), and `/work-ticket` does not mark it ready. Merging it red is the owner's." It also says that the pull request
"holds the mend alone", since nothing else in it is judged.

`dev/**` is internal in `dev/ownership.yaml`, so no project gets this document. What a project does get says something else.
`process/intake.md`, under "Tests can fail", says: "Exit 1 or 2 is a red gate, fixed and run again as any red gate is." On this pull request
that never ends, since each run reads the same base. `BOOTSTRAP.md` says nothing of it. The message says "this step stops on it too". It does not
say that the owner may merge it, or that an edited test beside the mend goes in unjudged.

**Proposed resolution.** Put two sentences in `process/intake.md` and in "Tests can fail" of `BOOTSTRAP.md`: this one pull request stays red, and
the owner merges it with the mend alone. Name both files in step 9, or in the step that will do it.

### AR-3 — The readme scenario is not true of every readme it covers

**Where:** F-13 Acceptance (lines 1548–1553), §3.5 (lines 532–548), and Known limitations (lines 1122–1125).

The scenario is given "a pull request that changes only a README.md outside every package that uses Vitest". It says that "the record has no
runner call". A readme in a package that does not use Vitest fits that. With one test in another package that imports through an alias, the
run made 1 runner call and compared that test file. So the rule of §3.5 and the scenario disagree. The test behind the scenario only has a
readme at the root.

§3.5 does not agree with itself there either. It says that a test file it cannot follow "is compared whenever a file outside every test file
changed". It then says that a file outside every package "compares nothing". The run does the second. Known limitations has it right: "a file in a
package outside every test file".

**Proposed resolution.** Write "a README.md outside every package" in the scenario. Write "a file in a package" in §3.5.

### AR-4 — The scenario on messages takes the action of any row

**Where:** F-13 §5 (lines 902–918), and Acceptance (lines 1603–1608).

§5 says: "Each message holds the action of its row." The scenario asks only that each "holds one of the next actions of §5's table". A message with
another row's action meets the scenario and breaks the rule.

In a copy, the message on a linked `package.json` was changed to say "Take that attribute off this file". That is the action of another row. Both
tests that reach that message stayed green.

**Proposed resolution.** Write "holds the next action of its row in §5's table". Have each test name the action it expects.

### AR-5 — Some stops give no next action

**Where:** F-13 §5 (lines 807 and 920–921), and Acceptance (line 1607).

§5 opens with: "Every line names the project's own thing and the next action". The new text at its end takes some stops out of the table, and
says that such a message gives the list, the line's number, and "either the line's text or the reason". That is no next action. §5 does not say
that it is an exception, and D-016 asks for the action.

Two that were run:

- A comment that ends in a carriage return, as the last line of `ci/exceptions.yaml`. The message was `line 2: cannot read "# note"`. The reader
  sees an ordinary comment, and nothing says what is wrong with it.
- A root `package.json` that is not JSON. The message was "The step stopped on an error it did not foresee", with JSON's own words. It named no
  file. This stop is in neither the table nor the sentence after it.

**Proposed resolution.** Give these one action, such as "Correct that line, then run `pnpm tests-can-fail` again", and a message of its own for
a `package.json` that cannot be read. Or say in §5's first sentence which lines are the exception.

### AR-6 — "Stops every pull request"

**Where:** F-13 Known limitations (lines 1264–1267), §3.2 (lines 273–279), and §3.7 (lines 631–634).

Known limitations says that one marked `package.json` "stops every pull request", "one that changes no test too". It gives the reason: "The run
asks about each package's file before it can end early (§3.2)." §3.2 now gives an earlier end, with no change outside every test file. A pull
request that only deleted a test file took that end, and it passed with the mark in place.

§3.7 has the same gap. A base copy that cannot be read "is exit 2", and the run that takes the earlier end never reads the base copy.

**Proposed resolution.** Say "every pull request that changes a file outside every test file, or adds or changes a test". Point §3.7 to §3.2.

### AR-7 — Two sentences point at the wrong things

**Where:** F-13 §3.3 (line 387), and Known limitations (lines 1269–1270).

- "Or when any of the three faults above is in it." The three are a line that cannot be read, a field missing or blank, and a date that is no
  real day. They are at lines 357–359. The rules on characters and on line breaks now stand between, with a list of four kinds. A reader takes
  the nearest list.
- "Two other lists are read by the same reader, with the same rules". There is a third, `dev/ownership.yaml`, read by
  `ci/checks/lib/ownership.mjs`. It is slipway's own, and no project has it.

**Proposed resolution.** Name the three faults again in the sentence. Say "Two other lists of a project", or add the third.

## Not checked

- Not run: `pnpm meta`, `pnpm verify`, PC1, the suites and a real Vitest. Nothing was checked on GitHub's own page.
- Not read: D-037, D-067, the lessons, `docs/domain-invariants.md`, and of the 12 earlier reviews all but 0.15's. `docs/product/FRAME.md` was not
  opened.
- The Swift rules of §3.3 were read and not run. 0.16 does not change them.
- The last commit's code and tests have a cold review of their own. This one read them only to check the document.
