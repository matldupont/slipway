# Adversarial review — dev/features/owed-decisions.md (F-15) 0.5

Reviewed: dev/features/owed-decisions.md @ c74fdf3c8209c38810a19aea4cc1f3af9f0ab4de
Version line: Version: 0.5 (2026-12-21)
Supersedes: docs/reviews/2026-10-14-owed-decisions-0.1.md
Supersedes: docs/reviews/2026-10-14-owed-decisions-0.2.md
Supersedes: docs/reviews/2026-10-14-owed-decisions-0.3.md
Supersedes: docs/reviews/2026-10-15-owed-decisions-0.4.md
Review date: 2026-12-21
Status: for argument — nothing here is a decision until the owners resolve it

> R1 checks `Reviewed:` and `Version line:` against the tree. A review whose version line is no longer in the
> document is stale and turns CI red, until a current review of the same document names it in `Supersedes:`.
> Copying the line is the point: it cannot be transcribed without opening the file under review. A review of
> a revised document adds one line under `Version line:` for each earlier review of that document, written
> as `Supersedes: docs/reviews/<file>`. When the document was moved or renamed, that includes each review whose
> `Reviewed:` path no longer exists and was this document's.

Scope: the whole document, with most of the care on what 0.5 changed (Contract §5, Contract §9, the Acceptance and
Verify lines that go with them, and the Changes line). It was read against D-064, the 0.4 review and the code at the
same commit: `ci/checks/meta/dc1-decisions.mjs`, `ci/checks/lib/open-decisions.mjs`, `ci/checks/lib/decisions.mjs`,
`ci/checks/lib/decision-text.mjs`, `ci/checks/lib/decision-lines.mjs`, `ci/checks/lib/milestones.mjs`,
`ci/checks/lib/owed.mjs`, `scripts/decisions-surface.test.mjs`, the DC1 fixtures, and the `/kickoff`, `/clarify`,
`/close-milestone` and `/sync-slipway` skills. Small scratch projects with invented ids probed the check; each result is
quoted under its finding.

What holds: the five new rows of §5 do what their "when" column says for the cases the document names. The skeleton,
test-milestone, reopened, uncited, unreadable, stray and folder cases of Acceptance each have a test that passes, and the
positive control is green with the new fixtures. §9's `/kickoff` sentence is in the skill and pinned.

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
| AR-1 | `decision/open` passes an open decision whose heading its narrower reader does not recognise, though §2's reader counts that heading as an entry | S1 | owner | the `decision/open` guarantee of D-064 | |
| AR-2 | A `Reopens when:` that has fired on a decided decision fails nothing, and §5 records the owner's no only for `Closes when:` | S2 | owner | — | |
| AR-3 | `decision/uncited` counts an item marked `moved to M<n>#<k>`, so a closed milestone that did not build the feature turns the check red | S2 | owner | — | |
| AR-4 | §6 still has status say an unreadable or stray condition "blocks nothing", and an open decision "nothing status tracks", while §5 fails the build on them | S2 | owner | — | |
| AR-5 | `/clarify`'s two exits lead an open decision into `decision/open`: prose beneath the heading, and a parked question tracked by a `PD-` entry | S2 | owner | — | |
| AR-6 | §7 does not say that the first run after a sync can now be red, and D-064's count before the merge has no line in the document | S2 | owner | D-064's count | |
| AR-7 | The seven findings of the 0.4 review still stand in 0.5, two of them S2 | S2 | owner | — | #492 |
| AR-8 | The `open — reopened <date>` exemption trusts any date, and a killed milestone turns `decision/open` green again | S3 | owner | — | |
| AR-9 | Stale or missing lines around 0.5: the fixture table, Fit, §2, §5's wording, Known limitations, Build map, `Verified against:` | S3 | owner | — | |

Tracker is the issue (`#n`), `OD-` or `D-` id a finding became, filled when the owner files it — so the
finding and the work that resolves it point at each other.

No finding is S0. AR-1 is S1 because it breaches a principle the document itself cites (decision-defaults §4: a check that
cannot tell never passes); the reason is under the finding.

## Findings

### AR-1 — An open decision passes the gate when its heading is not in the one shape the open reader takes

**Where:** F-15, Contract §5 (the `decision/open/<id>` row, line 237, and lines 244–246), Contract §2 (lines 157–161).

