# Adversarial review — F-13 tests can fail 0.10

Reviewed: dev/features/tests-can-fail.md @ 97a57f92
Version line: Version: 0.10 (2026-12-23)
Supersedes: docs/reviews/2026-12-23-tests-can-fail-0.9.md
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

97a57f92 is the head of a draft branch, not `main`. This session did not write or edit the document, and had not reviewed it
before. The code on the branch still builds 0.7. A difference between it and 0.10 is expected and is no finding.

**The brief.** Only what changed from 0.9 to 0.10, in the document and in D-067. The whole document was read for contradictions
the changes make with text outside them. One exception: a Swift test the runner lists, that §3.3 neither names nor makes
unreadable, is a finding wherever its cause is.

**What was read.** In full: the change itself, D-067, the review of 0.9, #817 and #837. The document was read whole, but for part
of its older Build map steps and the ends of some long Changes entries. In part: `ci/checks/lib/mt1-messages.mjs`,
`ci/checks/lib/skips.mjs`, `scripts/report.test.mjs` and `BOOTSTRAP.md`. `ci/checks/lib/swift-tests.mjs` was opened only after the
reader below was written. Not read: the eight reviews before 0.9, #826, `docs/product/FRAME.md`, D-037, D-057 and the lessons.

**What was run.** Swift 6.4.4.

- A reader was written from §3.3 and §5's table alone, with a switch at each place where the text leaves a choice.
- 174 small Swift files of inert, empty tests were written, beside the 50 given. Each was typechecked alone. 174 files that compile
  (130 of the first 148 written, and 44 of the 50) were listed with `swift test list`, 169 in Swift 6 mode and 5 in Swift 5 mode.
  The last 26 written were typechecked and read, and not listed.
- 1,250 random spellings of a test were made: spaces, line ends, comments and backticks in and around the parts of `@Test`, `@objc`,
  `func` and the name. The 1,045 that compile were listed, in Swift 5 mode only.
- The reader was run over the 345 Swift test files of five public repositories (swift-foundation, Alamofire,
  swift-argument-parser, swift-dependencies, hummingbird), as text only. Those files were not compiled.
- Each fix of §5's table was measured. `scripts/report.test.mjs` and F2 were run on the branch, and both pass.

Not run: `pnpm tests-can-fail`, `pnpm meta`, R1, PC1, and any test of 0.10's own behaviour, since none is built.

**Not argued.** What the owner settled: proof by hand with a record, which record problems fail, that every form not listed is
unreadable, the rule on `//` lines, that `@objc` with brackets is unreadable on anything, that a mention is not told from code, and
that ordinary Swift named in Known limitations may be unreadable.

**What held.** Outside AR-1, the reader missed no listed test under any switch, in the 174 files or in the 1,045 spellings. It gave a
name the runner does not list only where Known limitations says so. §5's six fixes are 92, 123, 129, 150, 142 and 127
characters. The unreadable-file message is 160 when the line and reason take their 79. For each of the six rows, one common case was
written, fixed as the row says, and then read with the right name.

**The public files.**

| | |
|---|---|
| files read as text | 345 |
| files the reader could read | 325, of which 37 hold no test |
| names given | 4,818 |
| unreadable, `between` | 11 (four `#if`, three closures, three key paths, one multi-line string) |
| unreadable, `function` | 8 (all generic helpers) |
| unreadable, `objc` | 1 |
| unreadable, `character`, `comment` or `attribute` | 0 |
| tests a plain search shows that the reader neither names nor makes unreadable | 0 |
| files with `@objc` and brackets on a function | 1 |
| files with `@objc` and brackets on anything else | 0 |

Known limitations names what each of the 20 holds. No switch changed an answer on these files.

**Choices the text leaves.** The one that bears on AR-1 went with its detail.

| the choice | does the answer differ on Swift that compiles |
|---|---|
| whether a line read as empty still "holds `//`" for the comment case | yes: a comment-only line, then a line starting `Test.current`, is read or is unreadable. "Read as empty" favours the first. Neither loses a test |
| a comment between an `@Test`'s `func` and its name: `function` or `comment` | the `kind` and fix differ (AR-2) |
| `@objc` not written as listed, with brackets: `attribute` or `objc` | the `kind` and fix differ (AR-2) |
| which place is reported when a file has two | the line, `kind` and fix differ (AR-2) |
| a `.` before `func`: touching it, or past spaces | no |
| a `.` before `Test` with no name before it | no |

**The answers to the review of 0.9.**

| 0.9 | in 0.10 |
|---|---|
| AR-1 | the rule on `@objc` and the order of the comment case hold on every spelling tried. AR-1 below gives the present count |
| AR-2 | holds in part: there is one table, and every rule has a row. One row's fix does not fit two of its cases, and two spellings fall in two rows (AR-2 below) |
| AR-3 | holds: one test, any Unicode N, and the line the reader stopped at |
| AR-4 | holds for each case it listed. More ordinary Swift is left out (AR-5 below) |
| AR-5 | holds in part: the test now holds its list, and the exceptions are still short (AR-4 below) |
| AR-6 | holds: both halves of §4's row are now for a file that is not a Swift one |
| AR-7 | holds: D-067 agrees with §3.3, the stop has its message, §3.10 and §5 place the escape, and the generic helper is named. The count of 1 matches #837 at this commit |

No answer makes a new contradiction in §3.10, §4, the Threat model, the Build map or D-067.

**The new Acceptance lines.** Each can fail.

