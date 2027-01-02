#!/bin/sh
# Hook guard (#126, #145). Every hook in settings.json runs this file as the session's pinned commit holds it, never
# the working tree's copy and never the live origin/HEAD, so neither a branch nor a moved ref can change it:
#   sh -c "$(git -C "$CLAUDE_PROJECT_DIR" --no-replace-objects cat-file blob <pin>:process/harness/hooks/base-guard.sh)" base-guard <hook>
# The pin (#145) is origin/HEAD's commit as the session's first SessionStart found it, kept outside the repository in
# ~/.claude/slipway/sessions/<session id>/base. It is written once, never on a compaction or a resume, and a session
# with none runs no hook. No command writes it, or the `tree` and `url` files beside it (below), but this file's
# SessionStart path.
# It runs the working tree's <hook> only when no gate file counts as changed, or the owner's own message has said yes
# to exactly these gate files. Otherwise that hook does not run: the Stop hook blocks once to say so, SessionStart says
# so, the advisory hooks stay quiet. The gate files are compared with up to three commits, each alone: the pin, the
# newest commit of the default branch the checkout contains, and the one the local origin/HEAD names. All of them must
# match one, or the yes cover what differs from it (D-060, #728, #734, below). The last two are believed only when the
# pin leads to them and `git ls-remote --get-url origin` hashes to the pinned `url`.
# Gate files: the base's own edit globs (settings.json, #133; any list they stand in) but not its owner-only prose, reviews and sync
# tooling, nor a rule that starts with / or ~. These count too: every package.json, everything under a .claude folder
# but its skills (#173), a skill folder that is a plugin (#373), .gitmodules and .gitattributes, matched ignoring case,
# and each gate folder itself (`node_modules`, `.claude`), so a link in its place counts (#148). A comparison with a
# later commit adds that commit's own globs (D-060).
# A changed or untracked name git has to quote (non-ASCII, a quote, a control character) counts too: a Mac disk
# may open `node_moduleſ` as `node_modules`. So does a symlink or a submodule link added, removed or changed at
# any path: the folder it stands for may hold gate files no pattern can name.
# File names are only ever read from git's output, never passed back to git as pathspecs.
# The yes (#145): run as `trust-gates` from UserPromptSubmit (no working-tree script), and only when the owner's whole
# message is `trust gates`, this writes the session's `yes`: the fingerprint of the pinned commit and each changed gate
# file's name, kind and content hash. The hooks run while it matches. A quoted name, a link or a folder where a gate
# file goes is never covered.
# A prompt the session arranges for itself reaches UserPromptSubmit as a typed one does (#213), and nothing here can
# tell them apart. So the refusal is not in this file (#222): a PreToolUse command in settings.json, which needs no
# pin, denies a scheduling, messaging, terminal or typing tool call that carries the phrase as a whole value.
# The session's tree (#481): in a worktree session CLAUDE_PROJECT_DIR names the main checkout, so SessionStart also
# pins in `tree` the top of the folder it started in (the input's `cwd`, #506, never the hook's own folder) when that is
# a worktree of the same repository, else the project folder, and says so when `cwd` cannot be read without parsing a
# string. Every hook runs with CLAUDE_PROJECT_DIR set to that tree. It is written before the base. A `tree` file that is
# missing, unreadable, or no longer the project folder or a worktree top of this repository runs no hook.
# POSIX sh with git, sed, grep, awk, sort, head, tr, cat, rm, mkdir and printf: hooks run under /bin/sh without your PATH (L-34).

