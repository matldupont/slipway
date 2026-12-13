# Adversarial review — F-09 Deferred checks 0.2

Reviewed: dev/features/deferred-checks.md @ 86ff4af
Version line: Version: 0.2 (2026-12-13)
Review date: 2026-12-13
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

No earlier review names this document, and it was never renamed, so this review supersedes nothing.

Read at 86ff4af0aca36577800977af47c36e2a2e8d5ff2, never the working tree: the document in full; `decisions.md`
D-062 (and D-022, D-024, D-030 as the document cites them); `docs/milestones/TEMPLATE.md`; the lessons index.
The 0.2 claims about the code were checked against `ci/checks/lib/check-lines.mjs`, `ci/checks/lib/milestones.mjs`,
`ci/status.mjs`, `ci/checks/lib/owed.mjs` (the default `who` of each check kind), `ci/checks/meta/ms1-milestones.mjs`,
`ci/work-order.mjs`, `scripts/milestones.test.mjs` (the #706 tests near line 489), the status fixtures
`ci/fixtures/status/owed-*` and the MS1 known-bad fixtures under `ci/fixtures/known-bad/ms1/`.
`docs/product/FRAME.md` in slipway is the template, so the question is read as `SLIPWAY.md`'s thesis, which §Problem
cites. The document has no `Source:` line, so there is no source coverage to diff. It adds no screen, so the design
and accessibility questions do not apply.

What 0.2 says the code does, the code does, with the exceptions below: the three parts and their order (§1, §2's
table), the near-part and long-line rules, `→ #n` binding a `Ran:` URL to #n and the marker's repository (§1, §4),
`owing()` (§2), the owed, failed and unreadable headers and rows, one row per set of parts, `other repo`,
`#n in the other repository`, who runs a row (§3), and the Next line's names, wait and `where its row says` (§3).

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
| AR-1 | Known limitations omit D-062's looseness: with `→ #n` the line's writer chooses the issue, so "the right issue" is self-declared | S2 | owner | | |
| AR-2 | Acceptance and Verify hold no line for anything 0.2 added to the Contract (the parts, `→ #n`, who runs a row, the Next line) | S2 | owner | | |
| AR-3 | §1 still says a sub-issue item's comment "is posted there", on the item's issue, beside `→ #n` saying otherwise | S3 | owner | | |
| AR-4 | §4 says MS1's header documents the findings and lists its known-bad fixtures; neither holds the `→ #n` case | S3 | owner | | |
| AR-5 | A `Ran:` line may carry `· after`, so a failed check that already ran is printed as waiting on an issue | S3 | owner | | |
| AR-6 | Known limitations say a pass clears a fail whatever the environment; it also does whatever the parts, `→ #n` included | S3 | owner | | |
| AR-7 | §3's Next-line condition says "none of them is ... failed"; the code allows a settled fail line | S3 | owner | | |
| AR-8 | Provenance is stale: `Verified against:` describes the pre-build tree, and a 0.2 Changes line says §1 "does not say so yet" | S3 | owner | | |
| AR-9 | Fit's `New:` names only the comment-URL pattern; #706 added a second new reader, the parts grammar | S3 | owner | | |

## Findings

### AR-1 — D-062's looseness is not a known limitation

**Where:** F-09, Known limitations, lines 350–353; §1 lines 98–99; D-062.

D-062 records a cost: "Whoever writes the line chooses the issue. `pnpm meta` reads no network (D-022), so it cannot
tell whether #n exists or belongs to this work." The document does not carry it. Its limitation says MS1 checks
"that it points at a comment on the right issue" (line 350), which since 0.2 is the issue the line itself names
(`check-lines.mjs:71`, `parts.record ?? at.issue`). A `Ran: … · → #n … pass` with a comment on any issue in the
repository reads as a recorded run, and under a bare ` · #13` marker the repository is not compared either
(line 353). The only reader that could notice is `/close-milestone` reading the linked comment, and §6 does not say
it checks that #n belongs to the item.

**Proposed resolution.** Add a Known limitations bullet quoting D-062's cost, reword line 350 to "a comment on the
issue the line names (its `→ #n`, else the marker's)", and say whether `/close-milestone`'s read of the comment is
expected to judge that #n belongs to the item, or only that the comment says what the line says.

### AR-2 — 0.2's Contract has no Acceptance or Verify line

**Where:** F-09, §1 lines 92–106, §2 lines 145–155, §3 lines 185–210 against Acceptance lines 389–456 and Verify
lines 458–471.

0.2 moved the `Version:` because the Contract changed (D-041), but every Acceptance block is the 0.1 set: none says
what a `→ #n` line, a near part, a part over the 500-character cut, `· by: you`, `· after`, the `you` / `you or an agent`
rule or the owed-only Next line must do. The behaviour is tested (`scripts/milestones.test.mjs` near line 489, and the
status fixtures `owed-after`, `owed-by-you`, `owed-record`, `owed-only-local`, `owed-only-staging`), and the Verify
commands already run them, but the document names none of them. An execution issue embeds the Contract and Verify,
so a later change to this reader inherits no falsifiable line for the 0.2 behaviour (L-01).

**Proposed resolution.** Add three Given/When/Then blocks naming the existing tests and fixtures: a `Ran:` line with
`→ #30` whose URL is a comment on the marker's issue is unreadable and one on #30 reads; a near part
(`staging by: you`) is unreadable and owed; `owed-only-staging` and `owed-only-local` give `You.` and
`You or an agent.` on the Next line. No new test is needed for any of them.

### AR-3 — §1 says the comment goes on the item's issue in one bullet and on #n in the next

**Where:** F-09, §1 lines 107–112.

Line 108–109: "a check one of their PRs defers is still owed by the item's issue: the comment is posted there, and
that issue stays open (§6)." Line 110 and D-062 say a `→ #n` line's comment is posted on #n, and a comment on the
item's issue does not count for it. A reader of line 108 alone writes the comment where the `Ran:` line will not read.

**Proposed resolution.** Line 108: "the comment is posted there, or on #n for a `→ #n` line, and the item's issue
stays open (§6)."

### AR-4 — MS1's header and known-bad fixtures do not hold the `→ #n` case §4 now names

**Where:** F-09, §4 lines 220–233.

§4 says the two findings are "documented in its header" and now describes `checks/unreadable` as a URL "not a
comment on the issue its `→ #n` part names, else on the issue in the item's marker". MS1's header
(`ms1-milestones.mjs:39–44`) still says the URL is "a comment on the item's issue" and names no part, no near part and
no 500-character rule. The known-bad fixture list (lines 230–233) is unchanged, and `git grep -F -e "→"` under
`ci/fixtures/known-bad/ms1` finds only the template's status arrow: no fixture has a `→ #n` line. The case is held only
by `scripts/milestones.test.mjs`, and MS1's finding message (line 132 of MS1) is the one place that names the parts.

**Proposed resolution.** Either say in §4 that the `→ #n` and part cases are held by `scripts/milestones.test.mjs`
and MS1's message, not its header or fixtures, or plan the owner-only change that adds a `→ #n` row to
`ran-unreadable` and updates the header (a `ci/**` edit under `## Gate changes`).

### AR-5 — A failed run can say it waits on an issue

**Where:** F-09, §1 lines 95–96 and 101–102; §3 table lines 190–195.

§1 says `· after` is "removed once the wait is over", and also that "A `Ran:` line takes the same parts before its
date". A run that happened means the wait was over, yet a `Ran: … · after #12 … fail` line reads
(`scripts/milestones.test.mjs` accepts `Ran: a — staging · after #12 · → #30 …`), and status builds a failed row's
`waits` from it the same as an owed row's (`ci/status.mjs`, `row()` reads `after` from `cs[0]` for every kind). The
failed row then prints "It waits on #12", and a row that waits is not offered in parallel (the `owed-after`
fixture's note): a check to fix and re-run is held back by a wait that already passed.

**Proposed resolution.** Argue one of: a `Ran:` line takes only `· by: you` and `· → #n` (an `after` on it is a near
part); or `after` is read on a `Ran:` line but a failed row never waits. Either way §1 and §3 say which.

### AR-6 — A pass clears a fail whatever its parts

**Where:** F-09, Known limitations lines 377–378.

"The environment is not compared: a pass anywhere clears it." Since 0.2 the parts are not compared either:
`owing()` pairs by `check` text alone (`check-lines.mjs:80–88`), and `scripts/milestones.test.mjs` asserts "a pass
clears a failed run whatever the parts". So a pass whose comment is on the item's issue clears a fail recorded on
`→ #30`, and the reverse.

**Proposed resolution.** Extend the bullet: "Neither the environment nor the parts are compared: a pass anywhere,
on any issue, clears it."

### AR-7 — The Next-line condition is stricter in words than in code

**Where:** F-09, §3 line 210.

"every started item has check lines ..., none of them is an unreadable or failed one". Status tests what each item
still owes (`ci/status.mjs`, `left` built from `owing()`), so a `Ran: … fail · bug #n` line, or a fail with a later
pass, is a failed check line that does not stop the owed-only Next line. A reader of §3 would expect the old line.

**Proposed resolution.** "none it still owes is unreadable or failed (a fail settled by a named bug or a later pass
does not count)".

### AR-8 — Stale provenance beside the 0.2 claims

**Where:** F-09, Contract line 64; Changes lines 507–508.

The Contract's only evidence line is `Verified against: 6587d4e 2026-09-30`, and it describes the tree before this
feature was built ("`excerpt()` is private to it", MS1 has "no Contents findings"), both false now. The 0.2 text in
§1–§3 cites PR #745 and PR #748 by number, with no sha or date of its own (L-18). And the Changes entry dated the same
day as 0.2 says "§1 does not say so yet; #749 writes it", which this version contradicts.

**Proposed resolution.** Keep the 2026-09-30 line, labelled as the spec-time check, and add
`Verified against: <sha> 2026-12-13` for the §1–§3 claims, naming the files above. Fold the CHANGED · built (#706)
entry into the 0.2 MODIFIED entry, or drop its "does not say so yet" clause.

### AR-9 — Fit leaves out the second new reader

**Where:** F-09, Fit lines 59–60, and What is reused lines 327–328.

`New:` names only "the comment-URL pattern". #706 added a second piece of reading nothing else did: the parts grammar
and its near-part guards (`PARTS`, `NEAR_PART`, `MISPLACED`, `readParts()` and `partsCut()` in
`ci/checks/lib/check-lines.mjs:19–43`).

**Proposed resolution.** Add it to `New:`, with the search made before #706 if one was, or say none was.
