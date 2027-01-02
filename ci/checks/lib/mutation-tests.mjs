// Which tests the tests-can-fail step judges, and which code it changes for them (dev/features/tests-can-fail.md
// §3.3, §3.5, §3.6, §3.9). Reads the copy of HEAD and the parser's answers; starts nothing.

import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, posix } from 'node:path';
import { discoverWorkspace } from './workspace.mjs';
import { imports, mutants, reExports } from './mutants.mjs';
import { EXTENSIONS, looksLikeTest } from './mutation-git.mjs';
import { isSwiftTest } from './skips.mjs';
import { notRun } from './runner-output.mjs';

// §3.6: code written for the tests, never a subject. The list is closed: it changes by an edit to the Contract.
const SUPPORT_DIRS = new Set(['__tests__', '__mocks__', '__fixtures__', 'test', 'tests', 'fixtures', 'mocks']);
const SUPPORT_NAMES = new Set(['test-utils', 'factories', 'setup']);
const DEPTH = 3;
const CAP = 30;
export const NOT_SOURCE = 'not JavaScript or TypeScript';
export const READS_FILES = 'reads files';
const FS = new Set(['fs', 'node:fs', 'fs/promises', 'node:fs/promises']);

// Matched on the path inside the repository (AR-10 of the 0.3 review): where the checkout sits never makes a file support.
export function isSupport(path) {
  const parts = path.split('/');
  return parts.slice(0, -1).some((p) => SUPPORT_DIRS.has(p)) || SUPPORT_NAMES.has(parts.at(-1).split('.')[0]);
}

// A parser call that throws (a limit the parser did not foresee) reads as a file it cannot read.
export function safely(read, path, text) {
  try {
    return read(path, text);
  } catch {
    return { unreadable: 'the parser stopped on it' };
  }
}

const DEP_KEYS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
/**
 * The workspace's packages, each with its folder ('' for the root), its package.json and whether it uses Vitest. A
 * project with no workspace packages is its root package alone.
 */
export function workspacePackages(copy) {
  const ws = discoverWorkspace(copy);
  const read = (dir) => JSON.parse(readFileSync(join(copy, dir, 'package.json'), 'utf8'));
  const list = ws.packages.length ? ws.packages.map((p) => ({ name: p.name, dir: p.dir.split('\\').join('/') })) : [{ name: ws.root.name, dir: '' }];
  return list.map((p) => {
    const json = read(p.dir);
    const vitest = DEP_KEYS.some((k) => json[k] && typeof json[k] === 'object' && 'vitest' in json[k]);
    return { ...p, json, vitest };
  }).sort((a, b) => b.dir.length - a.dir.length);
}
export const packageOf = (packages, file) => packages.find((p) => p.dir === '' || file.startsWith(`${p.dir}/`)) ?? null;
export const within = (pkg, file) => (pkg.dir ? file.slice(pkg.dir.length + 1) : file);
// The `keep-out:` entry of ci/tests-can-fail.yaml that names a file or a folder above it, or undefined (§3.3).
export const keptOut = (config, pkg, file) => config.keepOut.find((k) => k.package === pkg.name && (within(pkg, file) === k.path || within(pkg, file).startsWith(`${k.path}/`)));

/**
 * §3.3, §3.7: which changed test files can be judged at all, by package; the rest go in the record. `stop` names a test
 * file, never a Swift one (#816; `byHand` sorts those, #817), when no package uses Vitest and no `tests-can-fail#other-runner` entry says so.
 */
