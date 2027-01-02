---
prd-ref: D-037
status: draft
---

# F-13 — Tests can fail: a pull request's new tests must each fail on a change to the code

Version: 0.18 (2027-01-02)

Amends: D-067 changes §3.3, §3.7, §3.10, §4, §5, §6 and §8: a Swift test can be proven by hand, and the mechanical entry excuses a Swift-only change (#817).

Amends: D-057 changes §3.1, §3.2 and §3.5: every test in a changed test file is new (#684).

Amends: D-057 changes §3.2, §3.5 and §3.10: a change outside every test file is found by comparing runs on the base and the head (#685).

Amends: D-057 changes §3.5, §4 and §5: a call the pull request did not change, that the base's run also places no test in, is `out-at-base`, not a finding, when its text names one call on each side (#722).

## Problem

**Job:** when a pull request adds tests, I want each new test shown to fail when the code it covers is
changed, so I can read a green suite as "this works" and not as "something ran".

Slipway proves its own checks can fail: every check has a known-bad fixture, and `pnpm meta` fails a check
that no longer goes red on it. A product's tests get prose only. `docs/testing-strategy.md` says "a test must
be able to fail", and the cold review asks the reviewer to revert the mechanism and run that one test (L-04,
enforcement status `prose`). Nothing fires. A test that cannot fail reads as coverage, and of the three
questions asked before anything ships, "does it work?" rests on the tests.

Evidence: L-04 was written from a real miss (a new test that could not fail read as coverage). Workaround
today: a reviewer changes the code by hand, when they remember. Frequency: every pull request that adds a
test, in every project. Why now: it is the one of the three questions with no check behind it, and #379
orders it before the next real milestone goes active.

Serves `SLIPWAY.md`'s thesis, a rule exists only where something fires. Decision: D-037, amended 2026-11-02.
Issue: #51, part of #379; revised by #439.

**Verdict: RESHAPE.** The problem is real; the ask's first line is not buildable. #51 asked for a mutation
score held by the existing ratchet on the files a pull request changes. `ci/ratchet.mjs` fails a number that
rises, a score is better when higher, and "the files this pull request changed" is a different set every
time, so one stored number compares unlike things. What proceeds: no stored number. A pull request fails when
a test it adds or edits never fails, whatever is changed in the code its test file imports (the owner's
picks, 2026-10-08 and 2026-10-12, D-037).

| option | for | against | verdict |
|---|---|---|---|
| do nothing | no work, no CI minutes | the rule stays prose; L-04 already records it failing | rejected |
| the ask: a mutation score under the ratchet, per pull request | one number | cannot be built as written (above) | rejected: reshaped |
| a stored count of surviving changes per source file, down never up | keeps the ask's wording | every pull request that adds a source file edits `ci/baselines.json`, a file that needs the owner's yes; a file's count rises as code is added | rejected by the owner |
| new tests must fail once, and any surviving change on a changed line fails too | strictest | a comment in the code for every change that cannot be noticed (a log message, an equivalent rewrite) | deferred: Out of scope, with its trigger |
| new tests must fail once; surviving changes are listed | catches the test that cannot fail; old untested code never blocks work | nothing reads a list of warnings, and listing spends the time the step's limit is racing | chosen 2026-10-08; the listing withdrawn 2026-10-12 (L-69) |
| **new tests must fail once, by something other than a plain crash** | also catches the test that calls the code and asserts nothing | a test with no assertion still passes when the code's own error is what fails it | **chosen** |
| only an assertion failure counts | one line to state | measured to fail tests that were fine: on the scratch project, 2 of 38 that assert on an element a change removes, so the query throws first | rejected by the owner (D-037, measured 2026-10-12) |
| StrykerJS as the tool | maintained, more kinds of change, 60 s on the measured change | wrong and green with the newest Vitest today; two dev dependencies per project; a full analysis where one failure per test is needed | rejected (D-037) |
| run the new tests against the base version of the changed source | no new code, one test run | every test of a new file fails on the base because the import is missing, so it is blind where most new tests are | rejected (D-037) |

Design calls taken with the orchestrator session, not the owner (slipway process design within
`process/decision-defaults.md`): a pull request that only adds tests is judged against the files those tests
import; the verdict refuses a record that is not for the commit under review; a test left unjudged is always
named with a reason the step can state. Its first advice, that a new test with nothing to be judged against
fails, was changed after the measurement and put to the owner. Taken by this session under decision-defaults
§1, §4 and §10 and D-004: a script with no dependencies gives the verdict; the code is changed in a copy
outside the project, never in the working tree; the step runs outside `pnpm verify`; a
test that cannot be judged for good is excused in `ci/exceptions.yaml`, the registry that already holds dated
exceptions.

Changed on 2026-10-12, answering the review of the draft
(`docs/reviews/2026-10-09-tests-can-fail-unversioned.md`). The owner's picks, recorded in D-037: what counts
as failing; a test file nothing runs fails; the judged tests are what the package's `test` script runs, not
what a bare runner lists; out of time stays a failure and is timed on a hosted runner before the build; a pull
request that changes no test passes; the listing is withdrawn. Taken by this session under decision-defaults
§3, §4 and §5: the record never leaves the process that made it; a new test that fails with nothing changed
is a finding, not a test left unjudged; a mechanical edit to a test still makes it new.

Changed on 2026-10-13, answering the review of 0.2 (`docs/reviews/2026-10-12-tests-can-fail-0.2.md`) under the
owner's cap of the same day: 0.3 changes what nine findings need and nothing else, and the others are carried
into the build as a line under the Build map step that touches each. The owner's picks, recorded in D-037:
lines removed from a test edit it; a pull request whose new tests are all unjudged fails; a mechanical change
across many test files takes one dated line that counts only in the pull request that adds it, which replaces
this session's call of 2026-10-12 that such a pull request stays red; a test's support files are left out of
its subjects by a closed list of names; step 0's stop line. Taken with the orchestrator session: the job
checks out the pull request's head commit, so one commit is diffed, copied and held to; `never-run` is for a
file a runner could list; a deleted test file and a change outside every test are counted and are not
findings; the run is built before the verdict, so the job is added once with the run behind it.

Changed on 2026-11-02, after Build map step 0 crossed its stop line (#439). Step 0 timed the scratch change at
84 s on a hosted runner, and a real project left more than a third of its new tests not judged. The owner's
pick of 2026-10-14, recorded in D-037: no `mutation` job in CI, because a job on every pull request that
changes a test spends the project's Actions minutes each time. `/work-ticket` runs the step on the machine
building the pull request, before it is marked ready, and copies its result into the pull request. The cost
taken: the rule fires only where `/work-ticket` runs. 0.4 removes the job and the hosted-runner budget, sets
the figures from a re-run on the building machine (D-037, amended 2026-11-02), says the step stops every
process it starts, and re-splits the Build map. Taken by this session under decision-defaults §1: MT1's
fixture form runs in the `meta` script on a green record, so W1 holds with no job.

## Fit

Steps 1–9 are built (#630, #631, #632, #633, #634, #817, #847, #695, #901). Each line says what the build uses.

Reuses:
- Built (#633): the verdict reports through `report()` in `ci/checks/lib/report.mjs`, with PC1's `expected.json` layout
  (`ci/checks/meta/pc1-positive-control.mjs`) for the known-bad cases under `ci/fixtures/known-bad/mt1/`.
- Built (#632): reads git through `trustedGit` in `ci/checks/lib/manifest.mjs`, and a workspace's packages
  through `discoverWorkspace()` in `ci/checks/lib/workspace.mjs`.
- Built (#632): reads dated excuses with `expiryProblem()` in `ci/checks/lib/exceptions.mjs` and `readList()` in
  strict mode (`ci/checks/lib/yaml-list.mjs`), from `ci/exceptions.yaml` as the commit holds it, not
  `loadRegistry()`, which reads the file on disk; `ci/tests-can-fail.yaml` the same way.
- Built (#817): reads `ci/tests-by-hand.yaml` with the same `readList()` in strict mode, judges its `date` with
  `expiryProblem()`, and compares it with the merge base as §3.7 does for the mechanical entry.
- Built (#695): reads the base's copy of `ci/exceptions.yaml` and `ci/tests-by-hand.yaml` with `readBaseList()`,
  which is strict mode without its rules on characters that do not show.
- Built (#633): the `meta` script runs the verdict on a green record, `ci/fixtures/mt1-green`, as `s1-status.mjs` runs
  on `ci/fixtures/status`, so W1 finds it run with no job of its own.
- Not reused: W1's reading of root scripts. The step reads a package's `test` script with its own reader
  (`ci/checks/lib/runner-call.mjs`), as one plain call to Vitest.
- Built (#630): the vendored parser is in `ci/checks/lib/vendor/`, recorded in its `README.md` table and held by a
  hash test, `scripts/mutants.test.mjs`, as `scripts/workflow-yaml.test.mjs` holds `js-yaml.mjs`.

Numbers:
- How many changes were made to the code a test's file imports, and whether the test failed on one, are
  counted once, by the run (`ci/mutation.mjs`, §3), into its record; the verdict reads them and adds nothing.
- The summary's counts (new tests, passed, failed, not judged, and the lines under it) are calculated once,
  by the verdict (`ci/checks/meta/mt1-tests-can-fail.mjs`, §4), from that record.
- The time spent, against the budget and the limit, is measured once, by the run, and written to the
  record as `seconds` beside `budget`; the verdict compares them.

New: the run (`ci/mutation.mjs`), the change list (`ci/checks/lib/mutants.mjs` with its vendored parser), the
reader of the runner's output (`ci/checks/lib/runner-output.mjs`), the verdict MT1, and for #817 the record of tests
proven by hand (`ci/checks/lib/tests-by-hand.mjs`) and the reader of Swift test names (`ci/checks/lib/swift-tests.mjs`). Searched with
`rg -i "mutation|mutant|stryker"` and for a reader of a test run or of a `test` script's words: under `ci/` and
`scripts/`, nothing; the one code hit is step 0's probe, `dev/probes/tests-can-fail/measure.mjs` (#433), which
builds changes and reads Vitest's output to measure, and is not shipped. So each is new.

## Contract

Verified against: 248bcfca 2027-01-02 — `ci/ratchet.mjs` (fails a number above its baseline; one named number
per baseline; `ci/baselines.json` holds `feature-fit` and `prose`, nothing per file), `ci/verify.mjs` and
`ci/checks/lib/tasks.mjs` (verify runs `check`, `lint`, `test`, `build` in every package, prints a count of
skipped-test markers, and runs nothing else), `.github/workflows/ci.yml` (`verify` runs `ci/before-verify.sh`
after the install when the file exists), the `meta` script in `package.json` (it runs
`node ci/checks/meta/s1-status.mjs ci/fixtures/status`, a check on a fixture of its own),
`ci/checks/meta/` (PC1 runs each check as `node <check> <fixture folder>`, fails a case that passes, and lets a
fixture set only `CHECK_TODAY`, `CHECK_NOW`, `SLIPWAY_TEMPLATE_FIXTURE` and `CHECK_HEAD`),
`ci/checks/meta/w1-declared-vs-invoked.mjs` (two clauses, and in slipway a third for `scripts/**/*.test.mjs`: every gated script, a name matching `GATED` in
`ci/checks/lib/tasks.mjs`, `^(check|lint|test|build|typecheck)(:[\w:-]+)?$`, and every check under
`ci/checks/meta/`, must be run by a workflow that runs on a pull request or a push; a root script such a
workflow calls counts, followed up to 3 levels; a `node ci/checks/meta/<check>.mjs` line counts for that
check; `check:prose` is run by `ci.yml` for the first clause), `ci/checks/lib/report.mjs` (exit 0, 1, 2;
warnings never change the exit code; project text is escaped), `ci/checks/lib/manifest.mjs` (`trustedGit`),
`ci/checks/lib/workspace.mjs` (`discoverWorkspace`), `ci/checks/lib/vendor/` (two parsers, `js-yaml.mjs` and
`babel-parser.mjs`, their licences and a README; their hashes are pinned by `scripts/workflow-yaml.test.mjs` and
`scripts/mutants.test.mjs`), `ci/exceptions.yaml` and
`ci/checks/lib/exceptions.mjs` (dated entries by id; FO1 judges every entry whose id does not start
`pnpm-lock.yaml#`, `docs/milestones#` or `tests-can-fail#`), `ci/checks/lib/yaml-list.mjs` (`readList`: one list of flat mappings, the first key opens
an item; strict mode throws on a key it was not given, and on the characters §3.3 names, but for the base's copy), `ci/checks/lib/gate-files.mjs` (the files the harness
asks about), `dev/ownership.yaml` (`ci/before-verify.sh` and `ci/exceptions.yaml` are `seeded`), `docs/testing-strategy.md`
and `process/cold-review.md` (the L-04 prose), `.claude/skills/bootstrap/SKILL.md` (the default app: Vite,
React, TypeScript, a `test` script of `vitest run`), `.gitignore` (`node_modules/`).

The step has two parts. `ci/mutation.mjs` changes the code and runs the tests, and returns a record of what
happened. `ci/checks/meta/mt1-tests-can-fail.mjs` reads that record and gives the verdict. The verdict, the
list of changes a source text gets, the parser, the reader of a `test` script and the reader of the test
runner's output all run on bare Node with nothing installed, so `pnpm meta` proves them in slipway (D-004,
D-037); only the call to a real test runner is proven in a project.

**The test runner.** Vitest 4 and 5: the step was measured on 4.1.11 and 5.0.3 (D-037). It reads three things
the runner prints: the listing of `vitest list --json --includeTaskLocation`, the result of
`--reporter=json`, and in a failed test's `failureMessages` the error's name and the first line of its stack.
Nothing else ties it to a version, and §8 says how each of the three is held.

### 1. Where it runs

- A root script, `tests-can-fail`: `node ci/checks/meta/mt1-tests-can-fail.mjs --run`. Its name is outside
  W1's gated pattern (`check`, `lint`, `test`, `build`, `typecheck` and their `:sub` forms), on purpose: W1
  fails a gated script no workflow runs, and this one is run by `/work-ticket`, not by a workflow (AR-1 of
  the 0.4 review). With `--run` the
  verdict imports `ci/mutation.mjs`, runs it, and judges the record it returns, in the same process. The
  record is never a file and never crosses a pipe (Threat model).
- **`/work-ticket` runs it, on the machine building the pull request** (D-037, amended 2026-10-14). At its
  quality gate, after the work is committed and before the pull request is marked ready, `/work-ticket` runs
  `pnpm tests-can-fail` beside `Quality gate`. Exit 1 or 2 is a red gate: the pull request is not marked
  ready, and the run is fixed and run again as any red gate is. Its result goes into the pull request's
  `## Verification`: the summary line, each count line that is not zero, and each test named not judged.
  A pull request that adds or changes no test copies the one line "No tests were added or changed."
- **No CI job.** No workflow runs `tests-can-fail`, and a project's Actions minutes are never spent on it.
  The rule fires where `/work-ticket` runs, and nowhere else (Known limitations).
- **Not in `pnpm verify`.** `VERIFY_TASKS` does not change, so `pnpm verify:fast` and the Stop hook cost what
  they cost today.
- **MT1's fixture form runs in `pnpm meta`.** W1 fails a check under `ci/checks/meta/` that no workflow runs.
  The `meta` script runs `node ci/checks/meta/mt1-tests-can-fail.mjs ci/fixtures/mt1-green`, a record of a run
  that passes, as it runs `s1-status.mjs` on `ci/fixtures/status`; PC1 runs the known-bad ones. Neither starts
  a test runner, so `pnpm meta` costs what it did.
- Slipway itself has no app: run there, the step has no package with Vitest, and a pull request that changes
  a `scripts/*.test.mjs` is a changed test file no package runs. `/work-ticket` in slipway does not run it
  (build step 5).
- **No file of the project is ever changed, and none is written.** The code is changed in a copy of the
  commit, in a new folder under the system's temporary directory (§3.4). So the step judges the last commit:
  uncommitted changes are not judged, and it says how many files that leaves out. An interrupted run leaves
  that one folder in the temporary directory, and nothing in the project: no changed file, no registered
  worktree, no folder a later `pnpm meta` could trip on (the #347 class). Each run first removes any
  `tests-can-fail-*` folder there that is more than a day old.
- **It leaves nothing running** (#439). Step 0's measurement left two test-runner processes at about 80% of a
  core for days after the session ended: a runner killed at its time limit leaves its workers behind. Each
  call the step makes (the install, `ci/before-verify.sh`, every runner call) starts in a process group of its
  own. The group of the install and of each runner call is killed when that call ends, at its time limit, or
  on an error. The group of `ci/before-verify.sh` is kept until the run ends, since a service it starts is
  what the tests need (`dev/ownership.yaml` gives the file that use). Every group still alive is killed when
  the run ends: on its last line, on exit 2, at the limit of §7, and on SIGINT, SIGTERM and SIGHUP to the
  step. Before the record is returned, no process whose
  command line names the copy's folder is alive (`pgrep -f <folder>` finds none); one that is, after the
  groups are killed, is killed and the run is exit 2: "{n} processes this check started were still running
  and were stopped. Run `pnpm tests-can-fail` again; if it says this again, a test starts a process that
  leaves its group." A SIGKILL to the step itself cannot be caught: it can leave the folder and its
  processes, and the next run's clean-up removes the folder (Known limitations).

### 2. The parser and what it gives — `ci/checks/lib/vendor/`, `ci/checks/lib/mutants.mjs` (new)

- `ci/checks/lib/vendor/babel-parser.mjs` is one file of `@babel/parser`, byte-identical to the published
  file, with `babel-parser.LICENSE` beside it and a table in the vendor README as `js-yaml` has. Its sha256
  is pinned by `scripts/mutants.test.mjs`. The version is the newest published release at least 14 days old
  on the day it is added. The pin moves only to such a release, in a pull request that replaces the file
  whole, moves the hash and the table, and changes nothing else (D-033's terms, D-037).
- `ci/checks/lib/mutants.mjs` is the only file that imports it. It reads `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`,
  `.tsx`, `.mts`, `.cts`; any other file is `{ unreadable: 'not JavaScript or TypeScript' }`.
- `mutants(path, text)` returns the changes that text can get, each `{ start, end, replacement, kind, line }`,
  or `{ unreadable: reason }` when the parser cannot read it.
- `spans(path, text)` returns, for a test file, the first and last line of each test call (`it`, `test`, and
  their `.each`, `.for`, `.only`, `.skip`, `.todo`, `.concurrent`, `.sequential`, `.fails`, `.skipIf(…)` and
  `.runIf(…)` forms) and of each `expect(...)` call (the call itself, from `expect` to the parenthesis that
  closes its argument; not the matcher after it), or `{ unreadable: reason }`. Each test call also has its offsets
  and its points: where Vitest can place one of its tests (its name, each property of its chain, each parenthesis
  that opens arguments), and, as `untrusted`, why no place in the file can be trusted: a tagged template anywhere in
  it, or a source map comment (#655). §3.5 and §3.9 use them.
- **Places in a TypeScript file** (#658). Vitest compiles such a file first, and the source map moves the place of a
  call that opens its arguments after anything but a name or a property, such as `it.each(rows)(…)`. So that call has
  two more points: the last character of what it calls, and the one after it. When it chooses what it calls, as
  `(on ? it : it.skip)(…)` does, its two are the end of the choice and the last link of its last part: that part's
  name, its property or its closing `)`. Both count only when the step follows that part as `it` or `test`; otherwise
  only a `)` that ends the choice does. A call through a name in parentheses, such as `(check as any)(…)`, has one more
  point: the first of those parentheses. These are the places Vitest 5.0.3 gives on Vite 8 and Vitest 4.1.8 on Vite 7.
  Nothing between two points is one, so a place inside what an outer call calls is never that outer call's.
- **The most text read of a test file** is 1,000,000 characters (#658). `spans()` gives `{ unreadable: reason }` for a
  longer one, so no file holds the step up. A longer file that the pull request did not change but the step compares
  (§3.5) is judged with no finding for its length, and its `expect` lines are not known.
- **Other names for `it` and `test`** (#658). `spans()` also reads a call through a name the file gives one of them, and
  marks it `via`. `ci/checks/lib/test-names.mjs` follows the names, by the scopes of the language. It starts from a
  closed list of roots:
  - `it` and `test` from `vitest`, or where no import gives them;
  - all of Vitest under one name: `import * as`, its default import, `import()`, `require()`, `vi.importActual()` and
    `import.meta.vitest`;
  - the global object, as `globalThis`, `global`, `window` or `self`;
  - the first parameter of a function given to `describe` or `suite`, to one of their modifiers, or to their `skipIf(…)`
    or `runIf(…)`, since Vitest hands it the test function. `describe.each` and `describe.for` hand a row instead.

  From a root it follows a closed list of forms:
  - a second name, given once, given again, given as a default, or chosen by `a ? b : c`, `&&`, `||` or `??`;
  - a property by its name, or by a key that is a text: `v.it`, `it['skip']`;
  - `test.extend(…)`, `.override(…)` and `.scoped(…)`, and a form such as `it.each(rows)`, each under a name or called at once;
  - a named function of the file that returns a test function.

  Such a call is never read as skipped: what its name holds can be chosen as the file runs. One more field,
  `unfollowed`, holds the line of each use in none of the forms, each line once, or null. Examples are `it` passed to a
  function, put in an array or an object, or given to a TypeScript `enum` or `namespace`, and a key worked out as the
  file runs. Among the uses not in it are:
  - one that only asks about the value, such as `typeof it`;
  - a hook or a suite on it (`test.beforeEach`, `test.describe`);
  - a part of Vitest or of the global object that is no test function, such as `v.expect` or `globalThis.fetch`, and a
    key of the global object that is only written or deleted.

  A type-only import and a `declare` bind nothing. An `it` or `test` of another library or file is followed the same
  way, but a property of it that Vitest does not have is not in `unfollowed`.
- `imports(path, text)` returns the paths a file imports or re-exports from, a type-only import left out, for §3.6.
- A text holding a line break git does not count (a lone CR, U+2028 or U+2029) is `{ unreadable: reason }` to all
  four: V8 breaks a stack's lines there and git does not, so a crash's line would name another line (#632).
- `reExports(path, text)` returns the relative paths a file re-exports from (`export * from`,
  `export { a } from`), for §3.6.

| kind | the change | tried |
|---|---|---|
| `body` | a function's or method's block body becomes `{}`; an arrow function's expression body becomes `undefined` | first |
| `condition` | the test of an `if` or of `a ? b : c` becomes `true`, then `false` | second |
| `operator` | `===`↔`!==`, `==`↔`!=`, `<`↔`<=`, `>`↔`>=`, `&&`↔`\|\|`, `+`↔`-`, `*`↔`/` | third |
| `literal` | `true`↔`false` | third |

Nothing is changed inside an import, a re-export (`export … from`), a type, or a string, nor in the test of an `if`
or `a ? b : c`, or an operator expression, that reads `process.env` or `import.meta.env` (#632). An exported function
or constant is changed like any other: the code a test imports is the exported code.

### 3. The run — `ci/mutation.mjs` (new)

Zero dependencies of its own; it starts the project's test runner. It exports the function the verdict
calls. Run as a script (`node ci/mutation.mjs`) it prints the record as JSON and what it is doing on stderr,
which is how `scripts/mutation.test.mjs` reads it. Its one argument is `--limit-seconds <n>` (§7).

1. **The change.** From the merge base of `HEAD` with the default branch (`origin/<default>`, fetched by
   `/work-ticket` before it runs the step) to `HEAD`. One commit is diffed, copied and held to: `HEAD`.
   Added and changed lines per file come from `git diff -U0 -M -w base...head` through `trustedGit`, so a
   line whose only change is whitespace is not a changed line. The same diff gives the place of each hunk
   that only removes lines (`@@ -12,2 +11,0 @@` sits after line 11 of the new file). This diff no longer decides
   what is judged (D-057). It names the changed calls of a file whose places are not trusted (§3.5), and the test files
   changed only in whitespace, for the summary's "{n} test files changed only in whitespace, and their tests
   were judged".
2. **Which test files changed.** A changed file that looks like a test (`*.test.*`, `*.spec.*`, under
   `__tests__/`), in any language, or a Swift test file by Swift's own names (`isSwiftTest`, `ci/checks/lib/skips.mjs`, #816). A test file is *changed* when the pull request adds it, when its blob at head
   differs from its blob at the base, when its type changes (a link to a file), or when it is renamed or copied, even
   with identical content. No diff and no place decides that (D-057). A change of mode at one path judges nothing, and
   such a file is still `never-run` when no run picks it up. A folder move takes `tests-can-fail#mechanical` (§3.7). A file under `__snapshots__/`, or whose name ends `.snap`, is never one:
   the runner writes it. A test file the pull request deletes, or renames to a name outside the pattern, is
   not a changed test file either: the record counts them, for the summary's "{n} test files were removed or
   renamed away" (§4).

   **With no changed test file, the run can end early.** The record holds no test, nothing is installed and no runner is
   called. `ci/mutation.mjs` reads some files before it ends, and can stop on each (#901):
   - It reads `ci/tests-can-fail.yaml` before the other lists. With no change outside every test file either, it ends there.
   - Any other change, a readme's too, takes it on. It reads the exceptions (step 7) and the record of proofs by hand
     (step 3), writes the copy, holds the package files to the commit (step 4), asks git for the attributes and looks for
     each package `ci/tests-can-fail.yaml` names (step 3). It ends after that when step 5's compare has no package
     to list.

   `pnpm tests-can-fail` reads the head's `ci/exceptions.yaml` before it starts that run, in every pull request. One it
   cannot read is exit 2. After the run it judges the dates of the entries whose id starts `tests-can-fail#` (§4). When the
   run ends early and no date is a finding, it passes with "No tests were added or changed."

   So `pnpm tests-can-fail` is exit 2 on a pull request that changes only a readme when one of those reads stops it.
3. **How each package's tests are run.** A workspace package (`discoverWorkspace`) is judged when `vitest` is
   among its dependencies. Its runner call is read from its `test` script by `runnerCall()`
   (`ci/checks/lib/runner-call.mjs`, new), so the step judges what CI runs. Two forms are read, and no other:

   | the `test` script | read as |
   |---|---|
   | `vitest [run] [arguments]` | the runner, with those arguments |
   | `node [flags] <a path ending in vitest.mjs> [run] [arguments]` | `node` with those flags, that path, and those arguments |

   The second is what a package writes when its tests need something from `node` itself, an environment
   file for one: `node --env-file-if-exists=<path> node_modules/vitest/vitest.mjs run`. The flags are kept
   as written, and a relative path in one is resolved in the package's folder of the copy.

   The script is split on spaces and nothing more. A word holding anything but letters, digits and
   `. _ / = : @ -` (a quote, `&&`, `|`, `;`, `$`, `>`), a first word that is neither `vitest` nor `node`, or
   a `node` call whose path does not end in `vitest.mjs`, is not read: exit 2, "`{package}`'s `test` script
   is not a plain call to the test runner, so this step cannot tell which tests it runs: `{script}`. Write
   the call in `ci/tests-can-fail.yaml`: `- package: {package}` and `run: vitest run …` or
   `run: node … node_modules/vitest/vitest.mjs run …`." This is not a shell parser and does not become one:
   a script it cannot read is the project's to state. The `run` word, `--watch`, `--reporter` and
   `--outputFile` are dropped from what is read, since the step gives its own. A flag whose name, before
   any `=` (past a leading `no-`, the whole word) and read as the parser writes it, would land outside the options the runner reads or in its list of
   file filters is not read either, nor a word made only of dashes, after which the runner reads no option: no
   option of Vitest 4 or 5 is named either way. Nor is a refused option negated with a key after it, after any
   number of dashes, which hands the runner an object it reads as that option set (#652).

   `ci/tests-can-fail.yaml`, when it exists (§6), is one list read by `readList` in strict mode:

   ```yaml
   entries:
     - package: api
       run: node --env-file-if-exists=.env.test node_modules/vitest/vitest.mjs run
     - package: api
       run: vitest run --project integration
     - package: web
       keep-out: e2e/
       reason: browser tests; test:e2e runs them
   ```

   A `run:` is held to the same two forms and the same characters. A package with one or more `run:` entries
   is run by those and its `test` script is not read: this is how a package with a `test` and a
   `test:integration` script has both judged. A `keep-out:` names a file or a folder of that package, with a
   `reason:`. A package's entry with both or neither, an unknown package, or a key not named here is exit 2. The
   file is read as the commit holds it. One that is not a plain file at the head (a link, a folder, a submodule) is
   exit 2, and `ci/mutation.mjs` stops on it before it reads another list (#901). When the `ci` folder itself is a link, the
   commit holds no such file, and nothing is printed.

   Once the copy is written, git is asked for the attributes of `ci/tests-can-fail.yaml`, `ci/exceptions.yaml`,
   `ci/tests-by-hand.yaml`, `pnpm-workspace.yaml` and the root `package.json`, whether the commit holds them or not. It
   is asked for each package's `package.json` too, and for each linked folder on the way to one (#695). The run is exit 2
   in these cases:

   - git says that an attribute takes the diff of one of them away, or marks it as generated;
   - a `.gitattributes` file of the commit holds the text `linguist-generated=unset` or `linguist-generated=unspecified`,
     in a comment too, since git prints these values as it prints a state;
   - a `.gitattributes` file of the commit is not a plain file;
   - git does not answer, or answers with a warning. All its calls about attributes share one limit of 30 seconds, or
     what is left of the run when that is less. When the run's own limit ends them, it is the finding `out-of-time`.

   A changed test file in a package that does not depend on `vitest` is **not judged**: `other-runner`; one under
   `__tests__/` there whose name is not `*.test.*` or `*.spec.*` is not a test. A changed test file in no
   workspace package is **not judged**: `no-package` (a project with no workspace packages is its root package).
   When no package depends on it, exit 2: "`{file}` was added or changed, and no package here uses Vitest,
   the only test runner this step can judge." An unexpired entry `tests-can-fail#other-runner` in
   `ci/exceptions.yaml` turns that exit into the same warning, by name, for a project on another runner: a
   dated exception its owner is asked about. A changed Swift test is `other-runner` in any package or none, and never
   that exit (#816).

   **Proof by hand** (D-067, #817). `ci/tests-by-hand.yaml` records Swift tests a person broke by hand. It is read from
   the commit, strictly, by the list reader `ci/exceptions.yaml` has. Each entry is one test, with six fields, each on
   one line: `file`, `blob` (the git blob id of the test file the proof was made on), `test` (the function's name),
   `date` (the day the test was seen to fail), `broke` (what was broken) and `output` (the line the test failed with). A
   line the reader cannot read, a field missing or blank, or a `date` that is not a real day, is exit 2 naming the line.
   A `test:` is blank only when nothing is written, so a function named `null` has an entry. Any other field is blank too
   when it holds no letter or digit, or only the word `null`. A record that is not a plain file at the head (a link, a
   folder, a submodule) is exit 2 as well.
   The value has no escapes: a line holding both kinds of quote is written bare, or inside either kind, and is kept whole.
   A `#` after a space ends a bare value, and a quote followed by a space and `#` ends a quoted one; what follows is not
   read. The entry's shape names no language, so another runner's tests can
   use it later.

   At the head, the reader refuses these four kinds of character (#695). A line break has a rule of its own, below them:

   - a control character other than a tab, a line feed or a carriage return, anywhere, in a comment too;
   - a byte-order mark, anywhere, in a comment too;
   - another character that does not show, on a line it reads. The joiner and the two presentation marks of an emoji are
     allowed;
   - a blank that is neither a space nor a tab, where it would count as one.

   **A line break inside a line** is U+2028, U+2029, or a carriage return with no line feed after it. At the head and on
   the base, the reader refuses one that has text after it on its line, and one anywhere in a line that is only a comment.
   In a blank line, and before the `#` of a line that is only a comment, it is a blank. At the end of any other line the
   base takes it, and the head takes only a carriage return that is the line's last character.

   On the base it refuses none of the four by itself, so a pull request that takes one out is judged. When the base's
   line cannot be read with it, `ci/exceptions.yaml` stops the run, and no entry of this record counts.
   `ci/exceptions.yaml` is read the same way, and `ci/tests-can-fail.yaml` is read at the head only.

   **An entry counts only in the pull request that adds it**, compared with the merge base, as the mechanical entry does.
   Whole entries are compared, and counted: two equal ones on the base and three at the head add one. An entry already on
   the base is ignored, with no warning. So no test passes by hand without a change to a file the owner is asked about.
   Which entries are new is not known when the base's record is not a plain file, or when any of the three faults above
   is in it. Then no entry counts in that pull request, so each Swift file is `other-runner` as with no record. One
   `base-unreadable` warning says so when the head's record holds an entry, and none is given when it holds none. A record
   that is a plain file on the base and that git cannot show is exit 2.

   It is read for a changed Swift test file that is not kept out, excused or mechanical. A file has a record when the
   pull request adds an entry for it at its present blob. With no record, the file is `other-runner` as before. With one:

   - **The step reads the file and finds tests in it.** Each test it finds, old ones included (D-057), needs an entry of
     its own. One with an entry goes in `byHand`; one without is `not-proven`.
   - **The step cannot read the file** (below). The file is `record-unreadable`, with the line and the reason. None of its
     entries counts.
   - **The step finds no test in it.** The file is `record-no-test`. A symlink or a submodule holds no text, so it is one too.

   Each of these three fails the pull request (§4; the owner's answer of 2026-12-22, D-067). Any other entry the pull
   request adds that proves nothing goes in `handUnused`, a warning, once per file and reason. A record for a test this
   step judges changes nothing: the test is judged.

   **What the step reads in a Swift file.** `ci/checks/lib/swift-tests.mjs` names the tests. It searches for every place a
   test could start, and reads only the forms listed below. A place it finds that is not a listed form makes the whole
   file unreadable, so a spelling nobody listed fails instead of going unseen.

   *Words used here.* A *name character* is a letter or digit of any language (Unicode L and N) or `_`. A *whole word* has
   no name character on either side. A line ends at a line feed only, and a carriage return just before it belongs to the
   line's end. A *space* is the plain space only. *Punctuation* is any ASCII character that is not a name character, a
   space or a control character.

   *The file.* It is unreadable when it holds a control character (Unicode Cc) other than a tab, a line feed or a carriage
   return just before one, or when it holds U+2028 or U+2029. A byte order mark at its start is read past.

   *Lines that are only a comment.* A line whose first character past spaces and tabs is `//` is read as empty, unless it
   holds `*/` or a backslash. With `*/` the line may end a block comment, and with a backslash it may hold code inside a
   multi-line string; real tests can start on either. So a test commented out with `//` is not asked for. Nothing else is
   stripped: a test in a block comment, in a string, or in a comment after code on its line is read as if it were code.

   *The search for an attribute.* It looks at each whole word `Test` and each whole word `objc`. From the word it goes
   back over every character that is not a name character or punctuation, and over backticks, to the first other one. At
   each step back, the comment case below is asked first.
   - It is `@`: the word is an attribute.
   - It is a `.` or the second `:` of `::`, before `Test`: the step goes back in the same way over that mark, the name
     before it, and any more of them. When they start at an `@`, the word is an attribute. A name here is a run of any
     characters but spaces, tabs, line ends and ASCII punctuation, or any text on one line between two backticks.
   - It is the end of `*/`, or a line that holds `//` was entered from the line after it: a comment may stand between the
     parts, so the file is unreadable.
   - It is anything else: the word is no attribute.

   *The search for a function.* It looks at each whole word `func` that no `@Test` names. It goes forward over the same
   characters. When the first other one starts a word that begins with `test`, this is an XCTest method. When it starts `//`
   or `/*`, the file is unreadable. Otherwise it is no test.

   *The forms it reads.* All else that the searches find makes the file unreadable.
   - **The attribute** `@Test`, `@Testing.Test` or `@Testing::Test`, with nothing between its parts.
   - **From it to its function** there may be only these: spaces, tabs and line ends; name characters;
     `@ ( ) [ ] < > , : . = ! ? & | + - * % ^ ~ $`; strings; comments.
     - A string opens and closes with one `"` on one line. A backslash in it is followed by `"`, `\`, `'`, `0`, `n`, `r`,
       `t` or `u`.
     - A comment is `//` to the end of its line, or `/*` to a `*/` that starts after both characters of the `/*`. No other
       `/*` starts between them, on a line read as empty or sharing its `*` with that `*/` included.
   - **The function** is the first whole word `func` after the attribute, outside strings and comments. No `(` or `[` is
     open there, no `.` stands just before it, and no other `@Test` outside strings and comments comes first.
   - **Its name** comes after `func` and at least one space or line end, with nothing else between. It is name characters
     that do not start with a digit, or any text on one line between two backticks. A `(` or `<` follows, after spaces
     and line ends or none. An entry's `test:` is the name without the backticks.
   - **An XCTest method** is `func`, at least one space or line end, a name of name characters that starts with `test`,
     then `(`, after spaces and line ends or none.
   - **The attribute `@objc`,** with nothing between its parts. The step goes forward from it over the same characters.
     When the first other one is a `(`, or starts `//` or `/*`, the file is unreadable, whatever the brackets hold and
     whatever the attribute sits on. XCTest runs a method by the name in the brackets, which the function's own name need
     not show.

   A function that two `@Test`s name is one test. A digit at the start of a name is any Unicode N. The line a reason gives
   is the one the reader stopped at; the reason also names the line of an `@Test` that meets another.

   A test that does not run cannot be seen to fail, so it has no entry to write. Delete a test in a block comment. When a test
   in the file is disabled, excuse the file by its dated `tests-can-fail#<test file>` entry (step 7), which excuses the
   file's other tests too.
4. **The copy.** The tree of `HEAD` is written out by git into `<tmp>/tests-can-fail-<random>/`
   (`git read-tree HEAD` into an index file of its own there, then `git checkout-index -a --prefix`), so
   nothing is registered in the project's `.git` and its index is not touched. `pnpm-workspace.yaml`, the root
   `package.json` and each package's are compared with the commit, `\r\n` read as `\n`, and a package in a linked folder
   by the file the link leads to. One that differs, is itself a link, or is not a plain file the commit tracks is exit 2
   (#695). Dependencies are installed
   there with `pnpm install --frozen-lockfile --offline`; a failed install is exit 2 with its last lines.
   Then `ci/before-verify.sh` is run in the copy, when the commit has one, with the step's environment and
   `GITHUB_ENV` set to a file in the temporary folder; each `NAME=value` line it appends there is added to
   the environment of every runner call. Every runner call gets a fixed environment: `PATH`, `HOME`, `TMPDIR`,
   `LANG`, `LC_*`, `TERM` and `CI` from the step's, then those lines, and nothing else of the step's own; the
   install and the script keep the step's environment (#632). A script that fails is exit 2 with its last lines. So what a
   project's tests need that git does not track (generated code, an environment file, a seeded file) is in
   the copy by the same script that puts it there for `verify`. Every run of the test runner below happens
   in the copy, and the folder is removed on every exit path the step controls, after every process the step
   started is stopped (§1). Measured 2026-10-08: 0.2 s to write the tree and 1.4 s to install on the scratch
   project of D-037.
5. **Which tests are judged.** For each runner call, `list --json --includeTaskLocation` gives the tests it
   runs, each with its file, name, line and column; a listed test with no line or column is exit 2 ("the test
   runner did not say where each test is": §8). A changed regular test file no call lists, whose name is `*.test.<ext>` or
   `*.spec.<ext>` with one of §2's eight extensions, is a **finding**, `never-run`, unless
   a `keep-out:` entry names it or a folder above it, in which case it is **not judged**: `kept-out`, with
   the entry's reason. The listing names no test that is skipped or `todo` before it runs, so a file whose
   every test is skipped lists nothing and is `never-run` too: the step cannot tell it from a file no run
   picks up, and fails closed (the owner's call, 2026-11-04, #633). Its message names both causes (§5); a
   skipped test in a file the runner lists is `skipped` (step 8). The listing can leave a test out (one skipped
   before it runs; on Vitest 5, which reads files without running them, one called through another name), so
   for each changed test file it lists, the step reads the runner's own report of one clean run of the file
   (#655): run
   with `--reporter=json`, `--outputFile` at a path the step gives and `--includeTaskLocation`, read from that
   file and never from what the run prints, since a test can print text shaped like a report. The report lists
   every test the runner collects, a skipped one included, with its line and column, and that run is the file's
   baseline too (§3.8). A report that is missing, does not parse, gives a test no line and column, or holds the
   file as not loaded stops the run: it is never a pass. So does a clean run where the file failed, none of its tests
   failed and some did not run: a hook, a setup file or a missing env value failed outside any test, and the stop says
   so and prints the runner's last lines (#684). Every test the report lists is new, by the rule below.
   A test call the report places no test in (behind a condition, over an empty table, never called), changed or not,
   is named by its line, by the rule below; under `tests-can-fail#mechanical` (§3.7), which reads only the
   listing, a call the listing places no test in is named `mechanical`. One the clean run skips is
   `skipped` only when its own call, or a `describe` whose function it sits in, carries `.skip`, `.todo`,
   `skipIf` or `runIf`; a `.only` on the same call, and a condition whose text skips nothing (`skipIf(false)`,
   `runIf(1)`), skip nothing, as in Vitest. Any other was skipped by something its text does not hold (a
   filter in the package's call or config, a `.only` beside it, a hook) and is not judged: `narrowed`, a
   reason the owner did not give; one whose call the step cannot read for a skip is `narrowed` too (the
   owner's calls, 2026-11-04 and 2026-11-05, #652), a call through another name of `it` or `test` (§2) among them.

   Any other changed test file no call lists is not a test (a helper or a data file
   under `__tests__/`, a `*.test.*` file in another language in a package that uses Vitest): it is no
   finding, and the record names it for the summary's "{n} changed files under a test name or folder are not
   tests".

   Every test in a changed test file is *new* (D-057). The step does not work out where a test sits to decide
   that. An old test is judged with the others, so one that no change kills is a finding on this pull request:
   fix it, or excuse its file with a dated entry in `ci/exceptions.yaml`. A whitespace-only edit counts as a
   change.

   A test is known by the place the runner gives it (its line and column) and its name together, never by one
   alone (#655). Tests one call makes (`it.each`, a loop that calls `it`, a `describe.each`) share a place, are
   each judged on their own, and are named by the call's line. Two tests at one place with one name, or a result
   that gives a test no place, stop the run. So does a later run that reports a judged test's name at other
   places, or in another order, than the clean run did, since a result could then land on the wrong test. A later
   run that does not report the name at all stops nothing: a change can remove a generated row, and no result
   lands on it.

   **A change outside every test file is found by comparing runs** (D-057, #685). A pull request that changes a
   file outside every test file can bring new tests into a test file it did not change: a row of a table an
   `it.each` reads, or a file a config newly takes in. So each such test file that uses the change runs once on the
   base and once on the head, and a test name the head's report holds more times than the base's is new. The two
   runs are read from the runner's report, as the clean run is, never from the listing, and the names are compared
   as counts: a second row with a name the base had is new. A name cannot say which of its rows is new, so every row
   of it is judged. A name the base's report does not hold counts 0 there.
   - **Which test files use the change.** A test file uses a changed file when the file is in its import closure:
     its relative imports and re-exports, and the workspace packages it imports by name, entered at their entry and
     followed in turn, with no depth cap. Any file of a package it imports by name counts. A changed file in any
     package counts, data included, and so does a changed helper or table under a test name or folder; a changed test
     file counts only for a test file that imports it. A test file whose closure the step cannot follow (an import it
     cannot resolve, such as an alias or a generated file; a file it cannot read; a file a framework compiles, such as
     a `.vue` file; a dependency the workspace gives under another name; a dynamic `import()`, a `require()`,
     `createRequire`, `import.meta.glob`, `vi.importActual` or `vi.importMock`) is compared whenever a file outside
     every test file changed. A changed file no unchanged test file reaches compares every test file in its package. Only
     the packages that hold a test file the change reaches, or that are compared whole, are listed.
   - **What compares a whole package.** A changed file inside a package that is not JavaScript or TypeScript (a
     `package.json`, a `tsconfig`, data, markdown), a runner config, and a file deleted or renamed away compare every
     test file of that package. A test file under a test name that is not a runnable one, such as a table under
     `__tests__/`, counts as any changed file does. Outside every package only named root files count (the owner's answer, 2026-12-01): the root
     `package.json`, `pnpm-workspace.yaml`, a root runner or TypeScript config, `ci/before-verify.sh` or a tracked
     `.env` file compare every package that uses Vitest. Any other file outside every package compares nothing, and
     a lockfile alone compares nothing, since both runs use the head's install.
   - **The base run** is the base's tracked files, with the head's install and setup: the copy's tracked files are
     written over by the base's, the files only the head has are removed, each compared file is listed and run,
     and the head's files are written back the same way. What the head's setup changed in a tracked file, or made at
     a path only the base tracks, is saved first and put back after, so the head's runs see it. Nothing is removed
     or saved through a link that leads out of the copy: the run stops. Both runs finish before anything is changed for judging.
     A file the base's call does not list has every test new. A base run that does not finish, writes no report
     or does not load the file stops the run: it is never a pass. Its message names the ways out: make it load on
     the base, or excuse the file with a date (§3.7). The runs count against the limit of §7.
   - **What picked each file** (#847). The step keeps the changed files that picked each test file. For `imports`, those the
     test file reaches. For `unseen`, every changed file in a package outside every test file, since any of them picks it.
     For `package`, each changed or deleted file that makes the package compared whole; with none, each changed file of the
     package that no unchanged test file reaches.
   - **When time runs out while it compares** (#847), each picked file whose two runs did not both end is in `uncompared`,
     with what picked it, and the run is never a pass (§4). A file kept out or excused is not in it. Nothing is judged after
     that, since the copy may still hold the base's files. So each new test is `out-of-time`, the ones the compare had found
     included, with no subject named, and `order` is empty. When the held calls' runs on the base had not all ended, each held
     call stays `left-out`, and its reason says so. When they had, each keeps its answer. When time runs out earlier, in the install, a
     listing or a clean run, no file is picked yet: `uncompared` is empty and the run is `out-of-time`.
   - A test file the pull request changed is judged whole above, and is not compared; one whose only change is its
     mode is compared. A file kept out or excused that the change reaches is not run, and the record names it in
     `compared` with that reason. A compared file's new tests are judged as a changed file's are (§3.6 to §3.9), and
     the record names each compared file in `compared`. Under `tests-can-fail#mechanical` they are `mechanical`.

   The place decides nothing about what is new. It is read for the line a test is named by, for whether its own
   call says skip (§3.8), and to name a test call the report places no test in, changed or not. That call is
   `left-out` unless its own call, or a `describe` around it, says skip, `skipIf` or `runIf` (the owner's answer,
   2026-11-23), or it was out before this pull request (D-057, #722). A call none of whose lines the diff touches is
   held for the base's run of its file, at its path on the base (its old path for a rename), made in the same swap
   as the compare's base runs below. The call is found on the base by its text: with all whitespace taken out, its
   text must be that of exactly one call of the head's file and exactly one call of the base's file. That base call
   must have the same text byte for byte, say no skip, and have no test the base's report places in it. The call is
   then `out-at-base`: a warning, never a finding. A text two calls share, whitespace aside, on the base or on the
   head, relieves nothing (#726). A call whose
   text the pull request changed, whitespace included, stays `left-out`. A call the base's report places a test in stays `left-out`, and so does every call of an added file, of a file the
   base's call does not list, of a file whose places the base does not trust, or of one whose base report places a test
   in no call the step reads, or in one through another name (§2): with no base run to read, nothing is relieved
   (decision-defaults §4). A call through another name that was itself out on the base is relieved as any other is. A base run of the file that does not finish, writes no report or does not load it stops the
   run, with the ways out of the compare's base run. A place that is no point
   of a call `spans()` reads belongs to none. A file with a tagged template anywhere in it (an `` it.each`…` ``
   table's rows can be placed lines away) or a source map comment (it moves every place) trusts none of its
   places, so every changed call in it is named, since the step cannot tell one whose tests did not run, and a test it
   skips stays a warning. A test file `spans()` cannot read has the tests the runner reports judged, and is a finding:
   the step cannot see a test the run leaves out of it, so it is fixed or excused with a date (the owner's call, #684).
   So is one with a use of `it` or `test` the step cannot follow (`unfollowed`, §2), for the same reason (#658).
6. **Its subjects**, the source files that may be changed for a test file:
   - each file it imports by relative path, and the file beside it with the same name (`cart.test.ts` →
     `cart.ts`), when that file is tracked, inside the repository and not itself a test;
   - for an import of a workspace package by its name, that package's source files this pull request
     changed, or, when it changed none, the package's entry file;
   - and from each of those, the files it re-exports by relative path (`reExports()`), followed 3 levels
     deep, the depth W1 follows a root script. A test that imports `./utils`, where `utils/index.ts` only
     re-exports, has the files behind it as subjects.

   **Test support is not a subject** (D-037). A file under a folder named `__tests__`, `__mocks__`,
   `__fixtures__`, `test`, `tests`, `fixtures` or `mocks`, or whose name up to its first dot is `test-utils`,
   `factories` or `setup`, is code written for the tests: a test that fails when it is changed has shown
   nothing about the product. It is dropped from the subjects and named, for the summary's "{n} test support
   files were left out of the code under test". The list is closed: it changes by an edit to this Contract
   and no other way.

   **A support file is a path to the product code it imports** (#659, the owner's call of 2026-11-09; D-056). A
   support file the step reaches has its relative imports followed as the test file's are, inside the same 3
   levels; another support file is followed in turn and is never a subject. When a support file imports a
   product file, the subjects it adds are that product file, with what it re-exports, and the source files this
   pull request changed in that file's workspace package; they are tried after every change to the subjects the
   test reaches without a helper. A support file's import of a workspace package by its name is
   followed as the test file's is: that package's source files this pull request changed, or, when it changed
   none, the package's entry file. The pull request's own lines are tried first (step 9). A test whose helpers
   import no product code is still `support-only`.

   A subject `mutants()` cannot read is dropped and named. So is one that reads and has no change to make
   (a file of types, of constants, of re-exports past the third level). A test file left with no subject
   has its new tests **not judged**, with the reason: `no-subject` (it imports no source the step follows;
   its detail is `reads files` when it imports `fs`, `node:fs`, `fs/promises` or `node:fs/promises` and nothing
   else but Node's own modules, `vitest` and the dependencies its package or the root names, else null),
   `support-only` (every source file it imports is test support),
   `could-not-be-parsed`, `other-language`, or `no-change-to-make` (its subjects were read and hold nothing
   this step changes), each naming the file. A test every change of which was dropped in step 9 (the file
   stopped loading or hung on each) had nothing tried, and is not judged either: `every-change-dropped`,
   naming its subject (the owner's call, 2026-11-04, #633: never a judged test with nothing tried, §4).
7. **Excused.** An unexpired entry in `ci/exceptions.yaml` with the id `tests-can-fail#<test file>` leaves
   that file's tests not judged, `excused`, with the entry's reason and date. This is for a test that checks
   something other than what code does (it reads source text, a list of migrations), and it is the second
   way out the `only-crashes` message names (§5). An expired or undated entry excuses nothing and is
   reported. FO1 leaves ids with this prefix to this step, as it leaves `pnpm-lock.yaml#` to LK1. A `ci/exceptions.yaml`
   that is not a plain file, at the head or on the base, is exit 2 (#695). So is one with a line that cannot be read, at
   either, and the message gives that line's number in the file. For the base's copy the message says that the fault is on
   the default branch.

   **The pull request that mends the base's copy is exit 2 too** (#901), whatever else it changes, since the base still
   holds the fault. So it is red (§1), and `/work-ticket` does not mark it ready. Merging it red is the owner's. It holds
   the mend alone: nothing else in it is judged, so a new test beside the mend would be merged unjudged. Once it is merged,
   a later pull request is judged when its branch holds that merge.

   **A mechanical change** (D-037). A pull request that reformats or renames across many test files, and
   changes nothing they check, takes one entry: `tests-can-fail#mechanical`, with a reason and a date. It
   counts only in the pull request that adds it: when this pull request's diff adds the line holding that
   id to `ci/exceptions.yaml`, and the entry is unexpired, every new test of the pull request is **not
   judged**, `mechanical`, with the entry's reason and date, and steps 8 and 9 do not run. Step 5 has run,
   so each test is named as the runner lists it, and a `never-run` file or an `unreadable` test file is still a finding. In any other
   pull request the entry excuses nothing, and the verdict warns that it is spent (§5) until it is removed
   or its date makes it `excuse-expired`. A changed Swift test file is `mechanical` too, named by its file, so the entry
   excuses a pull request that changes only Swift tests (D-067, #817).
8. **The baseline.** Each test file with new tests is run once in the copy, untouched. When a new test is
   red, the same test files are run once more, in the same order, still untouched (D-037, amended
   2026-11-02). Red both times is exit 2: "`{file}` › "{test}" is red in a clean copy of this commit, before
   anything is changed. If it passes in your checkout, it needs a file that git does not track and
   `ci/before-verify.sh` does not make, or a service that script starts and that did not come up. Make it pass
   there, then run `pnpm tests-can-fail` again." Red, then
   green, is **not judged**: `flaky`. Its runs under the
   changes of step 9 are not made, so it is neither a test that can fail nor a pass, and the run goes on
   with the others. One that is skipped or `todo` is not judged: `skipped` when its own call, or a `describe` whose
   function it sits in, says skip (step 5), else `narrowed`, as a hook that skips it as it runs is not its text; a file whose every test is
   skipped is `never-run` (step 5). A test red once in the copy and
   green on its next run was seen on a real project.
9. **Judging, one test file at a time**, the file with the fewest changes to try first; the record keeps
   the order, so at the stop of §7 the tests not reached are the ones that would have cost most. The changes
   a file's subjects can get are put in order: the pull request's own lines first, then by kind as in §2,
   taking turns across the subjects; a helper's subjects (step 6, D-056) come after every change to the others,
   in the turns of each kind they leave. At most 30 `body` changes are tried, then at most 30 more (D-037,
   amended 2026-11-02: on the scratch project no new test was tried against more than 14 changes,
   while 3 had more than 60 to try, so neither cap was reached). A file that stops at a cap with changes left is
   **capped**: the record keeps how many `body` changes, and how many others, were not tried, and the
   verdict names the file and both counts. A capped file is never reported as fully checked. For each:
   write the changed file in the copy, run that one test file there with its package's runner call
   (`run <file> --reporter=json`), put the file back.

   **What a failure counts for** (D-037, amended). A new test's failure counts, and the change (`file`,
   `line`, `kind`) is recorded for it, unless it is a plain crash:

   | the failure | counts |
   |---|---|
   | an assertion failure, or any error not named below (a query that found no element, a property test's failure, the code's own `throw`) | yes |
   | a `TypeError`, `ReferenceError` or `RangeError` whose failing line is in the test's own file, inside the line span of an `expect(...)` call there | yes: the test was reading the result it checks |
   | a `TypeError`, `ReferenceError` or `RangeError` anywhere else | no: a plain crash |
   | the test timed out | no |

   The error's name is the first word of the failure's first `failureMessages` entry. The failing line is
   the first frame of that entry's stack, and no other frame: when that frame is not in the test's own
   file, or cannot be read, the crash does not count. That is the whole rule. No helper is followed and
   nothing is read a second time, so a result read on the line before the `expect` is a crash that does not
   count (Known limitations). A crash that does not count is kept for the test: how many, and the last
   one's type, file and line.

   - The test file no longer loads, or the run hangs past its limit: the change broke the file or hung it,
     and says nothing about a test. It is dropped and not counted. A new test with every change dropped is
     not judged, `every-change-dropped` (step 6).
   - The runner writes no result: exit 2 with its last lines.

   The file stops as soon as every new test in it has a failure that counts. A test that cannot fail costs
   the whole list, up to the caps above, and the next file is then judged.

   **Then the file is run once more, untouched.** A new test that fails there failed with nothing changed:
   its state is `flaky`, whatever it was credited with, and that is a finding (decision-defaults §4: a
   failure the step cannot attribute to a change proves nothing).
10. **The record**, returned to the verdict: `head`, `base`, `seconds`, `budget`, `limit` (the last three in
    seconds), `outOfTime`, `stopped` (null, or the message of an exit 2 above), `changedTestFiles`, `runs`
    (`{ package, call, version }`), `order`, `tests` (`{ package, file, name, line, subjects, tried,
    failedOn, crashes, lastCrash, state }`: `failedOn` null or the change with what the failure was,
    `crashes` a count, `lastCrash` null or `{ type, file, line }`, `unreadFailures` and `lastUnread`, the count
    of failures whose first word is not an error's name and the last such word, `state` one of `judged`, `flaky`,
    `out-of-time`), `neverRun` (`{ file }`), `notJudged` (`{ file, name, why, detail }`; for a Swift
    file `why` is also `not-proven`, `record-unreadable` or `record-no-test`, and for the last two `name` is null, the file
    counts as one new test, and `detail` is null or, for an unreadable file, `{ line, reason, kind }`, the reason
    escaped and `kind` one of those in §5's table), `unreadable`
    (`{ file, reason, test?, link?, lines? }`, the reason escaped; `test` when it is a changed test file, which makes it a
    finding, `link` when that file is a symlink or a submodule, and `lines` when it uses `it` or `test` in a way the step
    cannot follow, each use's line), `support`, `noChange`, `notTests` and `whitespaceOnly` (`{ file }`
    each), `removedTestFiles` (a count), `uncommitted` (the tracked files with a change not committed),
    `mechanical` (true when the entry of step 7 counted), `mechanicalSpent` (true when it is there and did not
    count), `excuseProblems` (`{ file, problem }`, an expired or undated `tests-can-fail#` entry), `capped`
    (`{ file, untriedBody, untriedOther }`), `leftProcesses` (the count §1 found and stopped), `compared`
    (`{ file, package, why, newNames }`, each test file run on the base and the head for a change outside every test
    file, §3.5: `why` is `imports`, `package` or `unseen`, and `newNames` how many names grew; or one the change reaches
    that was not run: `why` is `kept-out` or `excused`, and `newNames` is null), `uncompared` (`{ file, package, why, by }`,
    each test file time ran out for before both its runs ended: `why` as in `compared`, and `by` the changed files that
    picked it, §3.5), `byHand` (`{ file, name, date, broke, output }`,
    each test the record of §3.3 proves), `handUnused` (`{ file, why, detail }`, `why` one of `other-version`,
    `no-such-test`, `not-needed`, `not-changed`, and `base-unreadable`, whose `file` is `ci/tests-by-hand.yaml`), `signal` (null, or
    the signal that ended the run).
    It is complete on every exit path, the time limit and an exit 2 included.

### 4. The verdict — `ci/checks/meta/mt1-tests-can-fail.mjs` (new)

`node ci/checks/meta/mt1-tests-can-fail.mjs --run` runs the step and judges its record (§1).
`node ci/checks/meta/mt1-tests-can-fail.mjs <folder>` reads `<folder>/run.json` instead, and reports through
`ci/checks/lib/report.mjs` either way: that form is for its fixtures, recorded runs under
`ci/fixtures/known-bad/mt1/`. What it must not report is held by `scripts/mt1.test.mjs` (PC1 fails a case
that passes).

With `--run`, the commit under review is `HEAD`, read through `trustedGit`. A fixture has no commit of its own,
so it pins one with `CHECK_HEAD`, as `CHECK_TODAY` pins the date: PC1's list of names a fixture may set gains
it. The `<folder>` form with no `CHECK_HEAD` does not hold the record to a commit: that is how the `meta`
script runs it on `ci/fixtures/mt1-green` (§1). It judges a recorded run and is never the gate: only `--run`
is what `/work-ticket` runs.

| in the record | result |
|---|---|
| no changed test file, no new test, nothing in `uncompared` and `outOfTime` false | passes: "No tests were added or changed." |
| a test `judged`, `failedOn` set | passes |
| a test `judged`, `failedOn` null, `crashes` 0, `tried` at least 1 | **finding** `kills-nothing` |
| a test `judged`, `failedOn` null, `crashes` at least 1 | **finding** `only-crashes` |
| a test `flaky` | **finding** `flaky` |
| a test `out-of-time` | **finding** `out-of-time` |
| a file in `uncompared`, whatever `outOfTime` says | **finding** `not-compared`, one on the run |
| `outOfTime` true, no test `out-of-time` and nothing in `uncompared` | **finding** `out-of-time`, on the run |
| a file in `neverRun` | **finding** `never-run` |
| a test or test call the run is known to have left out for a reason the owner did not give (`narrowed`), or a test `flaky` in its baseline (§3.8) | **finding** `left-out`, whatever else was judged |
| in a package that uses Vitest, a changed test file that is not a Swift one: one `spans()` cannot read, one that uses `it` or `test` in a way it cannot follow (§2), or a symlink or submodule with a test name or that a run lists | **finding** `unreadable` |
| a test `not-proven` (§3.3) | **finding** `not-proven`, whatever else was judged, with an `other-runner` entry or not |
| a file `record-unreadable` or `record-no-test` (§3.3) | **finding** under that name, whatever else was judged, with an `other-runner` entry or not |
| a test in `byHand` | passes, counted and named with what its entry says |
| an entry in `handUnused` | warning, once per file and reason |
| anything else in `notJudged` | warning, by name, with its reason |
| at least one new test, none in `tests`, and one in `notJudged` for a reason the owner did not give | **finding** `nothing-judged` |

A new test is one in `tests`, in `notJudged` or in `byHand`. A test proven by hand is not in `tests`, so it does not make
another file's unjudged tests a pass. The reasons the owner gave never make `nothing-judged`:
`excused`, `kept-out`, `mechanical`, and `other-runner` while `tests-can-fail#other-runner` is unexpired in
`ci/exceptions.yaml`, which the verdict reads as it does for `excuse-expired`. Neither does `skipped`, which
is the test's own text. Neither does `out-at-base`: the call was out before this pull request and did not change (#722). Neither do
`not-proven`, `record-unreadable` and `record-no-test`, each its own finding. A `left-out` finding is per test (the owner's answer, 2026-11-23, D-057). Every test in a
changed file is judged, so old tests would otherwise hide a new test the run left out. What left a `narrowed` test
out is not its own text (#652), and a test `flaky` in its baseline was not judged. Either fails the pull request by
itself, whatever else was judged. The ways out are to make it run, keep it out in `ci/tests-can-fail.yaml`, or excuse
its file with a date. Any other unjudged test beside a judged one stays a warning, and a pull request with new tests, none judged and
none proven by hand, is not a pass (D-037) unless each test left is `skipped`, `out-at-base` or left for a reason the
owner gave.

Also a finding: an entry `tests-can-fail#…` in `ci/exceptions.yaml` that is expired or undated
(`excuse-expired`). Warnings, which never change the exit code: each `unreadable` file a test imports; a changed test
file holding a test the runner reports in no call §2 reads; `seconds` over
`budget`; a `tests-can-fail#mechanical` entry in a run whose record has `mechanical` not true. The summary
line gives the counts: new tests, passed, failed, not judged. Then two shares, always, the second even when
it is zero (D-037, amended 2026-11-02): the share of new tests not judged for a reason the rule causes
(`no-subject`, `support-only`, `could-not-be-parsed`, `other-language`, `no-change-to-make`,
`every-change-dropped`, and `other-runner` with no unexpired entry), and the share not judged for any reason. The reasons the owner
gave, `skipped`, `out-at-base`, `not-proven`, `record-unreadable`, `record-no-test`, and the `left-out` reasons `narrowed`
and `flaky` count in the second only. After them comes one line for each of these that is not
zero, in the words of §3: test files stopped at a cap, each with the changes not tried; test files removed or
renamed away; changed files that are not tests; test files changed only in whitespace with a test judged;
test support files left out; and test files not compared, by name. The line of files not compared says how
many were picked for an import the step cannot follow, when there are any. With no test file changed, no new test found, and
`outOfTime` true or a file in `uncompared`, the summary line is "No new test was found before time ran out."

Exit 2, each with its own message (decision-defaults §4): the run stopped (`stopped`, with its message,
processes left running among them, §1);
`run.json` is missing, is not JSON, or lacks a field; its `head` is not the commit under review; a `judged`
test has `failedOn` null, `crashes` 0 and `tried` 0. A test with nothing tried belongs in `notJudged`, and §3.6
puts it there, so the last is a fault in the record and never an ordinary pull request.

What to do when a second run says the same is part of each message (#659). A record that lacks a field: "Run
`pnpm tests-can-fail` again; if it says this again, the step and this check are from different slipway versions:
take `ci/` from one version with `/sync-slipway`." A judged test with nothing tried: "This is a fault in the step,
not in your tests: tell the owner, who reports it to slipway without file or test names of the project, and excuse the file in `ci/exceptions.yaml` with a
date meanwhile." A `stopped` message that holds a line break (`ci/before-verify.sh`'s output) has its first line as
the report's one BROKEN line, and each line after it printed below, escaped, as a note marked `output:`; a
message whose first line is blank is the BROKEN line whole.

### 5. What a failure says (D-016)

Every line names the project's own thing and the next action, and reads without knowing a check id. Test
names, paths and the parser's reason a file is unreadable are a pull request's text and are printed through the
report's escape; the reason is escaped in the record too (#632).

Each finding and warning is report.mjs's shape: one sentence of what is wrong, then a fix of one sentence that
starts with a verb, each at most 160 characters (`scripts/report.test.mjs`; the owner's call, 2026-11-04, #633).
The fix is printed on its own `Fix:` line.

- `kills-nothing`: `` `{file}` › "{test}" passed on all {n} changes made to the code it imports ({subjects}). ``
  Fix: `` Write an assertion on what the code returns or does, then run `pnpm tests-can-fail`, or excuse the file
  in `ci/exceptions.yaml` with a date. ``
- `only-crashes`: `` `{file}` › "{test}" only crashed, last a {type} at `{file}:{line}`; a result read on the line
  before `expect` is no check. `` Fix: `` Put the check inside an `expect(...)`, or excuse the file in
  `ci/exceptions.yaml` with a date. `` A crash counts only on a line inside an `expect(...)` of the test's own
  file (§3.9).
- `flaky`: `` `{file}` › "{test}" failed with nothing changed after passing in the same copy, by chance or on
  state a service kept from an earlier run. `` Fix: `` Keep it passing every time, from a clean start each run,
  then run `pnpm tests-can-fail`. `` (AR-4 of the 0.5 review.) It is the `tests` state of §3.9; the not-judged
  `flaky` of §3.8 has its own words below (AR-11 of the 0.4 review).
- `never-run`: `` `{file}` was changed, and no test run picks it up ({calls}), or every test in it is skipped. ``
  Fix: `` Rename or move it so a run finds it, remove the skip, or keep it out in `ci/tests-can-fail.yaml` with a
  reason. ``
- `out-of-time`: `` The check ran out of time ({limit} minutes) before `{file}` › "{test}", so it is not judged
  and this is not a pass. `` Fix: `` Run `pnpm tests-can-fail` again, and if it stops here every time read
  "Tests can fail" in `BOOTSTRAP.md`. `` With a file in `uncompared`, the fix is `not-compared`'s, since a second run stops
  at the same place. When the run stopped before it marked any test: `` The check ran out of
  time ({limit} minutes) before it judged any new test, so this is not a pass. ``, with the fix `` Run `pnpm tests-can-fail` again, … ``. A run with a test file
  not compared says that in its place.
- `not-compared`: `` Time ran out ({limit} minutes) with {n} of {total} test files compared and {left} left, {k}
  of them picked by `{file}`, so this is not a pass. `` Fix: `` Set a higher `time-limit-seconds` in `ci/tests-can-fail.yaml`, or read
  "Out of time" in `BOOTSTRAP.md` for what makes the step compare more files. `` `{file}` is the changed file that picked
  the most of the files left, and on a tie the first path in order. A file counts as compared when both its runs ended.
  {k} is how many of the files left it picked. The path is not counted in the 160 characters. With 1 file left, "{k} of
  them" is left out. A file kept out or excused is in none of the counts. A held call that is `left-out` because time ran out
  has this fix too.
- `nothing-judged`: `` None of the {n} new or edited tests was judged, so this is not a pass, for {k} reasons: each
  test's not-judged warning says why and what to do. `` Fix: `` Read each test's not-judged warning and do what it
  says, or excuse a test file in `ci/exceptions.yaml` with a date. `` When `narrowed` is the one reason, the fix is
  `` Read each new test's not-judged warning and do what it says, so it runs or is skipped by its own call, then run
  `pnpm tests-can-fail`. ``, and beside another `` Read each not-judged warning and do what it says, so each new test
  runs or is skipped by its own call, or excuse its file in `ci/exceptions.yaml` with a date. `` (#652). Its length is fixed, so
  it fits whatever the record holds; each reason's next action is on the not-judged warning of each test it counts, and only
  `no-subject`'s is to import by a relative path (AR-5 of the 0.3 review).
- `unreadable`, for a changed test file: `` `{file}` could not be read as tests, so a test the run leaves out of it
  cannot be seen: {reason}. `` Fix: `` Write each test as `it(...)` or `test(...)` from `vitest`, or excuse the file in
  `ci/exceptions.yaml` with a date. `` For a symlink or a submodule: `` `{file}` is a symlink or a submodule, so this
  step cannot read the tests in it. `` Fix: `` Save it as a regular file, or excuse the file in `ci/exceptions.yaml`
  with a date. `` For a file over the most text read (§2, #658): `` `{file}` was not read, so a test the run leaves out
  of it cannot be seen: it is over 1,000,000 characters, the most this step reads of a test file. `` Fix: `` Split it
  into smaller test files, or excuse the file in `ci/exceptions.yaml` with a date. `` For a use the step cannot follow (#658): `` `{file}` uses `it`, `test` or a computed key of a
  global in a way this step cannot follow, at line {n}{ and {k} more}. `` The path is not counted in the 160 characters.
  Fix: `` Write `it(...)` or `test(...)` itself, or through a name or function of this file, and the key as text, or
  excuse the file in `ci/exceptions.yaml` with a date. `` A
  warning, for a test in no call §2 reads: `` `{file}` holds a test in no call this step reads, such as one that a
  function of another file makes. `` Fix: `` Write each test as `it(...)` or `test(...)` from `vitest`, or
  excuse the file in `ci/exceptions.yaml` with a date. ``
- `left-out`: `` `{file}` › "{test}" is left out: {reason}. `` Fix: `` Set the env value it needs, remove the filter, `.only` or hook
  skipping it, keep out in `ci/tests-can-fail.yaml`, or add a dated excuse to `ci/exceptions.yaml`. `` For a test flaky in its baseline, the
  fix is `` Keep it passing every time, set `keep-out:` in `ci/tests-can-fail.yaml`, or add a dated excuse to
  `ci/exceptions.yaml`. ``
- `excuse-expired`: `` `{id}` in `ci/exceptions.yaml`{ (the mechanical-change excuse) | (the excuse for a package
  off Vitest) | nothing, for a test file's id} {expired {date} | has no `expires:` date | has an `expires:` that
  is not a real day}, so it excuses nothing. `` Fix: `` Remove it, or set `expires:` to a real future day with a
  reason. `` (AR-10 of the 0.3 review.)
- not judged: `` Not judged: `{file}` › "{test}" — {reason}. `` with the reasons: "it imports no source file
  this step follows", or, for a test that reads files, "it imports no source file and reads files instead", whose
  fix is `` Excuse the file in `ci/exceptions.yaml` with a date, since it checks files, not what code does. ``
  (#659); "every source file it imports is test support (`{file}`)"; "this pull request is
  excused as a mechanical change until {date}: {reason}"; "it was red, then green, in a clean copy with nothing
  changed"; "its subject `{file}` could not be parsed"; "its subject `{file}` is not JavaScript or TypeScript";
  "there is nothing this step can change in `{file}`, which is all it imports"; "every change this step made to
  `{file}` stopped the test file loading"; "it is kept out in `ci/tests-can-fail.yaml`: {reason}"; "its package
  {package} does not use Vitest"; "it is in no package of the workspace"; "it is skipped", or for a call the runner
  reports no test in "the runner reports no test in the call at line {n}, which says skip"; "the run skips it; its
  call has no skip", for a call it cannot read "the run skips it; the step cannot read its call", and for a call the
  runner reports no test in "the runner reports no test in the call at line {n}", or in a file whose places are
  not trusted "this step cannot tell whether the runner ran a test in the call at line {n}, since {cause} in the
  file moves where the runner says a test is"; for a call out at the base "the runner reports no test in the call at
  line {n}, nor in the call with its text on the base branch, at line {m}", whose fix is `` Make it run, keep it out in `ci/tests-can-fail.yaml`, or
  remove it, then run `pnpm tests-can-fail`. `` (#722); "excused until
  {date}: {reason}". Each has its fix, as a finding has, so a not-judged line names what to do too; the
  `other-runner` one names `tests-can-fail#other-runner`, and for a Swift test `ci/tests-by-hand.yaml` too.
- `not-proven`: `` `{file}` › "{test}" has no proof by hand in `ci/tests-by-hand.yaml`, which has a record for that
  file. `` Fix: `` Record its proof in `ci/tests-by-hand.yaml`, rename it if a helper, delete it if a comment, or, if
  disabled, excuse its file in `ci/exceptions.yaml`. ``
- `record-unreadable`: `` `{file}` has a record in `ci/tests-by-hand.yaml`, and this step cannot read the file: line {n},
  {reason}. `` The path is not counted in the 160 characters, and the line and reason are at most 79, counted after the
  escape. The fix follows `kind`. Each starts as the table says and ends `` or excuse the file in `ci/exceptions.yaml`
  with a date. `` Every rule of §3.3 that makes a file unreadable is in one row:

  | the rule of §3.3 | `kind` | the fix starts |
  |---|---|---|
  | the file: a character it may not hold | `character` | `` Remove that character from the file, `` |
  | a search that meets a comment: the comment case of the attribute's, the function's, and the one after `@objc` | `comment` | `` Move the comment or web address away from `Test`, `objc` or `func`, `` |
  | an attribute that a search finds and that is not written as listed | `attribute` | `` Write `@Test`, `@Testing.Test` or `@objc` with nothing between its parts, `` |
  | from the attribute to its function, and the function: something not listed, an open bracket, a `.`, another `@Test`, or no function | `between` | `` Move the part it cannot read to a constant outside the `@Test`, take a mention of `@Test` out, `` |
  | its name, and an XCTest method | `function` | `` Name a test in letters, digits and `_`, start no helper with `test`, reword a comment, `` |
  | `@objc` followed by a `(` | `objc` | `` Write `@objc` with no brackets, and start a test's own name with `test`, `` |

- a record that is not a plain file at the head (exit 2): `` `ci/tests-by-hand.yaml` is not a plain file in this commit, so
  no proof can be read. Save it as a regular file and commit it. ``
- a file that decides what is judged, or what is run, cannot be trusted (exit 2, #695, #901). Each message holds
  the action of its row. It names the file too, but for git with no answer, where it names the git call:

  | the stop of §3.3, §3.4 or §3.7 | the next action |
  |---|---|
  | a list at the head holds one of the four kinds of character of §3.3 | `` delete it ``. For a blank: `` type a plain space there, or delete it `` |
  | one of the three lists is not a plain file at the head | `` Save it as a regular file and commit it `` |
  | `ci/exceptions.yaml` is not a plain file on the base | `` Save it as a regular file in a pull request with no new test, and merge that one first `` |
  | a line of the base's `ci/exceptions.yaml` cannot be read | `` Mend it in a pull request with no new test, and merge that one first `` |
  | a `.gitattributes` is not a plain file | `` Save it as a regular file and commit it `` |
  | a `.gitattributes` holds one of the two values git prints as a state | `` Write `-linguist-generated` in its place `` |
  | an attribute takes a file's diff away | `` Take that attribute off this file `` |
  | an attribute marks a file as generated | `` Take `linguist-generated` off this file `` |
  | git answers with a warning | `` Correct what it warns about in {the `.gitattributes`, or the attributes set on this machine} `` |
  | git does not answer | `` Make `git {call}` answer `` |
  | a `package.json` or `pnpm-workspace.yaml` is a link, or is not in the commit | `` Save the file itself there and commit it `` |
  | one is written out with other text than the commit holds | `` Take off the `.gitattributes` line that rewrites it `` |

  A line of a list at the head that is refused for another reason is outside the table. Its message gives the list, the
  line's number, and either the line's text or the reason.
- `record-no-test`: `` `{file}` has a record in `ci/tests-by-hand.yaml`, and this step finds no test in the file. `` Fix:
  `` Remove its entries, and excuse the file in `ci/exceptions.yaml` with a date if it holds no test. ``
- proven by hand (count lines): `` {n} tests proven by hand, on the word of `ci/tests-by-hand.yaml`; this step ran none
  of them. ``, then for each `` Proven by hand on {date}: `{file}` › "{test}" — broke: {broke}; failed with: {output} ``, each value
  cut to a fixed length. The summary gains "{n} proven by hand" when there is one.
- an entry the pull request adds that proves nothing (a warning): `` The proof by hand for `{file}` `` and why, as `UNUSED` in
  `ci/checks/lib/mt1-messages.mjs` words it. For another version of the file, the fix gives the blob id to write. When the base's record cannot be read:
  `` No entry in `ci/tests-by-hand.yaml` counts here, since the default branch's copy cannot be read. `` Fix: `` Fix that
  copy in a pull request of its own, with no new proof in it, if it is not fixed yet, then merge the default branch into this one. ``
- another commit: `` This record is for commit {a}, not the one being checked ({b}). Run
  `pnpm tests-can-fail` again. ``
- processes left: `` {n} processes this check started were still running and were stopped. Run
  `pnpm tests-can-fail` again; if it says this again, a test starts a process that leaves its group. ``
- a capped file (a count line): `` `{file}` stopped at the cap of 30 changes: {n} body changes and {m}
  others were not tried, so it is not fully checked. ``
- a spent entry (a warning): `` `tests-can-fail#mechanical` in `ci/exceptions.yaml` counted only in the pull
  request that added it, and excuses nothing now. Remove it. ``
- the runner's output is not as expected: `` The test runner did not {say where each test is | write a
  result this step can read}. This step was written for Vitest 4 and 5; {package} has {version}. ``

### 6. What a project holds

Nothing new is installed. A project may hold `ci/tests-can-fail.yaml` (§3.3), its own file: slipway ships
none, and `dev/ownership.yaml` gives the path the class `ci/before-verify.sh` has. It says how a package's
tests are run when its `test` script cannot be read, and which test files are kept out. It may also set the
run's time limit (`time-limit-seconds`, a whole number from 60 to 7200, at most one entry). It carries no dates.
`ci/exceptions.yaml` is the one place a test is excused, with a date. A project with Swift tests may hold
`ci/tests-by-hand.yaml` (§3.3), which slipway does not ship either, in the same class. All three are under `ci/`, so the
harness asks before an agent edits one and a pull request that changes one says so under
`## Gate changes`. Taking a test out of the judged set is then a change the owner sees.

### 7. The budget (D-037)

**2 minutes** of wall time, and a stop at **10** (D-037, amended 2026-11-02: the owner's pick). The budget is
about twice the slowest run of the scratch change of D-037 on the machine building the pull request, the
step's own workload as the probe applies it. The owner set it with a real project's re-run in front of them
too. The stop is the figure of
0.3, kept so a slower machine is not red for time.

Past the budget the verdict warns with both numbers. At the limit the run stops, marks every new test it has
not finished `out-of-time`, and the verdict fails naming each: it is never a pass. A run that stops before it
marks any (in git's calls about attributes, the install, `ci/before-verify.sh` or a listing) fails on the run itself. So does a run that stops with a
test file not compared, which it names (§3.5). The limit is
`--limit-seconds` when given, else the `time-limit-seconds` entry of `ci/tests-can-fail.yaml`, else 600. It is held to
the whole millisecond below it (#901).
`scripts/mutation.test.mjs` passes a small one to prove the stop. So the limit changes only by editing a file the
harness asks about, or by amending the decision that set it (D-037).

### 8. What ties it to the test runner

`scripts/fixtures/vitest/` holds, for Vitest 4 and for Vitest 5, one real output of each thing the step
reads, recorded from the scratch project: a listing, a result with a passed test, and a failed test of each
kind in §3.9's table (an assertion failure, a query that found no element, a crash in the code, a crash on
a line inside an `expect`). The functions that read them (`ci/checks/lib/runner-output.mjs`, new) are tested
on those files, so a reader of the format is tested on the format. The stand-in runner of
`scripts/mutation.test.mjs` answers with the same files.

A listing with no line or column for a test, a result that is not the shape recorded, or a failed test with no
`failureMessages` is exit 2 with the last message of §5, which names the range and the version found, so a
runner release that moves a field is named as that and not as a fault in the pull request.

**Swift.** `scripts/fixtures/swift/` holds Swift test files, what `swift test list` printed for them, and the Swift version
it ran on. They cover each form and each search of §3.3, and each spelling a review of this step found it misread. For
each file, `scripts/mutation.test.mjs` holds the reader to one of two answers: the names the runner listed, or unreadable.
A listed name is compared without its module, its suite, its argument labels and its backticks, and counted when two
suites share it. A file where text that is not a test is read as one (Known limitations), or with a disabled `#if`
branch or an inherited test, is held to the names written beside it, since there §3.3 and the runner differ on purpose. `pnpm meta` runs no Swift,
so the listing is recorded again by hand when a form is added.

### What is reused

- `ci/checks/lib/report.mjs`, `trustedGit`, `discoverWorkspace`, `loadRegistry` and `expiryProblem`
  (`ci/checks/lib/exceptions.mjs`), `readList` in strict mode (`ci/checks/lib/yaml-list.mjs`) for
  `ci/tests-can-fail.yaml` and `ci/tests-by-hand.yaml`; PC1 and its fixture layout; the vendor folder's
  README table and hash test; `ci/before-verify.sh`, the project's one place for what its tests need.
- `s1-status.mjs ci/fixtures/status` in the `meta` script as the precedent for a check run on a fixture of
  its own, so W1 finds MT1 run with no workflow of its own (§1).
- The probe's way of stopping what it starts (`dev/probes/tests-can-fail/measure.mjs`, #439) as the measured
  case for §1's process groups; the probe is not shipped, so the step's code is new.
- Searched and found nothing: no mutation code and no reader of a test run or of a `test` script's words
  (`rg -i "mutation|mutant|stryker"` outside `dev/`, the reviews and `decisions.md`: prose in
  `docs/testing-strategy.md` and L-04, and one comment in `scripts/ds1.test.mjs`). One `check:*` root
  script exists, `check:prose`; `tests-can-fail` is outside W1's gated pattern on purpose (§1), since W1
  fails a gated script no workflow runs and no workflow runs this one (AR-6 of the 0.5 review).

## Seams

A promise, and a cost. Every project that takes this slipway promises its contributors one more thing a pull
request built by `/work-ticket` must pass: every test in a test file it adds or changes has to be able to fail, and has to be run by
something. Who pays: the machine building the pull request, once before it is marked ready, at most the limit
of §7; a project's Actions minutes are not spent on it (D-037, amended 2026-10-14). Who is told: the session
building the pull request, by test name, and the pull request's reader, in its `## Verification`. No new
person and no new channel. Slipway takes on a second third-party file to keep current.

## Threat model

The step runs a pull request's own tests and source on the machine building it, as `pnpm verify` already
does there, from a copy outside the project. Beyond the baseline it promises one thing: **past what
Known limitations names, a pull request cannot make the step pass by changing a file the owner is not shown. A test it finds and does not judge is named, with
the reason, in every run; naming is all it promises for those, but for four cases: a test the run is known to have
left out for a reason the owner did not give fails the pull request by itself; so does a Swift test the step finds and a
record of its file leaves out (§3.3); so does a record for a Swift file the step cannot read, or finds no test in; and a pull request with new tests, none judged and none proven by hand, fails unless the
owner gave the reason, or each test left is skipped by its own text or was already out at the base (§4).**

What carries the result is the session that ran it: `/work-ticket` copies it into `## Verification`, as it
does `Quality gate`'s, and no workflow runs it again. The step defends the run, not the report of it: a
pull request built without `/work-ticket`, or one whose author edits the copied lines, is not checked by
this step (Known limitations).

- There is no record to forge in a file: the run hands it to the verdict inside one process (§1). The
  verdict still refuses a record that is not for `HEAD`, which is what a fixture's is held to.
- The files that can take a test out (`ci/tests-can-fail.yaml`, which also sets the limit, and
  `ci/exceptions.yaml`) are files the harness asks about. The run stops when one of them, or
  `ci/tests-by-hand.yaml`, holds a character §3.3 refuses. It stops too when git says that an attribute
  takes the diff of one of them away, or marks it as generated (#695).
- `pnpm-workspace.yaml` and the `package.json` files say which packages there are and how each runs its tests. The run
  compares each one it reads with the commit's text, and stops on the same attributes (§3.3, §3.4, #695).
- A test the step knows it left unjudged is named in every run, with its reason and a count. In a package that uses
  Vitest, a test file under a test name that nothing runs is a finding, not a name on that list.
- A pull request can excuse its own new tests by adding `tests-can-fail#mechanical` (§3.7), the owner's pick.
  What holds it: `ci/exceptions.yaml` asks the owner before it changes, the pull request lists it under
  `## Gate changes`, and the run names and counts every test it let through.
- A pull request can pass a Swift test on its own word by adding a record to `ci/tests-by-hand.yaml` (§3.3), the
  owner's pick. What holds it: `ci/tests-by-hand.yaml` asks the owner before it changes, the pull request lists it under
  `## Gate changes`, and the run names and counts every test proven by hand.
- The step runs no shell: the runner is started with an argument list, a `test` script and a `run:` entry
  are read word by word against a fixed set of characters and two forms, and paths come from git and are
  kept inside the repository.
- Test names, paths and the runner's messages are a pull request's text: printed only through the report's
  escape.
- The vendored parser is never edited, its hash is pinned by a test, and it only reads text handed to it.

Accepted under D-037, and named when they happen: a test can leave the judged set by how it imports its
subject (a path alias, a dynamic import, a package outside the workspace). It is listed as not judged and
the pull request is not failed, unless none of its new tests is judged.
The trigger that brings the stricter rule back is in Known limitations.

Not defended: a pull request whose tests, while they run, attack the run's own process (stop it, change a
file in the copy, write into its memory, start a process outside its group), which holds for anything
`pnpm verify` runs too; the owner's own machine (decision-defaults §3); a test written to pass this step and
nothing else; a record of proof by hand whose output is made up, which the step cannot tell and review judges; and a result copied into a pull request by hand.

## Known limitations

- **A test with no assertion can still pass.** A plain crash does not count, but the code's own error does:
  a test that asserts nothing passes when some change makes the code throw an error of its own. Measured
  (D-037, 2026-10-12): of the scratch project's 38 new tests, the rule fails 1 that the first rule passed,
  the planted test that asserts only on its own input.
- **A result read on the line before the `expect` is a crash that does not count.**
  `const total = cart.total(); expect(total).toBe(5)` crashes on its first line when `cart` is undefined,
  outside any `expect`. Such a test passes on any other change that fails its assertion, which is the usual
  case; when a crash is all it ever does, it is `only-crashes` and the message says why. The rule reads one
  line of one stack and stays that small (the owner's pick).
- **A failure in a setup hook is read by the same rule.** The runner's output does not mark it apart, so a
  hook that fails by an error that counts credits every test of the file that ran after it.
- **A mechanical edit makes every test in the file new.** A rename applied across a test file, a codemod or a
  reformat changes the file, and each of its tests is then judged; one that never could fail turns the pull
  request red. A whitespace-only edit counts (the owner's answer, 2026-11-22, D-057). In a few files: fix the
  test, or excuse the file with a date. A pull request that only reformats, or one whose edit across many files
  reaches the limit, takes the one dated line of §3.7 with the owner's yes each time (the owner's pick, D-037),
  and none of its tests is judged. In a pull request that also changes code, that line is the wrong tool: revert
  the stray touch, or let the file be judged.
- **It fires only where `/work-ticket` runs** (D-037, amended 2026-10-14: the owner's pick). A pull request
  built another way, or by hand, is not checked by it, and no CI job catches it later. The owner chose this
  over spending Actions minutes on every pull request that changes a test.
- **It judges the branch as committed, not as merged.** A test that can fail on the branch and not once
  merged with a newer base is not seen here; `verify` runs the merge in CI. The step's own files, and the two
  files that take tests out (`ci/exceptions.yaml`, `ci/tests-can-fail.yaml`), are read from the branch: a
  branch cut before a project took the step has no `tests-can-fail` script until the base branch is merged
  in.
- **A change to a helper, hook, mock or import line judges the whole test file** (D-057). Every test in that file is
  new, so an old test no change kills becomes a finding on the pull request that touched the file.
- **An updated snapshot marks no test new.** A snapshot file changes what a test asserts without a line of
  the test changing, and it is not counted.
- **A pull request whose only new tests are of code this step has no change for fails until each is
  excused, and the excuse expires.** A schema declared as data, a table of routes, a map of constants: the
  subject reads and holds nothing §2 changes, so its test is `no-change-to-make`, and alone in a pull request
  that is `nothing-judged`. The same holds for `support-only`, `other-language` and `could-not-be-parsed`.
  The rule is the owner's pick (D-037); this is its cost.
- **A test the runner lists under another name is never seen.** A changed test file is told by its name
  (`*.test.*`, `*.spec.*`, under `__tests__/`) before any runner is asked. A project whose runner includes
  other names (`tests/**/*.ts`, `*.unit.ts`, tests inside source files) has tests the step does not judge,
  name or count, and a file renamed to such a name reads as "removed or renamed away" while its tests run.
- **A test under `__tests__/` that nothing runs is counted as not a test.** `never-run` is for
  `*.test.<ext>` and `*.spec.<ext>`; `__tests__/cart.ts`, another runner's habit, is one of the "changed
  files under a test name or folder [that] are not tests".
- **Lines removed whole are not judged.** A test deleted from a file, or a deleted test file, is counted and
  nothing more: the step judges tests that exist.
- **Test support is told by name.** A helper under a name off the list of §3.6 is still changed, and a test
  that asserts only on its data is credited. A product file under a name on the list is not changed, and a
  test of that file alone is named not judged, `support-only`. A helper on the list is followed to the product
  code it imports (#659), as §3.6 says; a helper's product code more than 3 levels down is not changed.
- **A test whose helper imports product code is credited by any change to a helper subject that it notices**, not
  only one on the lines it checks (#659, D-056). So a test that kills nothing on its own subjects can be credited
  by a helper subject, and a test that reaches the app only through its helpers is credited by any change to the
  pull request's changed files it notices. That includes a change that breaks the app's startup or every answer it
  gives: a change that makes startup throw any error other than a plain TypeError, ReferenceError or RangeError
  outside the test's `expect(...)`, in a hook or anywhere else, credits the test (step 9). A test whose own subjects
  use up a kind's cap of step 9 has no helper change of that kind tried; its helper subjects still get the turns
  left in the other kind, and can credit it.
- **An import the step cannot follow makes it compare more files.** A test file that imports through an alias, or in
  another way §3.5 names, is compared whenever a file in a package outside every test file changed. #847 looked at this and
  keeps the rule: following an alias means reading `tsconfig` paths and the bundler's config, and a wrong guess would hide a
  new test.
- **A test can avoid being judged by how it imports.** A test whose file imports its subject in a way the
  step does not follow (a path alias, a dynamic import, a package outside the workspace) is listed as not
  judged, not failed, while another new test of the pull request is judged.
  This is a class, not a bug: the owner chose it over failing tests that were fine
  (D-037). What brings the stricter rule back: a project whose rule-caused not-judged share stays under the
  quarter D-037 holds (§4 prints it on every run) can ask to fail on it, in a later ticket.
- **A test that reads files, not code, fails** when its file also imports source: the step cannot tell. It
  is excused in `ci/exceptions.yaml`, with a date.
- **Browser and server tests are judged only when a `test` script or a `run:` entry runs them** and they
  import their subject. A project that runs them another way keeps their folder out, by name and with a
  reason; a test file in neither place is `never-run`.
- **Vitest 4 and 5 only**, and only JavaScript and TypeScript source. A Svelte or Vue component is not
  changed.
- **A `test` script that is more than a plain call is not read.** One that chains commands, sets a variable
  in front, or goes through another tool stops the step until `ci/tests-can-fail.yaml` states the call.
- **A change that breaks the test file's loading, or hangs it, counts for nothing.** A test whose only effect
  on a change is one of those is named `kills-nothing`.
- **Tests one call makes need their own names.** The rows of an `it.each`, a loop or a `describe.each` share one
  place, so each is told apart by its name; two with the same name stop the run (#655).
- **A change outside every test file is found by comparing runs, by name** (D-057, #685). A change that alters
  what an existing test does, without adding a test, adds nothing new to judge. The base run is the base's tracked
  files, with the head's install and setup. A test file that imports a changed test file only through an import the
  step cannot follow is not compared for it. Findings on comparing runs are counted in #658;
  #684 answered its first 2 high findings. Relief for a call already out at the base (#722) reads the same
  base run, with the head's install and setup, so the limits of that run counted in #658 apply to it too.
- **The compare can take the whole limit** (#847). It runs before any new test is judged (the owner's answer, 2026-12-24, D-057).
  A changed source file whose only test is changed too compares its whole package. So does a changed browser-test file under
  a name that is no test name (`page.e2e.ts`). The run is then red. It names each file it did not compare, and each new test it
  had found and not judged, but for the cases of the next line. A higher limit is the way through. A way to compare fewer
  files was built and dropped (D-057).
- **What a run says when time runs out is not right in every case** (#889). The run is red in each of these. None
  has a fix yet: #889 is where they get fixed. A higher limit, so that the run ends in time, is the way through. A
  limit of 7200 can't go higher: there, split the pull request.
  - **A process left running.** §3.5 says that the run names each file not compared and each new test. When time ends
    inside a test that started a process outside the runner's group, the test never stops it. The run then ends on exit 2, and
    prints "{n} processes this check started were still running and were stopped" in place of the names. It does not say that
    time ran out. The record holds the names.
  - **Time that ends before the compare starts.** §3.5 says that no file is picked yet, and that the run is `out-of-time`. When
    time ends in a later file's clean run, or in a later package's listing, the new tests already found are not named. The run
    says only "before it judged any new test".
  - **A held call with no file picked.** §5 gives a test out of time "run again", and a held call that ran out of time a higher
    limit. When time ends in a held call's run on the base and no file was picked, one run prints both. The higher limit is
    the one that helps.
  - **Which new tests are named.** §3.5 says that each new test is `out-of-time`. A skipped test stays `skipped`, and a test in
    a pull request excused as mechanical stays `mechanical`. A new test in a file not compared is not known, so only its file is
    named.
  - **The last run of all.** §5 says "before it judged any new test". When time ends in the untouched run after the last
    file's changes, the run prints that too, though it judged each test.
  - **A limit of 7200.** §5's fix is a higher limit, and 7200 is the highest. The run prints that fix there too. Split the
    pull request.
  - **What picked a file.** §3.5 names each changed file that no unchanged test file reaches. When another package is compared
    whole, the step does not look at what that package's test files reach. So it can name a changed file that one of them reaches,
    and compare more files for it.
- **The compare can miss a new test** (#855). A new test can go unjudged, or a call be excused, and the run
  passes. #855 counts the open findings.
- **Relief for a call already out at the base needs a text only it has** (#722). A call that was out on the base
  stays `left-out` when another call of its file has the same text, whitespace aside, on the base or the head, when
  the pull request changes its text, whitespace included, though the step's own diff (§3.1) ignores whitespace, or
  when a line of it is in that diff. Each fails closed: make it run, keep it out, or remove it. A call that moves with
  none of its lines in the diff (the lines around it moved instead), or a copy uncommented where the original was
  deleted, keeps the relief while its text names one call on each side. The relief does not judge a test the pull
  request deletes: a deleted test is no finding here, with relief or without it.
- **A test that reads a file from disk, rather than importing it, is not seen to use that file.** A change to that
  file can leave the test file uncompared (the owner's call, 2026-12-01, counted in #658).
- **Only a Swift test can be proven by hand** (D-067). A JavaScript test on another runner stays as it was: the step
  reads no names from its calls.
- **A proof by hand follows the test file, not the code.** An edit to the test file ends it; an edit to the code under
  test does not. The owner is asked each time a proof is added (§3.3).
- **A Swift test the file's own text does not show is one nobody is asked about:** one a macro writes, one a class
  inherits, one a suite builds as it runs, one whose Objective-C name another file gives. The step reads text and is no Swift compiler. No
  fixture holds one that a macro writes, a suite builds or another file names.
- **The Swift forms of §3.3 were checked on Swift 6.4.4.** Nothing warns when a newer Swift adds a way to write a test.
- **1 finding of #817's reviews is open** and counted in #837. It breaks no guarantee.
- **A file with two faults names the first,** and a rare spelling can get advice that does not fit it: a comment between a
  test's name and its `(`, or a tab after `func`, is told to name the test plainly. Write one space there, and no comment.
- **Some ordinary Swift is unreadable to the step** (§3.3), and fails a pull request that records a proof for its file.
  - Between an `@Test` and its function: a closure, a key path, a division, an `#if`, a raw or multi-line string, and a
    string with `\(…)` in it. Move it to a constant outside the `@Test`, or excuse the file with a date.
  - In the same place: a macro such as `#require(…)`, a name in backticks, a regex, and a comment inside a comment.
  - A test's name with a combining mark or an emoji in it, and a generic helper whose name starts with `test`.
  - A comment or a tab between `func` and a test's name, and a comment between the name and its `(`.
  - `@objc` with a name in brackets, on anything, or with a comment straight after it.
- **A mention can be read as a test:** the word `@Test`, or `func` before a word that starts with `test`, in a block
  comment, a string, a raw name, a comment after code, or a `//` line that holds `*/` or a backslash. It asks for the
  function that follows, or makes the file unreadable. Take the word out. The word `Test` after a comment, with only
  spaces, a `.` or a name between, does the second: move the comment. A helper whose name starts with `test` is asked for too: rename it.
- **A helper file under a Swift test folder has no test to prove.** Changed with no other test judged, it fails the pull
  request until `ci/exceptions.yaml` excuses it by name with a date.
- **Fewer kinds of change than a mutation tool makes.** Enough for "can this test fail"; not a measure of how
  good the tests are.
- **The time is the building machine's.** §7's figures were measured on one laptop with the probe, which
  reads source with the TypeScript compiler API, not the vendored parser: a slower machine, or the parser's
  different count of changes, moves the seconds. The stop at 10 minutes leaves room for both.
- **When the base's `ci/tests-by-hand.yaml` cannot be read, no entry counts,** and a warning says so. Mend the
  record alone first, then add proofs in the next pull request.
- **A SIGKILL to the step can leave processes running.** It cannot be caught: the copy's folder and the
  processes started in it are left until the next run removes the folder, and its processes are stopped by
  hand, by the folder's name. A process outside the step's groups is stopped, and the run is exit 2, when its
  command line names the copy's folder; one that does not is not seen (Threat model).
- **A service `ci/before-verify.sh` starts outside its process group is the project's to stop** (the owner's
  pick, answering the review of 0.5). `docker compose up -d`, or a server that daemonizes, leaves the script's
  group, so the step does not stop it. If its command line names the copy's folder, §1's check stops it and the
  run is exit 2; if not, it stays running, and on a fixed port the next run's script fails. `BOOTSTRAP.md`
  says how a project stops it, and the step's messages name it as a possible cause (build steps 3 and 5).
- **A stacked pull request is diffed from the default branch.** The parent's tests are judged again in the
  child, and a `tests-can-fail#mechanical` line or an entry of `ci/tests-by-hand.yaml` (§3.3) the parent adds counts in the child. Taking the pull
  request's base branch from `/work-ticket` would be a Contract change (AR-9 of the 0.4 review, arguing with
  this session's reading).
- **Whether a flaky test fails the pull request is chance.** One seen to flake fails it: in the baseline as
  `left-out` (§3.8), in the run after judging as `flaky` (§3.9). One that does not flake in those runs passes.
- **A capped file is judged on part of its changes.** Past the caps of §3.9 the rest are not tried; the
  verdict names the file and the counts, and a test that failed on none of the tried ones is still
  `kills-nothing`.
- **`ci/before-verify.sh` runs in the copy, so locally it runs beside whatever is already running.** A script
  that starts a service on a fixed port fails there when the developer's own is up. A test that needs a file neither git nor that script provides is red in the copy, and the step stops
  and names it.
- **Some tests made through a function are not all seen.** #658 counts the open findings.
- **The forms §2 follows are a short list on purpose** (#658). An honest file that passes `it` to a function, or keeps it in an
  object, fails until it calls `it` by a name or is excused with a date. A longer list would be a guess at what the
  file does when it runs.
- **A file holding a line break git does not count is not read.** A lone CR, U+2028 or U+2029, in a test file or a
  subject, makes it `could-not-be-parsed` (a changed test file: an `unreadable` finding), not a file whose lines may drift.
- **A local helper named `it` or `test` reads as a test call.** The runner reports no test in it, so a pull request
  that touches its file fails with `left-out`. Rename the helper, or excuse the file with a date.
- **A file whose places are not trusted is judged, but its left-out tests are not all seen.** A tagged template or a
  source map comment puts a file in this class: a test it skips is a warning, and only a changed call with no test in
  it is named. The open findings on this class are in #658.
- **The other open findings on this step** are counted in #658 too.
- **Runner calls keep the real `HOME`**, so files under it stay readable to the tests the step runs. The rest of
  the step's environment does not reach them (§3.4).
- **The install and `ci/before-verify.sh` run with the full environment**, as your own install does. Only test runs
  are narrowed (§3.4).
- **The copy costs an install.** Offline and from the store the project's own install filled, but on a large
  workspace it is tens of seconds of the budget. A pull request that changes nothing inside a package and none of
  the named root files of §3.5 pays none of it.
- **The step does not know all that a pull request shows** (#695). It does not count a `diff` driver with a name.
  Attributes set on the machine can change git's answer. A diff can be too large for GitHub to show. What GitHub's page
  does with these two attributes is taken from GitHub's documentation, and was not checked on a pull request.
- **One `package.json` marked as generated, or with its diff taken away, stops every pull request** (#695), one that
  changes no test too. The run asks about each package's file before it can end early (§3.2). To take the attributes off
  one file, add `pkgs/gen/package.json -linguist-generated diff` to `.gitattributes`, with the package's own path, after
  the line that sets them.
- **The pull request that mends the base's `ci/exceptions.yaml` is red too** (§3.7). Merging it is the owner's.
- **Two other lists are read by the same reader, with the same rules** (#695): `process/lesson-reviews.yaml` and
  `.slipway/overrides.yaml`.

## Acceptance

```
Given ci/checks/lib/vendor/babel-parser.mjs
When  node scripts/mutants.test.mjs runs
Then  its sha256 equals the pinned one, and the test fails when one byte of the file changes
```

```
Given a TypeScript source, a TSX source, a plain JavaScript source and a JSX source under scripts/fixtures/mutants/, each with a function, an if, a comparison and a boolean, and beside each a file holding the changes expected of it
When  scripts/mutants.test.mjs calls mutants() on each
Then  the result equals that file exactly: every change, its kind, line and replacement, in order
And   each applies to give a text the parser reads again, and 0 changes are returned inside an import, a type annotation or a string
```

```
Given a file that is not valid JavaScript or TypeScript, and a .svelte file
When  mutants() reads each
Then  the first is { unreadable } with the parser's reason and the second { unreadable: 'not JavaScript or TypeScript' }
```

```
Given a test file with two tests, a beforeEach, a helper function, an it.each of three rows, an expect whose argument runs over three lines, and a file that only re-exports from ./a and ./b
When  scripts/mutants.test.mjs calls spans() on the first and reExports() on the second
Then  spans() gives the first and last line of each of the three test calls and of each expect call, and no span for the hook or the helper
And   reExports() gives 2 paths, ./a and ./b
```

```
Given the test scripts `vitest run`, `vitest`, `vitest run --project unit`, `node --env-file-if-exists=.env.test node_modules/vitest/vitest.mjs run`, `cross-env CI=1 vitest run`, `vitest run && tsc`, `node build.mjs`, `vitest run "a b"`
When  scripts/mutation.test.mjs calls runnerCall() on each
Then  the first four are read, the fourth with its node flag kept, and the last four are not, each with a reason
```

```
Given the recorded Vitest 4 and Vitest 5 outputs under scripts/fixtures/vitest/
When  scripts/mutation.test.mjs reads each with ci/checks/lib/runner-output.mjs
Then  the listing gives each test's file, name and line; the results give passed and failed tests
And   the 4 failures read as: counts (assertion), counts (a query that found no element), does not count (a TypeError whose first frame is in the code), counts (a TypeError whose first frame is in the test file, on a line inside an expect)
And   with the line field removed from a listing, or failureMessages from a failure, the reader throws the message of §5 with the range and the version
```

```
Given ci/fixtures/known-bad/mt1/findings: a record with a judged test whose failedOn is null after 14 changes and no crash, one whose failedOn is null with 3 crashes and a lastCrash, a flaky test, a test marked out-of-time, a file in neverRun, four tests in notJudged (no-subject, could-not-be-parsed, no-change-to-make, kept-out), two judged tests with failedOn set, and an expired tests-can-fail# entry in its ci/exceptions.yaml
When  node ci/checks/meta/pc1-positive-control.mjs runs MT1 on it
Then  it exits 1 with exactly kills-nothing, only-crashes, flaky, out-of-time, never-run and excuse-expired, and the warnings for the four unjudged tests
And   each detail holds the test's file, its name and the wording of §5; the only-crashes detail holds the crash's type, file and line, "a result read on the line before", and "ci/exceptions.yaml"
```

```
Given ci/fixtures/known-bad/mt1/ cases, one folder each: no run.json; a run.json that is not JSON; one whose head is not CHECK_HEAD; one with stopped set; one with a judged test that has failedOn null, crashes 0 and tried 0
When  PC1 runs MT1 on each
Then  each exits 2, and the message starts as §4 and §5 give it
```

```
Given a record where every new test has failedOn set, with an unjudged test and seconds over the budget; and a record with no changed test file
When  node scripts/mt1.test.mjs runs MT1 on each
Then  the first exits 0, its summary gives the counts, and it holds the two warnings; the second exits 0 with "No tests were added or changed."
And   in a temporary git repository, a record whose head is that repository's HEAD is accepted and any other is exit 2
```

```
Given a temporary project with a stand-in test runner that fails a named test only when a given line of its subject is changed
When  node scripts/mutation.test.mjs runs ci/mutation.mjs on a commit that adds that test and one that never fails
Then  the record holds the first as judged with failedOn at that line, and the second as judged with failedOn null, crashes 0 and tried at least 1
And   the stand-in runner, which records the project's `git status` and `git worktree list` on every call, saw no change and one worktree each time, and no file exists under the project that the run made
```

```
Given the same project, and a commit that adds three tests: one that asserts nothing, in a file whose beforeEach builds the subject; one whose only failure is a TypeError on a line inside its expect; one whose only failure is a TypeError on the line before its expect
When  ci/mutation.mjs runs, the stand-in runner answering with the recorded failures of §8
Then  the first and third are judged with failedOn null, crashes at least 1 and lastCrash naming the type, file and line; the second is judged with failedOn set
And   MT1 on that record exits 1 with only-crashes for the first and third and nothing for the second
```

```
Given the same project, and a commit that changes only a test file importing ./cart, ./utils (an index.ts that re-exports from ./a, which re-exports from ./b), ./types (types only), ./factories, ../mocks/handlers and a workspace package by name
When  ci/mutation.mjs lists the subjects
Then  they are cart's file, a's and b's, and that package's entry file with what it re-exports by relative path; ./types is dropped and named, ./factories and ../mocks/handlers are in the record's support, and nothing else is a subject
And   a test file importing only ./types has its new tests in notJudged as no-change-to-make, one importing only ./factories has them as support-only, and 0 of them are in tests
```

```
Given a test file whose only subject cannot be parsed, one that imports nothing but the test runner, one with an unexpired tests-can-fail# entry, one in a folder a keep-out entry names, and one the stand-in runner does not list
When  ci/mutation.mjs runs
Then  the record's notJudged names the first four with could-not-be-parsed, no-subject, excused and kept-out, none is in tests, and the fifth is in neverRun
And   with a changed __snapshots__/cart.test.tsx.snap, __tests__/fixtures/order.json and __tests__/helpers.ts that the runner does not list, 0 of the 3 are in neverRun: the first is not a changed test file, and the other 2 are in notTests
```

```
Given a commit that changes no test file; then one whose test file changes only in a describe line and a beforeEach; then one whose test file changes only in whitespace; then one that changes one row of an it.each of three
When  ci/mutation.mjs runs on each
Then  the first ends with no changed test file, the stand-in runner is never called and nothing is installed; the second has every test in the file new; the third has every test in the file new and the file in whitespaceOnly; the fourth has each row new, judged on its own and named by the call's line
```

```
Given a project whose test needs a file that ci/before-verify.sh writes and git does not track
When  ci/mutation.mjs runs
Then  the test is green in the baseline and is judged; with the script removed from the commit it exits 2 with the message of §3.8
```

```
Given a stand-in runner that fails a new test once on a change and again on the untouched run after it
When  ci/mutation.mjs runs
Then  the record holds that test as flaky, and MT1 on it exits 1 with flaky
```

```
Given a stand-in runner that takes 2 seconds a run, three new test files with 2, 5 and 9 changes to try, and --limit-seconds 5
When  ci/mutation.mjs runs
Then  it stops within the limit, the record's order is the 2, the 5, then the 9, it has outOfTime true and each unfinished test as out-of-time, and MT1 on that record exits 1 naming each, with "ran out of time" and "not a pass" in the detail
```

```
Given a changed test file and a changed source file that picks 2 other test files, and time that runs out in the second one's run on the head
When  ci/mutation.mjs runs
Then  the first is in compared, the second is in uncompared with the changed file that picked it, the changed file's test is out-of-time, and MT1 on that record exits 1 with out-of-time on the test and not-compared on the run
And   when the first one's run had found 1 new test, that test is out-of-time
And   with time that runs out in the first run on the base, and no test file changed, every picked file is in uncompared, each with what picked it, and MT1 exits 1 with not-compared
And   with time that runs out in the changed file's clean run, uncompared is empty and MT1 exits 1 with out-of-time on the run
And   with time that runs out in the base run of a held call (#722), that call is left-out
And   with time that runs out after the held call's base run ended, in a compared file's run on the head, the call keeps its answer, out-at-base, and MT1 exits 1 with not-compared
And   a kept-out file that the change reaches is in compared with that reason, and not in uncompared
And   a run that ends in time has nothing in uncompared
```

```
Given a pull request that adds a source file and its test, and adds code to a file that held only types with its test, and a changed source file that picks 1 other test file
When  ci/mutation.mjs runs, and time runs out in that file's run on the base, or in its run on the head
Then  both new tests are out-of-time, the file is in uncompared, nothing is in notJudged, and MT1 exits 1 with out-of-time on each test and not-compared on the run
And   each of the three messages gives the same fix, a higher time-limit-seconds, and none says to run again
```

```
Given ci/fixtures/known-bad/mt1/compare-out-of-time: a record with 1 test file in compared, 3 in uncompared, and outOfTime false
When  MT1 runs on it
Then  it exits 1 with exactly not-compared, and the detail holds the count compared, the count left and the changed file that picked the most of those left
And   with 2 changed files that picked as many, it names the first path in order
And   a record with no changed test file and no new test, and outOfTime true or a file in uncompared, says "No new test was found before time ran out."
```

```
Given a tracked file with an uncommitted change; a workspace where no package depends on vitest and a commit that adds a test file; the same with an unexpired tests-can-fail#other-runner entry; a package whose test script is `cross-env CI=1 vitest run`; the same with a run: entry for it
When  ci/mutation.mjs runs on each
Then  the first judges the last commit and says one file's changes were not judged; the second exits 2 naming the test file; the third names it not judged, other-runner; the fourth exits 2 with the message of §3.3 quoting the script; the fifth is judged by the entry
```

```
Given a run killed (SIGKILL) while a changed file is in the copy
When  the project is looked at afterwards
Then  `git status` shows nothing the run made, `git worktree list` shows one worktree, and `pnpm meta` gives the result it gave before the run
And   the next run removes a tests-can-fail-* folder in the temporary directory that is more than 1 day old and leaves a newer one
```

```
Given a test file renamed with one line changed inside one test
When  ci/mutation.mjs lists the new tests
Then  every test in the file is listed
And   a rename with identical content has every test listed, and is never-run when no run picks it up; a change of mode at one path lists none
```

```
Given a temporary repository with a default branch that changed a test file after a branch was cut, and the branch, which changed one test of the same file, checked out
When  ci/mutation.mjs runs
Then  the diff is from the merge base to HEAD: every test in the file the branch changed is judged, and the record's head is HEAD
```

```
Given a commit that only deletes the one expect line of an existing test; one that deletes a whole test from a file of three; one that deletes a test file; and one that renames cart.test.ts to cart.tst.ts
When  ci/mutation.mjs runs on each, the stand-in runner never failing the first's test, and MT1 on each record
Then  the first has every test in its file new, that one judged with failedOn null, and MT1 exits 1 with kills-nothing; the second has the other two tests new
And   the third and the fourth end with no changed test file and removedTestFiles 1, and MT1 exits 0 with "No tests were added or changed." and "1 test files were removed or renamed away"
```

```
Given a commit that changes a line inside one test in each of three test files and adds an unexpired tests-can-fail#mechanical entry to ci/exceptions.yaml; then a commit on top of it, judged against it, that changes one more test and leaves the entry in the file
When  ci/mutation.mjs runs on each, and MT1 on each record
Then  the first has its three new tests in notJudged as mechanical with the entry's reason and date, the stand-in runner was called for the listing and no more, and MT1 exits 0 naming each
And   the second judges its test as if the entry were not there, and MT1 warns that the entry is spent, with "Remove it"
```

```
Given ci/fixtures/known-bad/mt1/nothing-judged: a record with three new tests, none in tests, in notJudged as no-subject, no-subject and support-only
When  PC1 runs MT1 on it
Then  it exits 1 with exactly nothing-judged, and the detail holds the count of tests, the count of reasons and "not a pass", the fix holds "ci/exceptions.yaml", and each of the three tests has its not-judged warning with its next action
And   scripts/mt1.test.mjs holds what must not report it: the same record with one more test, judged with failedOn set, exits 0; a record whose new tests are all excused, kept-out, skipped or mechanical exits 0 with each named; one whose new tests are all other-runner exits 0 beside an unexpired tests-can-fail#other-runner entry and 1 without it
```

```
Given a commit that adds only FooTests.swift, and a ci/tests-by-hand.yaml with an entry for each of its tests
When  pnpm tests-can-fail runs
Then  it exits 0, the summary counts the tests proven by hand, and each is named with what its entry says
And   with one test's entry removed it exits 1 and names that test, also beside a judged Vitest test and an unexpired tests-can-fail#other-runner entry
And   an entry for a Vitest test excuses nothing and that test is judged; an entry the pull request adds for another blob of the file, or for a file it does not change, excuses nothing and is named once
And   an entry already on the base excuses nothing and is not named: a proven test taken out in one pull request and put back in a later one, or a file put back at an earlier proven version, needs a new entry
```

```
Given a commit that adds a Swift test file the step cannot read, or one it finds no test in, and an entry for it at its present blob
When  pnpm tests-can-fail runs
Then  it exits 1 with exactly record-unreadable, naming the file, the line and the reason, or exactly record-no-test, naming the file
And   it does so with no other test, beside a judged Vitest test, beside a Swift file wholly proven by hand, and with an unexpired tests-can-fail#other-runner entry
And   the summary counts the file as one new test not judged, in the second share and not in the first
And   with its entries removed, or only for another blob of the file, it is other-runner as before; with the file excused by name it exits 0
And   an entry with test: null proves a function named null
```

```
Given the Swift files under scripts/fixtures/swift/ and what swift test list printed for them
When  node scripts/mutation.test.mjs runs
Then  for each file whose tests the runner lists, the reader gives those names, compared as §8 says, or unreadable
And   a file where text that is not a test is read as one (Known limitations), or with a disabled #if branch or an inherited test, gives the names written beside it
And   one file holding every listed form of §3.3, @Testing::Test among them, is read, and gives every name
And   each search of §3.3 has a file for each way it ends, and each rule on a listed form has a file that breaks only it, beside plain tests, and is unreadable
And   the test holds the list of those rules and ends, and §5's table, and fails when one has no file or a file gives another kind or fix
And   a function that two @Tests name, one of them in a comment, gives one name
And   a test on a line that starts with // is not asked for; such a line holding /* hides no test after it; one holding */ or a backslash, with a test on it, never loses that test
```

```
Given a base whose ci/tests-by-hand.yaml is a link, or holds a line that cannot be read, a blank field or a date that is no real day, and a pull request that mends it and adds an entry
When  pnpm tests-can-fail runs
Then  no entry counts, the Swift file is other-runner, one base-unreadable warning says so, and with no other test judged it exits 1 with nothing-judged
And   with no entry at the head there is no such warning; when git cannot show a base record that is a plain file, or the head's record is not a plain file, it exits 2
```

```
Given ci/fixtures/known-bad/mt1/by-hand-partial, by-hand-partial-alone, by-hand-unused, by-hand-unreadable, by-hand-unreadable-alone, by-hand-no-test and by-hand-no-test-alone
When  PC1 runs MT1 on each
Then  the first two exit 1 with exactly not-proven, naming the test left out, the second with no test judged; the third exits 1 with nothing-judged and one warning for each record that proves nothing
And   the last four exit 1 with exactly record-unreadable or exactly record-no-test, naming the file, beside a judged test and, in the two named alone, with none
```

```
Given a pull request that changes only Swift tests and adds an unexpired tests-can-fail#mechanical entry
When  pnpm tests-can-fail runs
Then  it exits 0, names each file mechanical, and does not say the entry is spent; the next pull request that changes a Swift test exits 1 and says it is
```

```
Given a commit whose attributes take the diff of ci/tests-can-fail.yaml away (`-diff`, `binary`) or mark it as generated (`linguist-generated`, `linguist-generated=true`)
When  ci/mutation.mjs runs on each
Then  it exits 2, names the file and judges no test
And   it does so with `-diff` on ci/exceptions.yaml, ci/tests-by-hand.yaml, pnpm-workspace.yaml, the root package.json, a package's package.json or a linked folder on the way to one
And   it does so with `-diff` on ci/tests-can-fail.yaml or ci/exceptions.yaml when the commit does not hold that file
And   with `diff`, `-linguist-generated` or `linguist-generated=false` on ci/tests-can-fail.yaml, or `-diff` on another file, the run is not stopped
```

```
Given a .gitattributes that holds `linguist-generated=unset` in a line, in a comment or after a quoted pattern; one that holds `linguist-generated=unspecified` in a macro; and one that is a link
When  ci/mutation.mjs runs on each
Then  it exits 2, names that .gitattributes and judges no test
```

```
Given a limit too short for git to answer in, a commit git does not know, a .gitattributes line git leaves out with a warning, and many .gitattributes files whose calls take longer together than the limit they share
When  scripts/mutation.test.mjs calls hiddenInDiff() on each
Then  each gives a reason to stop; the warning's names the .gitattributes file to correct, and the shared limit's says "no answer in time"
```

```
Given a list with a control character or a byte-order mark, in a comment too; one with a character that does not show, other than a line break, on a line the reader reads; and one with a blank that is neither a space nor a tab where it would count as one
When  scripts/yaml-list.test.mjs reads each with readList() in strict mode
Then  it throws, naming the line and the character's code
And   such a blank between the words of a value, in quotes or in a comment is text, and a value may hold an emoji with its joiner and its presentation mark
And   a list with `\r\n` line ends and a carriage return on a blank line is read, with readBaseList() too
And   a line break inside a line (§3.3) throws, naming the line, with text after it or in a line that is only a comment, with readBaseList() too; at the end of a value with a space after it, only readList() throws
```

```
Given git's calls about attributes still unanswered when the run's own limit passes
When  ci/mutation.mjs runs
Then  the record has outOfTime true and stopped null, and nothing is installed
```

```
Given a pull request that changes only a README.md outside every package that uses Vitest
When  pnpm tests-can-fail runs
Then  it exits 0 with "No tests were added or changed.", and the record has no runner call
And   with `-diff` on a package's package.json already on the base, it exits 2 and names that file
```

```
Given a base whose ci/exceptions.yaml has 3 empty lines on top and a line the reader cannot read on line 9, and a pull request that only mends it
When  pnpm tests-can-fail runs
Then  it exits 2, and the message names line 9, says that the line is in the file on the default branch, and says to mend it in a pull request with no new test and merge that one first
And   it does so with a new test beside the mend; the line's text is escaped; and the message on such a line at the head does not name the default branch
```

```
Given a ci/tests-can-fail.yaml that is a link, and one that is a folder, with no test changed; and the link beside a new test
When  ci/mutation.mjs runs on each
Then  it exits 2, and the message names the file and says to save it as a regular file
```

```
Given --limit-seconds 20.0005
When  ci/mutation.mjs runs
Then  it judges the tests as with --limit-seconds 20
```

```
Given a ci/tests-can-fail.yaml, a ci/exceptions.yaml and a ci/tests-by-hand.yaml, each with a control character in a comment, and a ci/tests-can-fail.yaml with a no-break space before a `#`
When  ci/mutation.mjs runs on each
Then  it exits 2, names the file, the line and the character's code, and judges no test
```

```
Given a base whose ci/exceptions.yaml has a tests-can-fail#mechanical entry, and a control character in a comment, or a no-break space at the end of that entry's id or at the start of the file; and a pull request that takes the character out and adds a test
When  ci/mutation.mjs runs on each
Then  the run is not stopped, and the entry is spent, as any entry already on the base is
And   with a base whose ci/tests-by-hand.yaml has a no-break space at the end of a field, and a pull request that takes it out and puts back the Swift file, the entry is not one the pull request adds, and the file is other-runner
```

```
Given a package's package.json, the root package.json, pnpm-workspace.yaml and the package.json in a linked folder, each written out in the copy with other text than the commit holds
When  ci/mutation.mjs runs on each
Then  it exits 2, names the file and judges no test
And   it does so for a package.json that is itself a link, and for a linked folder that leads to a package.json the commit does not hold
And   with `\r\n` written for `\n`, or with a linked folder whose package.json is the commit's text, the run is not stopped
```

```
Given a ci/exceptions.yaml that is a link at the head; and one that is a link on the base, which the pull request saves as a plain file
When  ci/mutation.mjs runs on each, and pnpm tests-can-fail on the first
Then  each exits 2, and the message says where it is not a plain file: in this commit, or on the default branch
And   the second message says to mend it in a pull request with no new test, and to merge that one first
And   pnpm tests-can-fail exits 2 on that pull request too, when it only saves the file as a plain file
```

```
Given the messages of the stops on a file that decides what is judged or what is run, in the cases above
When  scripts/mutation.test.mjs reads each
Then  each holds one of the next actions of §5's table and names the file or, when git does not answer, the git call, and none holds "MT1"
And   the message on a line at the head that is refused for another reason gives the list, the line's number, and either its text or the reason
```

```
Given the meta script running node ci/checks/meta/mt1-tests-can-fail.mjs ci/fixtures/mt1-green, and no workflow naming tests-can-fail
When  pnpm meta runs
Then  MT1 exits 0 on that fixture with its summary line, W1 counts MT1 as run, W1 lists no gated script for the tests-can-fail root script, and pnpm meta exits 0
And   with that line removed from the meta script, W1 fails naming MT1; and no file under .github/workflows/ names the tests-can-fail script, held by a test pnpm meta runs
And   in a project made by scripts/new-project.mjs, the meta line and ci/fixtures/mt1-green/ are present and W1 exits 0
```

```
Given a scratch project made by scripts/new-project.mjs with the default app, and a branch that adds a test asserting only on its own fixture, built in a factories.ts beside it
When  pnpm tests-can-fail runs there
Then  it exits 1 and names that test; with the assertion changed to read the code's result, it exits 0
And   on the machine building the pull request, on a branch touching 10 source files, the wall time is under the budget D-037 holds (2 minutes); a time over it is not accepted without a decision of the owner's that cites the number
```

```
Given a ci/before-verify.sh that starts a background process a new test needs, and returns
When  ci/mutation.mjs runs
Then  the test is green in the baseline and is judged, and `pgrep -f` on the copy's folder finds nothing after the run
```

```
Given a stand-in runner that starts a worker of its own and is killed at its time limit, and a test that starts a detached process from inside the copy
When  ci/mutation.mjs runs, and once with SIGTERM sent to it mid-run
Then  after each, `pgrep -f` on the copy's folder finds nothing; the first record has leftProcesses 1 and the run is exit 2 with "were still running and were stopped"
And   with the killing of the group removed from ci/mutation.mjs, the same case leaves the worker running and the test fails
```

```
Given a test file that gives it or test another name from each root and by each form of §2, and calls it
When  scripts/mutation/names.part.mjs calls spans() on it
Then  each call is a test call marked via and not skip, and unfollowed is null
And   a parameter, a loop's name, a property or a type called it or test, and a use that only asks about the value, give no test call and unfollowed null
And   globalThis.fetch, v.vi.fn(), v.expect, and a key of the global object that is only written or deleted give unfollowed null
And   a use in none of the forms, a key of the global object worked out as the file runs and read, and a describe.each table with it as a row each give the use's line in unfollowed
And   a describe whose name is a function of the file gives unfollowed null, and a file's own it and test give the same answer in any order
```

```
Given the places real Vitest gave 36 calls in a TypeScript file, recorded on Vite 8 and on Vite 7, it.each(rows)(…), it.runIf(true)(…) and a name chosen in the call among them
When  newTests() reads each call with a test at its place
Then  the test belongs to the call, and no call is unreported, on both
And   inside a describe, a call through a name in parentheses holds its test at both places too: the first parenthesis on Vite 8, the name on Vite 7
And   a test at a place inside what an outer call calls leaves the outer call unreported, and so does one in the last part of a choice the step does not follow
```

```
Given a test file of 1,000,000 characters and one of 1,000,001
When  spans() reads each, and MT1 runs with --run on a commit that makes a test file longer than that
Then  the first is read, the second is unreadable, and MT1 exits 1 with unreadable, saying the limit and to split the file
```

```
Given a commit that adds a test through a second name, a name a condition chooses, test.extend, or the function a describe is handed, beside a judged test
When  MT1 runs with --run
Then  it exits 0 with 0 findings and 0 warnings while the runner reports the test, and exits 1 with left-out, naming the call's line, when the runner reports none
```

```
Given a commit that puts it in an array, beside a judged test
When  MT1 runs with --run
Then  it exits 1 with unreadable, naming the file and the line and how to write the call instead
And   with an unexpired tests-can-fail#<file> entry in ci/exceptions.yaml it exits 0 with the excused warning
And   MT1 on ci/fixtures/known-bad/mt1/not-followed, whose record has 2 such lines, exits 1 with unreadable, naming the first line and 1 more
```

```
Given a base file with a test through another name of it, and an unchanged call the runner reports no test in on the base and the head
When  MT1 runs with --run on a commit that changes another line of that file
Then  the call is left-out, as it was before the name was followed, and not out-at-base
And   with no test through the other name on the base, an unchanged call through it that the base's run leaves out too is out-at-base
```

```
Given a new test red in the first baseline run and green in the second; and one red in both
When  ci/mutation.mjs runs on each
Then  the first is in notJudged as flaky, no change of step 9 was run against it, and the other tests of the pull request are judged; the second exits 2 with the message of §3.8
And   MT1 on the first record exits 1 with left-out, naming that test
```

```
Given a test file whose subjects hold 40 body changes and 35 others, and a new test that fails on none of them
When  ci/mutation.mjs runs, and MT1 on the record
Then  60 changes were tried, the record's capped names the file with untriedBody 10 and untriedOther 5, and MT1 prints the capped line of §5 with both counts beside kills-nothing
```

```
Given a record with 8 new tests: 4 judged, 2 no-subject, 1 skipped, 1 flaky
When  MT1 runs on it
Then  the summary prints both shares, 2 of 8 rule-caused and 4 of 8 in all, and with no unjudged test it still prints both, each 0
```

```
Given MT1's findings and warnings on a record with each finding and each not-judged reason of a Vitest test, its exits 2 on a record it cannot judge, and the run's own messages for a test red twice, a process left running and a ci/before-verify.sh that fails (the expected.json `details` hold the wording)
When  scripts/mt1.test.mjs checks each
Then  each finding and warning names a file of the project, and a test where it is about one; every message holds one of the next actions of §5 ("Assert on", "Set a higher `time-limit-seconds`", "excuse", "Rename or move", "keep it out", "Make it pass", "Run `pnpm tests-can-fail`", "Write the call", "Remove it"), and none holds "MT1"
And   the step-5 pull request names a reader who did not write them, and records what they could not act on
```

```
Given a real project built from slipway
When  the step is run once on one of its pull requests before it ships
Then  at least 1 new test is judged, and the share not judged for a reason the rule causes (§4) is under the quarter D-037 holds; either one missed is not accepted without a decision of the owner's
And   the last build step's pull request records the result as a pass or a miss against each of the 2, with no name, path, figure or content of that project: its figures are shown to the owner and not recorded
```

```
Given Build map step 0 and #439's re-run
When  F-13 0.4 is on main
Then  D-037 holds the scratch project's figures from the building machine (the seconds per Vitest version, the tests new, judged and not judged by reason), that the same was run on a real project with its figures shown to the owner and not recorded, and the budget, the limit, the two caps of §3.9 and the not-judged share the owner set from both
And   step 1 has not started before that edit is on main
```

## Verify

```
pnpm meta
node ci/checks/meta/pc1-positive-control.mjs
node scripts/mutants.test.mjs
node scripts/mt1.test.mjs
node scripts/mutation.test.mjs
node scripts/yaml-list.test.mjs
node ci/checks/meta/w1-declared-vs-invoked.mjs .
```

And in a scratch project made by `node scripts/new-project.mjs <dir> --no-github --no-harness` with the
default app: `pnpm tests-can-fail` on a branch with a test that cannot fail (exit 1, the test named), on the
same branch fixed (exit 0), on a branch that changes no test (exit 0, "No tests were added or changed."), and
with an uncommitted change (it says so, and `git status` is the same before and after). After each,
`pgrep -f tests-can-fail-` prints nothing. Paste each result line, both shares and the wall time.

## Build map

0. **The measurement** — done. The probe in `dev/probes/tests-can-fail/` (#433) measured the scratch project
   and a real project; the real project crossed the stop line, and the owner reshaped the step (D-037,
   amended 2026-10-14). #439 re-ran it on the building machine, on the scratch project and on a real project
   (its figures shown to the owner and not recorded), made the probe stop every process it starts, and the
   owner set §7, §3.9's caps, §3.8's second baseline run and the not-judged share from it (D-037, amended
   2026-11-02). Its carried lines (0.2 AR-6; 0.3 AR-5, AR-10) were met there: D-037 says what the probe
   leaves out beside each figure, a real project's figures are not in it, and the recordings of §8 are in
   `dev/probes/tests-can-fail/recorded/`.
1. **The parser** — `ci/checks/lib/vendor/babel-parser.mjs`, its licence, the README table, and the hash pin
   in `scripts/mutants.test.mjs` (added to the `meta` script). A third-party file and nothing else, so it can
   be read alone. Checks, ~40 lines beside the file. Step 0 is done, so nothing blocks it.
2. **What the parser gives** — `ci/checks/lib/mutants.mjs` (`mutants`, `spans`, `reExports`) and the rest of
   `scripts/mutants.test.mjs` with its expected files. Checks, ~320 lines. Blocked by 1.

   Carried from the 0.2 review: AR-13, check that an exported function and an exported constant get their
   changes against the code and pin it with a test (export each fixture's function).
3. **The run** — `ci/mutation.mjs`, `ci/checks/lib/runner-call.mjs`, `ci/checks/lib/runner-output.mjs`,
   `scripts/fixtures/vitest/**`, `scripts/mutation.test.mjs` with its stand-in runner, the
   `ci/tests-can-fail.yaml` row in `dev/ownership.yaml`. It holds §1's process groups and the check that
   nothing is left running, §3.8's second baseline run, §3.9's `capped` and the record's new fields.
   Nothing is added under `ci/checks/meta/`, so W1 asks for nothing. Where an acceptance block of the run
   ends "and MT1 on that record", that half is proven in step 4. Checks, ~650 lines. Blocked by 2.

   Its acceptance blocks: the ones that run `ci/mutation.mjs` (the stand-in runner's, the subjects', the
   not-judged reasons', the commits that change no test, a test, a row; `ci/before-verify.sh`; flaky; the
   time limit; the uncommitted change and the runner calls; SIGKILL; the rename; the merge base; the deleted
   tests; the mechanical entry; the processes left; the second baseline run; the capped file).

   Carried from the 0.2 review:
   - AR-8, a Vitest major with no recording under `scripts/fixtures/vitest/` is exit 2 before anything
     runs, and a failure entry whose first word is not an error's name counts for nothing and is named; pin
     both with a test.
   - AR-9, check what one changed run adds to `tried`, `crashes` and `failedOn` when the test file does not
     load, when the test times out, and when the change leaves the test skipped, against the code and pin
     it with a test.
   - AR-12, none of these arguments of a `test` script leaves a word behind as a filter or changes which
     tests a single-file run executes (`--reporter verbose` as two words, `--coverage`, `--outputFile=x`,
     `--shard`, `--changed`, `--bail`, `-t`): each is dropped with its value, or is exit 2 with "Write the
     call"; pin each with a test.
   - AR-13, check each of these against the code and pin it with a test: every `NAME=value` line of
     `GITHUB_ENV` reaches every runner call (§3.4); a `ci/tests-can-fail.yaml` package entry with both
     `run:` and `keep-out:` or neither, an unknown package or an unknown key is exit 2, one
     `time-limit-seconds` entry of its own is valid (§6), and two `run:` entries for one package are
     both judged (§3.3); a test file `spans()` cannot read has every test new (§3.5); a skipped or `todo`
     new test is `skipped`, and `other-language` is reached (§3.8, §3.6); the order of changes and the two
     caps (§3.9).

   Carried from the 0.3 review:
   - AR-3, a hunk that only removes lines and marks no test puts its file in `outsideAnyTest`; pin it in
     the block that deletes a whole test, and with a hook that loses a line. A hunk that only adds or
     removes blank lines marks no test; pin it in the block that changes whitespace inside a test.
   - AR-4, check each of these against the code and pin it with a test: a changed data file under
     `__tests__/` in a package that does not use Vitest is not a test, as §3.5 has it for one that does; a
     changed test file at the root, outside every package, is named and counted and is no finding by
     itself; a `keep-out:` that names a folder of a package on another runner gives `kept-out`.
   - AR-9, check what counts as "adds" for a moved or re-touched `tests-can-fail#mechanical` line and for
     one that arrives by a merge, and that `ci/exceptions.yaml` and `ci/tests-can-fail.yaml` are read from
     the commit, against the code and pin each with a test.
   - AR-10, the support list's folder names (§3.6) are matched on the path inside the repository, so a
     checkout under a folder named `test` makes no file support; pin it with a test.

   Carried from the 0.4 review:
   - AR-6, say how `<default>` is found: `origin/<default>`; with no `origin`, the local default branch, as
     `/work-ticket` does with its `{base}`; with neither, exit 2 naming the action. Pin it in the merge-base
     block, and run Verify's scratch project, which has no `origin`, through that path.
   - AR-7, the check that nothing is left running fails closed: `pgrep` exit 1 means none, and any other exit,
     or no `pgrep`, is exit 2. Every process the step starts is started by an absolute path inside the copy,
     so its command line names the folder. The step takes the probe's lesson, not its `catch`. Pin both with
     a test.
   - AR-11, the processes block names which record has `leftProcesses` 1, and starts the detached process by
     a path inside the copy.

   Carried from the 0.5 review, as acceptance lines of this step's issue (the owner's rule for the last
   review):
   - AR-1, the owner's pick: a service `ci/before-verify.sh` starts outside its process group is the
     project's to stop (Known limitations). Two lines, each with a fixture: a port already in use when
     `ci/before-verify.sh` runs gives a message that says a service from an earlier run may still be running
     and how to stop it, not a generic script failure; every new test red in the clean copy, or failing on a
     connection error, gives a message that names `ci/before-verify.sh`'s services as a possible cause before
     it blames any test.
   - AR-2, the `ci/before-verify.sh` block's "`pgrep -f` finds nothing" can fail: its background process is
     started with the copy's folder in its command line, and the AR-7 line above asks the absolute path only
     of what the step itself starts, the install included as `pnpm` run from inside the copy.
   - AR-3, §1's kill says its signal and that it waits: SIGTERM to each group, a bounded wait, then SIGKILL,
     and the check of what is left runs after the wait; pin it with a stand-in that takes a moment to stop.
   - W1's third clause: `scripts/mutation.test.mjs` is added to the `meta` script, as every
     `scripts/**/*.test.mjs` in slipway must be.

   Carried from the security review of #614 (the probe's own defects, fixed there), as acceptance lines of
   this step's issue:
   - the copy's folder is escaped before `pgrep -f` or `pkill -f` reads it as a regular expression; pin it
     with a test whose temporary directory holds a `+` and a `(`;
   - SIGINT, SIGTERM and SIGHUP to the step end the run within a set time, not at the end of the run: the
     step is not synchronous where the probe is, so its handlers run (a listener on a synchronous process
     only swallows the signal); the processes block holds that time;
   - `ci/before-verify.sh` runs with its output not held by a pipe a background service inherits, or a
     service started with `&` holds the step at setup; pin it in the block of a service that script starts;
   - the processes listed and killed are this user's only (`pgrep -U`);
   - the probe stopped processes by the folder's name, not by process group, so §1's groups are measured
     first in this step, against a runner that leaves its workers behind.
4. **The verdict** — `ci/checks/meta/mt1-tests-can-fail.mjs` in both forms (`<folder>` and `--run`),
   `ci/fixtures/known-bad/mt1/**`, `ci/fixtures/mt1-green/` and its line in the `meta` script,
   `scripts/mt1.test.mjs`, `CHECK_HEAD` in PC1's list, FO1 leaving `tests-can-fail#` ids alone, and the
   `tests-can-fail` root script. No workflow is added or changed: W1 finds MT1 in the `meta` script (§1).
   The run is already on `main`, so `tests-can-fail` arrives with what it calls. The W1 block, the two-shares
   block, the messages block, and the "MT1 on that record" halves of step 3's blocks are proven here. Checks,
   ~450 lines with fixtures. Blocked by 3.

   Carried from the 0.2 review:
   - AR-9, check that a test whose every change was dropped never reaches the verdict's exit 2 for `tried`
     0 against the code and pin it with a test.
   - AR-13, give the fixture record the not-judged reasons it lacks (`support-only`, `other-language`,
     `excused`, `skipped`, `flaky`, `other-runner`), and pin it with a test.

   Carried from the 0.3 review:
   - AR-2, reworded for 0.4: before step 5 starts, `pnpm tests-can-fail` is run on the scratch project: on a
     branch that changes a test, on the same branch after its base moved and was merged in, and on one that
     changes no test; the 3 result lines, with both shares, go in this step's pull request.
   - AR-4, the not-judged line for `other-runner` names the entry `tests-can-fail#other-runner`.
   - AR-5, each test `nothing-judged` counts has its not-judged warning, which gives the next action for its
     reason, and only `no-subject`'s tells it to import by a relative path; `nothing-judged` points to them.
   - AR-10, `excuse-expired` gets its wording in the message, for an entry that names no test file too
     (`#mechanical`, `#other-runner`); the message block is scoped to findings, exits and warnings, not the
     count lines or "No tests were added or changed."; the count lines print the names the record holds,
     through the escape.

   Carried from the 0.4 review:
   - AR-11, `flaky` names two outcomes, a `notJudged` reason (§3.8) and a `tests` state (§3.9): the fixtures
     and the messages tell them apart by wording, and the two-shares block says its "1 flaky" is the
     `notJudged` one.

   Carried from the 0.5 review, as acceptance lines of this step's issue:
   - AR-4, the `flaky` finding's message (§5) does not say "by chance" when the test may have failed on state
     a shared service kept from an earlier run of its file; it names that cause beside chance.
   - AR-6, What is reused says the name is outside the `check:*` pattern on purpose (§1), not that it follows
     `check:prose`.
   - AR-7, the test that no workflow runs the step reads each workflow's run lines for the `tests-can-fail`
     root script and for `mt1-tests-can-fail.mjs --run`, not the text `tests-can-fail` anywhere (which
     `ci/tests-can-fail.yaml` would match).
   - W1's third clause: `scripts/mt1.test.mjs` is added to the `meta` script.

   Dropped with the job (D-037, amended 2026-10-14): 0.2 AR-13's check of the job's `if:`, `permissions` and
   `timeout-minutes`; 0.3 AR-1's message of the job on a commit with no script, which moves to step 5 as
   `/work-ticket`'s; 0.3 AR-2's fork pull request; 0.3 AR-10's clause on the job's checkout step.
5. **Where it fires, and what a project is told** — `/work-ticket` runs `pnpm tests-can-fail` at its quality
   gate, after the work is committed and before the pull request is marked ready, treats exit 1 or 2 as a red
   gate, and copies the result into `## Verification` as §1 says; `BOOTSTRAP.md` "Tests can fail" (the two
   files, what a project on another runner does, what to do when the step runs out of time, and that the
   step runs in `/work-ticket` and not in CI) and the `/bootstrap` step that runs it once;
   `docs/testing-strategy.md` and `process/cold-review.md` point at the step where they say "revert the
   mechanism"; L-04's enforcement becomes the check; the scratch-project run, the run on a real project, and
   the reading of the messages by someone who did not write them. Skills and docs, ~180 lines. Blocked by 4.

   Carried from the 0.2 review:
   - AR-10, check where `/work-ticket` runs the step (the project's `Quality gate` row, or the skill), that
     a project made before this is told, and that the step does not turn `/work-ticket` red in slipway on a
     pull request that changes a `scripts/*.test.mjs`, against the code and pin it with a test.
   - AR-7, nothing measures a project's not-judged share after this step's one run: file the stricter rule
     of Known limitations as a declined lesson with a `review-by` and a trigger, as L-69, so L1 holds the
     date.
   - AR-13, the reader of the messages is given the messages and nothing else, and a miss is an action
     they could not name: record both in this step's pull request.

   Carried from the 0.3 review:
   - AR-1, the sync and `BOOTSTRAP.md` tell the owner that a branch cut before the step arrived needs the
     base branch merged in; `/work-ticket` on such a branch, which has no `tests-can-fail` script, says that
     and names the action (merge the base branch into this branch), pinned with a test.
   - AR-2, reworded for 0.4: the run on a real project is `/work-ticket`'s own run of `pnpm tests-can-fail`,
     on the machine building that pull request.
   - AR-9, `BOOTSTRAP.md` names the mechanical line, when it is for, and that it counts once.
   - AR-10, `/work-ticket` copies each count of the summary that is not zero, and both shares, into the pull
     request's `## Verification`.

   Carried from the 0.4 review:
   - AR-4, `/work-ticket` starts the step so the harness never ends it first: in the background with its exit
     read when it ends, or with a timeout above the run's time limit (§7) plus the install and the clean-up. A run
     that ends without the step's own exit is a red gate, and `/work-ticket` then checks for the copy's
     processes. Pin both in `scripts/skills.test.mjs`.
   - AR-5, the real project's run is made from this step's branch, with the owner asked first, and recorded
     in this step's pull request; or, if the owner prefers, after this step merges and before the next version
     tag, in a pull request the real-project block then names in place of "the last build step's".
   - AR-11, what `/work-ticket` copies into `## Verification` is §1's list plus both shares, inside a fenced
     code block, so a test name with an `@name` in it notifies nobody; pin it in `scripts/skills.test.mjs`.
   - AR-11, L-04's pointer names `/work-ticket`'s line as well as MT1, and the lesson's body says the step is
     not in CI.
   - AR-11, `BOOTSTRAP.md`'s hand clean-up command names the one folder, never `tests-can-fail-` alone, which
     stops another session's run.
   - AR-11, D-037's heading, or a line under it, says the figures are in its latest amendment.
   - AR-11, the Threat model's "A test file nothing runs is a finding" reads "A test file under a test name
     that nothing runs is a finding" (the 0.3 review's AR-6).
   - From the cold review of #614: Verify's "`pgrep -f tests-can-fail-` prints nothing" names the run's own
     folder when this step's pull request runs it, since the bare prefix matches another session's run.

   Carried from the 0.5 review, as acceptance lines of this step's issue:
   - AR-1, the owner's pick: `BOOTSTRAP.md` says a service `ci/before-verify.sh` starts outside its process
     group is the project's to stop, and how (the script records what it started; the project stops it by
     that record). The two messages of step 3's AR-1 line are run once, each from its fixture, and pasted in
     this step's pull request.
   - AR-4, `BOOTSTRAP.md` says a test that needs a service from `ci/before-verify.sh` must leave it as it
     found it: one service serves every run of a test file.
   - AR-5, D-037's next amendment says `ci/before-verify.sh`'s group is kept until the run ends, as F-13 §1
     does, where its 2026-11-02 amendment says each call's group is killed on exit.

**At the split** (carried from the 0.3 review, AR-8). When #51 is split, each step's issue embeds that step's
carried lines as acceptance lines, each naming the test file that holds it (`scripts/mutation.test.mjs`,
`scripts/mt1.test.mjs`, `scripts/skills.test.mjs`). The bullets of the 0.2 review's AR-14 that have a step
get a line under that step, as the lines above did.

No step adds a CI job. `tests-can-fail` arrives in step 4 with the run behind it, and `/work-ticket` calls it
from step 5, so at no commit does `main` hold a skill that calls a script that cannot run, whether a project
takes a tag or `main` by ref. Steps 1 to 5 still land before the next version tag, so a project that takes a
tagged release gets the step with what it is told about it. Every step from 1 touches files that need the
owner's yes (`ci/**`, package scripts, skills) and says so under `## Gate changes`.

6. **Proof by hand for Swift tests** (#817, D-067) — `ci/checks/lib/tests-by-hand.mjs`, `ci/checks/lib/swift-tests.mjs`,
   `ci/checks/lib/mt1-messages.mjs`, `ci/checks/meta/mt1-tests-can-fail.mjs`; the fixtures named in Acceptance, with
   `by-hand-unused` losing the two reasons §3.10 no longer has; `scripts/fixtures/swift/`; and the lines in `BOOTSTRAP.md`
   and `process/intake.md` that tell a project what a record needs and what fails it.
7. **What the compare left at the limit** (#847, its first pull request) — `ci/mutation.mjs`,
   `ci/checks/lib/mutation-compare.mjs`, `ci/checks/lib/mutation-judge.mjs`, `ci/checks/lib/mt1-messages.mjs`,
   `ci/checks/meta/mt1-tests-can-fail.mjs`, and one comment in `ci/checks/lib/mutation-base.mjs`; the fixture named in
   Acceptance, and `uncompared` in every recorded run,
   `ci/fixtures/mt1-green` among them; and "Out of time" in `BOOTSTRAP.md`. The order of a run stays, and the same test files
   are compared. Comparing fewer was built after it and dropped (D-057).
8. **The files that decide what is judged** (#695) — `ci/mutation.mjs`, `ci/checks/lib/mutation-git.mjs`,
   `ci/checks/lib/yaml-list.mjs`, `ci/checks/lib/tests-by-hand.mjs`, `ci/checks/meta/mt1-tests-can-fail.mjs` and one
   message in `scripts/adopt.mjs`. Its tests are in `scripts/mutation/as-shown.part.mjs`,
   `scripts/mutation/by-hand-base.part.mjs`, `scripts/yaml-list.test.mjs` and `scripts/sync.test.mjs`.
9. **What the last reviews of step 8 left** (#901) — `ci/mutation.mjs`. Its tests are in
   `scripts/mutation/as-shown.part.mjs`, `scripts/mutation/time-limit.part.mjs` and `scripts/yaml-list.test.mjs`.
10. **Other names for `it` and `test`** (#658, its first pull request) — `ci/checks/lib/test-names.mjs` (new),
   `ci/checks/lib/mutants.mjs`, `ci/checks/lib/test-calls.mjs`, `ci/checks/lib/mutation-tests.mjs`,
   `ci/checks/lib/mutation-base.mjs`, `ci/mutation.mjs`, `ci/checks/lib/mt1-messages.mjs`, and the fixture named in
   Acceptance. Its tests are in `scripts/mutation/names.part.mjs` and `scripts/mt1/names.part.mjs`.

## Out of scope

- **Listing the changes no test noticed.** In the draft, withdrawn on 2026-10-12 (D-037, amended): nothing
  read the list and it spent the budget. L-69 holds it as declined work with a review date; no issue is
  filed before that date brings it back.
- **A surviving change on a changed line fails the pull request.** Deferred with the listing it depends on;
  it would also need a way to mark a change that cannot be noticed, with a reason.
- **Failing a test the step could find no code for.** The owner's pick; see Known limitations for what
  brings it back.
- **Following a crash past the test's own line**: a helper the test calls, a result read before the
  `expect`. One rule, one line (the owner's pick).
- **A CI job.** Declined 2026-10-14 (D-037): it spends a project's Actions minutes on every pull request that
  changes a test. The step runs where `/work-ticket` runs.
- **Whole-codebase runs**, and any stored baseline or score.
- **Test runners other than Vitest; Svelte, Vue and other languages' source.**
- **Reading a `test` script that is more than a plain call; following path aliases; running changes side by
  side to save time.** Each is a follow-up when a project needs it.

## Open questions

#658. Step 0 and #439 answered both of 0.3's: the time was measured on the machine that now runs the step,
and the owner set the budget, the limit, the caps and the not-judged share from it (D-037, amended
2026-11-02).

## Changes

- 2026-10-08 · ADDED · the spec, from #51 · #370
- 2026-10-12 · MODIFIED · Version 0.1 → 0.2, resolving the review of the draft (`docs/reviews/2026-10-09-tests-can-fail-unversioned.md`, AR-1 to AR-16), with D-037 amended the same day. A plain crash no longer counts as a test failing, except on a line inside an `expect` of the test's own file, and a test that only crashes is a finding (measured first, on the code D-037 used). Re-exports are followed 3 levels, and a subject with nothing to change is named, not a fault. The judged tests are what a package's `test` script runs, read in two plain forms, and a changed test file nothing runs is a finding. A pull request that changes no test passes before anything is copied. `ci/before-verify.sh` runs in the copy. The record stays inside one process. A new test is one whose own call changed; rows on one line are one group; a test that fails with nothing changed is a finding. The listing of unnoticed changes is withdrawn (L-69). Out of time stays a failure, the figures are provisional, and a step 0 measures on a hosted runner before the parser. Four acceptance lines that could not fail have a pass mark. The Vitest range is stated and its output is held by recorded files. The `Version:` line was added in the commit before this one
- 2026-10-13 · MODIFIED · Version 0.2 → 0.3, resolving nine findings of the review of 0.2 (`docs/reviews/2026-10-12-tests-can-fail-0.2.md`: AR-1 to AR-7, AR-11, and the §2 sentence of AR-13) under the owner's cap of the same day, with D-037 amended. The job checks out the pull request's head commit, and a checkout that is not that commit stops the step. Lines removed from inside a test make it new. A pull request with new tests and none judged fails (`nothing-judged`). A mechanical change takes one dated entry that counts only in the pull request that adds it. Test support files, by a closed list of names, are not subjects. `never-run` is for a file a runner could list; a snapshot is never a test file. Deleted test files, files that are not tests, changes outside every test and support files left out are counted in the summary. §2 says a re-export, not an export. Step 0 has a stop line. The Build map builds the run (step 3) before the verdict and the job (step 4). AR-8, AR-9, AR-10, AR-12 and the rest of AR-13 are carried into the build as lines under their steps. Five older Acceptance lines are reworded to state a count, with no assertion changed, so #51's shape check reads them (the owner's exception to the cap); no other Contract, Acceptance or Verify text changed
- 2026-10-13 · MODIFIED · the review of 0.3 (`docs/reviews/2026-10-13-tests-can-fail-0.3.md`, AR-1 to AR-10) carried in as that review sorts each finding: lines under the Build map steps it names, a line for the split, and Known limitations lines. Four lines carried from the 0.2 review are reworded to hold what their findings asked (the review's AR-7). Version stays 0.3: no Contract, Acceptance or Verify text changed
- 2026-11-02 · MODIFIED · Version 0.3 → 0.4 (#439), after Build map step 0 crossed its stop line and the owner moved the step out of CI (D-037, amended 2026-10-14 and 2026-11-02). The `mutation` job, its checkout of the head commit, `BASE_SHA`/`HEAD_SHA` and the hosted-runner budget are removed: `/work-ticket` runs `pnpm check:mutation` before a pull request is marked ready and copies its result into `## Verification`, and MT1's fixture form runs in the `meta` script so W1 holds. The step stops every process it starts and fails a run that leaves one. A test red in the copy is run again once: red twice stops the step, red then green is not judged, `flaky`. A file stopped at a cap is named with the changes not tried. The verdict prints two not-judged shares, the rule-caused one and the total; the acceptance line holds the rule-caused one under a quarter. §7 is 2 minutes and a stop at 10, set from a re-run on the building machine. Steps 1 to 5 are re-split with no job, each with its carried lines; the lines that only applied to the job are dropped and named under step 4. The listing of unnoticed changes stays declined (L-69)
- 2026-11-02 · MODIFIED · Version 0.4 → 0.5, resolving the three findings of the review of 0.4 (`docs/reviews/2026-11-02-tests-can-fail-0.4.md`) that break a guarantee, on the owner's pick of the same day: the root script is `tests-can-fail`, outside W1's gated names (AR-1); `ci/before-verify.sh`'s process group is kept until the run ends, with an acceptance block for a service it starts (AR-2); no real project's figure or run finding beyond one sentence, and §7's budget is said against the scratch runs (AR-3). AR-4 to AR-11 are carried as lines under build steps 3, 4 and 5 and in Known limitations. The review of 0.5 is scoped to these fixes and is the last: a finding from it becomes an acceptance line in the matching build issue, and only one that changes the Contract's guarantees goes back to the owner
- 2026-11-02 · MODIFIED · the review of 0.5 (`docs/reviews/2026-11-02-tests-can-fail-0.5.md`, the last) carried in by the owner's rule: its AR-1, which changed a guarantee, went to the owner, who narrowed it to a Known limitations line with two fixture-backed lines under steps 3 and 5; its AR-2 to AR-7, and W1's third clause it named, are acceptance lines under steps 3, 4 and 5. Version stays 0.5: no Contract, Acceptance or Verify text changed
- 2026-11-04 · MODIFIED · step 3's corrections from #631's worker, built in #632 on the owner's yes: §2 reads more test forms, an `imports()`, and a text with a line break git does not count as unreadable; a test the runner lists in no call `spans()` reads makes its file's tests new (§3.5); the parser's reason is escaped (§5); runner calls get a fixed environment, and env guards are not changed (§2, §3.4); `no-package` and the record's new fields (§3.3, §3.10); four Known limitations lines. Version stays 0.5: the review of 0.5 was the last, and these ride the build as its carried lines do
- 2026-11-04 · MODIFIED · step 4's corrections, built in #633 on the owner's calls of the same day: a file whose every test is skipped stays `never-run`, and §3.5, §3.8 and §5 say so; a test every change of which was dropped is not judged, `every-change-dropped`, a reason added to the closed list; §5's findings and warnings take report.mjs's shape (one sentence and a fix that starts with a verb, each at most 160 characters), so its wording is rewritten to fit, with the same facts; `flaky` gains its second cause, `excuse-expired` its words, `nothing-judged` a line of fixed length that points to each test's not-judged warning, where its reason's next action is (AR-5 and the Verify line reworded on the owner's call), and the red-twice message of §3.8 its next action; What is reused says the name is outside W1's gated pattern on purpose; a run stopped at its limit before it marked any test fails on the run (§4, §5, §7), and `pnpm tests-can-fail` judges with `ci/exceptions.yaml` as the commit holds it. Version stays 0.5
- 2026-11-05 · MODIFIED · #652's corrections, on the owner's calls of 2026-11-04 and 2026-11-05: §3.3 does not read a flag whose name, read as the parser writes it, lands outside the runner's options or in its list of file filters, nor a word made only of dashes, nor a negated refused option with a key after it, after any number of dashes; §3.5 reads, where the listing may hide a test, the runner's own report of a clean run from the file it writes, which lists skipped tests with their lines, and stops on a report that is missing, does not parse, lacks a line or holds the file as not loaded, and names a changed test call that holds no reported test; an import covers only the lines it has alone; Known limitations adds that under `tests-can-fail#mechanical` a test written through an alias that the listing leaves out is not named (the owner's call, 2026-11-05); a new test the run skips is `skipped` only when its own call or a `describe` around it says skip, any other not judged, `narrowed`, a reason added to the closed list that the owner did not give (§4, §5); `nothing-judged` names its next action (§5); §3.8 says so. The guarantees are unchanged; Known limitations gains the one line above. Version stays 0.5: the review of 0.5 was the last, and these ride the build as its carried lines do
- 2026-11-09 · MODIFIED · #659's corrections, on the owner's calls of 2026-11-09, after #634's read-only run on a real project: §3.6 follows a support file's imports, inside the same 3 levels (D-056): a product file a helper imports adds itself and the source files the pull request changed in its workspace package, tried after every change to the test's own subjects (§3.9), and a helper's import of a package by its name is followed as a test's is, while the helpers stay support and a test whose helpers import no product code stays `support-only`; a `no-subject` test that imports `fs` has the detail `reads files`, and its message tells it to excuse the file (§5); §4's record messages name what to do when a second run says the same, and a stop message's quoted output prints on its own line instead of as `\u000a`. Known limitations' "told by name" line says what is followed, and a new line says a test whose helper imports product code is credited by any change to a helper subject it notices, and that a full cap leaves helper subjects untried. The guarantees are unchanged. Version stays 0.5, as #652's corrections did
- 2026-11-09 · MODIFIED · build step 5 (#634). `/work-ticket` runs `pnpm tests-can-fail` by its new `Tests can fail` setting, which is `none` in slipway. `BOOTSTRAP.md` §4 tells a project. L-04 is a check, and L-72 holds the stricter rule. The Threat model reads "a test file under a test name that nothing runs" (0.3 review AR-6). Version stays 0.5: no Contract, Acceptance or Verify text changed
- 2026-11-20 · MODIFIED · D-057, the owner's decision in #657: Known limitations names the two open routes, and the issues that build the decision (#684, #685). The Contract's text changes in those builds. Version stays 0.5
- 2026-11-21 · MODIFIED · #681, on the owner's yes: §6 and §7 let a project set the time limit in `ci/tests-can-fail.yaml`. The owner kept §3.9's caps as the per-test budget, and cut the issue's line on a filtered run (L-73). A limit that scales with the tests judged was declined.
- 2026-11-22 · MODIFIED · #681, on the owner's yes: Known limitations names the 3 security findings open in #695, and AR-13 says what the config reader now accepts.
- 2026-11-23 · MODIFIED · #684 builds D-057's first part: §3.1, §3.2 and §3.5 say every test in a changed test file is new, a whitespace-only edit counts (the owner's answer, 2026-11-22), and a later run that moves a judged test's name stops the run. The record's `outsideAnyTest` becomes `whitespaceOnly`. §4, §5, Known limitations and the scenarios that said a test stays old follow. Version stays 0.5.
- 2026-11-23 · MODIFIED · #684, the owner's answer of 2026-11-23 in D-057: a test the run is known to have left out for a reason the owner did not give, or one flaky in its baseline, is a `left-out` finding by itself. §4, §5, the Threat model and Known limitations say so. Version stays 0.5.
- 2026-11-23 · MODIFIED · #684, the owner's two answers of 2026-11-23 in D-057: §3.5 names every test call the report places no test in, changed or not, and §3.2 judges an identical rename whose old path was kept out or that moves into another package. Version stays 0.5.
- 2026-11-23 · MODIFIED · #684, the owner's answers of 2026-11-23 in D-057, and decision-defaults §4: §3.2 judges every identical rename; §3.5 stops a clean run that fails outside any test, seen on Vitest 5.0.1; §4 makes a changed test file the step cannot read a finding. Known limitations name a local helper called `it` or `test`, and files whose places are not trusted. Version stays 0.5.
- 2026-11-23 · MODIFIED · #684, on the owner's yes for one last round: in a package that uses Vitest, a changed test file that is a symlink or a submodule is an `unreadable` finding, with its own message; the `left-out` fix names the env value, the filter, `.only` or hook, the keep-out and the dated excuse. Version stays 0.5.
- 2026-11-23 · MODIFIED · #684, on the owner's yes: a test in no call §2 reads keeps its warning, as before #684, in its own words. §3.5, §4 and the Threat model state the scope these rules hold in. Version stays 0.5.
- 2026-12-01 · MODIFIED · #685 builds D-057's second part: §3.5 compares runs on the base and the head for a change outside every test file, by name counts from the report; a test file's whole import closure decides which files use the change, and only named root files outside every package count (the owner's answer, 2026-12-01). §3.2 ends the run only when neither a test file nor such a change is there. The record gains `compared`. Known limitations replace the open route. Version stays 0.5.
- 2026-12-01 · MODIFIED · #685, the review of #721: §3.5's closure enters workspace packages imported by name, counts a changed file in any package and a changed helper under a test name, and treats a compiled file, a renamed workspace dependency, `createRequire`, `import.meta.glob`, `vi.importActual` and `vi.importMock` as imports it cannot follow. Only reached packages are listed. A test file whose only change is its mode is compared. The base run keeps what the head's setup made or changed for the head's runs, and stops on a link out of the copy. A reached file kept out or excused is named in `compared`. Known limitations name what stays. Version stays 0.5.
- 2026-12-01 · MODIFIED · #685, the second review of #721: a changed test file counts only for a test file that imports it; a helper or table under a test name counts as any changed file does, so one no test file imports compares its package; a readme alone compares no test file the step cannot follow. The hold before the base run runs no filter. Version stays 0.5.
- 2026-12-01 · MODIFIED · #685, the last round of #721's review, on the owner's yes: a readme alone again compares the test files the step cannot follow; a file renamed away counts as deleted; a runnable test file under a snapshot folder counts as a changed file; the base swap removes the folders it leaves empty and stops on a tracked path that is not valid UTF-8; the hold keeps a mode the setup changed. Known limitations name tests that read a file by its path. Version stays 0.5.
- 2026-12-01 · MODIFIED · #722 builds D-057's relief, on the owner's yes: a call the pull request did not change, that the base's run of its file also places no test in, is `out-at-base`, a warning that never makes `nothing-judged` (§3.5, §4, §5). An added file, one the base's call does not list, and one whose places the base does not trust get no relief. A base run of the file that does not finish, writes no report or does not load stops the run. Known limitations say the base run's limits apply. Version stays 0.5.
- 2026-12-01 · MODIFIED · #722, the review of #726: relief needs the base's file to have exactly one call with the call's text, and none from a base report that places a test in no call the step reads; a renamed file's stop names its path on the head in the excuse. Known limitations name a call moved, reformatted or with a twin. Version stays 0.5.
- 2026-12-02 · MODIFIED · #722, the second review of #726, on the owner's choice: relief finds the call on the base by its place, through a diff that counts whitespace, not by its text. Each of its lines must map to the base unchanged, to exactly one base call with its text, and no two held calls may map to one. Known limitations say a moved call, or one with any change on its lines, loses relief. The out-at-base line names the call's base line. Version stays 0.5.
- 2026-12-02 · MODIFIED · #722, the third review of #726, on the owner's yes: relief finds the call on the base by its text again, not by its place, and the diff of places is gone. With whitespace taken out, the call's text must name exactly one call of the head's file and one of the base's, and that base call must have the same text byte for byte, no skip and no test placed. The `never` claims of the earlier entries are replaced by that rule. Known limitations say a text two calls share loses relief. The out-at-base line names the base call with its text. Version stays 0.5.
- 2026-12-22 · MODIFIED · Version 0.5 → 0.7 (D-041), 0.6 being the draft its review read (`docs/reviews/2026-12-22-tests-can-fail-0.6.md`). #817 builds D-067: §3.3 reads `ci/tests-by-hand.yaml`, a record of Swift tests proven by hand, and §3.7's mechanical entry excuses a Swift-only change and is not called spent there. §3.10, §4, §5, §6, the Threat model, Known limitations, Fit and Acceptance follow. 0.7 answers that review: an entry counts only in the pull request that adds it and carries a `date`, the Threat model counts three cases, §4 places `not-proven`, and §3.3 names the way out for a test that does not run. The move also covers #816's lines in §3.2 and §3.3 on Swift test files, which landed with no move.
- 2026-12-22 · MODIFIED · The answers to the review of 0.6 (`docs/reviews/2026-12-22-tests-can-fail-0.6.md`), all on #817. AR-1: 2 security findings, both fixed in the code. AR-2: the Threat model counts three cases, and §4's last clause says "none judged and none proven by hand". AR-3: §4 says `not-proven` never makes `nothing-judged` and counts in the second share only, and `by-hand-partial-alone` pins it. AR-4: §3.3 and the `not-proven` fix name the ways out, to delete a commented-out test, and to excuse the file with a date when a test in it is disabled; naming a disabled test `skipped` stays the owner's to ask for. AR-5: §3.3 says where a `#` ends a value and that an entry on the base is ignored, D-067 has its `Amends:` line, Fit names both new files, and `Verified against:` was read again on `main`.
- 2026-12-22 · MODIFIED · The answers to the review of 0.7 (`docs/reviews/2026-12-22-tests-can-fail-0.7.md`), on #817. AR-1: the Threat model's third case names the test skipped by its own text and the one already out at the base; the same clause in §4 waits for the next Contract change (#826). AR-2: 1 security finding, fixed in the code, with a line in Known limitations. AR-3: Fit says steps 1–5 are built. Contract, Acceptance and Verify are untouched, so the version stays 0.7.
- 2026-12-23 · MODIFIED · Version 0.7 → 0.8 (D-041), on #817. §3.3 lists the Swift forms the step reads, and makes a file
  with a test in any other form unreadable. A record for a file the step cannot read, or finds no test in, fails the pull
  request (the owner's answer of 2026-12-22, D-067); it was a warning. §3.10, §4, §5, §8, the Threat model, Known
  limitations and Acceptance follow. #826's three lines go in: §4's last clause, the base record that cannot be read, and
  "What is reused". The `Verified against:` line moves to `c7763735`.
- 2026-12-23 · MODIFIED · Version 0.8 → 0.9 (D-041), on #817: the answers to the review of 0.8
  (`docs/reviews/2026-12-23-tests-can-fail-0.8.md`). AR-2 and AR-7: §3.3 states its searches apart from the forms it reads,
  and what a search finds and no form covers is unreadable. AR-3: its terms are defined. AR-4: a line that starts with `//`
  is read as empty, so a test commented out that way is no longer asked for, and each fix follows its reason. AR-5: the
  runner's list is compared as §8 says. AR-6: each new state has a fixture with no judged test. AR-8: §3.10 places the two
  states. AR-1, AR-9, AR-10 and AR-11: the wording, a function named `null`, a record that is not a plain file at the
  head, and build step 6.
- 2026-12-23 · MODIFIED · Version 0.9 → 0.10 (D-041), on #817: the answers to the review of 0.9
  (`docs/reviews/2026-12-23-tests-can-fail-0.9.md`), on the owner's yes for one last version. AR-1: an `@objc` with a name in
  brackets is unreadable, and the search asks for a comment first. AR-2: §5 has one table from rule to kind to fix. AR-3: a
  function two `@Test`s name is one test. AR-5, AR-6 and AR-7: the words of §4, §5, §8 and Acceptance. AR-1 and AR-4: Known
  limitations.
- 2026-12-23 · MODIFIED · the build's corrections, on #817, with the review of 0.10
  (`docs/reviews/2026-12-23-tests-can-fail-0.10.md`). AR-1: §3.3 says what a name before a mark is. AR-3: four fixes of §5
  start with a verb the message test holds, with the same facts. AR-2, AR-4 and AR-5: Known limitations. Version stays 0.10.
- 2026-12-29 · MODIFIED · Version 0.10 → 0.14 (D-041), on #847, its first pull request. The order of a run stays: the compare
  runs before any new test is judged (the owner's answer, 2026-12-24, D-057). §3.5 says what picked each test file and what a run
  that ends while comparing records: nothing is judged after that, and each new test is `out-of-time`. §3.10 gains
  `uncompared`, §4 the finding `not-compared`, and §5 its words, with one advice when the compare used the time. Known
  limitations say why the rule on imports the step cannot follow stays, and name #855. The same test files are compared.
  0.11, 0.12 and 0.13 were drafts and were not published.
- 2027-01-02 · MODIFIED · Version 0.14 → 0.15 (D-041), on #695. §3.3 stops the run when git says that an attribute
  takes away the diff of a file that decides what is judged, or marks it as generated. It names the characters the list reader refuses. §3.4 holds
  `pnpm-workspace.yaml` and each `package.json` to the commit's text. §3.7 stops on a `ci/exceptions.yaml` that is not a
  plain file. The Threat model says so. Known limitations no longer list the 3 security findings of #695, and
  name #658 for the open ones. Acceptance, Verify and the Build map name these stops.
- 2027-01-02 · MODIFIED · Version 0.15 → 0.16 (D-041), on #901, from the review of 0.15
  (`docs/reviews/2027-01-02-tests-can-fail-0.15.md`). AR-2: §3.2 says what is read before a run with no changed test file
  ends. AR-3: §3.7 says that the pull request that mends the base's exceptions is red, and that merging it is the owner's.
  AR-5: Acceptance holds the run's own limit in git's calls about attributes. AR-6: §5 has the words of the stops, in one
  table. AR-8: §3.3 names the carriage return and the byte-order mark. AR-9: a `ci/tests-can-fail.yaml` that is not a plain
  file is exit 2. AR-11: the Contract was read again. §7 says how a limit with a fraction is read.
- 2027-01-02 · MODIFIED · Version 0.16 → 0.17 (D-041), on #658. §2 follows the other names a file gives `it` and `test`
  from a closed list of roots, through a closed list of forms, and names the uses it cannot follow. It gives the places
  Vitest puts a test at in a TypeScript file, a name in parentheses among them, and the most text read of a test file,
  with what a longer file the pull request did not change gives. §3.5 reads a call through such a
  name as a test call; a base file whose report places a test in one relieves no call. §3.10, §4 and §5 make a use the
  step cannot follow, and a file too long to read, an `unreadable` finding, with its words. Acceptance and the Build map
  name these rules.
- 2027-01-02 · MODIFIED · Version 0.17 → 0.18 (D-041), on #658. §5 has shorter words for a use the step cannot follow:
  the first finding was over 160 characters with its path, and its fix did not start with a verb of the list. No rule
  moves.
