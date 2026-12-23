# Adversarial review — F-13 tests can fail 0.9

Reviewed: dev/features/tests-can-fail.md @ 9168f22b
Version line: Version: 0.9 (2026-12-23)
Supersedes: docs/reviews/2026-12-23-tests-can-fail-0.8.md
Supersedes: docs/reviews/2026-12-22-tests-can-fail-0.7.md
Supersedes: docs/reviews/2026-12-22-tests-can-fail-0.6.md
Supersedes: docs/reviews/2026-11-02-tests-can-fail-0.5.md
Supersedes: docs/reviews/2026-11-02-tests-can-fail-0.4.md
Supersedes: docs/reviews/2026-10-13-tests-can-fail-0.3.md
Supersedes: docs/reviews/2026-10-12-tests-can-fail-0.2.md
Supersedes: docs/reviews/2026-10-09-tests-can-fail-unversioned.md
Review date: 2026-12-23
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

9168f22b is the head of a draft branch, not `main`. This session did not write or edit the document, and had not
reviewed it before. The code on the branch still builds 0.7. A difference between it and 0.9 is expected and is no finding.

**The brief.** Only what changed from 0.8 to 0.9, in the document and in D-067. The whole document was read, to catch a
contradiction the changes make with text outside them. This is the last review before the build. A fix in the Contract or in
Acceptance moves the `Version:` (D-041), and the new version then has no review. Whether that needs one more is the owner's
to say.

**What was read.** In full: the review of 0.8, D-067, #826, #837, `ci/checks/lib/tests-by-hand.mjs`,
`ci/checks/lib/yaml-list.mjs`. The target was read whole but for the older steps of its Build map, which were read in part.
In part: #817, the review of 0.7, `ci/checks/lib/mt1-messages.mjs`, `ci/checks/lib/skips.mjs`, two by-hand fixtures,
`scripts/report.test.mjs`, and `BOOTSTRAP.md` and `process/intake.md` on this step. `ci/checks/lib/swift-tests.mjs` was
opened only after the reader below was written. Not read: the six reviews before 0.7, `docs/product/FRAME.md` (the review
of 0.8 records it as the unfilled template), D-037, D-057 and the lessons.

**What was run.** Swift 6.4.4.

- A reader was written from §3.3's text alone, with a switch at places where the text leaves a choice.
- 118 small Swift files with inert, empty tests were written, and all but one were typechecked alone. The other needs a
  second file and was compiled with it. 75 files that compile in Swift 6 mode were built together and listed with
  `swift test list`. 3 more were listed in Swift 5 mode. The reader's names were compared with both listings.
- The reader was run over the 345 Swift test files of five public repositories (swift-foundation, Alamofire,
  swift-argument-parser, swift-dependencies, hummingbird), as text only. Those files were not compiled.
- F2 was run. The fixed text of the new messages was measured against the 160 characters.

Not run: `pnpm tests-can-fail`, `pnpm meta`, R1, PC1, and any test of 0.9's own behaviour, since none is built.

**Not argued.** What the owner settled: proof by hand with a record, the mechanical entry on a Swift-only change, which
record problems fail, that every form not listed is unreadable, that a line starting with `//` is read as empty but for its two
exceptions, and that ordinary Swift named in Known limitations may be unreadable.

**What held.** Read the plainest way, §3.3 gave every listed test its right name, or made its file unreadable, outside the
cases AR-1 counts. Attributes, raw names, comments, strings, conditional compilation, multi-line strings and regex literals,
nested types and arguments over several lines were all tried. No line read as empty hid a test. Of the 345 public files, 326
were read. Known limitations covers what the other 19 hold, though its wording on 8 of them is off (AR-7).

**The answers to the review of 0.8.**

| 0.8 | in 0.9 |
|---|---|
| AR-1 | holds |
| AR-2 | holds: the searches are a rule of their own, and the Swift version is named |
| AR-3 | holds: the four terms are defined |
| AR-4 | holds in part: the fix does not always follow the reason (AR-2 below), and the limitation is not complete (AR-4 below) |
| AR-5 | holds: the comparison is defined. The list of exceptions is short (AR-5 below) |
| AR-6 | holds |
| AR-7 | not checked against the earlier detail, which this session was not given. AR-1 below gives the present count |
| AR-8 | holds, but for what `kind` means (AR-2 below) |
| AR-9 | holds |
| AR-10 | holds |
| AR-11 | holds, but for the symlink (AR-6 below) |

