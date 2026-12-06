# Adversarial review — F-19 instruction imports 0.2

Reviewed: dev/features/instruction-imports.md @ 87cd8923
Version line: Version: 0.2 (2026-12-06)
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.1.md
Review date: 2026-12-06
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

How this was read. Every file was read at 87cd8923e346c8da273d58748b44856c23afcec4 with `git show <sha>:<path> --`, and
every search was `git grep -F` at that sha. The doc's code claims were checked against
`ci/checks/lib/instruction-imports.mjs`, `changes()` in `ci/checks/lib/gate-files.mjs`, `importedAt()` and `docsOnly()` in
`process/harness/hooks/stop-verify.mjs`, and the three test files the Verify block names. Read beside it: D-061 and
D-059 in `decisions.md`, the 0.1 review, and #731's body. To test the reader, a copy of `instruction-imports.mjs` taken
from the sha ran in a scratch folder outside the repository, on small trees held in memory and on the reviewed commit's
own tree. Claude Code's memory page (https://code.claude.com/docs/en/memory), read on 2026-12-06, was checked for the
third-party claims. This is the last review of this doc under the review-loop cap, so each finding says whether it must
change the doc before build or can ride the build.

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
| AR-1 | An `@` inside an earlier word starts no word, against grammar rule 1, so the reader counts fewer | S1 | owner | build | |
| AR-2 | A tree spelling is tried only when a whole segment is missing, against grammar rule 5 | S2 | owner | build | |
| AR-3 | A `CLAUDE.md` under `ci/fixtures/` is no root, though Claude Code loads it and its imports | S2 | owner | — | |
| AR-4 | Claude Code documents two more instruction sources with `@` imports: `AGENTS.md` and `.claude/rules/` | S2 | owner | — | |
| AR-5 | The Threat model states "never count fewer" as fact; the doc's own limits and AR-1 to AR-4 refute it | S2 | owner | build | |
| AR-6 | P1's repair keys on the file an error names, which is the file holding the word only for some throws | S2 | owner | build | |
| AR-7 | Two Contract clauses have no Acceptance block that can fail | S2 | owner | — | |
| AR-8 | The loose cut misses markdown marks a markdown-aware parser ends a word at | S2 | owner | — | |
| AR-9 | The Stop hook roots only ignored `CLAUDE.local.md`; the Problem's benefit is circular | S3 | owner | — | |
| AR-10 | A loose reading that leaves the repository still fails closed | S3 | owner | — | |
| AR-11 | #731's body still states the 0.1 Acceptance | S3 | owner | — | |
| AR-12 | D-061 and F-19 differ on the `.claude/` limitation, the fixture roots and the repair | S3 | owner | — | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

Must change the doc before build: AR-1, AR-2, AR-5 and AR-6. Each is a place where the code and the Contract disagree,
or a stated fact the doc refutes itself. Each needs one sentence or one Acceptance block. AR-1, AR-2 and AR-6 also need a
code change. The rest can ride the build.

## The 0.1 findings

| 0.1 | Answered in 0.2? |
|---|---|
| AR-1 link root | Yes. A root that is not a `file` fails closed, and `ci/fixtures/` holds no roots (blocks 7 and 10). The fixture rule opens AR-3. |
| AR-2 grammar evidence | In part. The grammar is wider, and Known limitations says it was not probed. The Threat model still states "never fewer" as fact (AR-5). No probe is recorded. |
| AR-3 case | In rule 5, but the code tries a tree spelling only for a segment that is wholly missing (AR-2). |
| AR-4 one block per form | Mostly. The forms now have blocks, and tests reach each. Rule 1's overlap form has none (AR-1). |
| AR-5 P1 readings and repair | In part. The repair is stated. The tip is read through the merge, and no block counts a tip-only import (AR-7). The repair's condition fails for throws with no word (AR-6). |
| AR-6 false reds | Yes, by the strict and loose split and by counting non-ASCII names. One loose case still throws (AR-10). |
| AR-7 cap | Yes. Roots are not counted, and each file is read once. |
| AR-8 Stop hook tree | Mostly. The tree is stated, with blocks for an ignored root and a disk-only chain. The benefit stays circular (AR-9). |
| AR-9 other instruction files | As a limitation for `.claude/`. Claude Code's page shows its reopen condition is half met, and names `AGENTS.md` (AR-4). |
| AR-10 Fit | Yes. The test in `scripts/skills.test.mjs` is cited at line 1035. |
| AR-11 globs | Yes. A reading with `*` is dropped, and `globToRegExp` escapes every other mark. |
| AR-12 package script | Yes. `package.json`'s `meta` runs `scripts/instruction-imports.test.mjs` at the sha. |
| AR-13 #731's body | No. The issue was last edited on 2026-12-05 (AR-11). |