export function byPackageOf({ changed, packages, config, excuse, live, record, byHand }) {
  const anyVitest = packages.some((p) => p.vitest);
  const byPackage = new Map();
  const notJudged = (file, why, detail = null) => record.notJudged.push({ file, name: null, why, detail });
  for (const entry of changed) {
    const { file } = entry;
    const pkg = packageOf(packages, file);
    const swift = isSwiftTest(file);
    if (!pkg && !swift) { notJudged(file, 'no-package'); continue; }
    const kept = pkg && keptOut(config, pkg, file);
    const excused = kept ? null : excuse(file);
    if (kept) notJudged(file, 'kept-out', kept.reason);
    else if (excused) notJudged(file, 'excused', `${excused.reason} (until ${excused.expires})`);
    else if (swift) byHand(entry, pkg);
    else if (pkg.vitest) byPackage.set(pkg, [...(byPackage.get(pkg) ?? []), entry]);
    else if (!/\.(?:test|spec)\.[^/]+$/.test(file)) record.notTests.push({ file });
    else if (!anyVitest && !live('tests-can-fail#other-runner')) return { byPackage, stop: file };
    else notJudged(file, 'other-runner', pkg.name);
  }
  return { byPackage, stop: null };
}

// Where the runner places a test: the offset of its line and column (both counted from 1) in the file's text, or null
// when that place is not in the text. A test belongs to the call one of whose points (spans()) is its place (#655).
export function placeIn(text) {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
  return ({ line, column }) => {
    if (!Number.isInteger(line) || !Number.isInteger(column) || line < 1 || column < 1 || line > starts.length) return null;
    const offset = starts[line - 1] + column - 1;
    return offset < (line < starts.length ? starts[line] - 1 : text.length) ? offset : null;
  };
}
// The test call a place is one of the points of, or null.
const callAt = (calls, offset) => (offset === null ? null : calls.find((c) => c.points.includes(offset)) ?? null);

/**
 * The tests of one changed test file (§3.5), from the runner's report of a clean run (or its listing, under the
 * mechanical excuse). Every one is new, each its own entry (D-057). Its place decides nothing about that: it is read
 * for the call the test belongs to, the one whose point it is, which gives the line it is named by and whether it says
 * skip. A call with no test placed in it is named, changed or not; in a file whose places are not trusted, only a
 * changed one. An entry is `run` when the clean run ran it, and
 * `skip` when its call, or a describe around it, says skip; `read` when the step found its call; `line` is its call's
 * first line, or the reported line with no call.
 * @param {Array<{ name: string, line: number, column: number, status?: string }>} reported
 * @returns {{ groups: Array<{ name: string, line: number, at: { line: number, column: number }, run: boolean, skip: boolean, read: boolean }>, untrusted: string | null, unreported: Array<{ line: number, skip: boolean, untrusted: string | null, changed: boolean, text: string, once: boolean }> }}
 */
export function newTests(reported, read, { added, removedAfter }, text) {
  const calls = read.unreadable ? [] : read.tests;
  const place = placeIn(text);
  // A file spans() trusts no place in: no test is tied to a call by its place.
  const untrusted = read.unreadable ? null : read.untrusted;
  const owner = reported.map((t) => (untrusted ? null : callAt(calls, place(t))));
  const marks = (call) => [...added].some((n) => n >= call.first && n <= call.last) || removedAfter.some((n) => n >= call.first && n + 1 <= call.last);
  const groups = reported.map((t, i) => {
    const found = owner[i];
    return { name: t.name, line: found?.first ?? t.line, at: { line: t.line, column: t.column }, run: t.status === undefined || !notRun(t.status), skip: found?.skip === true, read: Boolean(found), ...(found?.via ? { via: true } : {}), untrusted };
  });
  // A test call the runner places no test in, changed or not: gated by a condition, an empty table, or never called
  // (§3.5). In a file whose places are not trusted, such a call may have run, so only the changed ones are named.
  // `changed`: the diff touches its lines; `text`: its own; `once`: no other call has it, whitespace aside (D-057, #722).
  const own = (c) => text.slice(c.start, c.end);
  const times = new Map();
  for (const b of calls.map((c) => bare(own(c)))) times.set(b, (times.get(b) ?? 0) + 1);
  const unreported = calls.filter((c) => (!untrusted || marks(c)) && !owner.includes(c)).map((c) => ({ line: c.first, skip: c.skip === true, untrusted, changed: marks(c), text: own(c), once: times.get(bare(own(c))) === 1 }));
  for (const h of read.unreadable ? [] : read.helpers) unreported.push(...helperGaps(h, { calls, owner, untrusted, added }));
  return { groups, untrusted, unreported };
}

