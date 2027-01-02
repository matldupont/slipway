# Decisions

A ruling that lives only in a closing comment or a chat transcript gets re-litigated. Record decisions here as they are made.

Each entry: ID · status · decision · why · consequences · supersedes. Superseded entries stay, struck through.
Slipway's decisions are `D-<n>`; add this project's own as `PD-<n>` (`PD-1`, `PD-2`…), so a slipway sync
never collides with them (D-015).
A decision that changes a feature says so on an `Amends: F-<n>` line, and what reopens or closes it goes on a
`Reopens when:` or `Closes when:` line; when one fires, the owner replaces it with `Reopened YYYY-MM-DD:`,
`Closed YYYY-MM-DD:` or `Reviewed YYYY-MM-DD: stands —` and the reason.

## D-001 — Can `main` be protected on this plan? *(open — owner, BOOTSTRAP §0)*

Required status checks may not be available for private repositories on every GitHub plan. **Decide by
attempting it**, not by reading documentation. If it is unavailable, record the accepted risk here. The
fallback already exists: CI runs on `push: main` as well as on pull requests, so a direct push is at least
detected.

## D-002 — The process leans on GitHub *(accepted)*

Issue forms, required checks, Actions workflows. Moving platform reopens intake, the merge gate and every
check wired to an event. Accepted concentration risk.

## D-003 — `verify` runs every task in every package, unfiltered *(decided 2026-09-10)*

No affected-package filtering at day 0. A filtered runner can skip dependents
(`--filter='[HEAD^1]'` without `...`) and exit 0 having run nothing when no package matches. Revisit when
CI time is a measured problem.

## D-004 — Meta checks are zero-dependency *(decided 2026-09-10)*

`ci/checks/` runs on bare Node with no install step, so the harness that proves the other gates cannot be
broken by a dependency. Cost: YAML is read as a declared subset, and anything outside it exits BROKEN.

## D-015 — Projects take slipway updates by a locked, declared sync *(decided 2026-09-23)*

Amends: F-01

A project must be able to take a newer slipway without losing anything, and without a merge that needs
judgment on every file. Most of what slipway ships is prose, where a three-way merge is least reliable.