§5: "the decision is open, its entry has no readable `Reopens when:` or `Closes when:` condition …" gives exit 1. It then
says each row "reads what status lists, through one reader: `lib/open-decisions.mjs` for the open ones, §2's for the rest".
§2 says the two readers differ: "a `### PD-3 — … *(open)*` is an entry here and not an Open decision line there, a known
difference until status reads open decisions through this module (Out of scope)". At 0.4 that difference cost a missing
status line. At 0.5 it decides whether a gate fails, and §5 does not mention it.

A scratch record with M2, a bet, active and eight headings gave `scanned … (8 entries)` and `decision/open` for two only.
These four are open to a reader, are entries to §2, and pass in silence:

- `### PD-2 — level three *(open — week 1)*`
- `## PD-3: colon *(open — week 1)*`
- `## PD-4 — capital *(Open — week 1)*`
- `## PD-5 — bracket *(open — week 1 (see D-005))*`: the reader stops at the first `)`

`## PD-7 - hyphen *(open — week 1)*` passes too. Status lists none of them either, so nothing anywhere says they are open.
The bracket case needs no typo: a status that cites another decision is ordinary writing. This is S1 and not S2 because
§5's own "broken" row and the Threat model cite decision-defaults §4 ("It never passes" when a value is not recognised),
and because D-064 promises that an open decision fails.

**Proposed resolution.** Take "open" from §2's entries: an entry is open when its first status clause starts with `open`,
case folded, whatever the heading level or separator. Status and `decision/open` both read that, and §2's "known
difference" goes. If the readers stay apart, an entry with no status `openDecisions()` or §2 can read (`decided`,
`accepted`, `open`, struck through) needs its own finding, and §5 has to say so. Add the bracket, level-three and capital
cases to Acceptance and to the `open-past-skeleton` fixture.

### AR-2 — A decision that asked to be re-read, and was not, fails nothing, and nobody recorded that choice

**Where:** F-15, Contract §5 (lines 244–249), Acceptance (the "`Closes when:` has happened" block); D-064.

§5: "what the record owes fails at a milestone event, where status alone left it to wait", and "A decision whose closing
condition has happened is no finding: it constrains no new work, so status only reminds (the owner, 2026-12-21)". A fired
`Reopens when:` on a **decided** decision is the opposite case: §6 says it blocks "anything new … built on D-17". §5's
known limitation covers only an **open** decision whose event has happened. D-064's list has no line for it.

A scratch record with `Reopens when: M2 is active` on a decided entry, M1 and M2 closed and M3 active: DC1 passes with no
warning, while status asks for the re-read. The owed table in `ci/checks/lib/owed.mjs` gives this kind the backstop "P1
decision/awaits-outcome on the pull request that closes the named issue", which holds issue events only; doc, review,
shipped, milestone and date events have none. So the one debt that constrains later work can wait until the project ends,
which is the problem D-064 states.

**Proposed resolution.** This is the owner's question, in the words D-064 used for the other lines: when a decision's
reopening event has happened and nobody has re-read it, should the checks fail once a later milestone goes active, or
should status only remind? Record the answer in D-064, and give §5 a row or a sentence for it. Either way, narrow "what the
record owes fails at a milestone event" to what fails.

### AR-3 — An item moved to another milestone counts as built by the one that closed

**Where:** F-15, Contract §5 (the `decision/uncited` row, line 238), Contract §4; D-064, third line.

The row fires when "a closed milestone has a Contents item citing `F-<n>`". D-064 says "once a milestone that **builds**
the feature has closed". The two differ for a moved item: `docs/milestones/TEMPLATE.md` says it "keeps its line and ends it
` · moved to M<n>#<item>`", so the closed milestone still cites the feature it did not build.

A scratch project with M2 closed holding `1. build deposits (F-07) · moved to M3#1`, M3 shaping holding the item, and an
uncited `Amends: F-07` gives exit 1, `decision/uncited/PD-1/F-07`. The detail says "M2 built F-07 and is closed", which is
false. Status already leaves moved items out (`moved()` in `ci/checks/lib/milestones.mjs`); this reader does not.

**Proposed resolution.** §5: "a closed milestone has a Contents item citing `F-<n>` that is not marked as moved". The reader
calls `moved()`. One acceptance line: a moved item in closed M2 gives exit 0, and exit 1 once M3 closes.