// A local function that makes tests (§3.5). The runner places each of its tests at the call inside the function, never
// at its use, so its uses are counted: fewer tests than uses, and a use made none. With no test at all, the calls inside
// are named already, so this adds nothing unless the diff touches a use. Never held for the base's run (`once` is
// false): the count has no text to match there. In a file whose places are not trusted, each changed use is named.
function helperGaps(helper, { calls, owner, untrusted, added }) {
  const entry = { line: helper.line, skip: false, untrusted, changed: true, text: '', once: false };
  const touched = helper.uses.filter((line) => added.has(line));
  if (untrusted) return touched.map((line) => ({ ...entry, line }));
  const own = new Set(helper.calls.map((i) => calls[i]));
  const made = owner.filter((c) => own.has(c)).length;
  const missing = helper.uses.length - made;
  return missing > 0 && (made > 0 || touched.length > 0) ? [{ ...entry, helper: { name: helper.name, missing, uses: helper.uses.length } }] : [];
}

// A call's text with its whitespace taken out: texts that differ only in whitespace are one text (#722).
export const bare = (text) => text.replace(/\s+/g, '');
// §3.8: a new test the clean run skips is the owner's skip only when its own call, or a describe around it, says so;
// any other is narrowed, a reason the owner did not give. In a file whose places are not trusted, its call is unknown.
export const skippedEntry = (file, g) => (g.untrusted
  ? { file, name: g.name, why: 'narrowed', detail: `this step cannot tell whether its call says skip, since ${g.untrusted} in the file moves where the runner says a test is` }
  : g.skip
  ? { file, name: g.name, why: 'skipped', detail: null }
  : { file, name: g.name, why: 'narrowed', detail: g.read && !g.via ? 'the run skips it, and its call holds no skip' : 'the run skips it, in a call this step cannot read for a skip' });
// §3.5: a call the runner reports no test in is named by its line, by the same rule; in a file whose places are not
// trusted, every changed call is, since the step cannot tell.
export const unreportedEntry = (file, c) => (c.untrusted
  ? { file, name: null, why: 'narrowed', detail: `this step cannot tell whether the runner ran a test in the call at line ${c.line}, since ${c.untrusted} in the file moves where the runner says a test is` }
  : c.helper
  ? { file, name: null, why: 'narrowed', detail: `the runner reports no test for ${c.helper.missing} of the ${c.helper.uses} uses of \`${c.helper.name}\`, the function at line ${c.line} that makes them` }
  : c.skip
  ? { file, name: null, why: 'skipped', detail: `the runner reports no test in the call at line ${c.line}, which says skip` }
  : { file, name: null, why: 'narrowed', detail: `the runner reports no test in the call at line ${c.line}` });

// A relative import, resolved to a tracked file inside the repository: as written, with each extension, `.js` read as
// its TypeScript source, or as a folder's index.
export function resolve(tracked, fromFile, spec) {
  const target = posix.normalize(posix.join(posix.dirname(fromFile), spec));
  if (target === '..' || target.startsWith('../') || posix.isAbsolute(target)) return null;
  if (tracked.has(target)) return target;
  const bare = target.replace(/\.(?:[cm]?js|jsx)$/, '');
  for (const b of new Set([target, bare])) for (const e of EXTENSIONS) if (tracked.has(b + e)) return b + e;
  for (const e of EXTENSIONS) if (tracked.has(`${target}/index${e}`)) return `${target}/index${e}`;
  return null;
}