- The line on a file "where text that is not a test is read as one" can fail. Its list of exceptions is short (AR-4).
- The line on the list and §5's table can fail. It cannot see a rule missing from the list itself. Two builders can also
  expect different kinds for one file (AR-2).
- The line on a function that two `@Test`s name can fail: a reader that keeps a list gives two names.
- "An entry with test: null proves a function named null" can fail.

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
| AR-1 | 1 security finding is open (S3). Its detail went to the session that asked for this review | S3 | owner | #817 | |
| AR-2 | One row's fix does not fit two of its cases, and two spellings fall in two rows | S3 | owner | — | |
| AR-3 | Two fixes start with "Take", which the test §5 cites refuses | S3 | owner | — | |
| AR-4 | §8 and Acceptance except an inherited test, and not the three other kinds Known limitations names | S3 | owner | — | |
| AR-5 | Known limitations still leaves out ordinary Swift that is unreadable, and gives one wrong way out | S3 | owner | — | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — 1 security finding, counted only

**Where:** F-13. It is S3, and is not fixed at the reviewed commit. Its cause is text 0.10 did not change.

**Proposed resolution.** One sentence in the Contract closes it. That wording was tried here. It lost no listed test, and it made no
public file unreadable that was readable before.

### AR-2 — One row does not fit all it covers

**Where:** F-13 Contract §5 `record-unreadable` (808–817), against §3.3 (394–409) and Acceptance (1303).

§5 says "Every rule of §3.3 that makes a file unreadable is in one row". These files compile:

| the Swift | what the author should do | what §5 gives |
|---|---|---|
| `@Test func a1 /* why */ () {}` | move the comment | `function`: "Name a test in letters, digits and `_`, start no helper with `test`, reword a comment" |
| a tab between `func` and the name | write one space | the same fix, which says nothing about it |
| `@Test func /* why */ a1() {}` | move the comment | `function`, by the rule on the name; or `comment`, by the function search, when a `func` whose name cannot be read counts as one "that no `@Test` names" |
| `` @`objc`(testA) func a() {} `` | write `@objc`, with no brackets | `attribute`, as not written as listed; or `objc`, as followed by a `(` |

Rewording the comment in the first row leaves the file unreadable. Acceptance fails when "a file gives another kind or fix", so two
builders can write tests that disagree on the last two rows.

Nothing says which place is reported when a file has two. A generic helper on line 3 and a closure on line 5 give `function` or
`between`.

Two smaller misfits are in the `between` row: a comment inside a comment, and an `#if` around `@MainActor`. Neither can move to a
constant.

None of the 345 public files met any of these.

**Proposed resolution.** Give a comment between `func`, the name and its `(` the kind `comment`, and say so in both rows. Write
"in letters, digits and `_` after one space" in the `function` fix, which makes it 158 characters. Say that `@objc` with a `(` is
always `objc`, and that the first place in the file is the one reported.

### AR-3 — Two fixes the message test refuses

**Where:** F-13 Contract §5 (739–740, 812, 817), against `scripts/report.test.mjs` (241).

§5 holds each fix to "one sentence that starts with a verb, each at most 160 characters (`scripts/report.test.mjs`)". That test keeps
a closed list of verbs, and "take" is not in it. The fixes for `character` and `objc` start "Take that character out of the file" and
"Take the brackets off `@objc`". The test goes red once a known-bad fixture gives either kind. The builder must then change the
Contract's words, or widen a list the gate runs.

The `not-proven` fix has the same fault in text 0.10 did not change: it starts "Prove it".

**Proposed resolution.** Write "Remove that character from the file, …" (92 characters in all) and "Write `@objc` with no brackets, and
start a test's own name with `test`, …" (128). Reword "Prove it" in the same change.

### AR-4 — The list of files that differ on purpose is still short

**Where:** F-13 Contract §8 (884–885), Acceptance (1299–1300), against Known limitations (1053–1054).

Known limitations names four kinds of test the file's own text does not show: "one a macro writes, one a class inherits, one a suite
builds as it runs, one whose Objective-C name another file gives". The fourth is new in 0.10. The runner can list each, and the reader
gives no name for it. §8 and Acceptance except only "an inherited test". A fixture for any of the other three breaks "the reader gives
those names … or unreadable".

**Proposed resolution.** In both places, replace "an inherited test" with "a test the file's own text does not show (Known
limitations)".

### AR-5 — Ordinary Swift Known limitations still does not name

**Where:** F-13 Known limitations (1056–1065), against Contract §3.3 (377–409) and §5 (813).

Each of these compiles and is unreadable. None is named:

- in an `@Test`'s arguments: a macro (`#require(…)`, `#function`), a name in backticks (`` .tags(.`default`) ``) or a regex literal;
- a comment inside a comment, between an `@Test` and its function;
- a comment or a tab between `func` and the name, or a comment between the name and its `(`;
- `case .Test:` on the line after `switch k { // both`. The bullet says "The word `Test` just after a comment", and here a `.` and a
  word stand between.

The bullet on mentions says "Take the word out". For real code such as `Test.current` on the line after a trailing comment, that is the
wrong step. §5's fix for the same file is right: move the comment.

None of the 345 public files met any of these, so they are rare.

**Proposed resolution.** Add the first three to the bullet on unreadable Swift. In the bullet on mentions, write "The word `Test` after a
comment, with only spaces, a `.` or a name between, does the second: move the comment." This edit does not move the `Version:`.
