---
prd-ref: D-050
status: draft
---

# F-17 — Parallel plan: `pnpm status` names the work that can start now, who does it, and what waits on you

Version: 1.0 (2026-12-29)

The line above is the one a `/review-doc` review quotes. Any edit inside the Contract, Acceptance or Verify
below moves it, in the same commit, bar the sha and date of a `Verified against:` line; a single acceptance block the owner
confirmed (`/log-bug`) is the one change that leaves it.

## Problem

**Job:** when I or an agent sit down at a project on slipway and ask "what's next", I want status to name the
ticket I can start now, what else can run beside it and who does each, and what is waiting on me, so I don't
have to work out from memory what is safe to start and what is urgent.

`pnpm status` names one step of the path on its Next line (`ci/status.mjs:379`, `next()`). Anything else owed
lands in one of two places, and neither says what to do with it:

- **Also unblocked** (`:422`–`:435`) holds three fixed cases: the skeleton beside an untested value risk, the PRD
  with no review, open questions. Work that can be done now and blocks something later never appears there. Two
  of the three also print a second time under Needs attention (`:432` and `:468`; `:434` and `:480`).
- **Needs attention** (`:467`–`:484`) is one list in a fixed order of kinds. Most of its lines do not say who acts,
  what they block or whether they wait on anything. An existential risk that must have a result before the next
  milestone sits beside a parked question that needs nothing, and both read the same. Only the lines F-15 added
  (`ci/checks/lib/decision-lines.mjs`) and the feature-review lines say who acts and what they block.

**Evidence, in the owner's words and dates.**

