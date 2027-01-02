---
prd-ref: D-061
status: draft
---

# F-19 — Instruction imports: a file an instruction file imports is owner-only to the pull request check and the Stop hook

Version: 0.6 (2026-12-07)

The line above is the one a `/review-doc` review quotes. Any edit inside the Contract, Acceptance or Verify
below moves it, in the same commit, bar the sha and date of a `Verified against:` line.

## Problem

**Job:** when an instruction file imports another file with `@path`, I want that file held as the instruction file is,
so an agent cannot change what agents read without the owner's yes.

`process/slipway-rules.md` makes owner-only each `AGENT.md`, `CLAUDE.md` and `CLAUDE.local.md` at any depth, and the
files they import. Two checks decide what is owner-only, and neither reads imports:

- the pull request check (P1, `ci/checks/lib/gate-files.mjs`) treats an imported `.md` file as a plain document;
- the Stop hook's docs-only path (`process/harness/hooks/stop-verify.mjs`, D-059) runs the docs checks for it, not
  `verify:fast`. What the full path adds there: an imported file changed in the session is not marked green by the docs
  checks alone, so the turn's gate is the one a change to `CLAUDE.md` gets.

PR #730 tried a reader inside the Stop hook alone. Its reviews found forms it missed in two rounds running, and the owner
had it removed. Decision: D-061. Issue: #731, part of #379.

## Fit

Reuses:
- `canonical` in `ci/checks/lib/gate-files.mjs` is the fold the callers compare paths in. The reader repeats it as
  `fold`, since gate-files.mjs imports the reader.
- The places P1 reads the `AGENT.md` rows (`changes()` in gate-files.mjs). It also reuses `rowsAt`'s repair rule and the
  `ci/fixtures/` exception P1 makes for feature docs.
- The pin and the git reads of `stop-verify.mjs`'s `docsOnly()`.

Numbers: none shown

New: the reader `ci/checks/lib/instruction-imports.mjs`. The one other `@` reader is in `scripts/skills.test.mjs`, at
the `imports` line of `ownerOnly()`. It reads whole-line `@` words of the root `CLAUDE.md` for one test and stays as it
is. Searched: `@` with `import`, `memory`, `CLAUDE.md` across `ci/`, `process/harness/` and `scripts/`.

## Contract

### The reader

`importsOf({ paths, kindOf, textOf })` in `ci/checks/lib/instruction-imports.mjs` returns the sorted, repo-relative paths
the instruction files import. It is a pure walker. Each caller hands it the tree it reads:

- `paths` is every path the caller knows. The roots are those whose base name, in canonical form (NFKC, lower case), is
  `agent.md`, `claude.md` or `claude.local.md`. A path under `ci/fixtures/` is test data, never a root.
- `kindOf(path)` is one of `file`, `dir`, `link`, `other` or `missing`, for a regular file, a folder, a symlink, anything
  else (a submodule, a socket) and none.
- `textOf(path)` is a file's text. It throws when the file cannot be read.

A root that is not a `file` fails closed. Each file is read once. A cycle ends.

### The grammar

Each `@` word is read by the rules below, and the reader counts every reading rule 2 gives. For each example in the
Acceptance, checked against Claude Code 2.1.322, those readings count more paths than Claude Code imports, never fewer.

1. A word starts at any `@` that follows no ASCII letter or digit, so an email address is no word. Markup before the `@`
   (`**@x**`, `>@x`, `[@x](y)`) and any white space still start one. An `@` after a letter or digit starts one too when
   the text before it, back to white space, already holds an `@` (`ops@corp.io@docs/x.md`). The word runs up to white
   space, with `\ ` as a space inside it. A word longer than 4096 characters fails closed (below). A word in a code span
   or a fenced block counts too. The text is read as written: an HTML comment inside a word is not taken out. A word
   Claude Code joins across an HTML comment is outside the grammar (Known limitations).
