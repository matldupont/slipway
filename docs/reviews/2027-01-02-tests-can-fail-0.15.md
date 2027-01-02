# Adversarial review — F-13 tests can fail 0.15

Reviewed: dev/features/tests-can-fail.md @ f8a3c201
Version line: Version: 0.15 (2027-01-02)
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

f8a3c201 is the head of draft pull request #900, for #695. `main` is d46d907b and holds 0.14. This session did not write or edit the
document or the code, and had not reviewed them before. "Main too" below means that d46d907b has the same fault.

**The brief.** The whole document, hardest on what 0.15 added: §3.3, §3.4, §3.7, §7, the Threat model, Known limitations, 8 Acceptance
scenarios, Verify and the Build map.

**What was read.** The document, but for the ends of the longest older Changes entries. The change to `ci/**`, and its tests.
`ci/mutation.mjs` from line 55 on. #695, #658 and the body of #900. In part: `ci/checks/lib/mutation-git.mjs`,
`ci/checks/lib/workspace.mjs`, `scripts/mt1/messages.part.mjs`, "Tests can fail" in `BOOTSTRAP.md`, `process/decision-defaults.md` and
D-057. Of the 11 earlier reviews, only 0.14's. Not read: D-037, D-067 and the lessons. `docs/product/FRAME.md` is the empty template here.

**What was run.** All of it on made-up projects and the stand-in runner, outside this repository.

- 10 small projects at f8a3c201, and 8 of them again on `main`'s code.
- 7 short texts through the strict list reader.
- `scripts/yaml-list.test.mjs` (21 pass) and `scripts/mutation/as-shown.part.mjs` (15 pass).
- 1 break of the new code, against `as-shown.part.mjs` and `time-limit.part.mjs` (AR-5).

Not run: `pnpm meta`, `pnpm verify`, PC1, the other suites and a real Vitest. Nothing was checked on GitHub's own page.

**What held.**

- Each of the 8 new Acceptance scenarios can fail, and has a test that passes.
- The five files of §3.3 are asked about whether the commit holds them or not, as the document says.
- When the run's own limit ends git's calls about attributes, the run is out of time and not exit 2.
- Verify's new line runs, and the files Build map step 8 names are there.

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
| AR-1 | One package marked as generated stops every pull request of the project, and no section says so | S2 | | | |
| AR-2 | §3.2 says that a pull request with no test change passes, and the new stops come first | S2 | | | #901 |
| AR-3 | The pull request that mends the base's exceptions is stopped too, and the document does not say so (main too) | S2 | | | #901 |
| AR-4 | 4 findings of the class counted in #658 (main too) | S2 | | | #658 |
| AR-5 | No Acceptance line holds the run's own limit in git's calls about attributes | S3 | | | #901 |
| AR-6 | §5 has no words for the new stops, and one Acceptance line is not true of them | S2 | | | #901 |
| AR-7 | "Open questions: None", while #658 says that one finding needs a design answer | S2 | | | |
| AR-8 | The list reader's rules are not stated exactly, and other lists that it reads are not named | S3 | | | #901 |
| AR-9 | §3.3 does not say what a `ci/tests-can-fail.yaml` that is not a plain file does (main too) | S3 | | | #901 |
| AR-10 | The document does not say that the attribute rule was not checked on GitHub | S3 | | | |
| AR-11 | Lines that were not brought up to date (main too, in part) | S3 | | | #901 |

## Findings

### AR-1 — One package marked as generated stops every pull request

**Where:** F-13 §3.3, the attributes (lines 319–329), and Known limitations (lines 1207–1208).

§3.3 asks git about "each package's `package.json`", and stops the run when an attribute "marks it as generated". It asks for every
package, not only those that the pull request changes or that use Vitest.

A workspace with a generated client can hold a line such as `pkgs/gen/** linguist-generated=true`. That line covers the package's
`package.json`. With it already on the base, a pull request that adds a test to another package was exit 2. So was one that changes only
`README.md`. On `main` both ran to their end.

Exit 2 is a red gate (§1), so `/work-ticket` can mark no pull request ready until the file changes. There is a way out: a later line that
takes the attribute off that one `package.json`. Nothing names this cost: not Known limitations, not Seams, not `BOOTSTRAP.md`.

**Proposed resolution.** Say in Known limitations whom this stops, and give the line to add. Or ask only about the packages that the
run judges or compares, and about a `package.json` that the pull request changes. The second is a looser rule, so it is the owner's.

### AR-2 — §3.2 says that the run ends before the new stops

**Where:** F-13 §3.2 (lines 271–274), §3.3 (lines 319–329), §3.4 (lines 440–443).

§3.2 says: "None, and no change outside every test file that §3.5's compare reads: the run ends here, the record says so, and the
verdict passes with "No tests were added or changed."" §3.5 says that a file outside every package, other than the named root files,
"compares nothing".

A pull request that changes only `README.md` fits both sentences. The code does not end there. It ends early only when every changed
path is a test file. Otherwise it reads the exceptions, writes the copy and asks git for the attributes, and only then finds nothing to
list. So the run of AR-1 that changed only `README.md` was exit 2, where §3.2 promises a pass.

The order is on `main` too, where an unreadable `ci/exceptions.yaml` stops such a pull request. The stops for attributes and for a
`package.json` that differs are new in 0.15.

**Proposed resolution.** Say in §3.2 which reads come before the end. Or end the run before the copy when nothing can be listed. Add one
Acceptance line: a pull request that changes only a readme, in a project with such an attribute.

### AR-3 — The pull request that mends the base's exceptions is stopped too

**Where:** F-13 §3.3 (lines 356–357), §3.7 (lines 606–607), §1 (lines 180–181), and the scenario at lines 1500–1503.

