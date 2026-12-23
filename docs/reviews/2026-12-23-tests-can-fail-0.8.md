# Adversarial review — F-13 tests can fail 0.8

Reviewed: dev/features/tests-can-fail.md @ b3533d68
Version line: Version: 0.8 (2026-12-23)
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

b3533d68 is the head of a draft branch, not `main`. This session did not write or edit the document, and had not
reviewed it before. The code on the branch still builds 0.7. A difference between it and 0.8 is expected and is no finding.

**The brief.** The whole document, with most care on what changed since 0.7: the list of Swift forms the step reads, the
two new failures for a record, and the warning for a base record that cannot be read.

**What was read.** In full: the target, the reviews of 0.6 and 0.7, D-067, `ci/checks/lib/swift-tests.mjs`,
`ci/checks/lib/tests-by-hand.mjs`, #826 and #837. In part: D-037, #817, `ci/checks/lib/mt1-messages.mjs`,
`ci/checks/lib/yaml-list.mjs`, `ci/checks/lib/skips.mjs`, `ci/checks/lib/mutation-tests.mjs`,
`ci/checks/lib/mutation-git.mjs`, `ci/mutation.mjs`, `scripts/report.test.mjs`, the Swift-name tests, one by-hand
fixture, `BOOTSTRAP.md` and `process/intake.md` on this step. `docs/product/FRAME.md` is the unfilled template in slipway.
The five reviews before 0.6, D-057 and the lessons were not read.

**What was run.** Swift 6.4.4. 78 one-form Swift files were written, holding inert, empty tests only, and each of them was
typechecked alone. The 71 that compile in Swift 6 mode were listed with `swift test list`, then 10 files in Swift 5 mode,
3 of them new.
A reader written from §3.3's text alone was run on the 78, with a switch at each term the text leaves open, and its answer
was compared with the listing. Today's `swiftTestNames()` and `readByHand()` were run on a few of the same texts. F2 was run.
Not run: `pnpm tests-can-fail`, `pnpm meta`, PC1, and any test of 0.8's own behaviour, since none is built.

**Not argued.** What the owner settled: proof by hand with a record, the mechanical entry on a Swift-only change, which
record problems fail, and that every form not listed is unreadable.

**What held.** With each open term read the plainest way, every `@Test` that compiled and has a listed form was given its
right name. The strings, the comments, the module forms, raw names in backticks, attributes between `@Test` and `func`, and
arguments over several lines all matched the listing. The two new failures are in §3.3, §4's table, the `nothing-judged`
list, the second share, §5, the Threat model, Known limitations and Acceptance. The Threat model counts its four cases
correctly. D-067 agrees with the document on what fails and what warns.

**#826's lines about the document.** §4's last clause is met. §3.3 and §3.10 are met, but Known limitations still says the
opposite (AR-1). "What is reused" is met. The version moved, and this is its review.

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
| AR-1 | Known limitations says no warning is given when the base's record cannot be read; §3.3, §3.10, §5 and Acceptance say one is | S2 | owner | #817 | |
| AR-2 | §3.3 rests on "every spelling it knows of", which no one can build to or fail, and names no Swift version | S2 | owner | #817 | |
| AR-3 | Four terms in §3.3's rules can be read two ways, and the two readers give different answers on ordinary Swift | S2 | owner | #817 | |
| AR-4 | The word `@Test` in a prose comment asks for proof of a helper, or makes the file unreadable; no limitation says so, and the fix does not help | S2 | owner | #817 | |
| AR-5 | Acceptance asks the reader for exactly the names the runner lists; §3.3, §8 and Known limitations say it gives more, or fewer | S2 | owner | #817 | |
| AR-6 | No acceptance line fails when the two new failures also make `nothing-judged`, count in the wrong share, or when an unreadable base record lets the run pass | S2 | owner | #817 | |
| AR-7 | 3 security findings are open (1 S2, 2 S3). Their detail went to the session that asked for this review | S2 | owner | #817 | |
| AR-8 | §3.10 does not say where the record holds `record-unreadable` and `record-no-test` | S3 | owner | #817 | |
| AR-9 | The Threat model's first promise has no scope, and Known limitations names ways round it | S3 | owner | — | |
| AR-10 | Three messages do not fit their case: a length, a next action, and a test named `null` | S3 | owner | — | |
| AR-11 | Hygiene: `Amends:`, #837, D-067, three record cases §3.3 leaves out, the Build map | S3 | owner | — | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — Known limitations still describes 0.7