2. One word gives these readings:
   - **strict:** the whole word (its `\ ` a space, and as written) and the word cut at its first `#` (an anchor);
   - **loose:** the word cut at each character from `` ` ' " ( ) < > [ ] { } , ; : ! ? * _ \ `` it holds, so a name that
     holds one of them and ends at markup is read whole, and any reading with trailing dots and commas taken off.

   Each reading is also read with white space trimmed from both ends, as Claude Code trims a path, and keeps its kind:
   a `\ ` that runs into markup (`@a.md\ **b**`) ends a cut reading in a space, and its trimmed reading names the file.

   An empty reading is dropped. A reading that holds `*`, as written or as the tree spells it, counts nothing: P1
   compiles each path as a glob, where `*` would hold every file. The cut readings still count.
3. A reading that starts with `~/` or `/` is skipped (a home or absolute path). `@~draft.md` is not skipped.
4. Each other reading resolves two ways, `..` by `..`:
   - against the folder of the file it is in, which is how Claude Code resolves it;
   - against the repository root, as an over-count. This reading is always loose, and is dropped when it leaves the
     root.
5. A resolved path counts, whatever it names. When the path as written names nothing, each path the tree spells the
   same way, folder by folder, in canonical form, counts too. That covers another case and another Unicode form. A
   `file` that a path names is read for its own `@` words, to any depth. A name outside ASCII is a path like any other.

### Fails closed

The reader throws an error that names the file holding the word and the word itself, scrubbed of control and direction
marks. It throws when:

- a reading resolved against its file's folder leaves the repository (`..` above the root);
- a reading against its file's folder steps back out of a `link` or an `other` with `..` (`link/../x.md`). A disk
  resolves that through the link;
- any reading against its file's folder, strict or loose, names a `link` or an `other`, or passes through one on the way.
  Claude Code reads through a link;
- a strict reading against its file's folder names a `dir`;
- a reading against its file's folder that holds `*`, as written or as the tree spells it, reaches anything the tree
  holds, a link or an `other` that stops the walk included;
- a root is not a `file`;
- `textOf` throws for a file the walk reaches;
- a word is longer than 4096 characters. One error names the file, and its other words are still read;
- the walk reads more than 500 imported files. The roots are not counted;
- the walk does more than 4,000,000 units of work: each character of text it scans, of each reading it builds and of
  each path it looks up. Several thousand ordinary imports fit. Text made to slow the reader reaches it within
  seconds.

A loose reading that lands on a folder counts its path and reads nothing, as Claude Code reads no folder. The reading
against the root never fails: Claude Code never resolves against the root.

Each caller reads a throw as "cannot tell":

- **P1 goes red.** A throw at the head always counts. A throw read elsewhere is forgiven only when the pull request
  changes a file the throw names, and its own head reads cleanly: that pull request is the repair, held to its head's
  imports. For a word, the throw names the file that holds it; for a root that is not a file, that root. For a file
  that cannot be read, it names that file and the files that import it. Past the cap, it names every file the walk read
  and the first file past the cap. Past the work limit, it names every file the walk read or queued. A forgiven reading keeps the paths it had counted when it threw, and they count.
- **The Stop hook takes the full `verify:fast` path.**

### The callers

- **P1** (`changes()` in gate-files.mjs) runs the reader at the head, the base commit given and the commit checked out.
  Each tree is read through `git ls-tree -r` and `git show`. In CI the commit checked out is GitHub's merge, so it holds
  the base branch's tip and its imports. Every path goes into `globs`. `gateMatcher` then holds an imported `.md` file as
  it holds `CLAUDE.md`, and `gateListed` lists it under `gate`. A pull request that creates a file the base imports is
  held.
- **The Stop hook** (`docsOnly()` in stop-verify.mjs) runs the reader on one tree, the pinned base's, read through git.
  The working tree adds these:
  - each ignored `CLAUDE.local.md` is a root. An untracked one that is not ignored is a changed gate path already.
  - a path the pin lacks is looked up on disk with `lstat`, folder by folder, through the reader. It reads as a link, a
    folder, a file, `other` or missing, and its text is read from disk when it is a regular file of at most 1 MiB.
    Anything else throws.

  A changed path whose canonical form is an imported path makes `docsOnly()` return null, and the full path runs.

Verified against: 0e7484ef 2026-12-06. Re-read: `changes()`, `gateMatcher`, `namedDocs` and `rowsAt` in gate-files.mjs,
and `docsOnly()` in stop-verify.mjs. base-guard.sh still skips every `.md` glob in its `list()`.

## Seams

none: it changes which files two existing checks hold; no person, channel or promise is added.

## Threat model

It defends the owner-only rule against an agent, or a pull request, that changes a file agents read as instructions
without the owner's yes. It does this by reaching that file through an import. The text it parses is the repository's
own. The reader counts every reading rule 2 of the grammar gives, and fails closed where the grammar says. For each
example in the Acceptance, hostile or not, it counts no fewer paths than Claude Code 2.1.322 imports. A path Claude Code
imports that no written reading gives is a known limitation, counted on #658 as one class. The Known limitations below
name where it can count fewer, among them a forgiven reading that stopped at the cap, the work limit or a file it
cannot read. No word reaches a command:
the paths are looked up in the tree the caller gives, and P1 compiles them as globs with no `*`.

It does not defend files outside the repository, or the hooks themselves (the base guard, below).

## Known limitations

- An import by a home (`~/`) or absolute path is not followed, even when it leads back into the repository.
- The base guard and the harness's edit prompts count no imported file. The guard skips a rule that ends in
  `.md`, `CLAUDE.md` included, and counts a document under another listed folder. The edit prompts are fixed paths.
- Files under `.claude/` (commands, rules, skills) are owner-only, but what they import is not counted. This reopens
  when Claude Code is shown to load `@` imports from one of them without anyone invoking it.
- It counts more than Claude Code imports: a code span, a root-relative reading, a loose reading. An over-count holds a
  file the owner did not mean, and the owner's yes clears it.
- The grammar is checked against the behaviour of Claude Code 2.1.322, as the reviews of #736 found it. No test pins a
  version, and a later version may read a form the grammar does not list. Such a form counts fewer,
  as one class counted on #658, until the grammar lists it.
- A word is read as written. Claude Code takes the comments out of an HTML block before it reads a word there. The
  reader does not count the word Claude Code joins. It counts only the text before the first comment.
- A project whose `CLAUDE.md` is a link (a documented setup links it to `AGENTS.md`) fails the pull request check on
  every pull request until `CLAUDE.md` is a regular file that imports the target with an `@` line. The error says so.
  Whether `AGENTS.md` and `.claude/rules/` are owner-only roots is #735.
- Instruction files under `ci/fixtures/`, written exactly so, are no roots: test data, never a folder an agent is sent
  to work in.
- The Stop hook roots the working tree's ignored `CLAUDE.local.md` files only, not an ignored `CLAUDE.md` or `AGENT.md`.
- A loose reading that leaves the repository with `..` fails closed, as a strict one does.
- A forgiven reading that stopped at the cap, at the work limit or at a file it cannot read keeps what it counted
  before it. The imports of the files past the cap, and of the unreadable file, are not counted. Each such repair
  changes a file the reader holds, so it is held anyway.
- A repair that cuts the chain above a failing file (drops the import of a file that imports it) changes no file the
  error names, so it is not forgiven; it also changes an instruction file or an imported file, so it is held anyway.

## Acceptance

```
Given a root CLAUDE.md with `@docs/a.md` and docs/a.md with `@b.md`
When  importsOf reads that tree
Then  it returns docs/a.md, docs/b.md and b.md

