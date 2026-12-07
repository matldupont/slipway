# Adversarial review — F-19 instruction imports 0.6

Reviewed: dev/features/instruction-imports.md @ 1d1c8f13
Version line: Version: 0.6 (2026-12-07)
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.1.md
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.2.md
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.3.md
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.4.md
Supersedes: docs/reviews/2026-12-07-instruction-imports-0.5.md
Review date: 2026-12-07
Status: for argument — nothing here is a decision until the owners resolve it
Source: round 4 of the cold review of PR #736, not `/review-doc`. Scope: the 0.5 → 0.6 delta of F-19 and D-061 only, `git diff 6bc3a67d 1d1c8f13 -- dev/features/instruction-imports.md decisions.md`.

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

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
| AR-1 | Rule 2 says each reading is also read trimmed, and the Threat model promises every reading rule 2 gives. A reading with its trailing dots taken off is never trimmed, so `@docs/rules.md\ .` does not count `docs/rules.md` | S2 | owner | | |
| AR-2 | The HTML comment limitation says the reader "counts only the text before the first comment". It also counts the word as written, which can run on past the comment | S3 | owner | | |
| AR-3 | "No fewer paths than Claude Code 2.1.322" for each Acceptance example: for `@~/notes.md` and `@/etc/x.md` the Acceptance says no path is added, and Claude Code imports both | S3 | owner | | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — A reading with its dots taken off is not trimmed

**Where:** F-19, Contract → The grammar, rule 2, lines 75–76. Also the Threat model, lines 149–150, and Changes, the 0.6 line, lines 317–318. All three changed in 0.6.

Rule 2 reads: "Each reading is also read with white space trimmed from both ends, as Claude Code trims a path, and keeps its kind". The Threat model reads: "The reader counts every reading rule 2 of the grammar gives". The 0.6 Changes line reads: "Every reading is also read trimmed, a cut reading too".

The code trims first and takes trailing dots and commas off last (`ci/checks/lib/instruction-imports.mjs`, the trims at lines 87–95, `trimDots` at line 96). A reading that ends in white space once its dots are off is never trimmed. Run at 1d1c8f13, with docs/rules.md holding `@deep.md`:

| Root `CLAUDE.md` | Rule 2 gives, among others | The reader counts |
|---|---|---|
| `See @docs/rules.md\ .` | `docs/rules.md .`, then `docs/rules.md ` (dots off), then `docs/rules.md` (trimmed) | `docs/rules.md `, `docs/rules.md .`, `docs/rules.md\ `, `docs/rules.md\ .` |
| `**@docs/rules.md\ .**` | `docs/rules.md .` (cut at the first `*`), then the same two | `docs/rules.md `, `docs/rules.md .` |

The reader never counts `docs/rules.md`, so it never reads that file's own imports either.

Claude Code 2.1.322 imports `docs/rules.md .` for both words: a name that ends in a space and a dot. On macOS that is another file (checked on APFS), so here the reader counts no fewer paths than Claude Code. The break is of the promise the Threat model makes. Windows was not checked.

Trimming once more after the dots come off still misses `@docs/rules.md.\ .`, which needs dots off, a trim, then dots off again. All 40 tests stay green with that one-pass change, so no test holds this rule.

**Proposed resolution.** Take trailing dots, commas and white space off together, or repeat both until nothing changes. Test `@docs/rules.md\ .` and `@docs/rules.md.\ .`. Or narrow rule 2: "Each reading, bar one with its dots taken off, is also read trimmed", and the Threat model with it.

### AR-2 — The HTML comment limitation understates what is counted

**Where:** F-19, Known limitations, lines 170–171. Changed in 0.6.

The limitation reads: "The reader does not count the word Claude Code joins. It counts only the text before the first comment."

The first sentence holds. The second does not: the reader also counts the word as written, and the cuts inside the comment. A comment with no white space in it leaves the word running on past it. Run at 1d1c8f13:

| Root `CLAUDE.md` | Claude Code imports | The reader counts |
|---|---|---|
| `<!-- a -->@docs/<!--x-->style.md` | `docs/style.md` | `docs`, `docs/<`, `docs/<!--x--`, `docs/<!--x-->style.md` |

The last two hold text from the comment and after it. The sentence errs on the safe side: the code counts more than it says.

**Proposed resolution.** "It counts the readings of the word as written, the text before the first comment among them."

### AR-3 — "No fewer paths" for each Acceptance example, and the home and absolute imports

**Where:** F-19, Threat model, lines 149–151, and Contract → The grammar, the intro at lines 61–62. Both changed in 0.6.

The Threat model reads: "For each example in the Acceptance, hostile or not, it counts no fewer paths than Claude Code 2.1.322 imports." The grammar intro says the same of the readings.

The Acceptance (lines 208–210) says that `@~/notes.md` and `@/etc/x.md` add no path. Claude Code 2.1.322 imports both when they exist: its import pass keeps a word that starts with `~/` or `/`. Known limitations line 160 says the reader does not follow them. The two sentences agree with the Acceptance only when "paths" means paths in the repository. The Threat model's next paragraph keeps files outside the repository out of scope, so a careful reader can reconcile them.

**Proposed resolution.** "it counts no fewer paths in the repository than Claude Code 2.1.322 imports", in the Threat model and in the grammar intro.

## Rides the build

- "Several thousand ordinary imports fit" (Fails closed, lines 106–108). At 1d1c8f13 a root `CLAUDE.md` fits 10,879 lines of `@docs/sub/notes-N.md`. It fits 3,864 lines of `- Read **@docs/guides/section-N/rules.md** before you start.` and 1,142 lines of `- [@docs/guides/section_N/rules.md](https://example.com/a_b/c?d=e) first.` The reading charge at least doubled in 0.6. The 0.5 review measured 16,711 and 6,449 for the first two forms. The Acceptance's 3000 still fits both.
- The new Acceptance line (lines 200–202) has a test that fails when it is broken. `scripts/instruction-imports.test.mjs` lines 241–245 go red without the trim of a cut reading. The test writes `**before any change**.` for the line's `**first**`, the same form; its `<!-- owner -->` input is the line's. Both Acceptance inputs count `docs/rules.md` at 1d1c8f13, as Claude Code 2.1.322 imports it.
- Rule 2's "from both ends": no test fails when a cut reading is trimmed at its end only. Claude Code drops a path that starts with white space, so the start trim of a cut reading only adds to the count.
- Fails closed (lines 118–119) says past the cap the error names "every file the walk read and the first file past the cap", and D-061 (`decisions.md` line 1804) says the same. That matches the code's `[file, ...queue.slice(0, i)]` (line 243). The list also holds the roots that are not regular files and the unreadable files, which the walk reached but did not read. No test fails when the cap names every queued file instead.
- Rule 2's anchor is cut from the word with `\ ` as a space. The anchor of the word as written (`my\ a.md` for `@my\ a.md#x`) is no reading. Rule 1 defines the word with `\ ` as a space, so the code matches it. Claude Code never imports a path that holds `\ `.
- The grammar intro says the readings "count more paths than Claude Code imports, never fewer". For `me@x.md` both count none, so "more" reads as "at least as many".
- Rule 1's new sentence and the Known limitations agree: a word Claude Code joins across an HTML comment is outside the grammar. A differential run of 7.15 million generated inputs, each read as a root `CLAUDE.md` and as `sub/CLAUDE.md`, compared the reader at 1d1c8f13 with Claude Code 2.1.322's own lexer and import pass, taken from its binary. It found no path the reader misses, bar words joined across an HTML comment.
