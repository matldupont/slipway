// What the tests-can-fail step reads from git (dev/features/tests-can-fail.md §3.1, §3.2, §3.4): the default branch,
// the merge base, which test files the change touches and which lines, and the copy of HEAD outside the project.
// Every call goes through trustedGit's environment, and nothing here writes to the project or its .git.

import { spawnSync } from 'node:child_process';
import { cpSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, rmdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { posix } from 'node:path';
import { trustedEnvAt, trustedGit } from './manifest.mjs';
import { excerpt } from './report.mjs';
import { isSwiftTest } from './skips.mjs';

export const EXTENSIONS = ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts'];

// §3.2: a file that looks like a test, in any language; a snapshot is the runner's own, never one.
// Swift names its test files its own way (#816).
export function looksLikeTest(path) {
  const parts = path.split('/');
  if (parts.includes('__snapshots__') || path.endsWith('.snap')) return false;
  return parts.slice(0, -1).includes('__tests__') || /\.(?:test|spec)\.[^/]+$/.test(path) || isSwiftTest(path);
}
// §3.5: a name a runner would pick up, so a file of it no call lists is a finding.
export const isRunnableName = (path) => EXTENSIONS.some((e) => path.endsWith(`.test${e}`) || path.endsWith(`.spec${e}`));
// D-057: a changed test file, judged whole; every other changed path is a change outside every test file. A Swift file
// under a test name is one of those too (#816): a Vitest test may read it as data.
export const isTestFile = (path) => looksLikeTest(path) && isRunnableName(path);

const git = (root, args) => trustedGit(root, args);
const tryGit = (root, args) => {
  try {
    return git(root, args).trim();
  } catch {
    return null;
  }
};

/**
 * The branch the change is diffed from (§3.1, AR-6 of the 0.4 review): origin's default branch, else the local default
 * branch, as /work-ticket finds its {base}. Null when there is neither.
 */
export function defaultBranch(root) {
  const head = tryGit(root, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD']);
  if (head?.startsWith('refs/remotes/origin/')) return head.slice('refs/remotes/'.length);
  for (const name of ['origin/main', 'origin/master', 'main', 'master']) {
    const ref = name.startsWith('origin/') ? `refs/remotes/${name}` : `refs/heads/${name}`;
    if (tryGit(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])) return name;
  }
  return null;
}
export const NO_DEFAULT =
  'This step diffs the change from the default branch, and found none: no origin/main, origin/master, main or master. Fetch it (`git fetch origin`), then run `pnpm tests-can-fail` again.';

export const revParse = (root, rev) => git(root, ['rev-parse', '--verify', `${rev}^{commit}`]).trim();
export const mergeBase = (root, a, b) => git(root, ['merge-base', a, b]).trim();

/**
 * The files the change touches (§3.2): each changed test file by its path at head (and whether the change adds it),
 * the count removed or renamed away from a test name, every path changed at head, and in `deleted` each path the change
 * deletes or renames away that is not a test file (isTestFile). Blob ids decide what changed
 * (D-057): `identical` is a file of the same type (a file, a link) whose content is the base's, and `same` is one of
 * those at the same path, a change of mode alone, so it judges nothing. An identical rename or copy is judged. A `same`
 * file stays listed, so one no run picks up is still never-run. `plain` is a regular file, by its mode: two paths can
 * decode to one text, so a path does not tell.
 */
export function changedFiles(root, base, head) {
  const words = git(root, ['diff', '--raw', '-z', '-M', '--no-abbrev', '--no-ext-diff', base, head]).split('\0');
  const tests = [];
  const paths = [];
  const deleted = [];
  let removed = 0;
  const entry = (file, from, added, identical, blob, plain) => ({ file, from, added, identical, same: identical && from === file, blob, plain });
  for (let i = 0; i < words.length - 1; ) {
    const [modeBefore, modeAfter, before, after, status] = words[i++].split(' ');
    // A mode's first two digits are its type: 10 a file, 12 a link, 16 a submodule. Its last digits are only permissions.
    const identical = before === after && modeBefore.slice(1, 3) === modeAfter.slice(0, 2);
    const plain = modeAfter.startsWith('10');
    if (status.startsWith('R') || status.startsWith('C')) {
      const from = words[i++];
      const to = words[i++];
      paths.push(to);
      if (looksLikeTest(to)) tests.push(entry(to, from, false, identical, after, plain));
      else if (looksLikeTest(from) && status.startsWith('R')) removed += 1;
      // A rename takes the file away from its old path, as a deletion does (D-057).
      if (status.startsWith('R') && !isTestFile(from)) deleted.push(from);
    } else {
      const path = words[i++];
      if (status === 'D') {
        if (looksLikeTest(path)) removed += 1;
        // A deleted helper or table under a test name is a deleted file a test file may use (D-057).
        if (!isTestFile(path)) deleted.push(path);
        continue;
      }
      paths.push(path);
      if (looksLikeTest(path)) tests.push(entry(path, path, status === 'A', identical, after, plain));
    }
  }
  return { tests, paths, removed, deleted };
}

/**
 * The lines a change adds to one file and the places it only removes lines (§3.1): `git diff -U0 -M -w
 * --ignore-blank-lines`, so a line whose only change is whitespace, or a blank line, is no changed line. A hunk that
 * only removes lines sits after line `n` of the new file (`@@ -12,2 +11,0 @@` sits after line 11). The file is diffed
 * as text whatever git or `.gitattributes` calls it, and its path is a path, never a pathspec.
 */
export function changedLines(root, base, head, { file, from }) {
  const args = ['--literal-pathspecs', 'diff', '--text', '--no-textconv', '-U0', '-M', '-w', '--ignore-blank-lines', '--no-color', '--no-ext-diff', base, head, '--'];
  const out = git(root, from === file ? [...args, file] : [...args, from, file]);
  const added = new Set();
  const removedAfter = [];
  for (const m of out.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1]);
    const count = m[2] === undefined ? 1 : Number(m[2]);
    if (count === 0) removedAfter.push(start);
    for (let n = start; n < start + count; n += 1) added.add(n);
  }
  return { added, removedAfter };
}