Given `**@a.md**`, `>@b.md`, `[@c.md](d)` and `me@x.md`
When  importsOf reads them
Then  a.md, b.md and c.md count and x.md does not

Given `**@docs/rules(v2).md**`, `- @x.md\ ` (an escaped space ending a list item) and `ops@corp.io@docs/b.md`
When  importsOf reads them
Then  docs/rules(v2).md, x.md and docs/b.md count

Given `Read @docs/rules.md\ **first**` and `@docs/rules.md\ <!-- owner -->`
When  importsOf reads each
Then  docs/rules.md counts

Given `@a.md#part`, `@my\ file.md`, `@a.md\n` and `@docs/*.md`
When  importsOf reads them
Then  a.md, `my file.md` and docs count, and no path holds `*`

Given `@~/notes.md` and `@/etc/x.md`
When  importsOf reads them
Then  neither adds a path, and `@~draft.md` adds ~draft.md

Given an import of a file nobody has
When  importsOf reads it
Then  that path counts

Given `see @docs,`, `@ci` in sub/CLAUDE.md, `@José` and `@lib` in a code span, where docs, ci and lib are folders
When  importsOf reads them
Then  it does not throw

Given `@docs` or `@docs#part` where docs is a folder, `@../x.md` at the root, an import through a linked folder,
      a linked or submodule import, a link named only in bold (`**@l.md**`), `@link/../x.md`, `@rules*.md` where the
      tree holds rules*.md, `@li*nk/x.md` where li*nk is a link, a word of 4097 characters, a root AGENT.md that is a link, or an imported file that cannot
      be read
When  importsOf reads each
Then  it throws, naming the file and the word

Given `@Docs/A.md` where the tree holds docs/a.md, and `@café.md` (NFC) where the tree holds café.md (NFD)
When  importsOf reads each
Then  the tree's spelling counts and is read

Given 500 imported files, then 501
When  importsOf reads each
Then  the first returns, the second throws

Given 3000 ordinary imports, 2000 words of 3000 characters each, and a megabyte of short runs of `@`
When  importsOf reads each
Then  the first returns all 3000 and the others throw, each within ten seconds

Given an AGENT.md under ci/fixtures/
When  importsOf reads the tree
Then  it is no root

Given a pull request that changes docs/a.md, which the base's CLAUDE.md imports
When  gate-files.mjs runs on it
Then  docs/a.md is listed under `gate`, and P1 asks for its Gate changes line

