// Stop hook body. Blocks the end of a turn while `node ci/verify.mjs --fast` is red, or, for a change that is plain
// markdown, while `pnpm meta` or `pnpm check:prose` is.
//
// - Once per stop: when Claude Code reports stop_hook_active (the agent already got one
//   red result this stop), let it end — it must then say plainly what is failing.
// - Before an app exists (verify: "no workspace packages") there is nothing to prove, and
//   the hook stays quiet so planning sessions are not nagged.
// - A tree already verified green is not re-verified: the fingerprint of HEAD, the diff and
//   untracked files is cached in .git/stop-verify-ok.
// - A tree verified red is not re-verified while it is unchanged (#484): the fingerprint, the time and the failure
//   lines go to .git/stop-verify-red, and the hook blocks at once with those lines. It still blocks: a red turn does
//   not end silently. The cache expires after RED_TTL_MS, so a load-sensitive failure is run again, not held.
// - A change that is plain markdown runs `pnpm meta` and `pnpm check:prose` in place of `verify:fast` (#729, D-059): the checks
//   markdown can break, not the test suites. Every path changed since the session's pinned base (merge-base to the working
//   tree, untracked files too) must be a regular `.md` file outside every workspace package that is no gate or owner-only
//   path, a lookalike included (docsOnly). Anything else, anything unreadable, no pin, no vale or no such script, runs
//   `verify:fast` as before. Its green and red caches are keyed apart from verify's, so neither stands in for the other.
// - Anything that stops the gate from running (no pnpm) is reported, never swallowed (L-34).
// - A package that declares dependencies but has no node_modules (a fresh worktree) blocks
//   with the install command, not the raw `tsc: command not found` it would produce. It is
//   checked before the cache, and never counts as green.
// - Fails closed: any error the hook throws blocks the turn with one plain line naming its class, never a crash
//   that Claude Code would read as a non-blocking error (a red tree ending unblocked).

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';

// The guard (base-guard.sh) sets CLAUDE_PROJECT_DIR to the session's own tree: its worktree, when it runs in one (#481).
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const say = (o) => process.stdout.write(JSON.stringify(o) + '\n');
let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { /* no input */ }
if (input?.stop_hook_active) process.exit(0);

try {
  await main();
} catch (e) {
  // The class only: an error's message can quote a file it read.
  const kind = /^[A-Z][A-Z0-9_]{1,40}$/.test(e?.code ?? '') ? e.code : /^[A-Za-z]{1,40}$/.test(e?.name ?? '') ? e.name : 'unknown error';
  say({ decision: 'block', reason: `stop-verify could not run: ${kind}; the tree was not checked. Run pnpm verify:fast yourself and report its result.` });
}