## Findings

### AR-1 — An `@` inside an earlier word starts no word, against grammar rule 1, so the reader counts fewer

**Where:** F-19, Contract → The grammar, rule 1, lines 63–65 at 87cd8923; Acceptance block 2, lines 154–156.

Rule 1 says "A word starts at any `@` that follows no ASCII letter or digit". The code does not do that.
`WORD` (`instruction-imports.mjs` line 32) is read with `matchAll` (line 141). Its matches do not overlap, so an `@` inside
a word already matched starts no word. Run at the sha:

- `**@a.md**@b.md` returns only `a.md`.
- `[@a.md](@b.md)` returns `a.md` and `a.md](@b.md)`.
- `@a.md,@b.md` returns `a.md` and `a.md,@b.md`.

`b.md` never counts, and neither does anything `b.md` imports. Claude Code's memory page says import parsing skips code
spans and fenced blocks, so it parses markdown before it reads words. A parser that splits `**@a.md**` from the text after
it hands Claude Code `@b.md` at the start of a text run. The reader then counts fewer than Claude Code. The Threat model
says that cannot happen, and the doc's own rule says the word starts there. Block 2 tests `[@c.md](d)`, whose second
part holds no `@`, so it passes on today's code. This is raised to S1 because it breaks the doc's stated principle in the
direction the principle forbids.

**Proposed resolution.** Keep rule 1 and fix the code: start a word at every `@` index that follows no ASCII letter or
digit, including one inside an earlier word. Add a block: `**@a.md**@b.md` and `[@a.md](@b.md)` each count `b.md`.

### AR-2 — A tree spelling is tried only when a whole segment is missing, against grammar rule 5

**Where:** F-19, Contract → The grammar, rule 5, lines 78–80; Acceptance block 8, lines 179–181.

Rule 5 says "When the path as written names nothing, each path the tree spells the same way, folder by folder, in
canonical form, counts too." The code's `spellings()` (`instruction-imports.mjs` lines 86–97) keeps the segment as written
whenever that segment exists, and looks for other spellings only when it is missing. Run at the sha, on a tree holding
`docs/b.md` and `Docs/a.md`, with `CLAUDE.md` importing `@docs/a.md` and `Docs/a.md` importing `@secret.md`:
the result is `docs/a.md` alone. `Docs/a.md` is neither counted nor read, so `Docs/secret.md` and `secret.md` are lost.
On a case-insensitive disk, git checks both folders out as one, and Claude Code opens `Docs/a.md`'s text as `docs/a.md`.
The same happens when the segment as written is a file. The tree needs two spellings of one folder, which is rare, but
the code and the Contract disagree, and in the direction of fewer.

**Proposed resolution.** Make `spellings()` follow every spelling the tree holds at each segment, the one as written
included, as rule 5 says. Add the case above to block 8.

### AR-3 — A `CLAUDE.md` under `ci/fixtures/` is no root, though Claude Code loads it and its imports

**Where:** F-19, Contract → The reader, lines 51–52; Acceptance block 10, lines 187–189; Fit, lines 34–35.

"A path under `ci/fixtures/` is test data, never a root." Claude Code's memory page says it loads a subdirectory's
`CLAUDE.md` and `CLAUDE.local.md` once Claude reads, writes or edits a file in that folder, and that the files they import
load with them. An agent working on a fixture loads the fixture's `CLAUDE.md`. Its `@../../../docs/x.md` then reaches
`docs/x.md`, and the reader counts nothing (run at the sha: an empty list). Adding such an import needs a change under
`ci/**`, which is owner-only, so the owner sees it once. After that, every change to `docs/x.md` passes as plain markdown.
The exemption was made for one link `AGENT.md` fixture. Claude Code does not read `AGENT.md` at all. `scripts/fixtures/`
holds eight `AGENT.md` roots, which the reader does count, so the rule is by folder, not by what Claude Code reads.

**Proposed resolution.** Skip only `AGENT.md` under `ci/fixtures/`, and keep `CLAUDE.md` and `CLAUDE.local.md` there as
roots. Or keep the rule and list it under Known limitations. Can ride the build, carried by AR-5.

### AR-4 — Claude Code documents two more instruction sources with `@` imports: `AGENTS.md` and `.claude/rules/`

**Where:** F-19, Contract → The reader, lines 51–52; Known limitations, lines 140–141 and 144–145.