export function entryOf(tracked, pkg) {
  const exp = pkg.json.exports;
  const dot = typeof exp === 'string' ? exp : exp?.['.'];
  const named = [typeof dot === 'string' ? dot : dot?.import ?? dot?.default, pkg.json.module, pkg.json.main].filter((x) => typeof x === 'string');
  const at = posix.join(pkg.dir || '.', 'package.json');
  for (const c of [...named, 'src/index', 'index']) {
    const found = resolve(tracked, at, `./${c.replace(/^\.\//, '')}`);
    if (found) return found;
  }
  return null;
}

/**
 * The subjects of one test file (§3.6), each with the changes it can get, and what was dropped and why.
 * @returns {{ pools: Array<{ file: string, text: string, list: object[] }>, support: string[], unreadable: Array<{ file: string, reason: string }>, nothing: string[], followed: number, readsFiles: boolean }}
 */
export function subjectsOf({ copy, tracked, packages, changed, testFile, testText }) {
  const found = new Set();
  const support = new Set();
  // §3.6 (#659): the subjects the test reaches without a helper are found first; then each support file met is followed,
  // and what it adds is a helper subject, tried after every change to the others (queueOf).
  const pending = [];
  const viaHelper = new Set();
  let helperPhase = false;
  const read = (file) => readFileSync(join(copy, file), 'utf8');
  // A source file this pull request changed, tracked, and neither a test nor support: a subject the change can reach.
  const product = (f) => !looksLikeTest(f) && !isSupport(f) && EXTENSIONS.some((e) => f.endsWith(e)) && tracked.has(f);
  const take = (file, depth) => {
    if (!file || found.has(file) || support.has(file) || looksLikeTest(file) && !isSupport(file)) return;
    // Test support is never a subject, but a path to the product code it imports.
    if (isSupport(file)) {
      support.add(file);
      if (depth < DEPTH) pending.push([file, depth]);
      return;
    }
    found.add(file);
    if (helperPhase) viaHelper.add(file);
    if (depth >= DEPTH) return;
    const paths = safely(reExports, file, read(file));
    if (Array.isArray(paths)) for (const spec of paths) take(resolve(tracked, file, spec), depth + 1);
  };
  // An import of a workspace package by its name: the package's source files this pull request changed, or its entry.
  function byName(spec, depth) {
    const pkg = packages.find((p) => p.name && p.dir !== '' && (spec === p.name || spec.startsWith(`${p.name}/`)));
    if (!pkg) return;
    const own = changed.filter((f) => f.startsWith(`${pkg.dir}/`) && product(f));
    for (const f of own.length ? own : [entryOf(tracked, pkg)]) take(f, depth);
  }
  const specs = safely(imports, testFile, testText);
  // §5: a test that imports no source file and reads files is told to excuse itself, not to import by a relative path.
  // Only when nothing else it imports could be source: Node's own modules, vitest, or a dependency its package or the
  // root names. An alias (`@/lib/x`) is none of these, so a test importing its code that way keeps the import fix.
  // The root's package.json is read itself: a workspace's package list leaves the root out.
  const rootJson = (() => {
    try {
      return JSON.parse(read('package.json'));
    } catch {
      return null;
    }
  })();
  const named = (json) => (json && typeof json === 'object' ? DEP_KEYS.flatMap((k) => (json[k] && typeof json[k] === 'object' ? Object.keys(json[k]) : [])) : []);
  const deps = new Set([...named(packageOf(packages, testFile)?.json), ...named(rootJson)]);
  const bare = (s) => (s.startsWith('@') ? s.split('/').slice(0, 2).join('/') : s.split('/')[0]);
  const outside = (s) => s.startsWith('node:') || builtinModules.includes(s) || bare(s) === 'vitest' || deps.has(bare(s));
  const readsFiles = Array.isArray(specs) && specs.some((s) => FS.has(s)) && specs.every((s) => !s.startsWith('.') && outside(s));
  // A test file whose imports cannot be read has none followed; it is named, and what is beside it still counts.
  const unreadable = specs.unreadable ? [{ file: testFile, reason: specs.unreadable }] : [];
  for (const spec of Array.isArray(specs) ? specs : []) {
    if (spec.startsWith('.')) take(resolve(tracked, testFile, spec), 0);
    else byName(spec, 0);
  }
  const beside = testFile.replace(/\.(?:test|spec)(\.[^./]+)$/, '$1');
  if (beside !== testFile) take(resolve(tracked, testFile, `./${posix.basename(beside)}`), 0);
  helperPhase = true;
  while (pending.length) {
    const [file, depth] = pending.shift();
    const specs = safely(imports, file, read(file));
    for (const spec of Array.isArray(specs) ? specs : []) {
      if (!spec.startsWith('.')) {
        byName(spec, depth + 1);
        continue;
      }
      // Only source a helper imports leads anywhere: a style, data or image file it loads is not product code.
      const target = resolve(tracked, file, spec);
      if (!target || !EXTENSIONS.some((e) => target.endsWith(e))) continue;
      take(target, depth + 1);
      if (isSupport(target) || looksLikeTest(target)) continue;
      // A product file a helper imports adds itself, and what this pull request changed in its package.
      const pkg = packageOf(packages, target);
      if (pkg) for (const f of changed.filter((x) => product(x) && packageOf(packages, x) === pkg)) take(f, depth + 1);
    }
  }
  const pools = [];
  const nothing = [];
  for (const file of found) {
    const text = read(file);
    const list = safely(mutants, file, text);
    if (list.unreadable) unreadable.push({ file, reason: list.unreadable });
    else if (!list.length) nothing.push(file);
    else pools.push({ file, text, list, helper: viaHelper.has(file) });
  }
  return { pools, support: [...support], unreadable, nothing, followed: found.size + support.size + (specs.unreadable ? 1 : 0), readsFiles };
}