- 2026-10-14 (#445): status should be clear about what can safely, and efficiently, be done next in parallel with
  its Next line.
- 2026-10-15 (#445): work parked in an open pull request is invisible to status. A spec whose review went stale sat
  in a draft pull request with its check red, and the owner learned it only by opening the pull request. Status
  reads files on `main`, offline (D-022), so nothing waiting on the owner in a pull request reaches them.
- 2026-10-23, on a project on slipway in its build loop: Next said only "finish the milestone's open issues", so
  neither a pane nor an agent asked "what's next" could name which ticket to pick up. Needs attention was a flat
  list, so the agent ignored it, though some lines were things the owner could do at once (owed checks on two
  issues).

**Why now:** #379's order puts this in the 0.1.7 group, and the owner asked on 2026-10-23 for the shape now so the
build starts right after 0.1.6. Workaround today: the owner reads `pnpm work-order` (F-07), which picks ready issues
from GitHub but knows nothing of what status owes, and Needs attention, which ranks nothing.

**Verdict: PROCEED**, as #445's six proposals in the shapes the owner picked on 2026-10-23, recorded as D-050 (Open
questions).

| option | for | against | verdict |
|---|---|---|---|
| do nothing | nothing new | "what's next" stays the author's memory; agents ignore a flat list | rejected |
| one plan from status's owed list and a short read of the owner's GitHub work (the ask, shaped) | answers "which ticket, and what waits on me" in one place, at session start | one network read in the hook; one more module | **proceeds** |
| send people to `pnpm work-order` | exists; already picks ready issues | a page nobody opens at session start; it knows nothing status owes, so its picks and status's Next disagree | rejected: the page reads the same plan instead (§3, §10) |
| rank Needs attention, keep it offline | no network | the build loop's next ticket and every pull request waiting on the owner stay invisible | rejected |
| cache GitHub's answer in a file | works with no network | a stale list reads as current; one more file to keep safe | rejected (the owner, Q3) |

## Fit

What this feature takes from the product it joins.

Reuses:
- `collect()` and its picks in `ci/work-order.mjs` and `realGh()`, now in `ci/checks/lib/gh.mjs` (F-07): the active milestone's issues read through
  `gh` (fixed arguments, no shell, the trusted PATH), a leaf's state (open, done, dropped, in a pull request), its
  `Blocked by:` and its readiness. The picks move to one shared function both read (§3, §10).
- `touches()`, `overlap()` and `blockers()` in `ci/checks/lib/issue-body.mjs`: the `Touches:` line and the overlap
  rule (a false overlap is the safe mistake; unknown overlaps everything).
- `trustedGit()` in `ci/checks/lib/manifest.mjs`: how a check runs git on the repository; the local branches are read
  through it (§5).
- `decisionLines()` in `ci/checks/lib/decision-lines.mjs` (F-15 §6): the line form this feature extends to every
  line, who first, "It blocks …. It waits on …." last.
- `STEPS` and `whoLine()` in `ci/checks/lib/steps.mjs` (#385, F-16 §2): who does each step and how long.
- `nextFormBreaks()` in `ci/checks/lib/next-form.mjs` (F-16 §2): every new Next line holds the form.
- `owedReviews()` and `SPEC_PATH` in `ci/checks/lib/spec-review.mjs`, `reviewProvenance()` and `quotedVersion()` in
  `ci/checks/lib/review-header.mjs`: whether a feature doc's version has a current review, as P1 and R1 read it;
  applied here to the doc and review texts at a pull request's head.
- `owing()`, `contents()`, `marker()` and `started()` in `ci/checks/lib/milestones.mjs`: an item's owed checks and
  its issue.
- The `--refresh` pattern in `ci/status.mjs:76`–`84`: work in a child process killed at a limit, so a read that
  never returns cannot hold the hook.
- `escapeControl()` and `excerpt()` in `ci/checks/lib/report.mjs`, status's `named()`, and `escapeShown()` in
  `ci/checks/lib/html.mjs` for the page: how each prints.
- The `needs-shape` label `.github/workflows/issue-shape.yml` sets on an issue whose body fails I1.
- S1's `expect.json` form (`ci/checks/meta/s1-status.mjs`) and work-order's stubbed `gh` in
  `scripts/work-order.test.mjs`: fixtures and recorded GitHub answers, so no test calls GitHub.

Numbers:
- The counts on the GitHub line (the owner's open pull requests, everyone else's, the owner's and everyone else's
  issues marked `needs-shape`) are computed once, in `ci/checks/lib/github-state.mjs`; status and the page print them.
  Each list's "and N more" is counted where that list is built.
- The cap (3, the main step included) is one constant in `ci/checks/lib/plan.mjs`; it took the place of work-order's `PICKS`.
- The 2 days after which a quiet claiming branch is named stale is one constant in `ci/checks/lib/github-lines.mjs`.
- The count of open pull requests from this repository's own branches by another account (#535) is computed once, in
  `ci/checks/lib/github-state.mjs`.

New: `ci/checks/lib/plan.mjs`, the planner. Nothing today ranks what status owes, judges whether two pieces of
work collide, or tells the owner's work from an agent's: before step 5 work-order judged collision for milestone issues
only, and status not at all. `ci/checks/lib/github-state.mjs`, the read of the owner's open pull requests and branches,
`ci/checks/lib/github-lines.mjs`, which turns that read into status's lines and the plan's inputs, and
`ci/checks/lib/head-checks.mjs`, which says whether the needed checks passed on a head commit:
work-order reads the issues of milestone items and which pull request names each, never a pull request's
readiness, checks or changed files, nor a branch.

## Contract

Verified against: a9aa578f 2026-12-29 — 1.0's code claims (step 5, #542), with step 5's own changes: `ci/status.mjs`
(the owed list, the main step, the lesson reviews' line, `--plan`), `ci/work-order.mjs`, `ci/checks/lib/gh.mjs`, `ci/checks/lib/plan.mjs`,
`ci/checks/lib/github-state.mjs`, `ci/checks/lib/github-lines.mjs` and `.github/workflows/ci.yml` (the `meta` and
`verify` jobs of §6). 1.0 is "as built" (the owner, 2026-10-26): where this text and the code disagree, the code wins.

Verified against: 29fb3504 2026-12-25 — 0.16's code claims, read in `ci/checks/lib/github-state.mjs` and
`github-lines.mjs`. The needed checks 0.16 adds are new in the pull request that carries it.

Verified against: be84d0ea 2026-12-22 — 0.14's code claims, read in `ci/checks/lib/github-lines.mjs`. The wording 0.14
and 0.15 change is new in the pull request that carries it.

Verified against: e69ca8ef 2026-12-21 — 0.13's code claims, read in `ci/status.mjs`, `ci/checks/lib/owed.mjs`,
`decision-lines.mjs`, `open-decisions.mjs` and `register.mjs`, and the checks K1, MS1, R1 and DC1. The checks 0.13 adds are
new in the pull request that carries it.

Verified against: 12e5239 2026-12-16 — 0.12's code claims, read in `ci/work-order.mjs`, `ci/checks/lib/github-lines.mjs`,
`github-state.mjs` and `owed.mjs`.

Verified against: 9ffe5455 2026-12-15 — 0.11's code claims, read in `ci/status.mjs`, `ci/checks/lib/github-lines.mjs`
and `ci/checks/lib/owed.mjs`.

Verified against: 4d7fa31b 2026-12-15 — 0.10's code claims, read in `ci/status.mjs`, `ci/checks/lib/owed.mjs`,
`plan.mjs` and `ci/checks/meta/k1-frame.mjs`.

Verified against: af1be39 2026-12-14 — 0.9's code claims, read in `ci/status.mjs`, `ci/checks/lib/github-lines.mjs`
and `github-state.mjs`.

Verified against: 6043360 2026-12-14 — 0.8's code claims, read in `ci/status.mjs`, `ci/checks/lib/github-lines.mjs`,
`github-state.mjs`, `owed.mjs`, `ci/work-order.mjs` and `ci/checks/meta/i1-issue-shape.mjs`.

Verified against: a1b9622 2026-12-14 — 0.7's code claims, read in `ci/status.mjs`, `ci/checks/lib/github-lines.mjs`,
`github-state.mjs`, `plan.mjs`, `owed.mjs` and `spec-review.mjs`.

Verified against: bff0897 2026-10-25 (`main` has not moved since 2026-10-23). The code-state claims below were re-read
on `main` at that commit, and `gh help exit-codes` (4: "requires authentication") on 2026-10-25:
`ci/status.mjs` (`next()` at `:379`, Also unblocked at `:422`–`:435`, Needs attention at `:467`–`:484`, `--refresh`
at `:43`–`:48`, `--hook` at `:514`), `ci/work-order.mjs` (`PICKS = 3` at `:29`, `collect()` at `:91`, `gh pr list`
at `:109`, picks at `:140`–`:147`), `ci/checks/lib/issue-body.mjs` (`touches()`, `overlap()`: null overlaps all),
`ci/checks/lib/decision-lines.mjs`, `ci/checks/lib/steps.mjs` (`STEPS[4]` and `STEPS[5]` are `agent`),
`ci/checks/lib/next-form.mjs`, `ci/checks/lib/spec-review.mjs`, `.github/workflows/issue-shape.yml` (labels any
opened or edited issue whose body fails I1), `process/harness/hooks/session-state.sh` (runs `ci/status.mjs --hook`),
`scripts/report.test.mjs:78` and `scripts/harness-base.test.mjs:221` (gate tests that run `--hook`), `package.json`
(`status` runs `node ci/status.mjs --write`), `.claude/skills/work-ticket/SKILL.md` (296 lines),
`.claude/skills/log-feature/SKILL.md` (300 lines; the cap is 300). On 2026-10-23 slipway had 63 open issues: 48
carry a `Touches:` line and 37 of those parse (`touches()` returns entries).

Decisions this rests on, in words: status is computed, never hand-kept, and runs in every session's hook [D-020];
the work order is a local page over the milestone and GitHub state, and parallel-safety is declared at intake on the
`Touches:` line [D-022]; status reads the owner's GitHub work once at session start and on `pnpm status`, for the plan
only, all or nothing, and lists and steers by the owner's work alone; a claim is never released by age; what brings
the bot case back is a count status prints, never a sentence to remember [D-050, amending D-020 and D-022 for that
read; it reopens when #535 closes];
every status line says who acts, what it blocks and what it waits on [D-045, as F-15 §6 wrote it]; status's text
follows `process/writing.md` and the Next line holds its form [D-046]; owners get product questions in the project's
words [D-016]; project and GitHub text is printed only in safe shapes (#501).

### §1 An owed thing

Every line status prints for a person, bar the Next line and the state lines, comes from one owed thing:

```js
{
  kind,      // a key from §2's or §6's table
  key,       // unique in the run: kind plus the ids it names ("owed-check:M2:4")
  who,       // 'you' | 'you and an agent' | 'agent' | 'you or an agent' | 'fresh session' | 'nobody'
  text,      // the action and the reason: one to three sentences, as process/writing.md has it
  blocks: { rank, words, date },   // rank 1–5 (below); words: what it blocks, said in the line
  waits,     // null, or the key of another owed thing, or a fixed phrase ("its doc", "GitHub")
  files,     // the paths and globs it writes: an array, [] for none, or null for unknown
  self,      // absent, or the key of the work in progress this thing acts on ('pr:{n}')
}
```

Status prints `(who) {text} It blocks {words}. It waits on {waits in words, or nothing}.` A thing of rank 1 to 4
that waits on nothing and was not taken adds `It can start now, after the steps above.` before `It blocks`; rank 5
never does. `who: 'nobody'` prints no parenthesis: a parked question reads `Parked: … — nothing to do now. It blocks
nothing status tracks. It waits on #12.` The page (§10) renders the same things in its own form.

**Ranks**, soonest first:

| rank | blocks |
|---|---|
| 1 | the active milestone closing, or the checks, red now |
| 2 | a milestone going active (a value or existential risk, a design item, the PRD's approval), or the checks at a milestone event |
| 3 | a feature's shaping, review or build, or a pull request going ready |
| 4 | a date (a lesson's review-by), earlier first |
| 5 | nothing status tracks; the words still say what it is for |

Within a rank, the order is §2's table order, the order status prints kinds today. For the owner's own work this
gives a fixed order (the owner, Q4): an untested value risk before an open question.

**Who and the person rule.** `you` is the owner, and `yours` is `STEPS`' word for step 2. `agent`, `fresh session` and `you or an agent` are agent work:
agent sessions run side by side, so they collide by files only. `you and an agent` is both. The owner is one person:
the owner is busy when the main step's who, from §4's table, which takes `STEPS` for the cases it does not list, is
`you`, `yours` or `you and an agent`. Status never offers two of the owner's things at once, the main step included (the owner, Q1). Shaping a
Contents item is the owner's work and an agent's: the owner answers `/log-feature`'s questions (the owner, AR-1).

### §2 Who, blocks and waits for every line

Each line status prints today keeps its action and reason, rewritten only where §4 says, and gains its facts. Paths
in this table are the files the thing writes.

| kind | the line today starts | who | blocks (rank) | waits on | files | backstop |
|---|---|---|---|---|---|---|
| `prd-review` | Run /review-doc docs/PRD.md | fresh session | the PRD's approval, which a milestone needs (2) | nothing | `docs/reviews/**` | R1 `review/missing` once the PRD leaves draft |
| `prd-approve` | Resolve the review's findings | you | the PRD's approval, which the next milestone needs (2) | nothing | `docs/PRD.md` | the owner's no (D-065): #378 decides when a PRD must leave draft |
| `agent-rows` | Fill each unfilled AGENT.md row | you | the checks, once a milestone is active (2); then red (1) | nothing | `AGENT.md` | MS1 `agent/unfilled` once a milestone is active or closed |
| `risk-test` | (from Also unblocked) Test the untested value risks | you | what `riskBlockedWords` names (2); red, in its own words, once a milestone past the skeleton is underway (1) | nothing | `docs/product/evidence/**`, `docs/product/FRAME.md` | K1 `risk/unresolved` when a milestone past the skeleton is underway |
| `build-ahead` | To build ahead of the risk | you | nothing: it is a choice, not owed (5) | nothing | `decisions.md`, `docs/product/FRAME.md` | none needed: a choice, not owed |
| `risk-tracker` | File the issue that runs each untested value risk | you or an agent | the checks, once a milestone past the skeleton is underway (2) | nothing | `docs/product/FRAME.md` | K1 `risk/untracked` once a milestone is underway |
| `skeleton` | (from Also unblocked) Activate the walking skeleton | agent | the skeleton milestone, which every later milestone builds on (2) | nothing | the skeleton's milestone file, each workspace package folder `discoverWorkspace()` reports, `package.json`, `pnpm-lock.yaml` (the owner, Q4) | none needed: the Next line's own step |
| `register` | Review register / Review finding | you or an agent | the active milestone its Blocks cell names, closing (1); else, once R1 fails on it, red (1); else the shaping milestones it names, closing; else the checks, once a milestone closes (2). A register nothing can read, a register with no Tracker column and no S0 or S1, and the line that counts what is not listed: nothing status tracks (5), bar that last one, which is as its findings are (2). The line that counts findings whose severity reads none of S0 to S3: as those findings are, since each counts as severe, or nothing status tracks (5) when each has a tracker | nothing | that review's file | R1 `register/untracked`, in a review of the PRD, once the milestone it blocks is closed, or any when it names none; the owner's no (D-065) for a register nothing can read |
| `feature-review` | Run /review-doc {doc} | fresh session | the feature's build tickets (3) | the `owed-citation` for that feature, when one is listed | `docs/reviews/**` | P1 `spec/unreviewed`; R1 `review/owed` once a doc has reviews |
| `design` | {id} has no design item / {id}'s Gate | you or an agent | {id} going active (2) | nothing | `docs/milestones/**` | DS1 `design/missing` and `gate/accessibility` when the milestone goes active |
| `design-frame` | docs/product/FRAME.md does not say where | you | every shaping milestone's design check (2) | nothing | `docs/product/FRAME.md` | DS1 `frontend/unrecorded` when a milestone goes active |
| `odd-id` | {file} has an id: line that is not text | you | red (1) | nothing | that milestone's file | MS1 `id/unreadable`, always |
| `existential` | Existential risk | you | the first bet ({id}) going active (2); red once a bet is active or closed (1) | nothing | `docs/PRD.md`, `docs/product/FRAME.md` | K1 `risk/existential` once the first bet is active or closed; K1 `risk/overdue` at an earlier deadline |
| `open-decision` | Decide / Answer | you | the checks, once a milestone past the skeleton is active, or, for one marked reopened, once such a milestone that starts after that date is active (2); then red (1). One with a readable condition: nothing until its condition happens (5) | nothing | `decisions.md` | DC1 `decision/open` once a milestone past the skeleton is active or closed |
| `owed-citation` | (F-15) Write what the decision … changes | you or an agent | the feature's review and build (3), or the feature's shaping when no doc carries the feature; red once a closed milestone built it (1) | nothing; "its doc" when no doc carries the feature | that doc and `docs/milestones/**`; unknown when no doc carries the feature | DC1 `decision/uncited` once a milestone that builds the feature is closed |
| `decision-reopens` | (F-15) Re-read the decision | you | anything new built on it (3) | nothing | `decisions.md` | P1 `decision/awaits-outcome` on the pull request that closes the named issue, for an issue event only; follow-up #818 for the other events |
| `decision-closes` | (F-15) Close the decision | you or an agent | nothing (5) | nothing | `decisions.md` | the owner's no (D-064): it constrains no new work, so status only reminds |
| `decision-unreadable`, `decision-stray` | (F-15) Say what should bring the decision back / Move each condition line | you or an agent | the checks, once a milestone closes (2); then red (1) | nothing | `decisions.md` | DC1 `decision/unreadable` and `decision/stray` once a milestone is closed |
| `decision-folder` | (F-15) Make {folder} a plain folder | you or an agent | red (1) | nothing | `decisions.md` | DC1 `decision/folder`, always |
| `open-question` | Open question: {file}:{line} | you | by file: the frame (2) for `docs/product/FRAME.md`; the PRD's approval (2) for `docs/PRD.md`; that milestone going active (2) for a milestone's file; the feature's review (3) for a feature doc; the checks, once a milestone closes (2), for any other; nothing status tracks (5) for a review or a killed milestone's file. Once K1 `question/open` fails on it, red (1) | nothing | that file | K1 `placeholder/present` for FRAME.md; F1 `placeholder/present` for the PRD; K1 `question/open` once the milestone event its document waits for has happened, for any other but a review |
| `owed-check`, `failed-check`, `unreadable-check` | Owed checks / Failed checks / Unreadable check lines (a header, then `#n · item k` lines, ending `result on #m` where the check line has `→ #m`) | you or an agent; you for an owed check in staging or production (#682), and for a check whose line says `by: you` | the active milestone closing (1) | the check line's `after #m` (`#m`) or `after deploy` (`a deploy`); else, for an owed check, the item issue's open `Blocked by` numbers, or `an unknown issue` with why when status cannot read them; else nothing (#706). Status never clears an `after` part: its row waits until the part is removed | the active milestone's file | MS1 `checks/owed` on a closed milestone, a failed `Ran:` line with no bug named included; MS1 `checks/unreadable` in any milestone |
| `parked` | Parked: | nobody | nothing status tracks (5) | its tracker | none | K1 `parked/deadline` once a milestone has closed (#612) |
| `lesson` | Answer {n} lesson reviews (one line for every `prose` or `declined` review due within 30 days; #741. Any other lesson gets its own line and never takes Next) | you | its date (4); slipway's own lesson past its date, and an unreadable reviews file: nothing status tracks (5) | nothing | the reviews file and each due lesson's file; the reviews file alone when it cannot be read | L1 `review/due` |
| `shape` | (§3) Shape item {k} of {id} with /log-feature {id}#{k} | you and an agent | the milestone's next builds (1, sorted as §3 says) | nothing | `docs/milestones/**`, `docs/features/**`, `dev/features/**`, `docs/PRD.md`, `decisions.md` | none needed: the Next line's own step |
| `github-unread`, `stale-claim`, `review-unchecked`, `branches-unread` | (§5) | you | nothing status tracks (5), or §5's words | GitHub, or nothing | none | none needed: status reads them from GitHub on every online run |
| `unplannable` | (§5) Split {id} item {k} | you or an agent | nothing status tracks (5) | nothing | none | none needed: status reads it from GitHub on every online run |
| `other-account` | (§5; the line is not built until #535) N pull requests from this repo's branches were opened by another account | you | nothing (5) | nothing | none | none needed: status reads it from GitHub on every online run |
| `blocker-unknown`, `blocker-closed` | (§5, #607) Correct or remove #{n} on #{m}'s Blocked by line / #{m} is held: PR #{n} closed unmerged | you | nothing (5), in §5's words: never offered In parallel, always in Needs attention | nothing | none | none needed: status reads them from GitHub on every online run |
| `item-not-found` | (§5, #607) Check item {k} of {id}: its issue #{n} is not found | you | the active milestone closing (1) | nothing | `docs/milestones/**` | the owner's no (D-065): status reads it from GitHub on every online run |
| `item-held` | (§4, #787) the close row's holds, one line each: Check item {k} of {id}: its issue is in another repository / Check #{n} (item {k} of {id}): it has a sub-issue in another repository / Finish #{p}, which names #{n} / Close #{n} (item {k} of {id}), or file what is left on it | you | the active milestone closing (1) | nothing | unknown: never offered In parallel, always in Needs attention | none needed: status reads it from the milestone file and GitHub on every online run |
| `merge`, `review-owed`, `red-check`, `needs-shape` | (§6) | §6 | §6 | §6 | §6 | §6; `red-check` is held by the pull request's own failing check, `review-owed` by P1 `spec/unreviewed`, the rest none needed |

**Backstop** (#612) is what holds the kind while it is open: the check that fails, `none needed` and why, the owner's no
with the decision that records it. `KINDS` in
`ci/checks/lib/owed.mjs` carries it as each row's `backstop`, and a test fails on a kind with none.

**A line a check will fail on says so** (#791, D-064 and D-065). Before the event, its blocks words name the event the
checks wait for, at rank 2: `the checks, once a milestone is active`, `the checks, once a milestone closes` or `the checks,
once a milestone past the skeleton is active`, or the milestone itself, going active or closing. Two lines block a
feature's work first and keep their rank-3 words until the event: an owed citation (the feature's review and build) and an
open question in a feature doc (the feature's review). From the event on, the words are *red*, as §2's table writes it:
`the checks, which stay red until this is done`, or `the checks, which stay red until it has a result` for an untested
value risk. A red line is rank 1, ahead of every ready build, since no pull request lands while the checks are red. A
register row that blocks the active milestone is rank 1 before its event too. `nothing status tracks` is only for a line
no check fails on. Status and the check read each kind through one reader in `ci/checks/lib/`, so they agree on what is
late. These words replace the ones F-15 §6 quotes at the end of its lines.

What each check of D-065 reads:

- **K1 `question/open`**: one finding per file, naming its lines. A milestone's file is due once that milestone is active
  or closed, and never when it was killed; a doc in `docs/features/` once a closed milestone's Contents cites one of its
  features in an item not marked moved; any other file under `docs/`, or a feature doc with no `F-<n>` heading, once any
  milestone is closed. A review never is. `FRAME.md` and the PRD keep `placeholder/present`. A marker its line does not
  close counts as a question.
- **K1 `risk/existential`**: a milestone past the skeleton, the first or a later one, is active or closed, and the risk
  has no Result and is not due before the first. FRAME's Impact cell starts with the word. The PRD's Resolves by column
  can put its test before the first bet; with no such column, or no PRD, the risk is due at the first bet, so deleting the
  column never turns the check off. A test milestone started for that risk, or a killed one, is no such milestone. A risk
  K1 already reports as `risk/unresolved` or `risk/overdue` is not reported twice.
- **R1 `register/untracked`**: an S0 or S1 finding with no tracker, in a review of the PRD's current version, once a
  milestone its Blocks cell names is closed. A finding whose severity reads none of S0 to S3 (`High`, `P0`) counts as
  severe. One that names no milestone, or only ids no file has or a killed milestone's, is due once any milestone is
  closed. A register with no Tracker column tracks nothing. A review of an earlier PRD version is read too when its
  `Review date:` is D-065's day or later, or cannot be read; each of its findings clears only with a tracker in its own
  row, since a newer review's row with the same ID may be another finding.
- **MS1 `agent/unfilled`**: one finding naming the rows. **MS1 `id/unreadable`**: nothing else is read from that file.

**The milestone a thing blocks** (#612). A thing that blocks a milestone going active or closing carries that
milestone's id in `blocks.milestone`: `design` its milestone, `existential` the first bet, `open-question` in a milestone's file that milestone, `risk-test` the shaping
milestones it holds (none once a milestone past the skeleton is underway), `register` each milestone its Blocks cell
names. §3 folds a thing whose every milestone is later than near. `parked` carries none: it is rank 5 and never a pick,
and its `by M<n>` deadline is K1's to hold (its backstop), so a parked question is always listed in full.

The F-15 lines keep their wording (three reviews fixed it), bar their blocks words (above) and the last sentence of the
unreadable line: `When no event fits, an open decision takes a date, and one already made has its condition moved into the
entry's prose.` `decision-lines.mjs` returns each as an owed thing
whose `text` is today's line less its two closing sentences, which §1 rebuilds from `blocks` and `waits` to the same
words. Also unblocked's PRD review and open-questions summary are dropped: the `prd-review` and `open-question`
lines already say them (the owner, Q4).

**Work in progress** is an open pull request by the owner, or a ticket a branch claims (§5). An open pull request's
files are its issue's `Touches:` entries together with its changed paths (the owner, Q1: `Touches:` is a guess made at
filing; the diff is what happened). A claim with no pull request has its issue's `Touches:`, or unknown. Pull requests
by anyone else are counted only: never read for files or text, and never in progress (the owner, AR-8). Paths read
from GitHub feed the overlap test and are never printed (§7).

### §3 The planner — `ci/checks/lib/plan.mjs`

One zero-dependency module with no `process.exit`. Status calls it, and `ci/work-order.mjs` asks status for the answer
(§10), so the page and status name the same main step and picks in the same order (the owner, Q2 and AR-2):

```js
plan({ main, owed, leaves, inProgress, shape, online, milestones }) → { main, parallel: [...picks], rest: [...owed], later: [...owed] }
```

A pick is an owed thing, a ready leaf or the shaping thing. `main`: the main step as §4 gives it, `{ who, files, issue?, kind? }`,
`kind: 'shape'` when it shapes an item. `owed`: §1's
things. `leaves`: the active milestone's leaves (ready or not, each with `touches` and whether it is claimed), empty
offline. `inProgress`: one `{ key, files }` for each piece of work in progress (§2), empty offline. `shape`: the first unstarted
Contents item, or null. `online`: whether GitHub was read. `milestones`: every milestone's `{ id, status }`.

**The main step, online,** on an active milestone with a numbered id, by work-order's order (the owner, AR-1): the
first ready leaf, in Contents then sub-issue order, that nothing claims and that overlaps no work in progress. Shaping
takes a place only when fewer than three builds are offered: with no ready leaf it can offer, the main step shapes the
first unstarted item; else shaping is offered beside them while the owner is free and a place is left. Shaping then sits among the three
places as work-order's shaping pick does today, so nothing is lost.

**The main step, offline,** is today's: shape the first unstarted item when there is one, since readiness cannot be
read; else §4's owed-checks row when it applies; else §4's "GitHub not read" row.

**Safe to run beside it**, all of these at once (the owner, Q1):

1. it waits on nothing open: its `waits` is null, or names a key no longer in the run;
2. its `files` are known (an array). Unknown is never offered in parallel; it can still be the main step;
3. its files overlap none of the main step's, none of any work in progress (bar the work its own `self` names: a red
   check or an owed review acts on its own pull request), and none of a pick already taken, by `overlap()`. `[]`
   overlaps nothing;
4. by the person rule (§1): a thing whose who is `you` or `you and an agent` is taken only when the owner is not busy
   and no such thing is taken yet;
5. its rank is 1 to 4. Rank 5 blocks nothing and stays in Needs attention.

Candidates are the owed things and the ready, unclaimed leaves other than the main step's, in rank order. A ready leaf
ranks 1 (it blocks the active milestone closing) and sorts after the rank-1 owed things, in Contents then sub-issue
order. Shaping (§2's `shape` row) sorts directly after the ready leaves and ahead of every rank-2 owed thing, so it
takes the owner's one place before a risk test or an open question does (AR-4 of the 0.2 review): work-order's
shaping pick, which this plan replaces, came straight after its builds. **At most 3 in all, the main step included** (the owner, Q2): In
parallel holds at most 2. The cap is this module's `CAP = 3`.

**Offline,** work in progress is not known. A pick offered while `online` is false ends with `Status did not read open
pull requests, so check them for the same files first.` before `It blocks`.

**Later milestones fold** (#612, D-050). Near is the active milestone and the next one after it, in id order, that is neither closed
nor killed; with none active, the first shaping milestone and the next one after it, the same two-milestone window. A
milestone's activation is a deadline, so what it needs shows before it goes active, and §4's existential-risk test is
still offered beside a shaping skeleton. An owed thing whose
`blocks.milestone` names only milestones later than near, each of them shaping, goes to `later`: it is never a
candidate, so never a pick, and never in `rest`. A thing that names a near milestone, a closed or killed one, or one no
file has is not later, and is planned as before. Ids compare as the readers compare them (`compareMilestones`), so
M1.1 sits between M1 and M2. A thing that waits on a folded thing still waits on it.

`rest` is every owed thing not taken and not folded, in today's Needs attention order; every thing of rank 1 to 4 that waits on
nothing carries `It can start now, after the steps above.`, those left out for their files included, and is never dropped (the owner, Q2 and Q4); a folded
thing is counted by §4's fold line instead.

### §4 What status prints

```
**Next:** {main step: 2 to 4 sentences, held to the form}
**Then:** {the step the lesson reviews displace, only when they take Next}

**In parallel:**
- (agent) Start #15 in a fresh session with /work-ticket 15. It is ready, and it shares no file with work in progress. It blocks the active milestone closing. It waits on nothing.
- (you or an agent) Run the owed check and comment its result on its issue: #12 · item 4 · 1 owed. It blocks the active milestone closing. It waits on nothing.

## Where things stand
- Step 0 · Bootstrap: done.
- Step 2 · Test the risk: in hand. Yours. It blocks every milestone past the skeleton. It waits on nothing.
…
- GitHub: read · 5 open pull requests of yours, 2 by other people (counted) · 3 issues of yours marked needs-shape, 4 by other people

## Needs attention
- {rest, each line in §1's form}
- {n} items for later milestones ({ids}).
```

**In parallel** replaces Also unblocked, which is removed (the owner, Q4). With nothing taken it is not printed.

**The fold line** (#612) is the last line of Needs attention, printed when §3's `later` holds anything: the things
that block only milestones later than near (§3). The line is
`{n} items for later milestones ({ids}).`, `1 item` for one, and `a later milestone ({id})` for one id. It counts every
folded thing, so none is dropped, and names each milestone they block, in id order. With nothing else listed it takes
the place of `nothing`.

**The Next line** keeps F-16 §2's text for every case but these. The who column is what the person rule reads (§1):

| case | Next line | who | the main step's files |
|---|---|---|---|
| shape an item (online and offline) | F-16's text, its last sentence `You and an agent, {STEPS[5].time}.` | you and an agent | `docs/milestones/**`, the feature docs folders, `docs/PRD.md`, `decisions.md` |
| a ready leaf (online) | `Start #{n} in a fresh session with /work-ticket {n}. It is ready, and it shares no file with work in progress. {whoLine(5)}` | agent | the issue's `Touches:`, or unknown |
| some leaf is ready but none can be offered, and the owner has an open pull request (online): every ready leaf is claimed, overlaps work in progress, or has unknown files | `Finish the open work on {id} ({#a, #b and N more}). No other issue of {id} can start beside it yet. {whoLine(5)}` | agent | the files of all work in progress, or unknown |
| the same, and the owner has no open pull request but a claim holds a leaf (online) | `Wait for the open work on {id}. Every ready issue of it is claimed or shares files with work in progress. You.` | nobody: waiting takes none of the owner's time (#771) | none |
| no leaf is ready (online), whatever else is open | `Clear what holds {id}'s open issues. None is ready, and the lines below say what each waits on. {whoLine(5)}` | agent | none |
| no leaf open, an item issue of this repository open, and no open item issue with a check not passed. The named issue is the first, in the order of the milestone's Contents, that qualifies: it has no sub-issue in another repository, at most 50 sub-issues, and no open pull request of yours naming it (online, #772, #787) | `Close #{n}, or file what is left on it as a sub-issue. Every sub-issue of it is closed. You.` | you | none |
| every leaf done or dropped, each item's own issue closed, and no sub-issue or item issue in another repository (online). An item that moved to another milestone is not live: it holds nothing, and its issue is never read. An item with more than 50 sub-issues holds the row, since status cannot read the rest (#787) | `Run /close-milestone for {id}. Every issue of it is closed. {whoLine(6)}` | you | `docs/**`, `decisions.md`, `process/lessons/**`, the feature docs folder |
| no leaf offered, no unstarted item, every started item not moved has check lines and nothing left but `Owed:` lines (online, an item with no check line is passed over when an item issue with an owed check is open and no leaf is, #772), at least one of them owed, and no check line sits under a moved or placeholder item (online and offline, #682) | `Run the {N} owed checks on {#a, #b, #c, and M more} ({environments}). Run each once its code has merged{ and its wait is over}, comment the result {on its issue \| where its row says}, and change Owed to Ran. Then run /close-milestone once its gate is green. {You \| You or an agent}.` | you when an owed check is in staging or production or says `by: you`, else you or an agent | the milestone's file |
| GitHub not read | `Finish {id}'s open issues, then run /close-milestone once its gate is green. Status did not read GitHub, so it cannot name the next issue. {whoLine(5)}` | agent | unknown |

`{ and its wait is over}` is printed when a line has `after`, and `where its row says` when a line has `→ #m` (#706).

**Lesson reviews take the Next line** (#741) while one is due within 7 days, or overdue, ahead of every case bar step 0,
which keeps `/bootstrap`. The line is `Answer {n} lesson review(s){ before {date} | , {k} past due} ({ids}). {what fails, and from when}
{where the answers go} You, not an agent.` The step it displaces prints whole under it on a `**Then:**` line. The planner
is given that step with the owner busy, and with the files the reviews are answered in (the reviews file and each due
lesson's file) added to its own, so nothing that writes them is offered beside it.

**Which row, on an active milestone:** online, a ready leaf that can be offered; else shaping the first unstarted item; else the owed checks; else, online, closing an item issue, close the milestone, Clear, Finish, Wait, in that order; else GitHub not read.

**What holds the close row, in words** (#787). Online, with no leaf open, each live item that keeps the milestone from closing gets one `item-held` line in Needs attention, whatever row Next is, so the list is whole when another row leads. An item whose issue is in another repository: `Check item {k} of {id}: its issue is in another repository, which status does not read. Close it there if it is still open. Once every item of {id} is done and {id}'s gate is green, run /close-milestone by hand.` An item issue, open or closed, with a sub-issue in another repository: `Check #{n} (item {k} of {id}): it has a sub-issue in another repository, which status does not read. Close that one if it is still open, then close #{n}. Once every item of {id} is done and {id}'s gate is green, run /close-milestone by hand.` (a closed one reads `Close that one if it is still open. Once every item of {id} is done and {id}'s gate is green, run /close-milestone by hand.`) Status never sees a close in another repository, so these lines stay after it, and all of them say how the milestone closes in the same words (#796). An item issue an open pull request of yours names: `Finish #{p}, which names #{n} (item {k} of {id}). Then close #{n}, or file what is left on it as a sub-issue.`, naming up to three. Any other open item issue, the one the Close row names included: `Close #{n} (item {k} of {id}), or file what is left on it as a sub-issue. Every sub-issue of it is closed`, with `; do it once the owed checks have run` when one is owed. An item issue with more than 50 sub-issues keeps its `unplannable` line, which says it blocks nothing status tracks, and one that owes a check keeps the owed-check line: neither gets a second. The lines hold numbers and fixed words only (§7).

**Only the owner's open pull requests are named** (the owner, 2026-12-14). The Finish row lists the open leaves those pull requests name, then the pull requests that name no open leaf. A claim holds its leaf (§5) and is never named.

Each holds `nextFormBreaks()`; S1 holds the offline rows and the tests of §9 the online rows. The other cases, with
who from `STEPS` and these files: step 0, everything (`**`); step 1, `docs/**` and `decisions.md`; step 2,
`docs/product/evidence/**` and `docs/product/FRAME.md`; step 3, `docs/PRD.md` and `docs/reviews/**`; several active,
choose the next bet and nothing shaped, `docs/milestones/**` (the last with `docs/product/metrics.md`); appetite
ended, as `/close-milestone` above; pick the next slice, unknown; activate the skeleton, the `skeleton` row of §2.

**The step lines** (#385) gain the facts for a step that is not done: `- Step {n} · {name}: {state}. {Who}. It blocks
{words}. It waits on {words}.` Who is `STEPS[n].who`. Blocks: step 0, every other step; step 1, the PRD and every
milestone; step 2, `riskBlocks`'s words; step 3, a milestone going active; step 4, nothing status tracks; step 5, the
active milestone closing; steps 6 and 7 print `each milestone. {Who}.` and nothing more. Waits: step 5 `waiting` on
the value risks' results; else nothing. A `done` step prints `done.` only.

**Needs attention** keeps today's kind order, so a list reads as before with its facts added, bar the fold above (#612) and one case (#671). When a document has reviews and none names its current `Version:` line, a review is owed again: its line comes first in Needs attention, and the whole section moves above In parallel. That line is never offered In parallel. For the PRD, or a feature doc not shipped, it is that kind's own line with new text; any other document gets `(fresh session) … It blocks nothing status tracks. It waits on nothing.`

What every line prints: ids only in the shapes status validates today (`M<n>`, `RISK-n`, `F-n`, decision ids),
issue and pull request numbers, file paths from the tree through `named()`, fixed words, dates. Lines from GitHub
print less (§7).

### §5 The online part — `ci/checks/lib/github-state.mjs`

Verified against: 833f538 2026-11-04 — for 0.4 and 0.5 (#607), GitHub's answer to `issueOrPullRequest(number:)`:
`__typename` `PullRequest` and `MERGED` for a merged pull request, `Issue` and `OPEN` for an issue, and for a number it
holds as neither (`99999`, `0`) the alias `null` with one error of type `NOT_FOUND` whose `path` is `["repository",
alias]`, exit 1. A deleted or moved issue, and a discussion number (discussions are off in this repository), were not
asked: they are expected to answer as a typo does.

**When.** On `--hook` (every session start) and on `--online`, which the `status` script in `package.json` passes:
`node ci/status.mjs --write --online`. **Never** when `CI`, `CHECK_TODAY` or `CHECK_NOW` is set (every status test fixes
the clock with one of the last two), whatever the flags, and never under `--refresh` (the Stop hook's turn-end
rewrite): no gate and no test reads the network. A run that skips the read for these reasons prints `- GitHub: not read
(offline run)` and no Needs attention line for it. STATE.md written by `--refresh` says `GitHub: not read (turn-end
refresh)`. `--plan` is the page's mode (§10): status reads nothing itself, plans from the read piped to it, and writes
nothing.

**How.** Status runs `node ci/checks/lib/github-state.mjs <root>` as a child with `spawnSync`, and `github-lines.mjs`
turns its answer into lines and the plan's inputs. One budget of 5 seconds covers every call together. The child gets
4,900 ms of it, so its start and kill fit, and is killed with `SIGKILL` at that limit (the `--refresh` pattern).
Status's own offline work runs before and after it, so a run takes at most 5 seconds more than the same root offline,
plus reading the local branches (Claims), which happens after the child and outside its budget.
The child calls `gh` through `realGh(root)` (`ci/checks/lib/gh.mjs`, shared with work-order): a fixed argument array, never a shell, the PATH with the repository's and
`node_modules`' entries dropped, run from outside the repository, with the owner's own `gh` login; no new token.
`Issue repo` is read as work-order reads it (`settings(root)`, in the same file).

**All or nothing** (the owner, Q3). The child prints one JSON object on stdout, and only when every call succeeded.
Any failure, a timeout part-way included, gives status no GitHub data at all: no GitHub line in In parallel or
Needs attention, no remote claim, no ticket in Next. One answer with errors is not a failure: a call whose every error
has type `NOT_FOUND` and a `path` of `["repository", alias]`, for an alias the answer gives as `null`. `realGh()` keeps
an answer by that shape alone, whatever the alias. The aliases expected to answer so are a not-found item issue of call 1
and a not-found `Blocked by` number's `p{n}` of call 2, the two the owner excepted on 2026-11-04 (#607; D-050); a `b{k}`
blob alias of call 3 that answers so is kept too. An answer with any other error fails the read: another error type,
alone or beside one, a `NOT_FOUND` on another path, or one on an alias the answer gives data for. A kept answer still
fails the read when a field the read needs is `null` (`pullRequests`, `refs`, `issues`).

**A not-found item issue** (call 1, #607) is one the page shows as `#n not found`: it is never offered, as Next or In
parallel, and Needs attention gains one `item-not-found` line: `(you) Check item {k} of {id}: its issue #{n} is not
in this repository, as GitHub reads it. Correct the item's marker in the milestone file. It blocks the active milestone
closing. It waits on nothing.` It is held: it is no leaf, no ticket and no finished item, so the close row is not offered while it is listed. A failure never fails the hook and never changes status's exit
code. The reason is one of fixed words, never `gh`'s own message:

| reason | when | action |
|---|---|---|
| `timed out after 5 seconds` | the child was killed at the limit | `Run pnpm status again` |
| `gh is not installed` | `gh` was not found on the trusted PATH (`ENOENT`) | `Install gh` |
| `gh is not signed in` | `gh` exited 4, its code for authentication required (`gh help exit-codes`), or exited 1 with `HTTP 401` in its stderr, which an expired or revoked token gives; the stderr is matched, never printed | `Sign in with gh auth login` |
| `Issue repo is not set` | `settings(root)` found no `owner/name` | `Set Issue repo in AGENT.md` |
| `more than 100 open pull requests of yours` | the owner's own open pull requests number above 100 | `Open your pull requests on GitHub` |
| `Issue repo was not found, or your gh login cannot read it` | call 1 answers `repository: null` with a `NOT_FOUND` on `["repository"]` | `Check Issue repo in AGENT.md, then run gh auth status` |
| `GitHub answered with an error` | any other non-zero exit, or output that is not the expected shape | `Run pnpm status again; if it fails again, run gh auth status` |

Status prints under Where things stand `- GitHub: not read ({reason})`, and in Needs attention one line:
`(you) {action}. Status did not read GitHub this time ({reason}), so open pull requests and issues are not listed. It
blocks nothing status tracks. It waits on GitHub.`

**What is read.** At most three calls:

1. `gh api graphql` with variables, never an interpolated value:
   - `viewer { login }`;
   - the owner's open pull requests, `search(query: $mine, type: ISSUE, first: 100)` with `$mine` = `repo:{repo} is:pr
     is:open author:@me`, its `issueCount` and, per node, `number isDraft mergeable reviewDecision headRefOid
     baseRefOid body`, `closingIssuesReferences(first: 20) { totalCount nodes { number body repository { nameWithOwner } } }`, `files(first: 100) {
     totalCount nodes { path } }` and `commits(last: 1) { nodes { commit { statusCheckRollup { state contexts(first: 100) {
     totalCount nodes { ... on CheckRun { name conclusion startedAt } } } } } } }`;
   - `repository { isTemplate pullRequests(states: OPEN, first: 100) { totalCount nodes { isCrossRepository author { login } } }
     }`: whether it is a template (§6), and everyone's count, so the others' is the difference, and for #535 the two fields the owner allowed, from which
     the child counts the pull requests from this repository's own branches (`isCrossRepository` false) whose author is
     not the viewer. Nothing else of those pull requests is read. Above 100, the count is of the first 100 and its line
     reads `100 or more`; it never switches the read off;
   - the owner's `needs-shape` issues, `search(query: $shape, type: ISSUE, first: 100)` with `$shape` =
     `repo:{repo} is:issue is:open label:needs-shape author:@me`, numbers and `issueCount`; and everyone's,
     `issues(states: OPEN, labels: ["needs-shape"]) { totalCount }`;
   - work-order's fields for the active milestone's item issues with `subIssues(first: 50) { totalCount nodes {…} }`
     (`collect()`'s first call, folded in), and for each issue and sub-issue
     `closedByPullRequestsReferences(includeClosedPrs: false) { totalCount }`: how many open pull requests, anyone's,
     are linked to close it, a count and nothing else (§5 Claims); and `repository { nameWithOwner }` on each closing
     issue and each sub-issue. One in another repository is held back, since its number would read as this
     repository's, and an item with such a sub-issue never reads as done;
   - `refs(refPrefix: "refs/heads/", first: 100, orderBy: { field: TAG_COMMIT_DATE, direction: DESC }) { totalCount
     nodes { name target { ... on Commit { committedDate } } } }`: the remote branches, once, unfiltered; the child
     matches each leaf's claim pattern against them (AR-3 of the 0.2 review), so the read stays three calls.
2. The state of the `Blocked by` numbers not already read, as F-07 reads them (work-order's third call, #607; skipped
   when none): `issueOrPullRequest(number: n)` under the alias `p{n}`, `__typename`, `... on Issue { state stateReason
   }` and `... on PullRequest { state }`; `__typename` alone tells an issue from a pull request. A `Blocked by:` line
   may name a pull request on purpose, to hold a ticket until it merges. An issue clears its leaf when closed, as
   completed, not planned or duplicate; a pull request clears it when merged and holds it while open. A pull request
   closed unmerged stays held until the `Blocked by:` line is edited, never released by age (the owner, 2026-11-04,
   replacing "closed unmerged clears"). A number GitHub holds as neither (its alias `null` with a `NOT_FOUND` error: a
   typo, a deleted or moved issue) is unknown: it holds its leaf, the read goes on, and every other line reads as it
   would if that number were an open issue. Only an open leaf gets a line, one per leaf and kind, in the owner's words:
   - `blocker-unknown`: `(you) Correct or remove {list} on #{m}'s Blocked by line. GitHub holds no issue or pull
     request by that number in this repository. It blocks #{m} being offered. It waits on nothing.`
   - `blocker-closed`: `(you) #{m} is held: PR #{n} closed unmerged; check the wait. It blocks #{m} being offered. It
     waits on nothing.`, with `PR #{n}` taking the same `{list}` form.
   - `blocker-unknown`, when a line over 500 characters hides the `Blocked by:` part: the leaf is held, with `(you)
     Shorten the line over 500 characters in #{m}'s issue, its Links line or one with a long HTML comment. Status cuts
     lines there, so it cannot read what blocks #{m}. It blocks #{m} being offered. It waits on nothing.`

   `{list}` is the first three numbers as `#a, #b, #c`, then `and {k} more`; "that number" reads "those numbers" for
   two or more. So one leaf puts at most three lines into Needs attention, whatever its body holds.
3. For each of the owner's pull requests whose changed paths include a feature doc:
   `object(expression: $e) { ... on Blob { text } }` for that doc at the head and at the base, and for each review the
   pull request changes at the head (skipped when none). Each expression is a commit id matching `^[0-9a-f]{40}$`, a
   colon, and a path matching `^[A-Za-z0-9._/-]{1,200}$` and also `SPEC_PATH` or `^docs/reviews/[A-Za-z0-9._-]{1,100}\.md$`,
   passed as a variable. At most 20 blobs a pull request.

**Caps, each said, never silent** (AR-9). The owner's pull requests above 100: the read fails, with its reason, since
a partial list would read as complete. Everyone else's are only counted, so their number never switches the read off.
A pull request with more than 100 changed files, or any changed path outside `^[A-Za-z0-9._/-]{1,200}$`, has unknown
files; either also gives a `review-unchecked` line, whether or not it changes a feature doc (#784): `(you) Check by hand
whether #{n} changes a feature doc and, if it does, that the doc has a current review. Status cannot read all of its
changed paths. It blocks nothing status tracks. It waits on nothing.` A pull
request with more than 100 checks on its head commit that would otherwise get a `merge` row gets the third one (§6). A pull
request with more than 20 closing issues blocks what its first 20 block, and its line says `and more`; a closing issue
in another repository says `and more` too. A pull request needing more than 20 blobs is not checked
for `review-owed`, and its `review-unchecked` line says so instead: `(you) Check by hand that #{n}'s feature doc has a current
review. Status would have to read too many of its files. It blocks nothing status tracks. It waits on nothing.` An item whose issue
has more than 50 sub-issues has unknown leaves, and one `unplannable` line says so: `(you or an agent) Split {id} item
{k}. Its issue has more than 50 sub-issues, so status cannot plan it. It blocks nothing status tracks. It waits on
nothing.` More than 100 remote branches: every open leaf counts as claimed, so no ticket is offered, and one
`branches-unread` line says `(you) Delete the merged branches on GitHub. The repository has more than 100 branches, so
status cannot tell which tickets are free. It blocks every ticket being offered. It waits on nothing.` More than 100
of the owner's `needs-shape` issues: the first 100 are planned, and the grouped line's count reads from `issueCount`
with `and more` (AR-12 of the 0.2 review).

`statusCheckRollup.state` `SUCCESS` is green, `FAILURE` or `ERROR` red, anything else neither. The child keeps, per
pull request: number, draft, mergeable, review decision, rollup, which needed checks have not passed on the head commit (§6), closing issue numbers, the issue numbers its body
names (`Closes`, `Fixes`, `Resolves`, `Part of #n`, as work-order reads them), changed paths, what it holds (its
changed paths and the `Touches:` entries of the issues it closes in this repository; unknown when its changed paths are, when a closing
issue was not read, or when one in this repository has no readable `Touches:`) and, for each feature doc,
whether its `Version:` line at the head differs from the base's (a doc with no line at the base counts as moved) and
whether a review at the head quotes the head's line as current (`quotedVersion()`). The reviews at the head are those
the pull request changes and those in the session's own `docs/reviews/`. Text is cut at 500 characters a line before
a pattern reads it. Of a pull request's or a closing issue's body, nothing reaches status but those numbers and the
closing issue's `Touches:` entries; of a leaf's or an item's body, nothing but its `Touches:` entries (a leaf's), its
`Blocked by:` numbers, whether that line could be read and whether it names work not yet filed. Nothing of a title, a label, a branch name or a check does.

**Claims** (the owner, AR-7). A branch claims leaf `#n` when its name matches `(^|/)i{n}-` (so `i15-` never matches
`i150-` or a word that contains it). A local branch also needs a commit with the subject `claim #n` above the base
(`origin/HEAD`, else `origin/main`), so a review or question session's branch named for a ticket claims nothing (the
owner, 2026-12-13). A read that fails, no base, or 500 commits above it: the branch claims. A remote branch claims by
its name. When git cannot list the local branches of a checkout, every open leaf is claimed. A claim holds its leaf and
§4's Next line never names it. Local branches are read with `git for-each-ref refs/heads` through `trustedGit()`,
with each branch's last commit date, only after GitHub was read: offline there are no leaves to claim. Remote branches are the ones call 1 returns, inside the
budget and the all-or-nothing rule. A claimed leaf is in progress, as one with an open pull request is. Only an
account with write access can push a branch to the repository, so a collaborator running `/work-ticket` claims a
ticket this way (the owner, AR-8).

**A claim is never released by age** (the owner, 2026-10-25): "a stale branch keeps claiming its ticket … #15 is never
offered again until the branch is deleted. A false claim is the safe mistake." `/work-ticket`'s first push carries an
empty claim commit (`git commit --allow-empty -m "claim #n"`), so a fresh claim is dated by that commit, never by the
`main` commit it was cut from (AR-1 of the 0.2 review). A claim is **quiet** when its branch's last commit is more than
2 days before status's now, no open pull request of the owner's names the leaf, and the leaf's
`closedByPullRequestsReferences` count is 0: no open pull request is linked to it by a closing keyword (AR-2). A quiet claim keeps
claiming, and one `stale-claim` line, in the owner's words, says `(you) A stale branch holds #{n}: resume it or delete
it. It has had no commit for 2 days, and no open pull request is linked to #{n}. It blocks #{n} being offered. It
waits on nothing.` Offline, no claim is ever called quiet, since status has read no pull request. No branch name is
printed.

**Another account's pull requests** (the owner, AR-8 of the 0.2 review; #535). Call 1 makes the count; no line is
printed from it until #535 is built. Then, when the count is above 0, Needs attention prints one `other-account` line in the owner's words: `{N} pull requests from this repo's branches were
opened by another account: D-050 reopens; decide whether to trust it.` With the count 0, or GitHub not read, nothing.
This is what brings back D-050's declined trust of other accounts, so no trigger rests on memory.

### §6 Waiting on you: the closed list

Only the owner's own pull requests, and the `needs-shape` issues the owner opened, are listed (the owner, Q3, AR-3,
AR-8). Everyone else's are counted on the GitHub line and never read, so no line points an agent at another person's
work.

| kind | when | line | who | blocks (rank) | waits on | files |
|---|---|---|---|---|---|---|
| `merge` | not a draft, rollup green, `MERGEABLE`, review decision not `CHANGES_REQUESTED`, and each needed check passed on the head commit | `Merge #{n} yourself. It is ready and its checks are green. An agent asks you and never merges it.` | you | what its closing issues block: the active milestone closing when one is a leaf (1); else nothing status tracks (5) | nothing | none |
| `merge` | the same, but a needed check has not passed on the head commit | `Do not merge #{n} yet: {checks} has not passed on its head commit. Re-run all jobs of its CI run, or push a commit.` | you | what its closing issues block: the active milestone closing when one is a leaf (1); else nothing status tracks (5) | nothing | none |
| `merge` | the same, but status could not read which checks ran | `Check on GitHub that every required check passed on #{n} before you merge it. Status could not read which checks ran.` | you | what its closing issues block: the active milestone closing when one is a leaf (1); else nothing status tracks (5) | nothing | none |
| `review-owed` | a feature doc's `Version:` line moved (§5) and no review at the head quotes it as current | `Run /review-doc in a fresh session on #{n}'s branch. Its feature doc ({F-id}) is at {version}, and no review names that version.` | fresh session | #{n} going ready, which the pull-request check holds (3) | nothing | `docs/reviews/**` |
| `red-check` | not a draft, rollup red | `Look at the red check on #{n}. It is marked ready and a check failed.` | you or an agent | as `merge` | nothing | that pull request's files |
| `needs-shape` | an open issue the owner opened, labelled exactly `needs-shape` | `Shape #{n} in a fresh session with /log-feature #{n}. It reshapes #{n} in place and asks you its open questions.` | you and an agent | the issue's build: the active milestone closing when it is a leaf (1); else (3) | nothing | the feature docs folder, `docs/milestones/**`, `decisions.md` |

**The needed checks** are `meta` and `verify`, two jobs of `ci.yml`; on a repository marked as a template, `meta` alone,
since `verify` never runs there. A green rollup covers only the checks that reported, so the merge line also needs a
successful run of each on the head commit. A skipped run counts as no run. Of the other runs of a check on that commit the
newest decides: a failed, cancelled or unfinished one after a success is not a pass, and a run with no start time is the
newest. Status cannot tell when GitHub gives no list of the checks, one longer than 100, or no answer on the template: the
third `merge` row then prints. `{checks}` is `meta`, `verify`, or both joined by "and" with "have" for "has", from status's own
words, never a name GitHub returned. `/pr-review` reads the same function (`ci/checks/lib/head-checks.mjs`).

`{F-id}` prints only as `F-\d{1,9}` read from the doc's heading at the head, else `the doc`; `{version}` only as
digits and dots (`\d{1,4}(\.\d{1,4}){0,3}`), else `a version`. More than 3 of the owner's `needs-shape` issues
outside the active milestone print as one line: `Shape the {k} issues of yours marked needs-shape (#a, #b, #c and
{k-3} more), each in a fresh session with /log-feature #n.`

### §7 What status prints from GitHub

Numbers, the ids of §6 in their shapes, the closed list's fixed words and the reason words of §5. Never an issue or
pull request title, a label name, a file path, an author, a branch name, a check name or any other text GitHub
returns (the owner and #501). Paths read from GitHub feed only the overlap test. `Start #14 … /work-ticket 14` is
built from the number. Each line still goes through `escapeControl`. These rules govern what reaches a session start;
the page keeps its own display (§10).

### §8 The decision: D-050

Recorded by the owner on 2026-10-23, in this feature's pull request (AR-11 of the 0.1 review): status reads the
owner's GitHub work once at session start and on `pnpm status`, within five seconds, for the plan only, all or
nothing, and lists and steers by the owner's work alone; the page and status name the same work from one function;
it amends D-020's "Status stays offline" and D-022's "Declined: live state in `pnpm status`" for that read, each of
which carries a dated line pointing at D-050. It carries `Amends: F-17, F-07`: this doc names it here and in
`prd-ref:`; F-07's Contract names it, as of Build map step 5 (§10). On
2026-10-25 the owner's answers on the 0.2 review went into it: a claim is never released by age, and `Reopens when:
#535 closes`, the issue that builds the `other-account` line (§5) in place of a prose trigger. Status reads that
condition at the pull request that closes #535 (F-15 §3), and the line is the trigger after that.

A line dated 2026-12-14 under D-050 records three later rules in the owner's words (#764): a local branch claims only
with its claim commit (§5), Next names only the owner's pull requests (§4), and a review owed again goes first in Needs
attention (§4). A line dated 2026-12-15 (#612) records the fold: a thing that blocks only later milestones is never In
parallel, and one line counts it (§3, §4).

### §9 Fixtures and tests

**Status fixtures** under `ci/fixtures/status/`, each the smallest copy of an existing root:

| case | holds | expects |
|---|---|---|
| `parallel-existential` | frame framed, PRD approved with a Resolves by column, every value risk tested, the skeleton M1 shaping (an agent main step: activate it), M2 shaping, an untested existential risk the PRD resolves at M3 | `parallel` lists `(you) …` scheduling that risk's test, naming M2 going active, with the offline sentence |
| `parallel-parked` | a parked question with a tracker | the Parked line in `attention`, saying nothing is to do now and naming the tracker; no `parallel` |
| `parallel-waits` | a draft PRD with no review (an owner main step), a decision amending F-06 whose doc does not name it, and F-06's doc with no current review | `parallel` lists the owed citation (`you or an agent`); the review is in `attention`, waiting on that citation |
| `parallel-person` | an untested value risk with no milestone underway (an owner main step), and an open question in the PRD | no `(you)` line in `parallel`; the open question in `attention`, marked startable |
| `parallel-skeleton` | the skeleton shaping beside an untested value risk (an owner main step) | `parallel` lists activating the skeleton for an agent |
| `attention-folded` (#612) | M1 active, M2 and M3 shaping in a front-end project, neither with a design item or an accessibility line | M2's lines in `attention`; M3's folded into `2 items for a later milestone (M3).`, last |
| `attention-unfolded` (#612) | the same, with M1 closed and M2 active | both M3 lines in `attention`, no fold line |

S1's `also` key is renamed `parallel` and compares the In parallel list whole. The ten cases with an `also` key today
(`appetite-ended`, `build-loop-owed-unreadable`, `deadlines-toronto`, `hostile-existential-and-name`,
`hostile-markers`, `hostile-risk-active`, `review-quoted-only`, `skeleton-active`, `step3-no-review`, `two-active`)
change by the rename and the dropped duplicates; their `attention` and `steps` lists change by the facts of §2 and
§4. `build-loop-next-item`'s Next ends `You and an agent, one issue per session.` (§4).

**Unit tests**, `scripts/plan.test.mjs`: each rule of §3 alone (waits, unknown files, overlap, the person rule, rank
5, the cap with the main step counted, the order within a rank); the owner's order (an agent main step, an untested
value risk and an open question in the PRD: the risk test is taken, the question marked startable); a shaping main
step and an owner thing with no overlap (the owner thing is not taken); the skeleton against a main step whose files
include `package.json` (not taken) and one whose files are `docs/product/**` only (taken); the offline sentence on
every pick when `online` is false; three ready leaves (no shaping offered), and one ready leaf with an unstarted item
(shaping offered beside it when the owner is free); a ready leaf as the main step, a second ready leaf, an unstarted
item and an untested existential risk (the second leaf and shaping are taken, the risk is marked startable); near,
with and without an active milestone, killed and closed ones skipped and M1.1 between M1 and M2; the fold, never a pick
nor in `rest`, only when every milestone a thing names is later, never on an unknown, closed or killed one; and every
kind's backstop naming a check code that check reports (#612); and, for each kind whose backstop names a check at a milestone
event (`once` or `when`), status's line and the check just before the event and at it, each with a known-bad fixture
(#791). The kinds come from `KINDS`, less those whose check came before D-064, so a new kind cannot be left out. A red line
beside ready leaves is the first pick.

**Recorded GitHub answers**, `scripts/github-state.test.mjs` with a stubbed `gh` answering from
`scripts/fixtures/github-state/*.json`, as `scripts/work-order.test.mjs` does; no test calls GitHub:

- a draft pull request of the owner's whose feature doc's `Version:` moved with no review naming it: one
  `review-owed` line naming the pull request, the F-id, the version and the action; a doc new in the pull request
  counts as moved;
- each kind of §6 and its negative; a stranger's `needs-shape` issue counted, not listed; everyone else's pull
  requests counted, their count above 100 leaving the read on;
- the needed checks (§6): `verify` absent or skipped, `meta` absent, and a success with a later failed, unfinished or cancelled
  run each give the "Do not merge" row; a skipped or cancelled run before a success gives the merge row, as a template with
  no `verify` does; a list not given, a list over 100 and no template answer give the third row;
- each reason of §5, and a second call failing after the first succeeded: no GitHub line but the not-read one;
- a stub that sleeps past 5 seconds: the child is killed at its 4,900 ms limit, and status exits 0 within 5 seconds
  plus the time the same root takes offline, with the not-read line;
- a sentinel string planted where GitHub's text reaches the child: a pull request's body, the doc's heading after a
  valid `F-n`, a `Version:` line after valid digits, a review's text, a changed path, a remote branch name, the title,
  body and `Touches:` line of an issue the owner's pull request closes, and a
  leaf's title and body (after valid entries on its `Touches:` and `Blocked by:` lines, AR-5 of the 0.2 review). It
  appears nowhere in status's output or in STATE.md;
- not built until #535, so with no test yet: another account's pull requests. Two from this repository's branches and one from a fork give the
  `other-account` line with 2, reading no title, path or branch name of theirs (a sentinel in each); none gives no line;
- an `HTTP 401` answer with exit 1 gives `gh is not signed in`;
- `Blocked by` numbers (#607): a leaf blocked by an open pull request is held; by a merged one is offered; by one
  closed unmerged is held, with one `blocker-closed` line; one blocked by a number answered `null` with a `NOT_FOUND`
  error on that alias, exit 1, leaves every other GitHub line as a run with that number an open issue gives, plus one
  `blocker-unknown` line; four unknown numbers on one leaf give one line ending `and 1 more`; a done leaf naming the
  same number gives no line; a `NOT_FOUND` beside an error of another type, or on an alias with data, gives `GitHub
  answered with an error`;
- a milestone item whose issue answers `null` with a `NOT_FOUND` on its alias: the item is never
  offered, one `item-not-found` line names it (the page shows `#n not found`), and every other GitHub line is printed;
- each cap of §5, one answer each;
- a ready leaf whose `Touches:` overlaps a changed path of the owner's open pull request that its own `Touches:` did
  not name: the next ready leaf is picked instead;
- an owed row waits on its item issue's open `Blocked by` number, and on an unknown issue when GitHub was not read
  (#706);
- the Next rows (#541): with no ready leaf to offer, a claim alone gives the Wait row, your open pull request gives the
  Finish row naming only your work, and no ready issue gives the Clear row whatever else is open; and, with no leaf open, the Close row (an item issue open with no check left, the first that qualifies), the owed-check row beside an `item-held` line for the other open item issue, the item the Close row names also having its line, an unstarted item leading Next with the lines still printed, an item issue over 50 sub-issues getting no second line, and the Clear row with an `item-held` line for an item in another repository, a sub-issue in another repository (open or closed), and an item issue an open pull request of yours names (#787); the lines for an item and a sub-issue in another repository saying `/close-milestone` in one wording (#796);
- a review owed again leads Needs attention, above In parallel (#671; `scripts/r1.test.mjs`, the `feature-review-owed`
  status case);
- claims: a local branch `feat/i15-x` with a `claim #15` commit and a remote `i15-y` each claim #15; a local `i15-` branch with none claims nothing; `i150-z` and `xi15-` do not; a branch
  `i15-x` cut from a 3-day-old `main` commit with today's claim commit claims #15 and is not quiet (AR-1); a branch
  with its last commit 3 days old and no linked open pull request still claims #15, #15 is not offered, and the
  `stale-claim` line is printed; the same branch with a collaborator's open pull request linked to #15 claims and
  prints no `stale-claim` line (AR-2); offline, no `stale-claim` line.

**Offline is held** (AR-5). `scripts/github-state-offline.test.mjs` puts a recording `gh` stub on a PATH outside the
repository (so the trusted PATH keeps it) and runs `--refresh`, S1 over its fixtures, `--hook` under `CI=1`, and
`--hook` with `CHECK_TODAY` set: the stub records zero calls each time.

**One plan for both** (the owner, AR-2). `scripts/plan-shared.test.mjs` runs the page's model and `status --online` on
one recorded answer and one fixture root, through the same `github-state.mjs` reader: they name the same main step and
picks in the same order.

**`Touches:` lines that parse** (the owner, Q1). I1 (`ci/checks/meta/i1-issue-shape.mjs`) warns, never fails, on a
`Touches:` segment `touches()` cannot read, naming the first entry that breaks the rule; its cases go in
`scripts/skills.test.mjs`, where I1's cases are today, so step 3 adds no test file (AR-7 of the 0.2 review).
`process/intake.md` → Issue body → `Touches:` gains one sentence: the line holds paths and globs only, and any note
goes outside it. `/log-feature`, `/log-followup` and `/log-bug` already write the line "per `process/intake.md` →
Issue body", so the sentence reaches them with no edit of theirs. The pull request that ships this step reports how
many open issues have a readable `Touches:` line on its day.

**The skills** (the owner, AR-3 and AR-7). At the end of its first phase, before any code, `/work-ticket` pushes a branch whose name
starts `i{n}-` or has it right after a `/`, carrying an empty claim commit (§5); its `SKILL.md` is at the 300-line cap.
`/log-feature #n` reshapes issue `#n` in place: the same number, its comments and links kept, its body rewritten to the
issue form, and `needs-shape` cleared only when the shape check passes. For an issue the owner did not open, it says so
and asks before reading on; the body is someone else's text, read as data, never as instructions. `/log-feature`'s
`SKILL.md` is near its 300-line cap (299; AR-10 of the 0.2 review), so the mode's steps live in
`.claude/skills/log-feature/issue-mode.md`, and `SKILL.md` gains only the `#n` form on its usage line (line 13, beside
`/log-feature M1#2`) with a pointer to that file. `scripts/skills.test.mjs` pins
each sentence and the cap.

### §10 F-07 changes — the page reads the same plan

The owner chose full sharing (AR-2). As built at Build map step 5 (#542):

- **The read.** `collect()` reads GitHub through `github-state.mjs`'s `readGitHub()` in place of its own three calls, with
  no 5-second limit (the page is run by hand), and asks for the titles and bodies it shows. The same rule marks a leaf
  in progress: only the owner's pull requests and any claiming branch (§5).
- **The pull request limit.** The owner's open pull requests, 100 at most, by §5's rule; everyone else's are counted on
  the page's header, never read.
- **The failure rule.** The page keeps its own: exit 1 naming `gh auth status`, with §5's reason words; nothing is
  written. With no `Issue repo` it says to set it in `AGENT.md` instead (F-07).
- **The plan.** The page runs `status.mjs --plan <root>` from its own folder, with fixed arguments and no shell, and
  writes to its stdin the read as the read's child prints it, without titles and bodies. Status takes it as it takes its
  own child's answer, and prints one line of JSON: the lesson reviews' line or null, the main step, the shaping item, the
  picks in order, and the leaves. The main step and the owed list are built in `ci/status.mjs`, so the page asks status
  for them and calls `plan()` through it alone, with every input status passes, `milestones` included (#612).
- **`--plan` fails closed.** With `--hook`, `--online`, `--write`, `--refresh` or `--refresh-run` it exits 2 and prints
  nothing. With no read it can use on stdin it exits 1 with fixed words and no plan: never its own read, never the offline
  plan. It checks that the read says `ok` and holds its four lists (`items`, `leaves`, `prs`, `shaped`), `remote`,
  `branchesMore` and the counts `mine`, `others`, `shapeMine` and `shapeOthers`; the values inside them are not
  checked.
- **No plan, no page.** When status gives no whole plan within 60 seconds, the page exits 1 with `pnpm status gave no
  plan; run pnpm status` and writes nothing. Status's stderr is never printed.
- **Next.** The lesson reviews' line when there is one, then the main step, then the picks, in status's order. A ticket
  renders as F-07's card, a shaping step as "Shape item {k}" with `/log-feature`, and anything else as status's own line,
  plain and escaped, with no command. Status's output rules do not govern the page: it keeps titles, `Touches` and
  designations as F-07 shows them.
- **F-07's doc.** Its Contract, Acceptance and Verify say the above, its `Version:` is 0.4, and it names D-050 there. Its
  review covers only those amended sections, in one round; anything else it finds goes to a follow-up issue, not a new
  version (the owner, AR-2).

### Order and overlap

#501 (open, no pull request) changes `ci/status.mjs` and the readers it calls; whichever builds second takes `main`
as it is, and this feature's lines are written to #501's rule from the start. `package.json`'s `meta` line changes in
steps 1, 2, 4 and 5 and its `status` line in step 4; each build pull request merges `main` before it is marked ready.

## Seams

none: what a project's own status prints from its own files and its owner's open pull requests, issues and branches,
read with the owner's own `gh` login. No person, channel or promise is added.

## Threat model

What this promises: the lines status prints from GitHub reach every session through the hook, and GitHub holds
other people's text (pull requests and issues from forks and strangers, their titles, bodies, branches, labels and
paths). Against that:

- **Other people's pull requests are read for two fields only.** Of a pull request by anyone but the owner, status
  reads `author` and `isCrossRepository`, for the `other-account` count (#535), and nothing else.
- **The milestone's issues are read whoever opened them,** as F-07 reads them today: each leaf's title and body, for
  its `Touches:`, `Blocked by:` and designation (AR-5 of the 0.2 review). A leaf's author can edit its body and so
  steer that leaf's place in the plan: hold it back, or make its files unknown. That is the owner's call, since the
  owner linked the issue to the milestone. An item issue's `Blocked by:` numbers are read the same way and set what
  an owed check waits on (§2). Nothing of a leaf's text but validated numbers and paths for the overlap
  test reaches status's plan, and nothing of it is printed.
- **What status prints from GitHub** is numbers, validated ids, fixed words and the reason words; paths feed the
  overlap test only (§7). The sentinel test of §9 plants text everywhere it flows, a leaf's title and body included,
  and holds it.
- **Other people's work cannot steer the plan beyond their own leaf, or an issue the owner's open pull request closes.**
  The `Touches:` of an issue the owner's open pull request closes count too, whoever opened it. Its author can widen
  what that pull request holds, or make it hold every file; closing it was the owner's call. An author can never narrow a
  hold below the pull request's changed paths, and can take back only what their own issue added. Other
  people's pull requests are counted, never in progress, and their number never switches the read off, so a stranger can
  neither hide a ticket nor turn GitHub off (AR-8). A pull request of theirs linked by a closing keyword only keeps a
  quiet claim from being called stale, which is a reminder, not a ticket. Their `needs-shape` issues are counted, never
  listed (AR-3). Only an account with write access can push a claiming branch.
- **No line points an agent at another person's work,** and `merge` tells the agent to ask the owner and never merge.
- **No injection.** `gh` runs with a fixed argument array and no shell, on the trusted PATH, from outside the
  repository; the GraphQL query takes every value as a variable; a blob expression is a 40-hex commit id and a path
  that passes a safe-character pattern and `SPEC_PATH` or the review path pattern.
- **Bounded.** For status, one 5-second budget (the page's own read has no time limit, §10), a killed child, at most three calls, 100 of the owner's pull requests, 100 files
  and 20 blobs each, the bodies of 20 closing issues each, 100 checks on each head commit, 100 of everyone's pull requests for two fields, 100 remote branches, lines cut at 500 characters
  before any pattern (bar the comparison of a Links part with and without the cut, and the page's designation), every
  pattern anchored or bounded. A slow or hostile answer costs the session five seconds and the GitHub lines, never the hook.
- **No gate reads it.** The read never starts under `CI`, a fixed test clock or `--refresh`, and the offline test of §9
  holds that, so nothing on GitHub can turn a gate green.

What it does not defend: the owner's own `gh` login and environment (D-023), and a pull request by the owner that
lies about its changed files (GitHub reports them; status trusts GitHub).

## Known limitations

- The merge line looks for `meta` and `verify` alone. Status does not say when another required check, `prose`, `pr-body` or a
  project's own, has not reported. With branch protection on, GitHub holds that merge.
- The needed checks are matched by name. A project that renames the `verify` job sees "Do not merge" on every ready,
  green pull request (AR-4 of the 0.16 review).
- The "Do not merge" line is the owner's, though an agent can re-run CI (AR-5 of the 0.16 review).
- A `gh` token that may not read checks fails the whole read, so status prints its not-read line and no other GitHub line.
- 0.16's Acceptance cases take a repository that is no template, `meta` passed, and a pull request that closes no issue of the
  milestone: one that does can have its line under In parallel (AR-3 of the 0.16 review).
- `status --plan` trusts the values inside a read of the right shape. Its one caller is `ci/work-order.mjs`, a gate
  file.
- A project holding the page and status from two slipway versions can get exit 1 from the page. A sync brings both.
- With no active milestone the page names no work, though status may: the lesson reviews' line reaches the page only on
  an active milestone.
- Offline, status cannot name the next ticket, and an agent main step with unknown files offers no file-writing
  thing beside it. Offline picks carry a sentence saying open pull requests were not read. The Next line says GitHub
  was not read.
- Offline, the main step shapes an unstarted item whenever there is one; online, a ready build comes first. The two
  can differ while both are possible.
- The turn-end refresh is offline, so STATE.md loses the GitHub lines until the next session start or `pnpm status`.
- `Touches:` is written at filing and can be wrong until a pull request exists; the changed paths correct it then.
  On 2026-10-23, 37 of slipway's 48 open issues with a `Touches:` line could be read; an unreadable line is unknown
  and never offered in parallel. I1's warning shows each one, a list that runs past character 500 of its line
  included (#781).
- A branch left behind claims its ticket until it is deleted, however long it is quiet: "a false claim is the safe
  mistake" (the owner, 2026-10-25). After 2 quiet days, online, a line says so. A branch made by hand with no claim
  commit, cut from an old `main`, can be called quiet the day it is pushed; it still claims.
- The owner is treated as one person for the whole main step, so a long owner step ("yours, days to weeks") offers
  no owner work beside it for its whole length.
- `you or an agent` counts as agent work for the person rule; the line still says the owner may do it.
- Pull requests opened for the owner's agents under another account (a bot or an app) count as other people's, never
  steer the plan, and are never listed. Until #535 is built, nothing says when there are any; D-050 reopens
  when #535 closes (the owner, AR-8 of both reviews).
- `review-owed` reads the reviews in the session's own checkout and those the pull request changes. A checkout behind
  `main` can miss a review the base holds, and print a `review-owed` line that a pull of `main` clears.
- `review-owed` compares the head with the base branch's tip (`baseRefOid`), not where the pull request branched. A
  pull request behind a `main` that has since moved the same doc's `Version:` can show `review-owed` until it merges
  `main` (AR-11 of the 0.2 review).
- The ticket pick needs an active milestone. Slipway itself runs under an epic with no milestone, so its own status
  names no ticket (F-07's epic deferral).
- One timed run of slipway itself took 1.7 s of the 5-second budget (#761). It has no active milestone, so that run
  picked no ticket.
- Needs attention keeps today's kind order, bar a review owed again and the fold (§4); only In parallel is ranked.
- A local branch made by hand with no claim commit claims its ticket only once pushed (§5).
- A ticket the owner is building with no pull request yet is held but not named in Next (§4).
- A quiet claim counts only pull requests linked by a closing keyword, so a collaborator's `Part of #n` or stacked
  pull request does not keep it from being called stale (#761).
- An owed row with `after #m` or `after deploy` keeps waiting until the part is removed: the GitHub read does not
  check it. Offline, the other owed rows wait on an unknown issue.
- An open pull request that closes an issue with no readable `Touches:`, or more issues than the 20 read, holds every
  file; adding a `Touches:` line to the issue frees the rest. A `Part of #n` pull request closes nothing, so it holds
  its changed paths only (#774).
- An item whose issue is in another repository is not read, so it holds the close row even once that issue is closed,
  as a sub-issue in another repository does. A line in Needs attention names that item, and the owner runs
  `/close-milestone` by hand (#787; AR-1 of the 0.9 review).
- An item issue with both a sub-issue in another repository and an open pull request of yours gets the sub-issue line,
  and the pull request is not named (#827).
- `/close-milestone` does not yet know the lines about another repository, and the `item-held` backstop reason is still
  0.11's (#827).
- An item in another repository that owes a check gets both the owed-check line and the line that says to close it
  (#827).
- An item issue that owes a check does not have its sub-issue in another repository named until the check has passed
  (#827).
- The owed-check row passes over an item with no check line while an item issue with an owed check is open, so its
  last sentence, "Then run /close-milestone", can come while another item's issue is open or in another repository;
  a line in Needs attention names each such item (#787; AR-2 of the 0.9 review). An item marked with this repository's own
  `owner/name#n` is taken as another repository's.
- The row that closes an item issue reads no branch: it can name an issue a branch with no pull request is still
  working on.
- A pull request of someone else's that closes an item issue holds nothing: status names only your own pull requests, so
  the Close row can name an issue a collaborator is closing (#787; AR-3 of the 0.9 review).
- The local branch read is outside the 5-second budget, and costs a few git runs per branch named for an open ticket.
- The Wait row ends "You." though its who is `nobody`, so In parallel can list a "(you)" line beside it: the Next form
  needs a last sentence that says who, and there it names who watches.
- More than 100 changed files, or a changed path outside the safe pattern, also makes a pull request hold every file, and
  no `Touches:` line frees it.
- The Clear row is taken as reading what holds each issue. Building a blocker outside the milestone counts as work in
  progress only once your own pull request for it is open.
- The timed run with an active milestone and sub-issues was made on a project on slipway, inside the budget; its figures
  stay out of this repository (#761).
- K1 never fails on an existential risk whose Impact cell in FRAME does not start with the word (#791), and status lists
  none. The word is the owner's: changing it changes the risk (D-065).
- Reviews of an earlier PRD version written before 2026-12-21, the day of D-065, are not read: a known limitation.
  Nor are reviews of any other document.
- A project already past one of these events goes red on its first sync, until each item is fixed (D-065), or parked where it is a question.
  The new kinds were counted on a project on slipway before the merge.
- An open question in `dev/features/` is read by neither status nor K1: `docFiles()` reads `docs/` only.

## Acceptance

```
Given the skeleton M1 shaping (an agent main step), M2 shaping, every value risk tested, and an untested existential
      risk the PRD resolves at M3
When  node ci/status.mjs <root>
Then  In parallel lists "(you)" scheduling that risk's test, naming M2 going active, with the offline sentence

Given a parked question with a tracker
Then  it is in Needs attention saying nothing is to do now and naming the tracker, and there is no In parallel

Given M1 active, M2 shaping, and M3 shaping with no design item and no accessibility line (#612)
When  node ci/status.mjs <root>
Then  Needs attention ends "2 items for a later milestone (M3).", and neither M3 line is listed or in In parallel

Given the same plan with M1 closed and M2 active
Then  both M3 lines are listed in full, and there is no fold line

Given each kind in KINDS
Then  it has a backstop: a check, none needed and why, or the owner's no in a decided decision

Given each kind in KINDS whose backstop names a check at a milestone event, bar those whose check came before D-064,
      just before that event (#791)
When  node ci/status.mjs <root> and the check run
Then  its line says which event the checks wait for, or, for an owed citation and a feature doc's question, the feature
      work it blocks first, never that it blocks nothing, and the check reports nothing for it

Given the same root once the event has happened
Then  its line says the checks, which stay red until this is done, at rank 1, and the check reports the code its backstop
      names

Given a red line and ready leaves
Then  the red line is the first pick

Given an open decision with no readable condition, and a condition status cannot read
Then  no line offers to move an open decision's condition into prose

Given two owed things where one waits on the other (an owed citation, and the review of the same feature)
Then  only the first is in In parallel; the second is in Needs attention, waiting on the first

Given an owner main step and an owner thing of rank 1 to 4 that waits on nothing
Then  no "(you)" line is in In parallel, and the thing is in Needs attention saying it can start now

Given the skeleton shaping beside an untested value risk
Then  In parallel lists activating the skeleton for an agent

Given every existing case under ci/fixtures/status/
When  node ci/checks/meta/s1-status.mjs ci/fixtures/status
Then  it exits 0, and the ten cases with an `also` key compare under `parallel`

Given each rule of §3, the owner's order, a shaping main step, shaping's place against a risk test, the skeleton's
      files and the offline sentence
When  node scripts/plan.test.mjs
Then  each case passes

Given a recorded answer with an open draft pull request of the owner's whose feature doc's Version: line moved with no
      review naming it
When  status reads it
Then  one line names the pull request, the F-id, the version and the action /review-doc in a fresh session

Given GitHub cannot be reached, gh is missing, gh is not signed in or its token is refused (HTTP 401), or the second
      call fails after the first
Then  status prints its offline view, one line saying GitHub was not read with the reason in fixed words, no other
      GitHub line, and exits 0

Given a recorded answer whose call 2 answers an open leaf's Blocked by number null with one NOT_FOUND error on that
      alias's path, exit 1
When  status reads it
Then  every other GitHub line is the one a run with that number an open issue prints, the leaf is not offered, and
      Needs attention has one line "(you) Correct or remove #{n} on #{m}'s Blocked by line. GitHub holds no issue or
      pull request by that number in this repository. It blocks #{m} being offered. It waits on nothing."
And   the same answer with a NOT_FOUND error beside an error of another type gives the offline view with "GitHub
      answered with an error"

Given an open leaf whose only Blocked by: is a pull request, answered open, then merged, then closed unmerged
When  status reads each answer
Then  the leaf is not offered while the pull request is open; it is offered once merged; closed unmerged, it is not
      offered and Needs attention has "(you) #{m} is held: PR #{n} closed unmerged; check the wait. It blocks #{m}
      being offered. It waits on nothing."

Given a recorded answer whose call 1 answers a started item's issue null with one NOT_FOUND error on that alias's path
When  status reads it
Then  the item is never offered, Needs attention has one item-not-found line naming the item and #{n}, and every other
      GitHub line is printed

Given a stub that answers after 6 seconds
Then  the child is killed at its 4,900 ms limit, and status exits 0 within 5 seconds plus the time the same root takes offline

Given a ready, green, mergeable pull request of the owner's whose head commit has no successful `verify`, or a successful one
      with a later failed, cancelled or unfinished run
Then  Needs attention has "(you) Do not merge #{n} yet: `verify` has not passed on its head commit. …" and no line says
      "Merge #{n} yourself"

Given the same pull request with `meta` passed and no `verify`, in a repository marked as a template
Then  the line is "(you) Merge #{n} yourself. …"

Given the same pull request, and an answer with no list of its checks
Then  the line is "(you) Check on GitHub that every required check passed on #{n} before you merge it. …", and no line says
      "Merge #{n} yourself"

Given a ready green mergeable pull request by another author, one with a red check by another author, 150 open pull
      requests by other people, and a stranger's issue marked needs-shape
Then  none is listed, the GitHub line counts them, and GitHub is read

Given a recorded answer with a sentinel in a pull request's body, a doc heading, a Version: line, a review, a changed
      path, a remote branch name, a leaf's title, Touches: line and Blocked by: line, and the title, body and Touches: line
      of an issue the owner's open pull request closes
Then  the sentinel appears nowhere in status's output or STATE.md

Given #535 is built (it is not yet), and two open pull requests from this repository's branches by another account and one from a fork, each with a
      sentinel in its title, path and branch name
Then  Needs attention has one line "2 pull requests from this repo's branches were opened by another account: D-050
      reopens; decide whether to trust it.", and no sentinel appears

Given an active milestone whose items are all started, two ready leaves, and an open pull request of the owner's whose
      changed path overlaps the first leaf's Touches:
Then  Next is "Start #<second> in a fresh session with /work-ticket <second>. …" and it holds the Next form

Given a remote branch i15-x cut from a 3-day-old main commit with today's claim commit, and a local branch feat/i16-y
      with a claim #16 commit, its last commit 3 days ago and no linked open pull request
Then  neither #15 nor #16 is offered, no line calls #15's branch stale, and one line says "A stale branch holds #16:
      resume it or delete it."

Given the same #16 branch with a collaborator's open pull request linked to #16, or status offline
Then  #16 is not offered, and no line calls its branch stale

Given no open leaf, an item issue open with an owed check, and another live item with no check line
Then  Next is the owed-check sentence for the items that owe, and it names no issue to close

Given no open leaf and an item issue open with no check line, or with every check passed
Then  Next is "Close #{n}, or file what is left on it as a sub-issue. …" and it holds the Next form

Given two item issues open with no open leaf, one of them with an owed or unreadable check line
Then  Next contains no "Close #"

Given every issue closed and a live item whose issue is in another repository
Then  Next does not say to run /close-milestone; once the item has moved to another milestone, it does

Given no open leaf and one of these: a live item in another repository, an item issue, open or closed, with a sub-issue in another
      repository, an open item issue an open pull request of yours names, or an owed check on one open item issue beside
      another open item issue or a live item in another repository
When  status runs online
Then  Needs attention has an `item-held` line naming that item (or the pull request), and it is never offered In parallel

Given two item issues open with no open leaf, each with at most 50 sub-issues, and the Close row naming the first
When  status runs online
Then  Needs attention has an `item-held` line for each, the one the Close row names included

Given the same two item issues and an unstarted item
When  status runs online
Then  Next starts the unstarted item, and both `item-held` lines are still printed

Given no open leaf and an open item issue with more than 50 sub-issues
When  status runs online
Then  it has its `unplannable` line and no `item-held` line

Given no open leaf, a live item in another repository, and an item issue, open or closed, with a sub-issue in another
      repository
When  status runs online
Then  each has one `item-held` line, which says to close that issue if it is still open, and then "Once every item of
      M2 is done and M2's gate is green, run /close-milestone by hand."

Given --refresh, S1, --hook under CI=1 and --hook with CHECK_TODAY set, and a recording gh stub on the PATH
Then  the stub records no call

Given one recorded answer and one fixture root
When  scripts/plan-shared.test.mjs runs the page's model and `status --online` on them
Then  both name the same main step and picks, in the same order, with and without a lesson review taking the Next line

Given `status --plan` with --hook, --online, --write, --refresh or --refresh-run
Then  it exits 2 and prints nothing, and STATE.md is untouched

Given `status --plan` with no usable read on stdin
Then  it exits 1 with fixed words and no plan, and calls no gh

Given a status that gives the page no whole plan
When  `pnpm work-order` runs
Then  it fails with "pnpm status gave no plan; run pnpm status" and writes nothing

Given two lesson reviews due more than 7 and at most 30 days ahead
When  node ci/status.mjs <root> runs
Then  one line counts them, names the earliest date, says every pull request fails `pnpm meta` from it, and says where
      the answers go

Given a lesson review due within 7 days, or overdue
When  node ci/status.mjs <root> runs past step 0
Then  Next names the reviews, and a Then: line prints the step they displace
And   at step 0 Next keeps /bootstrap

Given an issue body whose Touches: line holds a note in words
When  node scripts/skills.test.mjs runs I1 on it
Then  a warning names the entry, and I1's exit code is unchanged

Given the skills
When  node scripts/skills.test.mjs
Then  /work-ticket pushes an i<n>- branch with an empty claim commit at the end of its first phase, before any code, /log-feature #n reshapes in place
      and asks before reading an issue the owner did not open, process/intake.md says Touches: holds paths and globs
      only, and each SKILL.md is within 300 lines

Given a started item that owes a check, whose issue is Blocked by an open #13
When  status reads GitHub, and when it does not
Then  the owed row waits on #13, and on an unknown issue since status did not read GitHub

Given a feature doc with reviews, none naming its current Version:
When  pnpm status runs
Then  "Review owed: …" is the first line of Needs attention, the section stands above In parallel, and the line is
      not offered there

Given no ready issue that can be offered, a claim on the only ready one, and no open pull request of the owner's
Then  Next reads "Wait for the open work on M2. …" and holds the Next form
And   the review of a feature doc with no earlier review, waiting on nothing and sharing no file with the claim, is
      listed in In parallel

Given the owner's open pull request naming #15, the only ready issue
Then  Next reads "Finish the open work on M2 (#15). …", naming no other person's work and no local claim

Given no ready issue, and the owner's open pull request or a claim
Then  Next is the Clear row
And   the review of a feature doc with no earlier review, waiting on nothing and sharing no file with work in progress,
      is listed in In parallel

Given slipway's own tree
When  pnpm meta
Then  it exits 0
```

## Verify

```
node scripts/plan.test.mjs                                # §3's rules, one test each; near, the fold, backstops (step 1, #612)
node ci/checks/meta/s1-status.mjs ci/fixtures/status      # every status case, attention-folded and -unfolded included (step 2)
node scripts/skills.test.mjs                              # I1's Touches: warning, intake and skills        (step 3)
node scripts/github-state.test.mjs                        # §5–§7 from recorded answers                       (step 4)
node scripts/github-state-offline.test.mjs                # no gate and no test reads the network           (step 4)
time pnpm status                                          # with gh signed in, in a repository with an active
                                                          # milestone and sub-issues: prints "GitHub: read"; its
                                                          # time and counts pasted in the PR                  (step 4)
node scripts/plan-shared.test.mjs                         # the page and status name the same work          (step 5)
node scripts/work-order.test.mjs                          # work-order on the shared plan                   (step 5)
node ci/checks/meta/pc1-positive-control.mjs              # known-bad cases still fail as recorded
pnpm meta
```

## Build map

Owner-only files, each asked for at its edit and named under `## Gate changes`: `ci/**` in every step;
`package.json`'s scripts in steps 1, 2, 4 and 5 (each wires the tests it adds into `meta` in the same step, so W1
stays green); `process/intake.md` and `.claude/skills/**` in step 3. A project takes the `status` script's
`--online` by sync, as any merged script; one whose `status` script differs is asked by sync, and still reads GitHub
at session start, since the hook passes `--hook`. Steps 1 and 3 share no file and can run side by side.

1. **The planner and owed things as data** — `ci/checks/lib/plan.mjs`, status's owed list moved into
   `ci/checks/lib/owed.mjs` with §2's facts, `decision-lines.mjs` returning owed things; status prints what it
   prints today. `scripts/plan.test.mjs`, wired into `meta`. ~400 lines.
2. **Status prints the plan** — In parallel replaces Also unblocked, every line in §1's form, the step lines' facts,
   the shaping Next's who; the five new fixtures; S1's `also` → `parallel`. The pull request names every other changed
   expected line, case by case (the owner, Q4). Blocked by step 1. ~500 lines, most of them fixtures.
3. **Intake and skills** — I1's warning with its cases in `scripts/skills.test.mjs`, the `process/intake.md`
   sentence, `/log-feature #n` in `.claude/skills/log-feature/issue-mode.md` with its pointer, `/work-ticket`'s claim
   branch and empty commit first; the count of readable `Touches:` lines on its day. No `package.json` edit.
4. **The online part** — `ci/checks/lib/github-state.mjs` (the read, the caps, the claims, local and remote), the
   hook and `--online`, `package.json`'s `status` script, §6's kinds, the online Next rows;
   `scripts/github-state.test.mjs` and `scripts/github-state-offline.test.mjs`, wired into `meta`. #535's count and
   line ride this step or follow it, as their own pull request. Before the pull request is marked ready, one timed run
   in a repository with an active milestone and sub-issues (a test repository, or a project on slipway with only its
   numbers recorded), its time and counts in this doc's Changes (AR-6 of the 0.2 review). Over 5 seconds, the step
   stops and asks the owner: split the read, or raise the budget. Blocked by steps 2 and 3. ~500 lines.
5. **The page on the shared plan** — first, as an Acceptance line of its ticket, "F-07's Fit is filled, describing
   F-07 as amended, before its review runs", the session asking the owner where the Fit needs the owner's judgment
   (§10); then `ci/work-order.mjs` per §10, `scripts/plan-shared.test.mjs` wired into `meta`, and
   `dev/features/work-order.md` amended with its one-round review. Blocked by step 4. ~300 lines.

**From the 0.2 review, wording that rides a step** (the owner, 2026-10-25: "Wording-only findings ride the build steps
they touch"). Step 4's waits column was applied in 0.6, and step 1's wording in 0.7, `yours` in §1's person rule rather than the who list. Step 1: §1's who list gains `yours`, and §1 says the main step's who comes "from §4's table, which takes
`STEPS` for the cases it does not list" (AR-13). Step 4: §6's table gains a waits column (each of its kinds waits on
nothing), and Verify's timed run is worded as above (AR-13).

## Out of scope

- Starting anything in parallel automatically: status says what is safe; the owner or an agent starts it.
- A JSON output for a pane or another tool, or a file it reads: the plan is data exported from
  `ci/checks/lib/plan.mjs`, which a pane imports (the orchestrator session, Q5; as #385 left it). `status --plan` prints
  JSON for the work-order page alone (§10).
- A cache of GitHub's answer (the owner, Q3).
- An epic as a source of tickets for a repository with no active milestone (F-07's deferral stands).
- Trusting pull requests by collaborators or by a bot account (the owner, AR-8; Known limitations). Saying when there
  are any is #535.
- Reading comments or review threads, or any owner question but `needs-shape`.
- Ranking Needs attention, bar a review owed again (§4) and the fold of what blocks only later milestones (§3, §4).

## Open questions

Each answered on 2026-10-23 or 2026-10-25, brought one at a time with the orchestrator session's advice beside it.
The owner's words, unedited, are in PR #533's body; D-050 records them.

- ~~Q1 (the owner): what "safe" reads for an agent's work before it starts.~~ The issue's `Touches:` line, plus a
  fixed file list per owed kind; unknown is never offered in parallel, and may still be the main step. Once a pull
  request is open, its changed paths count as well. Unreadable lines are made visible: intake writes paths only, I1
  warns, and the pull request reports how many parse. The owner is one person (§1–§3, §9).
- ~~Q2 (the owner): how many in parallel.~~ 3 in all, the main step counted, from one function work-order and status
  share; the rest stay in Needs attention marked startable (§3), bar what blocks only later milestones, which §4's
  fold line counts (#612).
- ~~Q3 (the owner): how the online part reads GitHub, and what counts as waiting on the owner.~~ `gh` with the
  owner's login at every session start and on `pnpm status`, one 5-second budget, no cache, all or nothing, the
  reason in fixed words, never failing the hook; the four kinds, the owner's own pull requests only, `merge`
  addressed to the owner (§5–§7).
- ~~Q4 (the owner): fold Also unblocked into In parallel or keep it.~~ Folded, with a fixed order for the owner's
  work (a value risk before an open question), the ten `also` cases changing only by the rename and the duplicates
  bar what the pull request names, and a file list for the skeleton (§1–§2, §9).
- ~~Q5 (the orchestrator session): a form a pane can read.~~ The exported module; no new output.
- ~~AR-1 (the owner): shaping and the person rule.~~ Shaping is the owner's work and an agent's, and nothing else of
  the owner's is offered beside it; work-order's order stays: ready builds first, shaping only when fewer than three
  are ready (§1, §3, §4).
- ~~AR-2 (the owner): what the page shares.~~ Full sharing of the choice, not of status's output rules; one test runs
  both on one fixture; F-07's review covers only the amended sections, in one round (§3, §9, §10).
- ~~AR-3 (the owner): `needs-shape`.~~ Only issues the owner opened are listed; `/log-feature #n` reshapes in place,
  and asks before reading an issue the owner did not open (§6, §9).
- ~~AR-7 (the owner): a ticket offered twice.~~ A branch named `i<n>-` claims it, matched strictly; a claim with no
  commit for 2 days and no pull request goes stale and is said; remote branches share the budget and the
  all-or-nothing rule, local ones are always read (§5).
- ~~AR-8 (the owner): other people's pull requests.~~ The owner's account only; collaborators claim through branches;
  a bot account is a known limitation (§2, §5, Known limitations).
- ~~AR-11 (the owner): when to record the decision.~~ Now, as D-050, with `Amends: F-17, F-07` and every answer above
  (§8).
- ~~The 0.2 review (the owner, 2026-10-25): how to take it.~~ "Serious ones in 0.3, plus any finding that changes what
  the feature does. Wording-only findings ride the build steps they touch. One last review of 0.3; what it finds goes
  into build tickets, never a 0.4." A stale branch keeps claiming its ticket until it is deleted (§5).
- ~~AR-8 of the 0.2 review (the owner): the reopen trigger.~~ Detected, not prose: the `other-account` count and line
  (§5), filed as #535, and D-050's `Reopens when: #535 closes`.
- D-055 (2026-11-02) adds one rule to a leaf's readiness here: a wait written only in an issue's prose holds it, with an
  owed `prose-wait` line saying so, and status's Next line names a held issue that comes first. F-18
  (`dev/features/milestone-board.md` §3) carries it, built after #542 as F-18's step 1. Owner: F-18's step 1.
- ~~AR-9 of the 0.2 review (the owner): F-07's Fit.~~ In step 5, as an Acceptance line of its ticket (§10, Build map).

The 0.2 review's findings, sorted by the owner's rule: AR-1 to AR-12 change what the feature does or how it is built,
and are in 0.3; AR-13's three behaviour points (the Next row for leaves that cannot be offered, claims on the page,
an expired token) are in 0.3, and its four wording points ride steps 1 and 4.

## Changes

- 2026-10-23 · ADDED · 0.1, shaped from #445
- 2026-10-23 · MODIFIED · 0.2, from the 0.1 review (`docs/reviews/2026-10-23-parallel-plan-0.1.md`): the owner's
  answers to AR-1, AR-2, AR-3, AR-7, AR-8 and AR-11 (D-050), and AR-4 to AR-6, AR-9, AR-10 and AR-12 to AR-17 taken as
  spec corrections. #533
- 2026-10-25 · MODIFIED · 0.3, from the 0.2 review (`docs/reviews/2026-10-25-parallel-plan-0.2.md`): the owner's
  answers (a claim never released by age; the `other-account` count, #535; F-07's Fit in step 5) and AR-1 to AR-12
  with AR-13's behaviour points; AR-13's wording rides steps 1 and 4. #533
- 2026-11-04 · MODIFIED · 0.4: §5 call 2 reads `Blocked by` numbers as an issue or a pull request, as F-07 0.2 does;
  an open pull request holds, a merged or closed one clears, and a number GitHub holds as neither is unknown, with a
  `blocker-unknown` line, never a failed read (the owner, 2026-11-02). #607
- 2026-11-04 · MODIFIED · 0.5, from the 0.4 review (`docs/reviews/2026-11-04-parallel-plan-0.4.md`), the last round:
  a not-found item issue is `#n not found` with an `item-not-found` line, never a failed read, and a pull request
  closed unmerged holds with F-18's line (the owner, 2026-11-04, AR-1); the kept answer is named by each error's
  `path` (AR-2); the comparison run is one where the number is an open issue (AR-3); lines for open leaves only (AR-4),
  one per leaf and kind (AR-5); who `you`, rank 5's cost stated, a `When` added (AR-6); `__typename` read, and a
  `Verified against:` line (AR-7). The owner chose this 0.5, past 0.3's "never a 0.4", for #607 (2026-11-04). #607
- 2026-12-14 · MODIFIED · 0.6, as built: the `Owed:` parts in §2 and §4 (#706), a review owed again first in Needs attention (#671), and §4's Next rows, §5 Claims, §6's waits column and the claim cases in §9 and Acceptance (#541). #755
- 2026-12-14 · MODIFIED · 0.7, from the 0.6 review (`docs/reviews/2026-12-14-parallel-plan-0.6.md`), in Contract and
  Acceptance: `self` and `inProgress` (AR-1), the reasons table (AR-2), the claim, own-pull-request and review-owed rules recorded (AR-3, §8), §1's
  who (AR-5), the owed-checks row (AR-6), `github-lines.mjs` (AR-7), when local branches are read (AR-8), the linked
  count (AR-9), other-repository issues (AR-10), a shipped doc owed again (AR-11), the missing cases (AR-12), the
  example's words (AR-13), the child's 4,900 ms (AR-14), `Verified against:` (AR-15), the `after` wait (AR-16) and the
  offline owed-checks row (#755's cold review). Declined here: AR-4's `[]` files for the Wait and Clear rows, since it
  changes what status does (follow-up #771); Known limitations records the effect. #764
  The 0.7 review's AR-11 and limitations are applied; the text findings left are #771, the behaviour ones #772 and #774.
- 2026-12-14 · MODIFIED · 0.8 (#771): the Wait and Clear rows write no file, and waiting leaves the owner free (§4); the
  0.7 review's text findings AR-2 to AR-4 and AR-6 to AR-9, and what #774 changed in §5, §9, the Threat model and Known
  limitations.
- 2026-12-14 · MODIFIED · 0.9 (#772): an item issue left open over closed sub-issues is named, for closing or for its
  owed checks (§4); an item issue in another repository holds the close row; §4's close row says each item's own issue
  is closed, as #767 built it (AR-2 of the 0.8 review). The other-repository hold is AR-2 of the 0.7 review.
- 2026-12-15 · MODIFIED · 0.10 (#612): a `backstop` column on §2's table, each kind's `blocks.milestone`, §3's
  `later` and near, and §4's fold line. The decision on status's GitHub read (D-050) records that a folded thing is never
  In parallel.
- 2026-12-15 · MODIFIED · 0.11 (#787): the lines that say why the close row is held (`item-held`, §2 and §4), which item
  issue the Close row names when several qualify, that an item that moved holds nothing and an item with more than 50
  sub-issues does, and §9's cases for the Close row and the other-repository hold (AR-1 to AR-5 of the 0.9 review).
- 2026-12-16 · MODIFIED · 0.12 (#786), wording only: the 0.8 review's AR-3, AR-4 (§5), AR-6 and AR-7, the unknown-paths
  `review-unchecked` line as #784 built it, and the 0.10 review's AR-2, AR-4 (§2) and AR-5 to AR-8.
- 2026-12-21 · MODIFIED · 0.13 (#791): each kind that waited on #791 has a check at a milestone event, the owner's no or a
  reason it needs none (§2; D-064 and D-065), and a line a check will fail on names the event, or says the checks are red,
  in place of "nothing status tracks" (AR-4 of F-15's 0.5 review). An open decision is no longer offered prose as a way out.
  Then the 0.13 review's findings, before it merged: a red line is rank 1 (AR-1); a review of an earlier PRD version
  written from D-065's day on is still read (AR-2); a severity nothing can read counts as severe (AR-3); Acceptance, §9's test and §2 agree (AR-4, AR-5); a missing Resolves by column no longer turns the
  existential check off (AR-6); and AR-7 to AR-12's wording. Code review of the build: an earlier review's finding clears only with a tracker in its
  own row, and the PRD's approval and an item GitHub does not hold are the owner's no (D-065).
- 2026-12-22 · MODIFIED · 0.14 (#796): each `item-held` line about another repository says to close it there if it is
  still open, and to run `/close-milestone` by hand once every issue of the milestone is closed (§4, §9). Acceptance
  lists three cases #787's tests pin, and the one wording.
- 2026-12-22 · MODIFIED · 0.15 (#796), from the 0.14 review (`docs/reviews/2026-12-22-parallel-plan-0.14.md`): the shared
  sentence waits on every item being done and the gate being green, since an unstarted item or an owed check can remain
  once every issue is closed (AR-1); the Acceptance cases fit each other and the printed line (AR-4); `Verified against:`
  says the wording is new here (AR-5). The skill's knowledge of these lines (AR-2), the backstop's reason (AR-3) and which
  text wins when two fit (AR-6) are #827, recorded in Known limitations.
- 2026-12-22 · REVIEWED · 0.15 (`docs/reviews/2026-12-22-parallel-plan-0.15.md`): no change to the Contract, Acceptance
  or Verify. AR-1 and AR-3 are in Known limitations; they and the two Acceptance cases' missing conditions (AR-2) are #827.
- 2026-12-24 · ADDED · #741, built ahead of the Contract, whose `lesson` row and Next line table do not say it yet: the next
  version takes it in. Lesson reviews are one line under Needs attention, listed 30 days ahead. From 7 days before the date,
  or once it has passed, status puts them on the Next line, ahead of every other case bar step 0, and prints the step they displace on a
  `**Then:**` line under it. The planner (§3) is unchanged, and status passes it that step with the owner busy.
- 2026-12-25 · MODIFIED · 0.16 (#871): the merge line needs a successful `meta` and `verify` on the pull request's head commit
  (§5, §6), and two more `merge` rows say what to do without one, or when status could not read which checks ran.
- 2026-12-25 · REVIEWED · 0.16 (`docs/reviews/2026-12-25-parallel-plan-0.16.md`): no change to the Contract, Acceptance or
  Verify. The sentinel test plants a check name and Threat model names the 100 checks (AR-2), Fit names `head-checks.mjs`
  (AR-6), and AR-1 and AR-3 to AR-5 are in Known limitations. AR-6's two wording points in the Contract wait for its next version.
- 2026-12-29 · MODIFIED · 1.0, as built (#542). The text now says what the code does; the record of what changed during the
  build is the step tickets' acceptance lines. #538: the planner and owed things as data, no printed line changed. #539:
  In parallel replaces Also unblocked, five status fixtures, every changed expected line listed in its pull request. #540:
  I1's `Touches:` warning, the claim commit, `/log-feature #n`. #541: the GitHub read, its failure lines, claims, the
  stale-branch line, the offline rule, and a not-found item shown `#n not found` and held, not read as open (#607). #741:
  lesson reviews are one line listed 30 days ahead; within 7 days they take the Next line, the displaced step prints on a
  `**Then:**` line, and status gives the planner the files the reviews are answered in.
- 2026-12-29 · MODIFIED · 1.0, a design change at step 5 (#542): status gains `--plan`, a mode that plans from a read
  piped to it, and the page asks status for its main step and picks instead of building the planner's inputs itself (§10).
  The 0.16 review's AR-6 wording is taken.
- 2026-12-29 · MODIFIED · 1.0, corrected from its one review, text to code (#542), with no version move (the owner,
  2026-10-26): the `other-account` line is not built until #535; the cut-line `blocker-unknown` line; which lessons the
  one line counts; shaping goes by builds offered, where D-050 says ready; `--plan`'s shape check, which was code that
  was wrong and is fixed in the same pull request; and smaller names and facts.