// The tracked files at head that are plain files (no link, no submodule): only these are read or changed in the copy.
export function trackedFiles(root, head) {
  const files = new Set();
  for (const entry of git(root, ['ls-tree', '-r', '-z', head]).split('\0')) {
    const m = /^(\d+) blob [0-9a-f]+\t(.+)$/s.exec(entry);
    if (m && (m[1] === '100644' || m[1] === '100755')) files.add(m[2]);
  }
  return files;
}

// What a commit holds at one path: null for nothing, `file` for a regular file, `other` for a link, a folder or a submodule.
export function kindAt(root, rev, path) {
  const entry = git(root, ['ls-tree', '--full-tree', '-z', rev, '--', path]);
  return entry ? (/^100(?:644|755) blob /.test(entry) ? 'file' : 'other') : null;
}

// A tracked file's text exactly as committed, so a line number read from it is the file's own.
export const showBlob = (root, rev, path) => git(root, ['show', `${rev}:${path}`]);

// The exceptions as a commit holds them, or null when it holds none. What is not a plain file there is never read (#695).
export function registryText(root, rev, { base = false } = {}) {
  const kind = kindAt(root, rev, 'ci/exceptions.yaml');
  if (kind === 'other' && base) throw new Error('it is not a plain file on the default branch, so this step cannot tell which exceptions a pull request adds. Save it as a regular file in a pull request with no new test, and merge that one first: this step stops on it too. If it is mended there already, merge the default branch into this one.');
  if (kind === 'other') throw new Error('it is not a plain file in this commit, so no exception can be read. Save it as a regular file and commit it.');
  return kind === null ? null : showBlob(root, rev, 'ci/exceptions.yaml');
}

// A file's text by its blob id, so the text read is the one the id names.
export const blobText = (root, id) => git(root, ['cat-file', 'blob', id]);

// How many tracked files hold a change not committed: the step judges the last commit, and says what it leaves out.
export const uncommitted = (root) => git(root, ['--no-optional-locks', 'status', '--porcelain', '-z', '--untracked-files=no']).split('\0').filter((e) => /^[ MADRCTU?!]{2} /.test(e)).length;

// How long git may take, in all its calls, to say which attributes the files have.
export const ATTR_LIMIT_MS = 30_000;
// Git prints each of these values as it prints the state of that name, so its answer cannot tell them apart.
const LIKE_A_STATE = ['linguist-generated=unset', 'linguist-generated=unspecified'];
const ASK = ['check-attr', '-z', '--cached', 'diff', 'linguist-generated', '--'];
/**
 * Why a pull request may not show a change to one of `paths`, as a message, or null (#695): an attribute says the file
 * has no diff, or that it is generated, which GitHub hides. The commit's own `.gitattributes` files are read, from an
 * index of their own in `dir`. An answer that fails, is late, is not whole or comes with a warning is a reason too.
 * `limitMs` is for all the calls together.
 */