async function main() {
const { discoverWorkspace } = await import('../../../ci/checks/lib/workspace.mjs');

function notInstalled() {
  let ws;
  try { ws = discoverWorkspace(root); } catch { return []; } // verify reports a broken workspace itself
  if (ws.packages.length === 0) return []; // no app yet: stay quiet, as below
  return [ws.root, ...ws.packages].filter((p) => {
    const pkg = JSON.parse(readFileSync(join(root, p.dir, 'package.json'), 'utf8'));
    const deps = ['dependencies', 'devDependencies', 'optionalDependencies'].some((k) => Object.keys(pkg[k] ?? {}).length);
    return deps && !existsSync(join(root, p.dir, 'node_modules'));
  }).map((p) => p.dir);
}
const missing = notInstalled();
if (missing.length) {
  say({
    decision: 'block',
    reason: `stop-verify: dependencies are not installed — no node_modules in ${missing.join(', ')} (a fresh worktree?), so \`pnpm verify:fast\` cannot run.\n\nRun \`pnpm install --frozen-lockfile\`, then let the gate run again. If you cannot install this turn, say so plainly: the gate did not run.`,
  });
  process.exit(0);
}

// --no-replace-objects, as base-guard.sh reads: a refs/replace ref never rewrites what the pin, a commit or a blob holds.
const git = (...a) => spawnSync('git', ['--no-replace-objects', '-C', root, ...a], { encoding: 'utf8', maxBuffer: 256 << 20 });
const HEX = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
function fingerprint() {
  const head = git('rev-parse', 'HEAD');
  if (head.status !== 0) return null;
  const h = createHash('sha256').update(head.stdout).update(git('diff', 'HEAD').stdout ?? '');
  for (const f of (git('ls-files', '-o', '--exclude-standard').stdout ?? '').split('\n').filter(Boolean)) {
    try { h.update(f).update(readFileSync(join(root, f))); } catch { h.update(f); }
  }
  return h.digest('hex');
}
const gitDir = git('rev-parse', '--absolute-git-dir').stdout?.trim();
const cache = gitDir ? join(gitDir, 'stop-verify-ok') : null;
const redCache = gitDir ? join(gitDir, 'stop-verify-red') : null;
const RED_TTL_MS = 10 * 60 * 1000;
const RED_MAX_BYTES = 64 * 1024;
const fp = fingerprint();
const docs = fp ? await docsOnly() : null;
const key = docs?.key ?? fp; // what the green and red caches hold for this tree
const gate = docs?.key ? '`pnpm meta` and `pnpm check:prose` (this change is markdown only) are' : '`pnpm verify:fast` is';
if (key && cache && existsSync(cache) && readFileSync(cache, 'utf8') === key) {
  if (docs?.note) say({ systemMessage: docs.note }); // a cached green still says the prose check did not run
  process.exit(0);
}

const redReason = (status, tail, note = '') =>
  `stop-verify: ${gate} red (exit ${status}).${note}\n${tail}\n\nFix it before finishing. If it is out of scope for this turn, say exactly what is failing and why.`;

// The base this session pinned at its start, read as base-guard.sh reads it: the first line of a regular file (no link
// followed), 40 or 64 hex. null when there is none or it cannot be read.
function pinnedBase() {
  const sid = process.env.CLAUDE_CODE_SESSION_ID ?? '';
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(sid) || !process.env.HOME) return null;
  let fd;
  try {
    fd = openSync(join(process.env.HOME, '.claude', 'slipway', 'sessions', sid, 'base'), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const st = fstatSync(fd);
    if (!st.isFile() || st.size > 256) return null;
    const pin = readFileSync(fd, 'utf8').split('\n')[0];
    return HEX.test(pin) ? pin : null; // one that names no commit fails `git merge-base`, the next step
  } catch {
    return null;
  } finally {
    if (fd !== undefined) try { closeSync(fd); } catch { /* closed */ }
  }
}

// The files CLAUDE.md, CLAUDE.local.md and AGENT.md import with `@path`, at any depth and through the files they import,
// which process/slipway-rules.md makes owner-only. The memory files are the pin's, and the working tree's CLAUDE.local.md
// files, which are usually gitignored. Each `@` word is read as Claude Code reads it (cut at `#`, `\ ` a space) and cut
// at punctuation too, from its file's folder and from the root, and an absolute one inside the root counts: more paths
// than Claude Code imports, never fewer. An imported link, an unreadable file or a git error throws: the full path.
function imported(pin, canonical) {
  const tree = git('ls-tree', '-r', '-z', pin);
  if (tree.status !== 0) throw new Error('git ls-tree');
  const mode = new Map(tree.stdout.split('\0').filter(Boolean).map((l) => [l.slice(l.indexOf('\t') + 1), l.slice(0, 6)]));
  // Ignored ones only: an untracked CLAUDE.local.md that is not ignored is a changed gate path, the full path already.
  const local = git('ls-files', '-z', '-o', '-i', '--exclude-standard', '--', ':(glob)**/CLAUDE.local.md');
  if (local.status !== 0) throw new Error('git ls-files');
  const memory = (p) => ['agent.md', 'claude.md', 'claude.local.md'].includes(canonical(posix.basename(p)));
  const queue = [...[...mode.keys()].filter(memory), ...local.stdout.split('\0').filter((p) => posix.basename(p) === 'CLAUDE.local.md')];
  const seen = new Set(queue);
  const real = realpathSync(root);
  const read = (p) => {
    if (mode.has(p)) {
      if (mode.get(p) === '120000') throw new Error('an imported link');
      const t = git('show', `${pin}:${p}`);
      if (t.status !== 0) throw new Error('git show');
      return t.stdout;
    }
    let st;
    try { st = lstatSync(join(root, p)); } catch { return ''; } // in neither: nothing to follow
    if (!st.isFile() || st.size > 1 << 20) throw new Error('an imported link or folder');
    return readFileSync(join(root, p), 'utf8');
  };
  for (let i = 0; i < queue.length; i++) {
    if (i >= 500) throw new Error('too many imports'); // more than it reads: the full path
    for (const [, raw] of read(queue[i]).matchAll(/(?:^|\s)@((?:[^\s\\]|\\ )+)/g)) {
      const words = [raw.split('#')[0].replace(/\\ /g, ' '), raw.match(/^[^\s`'"()<>\\]*/)[0]];
      for (const w of words.filter(Boolean)) {
        if (w.startsWith('~')) continue;
        const rel = w.startsWith('/') ? [relative(real, w), relative(root, w)].filter((r) => r && !r.startsWith('..')) : [w];
        for (const r of rel) {
          for (const p of w.startsWith('/') ? [posix.normalize(r)] : [posix.join(posix.dirname(queue[i]), r), posix.normalize(r)]) {
            if (seen.has(p)) continue;
            seen.add(p);
            queue.push(p);
          }
        }
      }
    }
  }
  return [...seen];
}

// The docs-only path (#729): `{ key }` when every changed path is plain markdown and the docs checks can run; `{ note }`
// when it is plain markdown and they cannot, so verify:fast runs and the note says the prose check did not; null
// otherwise. Fails closed: any doubt, error or unreadable input is null, the full path.
async function docsOnly() {
  try {
    const pin = pinnedBase();
    if (!pin) return null;
    const mb = git('merge-base', pin, 'HEAD');
    const base = mb.status === 0 ? mb.stdout.trim() : '';
    if (!HEX.test(base)) return null;
    const ws = discoverWorkspace(root);
    if (ws.packages.length === 0) return null; // verify stays quiet before an app exists, and so does this
    // Every path changed from the merge-base to the working tree, with its modes, then the untracked files.
    const d = git('diff', '--raw', '-z', '--no-renames', '--no-abbrev', '--no-ext-diff', '--ignore-submodules=none', base, '--');
    const o = git('ls-files', '-o', '--exclude-standard', '-z');
    if (d.status !== 0 || o.status !== 0) return null;
    const raw = d.stdout.split('\0');
    if (raw.pop() !== '' || raw.length % 2) return null;
    const paths = [];
    for (let i = 0; i < raw.length; i += 2) {
      const m = raw[i].match(/^:([0-7]{6}) ([0-7]{6}) /);
      if (!m || ![m[1], m[2]].every((x) => x === '100644' || x === '000000')) return null; // a link, a submodule, an exec bit
      paths.push(raw[i + 1]);
    }
    for (const p of o.stdout.split('\0').filter(Boolean)) {
      const st = lstatSync(join(root, p));
      if (!st.isFile() || st.mode & 0o111) return null;
      paths.push(p);
    }
    if (!paths.length || !paths.every((p) => /\.md$/.test(p))) return null;
    // The gate and owner-only paths the pinned base's harness names, markdown included (gateMatcher's exemption for
    // documents is not used), compared in canonical form so a lookalike counts; and the documents its AGENT.md names.
    const { canonical, gateGlobs, globToRegExp, GUARD_GLOBS, namedDocs } = await import('../../../ci/checks/lib/gate-files.mjs');
    const settings = git('show', `${pin}:process/harness/settings.json`);
    if (settings.status !== 0) return null;
    const globs = gateGlobs(settings.stdout).filter((g) => !/^[~/]/.test(g));
    if (!globs.length) return null;
    const hasAgent = git('ls-tree', '--name-only', pin, '--', 'AGENT.md');
    if (hasAgent.status !== 0) return null;
    const agent = hasAgent.stdout.trim() ? git('show', `${pin}:AGENT.md`) : { status: 0, stdout: '' };
    if (agent.status !== 0) return null;
    const named = [...namedDocs(agent.stdout), ...imported(pin, canonical)].map(canonical);
    const gates = [...globs, ...GUARD_GLOBS].map((g) => globToRegExp(canonical(g)));
    // A package by the path the workspace names and by its real path, so a package reached through a link still counts.
    const real = realpathSync(root);
    const dirs = ws.packages.flatMap((p) => [p.dir, relative(real, realpathSync(join(root, p.dir)))]);
    const inPackage = dirs.map((d) => `${canonical(d.split('\\').join('/')).replace(/\/+$/, '')}/`);
    for (const p of paths.map(canonical)) {
      if (gates.some((re) => re.test(p)) || named.includes(p) || inPackage.some((dir) => dir === '/' || p.startsWith(dir))) return null;
    }
    const scripts = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts ?? {};
    const lacking = ['meta', 'check:prose'].filter((k) => typeof scripts[k] !== 'string');
    const noVale = Boolean(spawnSync('vale', ['--version'], { stdio: 'ignore' }).error);
    if (lacking.length || noVale) {
      const why = [...lacking.map((k) => `package.json has no \`${k}\` script`), ...(noVale ? ['vale is not on the hook PATH'] : [])].join(' and ');
      return { note: `stop-verify: this change is markdown only, but ${why}, so \`pnpm verify:fast\` ran in place of the docs checks, and the prose check did not run.` };
    }
    return { key: createHash('sha256').update(`${fp}\0docs-only\0${base}`).digest('hex') };
  } catch {
    return null;
  }
}
// The one reader of the red cache: a file anyone with the git dir can write. It hands on plain checked fields or null,
// and null runs verify. Only a regular file (no link followed), under RED_MAX_BYTES, that is JSON of exactly the shape
// the hook writes is used; nothing of a rejected file is printed. O_NONBLOCK: a FIFO there opens at once, then fails isFile.
function readRed() {
  let fd;
  try {
    fd = openSync(redCache, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const st = fstatSync(fd);
    if (!st.isFile() || st.size > RED_MAX_BYTES) return null;
    const v = JSON.parse(readFileSync(fd, 'utf8'));
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const keys = Object.keys(v).sort().join(',');
    if (keys !== 'at,fp,status,tail') return null;
    if (typeof v.fp !== 'string' || !/^[0-9a-f]{64}$/.test(v.fp)) return null;
    if (!Number.isSafeInteger(v.at) || v.at < 0 || v.at > Date.now()) return null;
    if (!Number.isSafeInteger(v.status) || v.status < 1 || v.status > 255) return null;
    if (typeof v.tail !== 'string' || v.tail.length > RED_MAX_BYTES) return null;
    return { fp: v.fp, at: v.at, status: v.status, tail: v.tail };
  } catch {
    return null; // none, a link, unreadable or not JSON
  } finally {
    if (fd !== undefined) try { closeSync(fd); } catch { /* closed */ }
  }
}
const red = key && redCache ? readRed() : null;
const age = red ? Date.now() - red.at : NaN;
// No process.exit after a block: exit cuts a pipe write off at 64 KB, and a cut JSON is no block at all.
if (red?.fp === key && age >= 0 && age < RED_TTL_MS) {
  const when = new Date(red.at).toISOString().slice(11, 19);
  say({ ...(docs?.note ? { systemMessage: docs.note } : {}), decision: 'block', reason: redReason(red.status, red.tail, ` Cached from ${when} UTC: the tree has not changed since, so it did not run again. Any change to the tree, or ${RED_TTL_MS / 60000} minutes, runs it again.`) });
} else {
  verifyNow(docs?.note);
}

// The gate for this tree: the docs checks when docsOnly gave a key, else verify:fast. `note` rides on what it prints.
function verifyNow(note) {
  const noted = (o) => (note ? { ...o, systemMessage: o.systemMessage ? `${note}\n${o.systemMessage}` : note } : o);
  if (spawnSync('pnpm', ['-v']).error) {
    say(noted({ systemMessage: `stop-verify: pnpm is not on the hook PATH, so the gate did not run. Run ${docs?.key ? 'pnpm meta and pnpm check:prose' : 'pnpm verify:fast'} yourself.` }));
    return;
  }
  let r;
  if (docs?.key) {
    // In order, and the first red one stops the run. A signal, or output past the buffer, is red.
    let out = '';
    for (const s of ['meta', 'check:prose']) {
      r = spawnSync('pnpm', ['run', s], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
      out += `${r.stdout ?? ''}${r.stderr ?? ''}`;
      if (r.status !== 0) break;
    }
    r = { status: r.status, stdout: out };
  } else {
    r = spawnSync(process.execPath, [join(root, 'ci', 'verify.mjs'), '--fast', root], { cwd: root, encoding: 'utf8' });
  }
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (!docs?.key && r.status === 2 && /no workspace packages/.test(out)) return;
  if (r.status === 0) {
    if (key && cache) writeFileSync(cache, key);
    try { if (redCache) rmSync(redCache, { force: true }); } catch { /* a path it cannot remove: the fingerprint no longer matches it */ }
    if (note) say({ systemMessage: note });
    return;
  }
  const tail = out.trim().split('\n').slice(-30).join('\n');
  // A cache that cannot be written must never cost the block. Removed first, so a link there is not followed and the
  // new file is 0600; one too big for the reader is not written.
  try {
    const body = JSON.stringify({ fp: key, at: Date.now(), status: r.status, tail });
    if (key && redCache && Number.isSafeInteger(r.status) && Buffer.byteLength(body) <= RED_MAX_BYTES) {
      rmSync(redCache, { force: true });
      writeFileSync(redCache, body, { mode: 0o600, flag: 'wx' });
    }
  } catch { /* run again next stop */ }
  say(noted({ decision: 'block', reason: redReason(r.status, tail) }));
}
}