// Why a test file with no subject left has its new tests not judged (§3.6).
export function whyNoSubject({ followed, support, unreadable, nothing }) {
  if (!followed) return 'no-subject';
  if (support.length === followed) return 'support-only';
  if (unreadable.some((u) => u.reason !== NOT_SOURCE)) return 'could-not-be-parsed';
  if (unreadable.length) return 'other-language';
  return nothing.length ? 'no-change-to-make' : 'no-subject';
}

/**
 * The changes to try for one test file (§3.9): `body` changes first, then the rest, the pull request's own lines first
 * within each, taking turns across the subjects; at most 30 of each. A helper subject (§3.6) comes after every change to
 * the subjects the test reaches without a helper, in the turns of each kind they leave. Also how many of each kind there were.
 * @param {(file: string) => Set<number>} ownLines  the lines the change adds to a subject
 */
export function queueOf(pools, ownLines) {
  const sorted = pools.map((p) => {
    const own = ownLines(p.file);
    return { pool: p, list: [...p.list].sort((a, b) => Number(own.has(b.line)) - Number(own.has(a.line))) };
  });
  const turns = (pick, helper, cap) => {
    const these = sorted.filter((s) => Boolean(s.pool.helper) === helper);
    const lists = these.map((s) => s.list.filter(pick));
    const queue = [];
    for (let i = 0; queue.length < cap && lists.some((l) => l[i]); i += 1) {
      for (let k = 0; k < lists.length && queue.length < cap; k += 1) if (lists[k][i]) queue.push({ pool: these[k].pool, change: lists[k][i] });
    }
    return queue;
  };
  const isBody = (c) => c.kind === 'body';
  const notBody = (c) => !isBody(c);
  // §3.6 (#659): a helper subject has only the turns the test's own subjects leave, after every one of their changes.
  const ownBody = turns(isBody, false, CAP);
  const ownOther = turns(notBody, false, CAP);
  const queue = [...ownBody, ...ownOther, ...turns(isBody, true, CAP - ownBody.length), ...turns(notBody, true, CAP - ownOther.length)];
  const body = pools.reduce((n, p) => n + p.list.filter(isBody).length, 0);
  const other = pools.reduce((n, p) => n + p.list.length, 0) - body;
  return { queue, body, other };
}
