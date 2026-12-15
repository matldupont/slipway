# Adversarial review — F-09 Deferred checks 0.3

Reviewed: dev/features/deferred-checks.md @ 22f457ac
Version line: Version: 0.3 (2026-12-14)
Supersedes: docs/reviews/2026-12-13-deferred-checks-0.2.md
Review date: 2026-12-14
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

Read at 22f457ac413cb0f9be697fa99bd378fdabc80147: the document in full; the 0.2 review; `decisions.md` D-024,
D-050 and D-062; `process/intake.md` → Deferred check; `docs/milestones/TEMPLATE.md`; lessons L-43 and L-68;
`docs/domain-invariants.md` (the template, no rows). Claims about the code were checked against
`ci/checks/lib/check-lines.mjs`, `ci/checks/lib/milestones.mjs`, `ci/status.mjs`, `ci/checks/lib/github-lines.mjs`,
`ci/checks/meta/ms1-milestones.mjs`, `ci/work-order.mjs`, `scripts/milestones.test.mjs` and the status and MS1
fixtures. Also run in the working tree, which `git status --porcelain` showed clean at that commit:
`scripts/milestones.test.mjs` (33 pass), both MS1 known-bad roots (each exits 1), F2 (nothing on this document),
and a one-line call of `contents()` and `owing()` for AR-4. `docs/product/FRAME.md` in slipway is the template, so
the question is read as `SLIPWAY.md`'s thesis, which §Problem cites. The document has no `Source:` line, so there
is no source coverage to diff. It adds no screen, so the design and accessibility questions do not apply.

The three sentences 0.3 changes agree with `docs/milestones/TEMPLATE.md`, `process/intake.md` and MS1's header.
Status does not check `· after` (`ci/status.mjs:480`), and MS1's header does name the `→` part.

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
| AR-1 | §3's Next-line condition is wrong when status reads GitHub: a ready pick replaces the owed-checks line | S2 | owner | | |
| AR-2 | §3 does not say an owed row with no `· after` waits on its item issue's blockers, or on an unknown issue | S2 | owner | | |
| AR-3 | A `Ran:` line that drops `→ #n` reads with a comment on the item's issue, and no limitation says so | S2 | owner | | |
| AR-4 | Acceptance and Verify still hold no line for the parts, `→ #n`, who runs a row or the Next line (0.2 AR-2) | S2 | owner | | |
| AR-5 | §1 now says a `Ran:` line keeps no `· after`; the reader and a test still accept it, and §1 does not say so | S3 | owner | | follow-up #782 (the `Ran:` half) |
| AR-6 | Known limitations and Out of scope still say status reads no network; it reads GitHub since D-050 | S3 | owner | | |

## Findings

### AR-1 — A ready pick replaces the owed-checks Next line

**Where:** F-09, §3, line 217.

"The Next line is unchanged, except when no Contents item is unstarted, every started item has check lines ...
and no check line sits under a moved or placeholder item: it then names the owed checks". The list reads as
complete. It is not. When status reads GitHub and finds a ready issue, it returns `Start #n ...` before it looks at
the owed checks (`ci/status.mjs:600`, ahead of the owed branch under `!item`). The item issues that owe are left out
of the pick (`github-lines.mjs:151`), but any other ready leaf of the milestone, a sub-issue or a filed bug
included, takes the line. This is the ordinary `pnpm status` and session-start case (F-17 §4, D-050). The sentence
holds only offline.

**Proposed resolution.** Add the condition: "and, when status read GitHub, it has no ready issue to pick
(F-17 §4)". Say that the owed rows then stay in Needs attention.

### AR-2 — What an owed row waits on is missing from §3

**Where:** F-09, §3, lines 195–207.