§3.7 says that a `ci/exceptions.yaml` that is not a plain file on the base is exit 2. The scenario says that the message tells the reader
"to mend it in a pull request with no new test, and to merge that one first".

That pull request is exit 2 as well. A made-up one that only saves the file as a plain file was stopped with the same message. So was one
that only takes out a line that the reader cannot read. §1 says: "Exit 1 or 2 is a red gate: the pull request is not marked ready". So
the one way out needs somebody to merge past the gate. The message does say "this step stops on it too". The document does not, and
Known limitations says nothing.

On `main` both are stopped too, and the message there names no way out.

**Proposed resolution.** Say in §3.7 that the mending pull request is red, and who may merge it. Or let a pull request with no changed test
file pass this stop, with a warning.

### AR-4 — 4 findings of the class counted in #658

4 findings of the class counted in #658. All 4 are on `main` too. Detail with the orchestrator.

### AR-5 — The run's own limit has no Acceptance line there

**Where:** F-13 §3.3 (lines 328–329), §7 (lines 910–912), and the scenario at lines 1465–1469.

§3.3 says: "When the run's own limit ends them, it is the finding `out-of-time`." §7 adds git's calls about attributes to its list. The
scenario on limits calls `hiddenInDiff()` alone, which cannot tell the run's limit from its own.

The rule holds today. With the line that keeps it taken out, all 15 tests of `as-shown.part.mjs` still pass. One test of
`time-limit.part.mjs` goes red, because its short limit happens to end in those calls. It is not about them, and on another machine the
time can end elsewhere.

**Proposed resolution.** Add one line: a commit with many `.gitattributes` files and a short `--limit-seconds` gives `outOfTime` true and
`stopped` null.

### AR-6 — §5 has no words for the new stops

**Where:** F-13 §5 (line 773 on), and the scenario at lines 1553–1557.

§5 says that every line "names the project's own thing and the next action". It gives the words for a by-hand record that is not a plain
file. It has none for the stops of 0.15: a hidden character, an attribute, a `.gitattributes` that is a link, git with no answer, text
that differs from the commit, and exceptions that are not a plain file.

The scenario says that "every message MT1 and ci/mutation.mjs print in the cases above" holds "one of the next actions of §5", and lists
them. The new cases are above it. Two of their messages hold none of those actions. One says "delete it". The other says "Save it as a
regular file and commit it." The test behind the scenario reads none of the new messages, so it stays green.

**Proposed resolution.** Add the new words to §5, and their actions to the list. Have `scripts/mt1/messages.part.mjs` read each of them.

### AR-7 — "Open questions: None"

**Where:** F-13 Open questions (line 1841 on), and Known limitations (line 1199).

The section says "None." #658 counts what the reviews of #695 left open, and says: "One of the mediums needs a design answer before any
code." A question on the design of this feature is then open, and this document says that there is none.

Known limitations also writes the count: "#658 counts 18 open findings in all." The count moves when #658 does, and this review may move it
already. The sentence sits at the end of a line on files whose places are not trusted, where a reader of the whole list will miss it.

**Proposed resolution.** List the question by its issue and nothing more. Give the sentence on #658 a line of its own, with no number.

### AR-8 — The list reader's rules are not stated exactly

**Where:** F-13 §3.3 (lines 353–357).

- "The reader refuses a control character other than a tab anywhere." A carriage return is one, and the reader takes it at the end of a
  line and on a blank line. That is right, since Windows line ends need it. The sentence leaves it out, where the Swift rule of the same
  section names it.
- "Another character that does not show on a line it reads." A byte-order mark is refused in a comment too. That line is not read.
- The reader is shared. The same rules now hold for `process/lesson-reviews.yaml` and `.slipway/overrides.yaml`. So a project can see
  another check, or a sync, stop after it takes this version. The body of #900 says so. F-13 does not.

**Proposed resolution.** Name the carriage return and the byte-order mark. Add a Known limitations line with the other lists.

### AR-9 — A `ci/tests-can-fail.yaml` that is not a plain file

**Where:** F-13 §3.3 (lines 316–317).

The document says what a link does for the other two lists: the run is exit 2. For this one it says only that "the file is read as the
commit holds it". The step reads a link there as no file at all, and prints nothing. In a made-up project whose link led to a `keep-out:`,
the tests were judged as if nothing was kept out. An owner who reads the file sees an entry that does nothing. `main` does the same.

**Proposed resolution.** Make it exit 2, as for the other two. Or say that it counts as no file.

### AR-10 — The attribute rule was not checked on GitHub

**Where:** F-13 §3.3 (lines 319–329), and Known limitations (lines 1207–1208).

The rule rests on what GitHub does with two attributes. The document gives no source and no test for it. The body of #900 says: "Nothing
was checked on GitHub's own page." Known limitations names three things that the step does not know, and not this one.

**Proposed resolution.** Look once at a pull request in a scratch repository and record the date and the result. Until then, say in Known
limitations that it was not checked.

### AR-11 — Lines that were not brought up to date

**Where:** F-13 Fit (line 97), the Contract's `Verified against:` (line 135), and Build map step 8 (lines 1818–1821).

- `Verified against:` still names c7763735 and 2026-12-23. 0.15 changes what the Contract says of the list reader and of git, and `main`
  is now d46d907b. 0.14 has the same line.
- Fit says "Steps 1–5 are built". Its own list holds #817 and #695, which are steps 6 and 8. 0.14 has the same sentence.
- Step 8 leaves out `scripts/adopt.mjs`. Its message on `--keep` changed with the reader, and `scripts/sync.test.mjs` holds it. This one is
  new.

**Proposed resolution.** Read the claims again on `main` and move the line. Say "Steps 1–8 are built" when #900 merges. Add the two files.