- **Ownership is declared.** Every shipped path has a class: `managed` (slipway's; replaced on sync),
  `seeded` (written once at creation, never touched again — the PRD, FRAME, the answers to D-001–D-014),
  or `merged` (`package.json` scripts, key by key; narrowed from settings keys and `CLAUDE.md` blocks when
  sync was built — `CLAUDE.md` imports slipway's rules instead of merging them). A check
  fails on a shipped path with no class.
- **Managed files are locked; projects extend, not edit.** Each project records the version it is on and
  a hash per installed file. A check fails when a managed file differs from its hash, unless the path is in
  an overrides list with a reason. Slipway provides extension points (local checks, a project section in
  `CLAUDE.md`, project skills beside the shipped ones), so an override is the exception, not the way to
  customise.
- **IDs are owned by prefix.** Slipway keeps `L-` and `D-`, so existing citations stay valid; a project's
  own lessons and decisions are `PL-` and `PD-`. The sync never renumbers: that would break every old link.
- **Script plus skill.** A zero-dependency script does the sync — refuses a dirty tree, works on a branch,
  lands through a PR, prints a plan first, merges instead of overwriting any file that changed, never
  touches `seeded` files, and keeps a removed file the project edited. A skill wraps it for what needs
  judgment: conflicts in prose, migrations written as steps, and the PR's `## Verification`.

Consequences: releases are tagged, with a changelog and per-version migrations. Projects created before
this adopt it once, taking their base version from the `chore: start from slipway <sha>` commit, and
move their own lessons and decisions (the ones slipway does not ship) to `PL-`/`PD-`; slipway's own
`L-`/`D-` IDs, `L-57` onward included, stay as they are. Declined: free edits with a merge on every sync (drift makes
each sync costlier until projects stop syncing), and shipping skills and checks as a plugin and a package
(it conflicts with SLIPWAY.md's self-containment; revisit if the merge surface stays large).
Slipway does not rewrite published history; if it ever has to, it ships the recovery with it: `sync` names the
nearest commit and the command that re-points the project. The 2026-09-24 rewrite that removed a private name
from one lesson is the example.

## D-016 — Slipway maintains itself; it asks owners only about their product *(decided 2026-09-24)*

Slipway teaches engineering **practice**: frame before building, test the riskiest assumption, time-box
milestones, verify before calling work done. An engineer who learns these is better at the job without
slipway. Slipway's **machinery** is different: ownership classes, manifests, overrides, upstream diffs,
`PL-`/`PD-` numbering, check ids and the formats checks parse. That is slipway's business, and an engineer
must never have to learn it to use slipway.

- **The test.** A check that fails, or a question a skill asks, makes sense to someone who has never opened
  slipway's own docs. It names the project's own thing (a file, a risk, a milestone) and the next action.
- **Mechanical decisions are slipway's.** When a choice follows from slipway's own rules, slipway makes it
  and reports it in the PR. It doesn't ask the owner to approve its upkeep.
- **Questions are about the product.** When only the owner can answer, the question says what changes for
  their project and what each answer means for it. It doesn't mention hunks, diffs, ID prefixes or check ids.
  Those go in the PR body, for review.

Consequences: check messages, skill questions and `pnpm status` are held to the test. The audit that finds
where machinery shows is #63, and sync's questions are #62. On the first real sync (2026-09-24), an
experienced engineer said the questions "mean nothing to me" and accepted every recommendation. That cost
time and protected nothing. Declined: documenting the machinery better. A tool that needs its own manual
before it helps is one more complex thing to learn.

## D-017 — Project state for non-technical readers is a generated page, not a board *(decided 2026-09-24)*

Amends: F-02

A project's non-technical members need to see where things stand without reading issues or `STATE.md`.

- **Generated, read-only.** A static page built from `docs/milestones/` by the same lib `pnpm status`, MS1
  and K1 read. Nobody edits it, so it cannot drift. A GitHub Projects board was declined: a second,
  hand-kept source of truth goes stale, which is what `pnpm status` exists to prevent.
- **Built, not served.** CI rebuilds it on every push to `main` and once a day, for the day count.
  Rendering per request (a Worker) was declined: `main` changes only on a push, so it adds a runtime, a
  token and a second reader of the repo for no fresher content. Reopen it if the page ever shows live
  GitHub state (open PRs, CI).
- **Opt-in, and an allowlist.** Off unless AGENT.md turns it on. Only milestone-level fields are
  published; decisions, risks, questions and issues never are.

Consequences: the first host is GitHub Pages, public but `noindex`, which is not access control. A
private page (Cloudflare Access) is a later value of the same AGENT.md key. Spec: `dev/features/roadmap-page.md`.

Revised 2026-09-30 (owner, in #68's review, PR #160): **the public page reads frontmatter only.** No-gos and any
other text from the body's sections stay off it, and the title comes from a frontmatter `title:` or a plain H1 on
the body's first line. Three review rounds each found a markdown shape that let hidden body text through a
section reader; reading no body section removes the class. Owner-only views may still read the body.

## D-018 — Slipway ships its intake and ticket skills *(decided 2026-09-25)*

Amends: F-04

The build loop (step 5) and the feature lane name `/log-feature`, `/log-bug`, `/log-followup` and
`/work-ticket`. Until now they were the author's personal skills: slipway named them as "user-level" and had
to work without them, so `/bootstrap` and `/clarify` said "where installed". Anyone else starting from
slipway, a teammate on the author's own projects included, hit a dead end at step 5. Those skills are what
made agent work consistent in practice.

- **Shipped, managed, configured.** The four skills ship in `.claude/skills/` as `managed` files. Every
  project-specific value (repository, labels, milestone rule, board fields, paths, quality gate) is a key in
  `AGENT.md`, and `AGENT.md` documents each key. No skill names a product; a key an existing project lacks
  takes a documented default.
- **Each maps to a step and a check,** so shipping them does not make slipway a pile of skills: intake
  produces issues I1 accepts and feature docs F1 can schedule; `/work-ticket` opens PRs P1 accepts.
- **Intake goes both ways.** `/log-feature`, `/log-bug` and `/log-followup` end by asking which existing
  work the new issue changes, and edit only what the owner confirms (D-016's rule for questions applies).

Reverses: "slipway must work without personal skills". Consistent with D-015, which declined shipping skills as
a plugin: these are files in the project, like the other shipped skills. Consequences: Claude Code loads a
personal skill over a project skill of the same name, so anyone holding personal copies keeps running those
until they retire them. Slipway's own repository keeps filing its issues by hand: its `AGENT.md` is the
template. Spec: `dev/features/intake-skills.md`; #46.

## D-019 — Experience settles a value risk when it says what would prove it wrong *(decided 2026-09-28)*

Amends: F-05

K1 let nothing past the walking skeleton until every value risk had a Result from a test with a bar written
first. Two honest cases have no test: a feature that is **table stakes** in its domain (a product without it
is not usable, so there is nothing to ask), and a risk the **creator, as the user**, or a **domain expert**
already knows the answer to. Until now the only way through was a decision that read like a waiver.

- **Experience is evidence, with a closed list of reasons.** A value risk's Result may read
  `experience: table stakes`, `experience: creator is the user` or `experience: domain expertise`. No other
  rationale: a fourth is a change to this decision, not a FRAME edit.
- **Every one names what would prove it wrong.** Its evidence in `docs/product/evidence/` carries a
  `Wrong if:` line in the owner's words. Without it K1 fails the risk. That line is the row's bar, the way a
  Threshold is a test's; a `Wrong if:` that comes true reopens the risk.
- **`/kickoff` interviews for it, one question at a time,** and never writes a rationale or a refutation the
  owner did not give. No refutation means no settlement: the risk gets a cheapest test and a Threshold.

Reverses: "only a test, or a decision to build ahead, settles a value risk". The test path and the decision
override stay; experience is a third answer, not a replacement. Consequences: K1 gains two findings and
skips its no-Threshold rule for experience rows; `pnpm status` shows the risk as settled and names the
rationale; the FRAME and evidence templates say so. Declined: a free-text rationale (an excuse box nothing
can refute) and putting the refutation in the Threshold cell (prose in a table, and "set before" would mean
nothing there). Spec: `dev/features/experience-evidence.md`; #47.

## D-020 — A milestone's next slice starts from its Contents line, and intake reads the decisions record *(decided 2026-09-29)*

Amends: F-06

Starting a Contents item the milestone already bet on had no path: `pnpm status` said "pick the lane", and
`/log-feature` argued against the bet again. No intake skill read `decisions.md`: on a project's first
milestone a slice touched two decisions that disagreed, and only a hand read found it.

- **One command, not a new skill:** `/log-feature M1#2` (D-016: nothing new to learn). It seeds the problem
  from the Contents line and its PRD entries, skips the argument and the scheduling, and otherwise shapes and
  files as for an idea. A bounded item goes to `/log-followup` with the line as its frame.
- **Started is written on the line.** After filing, the skill appends the issue to the item's line; `pnpm
  status` names the first item without one and the command that starts it. Status stays offline.
- **`/log-feature` reads `decisions.md` in full,** lists the decisions a feature touches, and, when two
  disagree or one forbids what the feature needs, asks the owner which stands before any doc is written.

Declined: a new skill (a second command and a copy of the pipeline); `/work-ticket M1#2` (it builds from a
contract the item does not have yet); a check that finds conflicting decisions (the disagreement is in
words, and the real pair cited no shared id). Spec: `dev/features/next-slice.md`; #118.

2026-10-23 — D-050 amends "Status stays offline" for one read of the owner's GitHub work at session start and on
`pnpm status`, which feeds the plan only. A started item is still read from the milestone file.

## D-021 — Sync removes an override slipway has absorbed *(decided 2026-09-30)*

Since #132, an override whose file ends up byte-identical to slipway's copy is recorded at slipway's hash
and listed stale, and `sync --apply` exited 1 until the owner deleted the entry by hand. There was nothing
to decide: the entry excuses nothing, and D1 flags it until it is gone.

- **`--apply` removes it** from `.slipway/overrides.yaml` in the sync commit, one output line per path, and
  the plan says so ahead of time, outside "Needs you". It is the one edit to that seeded file sync makes
  without asking. Every other line stays byte for byte; an override whose file still differs is never
  touched, and one that names a file slipway no longer maintains is still the owner's to remove.
- **Needs-you is not a crash.** Owners run `pnpm -s use-slipway sync`, and the shipped script is
  `npx --loglevel=error github:…#main`: pnpm adds no `ELIFECYCLE` line under sync's exit 1, and npx no
  warnings about pnpm's settings. Neither change alone clears both.

Declined: exiting 0 whenever rows need the owner (the exit code is how the skill and an owner's shell tell
"needs you" from "done"); `pnpm dlx` in the script (its cache can serve a day-old `#main`). Spec:
`dev/features/template-sync.md`; #135.

## D-022 — The owner's work order is a local page over the milestone and live GitHub state *(decided 2026-09-30)*

Amends: F-07

An owner running several agent sessions needs to know which issues on the active milestone are ready, which
can run side by side, and what starts each. `pnpm status` names one step and stays offline; the roadmap page
is published, so it never shows issues or commands (D-017). A hand-kept version of this page drifted within
days, as D-017 predicted for anything kept by hand.

- **Rendered on demand, locally.** `pnpm work-order` reads the active milestone's Contents and, through `gh`,
  the issues its items name, and writes one HTML file to the temp directory. It is never hosted, published or
  committed, so it may show issue numbers, titles, blockers, commands and the designation line.
- **Nothing else of an issue.** From a body it reads only the designation section, `Blocked by:` and
  `Touches:`. Every value is escaped and the page has no script: issue text is written by other people.
- **Parallel-safety is declared at intake.** An issue's optional `Touches:` line lists the paths its PR will
  change; intake writes the folder when unsure. An issue without one conflicts with everything.

Consistent with D-017: its "reopen for live GitHub state" is about the published page, which stays as it is.
Declined: live state in `pnpm status` (it runs in every session's hook and must not need the network), and
an epic as a source for repositories with no milestone (an epic's order is prose, not its sub-issue order).
Spec: `dev/features/work-order.md`.

2026-09-30 — `--serve` (#183): serving the page on the loopback address (`127.0.0.1`) to the owner's own browser
is within "rendered on demand, locally". It is a listener only the owner's machine reaches, not hosting: the page
is still never hosted, published or committed.

2026-10-23 — D-050 amends "Declined: live state in `pnpm status`" for one read of the owner's GitHub work at session
start and on `pnpm status`, and the page's main step and picks now come from the plan status uses.

## D-023 — The trust line: defend against other people's content, not the owner's own tree *(decided 2026-09-30)*

Slipway's gates and skills defend against content from other people: their pull requests, issues, fixtures
and dependencies. A defence against the owner's own working tree, a hand-set environment or a deliberate local
action is a known limitation, written in the PR with one line on why a pull request cannot cause it. It is not
a fix, an issue or a commit.

The line was applied before it was written down: #123 (switching the drift check off), #124 (a reused branch's
planted settings), #126 (a branch's own hook scripts) and #133 (files a pull request can commit that change which programs the gate runs) were
each judged by one question, "can a pull request's committed files cause it?" A yes was fixed or tracked; a
no became a known limitation.

Why: the owner can already change anything on their own machine. A defence there prompts on ordinary work and
stops nobody who means it. Declined: guarding the local `.git` directory and hand-edited workflow or script
keys, which a reviewer sees in the diff. Written up as §3 of `process/decision-defaults.md`; #152.

## D-024 — A check deferred to after merge is written on its Contents item until its result is recorded *(decided 2026-09-30)*

Amends: F-09

A PR that can only prove part of its issue once `main` deploys closed the issue on merge, and the check it
moved to after merge was never run: twice in a row on a real project's first milestone.

- **The issue stays open.** That PR links `Part of #n`, and its diff adds an `Owed:` line under the milestone's
  Contents item. `pnpm status` lists it; `pnpm meta` fails a closed milestone that still has one.
- **A result is a comment, and the line points at it.** The run is posted as a comment on the issue (date,
  environment, each journey's result); a trivial PR turns `Owed:` into `Ran:` with that comment's URL. A
  `fail` stays owed until a later pass or a linked bug.
- **No waiver.** A check that will never run is removed in a PR that records a decision.

Declined: a follow-up issue per deferred check (status would still need a repo line); GitHub state alone
(status reads no network, D-022); status without a failing check (advisory only). Spec:
`dev/features/deferred-checks.md`; #176.

## D-025 — Under `.claude`, everything is gate code but skills *(decided 2026-09-30)*

The hook guard runs a checkout's hooks only while its gate files are the default branch's. Under a `.claude`
folder, gate code is what runs without being invoked (settings, hooks) plus everything else there by default
(agents, commands, and whatever Claude Code reads from that folder next), so a new path stays covered without
being listed. Skills are exempt, because a skill runs only when it is invoked: a branch that changes only
`.claude/skills/**` keeps its Stop hook.

The backstop: `.claude/skills/**` stays owner-only, so the harness asks before each edit, and the PR check
requires a `## Gate changes` line for it. A skill change is seen at the pull request, not at the Stop hook.

Consistent with D-023. Declined: listing the gate paths under `.claude` one by one (a path nobody listed
would not count), and exempting `.claude/commands/**` with skills. #173.

Superseded in part by D-039: a skill folder that is a plugin is gate code.

## D-026 — The lockfile check trusts the registry host the project's `.npmrc` names *(decided 2026-10-01)*

A project on a private registry (Artifactory, Verdaccio, a mirror) has pnpm write `tarball: <address>` beside each
package's integrity. LK1 accepts that when the address is `https` on exactly the host the root `.npmrc` `registry=`
line names, and the integrity hash is still required. Any other host, an `http` address, a user or password in
the address, or no hash still fails; a `.npmrc` the check cannot read as one address (two `registry=` lines, a
variable, an empty value) makes LK1 BROKEN rather than pass. `.npmrc` is already a gate file, so changing the
host reaches the owner as a `## Gate changes` line. A project with no `registry=` line is judged as before.

Consistent with D-023: a pull request can change `.npmrc` and the lockfile together, but not unseen. Known
limitation: scoped `@scope:registry=` lines, and a registry set outside the root `.npmrc`, are not read, so
those projects keep a dated exception per package. Declined: keeping an exception per package (hundreds of
excuses, or the check dropped), a separate owner-written list of hosts (a second place to keep in step with
`.npmrc`), and trusting any `https` host. #147.

## D-027 — Slipway is released from version tags, staged by CI and approved by the owner at npm *(decided 2026-10-05)*

Amends: F-10

Slipway is published to npm as `use-slipway`, under the MIT licence. A release is a pull request that sets
`package.json`'s `version`, merged to `main`; then the tag `v<version>`, pushed by the owner on that merge commit;
then the owner's approval. CI does not publish: on the tag it stages the package with npm trusted publishing (no
token exists, in the repository or anywhere), and the package becomes public only when the owner approves that
exact package at npm with their second factor. Nothing else releases: not a merge, not a schedule, not a local
machine, not a session. Versions are semantic: below 1.0 a breaking change to what a project receives or to a
command raises the minor number, anything else the patch number. A version with a pre-release part (`0.2.0-rc.1`)
goes out under the npm label `next`, never `latest`. A project's `use-slipway` script runs `use-slipway@latest`,
so it takes the newest release each time it syncs; to pin one, the owner edits that line to `use-slipway@0.3.0`,
and sync reports the edited line instead of overwriting it. A published version is never replaced: a fix is the
next version.

Why: until now every project took whatever `main` was that minute, so there was nothing to pin, announce or roll
back to. npm matches a trusted publisher on the repository and the workflow's file name, not on the ref or the
file's content, so checks inside the workflow guard against mistakes only; an approval of the package itself, with
a factor no session holds, is the one gate that binds what is published. Consequences: `release.yml` is slipway's
own (internal, never shipped) and owner-only gate code, in two jobs so that tested code never holds the publishing
identity. The owner, outside the repository: links `use-slipway` to the workflow as a stage-only publisher under an
environment `npm` limited to `v*` tags, sets the package to require two-factor authentication and disallow tokens,
adds a rule that only they create `v*` tags, pushes each tag and approves each staged package. The first versions
are `0.1.0-rc.1` and `0.1.0`, above the placeholder `0.0.0`. Spec: `dev/features/release.md` (F-10); #91.

Declined: publishing directly from CI after an approval click on the GitHub run (the click comes before the
package exists, so it does not bind it), a project script pinned to the version the last sync wrote (it would run
the old code to do the sync, so it never moves forward), calendar versions (no signal for a breaking change),
publishing on every merge (a release nobody chose), a scoped package or organisation, a second `create-slipway`
bin, and a `prepublishOnly` guard (package scripts are merged into every project, where it would block theirs).

## D-028 — A cold review is required on four surfaces; the reviewing-tier list stays wider *(decided 2026-10-06)*

A cold review is required before merge on a change touching money, auth, schema or data deletion, and
`process/cold-review.md` → When is the one place that says so: every other file points at it or repeats those
words exactly. The wider list in `process/designation.md` → Review (money or checked math, auth or secrets,
concurrency, a schema, data integrity, data deletion) only picks the tier that reviews once a review runs. The two
lists differ on purpose.

Why: the two lists cost different things. A wider tier list costs a stronger model on a review that already runs.
A wider required list costs a second review, and "concurrency" and "data integrity" have no edge a reader can
check: most changes that store anything touch one of them, so the rule would mean every change, and a rule that
means every change is read as none. `/work-ticket` already runs a cold review on each pull request it opens, so
the required list matters for changes made by hand, where four surfaces a person can recognise serve better
than six they have to argue about. Which of a project's own surfaces count as data integrity stays in its
`Domain invariants doc`. #229.

Declined: requiring a cold review on concurrency and data integrity as well (more second reviews, on a trigger
nobody can test), and narrowing the reviewing-tier list to the four (a stronger reviewer there is cheap).

## D-029 — A review of an older version retires when the review that replaces it names it *(decided 2026-10-06)*

When a reviewed document is revised and reviewed again, the new review names each earlier review it replaces, one
`Supersedes: docs/reviews/<file>` line each. R1 stops reporting `provenance/stale` for a review once a current
review of the same document names it that way. Retirement is stated, never inferred: the earlier file stays as
it was written, and a stale review nobody names is reported as before. A line in a review that is itself stale
retires nothing. A line naming a file that is not a review, or a review of another document, retires nothing and
is reported. There is no chain: with three versions, the newest review lists both earlier files. The review
that retires another quotes a whole line of the document as its version line; a word found somewhere in it
retires nothing (found in review of #274's pull request).

Why: R1 read each review alone, so the review of an earlier version stayed red for as long as its file existed,
and the only ways out were deleting it (its findings and their trackers leave the tree), keeping the old version
line in the document, or a red default branch. Naming is the one signal a review written from memory cannot get
by accident: nobody edits an existing review to add the line, and an honest review does not name a file it does
not replace. #274.

Declined: retiring every stale review whenever any current review of the document exists (a version line
written from memory would pass beside an honest review, which is the failure R1 exists for), and retiring by
`Review date:` (a from-memory review dated the same day as an honest one would retire, and reviews and revisions
do land on one day).

Extended by D-043: a review whose reviewed path is gone retires the same way.

## D-030 — A recorded decision settles a failed run only by removing its line; a closed bug settles nothing *(decided 2026-10-07)*

A failed run stops owing in two ways, as before: a later `Ran:` line says `pass` for the same check, or the fail
line names the bug filed for it. Two things are added to D-024.

- **A closed bug owes again.** A fail line that names a bug stops owing only while that bug is open. Once it is
  closed with no later pass, the check owes again. `/close-milestone` reads the bug's state when it proves the
  gate; `pnpm status` and `pnpm meta` read no network (D-022), so they keep reading a named bug as settled.
- **An accepted failure has no line form.** When a check ran, failed, and the owner accepts the result, the
  check line is removed in a pull request that records a decision saying why. That decision names the check and
  links the failed run's comment, so the history lives in the decisions record. "No waiver" stands: it now
  covers a check that will never run and one that ran, failed and was accepted.

Why: on a real project's first milestone a fail line merged naming a bug that was already closed, with every
check green, and an accepted failure had to name a bug to stop owing because the rule had no other shape for
it. #257.

Declined: a fail line that names the decision (` · decision PD-n`) and stops owing. It is a waiver with a
citation: a check can prove the decision exists, not that it is about this check, and a line that reads `fail`
and does not owe says less plainly what happened than a removal a reviewer sees in the diff.

## D-031 — After the round that ends the review, nothing is committed; a merge of the base is the one exception *(decided 2026-10-07)*

After the round that ends the review, nothing is committed: the pull request's head is the last reviewed head.
This holds in every lane, not only for a pull request that defers a check.

- **Every commit is seen by a verify.** Whatever a round's findings lead to, a fix or a line added to a
  document, is committed before the verify of that round, whether or not the finding broke a guarantee. The
  review ends with a verify that finds no broken guarantee, or with a first round that led to no commit.
- **What is left over is written down, not committed.** What that last verify or review found goes in the pull
  request's body as a known limitation, or into one follow-up that holds them all: never a commit, and never an
  issue each. Editing the pull request's description is not a commit. Narrowed by the leftover bar (D-054): a leftover
  becomes that follow-up only past the bar, and is otherwise declined; one more fix-and-verify round may come first.
- **A merge of the base branch is the one exception.** It is a merge of the fetched remote branch. The pull
  request names each merge commit and each file the merge stopped on, with what was kept, and the gate runs
  again on the merge. The list is the one git gives before anything is resolved: a conflict settled by keeping
  one side whole leaves no trace in the merge commit. An owner-only file on that list is shown to the owner for
  their yes before the gate runs, as any change to such a file is, then gets one verify, of that resolution
  only. A guarantee the merge breaks, or a red gate, stops the run and the pull request stays a draft (found in
  review of #283's pull request).
- **The pull request says which it is.** Its `## Cold review` ends by naming the last reviewed head and the pull
  request's head, and what lies between them, or that nothing does.

Why: the sentence was written once, in the rule for a check left for after merge, and `/work-ticket`'s review
rounds never said it. In one day three pull requests in one project applied it three ways: one held back a fix
that broke nothing, one committed four wording fixes after its last reviewed head and said nothing, one
committed a sentence and said so. All three merged, and a reader could not tell which commits a reviewer saw.
The owner merges on "what was reviewed is what merges"; this keeps it literally true. #283.

Declined: a named class of change after the last round (comments and documents outside rule files, each listed
as not reviewed): the session whose work is under review would judge what is in the class, and what the class
has left once rule files and tests are out is small. And anything at all, if listed as not reviewed: a code
change could merge unseen. A merge of the base that needs a round of its own in every case was declined too: a
pull request that conflicts with the default branch would cost a round per conflict.

## D-033 — Workflow files are read by one pinned parser, kept in `ci/checks/` *(decided 2026-10-07)*

The checks read a workflow file through a YAML parser, not by matching its text. The parser is one file of
js-yaml (5.4.2, MIT), copied unedited from its published release into `ci/checks/lib/vendor/`, with its licence
beside it and its hash pinned by a test. In front of it sits a reader of slipway's own, which refuses what it
will not vouch for. A workflow file it refuses, or one the parser cannot read, is unread: it counts for nothing,
and the check names it.

**How D-004 reads now:** nothing is installed, and `ci/checks/` still runs on bare Node with no install step; one
pinned parser is part of `ci/checks/`, and a workflow file is no longer read as a declared subset of text.

- **Each reader of workflow text.**
  - W1's reader (`ci/checks/lib/workflows.mjs`: what starts a workflow, its `run:` lines, the workflows it
    calls) moves to the parser, in #306's pull request.
  - FO1 (`ci/checks/meta/fo1-fail-open.mjs`) moved to the parser in the follow-up, #332. A workflow file the
    reader refuses is BROKEN (exit 2), naming the file and the reader's reason.
  - D1 (`ci/checks/meta/d1-drift.mjs`) stays: it compares a workflow file's hash and never reads it as YAML.
  - The command reader (`ci/checks/lib/commands.mjs`) stays: it reads one shell command line, which is not YAML.
- **Agreeing with YAML is not agreeing with GitHub's reader.** The reader refuses what the two are most likely
  to read differently: an anchor, an alias, a tag, a merge key, a key written twice, a key that is a list or a
  mapping, a directive, more than one document, and a top level that is not a block of keys. Any other
  difference between GitHub's reader and this parser is a stated limit, on a file both read and on a text only
  this parser reads.
- **The parser is stricter than GitHub's reader in one place real workflows meet, and that is a cost.** A
  closing bracket at its key's indentation, or a later line of a quoted text there, is not YAML to it. A workflow written that way is believed to run on GitHub (not tested for this
  decision) and is unread by the checks, which then report every gate it runs as not run. The report names the file and the line and says how to write it: the
  list on one line, or the closing bracket indented past its key. Nesting deeper than 100 is not read either.
- **It is not strict everywhere.** Review of #306's pull request found it reading what a stricter reader
  rejects: a document marker that is indented, a `...` marker, an empty key, a key over 1024 characters, a
  plain text that starts with a bracket or a comma, and a directive it does not know, which it passes over.
  The reader in front refuses the forms of each that are listed and tested. It is not a complete defence
  against every text this parser reads more leniently than a stricter reader: 5 known gaps are #339, and
  others may exist. All of them are the limit above.
- **What a project sees.** The parser and its licence notice arrive on the project's next sync, as files slipway
  maintains. Nothing is installed and no lockfile changes. A project with a workflow the parser does not read
  gets that report on the sync, and one edit to the workflow clears it.
- **A new parser version is a replacement, never an edit.** The pin moves only to a published release at least
  14 days old, in a pull request that replaces the file whole, moves the pinned hash and changes nothing else.
  The same checks run each time and are written beside the file: the download equals the registry's hash, the
  version's tag exists upstream at the commit the registry names, the built file's change since the pinned
  version is read against the upstream change, and the file is read for anything that loads code or reaches
  outside itself. 5.4.3 was the newest release on the day of this decision and was two days old, so 5.4.2 was
  taken (the owner's choice, 2026-10-07).

Why: hand-written reading of workflow files drew the same class of review finding in two pull requests. #237's
release test read by line and passed spellings it did not understand (#240). #301's W1 reader reached the review
cap with 3 findings open, each a file written to mislead a text reader into counting a gate that does not run,
in the check that proves the other gates run. Workflow files being owner-only was the one defence left, and it
rests on the owner's eye catching a file written to be misread. One parser ends the class for W1, FO1 and #240
together. #306.

Declined: a parser as an installed dependency (the checks would need an install step before they run, which is
what D-004 exists to prevent, and a dependency could then break the harness that proves the other gates), and
keeping the limit on record (3 findings stay open, and #240 is left to write a third reader by hand).

## D-034 — A session with no pin at all, nothing changed and exactly at `origin/HEAD` ends its turn unblocked *(decided 2026-10-07)*

With no pin the Stop hook cannot load the guard, so it blocks once a turn and has the agent run
`pnpm verify:fast` by hand (#154). The owner decided that one state is let through, in silence: the session id is
usable, no pin exists for it at all, the checkout has no change (no tracked change, staged or not, no untracked
file, no change in a submodule one level down) and its `HEAD` is the commit `origin/HEAD` names. Everything else
blocks as before, and so does any state git cannot answer for.

- **This loosens a gate, inside that bound.** A state that blocked now passes. A pin that is there and cannot be
  used (empty, a link, not a commit id, a commit with no guard) still blocks, and so does a session id that is
  unset or malformed: those look like something went wrong, so they stay loud. A pin whose folder cannot be read
  is not told from no pin.
- **Exactly at the head, not behind it.** A clean checkout that is behind `origin/HEAD` is blocked, though every
  commit it holds is on the default branch: the test is one comparison with no walk through history, and the
  block names the remedy, a fast-forward. The owner chose this over passing any earlier commit.
- **It reaches more than the session the issue describes.** The fallback cannot tell why there is no pin: a
  session that began before the guard was installed, a compaction or a resume with none, and a base that holds no
  guard yet (#154) all pass in that state.
- **What it reads is the checkout's own git.** The remote head is read from the ref, with no network call. Four
  settings are named in the command, not inherited: untracked files are listed, submodules are compared, and no
  file monitor or replace ref is followed. Any other local git setting that empties a status still hides a
  change, as an index flag or an ignore rule does, and a submodule's own settings still apply inside that submodule
  (the four named apply to the top repository only), so they can hide a change in it or in one inside it: the limits
  `process/harness/README.md` lists for the guard.
- **One limit is wider than it was.** The comparison is with the live `origin/HEAD`, since a session with no pin
  has nothing else to compare with. For such a session an `origin/HEAD` the agent moved counts at its next
  stop, where for a pinned one it counts only for a later session. The harness asks before the direct ways of
  moving it.
- **Only the checkout is read.** Work the session left on another branch, in a stash or in another worktree is
  not seen, as it is not by a pinned session's Stop hook.

Why: a session that only read the repository ran the gate by hand on every turn for four days, and 9 of those
runs were red from machine load alone (#262). In that state there is nothing in the checkout to verify: the
code is the default branch's, which CI ran the gate on. The block was advisory already, since a second stop ends
the turn; and anything that reaches a pull request is run by CI.

Declined: keeping the block and explaining it (the measured cost stays), and a command the owner runs to pin a
base for a running session (a second writer of the pin, which today only a session's first start writes, and a
new seam).

## D-035 — `/work-ticket`'s reviewers run at a stated tier and effort; a risky surface or a gate file reruns round 1 on the strongest tier at `xhigh` *(decided 2026-10-08)*

The cold and security reviewers are agent definitions in `.claude/agents/`, each stating its model and effort, so
a review no longer takes the settings of the session that built the change. The owner picked, with the measured
cost in front of them:

- **Classify and rerun, not the strongest tier on every review.** Round 1 runs on the standard tier at `medium`.
  Both reviewers name the surfaces the diff touches (`process/designation.md` → Review). A named surface, or a
  gate file in the diff, runs round 1 again on the strongest tier, and both runs' findings count. A gate file is one on the skill's list of the files a run is judged by, or one `ci/checks/lib/gate-files.mjs` prints under `gate`: the harness's list, computed, not repeated (#362).
- **"The highest effort" is `xhigh`.** `max` stays for when `xhigh` has been shown to fall short, as it does for
  a build.
- **Rounds 2 and 3 use the definitions round 1 ended on** (the orchestrator session's advice, taken): one tier and
  effort per pull request, since a verify reads a fix against the same guarantees. Amended 2026-10-08 (#362, the owner's yes): unless a verify on the standard pair names a surface. That verify is run again on the strongest pair before the review can end, in the same round, both runs' findings count, and the rounds after it stay on that pair.

Why: a ticket built at `low` was reviewed at `low` (PR #352's run: both reviewers on the standard tier at `low`,
the security review two requests long), and a thin review reads as "nothing found". Measured on that pull
request, a 9-line diff, both round-1 reviews together, one run each, on Claude Code 2.1.293: the standard tier at
`medium` $0.50 and 19 s; the strongest tier at `xhigh` $2.15 and about 13 minutes; at `max` $4.45 and about 16
minutes (the time is the longer of the two reviews, since they run side by side). A definition's effort is honoured: a session at `low` started subagents that ran at `high`, `xhigh` and
`max` as their definitions said. #327.

Declined: the strongest tier on every bounded or feature review (four to nine times the cost and a quarter of an
hour on a change to a static page), and `max` as the stated effort (twice `xhigh`, and it went past what the
brief asked). What this leaves open: a reviewer can misname a surface, and nothing checks the name it gives; a
script over the diff's paths is deferred until a real run shows a listed surface reviewed on the standard tier.

## D-036 — A section added to the feature-doc template never turns a shipped doc red on sync; the count is recorded by sync and may only go down *(decided 2026-10-08)*

Amends: F-12

`docs/features/TEMPLATE.md` gains a `## Fit` section (F-12, `dev/features/feature-fit.md`, #48) and a check, F2,
that a doc past `draft` has it filled. Projects that take that release have docs shipped before the section
existed. The owner chose what they meet:

- **The count ratchets.** F2 counts the docs past draft with no filled Fit and compares it with `feature-fit` in
  `ci/baselines.json`, the file the other ratchets use. Above fails, equal passes, below passes and may be locked
  in; a new or newly shipped doc without Fit raises the count, so it fails.
- **Sync records the starting count.** `sync --plan` shows the number in the project's words, and `--apply`
  writes it into `ci/baselines.json` (a seeded file; a project's other keys stay its own). The owner never edits
  the baseline by hand. If sync cannot show and write it cleanly, the build stops there and the question comes
  back before anything further is built.

Why: the alternative that forces a backfill before the gate is green again turns a sync into a writing job across
every shipped doc, and the release after this one is the first a real project takes with feature docs already
shipped; a written-reason exemption line would show nothing of how many docs took it. The orchestrator session
proposed the ratchet; the owner set the condition on sync.

Declined: backfill before green (a); an exemption line with a reason (b); a grace rule keyed on when a doc's
status changed (c, nothing records that). #48.

Amended 2026-10-12 (#48, the owner's answers to the review of the spec at 0.1,
`docs/reviews/2026-10-12-feature-fit-0.1.md`). Three things, and the rule above is otherwise as decided:

- **What is counted.** Not only docs past `draft`: a feature doc is held from its first review, or from the day a
  milestone that is running schedules it, so the check arrives before the feature is built. Sync records the
  count of all held docs with no filled Fit, so a project's reviewed or scheduled drafts are recorded on sync
  too, never red.
- **Fit is three lines:** `Reuses:`, `Numbers:`, `New:`. `Serves:` is dropped; `prd-ref:` carries that link.
- **Slipway's own count is the honest number, not 0.** A held doc another open pull request is editing is not
  backfilled; the count goes down as each lands its own Fit.

Also the owner's yes, the same day: the spec names three owner-only files that gain one sentence each telling
their reader to check Fit against the code (`process/cold-review.md`, `/review-doc`, `/close-milestone`).
Advised by the orchestrator session and taken: the build order turned round (sync's count first, the check
second), so the stop condition above is met before anything is live.

Amended 2026-10-13 (#48, the owner's answers on the review of the spec at 0.2,
`docs/reviews/2026-10-12-feature-fit-0.2.md`). The rule above is as decided.

- **The build is not held for evidence.** The drift Fit is for (one number calculated two ways, one surface built
  two ways) is an expectation: no instance is cited, and the pass that would look for one (#49) is ordered after
  #48. The owner chose to build in that order. The reason put to them: what has shipped was shaped one feature at
  a time, so a clean pass over it would not settle the expectation for features shaped side by side, and the
  section has to exist before the next real project's feature docs are written. Declined: the pass first, then
  the build (a session spent before the docs it is for are written); the pass first and, on a clean result, only
  the section and the skill sentences, with the check and the sync count held (Fit would be advice with nothing
  holding it).
- **What reopens it, and who reads it.** #49's first pass over a milestone built with Fit reports two things:
  each number calculated in two places or surface built two ways that the docs' Fit lines did not stop, and how
  many of the milestone's docs gave only the short answers (`nothing`, `none shown`, `none`). A drift Fit did not
  stop, or short answers in most of the docs, brings the check and the sync count back to the owner. The line
  goes into #49's acceptance when the spec's 0.3 merges. The lesson behind the cold-review line says the failure
  it names is expected, not yet seen.
  Made exact the same day (the owner, on AR-4 of `docs/reviews/2026-10-13-feature-fit-0.3.md`). A doc "gave only
  the short answers" when its Fit says `nothing` under `Reuses:` and `none shown` under `Numbers:`. "Most" is
  more than half of the milestone's feature docs. A drift counts only when the earlier feature was already on
  `main` when the later doc's Fit was written, so two features shaped side by side that each truthfully found
  nothing do not count. #49 prints the two counts at every close (its acceptance has the line), and reading the
  first real result is #423. One such drift, or short answers in more than half, brings the check back to the
  owner.
- **Two more sentences in owner-only files are named by the spec** (the owner's yes, the same day): a stop in
  `/review-doc` step 1 for a feature doc with no filled Fit, and a sentence in `/log-bug`'s stub step that fills
  it. Each edit is still asked for when it is made.

Advised by the orchestrator session and taken: a bug-fix stub is held like any doc, and `/log-bug` fills its Fit
from the feature's code; `/review-doc` stops on a doc with no filled Fit, since its review would turn its own
pull request red on a file a reviewer never edits; what answers the stop condition above is the owner's yes or
no to a probe run before build PR 1 is marked ready, recorded in that PR. The 0.2 review is the last but one:
the review of 0.3 is the last whole-document review before the build (the owner, 2026-10-13).

Amended 2026-10-14 (#48, the owner, on the spec's 0.4 correction). "The owner never edits the baseline by
hand" has one exception, decided by the owner on 2026-10-13 in build PR 1 (#429): sync adds the count only to a
`ci/baselines.json` that is absent or byte for byte what slipway's one writer writes for it. A file in any other
form (another indent, a key twice, no final newline) is refused before anything is written, naming the file and
the form; the owner puts it back once and syncs again. Sync never rewrites a `ci/baselines.json` it did not write
in that form. The rule above is otherwise as decided.

Amended 2026-12-15 (#49; decided by decision-defaults §1; not the owner's words). The same rollout holds for the
`## Consolidation` section a closed milestone owes: sync records once, as `consolidation` in `ci/baselines.json`, how
many closed milestones have no such section, and `MS1` fails above that count (none with no key) and on a section that
is there but empty. Nothing lowers the count afterwards. A killed milestone is not counted. `new-project` writes 0.

Amended 2026-12-16 (#782; decided by decision-defaults §1 and §5; not the owner's words). The same rollout holds for a
`Ran:` line that keeps `· after`: sync records once, as `ran-after` in `ci/baselines.json`, how many such lines the closed
milestones hold, and `MS1` fails above that count (none with no key) and on any such line in a shaping or active
milestone. Below it, and in a killed milestone, which is not counted, the line is a warning. `new-project` writes 0.

Amended 2026-12-31 (#423, the owner's answer on the first result). The first milestone built with Fit has closed in a
real project, and the two counts its consolidation step printed were read to the owner. The result was given to the
owner and is not recorded here. The owner's answer: the check (F2) and the sync count stay as built. Fit is written
when a feature is shaped, and a second copy can be written later, in the build; F2 holds only that a Fit is filled, and
the cold review's question (L-70) reads only what the Fit names. The review is also to ask what a diff builds or
calculates again that no Fit names: that is #890. The condition of 2026-10-13 was on the first real result, and this
answer settles it. The counts are still printed at every close.

## D-037 — A pull request's new tests must each fail on a change to the code; slipway's own mutator checks it, within 5 minutes *(decided 2026-10-08)*

Amends: F-13

The figures that hold now are in the latest amendment that sets them, of 2026-11-02 (#439): a budget of 2 minutes and
a stop at 10, on the machine building the pull request. The heading's "within 5 minutes" and the figures below it are
the ones they replaced.

#51 asks that a product's tests be able to fail, checked on every pull request (F-13,
`dev/features/tests-can-fail.md`). The owner picked each of these on 2026-10-08, with the measurements below in
front of them:

- **The rule.** No stored score and no baseline: `ci/ratchet.mjs` fails a number that rises, a mutation score
  is better when higher, and "the files this pull request changed" is a different set each time. A pull
  request fails when a test it adds or edits never fails, whatever is changed in the code its test file
  imports. Changes to the pull request's own lines that no test noticed are listed and do not fail it.
- **A test the step can find no code for is named, not failed** (the orchestrator session's advice, changed
  after the measurement, then the owner's pick). Its subject is in a place the step does not follow, or it
  reads files and not code. Each is listed by name with the reason, and the summary gives the count. Failing
  them was measured to fail ordinary pull requests for tests that were fine.
- **The tool is a small mutator in slipway that stops at each new test's first failure.** The rule needs one
  failure per new test, not a full analysis, so the cost has a cap; it reads the test runner through its
  command line only, so it is tied to no runner version; and it can change a file in another workspace
  package. Slipway owns that code and its bugs.
- **Its parser is a pinned copy, on D-033's terms.** One file of `@babel/parser`, byte-identical to the
  published file, in `ci/checks/lib/vendor/` with its licence beside it and its hash pinned by a test. The pin
  moves only to a published release at least 14 days old, in a pull request that replaces the file whole,
  moves the hash and changes nothing else. Checked on 2026-10-08: 8.0.7 is one self-contained ES module of
  481,458 bytes, MIT, with no import, and reads TypeScript and TSX on bare Node 24; it was one day old, so the
  build takes the newest release that is 14 days old.
- **So the mutator's own tests run in slipway's gate, with nothing installed:** what it would change in a
  source text, and the verdict on a recorded run, under `pnpm meta`. Only the call to a real test runner is
  proven in a project, once on a real one before it ships (decision-defaults §9).
- **A source file the parser cannot read is named "not judged: could not be parsed", never passed silently.**
  JavaScript, JSX, TypeScript and TSX are read alike. Any other source (a Svelte or Vue file, another
  language) is not changed, and a test whose only subject is such a file is named as not judged. The step
  needs Vitest: a package without it has its changed tests named as not judged, and a project with no such
  package fails the step with that message. It never passes for having nothing to look at.
- **The budget is 5 minutes** of wall time on a pull request touching 10 source files, on the project's CI
  runner. Over it, the step warns with both numbers. At 10 minutes it stops and **fails**, saying it ran out
  of time and naming each test it did not judge; it is never a pass. The first project to run the job records
  the runner's time, and the number is revisited with it.

**Measured** 2026-10-08 on a scratch project made by `scripts/new-project.mjs` with the default app (Vite,
React, TypeScript, Vitest with jsdom) and a change to 10 source files (5 edited, 5 new, 185 added lines) with
38 new or edited tests. Two tests were planted so they cannot fail: one never calls the code, one calls it and
swallows what it does. Apple M4, 10 cores, Node 24.12, wall time, median of 3 runs unless marked. A hosted CI
runner was not measured: slipway has no app to run the step on.

| option | time on the 10-file change | changes tried | names both planted tests |
|---|---|---|---|
| **StrykerJS 10.0.0** with Vitest 4.1.11, the ten files whole, 9 workers | 60 s (116 s with 2 workers, 1 run) | 372 | yes |
| the same, only the changed lines | 36 s (68 s with 2 workers, 1 run) | 246 | yes; a new test for code the change did not touch has nothing to be judged against |
| the same with **Vitest 5.0.3**, the newest | 63 s, exit 0, **wrong** | 372, of which 212 read "survived" with no test run against them | no |
| **a small mutator in slipway**, every change tried (prototype: TypeScript compiler API, 5 kinds of change, one at a time through the test runner's command line) | 158 s (1 run) | 174 | yes |
| the same, **stopping at each new test's first failure**, at most 30 changes per test file | 186 s (1 run) | 99 | yes |
| the same on **Vitest 5.0.3** | 192 s (1 run) | 99 | yes: the same verdicts |
| **run the new tests against the base version of the source** | 2 s | none | no: the tests of the 5 new files cannot load, so 19 tests, both planted ones among them, are never judged |
| **do nothing** (prose, and the cold review's question) | 0 | none | no |

The same measurement was run on a private product with one engineer, a web app; its figures were shown to the
owner and are not recorded.

What the runs found, each of which the step has to hold whatever is picked:

- **StrykerJS 10.0.0 gives a wrong answer with the newest Vitest and exits 0.** Every change covered by a test
  inside a `describe` reads "survived" with no test run against it (stryker-mutator/stryker-js#6210, open since
  2026-09-04; the fix is not released). A step that reads its report must refuse one whose tests did not run.
- Its report does not say where a test is in its file, so "a test this pull request added" has to come from
  the test runner's own listing (`vitest list --json --includeTaskLocation`) and the diff.
- It stops at a mutant's first failing test unless told not to (50 s instead of 60 s), and then cannot say
  which tests noticed a change.
- pnpm does not let it find its Vitest plugin: the config must name it. It does not run browser-mode tests.
- With every approach, a weak test passes: the planted test that asserts only on its own input was credited
  with a change that made the code throw. The step catches the test that cannot fail at all.

Declined: StrykerJS (wrong and green on the newest Vitest today, with the fix unreleased for five weeks; two
new dev dependencies in every project; a full analysis where the rule needs one failure per test); running the
new tests against the base version (blind to new files, where most new tests are); a per-file count of
survivors under the ratchet (every pull request that adds a source file would edit `ci/baselines.json`, a file
that needs the owner's yes); failing a pull request on a surviving change (a comment in the code for every
change nothing can notice: deferred in F-13 with what brings it back); the project's own TypeScript as the
parser (slipway would ship code its gate never runs).

What this leaves open: the prototype that was timed used the TypeScript compiler API, tried changes one at a
time and edited the scratch project in place; the build uses the pinned parser and works in a copy of the
commit outside the project (F-13), and its time on a hosted runner is not known until a project
runs it. The mutator makes fewer kinds of change than StrykerJS. A weak test passes with either.

**Amended 2026-10-12**, answering the review of F-13 (`docs/reviews/2026-10-09-tests-can-fail-unversioned.md`). The
owner picked each of these but the last, which is the session's call in the plan the owner approved:

- **What counts as a test failing** (AR-1). A failure counts unless it is a plain crash: a `TypeError`, a
  `ReferenceError` or a `RangeError`, a timeout, or the test file no longer loading. One exception, and one rule
  only: a plain crash counts when the failing line is in the test's own file and falls inside the line span of an
  `expect(...)` call there, because the test was reading the result it checks. No helper is followed and nothing is
  read a second time, so a result read on the line before the `expect` is a crash that does not count, and the
  message says so. A new test whose only failures are crashes that do not count fails the pull request. This takes
  back "a weak test passes" for the test that calls the code and asserts nothing.
- **A new test file nothing runs fails** (AR-3). A changed test file the runner does not list is a finding, unless
  `ci/tests-can-fail.yaml` keeps it or its folder out: a file the owner is asked about.
- **What is judged is what the package's `test` script runs** (AR-3). The step reads the runner call from that
  script, in two plain forms and no other: the runner by name, or `node` with its flags and the path to the
  runner, as a package writes it when its tests need an environment file. Anything else stops the step and asks
  for the call in `ci/tests-can-fail.yaml`. No shell is parsed.
- **Out of time stays a failure, and the figures are set from a hosted runner first** (AR-4, AR-13). The 5 and 10
  minutes above stand until F-13's build step 0 times the Contract's own workload on a hosted runner; this entry
  is then edited with that number, before step 1 starts. The work that had no bound gets a cap.
- **Green when no test changed** (AR-6). A pull request that adds or changes no test file passes, saying so, with
  no copy and no install. "Needs Vitest" fails only a pull request that changed a test file no package can run.
  This narrows "a project with no such package fails the step".
- **The list of unnoticed changes is withdrawn** (AR-12). "Changes to the pull request's own lines that no test
  noticed are listed" is reversed: a warning in a job log fires nothing, and it spent the time the step's limit is
  racing. The step does one thing. L-69 holds the list as declined work, and its review date is what brings it
  back; no issue is filed until then.
- **The excuse has one place.** A test that cannot be judged for good, or whose only failures are crashes, is
  excused in `ci/exceptions.yaml` with a date. `ci/tests-can-fail.yaml` says how tests are run and which folders
  are kept out, and carries no dates.
- **The job runs on pull requests only** (AR-14), unlike `ci.yml`'s other jobs: the rule is about the tests a pull
  request adds, and a push to `main` has no such set. `/work-ticket` runs the same command before a pull request
  is marked ready.

**Measured** 2026-10-12, on the scratch project above, by the prototype changed to record what each failure was
and to stop a test only at an assertion failure; every `body` change and 30 more per test file; the same laptop,
1 run.

| the scratch project's 38 new tests | |
|---|---|
| fail on no change at all (the two planted so they cannot) | 2 |
| fail by an assertion failure | 33 |
| fail only by an element query that found nothing, though they assert on the element | 2 |
| fail only by a crash inside the code (the planted test that asserts on its own input) | 1 |
| runs, seconds | 111, 67 |

"Only an assertion failure counts", the first rule considered, failed tests that were fine. The rule above fails
only the planted test. No new test had an element query as its only check. A crash no longer ends a test, so the
loop tries more changes than stopping at any failure did, which is one more reason the figures wait for step 0.

The same measurement was run on a private product with one engineer, a web app; its figures were shown to the
owner and are not recorded. Step 0 follows the same rule: a real project's figures are shown to the owner, and
this entry records the scratch project's and what the owner set from both.

**Amended 2026-10-13**, answering the review of F-13 at 0.2 (`docs/reviews/2026-10-12-tests-can-fail-0.2.md`). The
owner capped the review loop the same day: 0.3 fixes nine findings, the others are carried into the build as lines
under the Build map step that touches each, and the review of 0.3 is the last of the whole document before the
build. The owner picked each of these:

- **Removed lines edit a test** (AR-2). "Adds or edits" takes in a test that only has lines removed from inside
  it: it must still fail on a change to the code, or the pull request is red. A test deleted whole, and a deleted
  test file, are counted and are not findings.
- **A pull request whose new tests are all unjudged fails** (AR-7). "It never passes for having nothing to look
  at" holds for a pull request that did change tests. What never counts against it: a test the owner excused,
  kept out or marked mechanical, a project's dated `other-runner` entry, and a skipped test. One unjudged test
  beside a judged one stays named and not failed.
- **A mechanical change takes one dated line** (AR-3). `tests-can-fail#mechanical` in `ci/exceptions.yaml` counts
  only in the pull request whose diff adds it: that pull request's new tests are not judged, each named and
  counted. Afterwards it excuses nothing. This replaces the session's call of 2026-10-12 that such a pull request
  stays red. The cost taken: the pull request that adds the line excuses its own tests. What holds it: the file
  asks the owner before it changes, the pull request lists it under `## Gate changes`, and the run names every
  test it let through.
- **Test support files are not code under test** (AR-5). A closed list of folder and file names, in F-13 §3.6. A
  product file under one of those names is not changed, and a test of that file alone is named not judged; a
  helper under another name is still changed, a known limit.
- **Step 0's stop line, written before it runs** (AR-6). Over 10 minutes on the scratch change on a hosted
  runner, or more than a third of a real project's new tests not judged, and the build does not start: F-13 comes
  back to the owner with both figures. The threshold is slipway's; a real project's measured figures are shown to
  the owner and not recorded.

Taken with the orchestrator session, whose reply is advice: the `mutation` job checks out the pull request's head
commit, so the commit diffed, copied and held to is one, and the job judges the branch as pushed while `verify`
runs the merge (AR-1); `never-run` is for a file a runner could list, and a snapshot is never a test file (AR-4);
the run is built before the verdict, so the job is added once with the run behind it (AR-11).

**Measured** 2026-10-13, F-13 Build map step 0, by `dev/probes/tests-can-fail/measure.mjs` on a GitHub-hosted
runner (`ubuntu-latest`, 4 cores, Node 24.21.0), 3 runs on each Vitest version. The scratch project is the one of
2026-10-08, kept as patches under `dev/probes/tests-can-fail/scratch/`, with one test planted on top whose only
failure is a `TypeError` on a line inside its `expect`. The change of 2026-10-08 already had failures of that kind,
and the recordings of F-13 §8 hold all four kinds from either. The probe counts a test new by the Contract's rule
(a changed line inside its own call), where the prototype counted every test from a changed line to the next
test: the rule leaves 4 of the 38 out, the planted test adds 1, and 35 are new here.

| the scratch change, 10 source files | Vitest 5.0.3 | Vitest 4.1.11 |
|---|---|---|
| wall seconds, 3 runs | 77.8, 77.7, 78.7 | 84.0, 83.9, 83.7 |
| of the slowest: copy, install, listing, baseline, judging | 0, 0.7, 0.4, 12.4, 65.2 | 0, 0.7, 5.8, 12.3, 65.0 |
| runs of the test runner | 65 | 65 |
| new tests; judged; not judged | 35; 35; 0 | 35; 35; 0 |
| judged: passes, kills-nothing, only-crashes | 32, 2, 1 | 32, 2, 1 |
| not finished at 600 s | 0 | 0 |

The three planted tests are named on both versions, with the same verdicts: the two that cannot fail are
`kills-nothing` and the one that asserts on its own input is `only-crashes`. The install in the copy ran offline.
The slowest run, 84.0 s, is what the 10-minute line reads.

What the probe leaves out, beside each figure (its README lists the rest): it reads source with the project's
TypeScript compiler API, not the `@babel/parser` file step 1 would vendor, so the count of changes per file, and
with it the seconds, can differ; it does not read a `test` script, `ci/tests-can-fail.yaml` or
`ci/exceptions.yaml`; it runs to the end rather than stopping at 600 s; and a new test red in the clean copy is
counted apart (`red-in-copy`), not stopped on.

The same probe was run on a real project built from slipway, through a draft pull request in that project's own
repository, never merged; its figures were shown to the owner and are not recorded. **The share line was
crossed**: more than a third of that project's new tests were not judged. So step 1 does not start.

**Amended 2026-10-14**, the owner's pick with both figures in front of them:

- **The step does not run as a CI job.** A job on every pull request that changes a test costs the project's
  Actions minutes each time, which the owner will not pay. F-13 is reshaped so `/work-ticket` runs the step on the
  machine building the pull request, before it is marked ready, and no `mutation` job is added. What that gives up:
  the rule fires only where `/work-ticket` runs.
- **F-13 is revised before any build step starts** (#439): where the step runs, and the rule's caps and
  subjects. The budget, the limit, the two caps of §3.9 and the not-judged share are set by the owner in that
  revision and recorded in this entry then, not now: this replaces step 0's acceptance clause that this entry
  holds them when step 0 ends. Step 1 waits for the
  revision. Until it lands, F-13 0.3's Contract describes a job that will not be built.

**Amended 2026-11-02**, the revision (#439, F-13 0.4). The owner set each of these, with the figures below and
a real project's in front of them:

- **The budget is 2 minutes and the stop is 10**, of wall time on the machine building the pull request. The
  budget is about twice the slowest scratch run below; the stop is unchanged, so a slower machine is not red for
  time. This replaces "5 minutes … on the project's CI runner" above, and the heading's "within 5 minutes".
- **The caps of F-13 §3.9 stay 30 `body` changes, then 30 more.** No scratch run reached them: on the scratch
  project no new test was tried against more than 14 changes, while 3 had more than 60 to try. A test file
  stopped at a cap is named with how many changes were not tried, and is never reported as fully checked.
- **The not-judged share is counted two ways, and the line reads the first.** The rule-caused share counts the
  reasons the rule gives (`no-subject`, `support-only`, `could-not-be-parsed`, `other-language`,
  `no-change-to-make`, `other-runner` with no dated entry); the total also counts `skipped`, the owner's
  reasons and a test red in the copy. Every run prints both. F-13's real-project acceptance line holds the
  rule-caused share under a quarter, and that is the figure the stricter rule of F-13's Known limitations is
  measured against.
- **A new test red in the clean copy is run again once**, with the same test files in the same order. Red both
  times stops the step, as before. Red, then green, is not judged, `flaky`: no change is run against it, and it
  is named as unjudged for flakiness.
- **The step stops every process it starts** (#439). Step 0's measurement left two test-runner processes at
  about 80% of a core for 2 days 17 hours: a runner killed at its time limit leaves its workers. Each call runs
  in a process group of its own, killed on exit, error and timeout alike, and a run that finds a process it
  started still alive at the end is exit 2. The probe stops what it starts by the copy's folder name, not by
  process group, and checks with `pgrep -f`: with the killing turned off, a planted test left 43 processes and the
  probe exited 2; with it on, none.
- **§3.6's subjects and support list do not change.** The owner kept them with the re-run in front of them.

Taken by the session under decision-defaults §1: MT1's fixture form runs in the `meta` script on a record of
a run that passes, so W1 finds it run with no workflow of its own.

**Measured** 2026-11-02, by `dev/probes/tests-can-fail/measure.mjs` on the machine that builds the pull
requests (Apple M4, 10 cores, Node 24.12.0), on the scratch project of 2026-10-13, 3 runs on each Vitest
version. The probe leaves out what the entry of 2026-10-13 says it does.

| the scratch change, 10 source files | Vitest 5.0.3 | Vitest 4.1.11 |
|---|---|---|
| wall seconds, 3 runs | 38.1, 37.2, 37.2 | 40.0, 56.8, 45.5 |
| of the slowest: copy, install, listing, baseline, judging | 0, 0.5, 1.1, 6.2, 30.4 | 0, 0.5, 2.6, 9.0, 44.4 |
| runs of the test runner | 65 | 65 |
| new tests; judged; not judged | 35; 35; 0 | 35; 35; 0 |
| judged: passes, kills-nothing, only-crashes | 32, 2, 1 | 32, 2, 1 |

The same probe was run on a real project built from slipway, on a clone outside its checkout, on merged pull
requests of its own that add tests; its figures were shown to the owner and are not recorded. A test red once in
the copy and green on its next run was seen there, which is what the second baseline run is for.

**Amended 2026-11-02 again**, answering the review of F-13 at 0.4 (`docs/reviews/2026-11-02-tests-can-fail-0.4.md`),
the owner's pick: F-13 goes to 0.5 with the three findings that break a guarantee fixed, the rest carried into
the build, and one review of 0.5, scoped to those fixes. That review is the last of the whole document: a finding
from it becomes an acceptance line in the matching build issue, and only one that changes the Contract's
guarantees goes back to the owner. The root script that runs the step is `tests-can-fail`, a name W1 does not
count as gated, since no workflow runs it.

**Amended 2026-11-09** (#634, answering the review of F-13 at 0.5, AR-5). The amendment of 2026-11-02 says each
call's process group is killed on exit. That holds for the install and every runner call. The group of
`ci/before-verify.sh` is kept until the run ends, as F-13 §1 says, since a service it starts is what the tests
need; every group still alive is killed when the run ends. A service the script starts outside its group is the
project's to stop (`BOOTSTRAP.md` §4). Also from #634: `/work-ticket` runs `pnpm tests-can-fail` at its quality
gate, by the `Tests can fail` setting, `none` in slipway itself, which has no package that uses Vitest.

**Amended 2026-11-21** (#681, the owner's yes). The stop stays 600 seconds by default; a project may set its own in
`ci/tests-can-fail.yaml`, from 60 to 7200. The owner kept the caps of F-13 §3.9.

## D-038 — Every journey in a QA plan runs in the environment its check names *(decided 2026-10-08)*

A deferred check's recorded run has one row per journey, and any `not run` keeps the check owed
(`process/intake.md` → Deferred check, #217). A real project's staging plan gained a journey that can only be
run on a laptop: it writes rows by hand, which a shared database does not allow. That plan could never record a
full staging run, and the project wrote its own rule into the plan to get round it (#282). The owner chose:

- **A plan holds no journey that runs elsewhere.** Every journey in a plan runs in the environment that plan's
  check names, so a full run is a full run with no marker and no exception.
- **A journey run in the pull request that adds it is not a deferred check.** It is run, and its result
  recorded in that pull request, before the pull request is ready.
- **One that cannot be, or that leaves a plan that already owes, gets its own plan,** with its own
  `Owed: {plan} — {environment}` line. The reader takes any environment, `local` included, so nothing in
  `ci/checks/lib/milestones.mjs` changes.

Why: no check reads a run comment's journey rows; the checks read `Owed:` and `Ran:` lines only, and only
`/close-milestone` reads a linked comment. A rule that lets
a staging run count a laptop journey by citing another run would be applied by a person reading, and nothing
would go red when it was applied loosely. This rule stays on the lines the reader already holds. This session
recommended the citation rule; the orchestrator session said the question was the owner's and advised this one,
adding that a journey needing no deploy is not deferred at all.

Declined: the journey stays and a run elsewhere counts it by citing a recorded run in its own environment (a
rule nothing checks); it stays and is left out of runs elsewhere (nothing makes it run); no change (the plan
never records a full run).

Consequence: a project that wrote its own rule for such a journey into a plan moves the journey into a plan of
its own, with its own `Owed:` line, and deletes its rule, on the sync that brings this: a journey that leaves a
plan that already owes is never left with nothing owed for it. No check reads a plan's journeys, so a plan
that still holds one goes on recording partial runs, which stay owed. #282.


## D-039 — A skill folder that is a plugin is gate code, whole *(decided 2026-10-09)*

D-025 exempted skills from the hook guard for one reason: a skill runs only when it is invoked. Claude Code has
since made a skill folder that holds a `.claude-plugin` entry a plugin, and loads what a plugin holds (hooks among
it) without anyone invoking the skill. By D-025's own rule that folder is gate code, so this supersedes D-025 in
part: the exemption stays for every other skill.

- **What counts.** The folder `.claude/skills/<name>/`, whole, at any depth of `.claude` and in any letter case, when
  a `.claude-plugin` entry sits anywhere below it in the session's pinned base, the index or the untracked files. A
  file added to, changed in or removed from it is a changed gate file: the working tree's hook does not run, the
  Stop and SessionStart hooks name the file, and the owner's yes covers it as it does any gate file.
- **The name decides, not the content.** An entry of any kind git lists counts (a folder with any file in it, a
  file, a link), with or without a manifest in it, and the guard reads no manifest: its content is a branch's text, and which files make a folder a
  plugin is Claude Code's to change. What the guard cannot read it counts.
- **Why whole.** A plugin loads from more of its folder than its manifest and its hooks file (agents, server
  settings, the scripts its hook commands name). From Claude Code's documentation, not tested: every path a
  manifest names must resolve inside the plugin's folder, so the folder is the unit.
- **Cost, accepted.** In a project that keeps a plugin under its skills tree, a branch that edits that folder loses
  its hooks until the owner says yes, as for any gate file. A branch that changes only ordinary skills keeps its
  Stop hook, as D-025 promised.
- **What it cannot do.** Claude Code loads and re-reads a plugin folder itself, before any hook runs. The guard
  reports the change at the next hook and cannot stop the load; the pre-launch check is what covers someone else's
  checkout. A plugin installed outside the repository, a project script a plugin's hook command names and a bundle
  it names by address are limits, in `process/harness/README.md`; so is an empty `.claude-plugin` folder, which git
  does not list and no checkout or pull request can carry. Nothing else under a skills tree is known to run
  without being invoked (Claude Code 2.1.293, read from its documentation on 2026-10-09).

Decided by the owner (what counts). Consistent with D-023 and D-025's rule. Declined: counting only the
`.claude-plugin` folder and `hooks/` (a plugin loads other files from its folder), and ending the skills exemption
(every skill-only branch in every project would lose its Stop hook). `scripts/harness-plugin-folder.test.mjs` and
`scripts/gate-files.test.mjs` hold it. #373.

## D-040 — One drafted requirement block is cleared by the owner's confirmation, not a whole-document review *(decided 2026-10-09)*

`/log-bug` drafts the requirement when a bug breaks one nobody wrote down, and asked for a `/review-doc` review of
the whole document before the fix could start. For one small block in a long, shipped document that costs a full
adversarial review to clear five lines the owner stated themselves.

- **What is cleared by confirmation.** Exactly 1 `Given / When / Then` acceptance block added to a feature doc that
  already exists, with nothing else changed but that doc's Changes line: no PRD entry is added or changed. Anything
  else (a new document, 2 or more blocks, a changed or removed block, a PRD entry added or changed, any other change
  to the doc) keeps the whole-document review. In a project, a requirement written nowhere (`/log-bug` case C) adds a
  PRD entry and bumps the PRD's version, so it keeps the review; a requirement the PRD names but no doc spells out
  (case B) takes this path.
- **The ask is the gate.** `/log-bug` shows the owner the block's exact text and takes their yes in that session
  before it writes "confirmed". A session never records a confirmation it did not just receive. No yes: the review.
- **The record says what it is.** The doc's Changes line reads `owner-confirmed, not reviewed`, with the date, and
  the bug's Expected quotes the block as confirmed, so the next whole-document review knows which blocks it has not
  seen.
- **An existing review stays current.** A review goes stale only when the version line it quotes leaves the
  document (R1). A confirmed block and its Changes line do not move that line. A run that would bump the PRD's
  version adds a PRD entry, so it is not this path: this path never bumps it, and never moves or adds a feature
  doc's `Version:` line either (D-041 names it as the one exception).
- **Cost, accepted.** Unreviewed, owner-confirmed blocks can accumulate in a document across several bugs. They are
  visible by their Changes lines; nothing counts them yet.

Decided by the owner. Declined: a `/review-doc` scoped to one block (it needs a new provenance form for a partial
review, and loses the contradictions between sections that are most of what that review finds).
`scripts/skills.test.mjs` holds the skill's wording, the PRD-entry exclusion and the Phase 4 output field. Amended
2026-10-09 (#396): the first wording let a case C run reach this path, and its PRD entry would have moved the version;
the owner chose that such a run keeps the review. #260. D-041 (#268) says what a feature doc's version line is.

## D-041 — A feature doc carries a `Version:` line, and it moves when its Contract, Acceptance or Verify changes *(decided 2026-10-10)*

`/review-doc` records the version line of the document it read, and R1 turns the review stale when that line
leaves the document. The PRD has a `Version:` line; a feature doc had none, so a reviewer picked one (the last
Changes entry, which never leaves; `status:`, which moves once) and the review went stale never, or for the wrong
change.

- **The line.** `docs/features/TEMPLATE.md` carries `Version: 0.1 (<date>)` under its title. That is the line a
  review of a feature doc quotes.
- **When it moves.** Whenever the doc's Contract, Acceptance or Verify changes; `/log-feature` and `/log-bug` bump
  it in the change that does so. Acceptance is in the list because `/log-bug` adds acceptance blocks, and a version
  that stood still would leave the earlier review current with nothing to force the one that path asks for.
- **What counts is a list, not a judgement** (the owner's pick, after the first review of #268). Every edit inside
  those three sections moves the line, a typo among them, except the sha and date of a `Verified against:` line, which
  `/close-milestone` refreshes. After `status: shipped`, a behaviour change recorded under Changes moves it too. A
  session that decided a change was "not real" would have passed a gate without being asked.
- **The one exception.** D-040's single owner-confirmed acceptance block: the version does not move, no line is
  added, and an existing review stays current.
- **A doc written before the line** (the orchestrator session's advice, taken). It gains `Version: 0.1 (<date>)` the first time `/log-feature` or `/log-bug`
  changes its Contract, Acceptance or Verify, in that change; otherwise its owner or author adds the line in a
  commit of its own before a review. `/review-doc` stops on a doc without one and says which: a reviewer never
  edits its target. No check requires the line, so a project's existing feature docs do not go red on the sync
  that brings the template (D-036). `dev/features/landing-page.md` carried a line before this, worded "Contract or
  Verify"; it is left as written, since rewording it would turn its review stale for nothing, and this entry
  governs it.
- **The red is not worked around** (the orchestrator session's advice, taken). `process/intake.md` → Feature doc
  version holds the rule once, for the skills and the milestone-item path: never touch `docs/reviews/`
  (add, edit, delete, rename), never hold back or undo a bump, never reword the line, to turn R1 green. It is
  prose until the harness asks before that folder changes (#405); `/close-milestone` cites it where it records a
  shipped doc's behaviour change. A draft that could be D-040's one block
  holds the bump until the owner answers, and it is checked before the push.
- **Cost, accepted.** A feature doc now behaves as the PRD does: any such change to a reviewed doc turns R1 red on
  that branch until a fresh whole-document review names the earlier one in `Supersedes:`. D-040 cuts that cost for
  the one-block case only.

Decided by the owner, but for the bullets marked as advice. Declined: no new line, the reviewer quoting the newest Changes entry (a review that can never
go stale is the fault this was filed for); a version that moves on Contract or Verify only, as #268 first worded it
(acceptance blocks would then be added under a review that still reads as current). `scripts/skills.test.mjs` holds
the wording in the template, `process/intake.md` and the three skills; `ci/fixtures/known-bad/r1/feature-doc` holds
R1's side. #268.

## D-042 — A project with a front end plans a design item before its first screen, and accessibility is a gate line, not a late audit *(decided 2026-10-12)*

Amends: F-14

Slipway planned a web app with one engineer and never asked who designs it or when: no milestone held a design
item, the skeleton's no-go excluded styling and named no later place, and accessibility appeared once, as an outside
audit in the last milestone, which can only discover. The owner's word: "WCAG shouldn't be a nice to have and any
project requiring a front end should have an explicit design phase." Six choices, each the owner's (#406):

- **How slipway knows.** `/kickoff` asks, in the Frame phase right after the moment, where people use the product
  (screens of a web or phone app, a terminal, an API, nothing) and writes the answer as one labelled line in
  `docs/product/FRAME.md`. A product question, asked at framing, before any milestone is shaped; the check reads the
  frame as K1 does. Declined: an `AGENT.md` row (machinery, filled before the product is framed); deriving it from
  D-005 (the default is React, so every project would count until the owner wrote `none`).
- **What a design item is.** One Contents item, placed before the first item that builds a screen, with its hours
  inside that milestone's appetite (PRD §9, so MS1's appetite warning covers it). It says, in the project's own
  words, what it delivers for the screens to be built to, and who or what does the work. Slipway names no method
  and no tool: a designer's handoff, an existing design system, a project's own skill, or direction plus an
  accessible component set plus flows all count. `/kickoff` may offer those three as the usual answer, as a prompt,
  never as a requirement. The check sees that the item exists, comes first and is not a placeholder; it does not
  judge what is in it. Declined: a design milestone of its own (one more milestone every front-end project must
  shape and close); flows per screen (the first screens would be built with no flow drawn before them).
- **Where accessibility is proved.** Per component as it is built, to WCAG 2.2 AA: every milestone that builds
  screens carries one Gate line saying its screens meet WCAG 2.2 AA and what holds it, something that can go red
  (an automated check in CI, a keyboard and screen-reader pass recorded in `docs/qa/`). A later audit confirms and
  does not discover. The check sees the line exists, not whether it is met. Declined: A before launch and AA after
  (the early components get reworked, the late-audit cost again); one gate on the release milestone (the audit the
  issue names as the gap).
- **A check, not advice.** A new meta check reads the frame's line and the milestones. A front-end project with an
  active milestone that builds screens and no design item before it: one finding naming the milestone and what
  closes it. The same check wants the WCAG 2.2 AA Gate line on each active screen milestone. Shaping milestones stay
  drafts: a line in `pnpm status` only, so kickoff is not red between two commits of ordinary shaping. Declined: red
  from shaping on; a status line only (advice was skipped in the case that filed this).
- **On sync.** `/sync-slipway` asks the one question in the project's words and writes the frame's line. No front
  end: nothing more. A front end with an active screen milestone and no design item: one finding, closed by a design
  item in that active milestone or by a decision in `decisions.md` that the milestone names (as `extended:` names
  one). A frame with no line and an active screen milestone is a finding too: the check never passes on what it
  cannot see (`process/decision-defaults.md` §4). Closed milestones are not reported: their screens were built and
  their gate proved under the earlier rule. Declined: nothing red on sync with a status line (a project could keep
  building screens with no design and no gate); red on every synced project until the owner adds the line by hand.
- **With #94.** Independent. The design item names who or what does the work, and #94's design-direction skill is
  one answer among a designer's handoff or an existing design system. Neither waits on the other; #94 stays parked
  with its trigger, gains a note that the design item is where its skill would be used, and no check names a skill.
  Declined: unparking #94 (the tool before the first front-end project needs it); folding it in (plan plus tool in
  one feature, built beside a check that must not name it).

Amended 2026-10-12 (the owner's two picks, after the review of F-14 at 0.1,
`docs/reviews/2026-10-12-design-before-screens-0.1.md`, AR-1 and AR-5):

- **The skeleton builds screens, so it carries the Gate line; design need not come before it.** Every project's
  walking skeleton builds and deploys sign-in and the one core action. It says how those screens meet WCAG 2.2 AA
  like any milestone that builds screens (plain semantic markup and a keyboard pass meet it at that size). The
  design item sits before the first screen milestone past the skeleton, and the skeleton's no-go says its own
  screens are rebuilt to it. This replaces "before the first item that builds a screen" above. Declined: the
  skeleton exempt from both (the first screens a project ships would carry no gate, the late-audit shape again);
  both applying to the skeleton (design work ahead of proving the stack).
- **A milestone already running when the rule arrives says how, or records why not yet.** Its Gate says how its
  screens meet WCAG 2.2 AA, or the milestone names a decision in `decisions.md` saying what is not held yet and
  by when (`accessibility: PD-<n>`, read as `extended:` is). Its design item may sit below the work already
  begun. `/sync-slipway` asks a second question, about that milestone, of a front-end project that has one
  running. So "one finding" in *On sync* above is at most two for that milestone once the frame's line is
  written. Declined: exempt until the next milestone (nothing looks at the screens being built now, and an
  exemption needs a marker a check can read anyway).

Not changed by the amendment, and said plainly in F-14 at 0.2 on the orchestrator session's advice: the design
item's hours are held per milestone (PRD §9 has one row per milestone, the item's share is named in its Basis
cell and nothing checks the share); `/kickoff` writes a terminal, an API and nothing as `none`; the check's
output names what it did not hold and why.

Amended 2026-10-13 (after the review of F-14 at 0.2, `docs/reviews/2026-10-12-design-before-screens-0.2.md`,
AR-1 and AR-11; the first is the owner's pick):

- **"Not held yet" is a dated entry, not a decision.** A milestone that cannot yet show how its screens meet
  WCAG 2.2 AA has one dated entry in `ci/exceptions.yaml`, for that milestone alone, with a reason and an owner.
  The build goes red the day the date passes, after the milestone has closed too, until the line is written
  into that milestone's Gate with what holds it, or the owner sets a later date with a reason. The file is
  owner-only, so each entry is the owner's to approve. This replaces "names a decision in `decisions.md` saying
  what is not held yet and by when (`accessibility: PD-<n>`, read as `extended:` is)" in the amendment of
  2026-10-12: nothing read that date, the decision left every surface on the day its milestone closed, and one
  decision could be named by every milestone. The design item's way out (`design: PD-<n>`) is not changed.
  Declined: no way out (it withdraws the pick of 2026-10-12, and a milestone with a fixed appetite and screens
  partly built has nowhere to go but an extension); due by a later milestone (new wording and a new rule, tied
  to the order of a plan where a date already has something that reads it).
- **Nothing here says what meets the level.** The clause "(plain semantic markup and a keyboard pass meet it at
  that size)" in the amendment of 2026-10-12 is withdrawn. It was a claim about a standard with no evidence
  behind it, and WCAG 2.2 AA asks more of a sign-in form than a keyboard pass shows. The skeleton carries the
  line and says what holds it, like every milestone that builds screens.

Why: a milestone plan that places design nowhere costs the schedule the most where it is found last, and an
accessibility audit after the build is the one shape of that work that can only discover. The feature doc is
`dev/features/design-before-screens.md` (F-14). #406.

## D-043 — A review of a document whose path is gone retires when a current review names it *(decided 2026-10-13)*

When a reviewed document is renamed or moved, the review of it at its new path names each review of the old
path, one `Supersedes: docs/reviews/<file>` line each, as D-029 has a review of a new version do. R1 stops
reporting `provenance/target-missing` for a review once a current review names it that way. The earlier file
stays as it was written, and a review of a gone path that nobody names is reported as before.

- **Only a path that is plainly not there.** One rule says which paths can be: the path as the review wrote it
  is names of letters, digits and `. _ -` joined by single slashes, with no `.` or `..` name, and every folder on
  the way to the first missing name is a real folder. Any other reviewed path stays reported whatever names it:
  one that leaves the repository, sits in `.git/`, is a folder or a link, goes through a link or under a file, or
  holds any other character (a space, an accented letter, a character nobody sees). A document whose old path was
  written that way keeps its old review reported; the rule admits what it can check, and lists nothing to refuse.
- **The naming review meets two of D-029's three tests.** It is itself current and quotes a whole line of its
  document. A line in a stale review retires nothing, and there is no chain. The third test, a review of the
  same document, has nothing to compare: the path is gone.
- **R1 does not tell a move from a deletion.** The naming is the statement, so a current review of any document
  can retire the review of a document that was deleted outright, or of one that moved. R1 green after a move
  therefore says the old review was named, not that the document has a current review at its new path. A review
  written from memory cannot get the line by accident.
- **The message names this way out.** It no longer says to fix the `Reviewed:` line or delete the review: a
  review is not edited or deleted without the owner's yes.

Why: a moved document left every review of it red for as long as the file existed, and the message's two ways
out were the two things `process/intake.md` forbids. A review of a gone path was not one a `Supersedes:` line
could name, so a fresh review at the new path could not end it either. #277.

Declined: the owner deletes the review (its findings and their trackers leave the tree, which D-029 declined
for a stale review); a header line in the new review stating the old path, matched against the old review's
`Reviewed:` line (a new line in the review template and `/review-doc` for a case naming already states);
telling a move from a deletion by reading git history.

## D-044 — A milestone carries a `Version:` line, and it moves when its plan changes, not its bookkeeping *(decided 2026-10-13)*

Amends: F-04 and F-06

`/review-doc` takes "the PRD, a feature doc, a milestone". D-041 gave a feature doc a `Version:` line for a review to
quote; a milestone had none, so its reviewer picked a line, as happened with feature docs before D-041. Which line
it is follows from D-041 (reuse, no pick); when it moves, the extension, the M1 skeleton and the stop are the
owner's picks (#404):

- **The line.** `docs/milestones/TEMPLATE.md` and `docs/milestones/M1-walking-skeleton.md` carry
  `Version: 0.1 (<date>)` under the title. That is the line a review of a milestone quotes. It is the line R1
  already reads in any reviewed document, so no check changes.
- **When it moves: a list, not a judgement** (as D-041). Every edit to the milestone's `appetite:` or `extended:`,
  or inside its Why, Contents, No-gos, Rabbit holes, Gate or Kill criteria, moves it, in the same commit. Bookkeeping does not:
  the ` · #n` marker that says an item is started, an `Owed:` or `Ran:` line under an item, `status:`, `summary:`
  and the Retro. Declined: every edit but the Retro (each started item and each recorded run would turn the
  milestone's review stale); Contents and Gate only (a changed appetite, no-go or kill criterion would leave the
  earlier review current). `extended:` is on the list because an extension gives the bet more time with
  `appetite:` untouched (found by the review of #404's pull request).
- **A milestone written before the line.** `/review-doc` stops on one and says its owner adds
  `Version: 0.1 (<date>)` in a commit of its own first: a reviewer never edits its target. No check requires the
  line, so a project's existing milestones do not go red on the sync that brings the template (D-036).
  Amended 2026-11-03: the skills that edit a milestone's plan (/log-feature, Ripple's order slot, /close-milestone) stop
  the same way when it has no `Version:` line; the owner adds the line in a commit of its own.

Why: a review is current while the line it quotes is in the document, so the line has to move exactly when what
was reviewed, the bet, has changed. The skills that edit a milestone's Contents do not yet cite this rule; that is
a follow-up of #404.

## D-045 — A decision that still owes something says so on lines status reads: what it amends, when it reopens or closes, never an item's position *(decided 2026-10-14)*

Amends: F-15

`pnpm status` listed only the decisions still open. One that was made but left something owed, a feature it
changes that nothing ties it to, a "reopens when" written in prose, an item named by position, was left to the
author's memory, which status exists to replace. The owner answered #440's five open questions on 2026-10-14:

- **The form is a labelled line under the heading,** at the first column: `Amends: F-<n>` (the features it changes;
  owed until that feature's doc or Contents line names the decision), `Reopens when: <event>` and `Closes when:
  <event>`. Conditions projects already wrote in the heading's suffix (`*(decided … · reopens when M2 is
  activated)*`) are read the same way, never written again. Declined: the heading suffix as the only form (headings
  are quoted whole by tests and reviews, and grow unreadable); labelled lines only (what projects already wrote would
  stay silent).
- **An event is one of a closed list status reads offline:** a feature doc exists, is reviewed or is shipped; a
  milestone is active or closed; a date passes. "An issue closes" is kept and read at the pull request whose body
  closes it (P1, `/work-ticket`), never by status (D-022). Anything else is unreadable: counted, never fired. Advised
  by the orchestrator session and taken.
- **A position (`M2 item 4`) fails `pnpm meta`,** on five exact shapes, with the feature on that item's line named in
  the finding. Declined: a warning (nothing forces the rewrite before the next reorder).
- **A fired condition is cleared by its outcome:** the line becomes `Reopened YYYY-MM-DD: …` or `Closed YYYY-MM-DD: …`,
  or is removed as a visible diff; an `Amends:` line clears itself once cited. Declined: a new heading status, a
  separate `Done:` line.
- **Slipway's `D-` and a project's `PD-` are read alike.** In slipway's own tree the citation lives in `dev/features/`.
- **A project's first run lists what it already wrote in headings;** body prose ("revisit when …") is counted once, in a
  sync note and the retro, never searched in status. Declined: a word search in status (fuzzy, and a false hit sits in
  every session's hook); reading only decisions written after the sync (everything already written stays silent).

Why: the owner's principle that nothing owed after a decision is left to memory (#440, reshaped 2026-10-14). Spec:
`dev/features/owed-decisions.md` (F-15); #440. This entry carries the first `Amends:` line; F-15's doc names D-045
in its frontmatter, so nothing is owed for it.

Amended 2026-10-14 (the owner's answers to the review of F-15 at 0.1, `docs/reviews/2026-10-14-owed-decisions-0.1.md`):

- **The line is `Amends:`, not `Changes:`** (AR-12): a feature doc has a `## Changes` section, and one status sentence
  named both. The label above was the shaping session's wording, not a pick; the pick is this one.
- **A third outcome, and what closed means** (AR-5). A fired condition that leaves the decision standing is written
  `Reviewed YYYY-MM-DD: stands — <why>`. Closed means the decision no longer constrains new work; the heading keeps
  `decided`, and the outcome line is the record. A heading clause `provisional until <event>` reads as reopening when
  the event comes, since the decision may change then.
- Advised by the orchestrator session and taken, not the owner's picks: a position quoted in a code span or a fenced
  block is not a finding, an italic heading clause naming one is (AR-1); the five build steps are ordered so that no
  rule is kept by memory between them (AR-9); `/work-ticket` asks the owner before a condition line is removed or edited
  in a pull request that closes its issue (AR-10); the owed line names where a change belongs and lets the doc's
  Version move with its Contract (AR-2).
- Advised by the orchestrator session and taken on the review of F-15 at 0.2 (`docs/reviews/2026-10-14-owed-decisions-0.2.md`),
  the owner informed: "a feature doc is reviewed" means a review that is current, the one R1 counts, so a decision that
  moves the doc's Version waits for the fresh review (AR-2); "an issue closes" is unreadable until the pull-request
  reader ships, and status says so beside the id (AR-5); a heading clause is cleared by removing it from the suffix
  (AR-1). The owner, 2026-10-14: the review of F-15 at 0.3 is the last whole-document review before the build; what it
  finds rides the build as lines under the step it touches.

## D-046 — Slipway's own text follows a written standard; a check fails only on unambiguous junk, and the rest may only improve *(decided 2026-10-14)*

Amends: F-16

Slipway's status line, check failures, guides, skill questions, titles and commit subjects were written in slipway's
own vocabulary: an id in place of its meaning, the action after the explanation, four clauses in one sentence. The
owner's research note of 2026-10-14 set the direction, and F-16 (`dev/features/plain-language.md`) carries it: a
one-page standard in `process/writing.md`, the surfaces rewritten one small PR at a time, and a form behind each that
a check can fail. The owner picked the shape on 2026-10-14, then answered the review of F-16 at 0.1
(`docs/reviews/2026-10-14-plain-language-0.1.md`) the same day:

- **A check fails only on unambiguous junk:** chatbot phrases, leftover placeholders, recap openers. Everything else
  a prose rule finds is a warning, and the warning count may only go down (`ci/ratchet.mjs`). Declined: an AI-text
  detector (readers and detectors score at chance and flag plain writing); a long banned-word list as a gate (it goes
  stale and blocks on taste); a prompt rule alone (a rule with no check drifts).
- **The ratchet counts only what a person reads cold** (AR-1): `README.md`, `SLIPWAY.md`, `BOOTSTRAP.md`, the
  templates and `process/writing.md`. On every other file a PR's added lines are counted and printed, never failing:
  recording a decision or filing a lesson must not turn the gate red until unrelated prose is paid down.
- **Nothing new reaches a project until a project's text has been measured once** (AR-2): the prose job, the chatbot
  check on PR bodies and P1's title and subject rules run in slipway's own repository only, guarded the way `verify`
  is. Shipping them is a later decision, with a tracker filed at the step that builds them.
- **The outcome is measured in slipway, on slipway's own PRs and status** (AR-3): the owner's edit count and reading
  time on a fixed set, taken before step 1, after step 3 and after step 7, recorded as dated lines in the feature doc;
  flat or worse stops the next stage. The retro question in `/close-milestone` is optional and worded for the project.
- **Zero warnings is held on the path table and README's path section** (AR-6), not on all of `SLIPWAY.md`; the
  gate table keeps its ids in code spans, and the rest is counted before a number is set.
- **Two P1 rules from the note wait** (AR-11): a `## What` over about 150 words, and a body naming a file the diff
  does not touch. Out of scope with a tracker, since nothing here measures them yet.
- **Subjects and titles:** 72 characters or fewer, plain words, no bare check or decision id, no "review round N";
  details go in the body. P1 holds it from F-16's step 6. Existing history is left alone.
- **Templates only lose sections:** no template gains one without the owner's yes, and a cut never comes back; a
  test pins the feature template's count.

Why: the engineer running a project needs three things from slipway, what is next, why, and whether the last step
worked, and today gets them in slipway's vocabulary (D-016 set the test; this records the form). The review of F-16
at 0.2 is the last whole-document review before the build: high findings come to the owner, the rest ride the build
as lines under the step they touch (the owner, 2026-10-14). Spec: F-16; #455.

Amended 2026-11-03: PC1's stray-line guard accepts report()'s detail lines (#620); report()'s escaping carries the protection, and the guard still refuses ::, ##[ anywhere, a leading space and a second @@json.

## D-047 — A milestone built to run a value risk's test may go active before that risk has a Result *(decided 2026-10-15)*

K1 holds every milestone past the skeleton until each value risk has a Result. For a milestone whose whole purpose is
to run that test, the rule is circular: it cannot start until the test it runs has a result. The only way out was a
decision to build ahead, written in the risk's Result, which marks the risk settled and so frees every later milestone
too. On 2026-10-15, in the orchestrator session, the owner chose "A test milestone kind" over "Nothing: build-ahead
decision", and the same day chose to wait for it rather than record a build-ahead decision in the project:

- **`kind: test`, with a `tests:` line naming the value risks it runs.** K1 lets it go active while those risks are
  untested. It cannot close until each has a real Result (red at close), and it unblocks nothing else: every other
  untested value risk still holds it, and every other milestone stays held, so M2 waits as before.
- **Limits, read from #477's acceptance by the orchestrator (2026-10-19):** a `tests:` line naming a risk that already
  has a Result is a finding only while the milestone is shaping or active, since closed is when the Result arrives; a
  non-value risk is a finding, since K1 holds no milestone for one; every bad `tests:` line is one finding,
  `risk/test-target`, its detail naming the cause; the line is checked on shaping, active and closed milestones, a
  shaping one still holding a template placeholder not yet, a killed one never; and a PRD deadline `before M1.1` for
  M1.1's own risk still falls due once M1.1 is underway (`risk/overdue` is unchanged), since that cell is written wrong.
- **Declaring one is the owner's call, recorded as a decision (the owner, 2026-10-19, via the orchestrator session:
  "Yes, require the decision").** An active or closed test milestone names it on a `decided: PD-<n>` (or D-<n>)
  line: an entry whose first heading clause is decided or accepted, carrying a column-0 line
  `Starts: M1.1 · RISK-1, RISK-2` that names the milestone's id and exactly the risks on its `tests:` line (the owner,
  2026-10-19, via the orchestrator session: "A `Starts:` line"). K1 and status read it through one function, and K1
  reports a missing, unknown, undecided or unrelated one as `risk/test-target`. A `Starts:` line is read only when
  nothing above it in decisions.md could hide it in the rendered file: no HTML comment marker, no code fence, no HTML
  block at column 0 and no lone carriage return (the owner, 2026-10-19: fix it here, failing closed). Otherwise K1
  names the line to move the decision above. Without it, any milestone could set its
  own kind and pass the value gate unasked. What it cannot stop is an agent writing that decision itself, the same class as an agent
  writing a Result it did not measure; the owner sees the decision in the pull request that adds it.
- **Cost if wrong:** a test milestone could hold product work while its risk is untested. K1 still holds every other
  milestone, the test milestone cannot close without the Result, and the decision it names puts the owner's call on
  record.

Why: a project should be able to schedule, appetite and close the test of its riskiest assumption as a milestone,
without pretending the risk is settled. Spec: #477.

## D-048 — Whether slipway's text got plainer is the owner's judgement, alongside the checks; no baseline and no later readings *(decided 2026-10-19)*

Amends: F-16

D-046 said the outcome is "measured in slipway, on slipway's own PRs and status": the owner's minutes and edits on a
fixed set, taken before step 1, after step 3 and after step 7, as dated lines in F-16's Changes, with a flat or worse
reading stopping the next stage (F-16 §9). The owner dropped that on 2026-10-19:

- **No `MEASURED` baseline and no later readings.** F-16's Changes holds none, and no stage waits on one.
- **Whether the writing improves is the owner's judgement,** formed as the owner reads slipway's text, alongside what
  the checks hold: the form test on the Next line, the check-message form, the title and subject rules and the prose
  check, as each step builds them.
- **The rest of D-046 stands:** a check fails only on unambiguous junk, the ratchet counts what a person reads cold,
  nothing new reaches a project until a project's text has been read once, and templates only lose sections.
- **§9's text is left as written** until #462's PR, which already carries F-16's Contract corrections; that PR removes
  it. Until then §9 reads as it did and this decision overrides it.

Why: a reading by one person on a fixed set costs time every few PRs and yields a number that one judgement already
covers; the owner would rather spend it on the text. Spec: F-16; #455, #456.

## D-049 — A feature doc not yet shipped carries a `Version:` line, and gaining its first one is not a version move *(decided 2026-10-22)*

A feature doc with no `Version:` line passed every check: P1 holds a pull request that moves a doc's version with no
review of the new one (#464), and a doc with no line moves nothing, so its revisions were never held and status never
said a review was owed. The owner, 2026-10-22: "fail for a feature doc whose status is not shipped and that has no
Version: line (exit 1); warn for a shipped one. This PR adds Version: 0.1 to slipway's unshipped unversioned docs. Yes
to the exemption in the pull-request check: an existing doc gaining its first Version: line is not a move (a new doc
stays held)."

- **A feature doc whose status is not `shipped` and that has no `Version:` line is a finding** of `pnpm meta`, which
  fails; a shipped one is a warning. The finding says to add `Version: 0.1`.
- **A doc that already exists at the base and gains its first `Version:` line is not a version move** for P1, so the
  pull request that adds the line, and a project's sync that brings this rule, are not held for a review. A doc new in
  the pull request is held as before.
  Narrowed by the owner the same day, after two review rounds found ways around a wider reading: "exempt only when the
  doc's sole change is one added Version: line, on a feature doc by readFeatureFiles' rule, with no Version line at the
  merge base, the event base or the merge's first parent." A pull request checked before the base branch gave the doc
  its line, and never checked again, can still merge a second line unheld: the repository setting "require branches to
  be up to date" closes that.
- **Status names each feature doc not shipped whose current version no review quotes,** and sync's note counts them and
  the docs a project must give a `Version:` line.
- **Cost if wrong:** a project goes red on the sync that brings this until each unshipped feature doc has the line, one
  line per doc. A review written before its doc had a `Version:` line may go stale under R1 once the line is added,
  unless the line holds the text it quotes; whether every reviewed document must carry the line stays with #416.

Why: what a decision leaves owed comes up by itself. Spec: #493.

## D-050 — `pnpm status` names the work that can start now and what waits on the owner, reading the owner's GitHub work at session start within five seconds *(decided 2026-10-23)*

Amends: F-17, F-07
Reopens when: #535 closes

A project's next ticket, and what waits on its owner, live on GitHub, so a status that reads only files cannot name
either (#445). The owner answered #445's four questions and the six of the 0.1 review that were theirs on 2026-10-23,
each with a condition of their own, and three questions on the 0.2 review on 2026-10-25; their words, unedited, are in
PR #533's body, and each is written into `dev/features/parallel-plan.md`.

- **One plan, shared.** Status's Next becomes a main step and at most two things beside it, three in all, from one
  function that `pnpm work-order` reads too: the same main step and picks, in the same order, held by one test that runs
  both on one fixture. The page keeps its own display; status's output rules govern what reaches a session start
  (Q2, AR-2). Ready builds come first; shaping takes a place only when fewer than three builds are ready (AR-1).
  Whatever is startable and not picked "stays in Needs attention, marked startable … never dropped" (Q2, Q4). F-07's
  review "covers only the sections 0.2 amends … in one round. Anything else it finds goes to a follow-up issue, not a
  new version" (AR-2).
- **Safe to run beside it.** An issue's `Touches:` line, and once its pull request is open, its changed files; a fixed
  file list for each kind of thing status owes, the walking skeleton included. Unknown files are never offered beside
  the main step. The owner is one person: shaping is the owner's work and an agent's, and no two of the owner's things
  are offered at once (Q1, Q4, AR-1). Intake writes `Touches:` as paths only, and the shape check warns on one it cannot
  read (Q1).
- **Every line** says who acts, what it blocks and what it waits on. In parallel replaces Also unblocked, with a fixed
  order for the owner's own work: an untested value risk before an open question (Q4).
- **One read, on two occasions.** At session start and on `pnpm status`, status reads the active milestone's issues and
  the `needs-shape` issues, the owner's own open pull requests and the remote branches, through the owner's `gh` login, under one 5-second budget for
  every call. Local branches are read with git, always. The turn-end refresh, every check, `pnpm verify`, CI and any
  run with a fixed test clock read no network (Q3).
- **It feeds the plan only.** No check reads it, and no decision condition fires from it: F-15's issue event is still
  read at the pull request that closes the issue, and a started item is still read from the milestone file (D-020).
- **All or nothing.** A failure or a timeout part-way shows none of what was read; one line says GitHub was not read and
  why, in fixed words (timed out, `gh` not installed, not signed in). It never fails the hook (Q3).
  2026-11-04 (the owner, #607): all or nothing excepts a not-found item issue and a not-found Blocked by number; F-17
  §5.
- **The owner's work only.** Only the owner's own pull requests, and the `needs-shape` issues the owner opened, are
  listed or steer the plan; everyone else's are counted, never read for paths or text, and their number never switches
  the read off (Q3, AR-3, AR-8). A merge line is addressed to the owner: an agent asks, and never merges. Status prints
  numbers, ids, fixed words and the reason; never a title, label, path, author or branch name.
- **A claimed ticket is not offered twice.** `/work-ticket` first pushes a branch named `i<n>-…` (at the start of the
  name or right after a `/`), carrying an empty claim commit; a local or remote branch of that name claims the ticket
  as an open pull request does (AR-7). Collaborators with write access claim a ticket this way. A claim is never
  released by age: "After 2 quiet days with no PR, Needs attention says "a stale branch holds #15: resume it or delete
  it", but #15 is never offered again until the branch is deleted. A false claim is the safe mistake" (the owner,
  2026-10-25).
- **Shaping an issue in place.** `/log-feature #n` reshapes an existing issue under the same number, its comments and
  links kept, and clears `needs-shape` only when the shape check passes; an issue the owner did not open is said so, and
  read on only on the owner's yes, as data (AR-3).

Declined: a cache of GitHub's answer (a stale list reads as current); trusting collaborators' or a bot's pull requests
(counted only); ranking Needs attention; a JSON output (the plan is data a pane imports).

2026-12-14 (#764) — rules built after this entry; F-17 §8 names the first three:

- **Claims.** This replaces "a local or remote branch of that name claims the ticket" above: a local branch claims a
  ticket only with its claim commit (F-17 §5 has the cases that claim without it), and a remote branch still claims by
  its name. The owner, 2026-12-13: "Claim
  commit, for local branches (Second opinion's pick)".
- **Next names the owner's pull requests only.** The owner, 2026-12-14: "Only what is surely yours (Second opinion's
  pick)", then "Yes, name only my pull requests (Second opinion's pick)".
- **A review owed again goes first** in Needs attention, and that section moves above In parallel: the one exception to
  "ranking Needs attention" under Declined. Built in #671. The owner, 2026-12-14: "Yes, record it (Second opinion's
  pick)".
- **Local branches** are read only after GitHub was read (F-17 §5): offline there is no ticket for one to claim. As
  built in #541; it narrows "read with git, always" above and is not the owner's words.
- **A closing issue's `Touches:`.** The read takes the `Touches:` of every issue the owner's open pull request closes,
  whoever opened it, to hold those files (#774, F-17 Threat model). The owner, 2026-12-14: "Yes, accept and record it
  (Second opinion's pick)".

2026-12-15 (#612) — **Later milestones fold.** Near is two milestones: the active one and the next one after it that is
neither closed nor killed. With none active, it is the first shaping one and the next one after it. An owed thing that
blocks only milestones later than near is never an In parallel pick and is not listed in Needs attention. Status prints one line in its place,
`{n} items for later milestones ({ids}).`, which counts every folded thing, so none is dropped. A thing that names a
milestone no file has, or a closed or killed one, is listed in full. `plan()` decides the fold (F-17 §3), not status.
It is the second exception to "ranking Needs attention" under Declined. The owner shaped #612 on 2026-12-15.

What brings the bot case back is detected, not remembered: "No prose triggers I have to remember" (the owner,
2026-10-25). Status counts open pull requests from this repository's own branches whose author is not the owner's
account, reading only those two fields, and prints a fixed line naming this decision when the count is above 0. #535
builds that line; this decision is re-read once when it closes, and the line is the trigger after that.

Amends D-020's "Status stays offline" and D-022's "Declined: live state in `pnpm status`" for this read only: status
still works with no network, and says when it has none. Spec: `dev/features/parallel-plan.md`.

## D-051 — The prose job, the chatbot check on PR bodies and P1's title and subject rules ship to projects with #521 *(decided 2026-10-22)*

Amends: F-16

D-046 held these in slipway's own repository until a real project's text had been measured once (AR-2). The measurement
ran once, read-only, on a real project; the result went to the owner. The owner, 2026-10-22, in the orchestrator
session: "Yes, as written", to this amendment of D-046:

> **Amended 2026-10-22:** the prose job, the chatbot check on PR bodies and P1's title and subject rules ship to
> projects with #521, in the release after 0.1.5. One read-only run on a real project, result given to the owner, found
> nothing that fails once the placeholder rule allows real HTML tags. Its warnings start from the project's own count
> and may only go down.

- **What ships:** `.vale.ini`, `ci/prose/**`, `ci/prose.mjs`, the `prose` job without its `is_template` guard, the body
  step in `pr-body.yml`, and the title and subject rules of P1. A project receives them by sync.
- **The warning count starts from the project's own held set** and may only go down (`ci/ratchet.mjs`, key `prose` in
  the project's `ci/baselines.json`).
- **`.vale.ini` and `ci/prose/**` are gate files in a project** (owner-only, with the other gate files): a project's
  agent cannot loosen its own linter (#462's review; the orchestrator, 2026-10-22).
- **The project's count is recorded, red until, on the owner's call of 2026-10-26:** "Record it, red until, with three
  details: 1. --record writes a baseline only when none exists. With one in place it refuses, like --update, so it can
  never raise a number. 2. With no baseline, the three error rules still run and still fail on their own. Only the
  warning count waits for the number. 3. The red message states the count CI measured and the one command to record it,
  so a project without Vale installed locally can still record it. The change to ci/baselines.json goes under Gate
  changes in that PR."
- **F-16 0.6 carries #524's spec items, capped, on the owner's call of 2026-10-26:** "Fold into 0.6, capped: one review
  round, scoped to 0.6's changes (#521's section plus #524's corrections). What it finds rides the build tickets or the
  as-built correction, never a 0.7. Where a #524 correction describes code not yet built (AR-4's blanked copy for the id
  rules), the spec words it as the rule that build must meet."
- **The title rules wait for #461.** The prose part ships in 0.1.6; P1's title and subject rules come after #461 (0.1.7).
- **Unchanged from D-046:** a check fails only on unambiguous junk, and the ratchet counts what a person reads cold.

Why: D-046 named the measurement as the one thing between these checks and a project; it is done. Spec: F-16 (0.6),
#521.

## D-052 — Building F-16 0.6 in projects: own text only, slipway's dates stay slipway's, approved PRDs hold their placeholders *(decided 2026-10-27)*

Amends: F-16

The owner's calls on building F-16 0.6's §10 (#521), from the 0.6 review (`docs/reviews/2026-10-26-plain-language-0.6.md`)
and #548's build, in their words. F-16 names this decision in its as-built rewrite (#552), not by an edit now.

- **The warning count, 2026-10-26 (AR-3), lands in #549:** "Count only own text, with three edges: 1. Which files are
  slipway's comes from the same ownership list sync uses (the manifest), never a second list in the prose check. 2. If a
  sync moves a file from slipway-managed into the project's own, that sync PR records the new number under Gate changes
  with my yes. That's the one case where the count can rise, and only through me. 3. Check that slipway's own held set
  covers every file it ships as managed. Otherwise that text goes unchecked anywhere. Say so in the PR with the count of
  files covered."
- **A changed rule raises the count as a moved file does, 2026-10-27, lands in #549:** "Same as a moved file. The sync
  never raises the number itself. The plan should find the changed rule mechanically: any changed file under
  ci/prose/Slipway/ gets named as "this rule changed and may raise the count". Don't rely on a hand-written release
  note. Then I record CI's new count under Gate changes with my yes, the same way as a moved file. Write both cases in
  one place so they stay the only two ways the count rises." The one place is `/sync-slipway`'s Gate changes rule. Then,
  on the same day, what counts as a changed rule: "Yes, name all of them. Two adjustments. Word the plan line as "the
  prose check changed and may raise the count", not "this rule changed", since a Vale version bump isn't a rule. Keep
  the four paths in one list that sync's plan and the skill text both read, not two copies, so a fourth input added
  later lands in one place." The list is `PROSE_INPUTS` in `ci/prose.mjs`, with each input that decides the count;
  `scripts/prose.test.mjs` fails on a library `ci/prose.mjs` imports directly, static or dynamic, that is in neither
  the list nor its exemptions; what those libraries import in turn is not checked.
- **L-71's date in a project, 2026-10-27 (AR-6), lands in #548 (L1) and #555 (the status note):** "Only slipway fails,
  with two details: 1. Which lessons are slipway's comes from the same ownership list sync uses (the manifest), as with
  the prose count. 2. In a project whose copy is past its review date, status shows a note, not a red: "slipway's L-71
  word lists passed their review date; a sync brings the reviewed ones." The project learns its copy is old without a
  check it can't fix."
- **Its scope, 2026-10-27, fixed dates in #548, `+Nd` dates in #554:** "Fixed dates only, but first check the +90d side.
  1. Fixed dates (L-69, L-70, L-71): only slipway fails, plus the status note per lesson, as proposed. 2. Before keeping
  +90d failing in projects, check whether a project can clear one without editing a managed file. process/** is
  managed, and L1's three ways out (mechanise, extend with a reason, delete) are all edits to the lesson. Find out what
  D1 and the next sync do with that edit. 3. If the project can't clear it cleanly, keep the 90-day review as the
  project's question, but give the answer a project-owned home that L1 reads (a seeded file of review lines). Then the
  red is one the project can actually fix. Put that in its own follow-up issue, not this PR. 4. If it can, keep +90d
  failing as today and say in the PR how a project clears one." #548's probe found case 3: every way out edits a managed
  lesson and needs an override.
- **The L1 change itself, 2026-10-27, #548:** "Skip the fixed date only when the lesson's sha256 matches the manifest's
  and it isn't in .slipway/overrides.yaml. A lesson the project edited or overrides is the project's, and its date fails
  as usual."
- **Placeholder in a project's planning docs, 2026-10-27 (AR-7), lands in #548:** "Keep the switch-off in projects, but
  as "K1 and MS1 own placeholders in these files", not a known limitation: 1. Placeholders in a project's FRAME and
  milestones are K1's and MS1's job. They know where the doc is in kickoff; the prose rule doesn't, and would fail a
  fresh project during kickoff when placeholders are expected. 2. Check whether anything already catches a placeholder
  in a project's PRD once it's approved. If nothing does, that's the one gap: add it to the check that reads the PRD's
  status, not to the prose rule. 3. The spec says which check owns placeholders in each of the three files." Nothing
  did, so F1 holds an approved PRD. On F1, the same day: "An unclosed <!-- in docs/PRD.md is a finding, not a skip. It
  hides the rest of the doc from both the reader and this check, as you ruled for the Fit in #430. Closed comments can
  stay skipped."
- **The spec's wording, 2026-10-27, #552:** "File the as-built rewrite now as its own sub-issue of #455, blocked by every
  open F-16 build, so status shows it when the last one closes. Same terms as F-17: one review checking text against
  the code, one round. A code bug found then becomes a bug issue, never a 1.1. Until then, each ticket's acceptance
  lines are the record, and F-16 stays at 0.6."

Why: §10 ships slipway's files into a project, and a check there must fail only on text and dates the project owns and
can fix. Spec: F-16 (0.6), #521.

## D-053 — A red prose job blocks a merge in a project *(decided 2026-10-27)*

Amends: F-16

F-16 names this decision in its as-built rewrite (#552), as it does D-052, not by an edit now.

The owner, 2026-10-27, in #565's session, to "Should a project's pull request be unable to merge while the
plain-language check is red?": "Yes, required". And to how an existing project learns of it: "In this PR".

- **A new project** protects `main` with `prose` beside `meta`, `verify` and `pr-body` (`scripts/new-project.mjs`).
- **An existing project:** `/sync-slipway` reads the project's protection in each sync whose branch has the `prose` job.
  When `prose` is not required there, it asks the owner once in that sync whether to require it now, and shows the one
  command. No agent
  runs it, and sync itself never changes protection.

Why: D-051 keeps a project's prose job red until its count is recorded, and that red means something only if it blocks
a merge. The pull request that records the count turns the job green, so a project never locks itself out. The cost: a
new project cannot merge until its owner records the count once; CI's red message gives the command. Spec: F-16, #565.

## D-054 — A review's leftover becomes a follow-up only past a bar; a follow-up's own pull request gets one cold review *(decided 2026-11-02)*

The owner, 2026-11-02, in #580's plan. It narrows the "what is left over" bullet of the rule that nothing is committed
after the last review (D-031). Everything else in that rule holds: the merged head is a reviewed head.

- **The bar.** "A finding the review leaves becomes a follow-up only when it breaks a guarantee, misleads a reader
  into a wrong action (a message or advice that, followed, does the wrong thing), or is a security finding above
  low. Any other is declined: one count on the Declined: line of ## Cold review, no issue filed. A security
  finding, kept or declined, is named by its count and an issue number only." For a declined one, that number is
  the issue the pull request works. A security finding no reviewer graded counts as above low, and the session
  never lowers a reviewer's grade.
- **A check's misread** is kept when its reading decides an outcome and an honest author could trip it by accident.
  An outcome is an issue closing, a gate passing or a decision counting. It is declined when the check only grades
  prose. A finding reachable only by text built to fool a check is declined, unless it is a security finding above
  low.
- **One more round, once.** Small in-scope findings of the verify that ends a review may get one more round: the
  fix commit, then a verify of that fix's diff only. It counts toward the three rounds. A guarantee still broken
  at the cap stops the run, and the owner chooses: cut that acceptance line, re-plan the ticket, or grant one
  more round. A fourth round runs only on the owner's yes.
- **A follow-up's own pull request** gets one cold review, on the strongest tier when a gate file or a surface is in the diff. The owner confirms
  it once, when it is filed, and the issue body records it: "Follow-up confirmed: owner, YYYY-MM-DD". The worker
  reads that line as GitHub shows the body, so a copy in an HTML comment or a fence does not count, and asks
  nothing. The line counts only as a paragraph of its own. With no line it is not a follow-up, and it gets the full
  review. The marker only cuts round 1 to one cold review: the security review runs on every follow-up, whatever the
  issue says. It runs on the strongest tier when the diff holds a gate file or a listed surface, named by the session
  or by either reviewer's `Surfaces:` line, and on the standard tier otherwise. The list: money or checked math, auth
  or secrets, agent permissions or hooks, concurrency, a schema, data integrity, data deletion, or code that parses
  outside text.
- **Amended 2026-11-02 (#605).** The owner replaced the earlier answer that a follow-up gets a security review on a
  listed surface only: "the marker must not be able to switch it off."

Why: about half the issues filed from 2026-10-14 to 2026-10-28 were review leftovers, and some chained three
deep. A reviewer that refutes by default always finds something, and a follow-up's full review left leftovers of
its own. The owner, 2026-10-28: "I don't want to boil the ocean, but I want this to be top quality." #580.

Known limitation: anyone who can write an issue body can write the marker. An author or label check would prove
nothing while agents act with the owner's GitHub credentials. The reader's view of the body as GitHub shows it is a
best effort: a marker GitHub hides may still be counted. A forged marker, visible or hidden, buys at most round 1
without its standard-tier cold and security reviews, where the full review would run both tiers. A security review
runs either way.

Declined: a bar that keeps every wrong message ("misleads" with no wrong action) — wording a reader would not act
on would still breed tickets. A fourth round by default — the cap would stop being one.

## D-055 — The work-order page becomes the live milestone board, with one pinned script and prose waits held in the shared plan *(decided 2026-11-02)*

Amends: F-07, F-17, F-18

The owner asked for a board kept open all day that answers what is done, running, next and left, what waits on
them and what can go to agents side by side, and that updates itself (2026-11-02). They answered four questions
that day; their words are in F-18's pull request, and each is written into `dev/features/milestone-board.md`.

- **One page.** "Replace it": `pnpm board` serves the work-order page grown into the board; `pnpm work-order` runs it
  with a line saying so. The board shows F-17's plan and status's Next line, and works out none of its own.
- **One pinned script, under a content policy** (amends D-022's "the page has no script"). The reason for that line
  stands: issue text is written by other people. What enforces it now is the policy `default-src 'none'; script-src
  'sha256-…'; connect-src 'self'; style-src 'unsafe-inline'`, so only the one script runs even if an escape is missed.
  The server renders the whole page; the script fetches it every 15 seconds with an `ETag`, parses it with
  `DOMParser` and swaps `<main>`, never building HTML from data, keeps open sections open, and says when the server
  has stopped. No server-sent events. `<noscript>` falls back to a 15-second reload. A test holds one script, its hash
  and the policy.
- **Follow the system** for light and dark: dark is the site's steel ground, light the same palette on paper.
- **Prose waits are held in the shared plan** (amends F-17's readiness of a leaf): an issue whose text says it waits on
  an open `#n` ("after #n", "waits on #n", "once #n" and the like) and has no `Blocked by: #n` line is not offered by
  status or the board, and is never held silently: a line names the issue and says to add `Blocked by: #n`. A closed
  `#n` holds nothing. It adds no network read: the bodies come in status's one read at session start (D-050), and
  offline status offers no issue. An I1 rule refusing such a wait at filing is a follow-up.

Declined: server-sent events; reusing a GitHub answer across the board's reads (D-050's "no cache" holds: each read
is files and GitHub together); a second page beside the board. Spec: `dev/features/milestone-board.md`.

## D-056 — A test helper is a path to the product code it imports, and its subjects are tried after the test's own *(decided 2026-11-10)*

Amends: F-13

The owner, 2026-11-09 and 2026-11-10, in #659's build (PR #661). #634's read-only run on a real project found good
tests failed as `kills-nothing`: they reach the app only through test helpers, which §3.6 dropped as support and never
followed. The owner chose to follow them (option A), and then to try what they add last (a2), after a review showed a
test with a subject of its own could lose its tries to the helper's files.

- **The rule** (F-13 §3.6, the owner's approved words): "A support file is a path to the product code it imports
  (#659, the owner's call of 2026-11-09). A support file the step reaches has its relative imports followed as the test
  file's are, inside the same 3 levels; another support file is followed in turn and is never a subject. When a support
  file imports a product file, the subjects it adds are that product file, with what it re-exports, and the source files
  this pull request changed in that file's workspace package; they are tried after every change to the subjects the
  test reaches without a helper. A support file's import of a workspace package by its name is followed as the test
  file's is: that package's source files this pull request changed, or, when it changed none, the package's entry file.
  The pull request's own lines are tried first (step 9). A test whose helpers import no product code is still
  `support-only`."
- **The owner's yes**, 2026-11-10: "I approve those exact words, as an amendment to F-13's Contract, recorded in the new
  decision entry."
- **What stays.** Crashes still do not count, and out of time stays red. A test with a subject of its own has the same
  changes tried, in the same order, as before; a helper subject has only the turns those leave.

Why: a check that fails good tests teaches people to excuse them. The helpers that start an app are how a real
project's integration tests reach their code.

Known limitation: a test whose helper imports product code can be credited by a helper subject when it kills nothing
on its own, and a test whose own subjects use up a kind's cap of step 9 has no helper change of that kind tried; its
helper subjects still get the turns left in the other kind, and can credit it (F-13, Known limitations).

## D-057 — Tests-can-fail judges every test in a changed test file as new, and finds new tests outside every test file by comparing runs *(decided 2026-11-20)*

Amends: F-13

The owner, 2026-11-20, in #657, after the orchestrator and the Second opinion advised. MT1 tied each test in a changed
test file to its call by place, to tell new tests from old ones. That tie needed fixes in #652 and #656. 2 high
findings are open in #658, and a third route is open: a change outside every test file.

- **Every test in a changed test file is new.** The owner's answer: "Every test is new". The option they chose: the
  step no longer works out where a test sits to decide whether it is new. A test's place stays only in the judge's key,
  place and name together (#655), so two tests with one name are never merged. Built in #684.
- **A whitespace-only edit counts as a change.** The owner, 2026-11-22, in #684, asked "should a test file count as
  changed when its only edit is whitespace?": "Yes, count it (Second opinion's pick)". A test file is changed when it is
  added, when its blob differs from the base's (at its old path for a rename), or when it takes a test name it did not
  have. A pull request that only reformats uses `tests-can-fail#mechanical`, with the owner's yes each time. Every
  identical rename or copy is judged, and only a change of mode at one path judges nothing. The owner, 2026-11-23, in
  #684: "Judge all (Second opinion's pick)". A folder move uses `tests-can-fail#mechanical`, with the owner's yes.
- **A test the run leaves out fails the pull request by itself.** The owner, 2026-11-23, in #684, asked "should every
  test the run leaves out, for a reason you did not give, fail the PR by itself?": "Yes, fail it (Second opinion's
  pick)". Old tests are judged now, so they would otherwise hide a new test the run left out. `nothing-judged` stays
  for the file-level reasons. The ways out are to make it run, keep it out in `ci/tests-can-fail.yaml`, or excuse its
  file with a date. That covers every test call in a changed file the report places no test in, changed or not,
  unless its own call or a `describe` around it says skip, `skipIf` or `runIf`. The owner, 2026-11-23, in #684: "Yes,
  name them (Second opinion's pick)". Relief for a call already out at the base is built in #722: a call the pull
  request did not change, that the base's run also places no test in, is named `out-at-base` and is not a finding when its text names one call on each side.
- **A run the step cannot read stops or is a finding** (decision-defaults §4, #684). A clean run that fails outside any
  test (a hook, a setup file or a missing env value) stops the run. A changed test file the step cannot read is a
  finding, fixed or excused with a date.
- **A change outside every test file is compared by runs.** The owner's answer: "Compare runs before/after". The
  option they chose: when a pull request changes anything outside the test files (code, config or setup), the test
  files that use it run on the base and on the pull request, and a test the second run has more of is new and judged.
  When the step cannot tell which test files use the change, or a config or setup file changed, it takes every test
  file in that package. Built in #685. Outside every package, only named root files count. The owner, 2026-12-01, in
  #685: "Named root files only (Second opinion's pick)". The root `package.json`, `pnpm-workspace.yaml`, a root
  runner or TypeScript config, `ci/before-verify.sh` or a tracked `.env` file compares every package. Any other file
  outside every package compares nothing.
- **The compare runs before the new tests are judged.** The owner, 2026-12-24, asked "For #847: which order should the
  test check use?": "Today's order". A run whose time ends in the compare is red. The compare can take the whole limit;
  a higher limit is the way through. What the compare can still miss is counted in #855 and #658.
- **The compare stays as it is** (2026-12-31, #847). The second pull request planned for #847 had two parts. Both were
  built and dropped, and no released version has either.
  - **Comparing fewer files.** The owner, 2026-12-30, asked "Should #847's speed-up go on with the machine test first, go
    on without it, or be dropped?": "Go on but test". The rule agreed for that answer was that a second kind of fault, or
    one the review finds, drops it. The review found that it could leave out a test file that a changed file reaches.
  - **A stricter check of which test files to compare.** It could stop runs that pass today.
- **The costs** (#656). Old tests that never fail, in a test file the pull request touches, become findings on that
  pull request: they are fixed, or excused with a dated entry in `ci/exceptions.yaml`. Judging runs every test in the
  file, not only the changed ones. A change outside every test file adds two clean runs of the test files that use it,
  or of every test file in a package when the step cannot tell which use it. A file outside every package adds them
  only when it is a named root file (#685).
- **#658.** This closes both of its high findings, through #684. Its 3 other findings stay open in #658.
- **For #681** (the Second opinion's advice, relayed by the orchestrator, not the owner's words; #681 takes it on).
  Judging every test in a touched file makes runs longer, so #681's per-test budget and its time-limit
  setting are required, not optional. A run judges each touched test file whole. #685's two clean runs count against
  the same limit. #691 removed a filter from this line, on the owner's word of 2026-11-21; L-73 says why.

Why: the tie by place needed fixes in every review round. Treating the whole file as new needs no tie, and comparing
two runs reads what the runner itself reports.

Known limitation: comparing runs counts tests by name, so a change outside every test file that alters what an
existing test does, without adding a test, adds nothing new to judge; that test is old, as an untouched test in an
untouched file is today.

Known limitation: until #684 and #685 are built, #658's 2 high findings and the route through a change outside every
test file stay open, as F-13's Known limitations say.

## D-058 — A pinned session at its base with nothing changed ends its turn before the gate *(decided 2026-11-23)*

The owner, 2026-11-23, in #699: "take the trade. that's why I have CI". A session ran `verify --fast` at turn end until
its exact tree had a green result, even one that had changed nothing. A session now ends its turn at once when its
`HEAD` is its pinned commit, no gate file differs, and `git status` reports nothing.

- **This loosens a gate, inside that bound.** A state that ran the gate, and could block on a missing install or a
  cached red result, now passes. Any commit, and any change `git status` reports, still runs the gate.
  A gate file that counts as changed is held instead: the first stop of a turn is blocked and nothing runs, unless the owner has trusted it.
  Once an app exists, a package with dependencies and no `node_modules` stops at the install check, so the gate does not run.
- **The pin decides, never a ref.** The guard compares `HEAD` with the commit the session pinned at its start. A pin
  that is missing or cannot be used never reaches this exit.
- **What still runs.** `STATE.md` is refreshed (#374). No check leaves `pnpm verify` or CI.

Why: a session with nothing changed has nothing of its own to check, and CI gates everything that is committed.

Known limitation: the exit believes `git status`. A gitignored file, a local git setting, an ignore rule or an index
flag can keep a change out of it, and that session ends its turn unchecked. The owner accepted this, with CI as the
backstop for anything committed.

Known limitation: work in a stash or on another branch is not in the tree, so neither this exit nor the gate reads it.
The pin is only as sound as `origin/HEAD` was when the session started.

## D-059 — A change that is plain markdown runs the docs checks at a stop, not the test suites *(decided 2026-12-05)*

The owner, 2026-12-05, in #729. A project on slipway reran its whole test suite at every stop for markdown-only work.
Now, when every path changed since the session's pinned base is plain markdown, the Stop
hook runs `pnpm meta` and `pnpm check:prose` in place of `pnpm verify:fast`.

- **This loosens a gate, inside that bound.** The Stop hook is the inner loop. CI's `verify` still runs the full set on
  every pull request.
- **Plain markdown:** a regular `.md` file outside every workspace package, and no gate or owner-only path and no path
  that reads as one.
- **Fails closed.** No pin, no merge-base, unreadable harness rules or AGENT.md rows, no `vale`, or no `meta` or
  `check:prose` script runs `verify:fast`.
- **Caches apart.** A green on this path never counts as a `verify:fast` green.

Why: tests cannot judge a markdown-only change. `pnpm meta` reads the planning documents, and the prose check reads the
held set and the committed diff.

Known limitation: a test that reads a markdown file outside every package is not run at a stop; CI is the first to see
it.

Known limitation: a file an instruction file imports is plain markdown here, as it is to the pull request check and the
edit prompts. `CLAUDE.md`, `AGENT.md`, `CLAUDE.local.md` and `process/slipway-rules.md` take the full path by name. #731
builds one reader of imports for all three.

## D-060 — A gate file that matches the local `origin/HEAD` is not the session's change *(decided 2026-12-05)*

The owner, 2026-12-05, in #728. A long-running worker that merged the default branch, with a gate-file change already
reviewed and merged there, had its hooks held for the rest of the session. Now gate files that match the default
branch's own commit are not the session's change.

Amended 2027-01-01 (#734): a fetch alone no longer holds the hooks. The gate files are compared with up to three
commits, each on its own. The hooks run when every gate file matches one of them, or when the owner's yes covers every
file that differs from it.

1. The pin.
2. The newest commit on the default branch's own line that the checkout contains. That line is the first parents of the
   commit the local `origin/HEAD` names.
3. The commit the local `origin/HEAD` names.

- **This loosens #145, inside that bound.** The second and third count only when the pin is an ancestor of them, and when
  `git ls-remote --get-url origin` gives the address SessionStart pinned beside the base, as a hash. Neither makes a
  network call.
- **Fails closed.** Each of these leaves every gate file that differs from the pin counted, as before: no
  `origin/HEAD`, a commit the pin does not lead to, another address, or no address pinned. So does anything git cannot
  answer.
- **The same listing, run up to three times, and never a mix.** Each listing stands whole: every gate file must match
  that one commit. So a mix of two commits' gate files is never believed. Untracked files always count. Names never go
  back to git. The second and third run only when the one before found something, and they count the pin's gate paths and
  the compared commit's own. A block reports the second listing,
  or the pin's when there is no second, and a yes records the one reported.
- **The guard's loading, the pin and the yes fingerprint do not change.** A yes covers its files by name and content,
  beside whichever of the three commits the other gate files match. It covers them together. When only some of them
  land and the merge brings another gate-file change, a new yes is needed.
- **The block never says that a merge ends the hold.** A rename, an ignore rule or a submodule can keep it. The block says
  which commits the gate files may match instead.
- **The no-pin decision's comparison is out of date (D-034).** It says a pinned session's moved `origin/HEAD` "counts
  only for a later session". Now it also counts at the next stop, for the gate files it matches.

Why: the owner saw the gate-did-not-run message on every turn of every such worker, and the gate never ran (#728).

Known limitation: the trust is in a local ref. An agent that moves `origin/HEAD` to a commit of its own, past the
harness's ask rules, has its gate files believed at the next stop. The agent's shell could already write the pin
itself (`process/harness/README.md`, the agent's shell and the record). More widely, anyone who can write inside `.git`
can change what the guard reads, its own code included. The owner accepted that limit on 2027-01-01.

Known limitation: a session pins an address only once this change is on its project's default branch, through a sync.
An older session gets no relief.

Known limitation: the guard believes every commit on the default branch's own line from the pin onward (the first
parents of the commit `origin/HEAD` names), not only the commits the branch stood at. When one update adds several
commits to that line (a rebase merge, a fast-forward merge, a direct push of several commits), the commits in
between are believed too, and CI may never have run on one of them. A merge commit or a squash merge adds one
commit, so a project that lands every pull request that way has none.

A session is believed at the newest such commit its checkout contains. A gate-file change the default branch later
took back stays believed until the session merges the default branch, as the pin's copy always has.

Known limitation: when someone runs `git pull` on the default branch and pushes the merge it makes, the commits the
branch stood at before can leave its own line. A fetch can then hold a checkout at one of them, until it merges the
default branch. Commits dated earlier than the default-branch commits they build on can do the same.

Declined: checking the ref against the remote with `git ls-remote`, a network call at a stop and a block when offline.
Declined too: re-pinning the base, a second writer of the pin, which today only a session's first start writes.

## D-061 — A file an instruction file imports is owner-only to the pull request check and the Stop hook *(decided 2026-12-06)*

The owner, 2026-12-06, in #731. `process/slipway-rules.md` makes owner-only the files that `AGENT.md`, `CLAUDE.md` and
`CLAUDE.local.md` import. No check read imports, so an imported file was plain markdown to every check. Now one reader,
`ci/checks/lib/instruction-imports.mjs`, lists those files. F-19 (`dev/features/instruction-imports.md`) holds its
grammar.

- **Two callers.** The pull request check counts each imported file as a gate file. The Stop hook takes the full
  `verify:fast` path when one changes. This closes D-059's import known limitation. D-059's text stays as it was.
- **Fails closed** on what it cannot read plainly: an import that leaves the repository with `..` or steps back out of
  a link or a submodule with it, an instruction file that is a link or not a regular file, a folder that the whole word or its anchor
  names, a link or anything else that is neither a file nor a folder on any reading from the importing file's folder,
  a path with `*` that reaches anything the tree holds, an unreadable file, a word longer than 4096 characters, more than 500 imported
  files, and more import text than the reader follows. The pull request check goes red, and the Stop hook takes the full
  path. A name outside ASCII counts as a path, compared in canonical form.
- **A missing file still counts.** A pull request that creates it is held.
- **A repair passes.** An error the pull request check reads away from the pull request's own head is forgiven when the
  pull request changes a file the error names and its own head reads cleanly. The file is the one holding the word, an
  instruction file that is a link or not a regular file, or an unreadable file and the files that import it. Past 500
  files, it is every file read and the first past them. Past the reader's work limit, it is every file read or queued. A forgiven reading keeps what it had counted,
  which leaves out the imports past the cap, the work limit or the unreadable file (F-19 Known limitations).

Why: an imported file is read as instructions, exactly as the file that imports it is (#729, #731).

Known limitation: an import by a home (`~/`) or absolute path is not followed, even when it leads back into the
repository. No pull request can change a home file, and an absolute path differs on every machine.

Known limitation: the base guard and the harness's edit prompts still count no imported file. The guard skips a rule
that ends in `.md`, `CLAUDE.md` included, and counts a document under another listed folder. The edit prompts are fixed
paths.

Known limitation: the reader counts the forms F-19's grammar lists, checked against Claude Code 2.1.322. A form only
Claude Code's reader accepts is counted on #658 as one class (the owner, 2026-12-06).

## D-062 — A check line may name another issue to take its result *(decided 2026-12-13)*

Amends: F-09

A deferred check's result goes in a comment on the item's issue (D-024). On a project on slipway a check was recorded on another issue, and status named the wrong one (#706).

- **The line names the issue.** An `Owed:` or `Ran:` line ending ` · → #n` records its result on #n. A `Ran:` line with that part reads only with a link to a comment on #n; a comment on the item's issue does not count for it.
- **This is looser in one way than always using the item's issue (D-024).** Whoever writes the line chooses the issue. `pnpm meta` reads no network (D-022), so it cannot tell whether #n exists or belongs to this work. The owner reads the link when the `Ran:` pull request merges, as before.
- **Nothing else changes from the first decision (D-024).** A `fail` stays owed, a closed milestone with an owed check fails, and there is no waiver.

Declined: `→ #n` changing the status row only, with the result still on the item's issue. The row and the rule would disagree.

## D-063 — A shipped doc names a section that still owes a check in an OWED Changes line *(decided 2026-12-15)*

`/close-milestone` marks a feature doc `status: shipped` as a whole. On its first real run on a project on slipway, a doc went to shipped while one section still owed a staging run on an open issue, and nothing in the doc said so (#284). The owner chose on 2026-12-15: "Mark it shipped (Orchestrator's pick)".

- **The doc is marked shipped, and its exception is named in it.** A section whose check is still open on an issue gets a `## Changes` line `- <date> · OWED · <section> still owes <check> · #<issue>`. The pull request that passes the check adds `- <date> · OWED cleared · <section> · #<PR>` under it; the OWED line is never removed.
- **An OWED line moves no `Version:`.** It records no change of behaviour, and the version moves only for one (D-041). D-040 is the precedent for a line that leaves the version.
- **The close checks the issue first, and fails closed.** It reads the issue the line names: anything but an open issue (a closed one, or a pull request) leaves the doc's status as it was. The line writes `{repo}#n` when the issue repository is not the checkout's. An issue an OWED line names is moved to the next milestone, never closed or declined, unless it is in a later milestone already; one that cannot be moved puts the doc's status back as it was.
- **An OWED line is for a late check only.** It is for behaviour that matches the Contract with only its evidence missing. A check that ran and failed differs from the Contract, so it takes the Changes line that moves `Version:`. So does a section the milestone did not build: `- <date> · REMOVED · <section> not built, left to <milestone> · #<issue>`. The owner chose this on 2026-12-15: "Record it as a change (Orchestrator's pick)".
- **It never covers a gate line.** A Gate line or an `Owed:` line under the closing milestone's Contents is held by the close's gate proof, not by this line. The issue an OWED line names moves to the next milestone and is never closed by the close.
- **What "moved" means, and what stays when it cannot be (added 2026-12-24, #800; the built-since exception 2026-12-29).** In a project whose issues go in no GitHub milestone, an issue is moved when it stays open and the owner names the later milestone that takes it. The close records that in its pull request and in one comment on the issue. A doc whose status is put back keeps its OWED line, its `Verified against:` line and its Fit, so an OWED line may sit in a doc that is not shipped. The issue a REMOVED line names moves to the milestone that line names, or as the OWED line's does when both kinds of line name it. When it cannot, the owner names another, or the line says "not built, not scheduled". That issue stays open, and the doc's status is not put back for the REMOVED line; an OWED line on the same issue still puts its doc's status back. Only an issue whose section a merged pull request has built since may be closed or declined, on the owner's yes and as step 3 of `/close-milestone` says. Settled 2026-12-24 by the orchestrator on the Second opinion's advice, under the owner's words "use the second opinion for deeper questions and use its recommendation". The owner confirmed it on 2026-12-29: "Yes to all four". That answered four questions asked together, this one among them.

Declined: leaving the doc's status as it was until every section's check passed. A doc that had nearly all shipped would read as unshipped, and anything that waits on "is shipped" would wait on one late check. Declined too: a narrower status word, which every check that reads `status: shipped` would have to learn.

## D-064 — What `decisions.md` still owes fails the checks at a milestone event, not only in status *(decided 2026-12-21)*

Amends: F-15

Status listed open decisions, uncited amendments and conditions nothing can read, and no check ever failed on one, so each could wait until a project ended (#791). The owner answered on 2026-12-21.

- **An open decision that does not say when it returns fails once a milestone past the skeleton is active or closed.** "Yes, fail (Orchestrator's pick)". A readable `Reopens when:` or `Closes when:` line is the way to defer one. A decision marked `open — reopened YYYY-MM-DD` fails only once a milestone past the skeleton, with an appetite that starts after that date, is active or closed: the work under way when it reopened is not stopped by it. A test milestone counts only once the skeleton is before it and has ended.
- **A reopen or close line nothing can read, or one under no decision, fails once any milestone has closed.** "Yes, fail (Orchestrator's pick)". A condition nothing reads never fires. Until the first close it stays a warning.
- **A decision that amends a feature, and that nothing for the feature names, fails once a milestone that builds the feature has closed.** The orchestrator session settled this one, with the Second opinion.
- **A planning folder that is a link, or is not a folder, always fails,** as a milestone file that is a link does. Settled the same way.
- **A decision whose closing condition has happened fails nothing.** "Yes, reminders only (Orchestrator's pick)". It constrains no new work, so leaving it open costs nothing, and status keeps the reminder.

On a sync, a project already past one of these events goes red until each item is fixed. The owner chose "Yes, count first (Orchestrator's pick)": the items are counted on a real project before the merge, and a large count comes back to the owner before the release.

Known limitation: any readable condition counts as saying when an open decision returns. One whose event has already happened, or never can, keeps the decision green in the checks; status asks for the re-read once the event has happened.

## D-065 — What else status lists fails the checks at a milestone event, or never does *(decided 2026-12-21)*

Amends: F-17

The decision above gave the kinds in `decisions.md` a deadline (D-064). These are the other kinds in Needs attention that no check ever failed on (#791). The owner answered on 2026-12-21, on the same cards. The orchestrator session settled the rest, with the Second opinion.

- **An untested existential risk fails once its first bet is active or closed,** unless its test is due before that bet or a decision to build ahead is its Result. "Yes, fail (Orchestrator's pick)". With no Resolves by column in the PRD, nothing puts the test before the bet, so deleting the column does not switch the check off. The Impact cell's first word is the owner's: a risk reworded so it no longer starts with "existential" is no longer checked.
- **A review register nothing can read fails nothing.** "Yes, reminders only (Orchestrator's pick)". Status keeps the reminder.
- **A severe finding with no tracker, in a review of the PRD's current version, fails once the milestone it blocks has closed.** One that names no milestone fails once any milestone has closed. Severe is `S0` or `S1`, or a severity that reads none of `S0` to `S3`. A register with no Tracker column tracks nothing. A review of an earlier PRD version still counts when it was written on or after this decision's day, until each of its findings has a tracker in its own row. One with no readable date counts too. Older reviews and reviews of other documents are not read, so a sync turns no project red on findings nobody planned. Settled by the orchestrator session.
- **An unfilled row of `AGENT.md` fails once any milestone is active or closed.** Settled the same way.
- **A milestone whose id is not text always fails.** Settled the same way.
- **An open question outside the frame and the PRD fails at the milestone that needed its answer.** In a milestone's file, that is once the milestone is active or closed. In a feature doc, it is once a milestone that built the feature has closed. In any other planning document, it is once any milestone has closed. A review under `docs/reviews/` is a record, so a question in one never fails. Settled the same way.
- **An item whose issue GitHub does not hold fails nothing.** Status reads it from GitHub on every online run. The owner, on a card the same day: "No check; status reads it from GitHub on every online run (Orchestrator's pick)".
- **The PRD's approval gets no check.** #378 decides when a PRD must leave draft. The owner, on a card the same day: "No check; #378 decides when a PRD must leave draft (Orchestrator's pick)".

On a sync, a project already past one of these events goes red until each item is fixed, as with the decision above.

## D-066 — verify counts Swift test files, so a package with only Swift tests is not refused *(decided 2026-12-22)*

`pnpm verify` fails a package that declares `test` and has no test file (#392). It knew test files only by JavaScript
and TypeScript names, so it refused a package whose only tests are Swift (#816). That refusal goes away. The card the
owner was shown said: "One refusal goes away, as the issue asks: verify now counts Swift test files, so it no longer
refuses a package whose only tests are Swift. It counts the files; it does not check that the tests ran." The owner, on
that card: "Yes, approve (Orchestrator's pick)".

- **It counts files, not runs.** A package with no test file in any of these languages still fails.

## D-067 — A pull request can prove a Swift test by hand, with a record the owner accepts each time *(decided 2026-12-22)*

Amends: F-13

`pnpm tests-can-fail` runs Vitest tests only. A pull request whose only tests are Swift passed it only by an excuse: a dated entry for its
file or for every test off Vitest, or a `keep-out:` for its folder. Beside a judged test, a Swift test passed with a
warning. None of these asks for proof. A person who broke the code and saw the test fail had
nowhere to say so (#817). The owner was asked two questions, on a card, on 2026-12-22: "May a pull request prove a Swift test
by hand, with a record you accept each time?" and "May the mechanical-change entry excuse a pull request that only
renames or reformats Swift tests?" The owner picked "Yes, a record in ci/ (Orchestrator's pick)" and
"Yes (Orchestrator's pick)".

- **The record is `ci/tests-by-hand.yaml`.** It sits under `ci/`, so the owner is asked before it changes. Outside `ci/`,
  an agent could turn its own check green by writing text.
- **An entry counts only in the pull request that adds it,** as the mechanical entry does, and carries the `date` the test
  was seen to fail. An entry already on the base is ignored. So no Swift test passes by hand without a change to a file the
  owner is asked about.
- **It loosens the check, and only there.** A pull request whose only tests are Swift, with every test recorded, passes
  where it failed. A file with no record is as before.
- **Two things about a record are a new red,** beside other judged tests too. One is a record that leaves out a test the
  step finds. The other is a record for a file the step cannot read, or finds no test in. The owner chose the second on
  2026-12-22: "Yes, fail both". It replaces the warning they had accepted earlier that day. Any other entry that proves
  nothing is a warning.
- **A test that does not run has no entry to write.** One commented out with `//` at the start of its line is not asked
  for, unless the line holds `*/` or a backslash. One in a block comment is deleted. A file with a disabled test takes the
  dated entry for that file.
- **An entry proves one test in one version of its file,** by the file's git blob id. An edit to the test file ends it.
- **The step does not check that a record is true.** It prints what each entry says, and review judges it.
- **The step reads only the Swift forms its spec lists.** A test in any other form makes the file unreadable, so an
  unusual spelling the step finds fails instead of passing.
- **Swift only.** The shape of an entry names no language, so another runner's tests can use it later.
- **The dated entry stays,** for a project that would rather be asked once and give no proof.
- **The mechanical entry covers Swift tests,** in the pull request that adds it and no other, as for Vitest tests. This
  loosens too: such a pull request failed before.

The design points under the two answers were settled by the orchestrator session, with the Second opinion's advice.

## D-068 — CI runs `verify` on a ready pull request only, and small jobs on the 1-core runner *(decided 2026-12-24)*

`verify` skips a draft and a push to `main`. `prose`, `pr-body`, `issue-shape` and a project's `meta` run on
`ubuntu-slim`. The owner decided it after a review of the Actions bill, where one project's `verify` was the largest
cost. One change could run it four times: on its draft, on its ready pull request, on `main` and in the deploy.

- **What still holds.** Marking a pull request ready starts `verify`, and a re-run of a draft-era run is judged as ready.
  `meta` and `prose` run on both triggers. The deploy runs `pnpm verify` on the tree it ships (L-53, D-013).
- **Only a run reports `verify`** *(added 2026-12-24, #868)*. When the job is skipped, GitHub lists it under the text of its
  name expression, never as `verify`. So the required check waits until `verify` has run on that commit. Branch
  protection keeps the same name.
- **Limit.** If nothing starts the ready run, `verify` keeps waiting. That happens when a workflow marks the pull request
  ready with its own `GITHUB_TOKEN`. Re-run all jobs of the draft's CI run, or push a commit.
- **Limit, for a draft open before this change.** A commit whose CI ran before it keeps its earlier `verify` result. Update
  the draft's branch from `main` and push, so its head is a new commit, then mark it ready.
- **Cost, accepted.** A project with no deploy workflow, or a push its deploy skips, has no `verify` on `main`. Without
  branch protection, a direct push to `main` is then not verified. Without "up to date before merging", two pull requests
  green apart can be red together. The deploy is where that shows. A draft and a push to `main` list the
  skipped job under the text of its name expression.
- **The 1-core runner stops a job at 15 minutes.** slipway's own `meta` runs its test suites and stays on
  `ubuntu-latest`, which is free for a public repository.

## D-069 — The fast, standard and strongest tiers move to Haiku 5.5, Sonnet 5.6 and Opus 5.6 *(decided 2026-12-23)*

Three rows of `process/designation.md` → Models change. The discovery row does not. The owner was asked whether #833
should cover all three rows, so the table changes once, after prices and effort settings are confirmed on Anthropic's
pages. The answer: "Yes, all three". Anthropic's pages were read on 2026-12-25, and #833's pull request links them.

- **A row waits** when a page shows a price or an effort setting that does not fit its tier. None did.
- **Issues already filed** keep the model named on the day they were filed.

## Week 1 — decide before M1 closes

The choices that are expensive to reverse. Each one changed after data and code depend on it — framework,
API layer, ORM, auth provider, time types, table names, the tenancy model — costs a migration. Decide each in week 1 — by
building the walking skeleton on it — or defer it explicitly with the event that reopens it.
Replace each stub with a normal entry when decided.

## D-005 — Frontend framework *(open — week 1)*

Template default: React + Vite, scaffolded at bootstrap (§1) so `verify` can run. Replacing it before M1
costs nothing; after, it costs a migration. One framework for every app in the repo.

## D-006 — API layer and hosting *(open — week 1)*

Template default: Cloudflare.

## D-007 — Database, ORM, and who owns migrations *(open — week 1)*

One package owns migrations; nothing else runs them.

## D-008 — Auth provider *(open — week 1)*

## D-009 — Money and time types *(open — week 1)*

Integer minor units plus a currency code, never floats; a date type for calendar days and a
timestamp-with-zone for instants. Property-test the math (`docs/domain-invariants.md`).

## D-010 — Identity and tenancy *(open — week 1)*

The owner key on every row — user, household, organisation — even if sharing ships much later.

## D-032 — The harness asks before a file write through its edit rules alone *(decided 2026-10-07)*

The harness carried a `Write(...)` ask rule beside every `Edit(...)` ask rule, so that creating a gate file asked
like editing one (50f038d). On Claude Code 2.1.293 the `Edit(...)` rule asks before any file-writing tool edits
or creates a file at its path, and a `Write(...)` rule is matched by nothing: alone it asks for nothing, and
each one prints a warning when a project opens (#307, observed in a scratch project with a control). The owner
decided to remove the 42 write rules and the check that required them.

- **Cost, accepted.** On an older Claude Code where only the write rule asked before a file was created, creating
  a gate file no longer prompts. The PR check still counts a created gate file by its path and wants its
  `## Gate changes` line.
- **What holds it.** `scripts/gate-files.test.mjs` pins the list of paths, fails when an edit rule is removed and
  fails when a write rule comes back.

(D-031 is the number an open pull request holds.)

## D-011 — Internationalisation *(open — week 1)*

Plumbing (message keys, `Intl` formatting, locale-aware routes) is cheap on day one and costly
to retrofit. Translations can wait for demand.

## D-012 — Analytics, error tracking and consent *(open — week 1)*

Which tools, where data is stored, and how consent is asked. Events: `docs/product/metrics.md`.

## D-014 — Code health: dead code, duplication, boundaries *(open — week 1)*

Agents duplicate by default and rarely refactor unasked, so cohesion needs something that fires.
Template defaults, installed in M1 and run in CI as `check:*` scripts (W1 fails one no workflow
runs): **knip** (unused files, exports, dependencies) and **jscpd** (duplicated blocks), each
through `ci/ratchet.mjs` so existing debt never blocks work but new debt fails; and
**dependency-cruiser** for boundaries (packages never import apps, features do not reach into
each other's internals, one data layer). Recurring choices go in `docs/conventions.md`.

## D-013 — Deploy and promotion *(open — week 1)*

Build once, promote the same artifact; the deploy runs `pnpm verify` on the exact tree it ships.