export function hiddenInDiff(root, rev, dir, paths, limitMs = ATTR_LIMIT_MS) {
  const end = Date.now() + limitMs;
  const left = () => Math.max(1, end - Date.now());
  const again = 'then run `pnpm tests-can-fail` again.';
  const from = 'A `.gitattributes` file, or this checkout\'s own `info/attributes`,';
  const run = gitIn(root, dir, left);
  const files = [];
  let words;
  try {
    run(['read-tree', rev]);
    for (const entry of run(['ls-tree', '-r', '-z', rev]).split('\0')) {
      const m = /^(\d+) \w+ ([0-9a-f]+)\t((?:.*\/)?\.gitattributes)$/s.exec(entry);
      if (!m) continue;
      if (!m[1].startsWith('100')) return `\`${m[3]}\` is not a plain file in this commit, so this step cannot tell which attributes it gives. Save it as a regular file and commit it, ${again}`;
      const text = run(['cat-file', 'blob', m[2]], undefined, 'buffer');
      const held = LIKE_A_STATE.find((v) => text.includes(v));
      if (held) return `\`${m[3]}\` holds \`${held}\`, which git prints as it prints a state of that attribute, so this step cannot tell them apart. Write \`-linguist-generated\` in its place, in a comment too, ${again}`;
      files.push(m[3]);
    }
    words = run([...ASK, ...paths], undefined, 'utf8', true).split('\0');
    if (words.length !== paths.length * 6 + 1) throw new Error('its answer is not whole');
  } catch (e) {
    const said = e.code === 'ETIMEDOUT' ? 'no answer in time' : (String(e.stderr ?? '').trim() || e.message).split('\n')[0];
    const call = e.call && e.call !== 'check-attr' ? e.call : `check-attr --cached diff -- ${paths[0]}`;
    const mend = e.warned ? `Correct what it warns about in ${warnedAbout(root, dir, paths, files, left)}` : `Make \`git ${call}\` answer`;
    return `git did not say how a pull request shows the files that decide what is judged: "${excerpt(said, 200)}". ${mend}, ${again}`;
  }
  for (let i = 0; i < words.length - 1; i += 3) {
    const [path, name, value] = words.slice(i, i + 3);
    // Git shows a file whose `diff` names a driver; what the driver does is set outside the commit.
    if (name === 'diff' && value === 'unset') return `${from} takes the diff of \`${path}\` away, so a pull request may not show a change to it. Take that attribute off this file, ${again}`;
    if (name !== 'diff' && !['unspecified', 'unset', 'false'].includes(value)) return `${from} marks \`${path}\` as generated, so a pull request may not show a change to it. Take \`linguist-generated\` off this file, ${again}`;
  }
  return null;
}

// The attribute file git warned about, which its warning may not name. Git reads those of a path's own folders: with an
// empty index it reads only this machine's, and from the root down the first folder that warns holds the file.
function warnedAbout(root, dir, paths, files, left) {
  const warns = (at, path) => {
    try {
      gitIn(root, at, left)([...ASK, path], undefined, 'utf8', true);
      return false;
    } catch (e) {
      return e.warned === true;
    }
  };
  if (warns(posix.join(dir, 'no-index'), 'x')) return 'the attributes set on this machine, such as this checkout\'s own `info/attributes`';
  const folder = (file) => file.slice(0, -'.gitattributes'.length);
  const read = files.filter((f) => paths.some((p) => p.startsWith(folder(f)))).sort((a, b) => a.length - b.length);
  const file = read.find((f) => warns(dir, `${folder(f)}x`));
  return file ? `\`${file}\`` : 'the `.gitattributes` files of this commit';
}

/**
 * The paths of the commit that decide what `path` in the copy is: the file, and each link between folders on the way to
 * it. `{ paths }`, empty when the copy has none, or `{ why }`, the message when the file is not what the commit holds
 * (#695): a link, a file outside the copy or one the commit does not track, or one git rewrites as it writes it out (an
 * encoding, a filter). `\r\n` counts as `\n`.
 */