**The new Acceptance lines.** Each can fail, with two weak spots. "Each kind of reason has its own fix" passes whichever
reason gets which kind (AR-2). "Each search has a file for each way it ends" fails only if the test holds the list of ways
(AR-5).

**#826's lines about the document.** All are met. §4's last clause names `skipped` and `out-at-base`. §3.3 and §3.10 say that
no entry counts and name `base-unreadable`. Acceptance asks for the warning. "What is reused" no longer names W1's reader. The
version moved, and this is its review. The test that pins the warning, and `pnpm meta`, belong to the build.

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
| AR-1 | 3 security findings are open (1 S2, 2 S3). Their detail went to the session that asked for this review | S2 | owner | #817 | |
| AR-2 | The fix for an unreadable file follows `kind`, but no rule says which `kind` it gives, and no fix fits the common reasons | S2 | owner | #817 | |
| AR-3 | A function that two `@Test`s name can be read as one test or as two | S3 | owner | #817 | |
| AR-4 | Known limitations leaves out ordinary Swift that is unreadable, or is read as a test | S3 | owner | — | |
| AR-5 | §8 and Acceptance name four files where the reader and the runner differ on purpose, and §3.3 makes more | S3 | owner | — | |
| AR-6 | §4 still claims a Swift test file that is a symlink, which §3.3 calls `record-no-test` | S3 | owner | — | |
| AR-7 | Hygiene: D-067, a stop with no message, an escape, a helper, a count | S3 | owner | — | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — 3 security findings, counted only

**Where:** F-13. 1 is S2 and 2 are S3. None is fixed at the reviewed commit.

**Proposed resolution.** Settle 2 of them in the Contract's words before the reader is built. The third can be a stated limit.

### AR-2 — The fix does not follow the reason

**Where:** F-13 Contract §3.10 (637–640), §5 `record-unreadable` (801–806), Acceptance (1269–1277), against §3.3 (364–408)
and Known limitations (1043–1045).

§5 says "The fix follows `kind`", and §3.10 gives three: `attribute`, `function` or `character`. No rule of §3.3 says which one
it gives. Some cases are plain, such as a control character. These are not, and each file compiles:

| the Swift | what the author should do | what the three fixes say |
|---|---|---|
| a key path, a closure or a multi-line string in the `@Test`'s arguments, or an `#if` around it | move it to a constant outside the `@Test`, as Known limitations says | "Write it as `@Test func name()`", which drops the arguments; or "Take that character out of the file", if a `{` counts as a `character` |
| `@objc // needed by the runtime`, then `func handle()` | move the comment | nothing about `@objc` |
| `/** This func tests the cart. */` | reword the comment | "Name it in letters, digits and `_`, rename a helper …" |

The first row is the common one. Of the 345 public test files, 19 were unreadable, and 11 of those were that row. The other 8
were generic helpers, whose fix fits. The Changes entry says "each fix follows its reason". It does not yet.

Acceptance asks that "each kind of reason has its own fix". That passes whichever reason is given which kind.

**Proposed resolution.** End each rule of §3.3 with the `kind` it gives. Add three kinds, each fix within 160 characters:

- what stands between an `@Test` and its function: "Move the part it cannot read to a constant outside the `@Test`, or …";
- `@objc`: "Keep comments away from `@objc`, and give it no name that starts with `test`, or …";
- a mention in a comment or a string: "Take the words out of the comment or string, or …".

In Acceptance, name the kind each unreadable file gives.

### AR-3 — One function, two mentions

**Where:** F-13 Contract §3.3 (350–351, 377, 398–399).

    @Test // see the @Test docs
    func a() {}

This compiles, and the runner lists one test. §3.3 finds two attributes, since each whole word `Test` is looked at. Both have a
listed form, and both lead to `func a`. "Each test it finds … needs an entry of its own", and §8 counts a name when two suites
share it. A reader that keeps a list gives `a` twice, and a record with one entry is then `not-proven`. A reader that keeps
functions gives it once. Both fit the text.

Two smaller choices are open too. "Do not start with a digit" can mean ASCII or any language: `@Test func ①()` compiles, and one
reader names it where the other makes the file unreadable. And "the line" of a reason can be the attribute's, or the line of the
character the reader stopped at.

