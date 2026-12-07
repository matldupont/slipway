# Adversarial review — F-19 instruction imports 0.4

Reviewed: dev/features/instruction-imports.md @ 5b0642c1
Version line: Version: 0.4 (2026-12-06)
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.1.md
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.2.md
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.3.md
Review date: 2026-12-06
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

**Scope, by the owner's call: the 0.3 → 0.4 delta only, and only the new grammar lines.** That is
`git diff 842b9702 5b0642c1 -- dev/features/instruction-imports.md decisions.md`: Grammar rules 1, 2 and 4 as changed;
the Fails closed list as changed; the repair wording; the Threat model's added exception; the two Known limitations lines
changed or added; the new and changed Acceptance blocks; the Changes 0.4 line; and D-061's two changed bullets. A finding
shows one of three things: a changed sentence false about the code, a changed sentence contradicting another section or
D-061, or a changed Acceptance line with no test that fails when it is broken. A form of `@` word that Claude Code
imports and the reader counts fewer for is also a finding, with a severity. Anything else is listed under "Rides the
build". The rest of the document was not re-reviewed.

**One finding is that form (AR-1, S1).** It is stated plainly here: the reader still counts fewer than Claude Code
imports for a word that ends in `\ ` at the end of a list item, a heading or a hard-break line.

How the code was checked:
- Each file was read with `git show 5b0642c1:<path> --`: `ci/checks/lib/instruction-imports.mjs`,
  `ci/checks/lib/gate-files.mjs` (`changes()`, `importsAt`), `scripts/instruction-imports.test.mjs`,
  `scripts/gate-files.test.mjs` and `scripts/stop-verify-docs.test.mjs`.
- The reader at that sha was copied to a scratch folder and run on in-memory trees, to see which files each throw names,
  what `partial` holds, and how long the hostile text takes.
- The reader was checked against the behaviour of Claude Code 2.1.322: the `@` regex, the filter on the captured path,
  the per-token walk that skips `code` and `codespan` and reads `text`, and the HTML-comment strip. That version builds
  its lexer with `gfm:false`. *(Wording changed by the owner's call, 2026-12-06: "checked against the behaviour of" in
  place of "read out of the binary"; nothing else in this review is edited.)*
- That extractor was replayed with `marked` 17.0.5 and `gfm:false` as a stand-in for the bundled lexer, which is a
  subclass with its own tokenizer and could not be run alone. The replay was compared with the reader on about 3 million
  random strings, built from `@`, markup, HTML comments, escapes, list and heading markers, over several seeds. Every
  difference was a trailing `\ ` (AR-1), a name holding `*` (a design choice), or a comment-pairing case (AR-2).
  Nothing else turned up. The stand-in is not the shipped lexer, so AR-1 and AR-2 should be re-run against it.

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
| AR-1 | A word ending in `\ ` at the end of a list item, heading or hard-break line is imported by Claude Code as the bare name; the reader counts only the name with a space and the name with `\ ` | S1 | owner | | |
| AR-2 | "As Claude Code reads an HTML block": the reader takes comments out of the whole file, Claude Code out of each block, so a word that ends in an unpaired `<!--` is counted without it | S3 | owner | | |
| AR-3 | The partial count a forgiven reading keeps is named for the cap, the work limit and an unreadable file, but the Threat model leaves out the work limit, and no section names the rest of a file after a word over 4096 characters | S2 | owner | | |
| AR-4 | "text made to slow the reader reaches it in well under a second" is false: a 1 MB file of short `@` runs takes 1.2 s and never reaches the limit | S2 | owner | | |
| AR-5 | Three changed Acceptance lines have no test that fails when they are broken: "both within ten seconds", "naming the file and the word" for the new throws, and the work-limit error's `files` | S3 | owner | | |
| AR-6 | Wording that contradicts across sections: "at most 4096 characters" against the throw, D-061's "every file read" against "read or queued", D-061's "a link" against "a link or an other" | S3 | owner | | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — A word ending in `\ ` is imported by Claude Code as the bare name; the reader counts fewer

**Where:** F-19, Contract → The grammar, rule 1 (lines 63–68: "with `\ ` as a space inside it") and rule 2 (lines 69–75:
the strict and loose readings); Threat model (lines 140–145: "never count fewer than Claude Code imports"). The word is
cut at `\` only when the `\` is not part of `\ `.

The extractor in Claude Code 2.1.322 matches `(?:^|\s)@((?:[^\s\\]|\\ )+)` against the `text` of each text token, cuts
at `#`, and then replaces `\ ` with a space. When a text token ends in `\ `, the lexer has already trimmed the trailing
space: a list item, a heading (also the line before a setext underline) and the text before a hard break all end that
way. The regex then sees `@secret.md\`, the `\` is not matched, and the path is `secret.md`.

The reader sees the raw text. `WORD` takes `secret.md\ ` whole. `candidates` replaces `\ ` with a space before it cuts
at the marks, so the `\` is gone and no cut happens. The readings are `secret.md ` and `secret.md\ `, and the loose
list adds nothing.

A replay of the extractor with `marked` 17.0.5 and `gfm:false`, against the reader at 5b0642c1, gave:

| input | Claude Code | reader |
|---|---|---|
| `- @secret.md\ ` | `secret.md` | `secret.md `, `secret.md\ ` |
| `# @secret.md\ ` | `secret.md` | the same |
| `Rules\n\n@secret.md\ \n---\n` (setext heading) | `secret.md` | the same |
| `@secret.md\  \nnext` (hard break) | `secret.md` | the same |
| `@secret.md\ ` alone, or in a paragraph that goes on | `secret.md ` (trailing space kept) | counted |