export function asCommitted({ root, rev, dir, copy, tracked, path }) {
  const at = posix.join(copy, path);
  if (!there(at)) return { paths: [] };
  const again = 'then run `pnpm tests-can-fail` again.';
  const link = lstatSync(at).isSymbolicLink();
  const top = realpathSync.native(copy);
  const real = posix.relative(top, posix.join(realpathSync.native(posix.dirname(at)), posix.basename(at)));
  if (link || !tracked.has(real)) {
    const is = link ? `is a link to \`${readlinkSync(at)}\`` : real === path ? 'is not a plain file of this commit' : `leads to \`${real}\`, which is not a plain file of this commit`;
    return { why: `\`${path}\` ${is}, so this step cannot tell what it runs. Save the file itself there and commit it, ${again}` };
  }
  const text = (buf) => buf.toString('latin1').replaceAll('\r\n', '\n');
  if (text(readFileSync(at)) !== text(gitIn(root, dir)(['cat-file', 'blob', `${rev}:${real}`], undefined, 'buffer'))) return { why: `\`${real}\` is written out with other text than this commit holds, so this step would run what a pull request does not show. Take off the \`.gitattributes\` line that rewrites it, ${again}` };
  const paths = [real];
  let here = top;
  for (const rest = path.split('/'); rest.length; ) {
    const next = posix.resolve(here, rest.shift());
    if (lstatSync(next).isSymbolicLink()) {
      const to = readlinkSync(next);
      paths.push(posix.relative(top, next));
      rest.unshift(...to.split('/'));
      if (posix.isAbsolute(to)) here = '/';
    } else here = next;
  }
  return { paths };
}

// §3.4: the tree of head written out into `copy` through an index file of its own in `dir`, so nothing is registered
// in the project's .git and its index is not touched.
export const writeCopy = (root, head, dir, copy) => writeTree(root, head, dir, copy);

/**
 * One commit's tree written over the copy (§3.4, §3.5, D-057): every file it tracks written again, and each file only
 * `other` tracks removed, so the copy's tracked files are that commit's exactly. What the install and
 * ci/before-verify.sh made at a path neither tracks stays; holdMade keeps the rest of it across a swap.
 */
export function writeTree(root, rev, dir, copy, other = null) {
  const run = gitIn(root, dir);
  if (other !== null) {
    const keep = namesAt(run, rev);
    for (const path of namesAt(run, other)) {
      if (keep.has(path) || !insideCopy(copy, path)) continue;
      rmSync(posix.join(copy, path), { force: true, recursive: true });
      // A folder the removal leaves empty goes too, up to the first that is not empty, never past the copy: a test
      // that lists a folder sees the commit's tree, not an empty folder of the other's.
      for (let at = posix.dirname(path); at !== '.' && insideCopy(copy, posix.join(at, 'x')); at = posix.dirname(at)) {
        try {
          rmdirSync(posix.join(copy, at));
        } catch {
          break;
        }
      }
    }
  }
  run(['read-tree', rev]);
  run(['checkout-index', '-a', '-f', `--prefix=${copy}/`]);
}

