# Adversarial review — F-19 instruction imports 0.1

Reviewed: dev/features/instruction-imports.md @ 52380742
Version line: Version: 0.1 (2026-12-06)
Review date: 2026-12-06
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

How this was read. Every file was read at 523807428a94be26e01a6cf484fe4be56dfec64c with `git show <sha>:<path> --`, and
every search was `git grep -F` or `git ls-tree` at that sha. The doc's code claims were checked against
`ci/checks/lib/gate-files.mjs` (`canonical`, `gateMatcher`, `namedDocs`, `rowsAt`, `changes()`),
`process/harness/hooks/stop-verify.mjs` (`docsOnly()`) and `process/harness/hooks/base-guard.sh` (`list()`). They hold
as stated: three places read the AGENT.md rows, the repair rule is `rowsAt`'s, `docsOnly()` reads the pin through git,
and the guard's `list()` skips every `*.md` glob. Read beside it: D-059, D-060 and D-061 in `decisions.md`, #731's body,
PR #730's body and the lessons L-08, L-09 and L-12. To test the grammar on a real tree, a scratch script outside the
repository walked the reviewed commit by the Contract's rules, reading only `git ls-tree` and `git show` at the sha.
`docs/product/FRAME.md` and `docs/domain-invariants.md` are slipway's unfilled templates, so the frame question and the
invariants were not checked. This is slipway's own development doc, serving #379.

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
| AR-1 | A root that is a link is unspecified, and the reviewed tree holds one | S1 | owner | build | |
| AR-2 | "Read as Claude Code reads it" has no evidence, and several word forms yield fewer paths | S1 | owner | build | |
| AR-3 | A path that differs only in case is `missing`, so the file behind it is never walked | S1 | owner | build | |
| AR-4 | The Acceptance never tests the forms that removed #730's reader, and block 2 passes on one form | S1 | owner | build | |
| AR-5 | P1's four readings and the repair rule have no Acceptance, and the repair's condition is undefined | S2 | owner | build | |
| AR-6 | Fail-closed rules fire on readings Claude Code never makes and on ordinary prose | S2 | owner | build | |
| AR-7 | The 500-file cap does not say what it counts; slipway's tree already has 117 | S2 | owner | build | |
| AR-8 | The Stop hook caller's mixed tree is underspecified, and its benefit is not named | S2 | owner | build | |
| AR-9 | The roots are three names; other files Claude Code expands `@` in are neither counted nor listed as a limitation | S2 | owner | — | |
| AR-10 | Fit says nothing reads `@` imports; a test already does | S3 | owner | — | |
| AR-11 | Threat model says paths are compared; P1 compiles them as globs | S3 | owner | — | |
| AR-12 | The new test file needs a package-script or workflow change the Build map does not name | S3 | owner | — | |
| AR-13 | #731's body still promises the base guard and fail-closed on every unresolved word | S3 | owner | — | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — A root that is a link is unspecified, and the reviewed tree holds one

**Where:** F-19, Contract → The reader and Fails closed, lines 44–80 at 52380742.

The roots are "those whose base name, in `canonical` form, is `agent.md`, `claude.md` or `claude.local.md`". The
fail-closed list covers "a resolved path", which is a path reached from an `@` word, never a root. The Contract does
not say what happens when a root is itself a `link`, `other` or `dir`. The reviewed commit has such a root:
`ci/fixtures/status/shape-linked-agent/AGENT.md` is mode `120000`. Of the 116 roots in the tree, it is the only one the
walk could not read plainly. Both readings of the Contract go wrong:

- If a link root throws, as "the path itself is a `link`" suggests, P1 is red on every slipway pull request from the
  day the reader lands. The repair rule cannot clear it, because no instruction file is broken.
- If a link root is skipped, a `CLAUDE.md` that links to another in-repo file is read by Claude Code, but its imports
  are never counted. That breaks "never fewer".

**Proposed resolution.** Say what a root of each kind does. One position: a link root whose target stays in the
repository is followed by the same rules as an import and counts its target, and any other link root throws. Then decide
whether test fixtures (`ci/fixtures/**`, `scripts/fixtures/**`) are roots at all. Claude Code never reads an `AGENT.md`,
and 115 of the 116 roots in this tree are fixtures. Add an Acceptance block for a link root.

### AR-2 — "Read as Claude Code reads it" has no evidence, and several word forms yield fewer paths

