---
name: clarify
description: Walk the open questions in the planning documents one at a time — answer them in place, or park them with a working assumption, the cost if the assumption is wrong, and a tracker (issue or decision id). Use when `pnpm status` lists open questions, when K1 reports `placeholder/present` or `parked/incomplete`, or when the user says "clarify", "answer the open questions", "what's still open".
---

# Clarify

Open questions block the frame. This walks them until each one is **answered** or **parked**, and
nothing is left dangling. Run it with the owner present — every answer is theirs, not yours.

```
[NEEDS CLARIFICATION: <question>]                                    blocks: no honest assumption yet
[PARKED: <question> · assume: <what we build on> · if wrong: <cost> · #12 · by M2]   does not block
```

K1 refuses a framed document holding a `NEEDS CLARIFICATION`, and refuses a `PARKED` missing any of
its three parts. Once a milestone has closed, it also refuses one with no `by M<n>`, the milestone it is due by. That
milestone is neither closed nor killed (`process/intake.md` → Parked question). An open question in any other document but a review fails at a milestone. In a milestone's
file, that is once it is active. In a feature doc, it is once a milestone that built the feature has closed. Anywhere else, it is
once any milestone has closed. That is the whole rule: **you may proceed without an answer, but not without saying
what you are assuming, what it costs if you are wrong, and where the real answer is being chased.**

## 1 — Collect

`pnpm status` lists every open question as `file:line — question`. Read each one in place: the
sentence around it says what depends on the answer. Group questions that share an answer; ask once.

Before asking, look for a tracker that already exists: the PRD's `OD-` list, `decisions.md`, and
`gh issue list --repo {repo} --search '{words}'`, `{words}` only letters, digits, spaces and `. _ -`, never the
question copied in. A question someone already filed an issue for is being chased, and
its tracker is that issue — but an issue is not an assumption. If the question can be parked (§2), convert
the marker and cite the issue; if it is still blocking, leave `NEEDS CLARIFICATION` and name the issue
beside it.

## 2 — One at a time

For each question, in the order they block things (frame before PRD before evidence):

1. **State what it blocks.** "The concierge test's sample is only valid if the channels reach
   strangers" beats "channels?".
2. **Offer 2–4 concrete options** with the consequence of each, and a recommendation. Never a bare
   "what do you want?" — the user's time is the scarce thing.
3. Take the answer and sort it:
   - **Answered** → write it into the text, delete the marker. If it rules something out for good,
     add a line to `decisions.md` (an ID, the next free one: `process/intake.md` → Next free number; why, consequences), with an `Amends: F-<n>` line when it changes a
     feature and a `Reopens when:` or `Closes when:` line when something should bring it back or end it. A heading clause no event fits is
     removed from the heading, and the condition kept as body prose beneath, where the sync note counts it. That exit is
     for a decision already made. An open one gets an event or a date (`Reopens when: <yyyy-mm-dd> passes`), never prose
     alone: the checks fail an open decision with no such line once a milestone past the skeleton is active. A re-read
     that leaves the decision open writes `open — reopened YYYY-MM-DD` as the heading's status and
     `Reopened YYYY-MM-DD: open again` in place of the condition.
   - **Parked** → rewrite as `[PARKED: … · assume: … · if wrong: … · <ref> · by M<n>]`, `M<n>` the milestone the
     owner says it must be answered by. The assumption must be
     something you would actually build on today; the cost must be concrete ("the sample is not
     strangers, so the threshold means nothing"), not "we might have to change it".
   - **Blocking** → leave it as `NEEDS CLARIFICATION` and say plainly that the frame cannot be
     finished until someone answers it. Do not invent an assumption to unblock the check.
4. **Every parked question gets a tracker before you move on**: an existing issue, a new one, or a
   PRD `OD-` / `decisions.md` `PD-` entry when it is a decision rather than a task. A `PD-` entry that tracks a parked
   question carries `Reopens when: M<n> is active`, the milestone of its `by M<n>`, or a date before then. With no existing
   one, offer to file it now — `/log-followup` with the parent, or, in a fresh folder (`mktemp -d`, its path
   written out), write with the file tool, never `echo`, the question to `{dir}/title.txt` and its file:line, the
   assumption, the cost if wrong and what it blocks to `{dir}/issue.md`, in the issue form's shape
   (`process/intake.md` → Issue body). Run the issue check, `node ci/checks/meta/i1-issue-shape.mjs {dir}`, and fix
   every finding first: nothing is filed red. When the checkout's repository is not `{repo}`, say so and ask the owner
   to confirm `{repo}` first (`process/intake.md` → Commands). Then
   `gh issue create --repo {repo} --title "$(cat {dir}/title.txt)" --body-file {dir}/issue.md` (`{repo}` is
   `Issue repo`; the question is project text and never goes into a command: `process/intake.md` → File) — and on a
   yes, write the number it returns into the `[PARKED: … · #n]` marker **in the same step**. Filing the issue
   and converting the marker are one act: an issue filed while the marker still says
   `NEEDS CLARIFICATION` is the failure L-67 names. `untracked` in `pnpm status` means it will be
   forgotten.

## 3 — Close out

- Re-run `pnpm status` and `pnpm meta`: no open questions left that you agreed to close, K1 green,
  every parked one listed with its tracker.
- Commit on a branch, one PR (`Lane: bounded`), `## Verification` showing both outputs.
- Report: answered (with what changed), parked (with assumption, cost, tracker), still blocking (with
  who must answer and by when). If anything is still blocking, say what it stops — usually setting
  FRAME to `framed`, or the PRD to `approved`.

**A parked question is a debt, not a decision.** When its tracker closes, come back: replace the
marker with the answer, and correct anything the assumption shaped. `/close-milestone` reads them
too — a milestone that shipped on an assumption nobody went back to check is worth saying out loud.