// `left`, when given, says how many milliseconds a call may take as it starts.
const gitIn = (root, dir, left = () => undefined) => {
  const env = { ...trustedEnvAt(root), GIT_INDEX_FILE: posix.join(dir, 'index') };
  const options = (input, encoding) => ({ cwd: tmpdir(), env, input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'], encoding, maxBuffer: 256 << 20, timeout: left() });
  return (args, input, encoding = 'utf8', quiet = false) => {
    const r = spawnSync('git', ['--no-replace-objects', '-C', root, ...args], options(input, encoding));
    // `quiet`: a warning is no answer.
    if (r.error || r.status !== 0 || (quiet && r.stderr.length)) throw Object.assign(r.error ?? new Error(`git ${args[0]} ended with ${r.signal ?? `code ${r.status}`}: ${r.stderr}`), { stderr: r.stderr, warned: r.status === 0 && !r.error, call: args[0] });
    return r.stdout;
  };
};
const namesAt = (run, rev) => new Set(treeOf(run, rev).map((e) => e.path));

/**
 * A commit's tree, read as bytes: `{ mode, type, oid, path }` for each entry. A path that is not the same bytes once
 * read as text stops the run, since a file this step cannot name exactly is one it cannot remove or keep.
 */
export function treeOf(run, rev) {
  return splitTree(run(['ls-tree', '-r', '-z', rev], undefined, 'buffer'));
}
export function splitTree(buf) {
  const out = [];
  for (let at = 0; at < buf.length; ) {
    let end = buf.indexOf(0, at);
    if (end < 0) end = buf.length;
    const raw = buf.subarray(at, end);
    at = end + 1;
    const tab = raw.indexOf(9);
    const path = raw.subarray(tab + 1).toString('utf8');
    if (!Buffer.from(path, 'utf8').equals(raw.subarray(tab + 1))) throw new Error('A tracked path is not valid UTF-8, so this step cannot name it exactly. Rename it, then run `pnpm tests-can-fail` again.');
    const [mode, type, oid] = raw.subarray(0, tab).toString('utf8').split(' ');
    out.push({ mode, type, oid, path });
  }
  return out;
}

/**
 * Whether a path's folder, links followed, is inside the copy: a path is never removed or saved through a link that
 * leads out of it. A folder that is not there holds nothing to remove. Anything else stops the run.
 */
export function insideCopy(copy, path) {
  let parent;
  try {
    parent = realpathSync(posix.dirname(posix.join(copy, path)));
  } catch {
    return false;
  }
  if (parent === copy || parent.startsWith(`${copy}/`)) return true;
  throw new Error(`\`${path}\` in the copy sits under a link that leads outside it, so this step will not remove or save it.`);
}

function nearestInside(copy, path) {
  let at = posix.dirname(posix.join(copy, path));
  while (!there(at)) at = posix.dirname(at);
  return insideCopy(copy, posix.join(posix.relative(copy, at), 'x'));
}

// A link is copied as the text it holds, so one that leads nowhere from where it is kept is still kept; anything else
// is copied whole.
const place = (from, to) => (lstatSync(from).isSymbolicLink() ? symlinkSync(readlinkSync(from), to) : cpSync(from, to, { recursive: true, verbatimSymlinks: true }));

const there = (abs) => {
  try {
    lstatSync(abs);
    return true;
  } catch {
    return false;
  }
};

/**
 * What the head's install and ci/before-verify.sh made or changed among the paths a swap to `base` and back rewrites
 * (D-057): a tracked file of the head's they changed, and a file at a path only the base tracks. Each is saved in `dir`
 * before the swap; `restore()`, after the head's tree is written back, puts each back as it was, or removes it.
 */
export function holdMade(root, head, base, dir, copy) {
  const run = gitIn(root, dir);
  const inHead = namesAt(run, head);
  const made = [...namesAt(run, base)].filter((p) => !inHead.has(p));
  // A tracked file of the head's differs when its bytes do, hashed with no filter, so no filter the pull request's
  // attributes name runs. A file a smudge or line-ending rule rewrote reads as changed and is kept as it is.
  const changed = [];
  const files = [];
  for (const { mode, type, oid, path } of treeOf(run, head)) {
    if (type !== 'blob') continue;
    let stat = null;
    try {
      stat = insideCopy(copy, path) ? lstatSync(posix.join(copy, path)) : null;
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    // A link, a file the setup turned into something else, a mode it changed, and a path `--stdin-paths` cannot carry
    // (a line break, or a carriage return it drops) are kept as changed.
    if (!stat || !stat.isFile() || (stat.mode & 0o100 ? '100755' : '100644') !== mode || /[\r\n]/.test(path)) changed.push(path);
    else files.push({ path, oid });
  }
  if (files.length) {
    const input = files.map((f) => posix.join(copy, f.path)).join('\n');
    const oids = gitIn(root, dir)(['hash-object', '--no-filters', '--stdin-paths'], input).split('\n');
    files.forEach((f, k) => oids[k] !== f.oid && changed.push(f.path));
  }
  const held = [];
  for (const path of new Set([...changed, ...made])) {
    const from = posix.join(copy, path);
    if (insideCopy(copy, path) && there(from)) {
      const saved = posix.join(dir, 'held', path);
      mkdirSync(posix.dirname(saved), { recursive: true });
      place(from, saved);
      held.push({ path, saved });
      // A tracked file of the head's the setup removed is removed again.
    } else if (inHead.has(path)) held.push({ path, saved: null });
  }
  return {
    restore() {
      for (const { path, saved } of held) {
        const to = posix.join(copy, path);
        // The nearest folder that is there is checked first, so no folder is made through a link out of the copy.
        if (saved && nearestInside(copy, path)) mkdirSync(posix.dirname(to), { recursive: true });
        if (!insideCopy(copy, path)) continue;
        rmSync(to, { force: true, recursive: true });
        if (saved) place(saved, to);
      }
    },
  };
}