**Where:** F-19, Contract → The grammar, rules 1–3, lines 55–66; Threat model, lines 112–115.

"Each `@` word is read as Claude Code reads it" and "A hostile word can make the reader count more files or fail closed,
never count fewer" are claims about a third party. No line names a Claude Code version, a source, or a probe that
observed it. The grammar is narrower than Claude Code in each case below, so the reader counts fewer:

- **Where a word starts.** Rule 1 starts a word only "at the start of a line or after white space". It does not
  define white space or a line. If Claude Code matches `\s`, then a word after a no-break space, an em space or a
  byte-order mark at the top of a file is imported, but the reader misses it. If Claude Code runs its match over
  markdown text after parsing, then `**@docs/a.md**`, `>@docs/a.md`, `|@docs/a.md|` and `[@docs/a.md](x)` all begin a
  text run, but none of them follows white space in the raw file.
- **`~` that is not `~/`.** Rule 3 skips any candidate that "starts with `~`". A home path is `~/`. `@~draft.md` is a
  relative file to any reader that expands only `~/`, and the reader drops it.
- **A backslash not followed by a space.** Only `\ ` is defined. The cut set has no `\`. If Claude Code ends a word at
  any other backslash, `@docs/a\_b.md` imports `docs/a`, and the reader never makes that candidate.
- **A trailing `.`.** The cut set has no `.`. `see @docs/a.md.` gives no `docs/a.md` candidate. Windows strips a
  trailing dot when it opens a file, so Claude Code there opens `docs/a.md`.
- **A quoted path.** If Claude Code accepts `@"docs/a b.md"`, the reader produces only `"docs/a` and an empty cut.