The table gives a wait only for `· after`. The code gives every owed row without it a second source of waiting: the
open blockers of the item's issue, "unknown" when GitHub was not read, or a third answer when the issue was not
read (`ci/status.mjs:479-480`, `itemWaits()` in `github-lines.mjs:207-213`; the comment there cites #706). The S1
fixture's own expected output, the case §3 names, shows it: item 1 "waits on an unknown issue, since status did
not read GitHub", and failed item 3 "waits on nothing". 0.2 set out to say what #706 built in §3, and a reader of
it would predict neither.

**Proposed resolution.** Add one sentence under the table: an owed row with no `· after` waits on its item issue's
open `Blocked by` numbers when GitHub was read, else on an unknown issue; a failed or unreadable row does not.

### AR-3 — The `→ #n` binding is lost when the `Ran:` line drops the part

**Where:** F-09, §1 lines 103–107; Known limitations lines 360–361 and 390; D-062.

§1 says "A `Ran:` line keeps `· by: you` and `· → #{n}` before its date". Nothing fires on a line that does not.
The record is made by replacing the `Owed:` line, so afterwards nothing remembers its parts. A `Ran:` line written
without `→` must carry a comment on the item's issue (`check-lines.mjs:71`, `parts.record ?? at.issue`), and it
then reads: `contents()` gives kind `ran` and `owing()` returns nothing. The run is recorded on the issue D-062 says
does not count, which is the mix-up #706 was filed for. The limitations cover a writer who chooses #n, and a pass
that clears an earlier fail "with or without `→ #n`". Neither covers a `→` that disappears with the `Owed:` line.

**Proposed resolution.** Add a Known limitations bullet: MS1 reads one tree, so a `Ran:` line that drops its
`Owed:` line's `→ #n` reads with a comment on the item's issue; the owner catches it on the `Ran:` pull request.
A check that compares the diff's two lines is the alternative, and costs a new reader.

### AR-4 — The 0.2 parts still have no Acceptance or Verify line

**Where:** F-09, Acceptance lines 401–468; Verify lines 470–480; §1 lines 96–111.

The 0.2 review's AR-2 (S2) found no Given/When/Then for the parts, `→ #n`, the near-part and long-line rules, who
runs a row, or the owed-only Next line. Its register has no Tracker, the blocks are unchanged at 0.3, and no
limitation or Changes line says the finding was declined. 0.3 adds a further rule, which parts a `Ran:` line keeps,
with no line either. An execution issue embeds the Contract and `Verify`, so a later change to this reader inherits
nothing falsifiable for them (L-01). The tests exist (`scripts/milestones.test.mjs` from line 490, the `owed-*`
status fixtures), so the gap is in the document only.

**Proposed resolution.** Take the three blocks 0.2's AR-2 proposed, or record on this review's Tracker that the
owner declines it, so a third review does not find it again.

### AR-5 — "Keeps ... not `· after`" is a writing rule the reader does not hold

**Where:** F-09, §1 lines 106–107; §2 lines 152–159; Known limitations lines 362–363.

§1 now says a `Ran:` line keeps two parts, "not `· after`". §1's list of unreadable shapes does not include it,
`readCheck()` reads it, and `scripts/milestones.test.mjs:520-523` asserts that `Ran: a — staging · after #12 · →
#30 ...` reads, under the title "a Ran: line takes the same parts". Only Known limitations says the line "may carry"
it, so §1 read alone suggests the line would be refused. The same limitation covers a failed run only. An `Owed:`
line whose wait is over and whose `· after` was never removed also stays shown as waiting and is not offered in
parallel. §1 says it "is removed", and nothing fires on that (L-43 is the pattern).

**Proposed resolution.** In §1: "not `· after`; the reader still accepts one (Known limitations)". Widen that
limitation to the stale `· after` on an `Owed:` line. Rename the test when the file is next open.

### AR-6 — "Status reads no network" is no longer true

**Where:** F-09, Known limitations lines 358–359 and 365–366; Out of scope line 504.

"`pnpm status` and `pnpm meta` read no network (D-022)", twice, and "not status (D-022)". Since D-050, status reads
the owner's GitHub work on `--hook` and `--online`, and §3's own owed rows use what it read (AR-2). 0.3 removed the
related §1 wording, "until it reads GitHub", and left these. The behaviour they describe still holds: status reads
neither the linked comment nor a named bug's state. Only the reason is stale. The Verdict table's line 36 is the
2026-09-30 reasoning and can stay as history.

**Proposed resolution.** Say "`pnpm meta` reads no network (D-022), and status does not read a comment or a bug's
state" in the two limitations and in Out of scope.
