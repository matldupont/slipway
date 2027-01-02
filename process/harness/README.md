# Harness configuration

Agent behaviour the repository cannot enforce, enforced at tool time. **Installed by the owner**, by running
`new-project` (which copies `settings.json` to `.claude/settings.json` and says so; `--no-harness` skips it).
An agent never installs its own hooks or permissions, whatever it is told — and edits to this directory and
to `.claude/settings*.json` are ask-level, so changing them is always the owner's decision.

Both copies are committed, so every change is a reviewable diff. Keep them identical: edit here, then copy.

## Permissions

Destructive git operations are **ask-level**, never allowed silently (L-20):

| rule | the failure it prevents |
|---|---|
| any `git push` | pushes straight to the deploy branch |
| `git stash pop`, `git stash drop` | the stash is shared across worktrees and sessions; a pop applies another session's work and drops its stash |
| `git checkout --`, `git reset --hard` | restoring from HEAD destroys uncommitted work |
| `sync --apply` and `sync --adopt --apply`, in any form (`npx github:…#<ref> sync --apply`, `node …/new-project.mjs sync --adopt --apply`) | the first installs slipway's files and this harness, the second decides which edits D1 excuses; the owner runs both. Each also refuses when `CLAUDECODE` is set |

`git stash list` and `git stash apply <sha>` — the safe halves — stay allowed. A prompt can still be approved
reflexively; protection on `main` backstops the worst case.

**So is what the GitHub CLI can delete for good, or do with its token, beyond this repository** (#279, #303, #302). Each rule matches
the words anywhere in the command, so one behind an environment variable or after `&&` asks too:

| rule | the failure it prevents |
|---|---|
| `gh repo delete` | a session cleaning up after itself deletes a repository; nothing on `main` backstops that |
| `gh api` with `-X` or `--method` and `DELETE` or `delete`, with a space, `=` or nothing between (`-XDELETE`) | the same through the API, and any other delete sent with that method (a branch, a release, a secret) |
| `gh release delete`, `gh release delete-asset` | a deleted release takes its uploaded files with it, and a deleted file is gone from the release; no `git` command brings either back |
| `gh secret delete`, and `gh secret remove`, the manual's other name for it | a secret cannot be read back, so a deleted one is restored only by whoever still holds its value |
| `gh issue delete` | an issue is deleted for good, with its comments; closing one is not |
| `gh run delete` | a workflow run goes with its log, the record a failed check links to |
| `gh auth refresh`, `gh auth login` | either can add permissions to the CLI's token; every session on the machine then uses the wider token, and nothing narrows it afterwards |
| `gh auth token`, `gh auth git-credential`, and `gh auth status` with `--show-token`, `-t` or `-at` | the token is written to the command's output, which stays in the session's transcript |
| `gh auth setup-git` | the CLI becomes git's credential helper for every repository on the machine, so any `git` command there can use the token |
| `gh auth switch` | the active account changes for every session on the machine, which then act as another account |
| `gh auth logout` | the machine is signed out; every session loses access until the owner signs in again |

`gh repo view`, `gh issue list`, `gh release view`, `gh secret set`, `gh pr create`, `gh auth status` with no token flag and a
`gh api` read do not ask; a command that only names the words (a commit message, a pull request title, a later `-t` on the same line) does. These rules are a
prompt, not a boundary: what holds for a delete is a token that lacks the permission; for the token rows nothing holds beyond the prompt. They do not cover a session under
`bypassPermissions` (below); a command worded another way, the method in mixed case (`Delete`) among them; the CLI's
other deleting commands, which #303 left out (an alias, a cache, a codespace, an extension, a gist, a GPG or SSH key, a
label, a project or its fields and items, an autolink, a deploy key, a variable); narrowing a token once it was
widened; or anything set on GitHub's side (repository rules, a fine-grained token).