**Where:** F-13 Known limitations (1019–1020), against Contract §3.3 (339–341), §3.10 (621), §5 (780–782) and Acceptance
(1248–1253).

Known limitations says: "When the base's `ci/tests-by-hand.yaml` cannot be read, no entry counts, and no warning says why
(#826)." 0.8 adds that warning. §3.3 says "one `base-unreadable` warning says so", §5 words it, and Acceptance asks for it.
The line was true of 0.7. It is also the one #826 was opened to remove.

**Proposed resolution.** Keep the limit and drop the clause: "no entry counts, and a warning says so. Mend the record alone
first, then add proofs in the next pull request."

### AR-2 — The sentence that promises completeness is not a rule

**Where:** F-13 Contract §3.3 (356–359, 375–377), §8 (833–837) and Acceptance (1240–1246).

§3.3 says the step "looks for a test in every spelling it knows of, and any it finds that is not a listed form makes the
whole file unreadable." The listed forms are exact. What counts as finding a test outside them is not. "It knows of" is
whatever the builder thought of. The rules then give examples ("a backtick, a comment between the parts, a generic one")
where a definition is needed. Two builders can both meet the text and differ on what they find.

Acceptance cannot catch the difference. Its third line asks for "one case for each rule of §3.3", so it tests the examples.

The list also has no version. Vitest is held to "4 and 5", and a major with no recording stops the run. For Swift, §8 records
the version its listing ran on and says to record again "when a form is added". Nothing says which Swift versions the list
is good for, or what makes anyone look when a new one arrives.

**Proposed resolution.** State what the step looks for as a rule of its own, apart from what it accepts, and define it by
what the Swift compiler takes, not by examples. Drop "it knows of". Give each part of that rule a fixture. In Known limitations,
name the Swift version the list was checked on.

### AR-3 — Four terms two builders would read differently

**Where:** F-13 Contract §3.3 (364–377).

Each reading below fits the text. Each gives at least the real names, or an unreadable file, so none hides a test. They
still turn a pull request red with one builder and green with another.

- **"letters, digits and `_`"** (364, 372, 376, 379). ASCII, or any language's? For `func testÜber()`, which the runner
  lists, one reader gives the name and the other makes the file unreadable.
- **"a bracket is still open there"** (371). `<` and `>` are in the list of allowed characters beside `( ) [ ]`. For
  `@Test(.enabled(if: 1 < 2)) func a()`, which compiles and is listed, a reader that counts `<` as a bracket makes the
  file unreadable.
- **"when another `@Test` comes first"** (371). Does one inside a string or a comment count? `func` is said to count only
  "outside strings and comments"; `@Test` is not. `@Test // was @Test func old()` before the real function gives two names
  to one reader and an unreadable file to the other.
- **"a `func` with a comment straight after it"** (377). Touching it, or after a space? `func /* c */ load()` is read by one
  and not by the other.

**Proposed resolution.** Say: letters and digits of any language (Unicode L and N); brackets are `( )` and `[ ]` only; an
`@Test` in a string or a comment does not count as "another"; a comment after `func` counts with or without space before
it. Add one fixture for each.

### AR-4 — `@Test` in prose is read as an attribute

**Where:** F-13 Contract §3.3 (358–359, 361–366), §5 `not-proven` and `record-unreadable` (768–773), Known limitations
(1007–1011).

"The file is read as text with nothing stripped, so a commented-out test is asked for too". A comment that only mentions
`@Test` is read the same way. Two files show it. Both compile, and the runner lists one test in each.

- `// MARK: - @Test helpers`, a blank line, then `func makeCart() -> Int { 1 }`. The rules name `makeCart` as a test. The
  author is told it "has no proof by hand", and to run it against broken code.
- `// Each @Test gets a fresh instance of this suite.` inside a suite. The rules make the file unreadable, whatever its
  tests look like. A doc comment above a test that says `@Test` does the same.

Known limitations covers "a helper whose name starts with `test`, or a test in a comment or a string". Neither case is one
of those. The bullet on unreadable Swift names "a closure, a key path or a division in an `@Test`'s traits, for one", and
not this.

The fix given for an unreadable file is "Write each test as `@Test func name()` or `func testName()`". Here they already
are. The one other way out is to excuse the file, which excuses its good tests too. The code of 0.7 told the reader to take
it out of comments and to rename a helper. 0.8's wording lost both.

**Proposed resolution.** Add the case to Known limitations. Let the fix follow the reason: for an attribute in a comment, take
the word out or write it without the `@`; for a helper, rename it; for the rest, the text 0.8 has. Skipping a mention that
no `func` follows on its own line would be the larger choice, and the owner's.

### AR-5 — Acceptance and §8 give the reader two different answers

**Where:** F-13 Acceptance (1240–1246), against Contract §3.3 (358–359), §8 (833–837) and Known limitations (1004–1011).

Acceptance says: "for each file the reader gives the names the runner listed, or unreadable, and never fewer names or
others". The rest of the document says otherwise, in both directions.

- **Others.** A commented-out test "is asked for too", and so is a helper named `test…`. The runner lists neither. In the
  listing run here, a `func test…` that takes an argument, returns a value, is `private` or `static`, or sits inside another
  function was not listed. The rules name each of them.
- **Fewer.** A class that inherits a test is listed with it. The rules give the name once, for the base class. Known
  limitations says so.

§8 allows for the first with "a form the runner does not list". Acceptance does not, and neither allows for the second. A
builder who follows Acceptance cannot add a fixture for a behaviour §3.3 asks for.

The comparison itself is not defined. The runner prints `ScratchTests.St10/t10(_:)`, and backticks around a raw name. The
reader gives `t10`.

**Proposed resolution.** In Acceptance: "for each file whose tests the runner lists, …; a file with a commented-out test, a
helper named `test…`, a disabled `#if` branch or an inherited test is held to the names written beside it". In §8, say that a
listed name is compared without its module, its suite, its argument labels and its backticks, and is counted when two
suites share it.

### AR-6 — Three rules of 0.8 that no acceptance line holds

**Where:** F-13 Contract §3.3 (339–341), §4 (662–663, 678–680), against Acceptance (1232–1238, 1248–1260).

- **`nothing-judged`.** §4 says `record-unreadable` and `record-no-test` never make it. The two new fixtures are "each beside
  a judged test", where `nothing-judged` cannot fire whatever the code does. The other block says the run "exits 1 with
  `record-unreadable`", not "exactly". The review of 0.6 found the same gap for `not-proven` (its AR-3), and
  `by-hand-partial-alone` was added for it. The new states have no such fixture.
- **The shares.** §4 puts both states "in the second only". No line checks it.
- **The base record.** The block says "no entry counts, and one `base-unreadable` warning says so". It gives no exit code. A
  build that prints the warning and exits 0 on a Swift-only pull request meets the block word for word. §3.3 leaves the state
  to be worked out too: with no entry counted, the file has no record, so it is `other-runner`. And no line checks that there
  is no warning when the head's record holds no entry.

**Proposed resolution.** Add a fixture for each new state with no judged test, exiting 1 with exactly that finding and with
the second share counted. In the base block, add: "the Swift file is `other-runner`, and with no other test judged it exits
1 with `nothing-judged`; with no entry at the head there is no warning". Say `other-runner` in §3.3.

### AR-7 — 3 security findings, counted only

**Where:** F-13. 1 is S2 and 2 are S3. None is fixed at the reviewed commit.

**Proposed resolution.** Settle them in the text before the reader is built, or record the count in Known limitations with an
issue number.

### AR-8 — The record's new states have no place in §3.10

**Where:** F-13 Contract §3.10 (604–623), against §3.3 (346–350) and §4 (652, 658, 678–680).

§3.3 says the file "is `record-unreadable`, with the line and the reason". §3.10 lists every field of the record and names
neither state. §4 implies `notJudged`, since both count in a share of the tests not judged. A builder has to work that out,
and also that `name` is null, that `detail` holds the reason, and that the file counts as one new test. A file in which the
step found no test then adds one to "new tests". `not-proven` has the same gap from 0.7. §3.10 is what the fixtures are
written from.

**Proposed resolution.** In §3.10, after `notJudged`: "for a Swift file, `why` is also `not-proven`, `record-unreadable` or
`record-no-test`; for the last two `name` is null, `detail` holds the line and the reason or is null, and the file counts as
one".

### AR-9 — The first promise is wider than the limits below it

**Where:** F-13 Threat model (867–872), against Known limitations (945–948, 966–971) and Threat model (898–900).

The bold text opens: "a pull request cannot make the step pass by changing a file the owner is not shown." Known limitations
says a test file renamed to a name outside the pattern "reads as 'removed or renamed away' while its tests run". It also says
a test that imports its subject by an alias is "not judged, not failed, while another new test of the pull request is
judged". Each is a pass gained by editing a test file, which the owner is not asked about.

The sentences after it hold. 0.8's "it finds and does not judge" gives the second its scope, and the four cases match §4.
A Swift file with no record is named as a file and not by test, which "finds" allows, since the step does not read it.

**Proposed resolution.** Give the first sentence the same scope: "Beyond what Known limitations names, a pull request
cannot …".

### AR-10 — Three messages that do not fit their case

**Where:** F-13 Contract §3.3 (329–330), §5 (705–707, 771–773, 780–782).

- **Length.** §5 holds each sentence to 160 characters. `record-unreadable` has 81 fixed ones, so the path and the reason
  share 79. With a path of 56 characters and a short reason, the line is 192. Say that the path is not counted, as the tests
  already do for other messages, and that the reason is at most 79.
- **Next action.** The `base-unreadable` fix is "Merge the mended file in a pull request of its own". The base is the merge
  base (§3.1). When the default branch was mended after the branch was cut, that is already done, and the message sends the
  author to do it again. Add: or merge the default branch into this one when it is mended there.
- **A test named `null`.** §3.3 stops the run on "a field missing or blank". The reader built for 0.7 takes the word `null`
  for blank, so `test: null` is exit 2 and says the entry has no `test:`. `@Test func null()` compiles and is listed, and
  suits a test of a decoder. Say what blank means, and let `test:` be any name.

**Proposed resolution.** As each bullet says.

### AR-11 — Hygiene

**Where:** F-13, at the lines each bullet gives; D-067.

- **`Amends:` (10)** says D-067 changes "§3.3, §3.7, §3.10, §4, §5 and §6". 0.8 adds a Swift paragraph to §8, and its Changes
  entry says so.
- **Known limitations (1004–1006)** says "The findings open on this are counted in #837", of tests the text does not show.
  #837 holds 1 finding, and asks that "no verdict of the step changes" when it is fixed. Asking about a test nobody was asked
  about would change a verdict. As written, the two do not describe the same thing.
- **D-067** does not record that the step reads only listed forms and that anything else is unreadable. It changes which
  pull requests go red, and the brief for this review calls it the owner's. Add one line.
- **§3.3 (326–341)** says what happens when the base's record is a link, and not when the head's is. The code takes that for
  no record, with no word. It also says "a line the reader cannot read" for the base, where the head has two more cases: a
  field missing or blank, and a date that is not a real day. Say all three stop the base's entries from being compared.
- **§3.3 (350) and §4 (650)** both claim a Swift test file that is a symlink in a package that uses Vitest: one as
  `record-no-test`, the other as `unreadable`.
- **§3.3 (367–368)** refuses `\u{…}` in a display name. It cannot close a string, so refusing it gains nothing.
  `@Test("caf\u{e9}")` compiles and is listed. Known limitations' "for one" list could also name it, with `#if` around an
  attribute and raw or multi-line strings.
- **Build map** has no step for #817 or for 0.8. A builder has no list of what changes with it: the `by-hand-unused` fixture,
  which holds two reasons §3.10 drops, and the `BOOTSTRAP.md` lines that tell a project what a record fails on.

**Proposed resolution.** Fix each in the change that carries 0.8's answers.