The doc says its grammar is read from Claude Code's documented behaviour. The memory page, read 2026-12-06, documents
more than the three root names:

- **`AGENTS.md`.** Claude Code reads it and expands its `@path` imports. By default it reads a repository's `AGENTS.md`
  only when no `CLAUDE.md` is found. A user setting, `claude-md-and-agents-md`, reads both. A subdirectory's `AGENTS.md`
  is read when that folder has no `CLAUDE.md` files. `agents.md` is no root, so its imports are never counted.
  `process/slipway-rules.md` does not name `AGENTS.md` as owner-only either. That part is outside F-19.
- **`.claude/rules/`.** Rules with no `paths` field load at launch, as `.claude/CLAUDE.md` does. The Known limitation
  reopens "when Claude Code is shown to load `@` imports from one of them without anyone invoking it". The page shows the
  "without anyone invoking it" half is true today. It does not say whether `@` is expanded in a rule. No one owns the probe
  that would settle it, and no status line watches for it.
- **A linked `CLAUDE.md`.** The page offers `ln -s AGENTS.md CLAUDE.md` as a setup. Under F-19, a root that is a link fails
  closed. A project that follows that advice gets a red P1 on every pull request until it replaces the link. Known
  limitations does not say so.

**Proposed resolution.** Add `agents.md` to the root names, an over-count the doc already accepts. Either count
`.claude/rules/**/*.md` as roots too, or record the probe in `Verified against:` form, with the Claude Code version.
List the linked-root cost under Known limitations. File the `AGENTS.md` owner-only question for the rules apart from
F-19. Can ride the build, carried by AR-5.

### AR-5 — The Threat model states "never count fewer" as fact; the doc's own limits and AR-1 to AR-4 refute it

**Where:** F-19, Threat model, lines 129–131; Contract → The grammar, line 61; Known limitations, lines 144–145.

The Threat model says "A hostile word can make the reader count more files or fail closed, never count fewer." The
grammar's lead says the same. Known limitations then says the grammar was not probed against a Claude Code version, so a
form Claude Code reads may be missed. Both cannot be true. AR-1 and AR-2 show fewer in today's code, AR-3 by design, and
AR-4 by root names. A reader of the Threat model would believe a guarantee the doc does not hold.

**Proposed resolution.** Restate it as a goal with named exceptions: "Each rule above adds readings and never removes
one. It counts fewer than Claude Code only where Known limitations says so." Add lines for AR-3 and AR-4 to Known
limitations, whichever way the owner resolves them. Must change before build: one sentence and the limitation lines.

### AR-6 — P1's repair keys on the file an error names, which is the file holding the word only for some throws

**Where:** F-19, Contract → Fails closed, lines 84–101; Acceptance block 13, lines 199–201.

The Contract says the reader's error "names the file holding the word and the word itself". It says a throw read
elsewhere than the head "is forgiven only when the pull request changes the file that holds the word". The code forgives
when `files.includes(e.file)` (`gate-files.mjs` line 297). `e.file` is set by each throw (`instruction-imports.mjs`):

- a word that leaves the repository, or a strict link or folder: the file holding the word, as the Contract says;
- a root that is not a `file` (line 133): the root itself, and there is no word;
- `textOf` throws (line 138): the unreadable file, not the file that imports it, and there is no word;
- the cap (line 132): whichever file sits 501st in the walk's queue, and there is no word.

So, for a base over the cap, a pull request that cuts imports in the right place stays red. It is forgiven only if it
happens to change one arbitrary file. For an unreadable file, a pull request that drops its import is not forgiven, but
one that replaces the file is. The forgiven reading also returns no paths at all. A repair pull request is held only to
its head's imports, so other files the base imported, and the repair unhooks, are not listed under `gate`. Block 12
promises they are. The Contract's wording only fits the first bullet. Block 13 tests only that bullet.

**Proposed resolution.** Say, for each throw, which file it names and what repairs it. One position: for the cap, any
pull request whose head reads cleanly and that changes an instruction or imported file is the repair. For an unreadable
file, so is a change to the file that imports it. Keep the base's paths that did read, so a repair lists what it unhooks.
Must change before build: the code and the Contract disagree.

### AR-7 — Two Contract clauses have no Acceptance block that can fail

**Where:** F-19, Contract → The callers, lines 105–117; Acceptance, lines 191–213.

- **The merge reading.** "In CI the commit checked out is GitHub's merge, so it holds the base branch's tip and its
  imports." The only test of `importsAt('HEAD', ...)` (`scripts/gate-files.test.mjs` lines 580–584) checks that it throws.
  No block, and no test, counts an import only the tip holds. A build that read the checked-out commit only for its throws
  would pass every block. The 0.1 review asked for a tip block.
