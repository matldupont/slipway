---
prd-ref: D-061
status: draft
---

# F-19 — Instruction imports: a file an instruction file imports is owner-only to the pull request check and the Stop hook

Version: 0.1 (2026-12-06)

The line above is the one a `/review-doc` review quotes. Any edit inside the Contract, Acceptance or Verify
below moves it, in the same commit, bar the sha and date of a `Verified against:` line.

## Problem

**Job:** when an instruction file imports another file with `@path`, I want that file held as the instruction file is,
so an agent cannot change what agents read without the owner's yes.

`process/slipway-rules.md` makes owner-only each `AGENT.md`, `CLAUDE.md` and `CLAUDE.local.md` at any depth, and the
files they import. Two checks decide what is owner-only, and neither reads imports:

- the pull request check (P1, `ci/checks/lib/gate-files.mjs`) treats an imported `.md` file as a plain document;
- the Stop hook's docs-only path (`process/harness/hooks/stop-verify.mjs`, D-059) runs the docs checks for it.

PR #730 tried a reader inside the Stop hook alone. Its reviews found forms it missed in two rounds running, and the owner
had it removed. Decision: D-061. Issue: #731, part of #379.

## Fit

Reuses:
- `canonical` from `ci/checks/lib/gate-files.mjs`, to compare names as a case-insensitive disk opens them.
- The three places P1 reads the `AGENT.md` rows (`changes()` in gate-files.mjs): the base commit, the checkout and the
  base branch's tip. It also reuses `rowsAt`'s repair rule.
- The pin and the git reads of `stop-verify.mjs`'s `docsOnly()`.

Numbers: none shown

New: the reader `ci/checks/lib/instruction-imports.mjs`. Nothing in the repository reads `@` imports (searched: `@`
with `import`, `memory`, `CLAUDE.md` across `ci/` and `process/harness/`).

## Contract

### The reader

`importsOf({ paths, kindOf, textOf })` in `ci/checks/lib/instruction-imports.mjs` returns the sorted, repo-relative paths
the instruction files import. It is a pure walker. Each caller hands it the tree it reads:

- `paths`: every path the caller knows. The roots are those whose base name, in `canonical` form, is `agent.md`,
  `claude.md` or `claude.local.md`.
- `kindOf(path)` is one of `file`, `dir`, `link`, `other` or `missing`, for a regular file, a folder, a symlink, anything
  else (a submodule, a socket) and none.
- `textOf(path)` is a file's text. It throws when the file cannot be read.

### The grammar

Each `@` word is read as Claude Code reads it, and counted generously. The rule is "more paths than Claude Code imports,
never fewer".

1. A word is an `@` at the start of a line or after white space. The word is the run of characters that follows, up to
   white space, where `\ ` is a space inside the word. A word in a code span or a fenced block counts too.
2. One word gives up to three candidates:
   - the whole word;
   - the word cut at its first `#` (an anchor);
   - the word cut at its first character from `` ` ' " ( ) < > [ ] { } , ; : ! ? * ``.

   An empty candidate is dropped.
3. A candidate that starts with `~` or `/` is skipped (a home or absolute path).
4. Every other candidate is resolved two ways:
   - against the folder of the file it is in, which is how Claude Code resolves it;
   - against the repository root, as an over-count. This reading is dropped when it leaves the root.
5. A resolved path counts. A `file` is read for its own `@` words, to any depth. A `missing` path counts and is not read.

### Fails closed

The reader throws, with a message that names the file and the word, when:

- a candidate resolved against its file's folder leaves the repository (`..` above the root);
- any folder on a resolved path is a `link` or `other`, or the path itself is a `link`, `other` or `dir`;
- a candidate holds a character outside printable ASCII;
- `textOf` throws for a file the walk reaches;
- the walk reaches more than 500 files.

Each caller reads a throw as "cannot tell":

- **P1 goes red.** As for an unreadable `AGENT.md` row, the pull request that fixes the import is held to its own head,
  plus the instruction files it changes.
- **The Stop hook takes the full `verify:fast` path.**

### The callers

- **P1** (`changes()` in gate-files.mjs) runs the reader at four places, each read through `git ls-tree` and `git show`:
  - the base commit given;
  - the head;
  - the commit checked out;
  - the base branch's tip, when the commit checked out is GitHub's merge.

  It adds every path to `globs`, so `gateMatcher` holds an imported `.md` file as it holds `CLAUDE.md`, and
  `gateListed` lists it under `gate`.
- **The Stop hook** (`docsOnly()` in stop-verify.mjs) runs the reader at the pinned base. It adds the working tree's
  ignored `CLAUDE.local.md` files: their text is read from disk, and a path missing at the pin is looked up on disk with
  `lstat` on every folder of the path. When a changed path, in `canonical` form, is an imported path, `docsOnly()`
  returns null and the full path runs.

Verified against: a9aba30 2026-12-06. Re-read: `changes()`, `gateMatcher` and `namedDocs` in gate-files.mjs, and
`docsOnly()` in stop-verify.mjs. Neither reads imports. base-guard.sh skips every `.md` glob (its `list()`).

## Seams

none: it changes which files two existing checks hold; no person, channel or promise is added.

## Threat model

It defends the owner-only rule against an agent, or a pull request, that changes a file agents read as instructions
without the owner's yes. It does this by reaching that file through an import. The text it parses is the repository's
own. A hostile word can make the reader count more files or fail closed, never count fewer. No word reaches a command:
paths are compared, never passed to git as pathspecs.

It does not defend files outside the repository, or the hooks themselves (the base guard, below).

## Known limitations

- An import by a home (`~/`) or absolute path is not followed, even when it leads back into the repository.
- The base guard and the harness's edit prompts count no imported file. The guard counts no prose, `CLAUDE.md`
  included, and the edit prompts are fixed paths.
- It counts more than Claude Code imports (a code span, a root-relative reading, a word cut at punctuation). An
  over-count holds a file the owner did not mean, and the owner's yes clears it.

## Acceptance

```
Given a root CLAUDE.md with `@docs/a.md` and docs/a.md with `@b.md`
When  importsOf reads that tree
Then  it returns docs/a.md, docs/b.md and b.md

Given an instruction file with `@../x.md` at the root, a link on an imported path, a name outside ASCII, or 501 files
When  importsOf reads it
Then  it throws, naming the file and the word

Given `@~/notes.md` or `@/etc/x.md`
When  importsOf reads it
Then  that word adds no path and does not throw

Given a pull request that changes docs/a.md, which the base's CLAUDE.md imports
When  gate-files.mjs runs on it
Then  docs/a.md is listed under `gate`

Given a base whose CLAUDE.md imports `@../x.md`
When  gate-files.mjs runs on a pull request that leaves it as it is
Then  it exits non-zero, naming CLAUDE.md

Given a session whose only change is docs/a.md, which the pin's CLAUDE.md imports
When  the Stop hook runs
Then  it runs verify:fast, not the docs checks

Given a session whose pin's CLAUDE.md imports through a link
When  the Stop hook runs on a markdown-only change
Then  it runs verify:fast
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

1. #731: the reader, P1 and the Stop hook, with their tests (one PR).

## Out of scope

- The base guard and a PreToolUse ask for edits to imported files. Offered only, not filed.
- #734: a fetch alone holds the hooks.

## Open questions

none

## Changes