**Proposed resolution.** Add to §3.3: "A function that two `@Test`s name is one test. A digit here is any Unicode N. The line is
the one the reader stopped at." Add a fixture for the first.

### AR-4 — Ordinary Swift that Known limitations does not name

**Where:** F-13 Known limitations (1043–1048), against Contract §3.3 (372–408).

Each of these compiles. The runner lists the plain test beside it, or the test itself. None is named.

Unreadable:

- a string with `\(…)` in it, in a trait or an argument: `@Test(.disabled("because \(why)"))`;
- a function name with a combining mark or an emoji: `func testनमस्ते()`. §3.3 says "a letter or digit of any language", but many
  languages write words with marks, which are not L or N;
- the words "func tests" in a block comment or after code, with no `(`: "This func tests the cart." The limitation says
  "a `func test…(`";
- the word `Test` alone, first on its line, when the line before it holds `//`. A web address in a block comment or a
  multi-line string does this;
- `Test` just after `*/`, as in the text `"src/**/Test.swift"`;
- a comment straight after `@objc`;
- a raw name that holds the words: `` @Test func `a func test runs`() ``.

Read as a test, or unreadable:

- the word `@Test` on a line that starts with `//` and holds a backslash. `/// Splits on \n. Each @Test here is small.` makes its
  file unreadable. A commented-out test with `"\n"` in it is asked for.

None of the 345 public files met any of these, so they are rare. They matter because the author finds the limitation by reading it.

**Proposed resolution.** Add the first two to the bullet on unreadable Swift. Reword the bullet on mentions: "the word `@Test`, or
`func` before a word that starts with `test`, in a block comment, a string, a raw name, a comment after code, or a `//` line that
holds `*/` or a backslash. The word `Test` just after a comment does it too." This edit does not move the `Version:`.

### AR-5 — The list of files that differ on purpose is short

**Where:** F-13 Contract §8 (867–872), Acceptance (1279–1286), against §3.3 (372–375).

Acceptance holds the reader to "those names, … or unreadable" for each file whose tests the runner lists. The exceptions are "a test
in a block comment, a helper named test…, a disabled #if branch or an inherited test". §3.3 also reads as code a test in a string, a
test in a comment after code, and a commented-out test on a `//` line that holds a backslash. The reader names those, and the runner
does not list them. A helper that a mention names is a fifth case. A fixture for any of them breaks the first line of the block.

The line "each search of §3.3 has a file for each way it ends" describes the fixtures. No run goes red when one is missing, unless the
test holds the list.

**Proposed resolution.** Say "a file where text that is not a test is read as one (Known limitations), a disabled `#if` branch or an
inherited test". Add: "the test holds the list of rules and ends, and fails when one has no file".

### AR-6 — A Swift test file that is a symlink

**Where:** F-13 Contract §4 (680), against §3.3 (354).

0.9 adds "not a Swift one" to the row: "a changed test file, not a Swift one, that `spans()` cannot read, or a symlink or submodule
with a test name". The words sit on the first half only. `CartTests.swift` has a test name by §3.2, so in a package that uses Vitest a
symlink of that name is still `unreadable` in §4, and `record-no-test` in §3.3. With no record, §4 fails it and §3.3 calls it
`other-runner`. The review of 0.8 asked for this one in its AR-11.

**Proposed resolution.** Start the row with "a changed test file that is not a Swift one", so that both halves fall under it.

### AR-7 — Hygiene

**Where:** F-13 and D-067, at the lines each bullet gives.

- **D-067 (`decisions.md` 1943)** says a test commented out with `//` at the start of its line "is not asked for". It is, when the
  line holds `*/` or a backslash. Add "unless the line holds `*/` or a backslash".
- **§3.3 (332–333)** stops the run when the head's record is a link, a folder or a submodule. The other three stops name a line, and
  this one has none. §5 gives no message for it. Add one with its next action: save it as a regular file.
- **§3.10 (637–640)** does not say the new `reason` is escaped. It says so for `unreadable`, and §5 calls such a reason a pull
  request's text. Say it is, and whether the 79 characters are counted before or after.
- **Known limitations (1048)** says a helper whose name starts with `test` "is asked for too". A generic one,
  `func testServer<Value>(`, makes the file unreadable instead. 8 of the 345 public files hold one. Add it.
- **Known limitations (1042)** says 1 finding is open, counted in #837. AR-1 can change that count.

**Proposed resolution.** Fix each in the change that carries 0.9's answers.