### AR-4 — Status says "it blocks nothing" about the lines that are failing the build

**Where:** F-15, Contract §6 (lines 291–322), Contract §5 (lines 237–240).

§6: every line carries "**what it blocks**". For the unreadable line it fixes the words "blocks nothing: nothing reads
these until then". §5 at 0.5 makes the same entries exit 1 once a milestone is closed, so after the first close the
sentence is false, and before it the line hides the deadline. A scratch project with M1 closed and M2 active, which DC1
fails on four findings, prints in status:

- open decision: "It blocks nothing status tracks."
- unreadable: "It blocks nothing, because nothing reads it until then."
- stray: "It blocks nothing, because nothing reads it until then."
- owed citation, no doc: "It blocks the feature's shaping.", with nothing about the closed milestone

The plan built from these lines (F-17) sorts by what each blocks, and the first three sit in its last rank. The person told to look at
status first is told that what keeps their pull request red can wait.

**Proposed resolution.** §6 says what each line blocks before and after its event: "the next milestone going active" for an
open decision, "the first milestone closing" for an unreadable or stray condition, "{M} closing" for an uncited amendment,
and "the checks, now" once the event has happened. Status takes the overdue set from the same reader DC1 uses. One status
fixture per state.

### AR-5 — `/clarify`'s ways out leave an open decision failing

**Where:** F-15, Contract §9 (the `/clarify` sentence, lines 437–440), Contract §1 (the heading-clause paragraph), Contract §5.

§9 at 0.5 says of `/kickoff`: "prose alone leaves the decision open, and §5 fails it (D-064)". The next sentence keeps
`/clarify`'s exit as it was: "it removes the clause from the heading and keeps the condition as body prose beneath, where
the sync note counts it". For an open decision that turns `decision/unreadable` into `decision/open`, and the fix text of
`decision/unreadable` recommends it ("move a condition no event fits into the entry's prose"). A scratch
`*(open — by M4)*` with "Revisit when the vendor confirms." beneath and M2 active gives exit 1.

The second route is parking. §9 says "a parked question that becomes a decision writes the same lines". The skill says that
only of an **answered** question. For a parked one it takes "a … `decisions.md` `PD-` entry" as the tracker and a
`by M<n>`, with no word about a `Reopens when:` line. A question parked by M4 through a `PD-` entry therefore fails at M2,
two milestones before the date the owner gave.

**Proposed resolution.** §9: for an open decision `/clarify` offers an event or a date, never prose alone, as `/kickoff`
does; the prose exit is for a decided one. A `PD-` entry that tracks a parked question carries `Reopens when: M<n> is
active` or a date that matches its `by`. Both sentences go into the skill and its pin, and the fix text of
`decision/unreadable` says which exit fits which status.

### AR-6 — The first run after a sync can be red, and the document neither says so nor carries D-064's count

**Where:** F-15, Contract §7 (lines 360–393), Contract §9, Verify, Build map; D-064 ("On a sync …").

§7 is the section that tells a project what happens on its first run. It still promises lines in status and one position
finding: "each clause status cannot read is in the grouped line, and each that fires is a line". D-064 says otherwise: "On a
sync, a project already past one of these events goes red until each item is fixed." A project past M2 meets
`decision/open` for each week-1 decision it never settled, `decision/unreadable` for each old heading clause, and
`decision/uncited`, all in the pull request that takes the sync. `/sync-slipway` needs `pnpm meta` green before that pull
request and says nothing about these findings or whose answers they need.

D-064 also sets a condition: "the items are counted on a real project before the merge, and a large count comes back to the
owner before the release". Verify, Acceptance and the Build map hold no line for it, so it rests on someone remembering it.
F-15 exists to remove exactly that. The skills that cause the events are not in §9 either: `/close-milestone` closes a
milestone, which starts four of the rows, and its §2 names K1's parked questions but not these.

**Proposed resolution.** §7 gains one bullet: what goes red on a first run, for which projects, and that `sync --plan` or
`/sync-slipway` names the items and asks the owner about the open decisions in one batch. Verify gains the count as a step
whose result (a number only) goes in the pull request. §9 names `/close-milestone`: before `status: closed`, list what DC1
only warns about today.