So the failing forms are a list item, a heading, and a hard break. Each uses a normal file name. `secret.md` is not
counted, and nothing fails closed. If a base `CLAUDE.md` already holds such a line, a pull request that edits `secret.md`
is not held. Adding the line is held, because it changes a root. The "never fewer" principle is breached for a word the
owner can write by accident (a stray backslash before the end of a list item).

Why S1 and not S2: the Threat model states the goal as "never count fewer than Claude Code imports" and names its
exceptions, and this is not among them. Why not S0: the trigger is narrow, and the root edit that adds it is already
owner-only.

**Proposed resolution.** Add to rule 2 a reading that cuts the word at a `\ ` it holds, so that `secret.md\ ` also gives
`secret.md`. Add an Acceptance line: Given `- @a.md\ ` and `# @b.md\ `, when `importsOf` reads them, then `a.md` and
`b.md` count. Re-run the replay against the shipped lexer before closing.

### AR-2 — "As Claude Code reads an HTML block": the comments are taken out of the whole file, not of each block

**Where:** F-19, Contract → The grammar, rule 1, lines 66–68: "A file is read as written and, when it holds HTML comments
(`<!-- -->`), again with them taken out, which joins what they split, as Claude Code reads an HTML block."

Claude Code takes comments out of each `html` token that starts with `<!--` and has a `-->`, a block that ends at the
first line with `-->`. The reader takes them out of the whole text with `/<!--[\s\S]*?-->/g`. The two agree until a
`<!--` stays open on a line and the next line holds a `-->`. Claude Code then keeps the open `<!--` in the word. The
reader pairs it with the `-->` on the next line and removes it.

Replay: `<!--x-->@secret.m<!--y-->d<!--\n-->` gives Claude Code the path `secret.md<!--`. The reader counts `secret.m`,
`secret.m<!--y-->d<!--`, and `secret.md` (the stripped text). It does not count `secret.md<!--`. The difference needs a
file name that holds `<!--`, so it is contrived. The sentence is still false at that point, and "never fewer" does not
carry that exception.

**Proposed resolution.** Say "again with each block's comments taken out" if the reader is meant to match, or add the
case to Known limitations as one more place it counts fewer. Re-run it against the shipped lexer.

### AR-3 — The partial count is named for the cap, the work limit and an unreadable file, but not in the Threat model, and not for a long word

