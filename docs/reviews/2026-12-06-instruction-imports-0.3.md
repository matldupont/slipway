# Adversarial review — F-19 instruction imports 0.3

Reviewed: dev/features/instruction-imports.md @ d6a3d729
Version line: Version: 0.3 (2026-12-06)
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.1.md
Supersedes: docs/reviews/2026-12-06-instruction-imports-0.2.md
Review date: 2026-12-06
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

**Scope, by the owner's call: the 0.2 → 0.3 delta only.** That is `git diff 87cd8923 d6a3d729 --
dev/features/instruction-imports.md decisions.md`: the P1 repair rule in the Contract's Fails closed section (which files
each throw names; a forgiven reading keeps what it counted), the Changes line, and D-061's new "A repair passes." bullet.
Each sentence was checked against the others, against `ci/checks/lib/instruction-imports.mjs` (`ImportError`'s `files`
and `partial`, each throw site) and `ci/checks/lib/gate-files.mjs` (`changes()`, `importsAt`), and against
`scripts/instruction-imports.test.mjs` and `scripts/gate-files.test.mjs`, all at d6a3d729. A finding shows one of those
sentences false about the code, contradicting another section, or with no test that fails when it is broken. Anything
else is listed under "Rides the build". The rest of the document was not re-reviewed. There will be no 0.4.

How the code was checked: each file read with `git show d6a3d729…:<path> --`. The reader at that sha was copied to a
scratch folder and run on in-memory trees, to see which files each throw names and what `partial` holds.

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
| AR-1 | A forgiven reading counts fewer than the base imports, and neither the Threat model nor Known limitations says so | S2 | owner | | |
| AR-2 | "For a word, the throw names the file that holds it": no test fails if the folder, link or `other` throws name another file | S3 | owner | | |
| AR-3 | "the files that import it" names only the importers read before the throw | S3 | owner | | |
| AR-4 | D-061's repair bullet names "an instruction file that is a link"; the Contract and the code take any root that is not a file | S3 | owner | | |
| AR-5 | The 0.3 Changes entry leaves out the Threat model and Known limitations edits made since the 0.2 review | S3 | owner | | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

## Findings

### AR-1 — A forgiven reading counts fewer than the base imports, and neither the Threat model nor Known limitations says so

**Where:** F-19, Contract → Fails closed, lines 98–102; Threat model, lines 130–134; Known limitations, lines 138–155;
D-061's "A repair passes." bullet (decisions.md lines 1799–1802).

The new sentence: "A forgiven reading keeps the paths it had counted when it threw, and they count." The code matches
it: `importsOf` sets `err.partial = [...counted].sort()` in its `catch`, and `importsAt` returns `e.partial`. The walk
stops at the throw. So every file the base imports past that point is not counted.

The Threat model says the goal is to "never count fewer than Claude Code imports; the Known limitations below name where
it can count fewer". No Known limitations line names this case.

A run of the reader at d6a3d729 shows it. Base: `CLAUDE.md` holds `@docs/rules.md @docs/keep.md`; `docs/rules.md`
holds `@../../out.md`; `docs/keep.md` holds `@deep.md`. The walk throws on `docs/rules.md` before it reads
`docs/keep.md`. The error names `docs/rules.md`, and `partial` is `docs/keep.md, docs/rules.md`, without `docs/deep.md`.
A repair that fixes `docs/rules.md`, drops `docs/keep.md`'s import and edits `docs/deep.md` is forgiven. Its head and the
merge do not import `docs/deep.md`. So `docs/deep.md`, which Claude Code read from the base, is not listed under `gate`.

Why S2 and not S1: the repair always changes a file the error names, and that file is a root or a path the base counted.
So P1 already asks for a Gate changes line and the owner's yes on the pull request. What is lost is the listing of a
further file, not the hold on the pull request.

The 0.2 review (AR-6) asked to "keep the base's paths that did read, so a repair lists what it unhooks". A path the walk
never reached is not one of those, so the sentence is accurate. The gap is that the document's own threat model does
not allow it unnamed.

**Proposed resolution.** Either let the reader walk on past an error it can record (a word, a root, an unreadable file),
skipping only what it cannot read, and throw at the end with everything counted. The cap alone stops early. Or add a
Known limitations line: "A repair pull request is held to what the base counted before its error and to its head's
imports. A file the base imports past the error, that the repair unhooks, is not listed." The first keeps the threat
model whole. The second is one sentence.

### AR-2 — "For a word, the throw names the file that holds it": no test fails if the folder, link or `other` throws name another file

**Where:** F-19, Contract → Fails closed, line 100; D-061's "A repair passes." bullet ("the one holding the word").

A word throws at two sites in `instruction-imports.mjs`. The `..` throw (line 158) builds `new ImportError([file], …)`,
and two tests pin its file: the reader test `^CLAUDE\.md: the import @"\.\.\/x\.md" leaves the repository`, and the
gate-files repair test (`docs\/rules\.md: the import …`, then the repair that edits `docs/rules.md`).

The strict folder, link and `other` throws go through `fail` in `take` (line 119), `new ImportError([from], …)`. Every
test of them matches the message without its prefix: `/is a symlink/`, `/goes through a symlink/`,
`/goes through something that is not a folder/`, `/is not a regular file/`, `/is a folder/`, and in the gitTree test
`/l\.md.*is a symlink|is a symlink/`. No test reads `e.files` for them. A build where `fail` named the resolved path
(`docs`) instead of the file holding the word passes every test. `files` holds no folder, so that repair would then never
be forgiven, and every pull request would stay red, the repair included.

**Proposed resolution.** Anchor one of those tests to the holding file, two levels down so the root is not the answer:
`{ 'CLAUDE.md': '@k.md', 'k.md': '@docs', 'docs/q.md': '' }` throws with `e.files` equal to `['k.md']` (the reader gives
that at d6a3d729). One for a link would cover the other branch of `fail`.

### AR-3 — "the files that import it" names only the importers read before the throw

**Where:** F-19, Contract → Fails closed, lines 100–101 ("For a file that cannot be read, it names that file and the
files that import it"); D-061's "A repair passes." bullet ("an unreadable file and the files that import it").

The code names `[file, ...(importers.get(file) ?? [])]`. `importers` grows as each file's words are read. A file read
after the unreadable one is not in it yet. A run at d6a3d729: `CLAUDE.md` holds `@x.md @z.md`, `z.md` holds `@x.md`,
`x.md` cannot be read. The queue reads `x.md` before `z.md`, and the error names `x.md, CLAUDE.md`, not `z.md`.

It does no harm to the repair as built. The first importer is always named, since it queued the file. A repair makes the
file readable or drops every import of it, so it changes a named file. But the sentence, read as written, is false.

**Proposed resolution.** Say "that file and the files read before it that import it", in the Contract and in D-061. The
other way, recording each importer when its word is read, cannot reach a file the walk has not read yet, so the wording
is the fix.

### AR-4 — D-061's repair bullet names "an instruction file that is a link"; the Contract and the code take any root that is not a file

**Where:** D-061's "A repair passes." bullet (decisions.md lines 1799–1802); F-19, Contract → Fails closed, line 100
("for a root that is not a file, that root").

The throw at `instruction-imports.mjs` line 145 fires when `kindOf(file) !== 'file'` for a root, and its message says
"a symlink or not a regular file". The reader test `sub/CLAUDE.md: { other: true }` throws `/not a regular file/`. So a
root that is a submodule entry is named, and its repair is forgiven, as the Contract says. D-061's bullet lists only "an
instruction file that is a link". It copies D-061's "Fails closed" bullet, which says the same.

**Proposed resolution.** In both D-061 bullets, write "an instruction file that is a link or not a regular file". This is
a wording change to a decision, so it needs the owner's yes, as the 0.3 bullet did.

### AR-5 — The 0.3 Changes entry leaves out the Threat model and Known limitations edits made since the 0.2 review

**Where:** F-19, Changes, lines 257–259; Threat model, lines 132–133; Known limitations, lines 149–155.

The 0.3 entry says: "the repair rule says which files each throw names, and that a forgiven reading keeps what it
counted. D-061 gains the matching bullet". The diff from 87cd8923 also rewrites the Threat model's claim, from "A hostile
word can make the reader count more files or fail closed, never count fewer" to a goal with exceptions named in Known
limitations. It adds five Known limitations lines (the glued mark, a linked `CLAUDE.md` and #735, `ci/fixtures/`, the
Stop hook's ignored roots, a loose `..`). Commit 7e2de143 made these. No Changes entry names them. Neither section is in
the Contract, Acceptance or Verify, so `Version:` needed no move for them. But the log is the one place a reader learns
that the threat model was weakened from a guarantee to a goal. The 0.2 entry was also reworded after its review.

**Proposed resolution.** Add one sentence to the 0.3 entry: "The Threat model states its goal and names where it counts
fewer; Known limitations gain five lines (#735)." This moves no `Version:`.

## Rides the build

- Cutting the chain above the named files is not forgiven: dropping `CLAUDE.md`'s `@a.md`, where `a.md` imports the unreadable `x.md`, changes no file the error names (`x.md`, `a.md`); the repair must touch a named file.
- `gate-files.mjs`'s comment above `treeOf` (lines 286–289), its stderr text ("changes that file") and the `gate-files.test.mjs` header (lines 541–543) still say "the file that holds it", the 0.2 rule.
- No Acceptance block states the per-throw naming or the kept partial; the tests do (`instruction-imports.test.mjs` "a throw names the files a repair changes…", `gate-files.test.mjs` the `imports-partial` branch).
- Past the cap, the error names every file read and also the 501st file, which was queued but not read: a superset of what the sentence says, and harmless.
- The cap test checks only that `CLAUDE.md` and `f250.md` are named, not the whole list.
- The Contract's `Verified against: e14ccbbd` predates 45806439, which changed `ImportError` and `importsAt`.