set -f # the globs below are git's, never the shell's
hook=$1
p=${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}
d=$p
# Git is told not to read a replace ref, a graft file (the one named here cannot exist) or the commit-graph file, each
# of which can give a commit other parents. Whoever can write inside .git has other ways, and can change what the guard
# reads, its own code included (D-060).
x= # `exec` in the subshell below, so the limit adds no process
g() { GIT_GRAFT_FILE=/dev/null/none $x git -C "$d" --no-replace-objects -c core.commitGraph=false -c core.quotepath=on "$@"; }
# git matches ignore and attribute rules in its `diff`, `ls-files -o` and `status`, and some rules take it practically
# without end (#894). Those calls go through this, which ends one that used `cpu` seconds of processor time. The limit is
# the subshell's: the hook this file runs, and the gate under it, have none.
cpu=10
lim() { (ulimit -t "$cpu" 2>/dev/null; x=exec; g "$@"); }
# The remote's address as a hash (D-060), so a token in it is never copied out of .git/config; empty with no remote.
addr() { a=$(g config --get remote.origin.url >/dev/null && g ls-remote --get-url origin 2>/dev/null) && printf '%s' "$a" | g hash-object --no-filters --stdin; }
# A folder's top and its repository's common dir, as absolute paths git has resolved; empty when git cannot say. A git
# older than 2.31 prints `--path-format=absolute` back instead of refusing it: only one absolute line is a common dir.
top() { git -C "$1" --no-replace-objects rev-parse --show-toplevel 2>/dev/null; }
common() {
  c=$(git -C "$1" --no-replace-objects rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || return 0
  case "$c" in *"$nl"*) ;; /*) printf '%s\n' "$c" ;; esac
}
nl='
'

# Broken state: the Stop and SessionStart hooks say so where the owner sees it; the advisory hooks stay quiet.
fail() {
  case "$hook" in
    stop-verify.sh|session-state.sh) printf '{"systemMessage":"base-guard: %s, so no hook ran."}\n' "$1" ;;
    trust-gates) printf '{"systemMessage":"base-guard: %s, so no yes was recorded."}\n' "$1" ;;
  esac
  exit 0
}

input= flat= note=
# The hook's input, read without parsing a string. A quote inside a JSON string is always \", so `"<name>":` after `{`
# or `,` is a real member, at any depth; `once` holds when there is exactly one. So a second one, nested in another
# object, makes the member unreadable; a lone nested one is taken, and the SessionStart pin still checks its folder.
m() { printf '%s' "$flat" | LC_ALL=C grep -Eq$2 "$1"; }
once() { [ "$(printf '%s' "$flat" | LC_ALL=C grep -Eo "(^|[{,])[[:space:]]*\"$1\"[[:space:]]*:" | sed -n '$=')" = 1 ]; }
case "$hook" in
  stop-verify.sh|intake-reminder.sh|lessons-first.sh|absence-search.sh) ;;
  session-state.sh) input=$(cat); flat=$(printf '%s' "$input" | tr -d '\n\r') ;;
  trust-gates)
    # The owner's message, and nothing else, says yes: `"prompt":`'s whole value must be the phrase. Each of the two
    # members is there once. Checked before any git work; anything else (another event, a subagent, a longer message,
    # pasted or relayed text) ends here.
    input=$(tr -d '\n\r'); flat=$input
    once hook_event_name && once prompt || exit 0
    m '(^|[{,])[[:space:]]*"hook_event_name"[[:space:]]*:[[:space:]]*"UserPromptSubmit"[[:space:]]*([,}]|$)' || exit 0
    m '(^|[{,])[[:space:]]*"agent_id"[[:space:]]*:' && exit 0
    m '(^|[{,])[[:space:]]*"prompt"[[:space:]]*:[[:space:]]*"(\\[nrt]| )*trust gates(\\[nrt]| )*"[[:space:]]*([,}]|$)' i || exit 0 ;;
  *) hook=stop-verify.sh; fail 'unknown hook' ;;
esac

# The session's pin. The id is Claude Code's own, from the hook's environment; one that could leave the folder is none.
sid=$CLAUDE_CODE_SESSION_ID
case "$sid" in ''|*[!A-Za-z0-9_-]*) sid= ;; esac
[ "${#sid}" -le 64 ] || sid=
[ -n "$sid" ] && [ -n "$HOME" ] || fail 'no session id (CLAUDE_CODE_SESSION_ID) or no HOME'
state=$HOME/.claude/slipway/sessions/$sid
if [ "$hook" = session-state.sh ] && [ ! -e "$state/base" ] && [ ! -L "$state/base" ]; then
  # Only a session with a new id pins (startup, /clear, a fork): a compaction or a resume keeps its id, and is one
  # the agent may have acted in, or can start.
  case "$input" in
    *'"source":"startup"'*|*'"source": "startup"'*|*'"source":"clear"'*|*'"source": "clear"'*|*'"source":"fork"'*|*'"source": "fork"'*)
      base=$(g rev-parse -q --verify 'refs/remotes/origin/HEAD^{commit}') || fail 'no origin/HEAD (git remote set-head origin --auto)'
      # The tree first: a session whose tree could not be written gets no base, so runs no hook. The folder is the
      # input's `cwd` (#506): one member, absolute, with no `\` or `"`. Any other input pins the project folder and says
      # so; a folder in no worktree of this repository pins it silently, as a session outside the project does.
      cwd=
      once cwd && m '(^|[{,])[[:space:]]*"cwd"[[:space:]]*:[[:space:]]*"[^"\\]*"[[:space:]]*([,}]|$)' &&
        cwd=$(printf '%s' "$flat" | LC_ALL=C sed -nE 's/^(.*[{,])?[[:space:]]*"cwd"[[:space:]]*:[[:space:]]*"([^"\\]*)"[[:space:]]*([,}].*)?$/\2/p')
      case "$cwd" in /*) ;; *) cwd= note="base-guard: this session's folder could not be read from its SessionStart input, so its hooks check the project folder, which in a worktree session is the main checkout." ;; esac
      t= pc=$(common "$p")
      [ -n "$cwd" ] && [ -n "$pc" ] && t=$(top "$cwd") && [ "$(common "$t")" = "$pc" ] || t=$(top "$p")
      case "$t" in /*) ;; *) fail 'the folder this session started in could not be pinned' ;; esac
      case "$t" in *"$nl"*) fail 'the folder this session started in could not be pinned' ;; esac
      (umask 077 && mkdir -p "$state" && set -C && printf '%s\n' "$t" >"$state/tree") 2>/dev/null || fail 'the folder this session started in could not be pinned'
      # The remote's address, hashed (D-060): what the local origin/HEAD is believed for. None written, no relief.
      u=$(addr) && [ -n "$u" ] && (umask 077 && set -C && printf '%s\n' "$u" >"$state/url") 2>/dev/null
      (umask 077 && set -C && printf '%s\n' "$base" >"$state/base") 2>/dev/null || fail 'the base could not be pinned for this session' ;;
  esac
fi
base=
[ -f "$state/base" ] && [ ! -L "$state/base" ] && IFS= read -r base <"$state/base"
case "$base" in *[!0-9a-f]*) base= ;; esac
case "${#base}" in 40|64) ;; *) base= ;; esac
[ -n "$base" ] && g cat-file -e "$base^{commit}" 2>/dev/null || fail 'no base is pinned for this session (start a new session)'

# A hook held back: the Stop hook blocks once a stop, SessionStart says why, the yes says so, the advisory hooks stay quiet.
held() {
  case "$hook" in
    stop-verify.sh)
      input=$(cat)
      case "$input" in *'"stop_hook_active":true'*|*'"stop_hook_active": true'*) exit 0 ;; esac
      printf '{%s"decision":"block","reason":"stop-verify did not run: %s. Until then, say plainly that the gate did not run."}\n' "${note:+\"systemMessage\":\"$note\",}" "$1" ;;
    session-state.sh)
      printf '{%s"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"session-state did not run: %s."}}\n' "${note:+\"systemMessage\":\"$note\",}" "$1" ;;
    trust-gates) printf '{"systemMessage":"base-guard: %s, so no yes was recorded."}\n' "$1" ;;
  esac
  exit 0
}

# What git cannot list is not known to match (#894): held, and the owner sees why too, at a stop and at SessionStart.
stuck() {
  why="$1 or ran past its time limit, so the gate files could not be compared with the base pinned for this session"
  [ "$hook" = trust-gates ] && fail "$why"
  see="Running git diff --raw $base, then git --no-optional-locks status, in the folder this session started in can show why (stop either if it does not end)"
  note="${note:+$note }base-guard: $why. $see."
  held "$why. Tell the owner. $see: a damaged index, a broken submodule, a commit this clone does not hold in full, a filter tool missing from the PATH of the hook, or an ignore or attributes rule that git cannot finish matching. If git then says index.lock exists and no git is running here, the time limit left that file: once the cause is fixed, it can be deleted. The hooks run again at the next stop once git can answer"
}

# The session's tree (#481), used or nothing runs: missing, a link, not one absolute line, or a folder that is neither
# the project folder's top nor the top of a worktree with the project's common dir.
t=
[ -f "$state/tree" ] && [ ! -L "$state/tree" ] && [ "$(sed -n '$=' "$state/tree")" = 1 ] && IFS= read -r t <"$state/tree"
lost='the folder this session started in is gone, unreadable or no longer a worktree of this repository, so its gate cannot run. Start a new session in the folder you are working in'
case "$t" in /*) ;; *) held "$lost" ;; esac
pc=$(common "$p")
[ -d "$t" ] && [ "$(top "$t")" = "$t" ] && { [ "$t" = "$(top "$p")" ] || { [ -n "$pc" ] && [ "$(common "$t")" = "$pc" ]; }; } || held "$lost"
d=$t

# The working tree's hook, with the input this file read put back.
run() {
  CLAUDE_PROJECT_DIR=$d; export CLAUDE_PROJECT_DIR # the session's tree, for the hook and what it runs
  case "$hook" in
    session-state.sh)
      [ -z "$note" ] && { printf '%s' "$input" | sh "$d/process/harness/hooks/$hook"; exit; }
      # The pin's sentence: in session-state's one-line object, after plain text (no node), else on stderr.
      out=$(printf '%s' "$input" | sh "$d/process/harness/hooks/$hook"); rc=$?
      case "$out" in
        *'{'*) case "$out" in
            *"$nl"*|*'"systemMessage"'*) printf '%s\n' "$out"; printf '%s\n' "$note" >&2 ;;
            '{"hookSpecificOutput":'*'}') printf '{"systemMessage":"%s",%s\n' "$note" "${out#\{}" ;;
            *) printf '%s\n' "$out"; printf '%s\n' "$note" >&2 ;;
          esac ;;
        '') printf '%s\n' "$note" ;;
        *) printf '%s\n%s\n' "$out" "$note" ;;
      esac
      exit "$rc" ;;
    stop-verify.sh|intake-reminder.sh|lessons-first.sh|absence-search.sh) exec sh "$d/process/harness/hooks/$hook" ;;
  esac
  exit 0
}

# The gate paths as pathspecs, from the base's settings; a rule that starts with / or ~ is skipped. A listing
# against a later commit adds that commit's own, and one with none to read is no listing. Each quote ends a line here, so
# a rule is read wherever it stands on its own, and a byte that is not text ends nothing (#894).
paths() {
  g cat-file blob "$1:process/harness/settings.json" 2>/dev/null | LC_ALL=C tr '"' '\n' |
    LC_ALL=C sed -n 's/[[:space:]]*)$/)/; s/^Edit([[:space:]]*\([^/~)[:space:]].*\))$/\1/p'
}
globs=$(paths "$base") own=$globs
[ -n "$globs" ] || fail 'no gate paths in the pinned process/harness/settings.json'
# The listing, against the commit $1 (D-060 runs it up to three times): the changed gate files in `changed`, the links among them in
# `links`, the names git has to quote in `odd`, and every untracked file in `others`.
list() {
against=$1
[ "$against" = "$base" ] || { globs=$(paths "$against") && [ -n "$globs" ] && globs=$own$nl$globs; } || { $lf 'no gate paths to read'; return 1; }
set --
IFS=$nl # a rule may hold a space (#894)
for glob in $globs '**/package.json' '**/.gitmodules' '**/.gitattributes'; do
  # Owner-only but not gate code (#163): prose (.md) and slipway's own sync tooling. The base's `**/.claude/**` rule is
  # owner-only too: the guard's own .claude list, below, decides that folder.
  case "$glob" in *.md|'**/dev/ownership.yaml'|'**/scripts/new-project.mjs'|'**/.claude/**') continue ;; esac
  set -- "$@" ":(glob,icase)$glob"
  case "$glob" in */'**') set -- "$@" ":(glob,icase)${glob%/\*\*}" ;; esac # the folder itself: a link in its place