**Where:** F-19, Threat model, lines 142–144 ("among them a forgiven reading that stopped at the cap or at a file it
cannot read"); Known limitations, lines 168–170; Changes 0.4 ("name the partial count a forgiven cap or unreadable
file keeps"); D-061 "A repair passes." (decisions.md lines 1801–1805).

Two gaps, both in changed sentences.

1. The Threat model names the cap and an unreadable file. Known limitations adds the work limit. The Changes line names
   the cap and an unreadable file. The code stops at the work limit with `OverWork`, and `partial` is what it had
   counted. So the Threat model's exception and the Known limitation disagree.
2. A word longer than 4096 characters runs `break file`, so the rest of that file's words are never read. Run:
   `@docs/z.md @<5000 characters> @other.md` gives `files = ['CLAUDE.md']` and
   `partial = ['deep.md', 'docs/deep.md', 'docs/z.md']`. `other.md` is not counted. No section lists this. The rest of
   the file is the same kind of loss as the unreadable file's imports. The repair is held anyway, since it changes the
   file that holds the word. The 0.3 review (AR-1) asked for that to be named in the document, and it is not named here.

**Proposed resolution.** Make the Threat model's exception match Known limitations line 168, and add the long word:
"or a word over 4096 characters, which abandons the rest of its file". Put the same list in the Changes line and in
D-061's last sentence.

### AR-4 — "text made to slow the reader reaches it in well under a second" is false

**Where:** F-19, Contract → Fails closed, lines 100–101; Acceptance, "3000 ordinary imports, and 2000 words of 3000
characters each" (lines 220–222).

The work limit counts path lookups, and `spend(c.length)` for each distinct candidate. It does not count the scan in
`words()`: for each `@` it slices up to 4097 characters and matches a regex, and a word seen before is skipped only
after that. A file of short repeated runs of `@` costs that scan for every run and never reaches the limit, because
duplicate words are free.

Measured at 5b0642c1, one `CLAUDE.md`, no throw:

| text | size | time |
|---|---|---|
| 1000 runs of `@` × 1000, space apart | 1.0 MB | 1.2 s |
| 5000 runs of `@` × 1000 | 5.0 MB | 6.1 s |
| 15000 runs of `@` × 300 | 4.5 MB | 2.0 s |

The time is linear in the size of the file, with no cap. The test's hostile input (2000 long words) does reach the limit,
in 87 ms. The sentence says text made to slow the reader reaches it, and this text does not.

**Proposed resolution.** Say what the limit bounds ("path lookups and candidates"), or count the scan in the same
meter and add an Acceptance line for a file of repeated short runs. Do not leave a guarantee of speed the text can
beat.

### AR-5 — Three changed Acceptance lines have no test that fails when they are broken

**Where:** F-19, Acceptance: lines 220–222 ("both within ten seconds"); lines 205–209 ("throws, naming the file and the
word"); Fails closed lines 110–112 ("Past the cap or the work limit, it names every file the walk read or queued").

1. **"both within ten seconds".** The test sets `start` after the 3000-import case. Only the slow case and the 300 000
   `@a/` case are timed. Making the 3000-import case slow would not fail it.
2. **"naming the file and the word".** The six new items (a bold link, `@link/../x.md`, `@rules*.md`, a 4097-character
   word) are checked with `throwsOn` against a reason regex only (`/is a symlink/`, `/with \* in it/`,
   `/longer than 4096 characters/`). Dropping the word from the message does not fail them. Only the `steps back out`
   case shows the linked folder, and that is not the word. The shown word is also cut to 80 characters.
3. **The work limit's `files`.** The cap's `files` is asserted (`e.files.includes('CLAUDE.md')` and `'f250.md'`). The
   work-limit error's `files` (`[...queue]`) is never asserted, and no `gate-files` test forgives or refuses a repair
   after the work limit. The Contract states which files it names, so a change to `[file]` would pass.

**Proposed resolution.** Time the first case too, or reword the line to "the second within ten seconds". Assert the
message holds the file and the word in each new case. Add a test that the work-limit throw names the roots and the
queued files, and one P1 repair that is forgiven and one that is refused after it.

### AR-6 — Wording that contradicts across sections

**Where:** F-19 rule 1 (line 66) against Fails closed (line 98); F-19 Fails closed line 111 against D-061 line 1803–1804;
F-19 Fails closed lines 90–91 against D-061 line 1794–1795.

1. Rule 1 says the word "is at most 4096 characters". Read literally, a longer string is not a word, and Fails closed
   says it throws. The code throws, so the throw is right and the rule is loosely worded.
2. Fails closed says past the cap or the work limit "it names every file the walk read or queued". D-061's repair
   bullet says "every file read". The code for the work limit names `[...queue]`, which includes files queued and not
   read. The 0.3 text said "read" only, and 0.4 changed the Contract and not the decision.
3. Fails closed says the `..` that steps back out of "a `link` or an `other`" fails. D-061's Fails closed bullet says
   "steps back out of a link with it". The `other` case is in the code and the test (`@m/../a.md`).

**Proposed resolution.** Rule 1: "A word of more than 4096 characters fails closed (below)". D-061: "every file read or
queued" and "a link or a submodule".

## Rides the build

Not findings under the scope above.

- **Known limitations line 161** (`|@a.md|`, `@a.md~~x~~` give no reading without the mark). The shipped lexer is
  `gfm:false` and parses no table cell or strikethrough, so Claude Code reads the path `a.md|` and `a.md~~x~~`, which the
  reader counts. The line names a loss that does not occur in 2.1.322. State the version, or drop the line.
- **The glued-`@` rule** (`ops@corp.io@docs/x.md`). With `gfm:false` there is no email autolink literal, so Claude Code
  does not import that word. The rule over-counts, which is safe. The rationale, "markdown can end the address", is for a
  lexer the shipped one is not.
- **`Verified against: d6a3d729`** (line 131) is older than `changes()`: 5b0642c1 changed the head read in
  `gate-files.mjs`. L-18 asks for the sha re-read after a code-state change.
- **"which a disk resolves through the link"** (line 91). Claude Code resolves a path lexically, so `link/../x.md` is
  `x.md`. The fail-closed reading is the safe one, and the reason is not the disk's.
- **The extractor also skips a file whose extension is not in its allowlist**, and a captured path that starts outside
  `[A-Za-z0-9._-]`, `./`, `~/` or `/`. The reader counts more, and each is an over-count.
- **Older Claude Code versions** (2.1.295, 2.1.296) were not read. "No test pins a version" is still the state of it.
- **The reader's work limit sums `at.length + 1` over every folder step.** For a long chain of existing folders that is
  quadratic, so the limit is hit earlier than the word count suggests. That is safe, and worth a note for the
  Acceptance that says "ordinary imports use a small part of it".
