# Adversarial review — F-19 instruction imports 0.5

Reviewed: dev/features/instruction-imports.md @ 6bc3a67d
Version line: Version: 0.5 (2026-12-06)
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.1.md
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.2.md
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.3.md
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.4.md
Review date: 2026-12-07
Status: for argument — nothing here is a decision until the owners resolve it
Source: round 3 of the cold review of PR #736, not `/review-doc`. Scope: the 0.4 → 0.5 delta of F-19 and D-061 only, `git diff 0e7484ef c1a5bf9f -- dev/features/instruction-imports.md decisions.md`.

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
| AR-1 | The HTML comment limitation says the reader counts "the pieces" of a word joined across a comment. It counts at most the text before the first comment. The grammar's "never fewer" does not point to this exception | S2 | owner | | |
| AR-2 | "A reading that holds `*` … as the tree spells it, counts nothing": its path as written still counts | S3 | owner | | |
| AR-3 | A `*` path that "reaches anything the tree holds" fails closed: a regular file that stops the walk, or a folder on the way, does not fail | S3 | owner | | |
| AR-4 | D-061: past the cap, "every file read or queued" is named. The files queued after the 501st are not | S3 | owner | | |
| AR-5 | "each of those with white space trimmed": the word as written is not trimmed | S3 | owner | | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — The HTML comment limitation misstates what the reader counts

**Where:** F-19, Known limitations, lines 166–167. Also Contract → The grammar, the intro at lines 61–62 and rule 1 at line 68. All three changed in 0.5.

The limitation reads: "A word is read as written. Claude Code takes the comments out of an HTML block before it reads a word there. The reader counts only the pieces of a word joined across a comment."

The reader counts no piece after the first comment. It counts the text before that comment, cut at `<`. When the comment follows the `@`, it counts nothing of the word. Run at 6bc3a67d on in-memory trees:

| Root `CLAUDE.md` | Claude Code imports, by the limitation | The reader counts |
|---|---|---|
| `<!-- a -->@docs/<!-- b -->style.md` | `docs/style.md` | `docs`, `docs/<`, `docs/<!--` |
| `<!-- a -->@<!-- b -->docs/a.md` | `docs/a.md` | `<`, `<!--` |
| `<!--a-->@docs/a<!-- x y -->.md` | `docs/a.md` | `docs/a`, `docs/a<`, `docs/a<!--` |

None of these counts the imported file. An owner who reads "counts only the pieces" can believe some part of the word is held.

The grammar's intro says: "For each form they list, extra readings count more paths, never fewer." Rule 1 lists this form: "The text is read as written: an HTML comment inside a word is not taken out." The limitation then counts fewer for it. The Threat model names the Known limitations as the exceptions, but the grammar does not point to them.

**Proposed resolution.** Say what is counted: "The reader does not count the word Claude Code joins. It counts only the text before the first comment." In rule 1, mark the form as outside the grammar: "A word joined across an HTML comment is outside the grammar (Known limitations)."

### AR-2 — A reading whose tree spelling holds `*` still counts its path as written

**Where:** F-19, Contract → The grammar, rule 2, lines 75–76. Changed in 0.5.

The rule reads: "A reading that holds `*`, as written or as the tree spells it, counts nothing". The code counts the path as written whenever it holds no ASCII `*` (`if (!star) counted.add(path)`, `ci/checks/lib/instruction-imports.mjs` line 183). It skips only the tree's spelling.

Say `sub/CLAUDE.md` holds `@docs/a＊b.md` (U+FF0A) and the tree holds `docs/a*b.md`. The reader returns `docs/a＊b.md` and `sub/docs/a＊b.md`. No counted path holds `*`, so P1's globs are unaffected. The sentence errs on the safe side: the code counts more than it says.

**Proposed resolution.** "A path that holds `*` is never counted. A reading whose tree spelling holds `*` counts only its path as written."

### AR-3 — "Reaches anything the tree holds": a file or a folder on the way does not fail

**Where:** F-19, Fails closed, lines 97–98. F-19, Changes, the 0.5 line, line 307. D-061, the Fails closed bullet, `decisions.md` line 1797. All changed in 0.5.