Given a pull request that drops CLAUDE.md's import of docs/a.md and edits docs/a.md, or creates a file the base imports
When  gate-files.mjs runs on it
Then  that file is listed under `gate`

Given a base whose imported docs/rules.md imports `@../../outside.md`
When  gate-files.mjs runs on a pull request that leaves it, or one checked out on that commit
Then  it throws, naming docs/rules.md; the pull request that edits docs/rules.md to drop the word passes

Given a session whose only change is docs/a.md, which the pin's CLAUDE.md imports, or a file docs/a.md imports
When  the Stop hook runs
Then  it runs verify:fast, not the docs checks

Given the pin's CLAUDE.md imports through a link, plainly or in bold, or imports `@../x.md`
When  the Stop hook runs on a markdown-only change
Then  it runs verify:fast

Given an ignored CLAUDE.local.md that imports an ignored, disk-only file, which imports docs/deep.md
When  the Stop hook runs on a change to docs/deep.md
Then  it runs verify:fast; with that disk-only file a link, verify:fast too
```

## Verify

```
node scripts/instruction-imports.test.mjs
node scripts/gate-files.test.mjs
node scripts/stop-verify-docs.test.mjs
pnpm meta
pnpm verify
```

## Build map

1. #731: the reader, P1 and the Stop hook, with their tests, in one PR. `pnpm meta` (package.json `scripts`, owner-only)
   runs the new `scripts/instruction-imports.test.mjs`, and the PR names it under `## Gate changes`.

## Out of scope

- The base guard, and a PreToolUse ask for edits to imported files. That ask is offered only, not filed.
- #734: a fetch alone holds the hooks.

## Open questions

none

## Changes

- 2026-12-06 · MODIFIED · 0.2 after the 0.1 review. A word starts at any `@` after no ASCII letter or digit; only `~/`
  is home. Strict and loose readings: only a strict one fails closed on a folder or a link. A name outside ASCII counts.
  A spelling the tree holds is read. `ci/fixtures/` holds no roots. The cap counts imported files. P1 reads no separate
  tip, and its repair rule is stated. The Stop hook's tree is stated. The `.claude/` limitation is added. D-061's
  fail-closed bullet is reworded to match (the owner's yes) · #731
- 2026-12-06 · MODIFIED · 0.3 after the 0.2 review (AR-6, the owner's pick of one narrow review): the repair rule says
  which files each throw names, and that a forgiven reading keeps what it counted. D-061 gains the matching bullet (the
  owner's yes). Also since the 0.2 review: the Threat model states "never fewer" as a goal with named exceptions, and
  Known limitations gains five lines (#735). After the 0.3 review: the walk goes on past an error and throws every error
  at the end, so a forgiven reading keeps all it counted and an unreadable file names every importer; D-061 says "a link
  or not a regular file" (the owner's yes) · #731
- 2026-12-06 · MODIFIED · 0.4 after the round-1 reviews of #736 (the owner's pick of one more narrow review, and of
  failing on a link at any reading). A link or an `other` fails closed at any reading from its file's folder. So
  does a `..` that steps back out of one. This amends D3 of the 0.1 review for links; folders stay as they were. A word is
  cut at every mark, `_` added; HTML comments are read through; an `@` glued to an address that holds an `@` starts a
  word; a word over 4096 characters, a `*` name the tree holds and a work limit fail closed. The Threat model and Known
  limitations name the partial count a forgiven cap or unreadable file keeps. D-061's fail-closed and repair bullets
  match (the owner's yes) · #731
- 2026-12-06 · MODIFIED · 0.5 after the 0.4 review and the verify round of #736 (the owner's pick: narrow the promise).
  The reader counts the forms its grammar lists, checked against Claude Code 2.1.322. A form outside it is one class
  counted on #658. A word is trimmed as Claude Code trims a path. HTML comments are no longer taken out; a word joined
  across one is a known limitation. A path with `*` fails closed on anything the tree holds on its way. All work is
  charged to one limit. A long word no longer stops its file. The fixture folder is matched as written · #731
- 2026-12-07 · MODIFIED · 0.6 after round 3 of #736 (the owner's pick: one last round, and restate the promise). Every
  reading is also read trimmed, a cut reading too, so a `\ ` that runs into markup names the file. The Threat model
  promises every reading rule 2 gives, and no fewer paths than Claude Code 2.1.322 for the Acceptance's examples; a path
  no written reading gives is the class on #658. The HTML comment limitation says what is counted. Past the cap, the
  error names the files read and the first past it. D-061 matches (the owner's yes) · #731