**Gate configuration is ask-level too.** An agent that cannot make a check pass will weaken the check:
edit the lint config, loosen `tsconfig`, add `continue-on-error`, touch a fixture. Edits to lint, format,
type and test-runner configs, workflows, `ci/**`, this directory and `.claude/settings*.json` ask first,
so changing a gate is always a human decision, and so is creating one: an `Edit(...)` rule asks before any file-writing tool edits or creates a file at its path, observed on Claude Code 2.1.293 (#307), so the harness has no `Write(...)` rules, which that version matches against nothing and warns about. On an older Claude Code where only a `Write(...)` rule asked before a file was created, creating a gate file does not prompt; the PR check still counts the created file by its path and wants its `## Gate changes` line. A PR that touches a gate file also says, in a `## Gate changes` section, whether each file got stricter, stayed the same or loosens. Adding a check is legitimate work — approve it knowingly.
Under `bypassPermissions` nothing asks; required checks on `main` remain the backstop.

**So are the owner-only files** (`process/slipway-rules.md` → Gates, #163): each path that list names has an edit
rule here, which covers a write too, the slipway-only ones included, since a rule for a file a project lacks never fires.
`scripts/skills.test.mjs` fails when a path on the list has no rule. The two files a setting names (the
`Domain invariants doc`, the cold-review file) have no fixed path, so nothing here asks before an edit to one.
The PR check counts both, at the paths the base commit's root `AGENT.md` names (#259), and at the paths it names at the
base branch's tip, read from the merge CI checks out, so a pull request that moves or removes the root `AGENT.md` is
held to them too (#305). A pull request that leaves no root `AGENT.md` is never the repair of a row the check cannot read:
repair the row first. Known limitation: run by hand on a branch, or from a workflow that checks out anything but the
pull request's merge, the check has no merge to read the tip from, so only the base given counts there.

**So are the files an instruction file imports** (F-19, D-061). The reader is `ci/checks/lib/instruction-imports.mjs`.
It reads the `@` words of each `AGENT.md`, `CLAUDE.md` and `CLAUDE.local.md`. The PR check counts each imported file,
read at the base, the head and the commit checked out; in CI that commit is the merge, which holds the base branch's tip.
The Stop hook takes the full path when one changes. An import it cannot read plainly fails closed, in these cases:

- A `..` that leaves the repository, or steps back out of a link or a submodule.
- A link or a non-folder on the path, or a folder the whole word names.
- A path with `*` that reaches anything the tree holds.
- A file it cannot read, or a word longer than 4096 characters.
- More than 500 files, or more work than its limit.

A name outside ASCII is a path like any other, compared in canonical form. The reader counts the forms F-19's grammar
lists, checked against Claude Code 2.1.322. Known limitations: an import by a home (`~/`) or absolute path is not followed, even when it
leads back into the repository. The edit prompts and the base guard count no imported file. The guard skips
a rule that ends in `.md`, `CLAUDE.md` included. A document under another listed folder counts.

**So are the files that change which program a gate command runs, or how pnpm and node start it** (#133), **and the reviews** (#405).
Each is a gate file here and in the PR check:

| path | why it is a gate file |
|---|---|
| `**/node_modules/**` | `pnpm run` puts `node_modules/.bin` first on PATH, installed or not: a committed program there runs in place of the tool a gate command calls, node included. N1 fails when git tracks any file under it, or under a folder that only reads as node_modules (below); CI runs it with the runner's node before pnpm installs or runs anything, since inside `pnpm meta` a tracked `node` would run N1 itself |
| `**/.npmrc` | pnpm reads its settings from it, among them the shell scripts run in and the options node starts with |
| `**/.pnpmfile.cjs` | pnpm runs it as code on every install |
| `**/.vale.ini` | Vale's config for the prose check: it turns a rule off or lowers what counts, and the check still passes, so a change is a gate change |
| `**/pnpm-workspace.yaml` | holds pnpm's settings as well as the package list; the whole file, since any key may change how pnpm runs |
| `**/.envrc` | direnv runs it as shell once trusted, and can set PATH or `NODE_OPTIONS` for every command |
| `**/mise.toml`, `**/.mise.toml`, `**/mise.*.toml`, `**/.mise.*.toml`, `**/.config/mise.toml`, `**/.config/mise.*.toml`, `**/.config/mise/**`, `**/mise/*.toml`, `**/.mise/*.toml` | the names mise reads its settings from; once trusted, each can set PATH, environment variables and tasks |
| `**/docs/reviews/**/*.md` | R1 reads each review against its document; changing one to turn R1 green weakens the gate. The rule names `*.md` because the PR check treats Markdown as a document unless a rule names it by a `.md` pattern; `**/` is zero or more folders, so a review at the folder's top and one in a sub-folder both count |
| `**/package.yaml`, `**/package.json5` | pnpm reads a package's manifest, scripts included, from either as it does from `package.json` |
| a `package.json`'s `scripts`, `packageManager`, `pnpm`, `resolutions`, `engines`, `devEngines`, `bin` and `directories` keys, the keys a gate tool reads its settings from or that change how node loads code (`type`, `imports`, `prettier`, `eslintConfig`, `stylelint`, `jest`, `mocha`, `ava`, `c8`, `nyc`), and a dependency on local code or a runtime (`link:`, `file:`, `workspace:`, a path, `runtime:`) | what a gate command runs, the pnpm and node that run it, pnpm's settings, and a program from the repository in node_modules/.bin (the PR check reads these; the file itself is not ask-level, and a file it cannot parse counts as changed) |

A path that only reads as one of these in canonical form (NFKC, then lower case: `.NPMRC`, `PACKAGE.JSON`, a long-s `node_moduleſ`) is refused outright by N1 and the PR check, as a lookalike: a case-insensitive disk would open it as the gate file, and it cannot be declared in Gate changes.

A review is a gate file only as Markdown with a lower-case `.md`, in a lower-case `docs/reviews/` folder: `docs/Reviews/x.md` and `docs/reviews/x.MD` are lookalikes, refused outright and not declarable in Gate changes, and a file there that is not Markdown is neither asked about nor counted (no check reads one).

Known limitations:

| path | what it can change |
|---|---|
| `.nvmrc` | the node version nvm or fnm switch to locally; CI pins node 24 |
| `.node-version` | the same, for fnm, nodenv and others; CI pins node 24 |
| `.tool-versions` | the node or pnpm version asdf or mise pick locally; CI pins both |
| a file a gate setting points at | a pnpmfile path, a script shell, or node options that load a file: once the owner approves the setting, later edits to that file are not asked about. Nothing sets one today |
| `pnpm-lock.yaml` | not a gate file, since every dependency bump changes it; #138 checks that each entry resolves from the registry with an integrity hash |
| a shell write to an owner-only file, or to a review | `Edit(...)` rules cover the file-writing tools only: `sed -i`, a redirect or `tee` onto `CLAUDE.md` or `.claude/**` does not ask, nor does a `git rm`, `git mv` or `rm` of a review or a write to one. The rule in `process/slipway-rules.md` → Gates still holds for the owner-only files; for a review the PR check counts the changed path, so its Gate changes line is the backstop, and `/work-ticket`'s rule-file check still reads the diff |
| the ask prompt's case | the harness's own rules match case as Claude Code does; on a case-insensitive disk, `NODE_MODULES/` or `Claude.md` may not ask where `node_modules/` or `CLAUDE.md` does. N1 and the PR check still refuse it |
| the canonical form | NFKC and lower case approximate how macOS folds names; a folding it misses matters only on a Mac that runs a branch's code, which #114 and #126 exist to prevent |

## Hooks

### Base guard

Every hook runs through `hooks/base-guard.sh`, loaded from a commit rather than the working tree
(`git cat-file blob <commit>:process/harness/hooks/base-guard.sh`), so a branch cannot change it (#126). The commit
is the session's **pin** (#145): `origin/HEAD`'s commit as the session's first SessionStart found it, written once to
`~/.claude/slipway/sessions/<session id>/base`, outside the repository. Every later hook reads the guard from the
pin and compares against the pin, never the live ref, so moving `origin/HEAD` mid-session never changes the guard or
the pin. It can change which gate files count: when the default branch moves on, below (D-060). A
SessionStart pins only when the session has no pin and its `source` is `startup`, `clear` or `fork`, the three
that come with a new session id; a compaction or a resume never pins. The same SessionStart pins the session's
**tree** (#481) beside it, in `tree`: the top of the folder the session started in when that is a git worktree of the
project (the same git common dir), since Claude Code names the main checkout in `CLAUDE_PROJECT_DIR` there, and the
project folder otherwise. The folder the session started in is the `cwd` of the SessionStart input (#506), never the
hook process's own folder, which the app may start in the main checkout. An input whose `cwd` the guard cannot read
without parsing a string (missing, relative, escaped, or given twice) pins the project folder, and SessionStart says so
in one sentence; in a worktree session that means its hooks check the main checkout. Every hook checks that tree and runs with `CLAUDE_PROJECT_DIR` set to it, wherever the
agent's shell has moved since. The tree is written before the base, so every session this guard pins has one; a
`tree` file that is missing or unreadable, or names a folder that is gone or no longer the project folder or a worktree
top of the project, runs no hook, and the Stop hook blocks once to say so. Git older than 2.31 cannot print an absolute
common dir: there every session pins the project folder. Limit: a
session that moves into a worktree after it starts keeps the tree it started in; a new session or `/clear` pins the
new one. Git is called with `--no-replace-objects`, so a replace ref cannot swap the
pinned guard. The guard runs the working tree's hook only when no gate file counts as changed: every one is the pin's,
or every one matches one commit of the default branch (below). Gate files
are the paths the base's own `Edit(...)` rules list (above), the `allow` and `deny` ones included. A comparison with a later commit adds the paths that
commit's rules list (D-060). The guard skips a rule that ends in `.md` (the owner-only prose and the reviews), the sync
tooling (#163) and a rule that starts with `/` or `~` (`~/.claude/slipway/**`). Documents under another listed folder
count, this file among them. These count too: every `package.json`, everything under a `.claude` folder but its skills
(#173, below), a skill folder that is a plugin (#373, below), `.gitmodules`
and `.gitattributes`, matched ignoring case, documents included, and each gate folder itself (`node_modules`,
`.claude`, `ci`), so a symlink in its place counts: tracked ones through `git diff` against the pin (a tracked
file `.gitignore` ignores included, a submodule by its commit), and untracked ones. A symlink or a submodule link
added, removed or changed at any path counts too, since the folder it stands for may hold gate files no pattern can
name (`.config -> elsewhere` holding `mise/config.toml`; #148). So does a changed or untracked file whose name git has
to quote (non-ASCII, a quote, a control character), since a Mac disk may open `node_moduleſ` as `node_modules`; the
message lists those names apart. File names are only read from git's output, never handed back to git.

Owner-only files and gate code are two lists, and the guard needs only the second. Under `.claude`, gate code is what
runs without being invoked (settings, hooks) plus everything else there by default: agents, commands, `launch.json`
and whatever Claude Code reads from that folder next, at any depth (`apps/web/.claude/`). Only `.claude/skills/**` is
left out, whole: scripts, and a `.claude` folder inside a skill, included. A skill runs when it is invoked, by a person
or by the agent, never from a hook; a branch that changes only a skill keeps its Stop hook. A gate path the
rest of the list names (`package.json`, `.npmrc`, `.claude/settings*.json`) still counts inside a skill.

The exception is a skill folder that is a plugin (#373, D-039). Claude Code loads what a folder with a
`.claude-plugin` entry holds (hooks among it) without anyone invoking the skill, so by the rule above it is gate
code. The folder `.claude/skills/<name>/` counts whole when a `.claude-plugin` entry (a folder with a file in it, a file or a link, at
any depth below it, in any letter case) is in the compared commit, the index or the untracked files: any file added to, changed
in or removed from that folder is a changed gate file, and a yes covers it like any other. The guard reads no
manifest; the name alone decides.

When any differs, that hook does not run: the Stop hook blocks once to say so and name the files, SessionStart says
so, and the advisory hooks stay quiet. Otherwise a branch's hook scripts, `ci/verify.mjs` and package scripts would
run on every command and every turn end, before the owner had been asked about them. The branch's other code and
tests still run, in the Stop hook's `verify:fast`, while no gate file differs.

**When the default branch moves on** (#728, #734, D-060). The guard compares the gate files with up to three commits:

1. the pin;
2. the newest commit on the default branch's own line that the checkout contains. That line is the first parents of the
   commit the local `origin/HEAD` names;
3. the commit the local `origin/HEAD` names.

The hooks run when every gate file matches one of them. So a worker that fetches or merges the default branch keeps its
hooks. Each comparison stands alone, so a mix of two commits' gate files is never believed. The second and third run
only when the one before found a difference. They count the pin's gate paths and the compared commit's own. An untracked
gate file always counts.

The guard believes the second and third only when the pin is their ancestor. The remote's address must also be the one
SessionStart pinned beside the base, as `git ls-remote --get-url origin` gives it. It is kept as a hash, in `url`, so a
token in the address is never copied. Neither check makes a network call. Git is told not to read a replace ref, a graft
file or the commit-graph file, each of which can give a commit other parents. Some states leave only the pin: no
`origin/HEAD`, a commit the pin does not lead to, another address, or a condition git cannot answer. So does a session
that pinned no address, one started before its project's guard kept one.

A block names the second commit and the files that differ from it, or the pin when there is no second. `trust gates`
records those same files. A yes covers its files by name and content, beside whichever of the three commits the other
gate files match. It covers them together. When only some of them land and the merge brings another gate-file change, a
new yes is needed. The block never says that a merge ends the hold: a rename, an ignore rule or a submodule can keep it.
`scripts/harness-merge.test.mjs` holds each case.

**The yes** (#145). Only the owner's own message turns the hooks back on for changed gate files: a message that is
the phrase `trust gates` and nothing else (any case, spaces around it ignored). The UserPromptSubmit hook runs the
pinned guard as `trust-gates`, which runs no working-tree script. It writes the fingerprint of the changed gate
files to `~/.claude/slipway/sessions/<session id>/yes` and tells the owner which files it covers. The fingerprint
is the pin, then each changed gate file's name, kind (file, executable, deleted) and content hash; file names are
read as paths on disk and hashed by git as paths, never as pathspecs or options. While the checkout's fingerprint
is the recorded one, every hook runs again in that session. A later change to a gate file, a new session or
another session can need a new yes. No hook, script or flag writes the record but that path, and it refuses a
subagent's prompt, another event, and a message that only contains the phrase (a pasted issue, a relayed message).
A yes never covers a name git has to quote, a symlink, a submodule link, or a folder where a gate file goes: none
has content a hash can pin, so those keep the hooks off until they are merged, and after the owner's yes the agent
runs `pnpm verify:fast` itself.

**A prompt the session arranges cannot carry the phrase** (#222). A prompt a session schedules for itself reaches
UserPromptSubmit exactly as a typed one does (#213), and nothing in that hook's input tells them apart. So the tool
call that would arrange it is refused before it runs: a PreToolUse command in `settings.json` answers
`permissionDecision: deny`, a hook decision, which holds in every permission mode, when any string value in the
call's input is the phrase alone. It takes everything the yes takes (any case, spaces and line ends around it), and
what a tool might turn into that before the prompt reaches the hook: `/loop`, an interval of the form `5m` (digits,
then `s`, `m`, `h` or `d`), or both, in front; padding the yes does not trim but a tool may (any byte outside
printable ASCII, such as a no-break space or a BOM, and an escaped control character). The value is a real JSON
string of the call: a string that itself holds JSON is not read (below). An interval in other words (`every 5 minutes`) is not stripped:
the scheduling call it leads to is refused instead. A value that only mentions the phrase is allowed; a value that is the phrase alone is refused on any tool, a search
included. Only the refusal of the three typing tool families says to use Grep or Bash (#224): on any other tool the hint would read as a suggestion to go searching, and `ARRANGERS` marks the rows
that carry it with `hint`. Input the command cannot read is refused: empty, not a PreToolUse call, a failing `grep`, or one that spells a printable ASCII character as a `\u00XX` escape, which no serialiser writes and which could spell the phrase unseen (a backslash-u in the text itself arrives with its backslash escaped, and is allowed). The command is
`tr`, `grep` and `printf` on its input: it loads no guard and reads no pin, so it runs in a session with no pin too,
which could otherwise hand the phrase to one that has.

It covers every tool but seven (#835). Its matcher is `^(?!(?:Bash|Read|Edit|Write|NotebookEdit|Grep|Glob)$).*`: Claude
Code reads a matcher with any character beyond letters, digits, `_`, `-`, spaces, `,` and `|` as an unanchored
JavaScript regular expression ([hooks reference](https://code.claude.com/docs/en/hooks), "Matcher patterns"). So a tool
the app renames or adds, built in or on any MCP server, plugin servers included, is covered with no change here, by the
whole-value rule. A new tool that runs a command, and that no ask rule reads, needs the phrase-anywhere test that
`run_in_terminal` has (below). The `.*` keeps the same tools covered if the app ever compares a matcher with the whole
name. The seven it leaves out:

| tool | why it is left out |
|---|---|
| `Bash` | the `Bash(*trust gates*)` ask rule below asks before a command that carries the phrase |
| `Edit`, `Write`, `NotebookEdit` | they write files; a prompt a tool later takes from a file is the known limitation below |
| `Grep` | searching for the phrase is ordinary work, and the typing-tool refusals point to it |
| `Read`, `Glob` | cost only: they take a path or a pattern, and the check need not run on each read |

Two tool families get more than the rule above:

| tool | what it could arrange |
|---|---|
| `mcp__computer-use__*`, `mcp__claude-in-chrome__*`, `mcp__Claude_Browser__*`, `mcp__remote-devices__*` (the same on a linked computer) | text typed, or a field set, in the app or a page that holds a session. Their refusal also says to search with Grep or Bash. This hint keys on the exact server names, so a renamed server keeps the refusal and loses the hint |
| `run_in_terminal`, under any MCP server key | a command in the owner's terminal that starts a session. No ask rule can read an MCP tool's input, so here the phrase anywhere in the command is refused, as `Bash(*trust gates*)` asks; the refusal says to run an ordinary command that only names it (a search) with Bash |

The check runs on almost every tool call. Run 100 times through `/bin/sh`, it took 16 ms a call on a quiet Mac and
49 ms on the same Mac under load (2026-12-22). On a machine whose `grep` or `tr` is broken it refuses every tool but
the seven, as it refuses any input it cannot read.

**Known limitation.** The rule reads the strings of a tool call's own input. It does not see a prompt a tool takes from
code or from a file, and it does not see text a session puts in front of the owner for the owner to send.

Tools the refusal is checked against are `ARRANGERS` in `scripts/harness-fixture.mjs`, and the
seven left out are `EXCLUDED` there. `scripts/harness-yes.test.mjs` matches the matcher as the docs do, fails if the
seven change, runs the command as `settings.json` holds it on each arranger, and uses one list of prompts shared with
the yes. A tool that takes its prompt inside a string it parses (JSON in a string) is a remaining limit (the table below):
no tool in `ARRANGERS` does, by its input schema. `RemoteTrigger`'s body and the batch tools' actions are objects, which the rule
reads into.

With no pin (no `origin/HEAD` when the session started, none holding `base-guard.sh` (#154), a session that began
before this guard was installed, a pin that is not a commit id, or no session id), no hook runs: the Stop hook blocks
once, telling the agent to run `pnpm verify:fast` itself and report the result, but for the one state D-034 lets end (the
table below); SessionStart says why, and the advisory hooks stay quiet. A new session pins again;
`git remote set-head origin --auto` fixes a missing `origin/HEAD`, and `new-project` sets it. With no gate paths read, no hook runs and the Stop and SessionStart hooks say why.

When git cannot list the gate files, or runs past the limit of processor time the guard sets on each such call, the
session is held (#894). No hook runs, the Stop hook blocks once a stop, and no yes is recorded. The Stop and SessionStart
hooks say why to the agent and to the owner. The hooks run again at the next stop once git answers. A required filter whose tool
is not on the hook's `PATH` (git-lfs, often) holds the session this way once a file it filters is edited: put the tool on
that `PATH`.
`scripts/harness-gate-rules.test.mjs` holds the limit and the git failure.

The harness asks before the agent reaches the pin or the record:

| rule | what it asks before |
|---|---|
| `Edit(~/.claude/slipway/**)` | an edit or a write to a session's pin or yes |
| `Bash(*.claude/slipway*)` | a command that names that folder |
| `Bash(*base-guard*)` | a command that runs the guard by hand, with input of the agent's making |
| `Bash(*trust gates*)` | a command that carries the phrase, such as a headless session started with it as its prompt |
| `Bash(git remote set-head:*)`, `Bash(git update-ref:*)`, `Bash(git replace:*)`, `Bash(*refs/remotes/origin*)`, `Bash(*remotes/origin*)` | moving `origin/HEAD` before a later session pins it, before a session with no pin stops (D-034), or before a pinned session's next stop believes it (D-060) |

Known limitations:

| case | what happens |
|---|---|
| a session started on the branch | Claude Code loaded that checkout's `.claude/settings.json` and ran its SessionStart hook before any guard: start sessions on the default branch, and check someone else's checkout with #114's `--check-checkout` first. `/work-ticket` stops when its session started on a branch that changes `.claude/settings*.json` |
| a checkout mid-session | Claude Code reloads `.claude/settings.json` when it changes on disk, so checking out a branch that changes it swaps the hooks, guard included. `/work-ticket` asks before it checks out such a branch; a checkout you make by hand is yours |
| the agent's shell and the record | the pin, the tree (#481), the address (D-060) and the yes are plain files, and the guard's UserPromptSubmit path is a command: an agent with a shell can write any of them, run the guard with input of its own making, or start a headless session on its own session id with the phrase as the prompt (Claude Code runs UserPromptSubmit for it, checked on 2.1.283). Each asks first (the rules above), but a reworded shell command still gets through, and a permission mode that approves by itself approves these too. Nothing in a hook's environment tells it from the agent's shell |
| a prompt the owner did not type | Claude Code does not mark where a prompt came from. A `/loop` fire reaches UserPromptSubmit as if typed (same session id, no `agent_id`; 2.1.287, #213), so the harness refuses the tool call that would arrange the phrase (#222, above); a wakeup or a cron job was not tried, and both are refused the same way. A subagent's own prompt did not reach UserPromptSubmit at all in a live session (2.1.287, #213), so its `agent_id` refusal never ran; what did reach it were the harness's `<agent-message>` and `<task-notification>` relays, wrapped and with no `agent_id` (seen on one relay each), so not the phrase alone, like a message relayed from another session. What remains: one of the seven tools the matcher leaves out, and a prompt a tool takes from code or a file (the known limitation above); a new tool that runs a command and that no ask rule reads, which gets only the whole-value rule; the phrase typed key by key, or put in a field by a script that holds it inside a longer string; a tool that parses a JSON string it was given (none in `ARRANGERS` does, by its schema); and input forged from a shell (the row above). A scratch session (2.1.322, #835) saw the matcher fire on an MCP tool, on built-ins and on `Agent`, and not on `Read`; what each tool trims from a prompt before it enqueues it is not documented and was not checked in a live session |
| what the refusal rests on | the refusal is a command in `.claude/settings.json`, so it is as trusted as the settings file the session started with, like the lines that load the guard. A session started in a checkout whose settings differ does not have it: #114's `--check-checkout` and starting sessions on the default branch are what cover that, and nothing here does |
| a session with no pin and nothing changed (#262, D-034) | the Stop hook lets the turn end, and says nothing, when the session id is usable, no pin can be found for it, the checkout has no change and `HEAD` is the commit `origin/HEAD` names: there is nothing in the checkout to verify, and CI ran the gate on the default branch's code. No change means none tracked, staged or untracked, and none in a submodule one level down, read by one `git status` that names four settings it will not inherit (untracked files listed, submodules compared, no file monitor, no replace ref); the remote head is read from the ref, with no network call. Everything else blocks as before: a pin that is there and cannot be used, a session id that is unset or malformed, git not answering, and a checkout with nothing changed that is behind `origin/HEAD`. That last one holds only commits the default branch has, but the test is one comparison with no walk through history, and the block names the remedy, `git pull --ff-only`. The Stop hook cannot tell why there is no pin, so this reaches every session with none: one older than the guard, a compaction or a resume, a base with no guard yet (#154). Limits: only this checkout is read, as for a pinned session's Stop hook, so work on another branch, in a stash or in another worktree is not seen, and a session with no pin that runs in a worktree is judged on the main checkout, which `CLAUDE_PROJECT_DIR` names, not on its own tree (#481 pins the tree only with the base); any other local git setting that empties a status hides a change (`core.worktree`, `core.fileMode`, a filter, an ignore rule, an index flag), and so does a submodule's own setting, which still applies inside that submodule, so it can hide a change there or in one inside it; a pin folder that cannot be read counts as no pin (the agent's shell and the record, above); and this compares with the live `origin/HEAD`, so for a session with no pin one the agent moved counts at its next stop, not only for a later session (the ask rules above). `scripts/harness-no-pin.test.mjs` holds each case |
| a base moved before the pin | a session pins whatever `origin/HEAD` is when it starts: an agent that moved it in an earlier session, or in this conversation before a `/clear` or a fork gave it a new session id (the ask rules above), is trusted by the next one |
| a change that is markdown only (#729, D-059) | the Stop hook runs `pnpm meta` and `pnpm check:prose`, not the test suites. Limits: a test can read a markdown file outside every workspace package, such as a root `docs/` page an app imports by path. That test does not run at a stop, so CI's `verify` is the first to see it. Markdown inside a package, by its path or its real path, always takes the full path. The prose check reads the held set and the committed diff, so an uncommitted edit outside the held set is prose-checked once it is committed. The paths are read from the merge-base of the pin and `HEAD` with `git diff` and `git ls-files`. So the local settings that empty a `git status` (an ignore rule, an index flag, `core.worktree`) hide a change from it too. A tree green on this path is cached under its own key, so it never counts as a `verify:fast` green. A local change inside `.git` can keep a change out of what this path reads, as it can already mark a tree green. A checkout alone brings none, and CI's `verify` gates what is committed. A file an instruction file imports takes the full path, as do the instruction files themselves (F-19, D-061). |
| a session at its base with nothing changed (#699, D-058) | the Stop hook refreshes `STATE.md` and ends the turn, with no install check, cache or gate. `HEAD` must be the pinned commit, no gate file may differ, and `git status` must report nothing. The comparison is with the pin, so moving a ref during the session changes nothing. Limits, accepted by the owner: the exit believes `git status`, so a gitignored file, a local git setting, an ignore rule or an index flag can keep a change out of it. Work in a stash or on another branch is not in the tree, so neither this exit nor the gate reads it. CI still gates everything that is committed |
| a pin gone stale | the pin is the session's, so after a merge and a fetch the session still compares against the old base first. It then compares with the newest default-branch commit the checkout contains, and with the one `origin/HEAD` names (D-060). The hooks stop unless every gate file matches one of the three, or a yes covers what differs from it. The message then says to send the phrase, and that a new session pins the new base once the files are merged. A session that started before its project's guard kept an address pinned none. Its hooks stop on any merged gate file |
| commits on the default branch's line (#734, D-060) | the guard believes every commit on the default branch's own line from the pin onward (the first parents of the commit `origin/HEAD` names), not only the commits the branch stood at. When one update adds several commits to that line (a rebase merge, a fast-forward merge, a direct push of several commits), the commits in between are believed too, and CI may never have run on one of them. A merge commit or a squash merge adds one commit, so a project that lands every pull request that way has none. A session is believed at the newest such commit its checkout contains. A gate-file change the default branch later took back stays believed until the session merges the default branch, as the pin's copy always has. When someone runs `git pull` on the default branch and pushes the merge it makes, the commits the branch stood at before can leave that line. A fetch can then hold a checkout at one of them, until it merges the default branch. Commits dated earlier than the default-branch commits they build on can do the same |
| a moved `origin/HEAD` (D-060) | the guard believes the local ref, with no network call. An agent can move `origin/HEAD` to a commit of its own that the pin leads to, past the ask rules above. The gate files that match it are then believed at its next stop. Until this change, only a later session trusted a moved ref. Changing the remote's address ends the relief. A fetch from another address into the ref is a ref move like any other. The guard itself still loads from the pin. More widely, anyone who can write inside `.git` can change what the guard reads, its own code included. The owner accepted that limit on 2027-01-01 (D-060). The Stop hook reads the same folder, so the same holds for what it compares (#894) |
| the limit on git's time (#894) | the limit is on each git call that reads ignore or attributes rules, not on their sum. A shell that refuses a limit of processor time runs the call without one. The Stop command's own `git status`, for a session with no pin, has none. A `git diff` ended by the limit can leave `index.lock` in the repository, and git then refuses to add or commit. Once the cause is fixed and no git is running there, delete that file |
| the gate paths a yes is checked with (#894) | while a yes stands, the session's gate files are listed with the gate paths it began with. A file on a path added since may not count until a new session pins it |
| a rule the guard cannot read (#894) | the guard reads the settings as text, and the PR check parses them as JSON. A rule only a JSON parser can read is skipped by the guard, with no message. Neither of the two matches a file to a rule whose path starts with `/` or `~`, so write a gate path without them. The guard counts any string in the settings that is an edit rule, whichever list or field holds it |
| what a yes cannot cover | a quoted name, a symlink, a submodule link, a folder or a nested repository where a gate file goes: the hooks stay off for that checkout until merged |
| the session folders | `~/.claude/slipway/sessions/` gains one small folder per session and nothing removes them |
| the session id | the guard reads it from `CLAUDE_CODE_SESSION_ID`, which Claude Code sets for hook commands (checked on 2.1.283); a version that does not set it runs no hook, and the Stop and SessionStart hooks say so. The id survives a manual `/compact` (a live session kept it, 2.1.287, #213), so a long session keeps its pin; an automatic compaction was not tried |
| `.gitignore` and local index flags | an untracked file is seen as git sees it, through the working tree's ignore rules; `skip-worktree` and `assume-unchanged` hide a tracked file's edit. A checkout alone brings neither an untracked file nor a flag |
| a plugin folder the branch changed | the guard reports it at the next hook, and cannot stop it: Claude Code loads a plugin folder's code itself, and reads it again when it changes, before any hook runs and with no prompt once the workspace is trusted. So the Stop and SessionStart hooks name the changed folder after its code may have run. For someone else's checkout the defence is the pre-launch check (`--check-checkout`, #114), run before a session is opened there. A `.claude-plugin` entry the ignore rules hide is not seen while it is untracked (the `.gitignore` row above), and neither is an empty `.claude-plugin` folder, since git lists files and not folders: a checkout alone brings neither, a command run in the session can make one |
| a plugin outside the skills tree | a plugin installed for the user or from a marketplace lives outside the repository: a pull request cannot add or change one, and nothing here reads it. What a plugin folder in the repository reaches outside itself is not counted either: a script elsewhere in the project that one of its hook commands names, unless that script is a gate file already, and a bundle it names by address. From Claude Code's documentation, not tried here |
| a skill the branch changed | `.claude/skills/**` with no `.claude-plugin` entry does not stop the hooks, yet a skill can carry inline shell or frontmatter hooks that run once it is invoked. It stays owner-only: the harness asks before an edit to it, and the PR check wants a `## Gate changes` line for it, so the change is seen at the pull request, not at the Stop hook. An untracked link below `.claude/skills/` is skill content, and a skill folder that is its own untracked git repository is not looked into (as any such folder); a checkout alone brings neither |
| a symlink | a tracked symlink, or a submodule link, counts wherever it changes, and a gate folder counts when a link takes its place, tracked or untracked unless the ignore rules hide it (`node_modules` without a trailing slash ignores a link too). A link the pin already has is judged by the link, not by what its target holds now; an untracked link outside the gate folders does not count, since git reports no mode for an untracked file. A checkout alone brings no untracked link |
| a submodule at another path | a submodule's commit and its own changes count at any path, but the guard never looks inside one: a file its own `.gitignore` ignores, or a file written into a submodule folder that is not checked out as a repository, is not seen |
| a checkout while a hook runs | the guard checks, then the hook runs; a checkout in between (a background agent) changes what the hook reads |
| case folding | `icase` catches `.NPMRC`, and a quoted name counts as a gate file; other foldings of plain ASCII names are the canonical-form limitation above |
| a stale `origin/HEAD` | a gate file merged since the last fetch counts as changed until the session fetches. After a fetch, a checkout whose gate files all match the newest default-branch commit it contains, or the one `origin/HEAD` names, keeps its hooks (D-060) |
| taking this change in a sync | until the sync's pull request merges, `origin/HEAD` holds no `base-guard.sh`, or one that pins nothing, so a session with the new `.claude/settings.json` runs no hook: SessionStart says so, and the Stop hook blocks once, telling the agent to run `pnpm verify:fast` itself (#154). A session open across the merge has no pin either: start a new one. The refusal (#222) needs no pin: it is active from the next session after the settings are installed |

### Where the PR check differs

The PR check (`ci/checks/lib/gate-files.mjs`, read by P1) counts every path the guard counts, `.gitmodules` and
`.gitattributes` included (#174), except the rows below. `scripts/gate-files.test.mjs` pins each row, and fails when
the guard's list of extra paths gains one the check neither counts nor excepts here, or its `.claude` list changes. The check also counts what the guard leaves
out: owner-only prose, reviews (Markdown, so the guard's rule skips them), `dev/ownership.yaml`, `scripts/new-project.mjs` and `.claude/skills/**`, of which the guard
counts only a folder that is a plugin (#373).

| the guard counts | why the PR check does not |
|---|---|
| every `package.json` | the check counts one only when a key it lists differs (the table above): what a gate command runs, and the settings a gate tool keeps there. A line for every other edit, a registry dependency bump among them, would be noise; the guard cannot parse JSON from `sh`, so it takes the whole file. The list is a list: a tool that reads its settings from a key not on it is not seen, and that key is added when the tool is |
| a markdown file under a gate folder | a document cannot change what a gate checks (`ci/README.md`, a `.md` fixture body); an owner-only one, or one under `.claude/`, is still counted. The guard has no cheap way to tell them apart |
| a plain file at a gate folder's name | a file named `ci` or `node_modules` holds no gate file and nothing runs it. A link there is counted as a link |
| a quoted name outside every gate path | the guard counts any name git has to quote, since a Mac disk may open it as a gate path. The check reads names unquoted: one inside a gate path is counted like any other, one that reads as a gate path in canonical form is refused as a lookalike, and the rest (`docs/café.md`) touch no gate as far as the canonical form models the disk (the canonical-form limitation above) |
| an untracked file | a pull request carries only committed files |

Known limitation: the harness has no ask rule for `.gitmodules` or `.gitattributes`, so an edit to either does not
prompt; the guard and the PR check still count it.

### Blocking and state

| hook | event | does |
|---|---|---|
| `hooks/session-state.sh` | SessionStart | injects `node ci/status.mjs` — where the project is on the slipway path and the next step — before the agent reads anything else, and writes the same text to the gitignored `STATE.md` (#374); a folder it cannot write to does not stop it |
| `hooks/stop-verify.sh` | Stop | first rewrites `STATE.md` with `node ci/status.mjs --refresh`, red or green, printing nothing and never failing (#374). A session at its pinned base with nothing changed then ends its turn (#699). The hold, the install check and the gate apply to every other session that has a pin. A gate file that counts as changed holds the hook: the first stop of a turn is blocked and nothing runs, unless the owner has trusted the file. A package with dependencies and no `node_modules` (a fresh worktree) blocks with `pnpm install --frozen-lockfile` as the reason, before any cache check, and never counts as green. A change that is plain markdown runs `pnpm meta` and `pnpm check:prose` in place of `pnpm verify:fast` (#729, D-059). Plain markdown means every path changed since the pinned base is a regular `.md` file outside every workspace package. None may be a gate or owner-only path, read as one, or be a file an instruction file imports (D-061). The paths run from the merge-base to the working tree, untracked files too. With no pin, no merge-base, unreadable rules, no `vale` or no such script, it runs `verify:fast`. When `vale` or a script is missing it says the prose check did not run. Any other change runs `pnpm verify:fast`; while red, it blocks the first stop of a turn. A second stop ends the turn red, with the agent asked to say what is failing. Quiet before an app exists; skips a tree it already verified green. |

The Stop hook is the only blocking hook. It answers the most documented agent failure — declaring work
done that was never run — with the one thing that blocks a stop. `verify:fast` is `verify`
without `build`; CI always runs the full set. Both need node, found by `hooks/find-node.sh`, which adds
the usual install locations because `/bin/sh` has no PATH of yours; when node is still missing each hook
says so rather than exiting silently (L-34).

### Advisory

Three advisory `PreToolUse` hooks on Bash. Each injects a reminder at the moment of the mistake and never
blocks. Each answers a failure that costs real time, and each triggers on a command shape a script can
recognise:

| hook | fires on | reminds |
|---|---|---|
| `hooks/intake-reminder.sh` | `gh issue create` | route issues through the forms; I1 labels free-prose issues `needs-shape` |
| `hooks/lessons-first.sh` | running a `*.test.*` or `*.spec.*` file | search `process/lessons/` for that filename before forming a hypothesis (L-32) |
| `hooks/absence-search.sh` | `grep`/`rg` piped to `head`, or `grep -m` | a truncated search supports presence only, never absence (L-05) |

**Deliberately no more than three, and none load-bearing.** Advisory means ignorable.

The advisory hooks are POSIX `sh` using only `cat`, `grep` and `printf`, and are called through
`"$CLAUDE_PROJECT_DIR"`, an absolute path, by the base guard. Hooks run under `/bin/sh`, which reads none of your shell
configuration. A hook that depends on a PATH `/bin/sh` does not have fails on every session, and nobody
notices: a hook that runs cleanly with no output leaves no record, so it looks exactly like one that never
ran (L-34).

## Test

How to run each hook once with a sample input, and what it must print: `process/harness/TESTING.md`.