done
unset IFS

# Tracked files through the real index (ignored ones included), then untracked; submodules compared by commit.
gdiff() { lim diff --name-only --no-renames --no-ext-diff --ignore-submodules=none "$against" -- "$@" 2>/dev/null; }
new() { lim ls-files -o --exclude-standard "$@" 2>/dev/null; }
tracked=$(gdiff "$@") || { $lf 'git diff failed'; return 1; }
untracked=$(new -- "$@") || { $lf 'git ls-files failed'; return 1; }
# .claude (#173): every file under it is gate code, documents included, and so is the folder itself (a link in its
# place). Only the skills tree is not: a skill runs when invoked, never from a hook, so it is owner-only and no more;
# its plugin folders are counted below. Its own pathspecs, so a name the list above matches still counts.
set -- ':(glob,icase)**/.claude/**' ':(glob,icase)**/.claude' ':(exclude,glob,icase)**/.claude/skills/**'
dotclaude=$(gdiff "$@") || { $lf 'git diff failed'; return 1; }
dotclaude_new=$(new -- "$@") || { $lf 'git ls-files failed'; return 1; }
# A plugin folder in a skills tree (#373, D-039): Claude Code loads it with no one invoking the skill, so it is gate
# code. `.claude/skills/<name>` counts whole when a `.claude-plugin` entry (folder, file or link, any depth) is in the
# compared commit, the index or the untracked files. No manifest is read. Names are compared as text, lower-cased,
# never handed to git; a quoted name loses its opening quote first. An empty `.claude-plugin` folder is not seen.
set -- ':(glob,icase)**/.claude/skills/**'
skills=$(gdiff "$@") || { $lf 'git diff failed'; return 1; }
skills_new=$(new -- "$@") || { $lf 'git ls-files failed'; return 1; }
others=$(new) || { $lf 'git ls-files failed'; return 1; }
plugin=
if [ -n "$skills$skills_new" ]; then
  at_base=$(g ls-tree -r --name-only "$against") || { $lf 'git ls-tree failed'; return 1; }
  indexed=$(g ls-files -c) || { $lf 'git ls-files failed'; return 1; }
  plugin=$(printf '%s\n%s\n%s\n/\n%s\n%s\n' "$at_base" "$indexed" "$others" "$skills" "$skills_new" | LC_ALL=C awk '
    $0 == "/" { changes = 1; next }
    { l = tolower($0); sub(/^"/, "", l); if (!match(l, /(^|\/)\.claude\/skills\/[^\/]+\//)) next; folder = substr(l, 1, RSTART + RLENGTH - 1) }
    !changes { if (l ~ /\/\.claude-plugin(\/|"?$)/) plugins[folder] = 1; next }
    folder in plugins') || { $lf 'reading the plugin folders failed'; return 1; }
fi
changed=$(printf '%s\n%s\n%s\n%s\n%s\n' "$tracked" "$untracked" "$dotclaude" "$dotclaude_new" "$plugin" | sed '/^$/d' | grep -v '^"' | sort -u)
# Every change, with its modes (`:old new sha sha status<TAB>name`): the name is what follows the fifth field.
raw=$(lim diff --raw --no-renames --no-ext-diff --ignore-submodules=none "$against" -- 2>/dev/null) || { $lf 'git diff failed'; return 1; }
path() { sed 's/^:[^[:space:]]* [^[:space:]]* [^[:space:]]* [^[:space:]]* [^[:space:]]*[[:space:]]//'; }
all=$(printf '%s\n' "$raw" | path)
links=$(printf '%s\n' "$raw" | grep -E '^:(120000|160000) |^:[0-7]+ (120000|160000) ' | path)
changed=$(printf '%s\n%s\n' "$changed" "$links" | sed '/^$/d' | grep -v '^"' | LC_ALL=C sort -u)
odd=$(printf '%s\n%s\n' "$all" "$others" | grep '^"' | sort -u)
}
# The fingerprint a yes covers (#145): the pinned base, then every changed gate file by name, kind and content. Each
# name is looked at as a path on disk and hashed by git as a path (--stdin-paths), never as a pathspec or an option.
# What a hash cannot pin gets no fingerprint, so no yes: a quoted name, a link (its target is outside the list), a
# folder or a nested repository where a file goes.
sign() {
never= fp= kinds=
if [ -n "$odd" ]; then never='a name git has to quote'
elif [ -n "$links" ]; then never='a symlink or a submodule link'
else
  kinds=$(printf '%s\n' "$changed" | while IFS= read -r n; do
    p=$d/$n
    if [ -L "$p" ]; then printf '!\n'
    elif [ -f "$p" ]; then if [ -x "$p" ]; then printf 'X %s\n' "$n"; else printf 'F %s\n' "$n"; fi
    elif [ -e "$p" ]; then printf '!\n'
    else printf 'D %s\n' "$n"; fi
  done)
  if printf '%s\n' "$kinds" | grep -qx '!'; then never='a link or a folder where a gate file goes'
  else
    hashes=$(printf '%s\n' "$kinds" | sed -n 's/^[FX] //p' | g hash-object --no-filters --stdin-paths 2>/dev/null) &&
      fp=$(printf 'slipway-gates 1\nbase %s\n%s\n%s\n' "$base" "$kinds" "$hashes" | g hash-object --no-filters --stdin 2>/dev/null)
    case "$fp" in *[!0-9a-f]*) fp= ;; esac
    case "${#fp}" in 40|64) ;; *) fp= ;; esac
  fi
fi
}
yes=
[ -f "$state/yes" ] && [ ! -L "$state/yes" ] && IFS= read -r yes <"$state/yes"

# One listing decides alone, `$1` naming its commit: the hook runs when nothing counts, or when the recorded yes is its
# fingerprint. Otherwise this returns, and the next listing is asked. `trust gates` asks only whether nothing counts.
settle() {
  if [ -n "$changed$odd" ]; then
    [ "$hook" != trust-gates ] && [ -n "$yes" ] && sign && [ "$yes" = "$fp" ] && run
    return 0
  fi
  [ "$hook" = trust-gates ] && fail "no gate file counts as changed against $1"
  # A session that changed nothing (#699, D-058): HEAD is the pinned commit and git status reports nothing, so the Stop
  # hook refreshes STATE.md and ends before the install check, the caches and the gate. A warning from git is a change.
  if [ "$hook" = stop-verify.sh ] && [ "$(g rev-parse -q --verify 'HEAD^{commit}')" = "$base" ] &&
    s=$(lim --no-optional-locks -c core.fsmonitor=false status --porcelain --untracked-files=all --ignore-submodules=none 2>&1) && [ -z "$s" ]; then
    CLAUDE_PROJECT_DIR=$d; export CLAUDE_PROJECT_DIR
    exec sh "$d/process/harness/hooks/$hook" at-base
  fi
  run
}
# The listing a block reports and a yes records: the last one kept.
keep() { c1=$changed l1=$links o1=$odd from=$1; }

lf=stuck; list "$base"
settle 'the base pinned for this session'; keep 'the base pinned for this session'
# D-060 (#728, #734): the default branch's own commits were reviewed and merged. When the pin leads to the commit O the
# local origin/HEAD names, and the remote's address is the one SessionStart pinned (no network call), the listing runs
# against M, the newest first parent of O that HEAD contains and the pin leads to, then against O. Each stands whole, so
# a mix of two commits' gate files is never believed; untracked files are in all. What git cannot answer adds none.
u= M= O=
[ -f "$state/url" ] && [ ! -L "$state/url" ] && [ "$(sed -n '$=' "$state/url")" = 1 ] && IFS= read -r u <"$state/url"
[ -n "$u" ] && [ "$(addr)" = "$u" ] && O=$(g rev-parse -q --verify 'refs/remotes/origin/HEAD^{commit}') &&
  g merge-base --is-ancestor "$base" "$O" 2>/dev/null || O=
if [ -n "$O" ] && [ "$O" != "$base" ]; then
  lf=:
  # Every parent of HEAD is left out, so the last commit printed is the oldest HEAD lacks, and its first parent is M.
  if on=$(g rev-list --first-parent "$O" ^HEAD -- 2>/dev/null); then
    on=$(printf '%s\n' "$on" | sed -n '$p') M=$O
    [ -z "$on" ] || M=$(g rev-parse -q --verify "$on^1^{commit}")
    [ -n "$M" ] && g merge-base --is-ancestor "$base" "$M" 2>/dev/null || M=
  fi
  if [ -n "$M" ] && [ "$M" != "$base" ] && list "$M"; then
    w="commit $(g rev-parse --short "$M"), the newest on the default branch that this checkout contains"
    settle "$w"; keep "$w"
  fi
  [ "$M" != "$O" ] && list "$O" && settle "commit $(g rev-parse --short "$O"), which origin/HEAD names"
fi
changed=$c1 links=$l1 odd=$o1; sign

# A file name is the branch's text: an octal escape becomes #NNN, and only these characters reach the message.
# Five names at most, then how many more, so a list padded with harmless names still says it is longer.
names() {
  printf '%s\n' "$1" | head -n 5 | sed 's/\\\([0-7][0-7][0-7]\)/#\1/g; s/[^A-Za-z0-9._/@+#-]/?/g' | tr '\n' ' '
  n=$(printf '%s\n' "$1" | sed -n '$=')
  [ "$n" -gt 5 ] && printf 'and %s more ' $((n - 5))
}

if [ "$hook" = trust-gates ]; then
  [ -z "$never" ] || fail "a yes cannot cover $never ($(names "$(printf '%s\n%s\n' "$changed" "$odd" | sed '/^$/d')")): those keep the hooks off until they are merged"
  [ -n "$fp" ] || fail 'the gate files could not be read'
  # A new file each time, never written through a link put where the record goes.
  (umask 077 && rm -f "$state/yes" && set -C && printf '%s\n' "$fp" >"$state/yes") 2>/dev/null || fail 'the yes could not be written'
  n=$(printf '%s\n' "$changed" | sed -n '$=')
  printf '{"systemMessage":"base-guard: your yes is recorded for %s gate file(s): %s. They were compared with %s. The hooks run again in this session. A later change to a gate file can need a new yes.","hookSpecificOutput":{"hookEventName":"UserPromptSubmit","additionalContext":"base-guard: the owner said yes to the gate files that differ from %s (%s). The hooks run again in this session; a later change to a gate file can need a new yes."}}\n' "$n" "$(names "$changed")" "$from" "$from" "$(names "$changed")"
  exit 0
fi

why="gate files in this checkout differ from $from, so their code has not run"
[ -n "$changed" ] && why="$why. Gate files: $(names "$changed")"
[ -n "$odd" ] && why="$why. Non-ASCII names; on a Mac one may stand in for a gate path like node_modules/: $(names "$odd")"
if [ -n "$never" ]; then
  why="$why. Ask the owner about them; no yes can cover $never, so once they say yes, run pnpm verify:fast yourself and report its result"
else
  why="$why. Ask the owner about them; to say yes the owner sends trust gates as a whole message, and the hooks run again in this session. You cannot record it. Once they are merged and fetched, a new session pins them${O:+. In this one the hooks also run once every gate file matches one commit: the pinned base, the newest on the default branch that this checkout contains, or the one origin/HEAD names}"
fi
held "$why"