**Proposed resolution.** Make the grammar a superset by construction rather than by matching Claude Code. Every `@`
starts a word, whatever comes before it. An email like `x@y.com` then over-counts `y.com`, which is harmless. Skip only
`~/` and `/`. Add `\` and a trailing run of `.` to the cut rules, and add a candidate with each `\x` read as `x`. Treat
a word that opens with `"` as running to the closing `"`. Then record the probe that fixed the grammar: the Claude Code
version and a fixture tree with a result, in `Verified against:` form, so a later Claude Code that reads more is caught.

### AR-3 — A path that differs only in case is `missing`, so the file behind it is never walked

**Where:** F-19, Contract → The grammar, rule 5 (line 70); The callers, Stop hook (lines 98–101).

`kindOf` is read from `git ls-tree`, which is case-sensitive. `@Docs/A.md` gives `kindOf('Docs/A.md') = missing`, and
"A `missing` path counts and is not read". On a case-insensitive disk, Claude Code opens `docs/a.md` and follows its
`@b.md`. A macOS disk is case-insensitive by default. P1 would refuse a change to `docs/a.md` itself as a lookalike of
`Docs/A.md` (`gateMatcher`'s `folded`, lines 76 and 88–92 of gate-files.mjs). But the reader never walks `docs/a.md`,
so `docs/b.md` is not counted, and a pull request that changes it passes as plain markdown. The Stop hook text has the
same gap: "When a changed path, in `canonical` form, is an imported path" puts only one side into canonical form.

**Proposed resolution.** Look up a missing path in canonical form. When exactly one tree path matches, walk it and count
both spellings. When more than one matches, throw. Compare both sides in canonical form in the Stop hook. Add an
Acceptance block: `@Docs/A.md`, with docs/a.md importing `@b.md`, returns docs/b.md.

### AR-4 — The Acceptance never tests the forms that removed #730's reader, and block 2 passes on one form

**Where:** F-19, Acceptance, lines 129–157; Fails closed, lines 74–80.

The Problem says #730's reviews "found forms it missed in two rounds running". #731 names them: an anchor, an escaped
space, `~/`, `../`, links in a parent folder, and ignored instruction files. The Acceptance tests `~/`, `../` and "a
link on an imported path". It does not test the anchor cut, `\ `, the punctuation cut, a word in a code span or a fence,
the root-relative reading, a link on a parent folder rather than the path, or an ignored `CLAUDE.local.md` (AR-8). A
build that drops any of these passes every block. That is #730's failure again, so this is raised to S1.

Block 2 is one Given joined by "or": "`@../x.md` at the root, a link on an imported path, a name outside ASCII, or 501
files". A test of one form satisfies it. Three fail-closed clauses have no block at all: `textOf` throws, the path is a
`dir` or `other`, and a folder on the path is `other`. L-09 asks that each clause have a test that dies without it.

**Proposed resolution.** Make one block per grammar rule and per fail-closed clause. Each block gives its own input and
its exact output, including the anchor, `\ `, cut, code-span, fence, root-relative, parent-folder link, `dir`, `other`
and unreadable cases. Give the 500 limit a block at 500 that passes and one at 501 that throws, so the limit is pinned
from both sides (L-08).

### AR-5 — P1's four readings and the repair rule have no Acceptance, and the repair's condition is undefined

**Where:** F-19, Contract → Fails closed (lines 84–85) and The callers, P1 (lines 90–97); Acceptance blocks 4–5.

P1 runs the reader "at four places": the base given, the head, the checkout and the base branch's tip. Only the base is
tested (block 4). A build that reads one place passes. Several cases have no block: a pull request opened before the
base added the import (the tip), the merge (the checkout), and D-061's "A pull request that creates it is held".

The repair is "As for an unreadable `AGENT.md` row, the pull request that fixes the import is held to its own head, plus
the instruction files it changes". `rowsAt` has an exact condition: the pull request changes `AGENT.md`, and the head has
one. This sentence has none. Three questions are open:

- The throw may come from a link, an unreadable file, the 501st file, or a `@../` deep in an imported (not instruction)
  file. Then the fix changes no instruction file. Does the repair apply?
- What happens when the head still throws?
- Does the repair also apply to a throw at the tip?

**Proposed resolution.** State the condition as `rowsAt` does. One position: the repair applies when the base or tip
reading throws, the head reading does not, and the pull request changes the file the throw named. It is then held to the
head's paths. Add blocks for the tip, the created file and the repair, plus one where the repair does not apply.

### AR-6 — Fail-closed rules fire on readings Claude Code never makes and on ordinary prose

**Where:** F-19, Contract → The grammar, rules 2 and 4 (lines 60–69); Fails closed, lines 76–78; Known limitations.

The root-relative reading and the punctuation cut are over-counts by the doc's own words. Claude Code never opens them,
so a link or folder they land on hides nothing it reads. Yet "the path itself is a `link`, `other` or `dir`" throws for
them too. Three ordinary lines go red:

- "see @docs, then" makes the cut candidate `docs`, a folder, so it throws.
- An imported file in `notes/` that mentions `@ci` makes the root reading `ci`, a folder, so it throws.
- "`` `@process/slipway-rules.md`—imported ``" makes a whole word that holds an em dash. "A candidate holds a character
  outside printable ASCII", so it throws.

So does any `@José` mention. Each one turns every pull request red until someone rewrites the prose. The Known
limitations name the over-count's cost ("the owner's yes clears it"), but not these false reds, which no yes clears.
The throw also prints "the file and the word", and a non-ASCII word is exactly the text that `namedDocs` scrubs with
`UNSHOWN` before it reaches a log. The Contract does not ask for that scrubbing.

**Proposed resolution.** Throw only on readings Claude Code may make: the folder reading of the whole word and of the
anchor cut. On an over-count reading, a `dir`, `link` or `other` adds its path and is not read. For non-ASCII, count the
word as a path compared in canonical form, and throw only when it matches a tree path. Scrub the word in messages with
`UNSHOWN`. Add an Acceptance block for prose that must not throw.

### AR-7 — The 500-file cap does not say what it counts; slipway's tree already has 117

**Where:** F-19, Contract → Fails closed, line 80 ("the walk reaches more than 500 files").

It does not say whether roots count, whether a missing path counts, or whether a file reached twice counts twice. It
also does not say that the walk reads each file once, which a cycle (a imports b imports a) needs. In the reviewed
commit, the walk reads 117 files: 116 roots, almost all fixture `AGENT.md` files, and `process/slipway-rules.md`. Each
new status fixture adds one. If roots count, slipway nears the cap through fixtures alone. On the day it passes, every
pull request goes red, with no repair the doc defines.

**Proposed resolution.** Count only distinct files read through an import, not roots. Say that each file is read once,
and add a cycle to the Acceptance. If fixtures stay roots (AR-1), state today's count beside the cap.

### AR-8 — The Stop hook caller's mixed tree is underspecified, and its benefit is not named

**Where:** F-19, Contract → The callers, Stop hook, lines 98–101; Problem, lines 15–22; Acceptance blocks 6–7.

The hook reads "at the pinned base", adds "ignored `CLAUDE.local.md` files: their text is read from disk", and looks up
"a path missing at the pin … on disk with `lstat`". Three gaps:

- It does not say whether a disk-only file the walk reaches has its text read from disk. Without that, an ignored
  `CLAUDE.local.md` that imports an ignored `notes/me.md`, which imports `docs/a.md`, loses `docs/a.md`.
- Ignored instruction files other than `CLAUDE.local.md` (an ignored nested `CLAUDE.md`) are not roots.
- No Acceptance block covers the ignored-file case or the disk lookup, though #730's review named ignored files.

The Job is that "an agent cannot change what agents read without the owner's yes". At a stop, the full path runs
`verify:fast` in place of `meta` and the prose check. It asks the owner nothing, because the base guard counts no `.md`
(Known limitations). The doc does not say what the full path catches for an imported file that the docs checks miss.
This caller is the part where #730 failed twice.

**Proposed resolution.** Either name what `verify:fast` catches here and specify the mixed tree completely, with blocks
for an ignored root and a disk-only chain, or drop this caller. D-059's known limitation would then stand, and #731 would
ship P1 alone, where the owner's yes is actually asked.

### AR-9 — The roots are three names; other files Claude Code expands `@` in are neither counted nor listed as a limitation

**Where:** F-19, Contract → The reader (lines 47–48); Known limitations, lines 119–125.

The roots follow `process/slipway-rules.md`'s letter. The Job is wider: "what agents read". Claude Code may expand `@`
references in other files it loads as instructions, such as a custom command under `.claude/commands/` and rule files
under `.claude/rules/`. The doc does not check either. Those files are owner-only under `.claude/**`, but the files they
import are not. The Known limitations name `~/`, the guard and the over-count, and not this.

**Proposed resolution.** Probe which files Claude Code expands `@` in. Then either add `.claude/**/*.md` as roots, an
over-count the doc already accepts, or list the gap under Known limitations with the event that reopens it.

### AR-10 — Fit says nothing reads `@` imports; a test already does

**Where:** F-19, Fit, lines 37–38.

"Nothing in the repository reads `@` imports (searched: `@` with `import`, `memory`, `CLAUDE.md` across `ci/` and
`process/harness/`)". The search left out `scripts/`. `scripts/skills.test.mjs:1035` reads
`[...read('CLAUDE.md').matchAll(/^@(\S+)$/gm)]` to hold the Gates list to CLAUDE.md's imports. That is a second grammar,
narrower than this one.

**Proposed resolution.** Cite it in Fit, and have that test use `importsOf`. The project then has one reader, which is
what #731 asks for.

### AR-11 — Threat model says paths are compared; P1 compiles them as globs

**Where:** F-19, Threat model, lines 114–115; The callers, P1, lines 96–97.

"No word reaches a command: paths are compared, never passed to git as pathspecs." P1 "adds every path to `globs`", and
`gateMatcher` compiles each with `globToRegExp` (gate-files.mjs lines 74–76). So a `*` or `**` in a whole-word candidate
becomes a wildcard. `@**` in any imported file makes every changed file a gate file. That is an over-count, not a hole,
but the claim is wrong about the code.

**Proposed resolution.** Escape `*` before an imported path reaches `globs`, or keep the wildcard and say it is an
over-count. Add a block either way.

### AR-12 — The new test file needs a package-script or workflow change the Build map does not name

**Where:** F-19, Verify (line 162) and Build map (line 171).

`node scripts/instruction-imports.test.mjs` is new. W1 fails when a `scripts/**/*.test.mjs` file in slipway is run by no
CI workflow, so the test must join the `meta` script in `package.json` or a step in `ci.yml`. Both are owner-only. The
Build map says "with their tests (one PR)" and names neither.

**Proposed resolution.** Name the `meta` script change in the Build map, so the pull request lists it under
`## Gate changes`.

### AR-13 — #731's body still promises the base guard and fail-closed on every unresolved word

**Where:** F-19, Problem (line 25) and Build map (line 171), against #731's Acceptance.

#731 says: "P1, the base guard and the Stop hook's docs-only path count those files", and "Any word it cannot resolve
to a plain in-repo file … fails closed". The doc drops the guard (Out of scope), counts a missing path, and skips `~/`
and `/`. D-061 records both changes. The issue still states the old Acceptance, and the slipway rules say an execution
issue embeds the feature doc's Contract and `Verify`.

**Proposed resolution.** Replace #731's Acceptance with this doc's Contract and Verify, at the version that survives
this review.