- **The Stop hook's canonical form.** "A changed path whose canonical form is an imported path" has no block where the
  two spellings differ, for example `Docs/A.md` changed while the pin imports `docs/a.md`.

**Proposed resolution.** Add two blocks. A pull request opened before the base imported `docs/a.md`, checked out as its
merge, lists `docs/a.md` under `gate`. A session that changes `Docs/A.md`, where the pin imports `docs/a.md`, runs
`verify:fast`. Can ride the build, but these are the cheapest of the gaps.

### AR-8 — The loose cut misses markdown marks a markdown-aware parser ends a word at

**Where:** F-19, Contract → The grammar, rule 2, lines 66–72.

The cut set is `` ` ' " ( ) < > [ ] { } , ; : ! ? * \ ``. It lacks `|`, `~`, `&` and others. Run at the sha:
`|@a.md|x|` gives only `a.md|x|`, and `@a.md~~x~~` gives only `a.md~~x~~`. If Claude Code parses markdown first (see
AR-1), a table cell or a strikethrough ends the text run at `a.md`, and Claude Code imports a file the reader never makes
a candidate. A cut set written as a list will always trail the next markdown mark.

**Proposed resolution.** Make the loose readings a superset by construction: add a reading at each ASCII punctuation
mark other than `. _ - / #`. Each is loose, so a folder or link it lands on costs nothing. Can ride the build, as the
Known limitation already names unprobed forms.

### AR-9 — The Stop hook roots only ignored `CLAUDE.local.md`; the Problem's benefit is circular

**Where:** F-19, Contract → The callers, Stop hook, lines 110–117; Problem, lines 22–24.

`importedAt()` adds as roots only ignored files that match `**/CLAUDE.local.md` (`stop-verify.mjs` line 127). An ignored
`CLAUDE.md` in a subfolder, a build output or a scratch folder, is one Claude Code loads on demand. It is no root, and the
Contract does not say why. The Problem names the full path's benefit as "the turn's gate is the one a change to
`CLAUDE.md` gets". That says which gate runs, not what it catches for an imported markdown file that `pnpm meta` and the
prose check miss. The 0.1 review asked for that.

**Proposed resolution.** Root every ignored file whose base name is a root name, or say why only `CLAUDE.local.md`.
Name one thing `verify:fast` catches for an imported file, or say the full path is held for consistency alone. Can ride
the build.

### AR-10 — A loose reading that leaves the repository still fails closed

**Where:** F-19, Contract → The grammar, rule 4, lines 74–77; Fails closed, line 87.

The 0.2 split says only a strict reading fails closed on a folder or a link, and a root-relative reading that leaves the
root is dropped. A reading against the file's own folder that leaves the repository throws whatever its kind. Run at the
sha, root prose `go up (@..) now` throws, from the loose cut `..`. Claude Code never makes that reading.

**Proposed resolution.** Fail closed on `..` only for a strict reading, and drop a loose one that leaves, as the root
reading is dropped. Can ride the build.

### AR-11 — #731's body still states the 0.1 Acceptance

**Where:** F-19, Problem, line 27; Build map, lines 228–229; against #731's body.

The 0.1 review's AR-13 is unanswered. #731, last edited 2026-12-05, still says that P1, the base guard and the Stop
hook's docs-only path count imported files. It also says any word the reader cannot resolve fails closed. F-19 0.2 leaves
the guard out, counts a missing file, skips `~/` and `/`, and fails closed only on strict readings. The slipway rules say
an execution issue embeds the feature doc's Contract and `Verify`.

**Proposed resolution.** Replace #731's Acceptance with this doc's Contract and Verify, at the version that ships, before
the pull request that closes #731 merges. Can ride the build.

### AR-12 — D-061 and F-19 differ on the `.claude/` limitation, the fixture roots and the repair

**Where:** F-19, Changes, lines 242–246; Contract, lines 51–52 and 96–100; against D-061 in `decisions.md`.

The Changes line says "The `.claude/` limitation is added (D-061 reworded, the owner's yes)". D-061 at the sha has no
`.claude/` limitation, no word on `ci/fixtures/` roots, and no repair rule. Its fail-closed bullet names no `other` and no
path through a link. The rewording was its fail-closed bullet only. A reader of D-061 alone gets a narrower decision than
F-19 builds.

**Proposed resolution.** Add the fixture rule, the repair and the `.claude/` limitation to D-061, with the owner's yes.
Or make the Changes line say only the fail-closed bullet was reworded. Can ride the build.