### AR-7 — 0.5 moves the version past the 0.4 review and leaves its findings in place

**Where:** F-15, Contract §3 (line 202), Contract §7 (line 381), Contract §5, Contract §6, Known limitations;
`docs/reviews/2026-10-15-owed-decisions-0.4.md`.

#492 holds the 0.4 findings, and its acceptance asks that each is "fixed in the doc (at its next version, with a review)",
fixed in the code, or written into Known limitations. 0.5 is that next version. Its Changes line names none of them, and
this file supersedes the review that explains them. Both S2 findings were run again at this commit:

- **0.4 AR-1.** §3 says `is reviewed` does not fire while "the same decision's `Amends: F-<n>` is owed", because the review
  "is then of a doc that does not carry the amendment". A Contents line that names the decision clears "owed", so the
  condition fires on a doc that never names it. Status asked for the re-read in the scratch case.
- **0.4 AR-2.** §7 says the counts take every issue condition "readable or not". `Closes when: #12 lands or the vendor
  moves` is not on DC1's waiting line; only the fully readable one is.

0.4's AR-3 to AR-7 (S3) stand too. For AR-3, 0.5 replaced the wrong count with "Contract §5's cases" and left the missing
row out of the table (AR-9).

**Proposed resolution.** Either settle them in this version, which is already moving, or add one Changes sentence that says
#492 keeps them and why. For the first, 0.4's own proposals stand: gate on the doc naming the decision, and write "every
readable condition" in §7.

### AR-8 — Two ways an overdue open decision stays green that the known limitation does not name

**Where:** F-15, Contract §5 (line 237, line 247, and the known limitation at lines 248–249).

1. The reopened date is compared as text and never checked. `*(open — reopened 2099-01-01)*` and
   `*(open — reopened 2026-99-99)*` pass with M2 closed and M3 active. §3 treats an invalid day in a condition as
   unreadable; this date gets no such test. The rule also uses the appetite's planned start: a decision reopened on
   2026-03-05 passes under an active M3 planned from 2026-03-02, even when M3 went active after the reopening. D-064's
   reason ("the work under way when it reopened is not stopped") does not cover that.
2. "a killed one is no event" means an open decision that fails under active M2 passes again once M2 is killed. §3 treats a
   killed milestone as one that "came through active".

**Proposed resolution.** An impossible date, or one after today, is no exemption. Write the other two into the known
limitation if the owner accepts them.

### AR-9 — Lines 0.5 left stale or did not add

**Where:** F-15, Fit, Contract §2 and §5, Known limitations, Acceptance, Build map, `Verified against:`.

- §5's fixture table has eight rows; `ci/fixtures/known-bad/dc1/` has nine folders. `position-no-feature` is missing, and
  Acceptance and Verify now point at the table as the list.
- Fit's `New:` does not name `ci/checks/lib/open-decisions.mjs`, and §2 still says every reader calls the one module.
- §2 sends the reader difference to "(Out of scope)", which has no such line, and cites `ci/status.mjs:119`, a pattern that
  0.5 moved out of that file.
- §5 quotes "PD-3 names M2 item 4 (line 212). Items move when a milestone is reshaped". DC1 prints "A decision names M2
  item 4 (line …), and items move when a milestone is reshaped." The 2026-10-15 Changes line covers §6's quotes, not §5's.
- Known limitations: 0.5's own limitation sits in §5, not in that section. The bullet that an `Amends:` line with no doc
  "stays listed … and it can be a long time" does not say that it now fails once a milestone citing the feature closes. The
  deletion bullet names P1 only; deleting the line is now also the cheapest way to clear three of DC1's findings.
- Slipway's own tree has no closed or active milestone past the skeleton, so DC1's green run on it exercises none of the
  milestone rows. The uncited `Amends:` lines status lists there (D-044, D-052, D-053) reach no deadline. Worth one known limitation.
- The Build map has no step for #791, and no `Verified against:` line covers the code claims 0.5 adds.

**Proposed resolution.** One edit, in the same version as the findings above.

## Not checked

- The pull request's text, the session that wrote 0.5, and any count on a real project.
- `scripts/report.test.mjs`, known to fail at this commit, and a full `pnpm meta` or `pnpm verify`.
- One security-side note was handed over outside this file (count: 1).