F-19 reads: "a reading against its file's folder that holds `*`, as written or as the tree spells it, reaches anything the tree holds, a link or an `other` that stops the walk included". The 0.5 Changes line reads: "A path with `*` fails closed on anything the tree holds on its way." D-061 reads: "a path with `*` that reaches anything the tree holds".

The code fails only on what the walk ends at: the whole path, or a link or an `other` that stops it. A regular file on the way ends the walk as missing (line 132). A folder on the way does not end it. Run at 6bc3a67d:

- `@f*/x.md`, where `f*` is a regular file: returns `f`, and does not throw.
- `@d*/x.md`, where the tree holds `d*/y.md` but not `d*/x.md`: returns `d`, and does not throw.

This counts no fewer than Claude Code: neither path names a file, and a tree that holds `d*/x.md` throws. The three sentences describe a wider rule than the code applies.

**Proposed resolution.** Write "…names a path the tree holds, or meets a link or an `other` on the way." Use the same words in D-061 and in the Changes line.

### AR-4 — Past the cap, the files queued after the 501st are not named

**Where:** D-061, the "A repair passes" bullet, `decisions.md` lines 1803–1804. Changed in 0.5.

D-061 reads: "Past 500 files or the reader's work limit, it is every file read or queued." For the work limit this holds (`[...queue]`, line 285). For the cap, the code names `[file, ...queue.slice(0, i)]` (line 234): the files read, and the first one past the cap. Files queued after that one are not named.

A root `CLAUDE.md` that imports `@f1.md` … `@f600.md`, each present, throws with 502 files named. `f550.md` is not named, although it is queued and in `partial`. D-061 says a pull request that changes only `f550.md` is forgiven; it is not. The code errs on the safe side.

F-19 lines 115–116 have the same gap. They did not change in 0.5.

**Proposed resolution.** Choose one: name every queued file at the cap, as the work limit does, or write "every file read, and the first past the cap" in D-061 and F-19.

### AR-5 — The word as written is not trimmed

**Where:** F-19, Contract → The grammar, rule 2, the strict readings, lines 70–71. Changed in 0.5.

The rule lists "the whole word (its `\ ` a space, and as written), the word cut at its first `#` (an anchor), and each of those with white space trimmed from both ends". The code trims only the word with `\ ` as a space, and its anchor (`unesc.trim()`, `anchor.trim()`, line 85). For `@x.md\ ` there is no `x.md\` reading. By the grammar, Claude Code turns `\ ` into a space before it trims, so it never imports `x.md\`. Nothing counts fewer.

**Proposed resolution.** Name the trimmed readings: "the word with `\ ` a space, and its anchor cut, each with white space trimmed from both ends".

## Rides the build

- "About ten thousand ordinary imports fit" (F-19, lines 103–105). A root `CLAUDE.md` with one import per line fits 16,711 lines of `@docs/sub/notes-N.md`. It fits 6,449 lines of `- Read **@docs/guides/section-N/rules.md** before you start.` "About ten thousand" is right to within a factor of two either way.
- "each character of text it scans, of each reading it builds and of each path it looks up" (lines 103–104). The reading charge is an estimate: the word's length, times six plus its number of cut marks. No test fails when it is removed. Without it, every hostile input tried still stops within 20 ms through the text and scan charges.
- D-061, lines 1794–1795: "steps back out of a link or a submodule". F-19 and the code say any `other`, which on disk also means a socket or a FIFO. D-061 is narrower, not false.
- 0.5 removed the limitation line for `|@a.md|` and `@a.md~~x~~`. The reader still gives no `a.md` reading for either. The 0.4 review says Claude Code 2.1.322 lexes without GFM, so neither is an import there. If a later version reads GFM, both fall in the class counted on #658.
- `Verified against: 0e7484ef` (line 135) is older than the reader change in 773d89a2. Its re-read list names only the callers, and 0.5 does not change them.
- F-19's forgiven-reading limitation (lines 175–177) names the imports past the cap and those of the unreadable file. D-061's changed bullet also names the imports past the work limit. The two agree in substance.
- Each changed Acceptance line has a test that fails when it is broken:
  - The `- @x.md\ ` case fails without the trim.
  - The `@li*nk/x.md` case fails without the new `*` rule.
  - The megabyte of `@` runs, and its ten-second bound, fail without the scan and reading charges together.
