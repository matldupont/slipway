// The tests-can-fail step's compare of two runs (dev/features/tests-can-fail.md §3.5, D-057, #685): a pull request
// that changes a file outside every test file can bring new tests into a test file it did not change, a row of a table
// or a file a config newly takes in. Each test file that uses such a change runs once on the base and once on the head,
// in the copy, before anything is changed for judging. A name the head's report holds more times than the base's is new.

import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, posix } from 'node:path';
import { imports, spans } from './mutants.mjs';
import { esc, listTests, reportOf, runFile, Stop } from './mutation-calls.mjs';
import { EXTENSIONS, holdMade, isRunnableName, looksLikeTest, writeTree } from './mutation-git.mjs';
import { lastLines } from './mutation-processes.mjs';
import { entryOf, newTests, packageOf, resolve, safely, skippedEntry } from './mutation-tests.mjs';
import { nameCounts } from './runner-output.mjs';

const DEP_KEYS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
// A file outside every package that changes how every package's tests run (the owner's answer, 2026-12-01, D-057):
// the root's package.json, the workspace file, a runner or TypeScript config at the root, ci/before-verify.sh, or a
// tracked env file. Any other file outside every package compares nothing.
const ROOT_FILES = [/^package\.json$/, /^pnpm-workspace\.yaml$/, /^(?:vitest|vite)\.config\.[^/]+$/, /^vitest\.workspace\.[^/]+$/, /^tsconfig[^/]*\.json$/, /^ci\/before-verify\.sh$/, /(?:^|\/)\.env[^/]*$/];
// A runner config inside a package: its tests are compared whole, as for any file no test imports.
const CONFIG = /(?:^|\/)(?:vitest|vite)\.(?:config|workspace)\.[^/]+$/;
// A call this step does not follow: a test reaching code through one is compared whenever code changed.
const UNSEEN = /\bimport\s*\(|\brequire\s*\(|\bimport\.meta\.glob\b|\bimport(?:Actual|Mock)\b|\bcreateRequire\b/;
// A file that holds words for a person, not code or data a test reads: it alone never compares a test file this step
// cannot follow.
const WORDS = /\.(?:md|markdown|txt|rst|adoc)$/i;
// A file a framework compiles, whose imports this step does not read.
const COMPILED = /\.(?:vue|svelte|astro|mdx)$/;

const isSource = (path) => EXTENSIONS.some((e) => path.endsWith(e));
export const isRootFile = (path) => ROOT_FILES.some((r) => r.test(path));

/**
 * Which of the packages' tests a change outside every test file reaches. `whole` holds each package whose every test
 * file is compared; `sources` the changed files that are not test files, a helper or table under a test name included,
 * that a test file may use, in any package; `helpers` the changed test files, which a test file that imports one is
 * compared for too.
 */
export function outsideOf(paths, deleted, packages) {
  const whole = new Set();
  const sources = [];
  const helpers = [];
  for (const path of [...paths, ...deleted]) {
    const pkg = packageOf(packages, path);
    if (isRunnableName(path)) {
      if (pkg) helpers.push(path);
      continue;
    }
    if (!pkg) {
      if (isRootFile(path)) for (const p of packages) if (p.vitest) whole.add(p);
      continue;
    }
    // A deleted file, a file that is not source, or a runner config: its package's tests are compared whole. A test file
    // in another package that imports it is compared too.
    if ((deleted.includes(path) || !isSource(path) || CONFIG.test(path)) && pkg.vitest) whole.add(pkg);
    sources.push(path);
  }
  return { whole, sources, helpers };
}

/**
 * The files one test file reaches through its imports, with no depth cap, into the workspace packages it imports by
 * name too, and those packages. `unseen` when the step cannot follow all of them: an import it cannot resolve (an alias,
 * a generated file), a file it cannot read, a file a framework compiles, or a dynamic `import()`, a `require()` or a
 * glob.
 */
export function reachOf({ copy, tracked, packages, testFile, cache }) {
  const files = new Set([testFile]);
  const named = new Set();
  let unseen = false;
  // A dependency the install provides; one a link or the workspace provides under another name is not followed.
  const deps = (json) => (json && typeof json === 'object' ? DEP_KEYS.flatMap((k) => (json[k] && typeof json[k] === 'object' ? Object.entries(json[k]).filter(([, v]) => !/^(?:workspace|link|file|portal):/.test(String(v))).map(([n]) => n) : [])) : []);
  let rootJson = null;
  try {
    rootJson = JSON.parse(readFileSync(join(copy, 'package.json'), 'utf8'));
  } catch {
    /* none */
  }
  const rootDeps = deps(rootJson);
  const knownBy = new Map();
  const known = (file) => {
    const pkg = packageOf(packages, file);
    if (!knownBy.has(pkg)) knownBy.set(pkg, new Set([...deps(pkg?.json), ...rootDeps]));
    return knownBy.get(pkg);
  };
  const bare = (s) => (s.startsWith('@') ? s.split('/').slice(0, 2).join('/') : s.split('/')[0]);
  const edges = (file) => {
    if (cache.has(file)) return cache.get(file);
    let text;
    try {
      text = readFileSync(join(copy, file), 'utf8');
    } catch {
      text = null;
    }
    const specs = text === null ? { unreadable: true } : safely(imports, file, text);
    const out = specs.unreadable ? { unseen: true, specs: [] } : { unseen: UNSEEN.test(text), specs };
    cache.set(file, out);
    return out;
  };
  const queue = [testFile];
  const reach = (target) => {
    if (!target) unseen = true;
    else if (!files.has(target)) {
      files.add(target);
      if (isSource(target)) queue.push(target);
      else if (COMPILED.test(target)) unseen = true;
    }
  };
  while (queue.length) {
    const file = queue.shift();
    const e = edges(file);
    if (e.unseen) unseen = true;
    for (const spec of e.specs) {
      if (spec.startsWith('.')) {
        reach(resolve(tracked, file, spec));
        continue;
      }
      const pkg = packages.find((p) => p.name && p.dir !== '' && (spec === p.name || spec.startsWith(`${p.name}/`)));
      if (pkg) {
        named.add(pkg);
        const at = posix.join(pkg.dir, 'package.json');
        reach(spec === pkg.name ? entryOf(tracked, pkg) : resolve(tracked, at, `./${spec.slice(pkg.name.length + 1)}`));
      } else if (!(spec.startsWith('node:') || builtinModules.includes(spec) || bare(spec) === 'vitest' || known(file).has(bare(spec)))) unseen = true;
    }
  }
  return { files, named, unseen };
}

// The changed files one test file's reach holds: a changed test file only when the test file imports it, any other
// changed file also when the test file imports its workspace package by name.
const hitsOf = (r, sources, helpers, packages) => [...sources.filter((s) => r.files.has(s) || r.named.has(packageOf(packages, s))), ...helpers.filter((h) => r.files.has(h))];

/**
 * The test files to compare: each listed one this pull request did not change, that a change outside every test file
 * reaches, with why. `listed` maps a package to its calls' listings; `skip(file, pkg)` gives `kept-out` or `excused`
 * for a file the owner took out, which is named with that reason and not run.
 */
export function compareSet({ copy, tracked, packages, outside, listed, changedTests, skip }) {
  const { whole, sources, helpers } = outside;
  const used = [...sources, ...helpers];
  const code = sources.some((s) => !WORDS.test(s));
  const picked = new Map();
  const cache = new Map();
  const reached = new Set();
  const pick = (pkg, unit, file, why) => picked.set(file, { unit, file, why, out: skip(file, pkg) || null });
  for (const [pkg, calls] of listed) {
    for (const { unit, tests } of calls) {
      for (const file of new Set(tests.map((t) => t.file))) {
        if (picked.has(file) || changedTests.has(file)) continue;
        if (whole.has(pkg)) {
          pick(pkg, unit, file, 'package');
          continue;
        }
        if (!used.length) continue;
        const r = reachOf({ copy, tracked, packages, testFile: file, cache });
        const hits = hitsOf(r, sources, helpers, packages);
        for (const s of hits) reached.add(s);
        if (hits.length) pick(pkg, unit, file, 'imports');
        else if (r.unseen && code) pick(pkg, unit, file, 'unseen');
      }
    }
  }
  // A changed source file no test file reaches: its package's every test file is compared, since a test can use it in
  // a way this step does not follow.
  const unreached = new Set(sources.filter((s) => !reached.has(s)).map((s) => packageOf(packages, s)).filter((p) => p?.vitest));
  for (const [pkg, calls] of listed) {
    if (!unreached.has(pkg)) continue;
    for (const { unit, tests } of calls) {
      for (const file of new Set(tests.map((t) => t.file))) {
        if (!picked.has(file) && !changedTests.has(file)) pick(pkg, unit, file, 'package');
      }
    }
  }
  return [...picked.values()];
}

/**
 * The packages whose calls are listed for the compare, read before the install: each package compared whole, each
 * package of a changed source no test file reaches, and each one holding a file under a test name that reaches a changed
 * file, or that the step cannot follow when code changed. A package nothing here reaches is not installed for or listed.
 */
export function reachedPackages({ copy, tracked, packages, outside }) {
  const { whole, sources, helpers } = outside;
  const out = new Set(whole);
  const used = [...sources, ...helpers];
  const code = sources.some((s) => !WORDS.test(s));
  if (!used.length) return out;
  const cache = new Map();
  const reached = new Set();
  for (const file of tracked) {
    const pkg = packageOf(packages, file);
    if (!pkg?.vitest || !looksLikeTest(file) || !isSource(file)) continue;
    const r = reachOf({ copy, tracked, packages, testFile: file, cache });
    const hits = hitsOf(r, sources, helpers, packages);
    for (const s of hits) reached.add(s);
    if (hits.length || (r.unseen && code)) out.add(pkg);
  }
  for (const s of sources) {
    const pkg = packageOf(packages, s);
    if (!reached.has(s) && pkg?.vitest) out.add(pkg);
  }
  return out;
}

const again = 'then run `pnpm tests-can-fail` again';
const ways = (file) => `Make it load on the base branch, or excuse \`${esc(file)}\` in \`ci/exceptions.yaml\` with \`id: tests-can-fail#${esc(file)}\` and a date, ${again}.`;

// One run on the base: hung, no report, or a file that did not load is never a pass.
async function baseCounts(ctx, unit, file) {
  const r = await runFile(ctx, { ...unit, file });
  if (r.hung) throw new Stop(`The run of \`${esc(file)}\` on the base branch did not finish in its limit, so this step cannot tell which of its tests a change outside every test file adds. ${ways(file)}`);
  if (r.none) throw new Stop(`The test runner wrote no report of \`${esc(file)}\` on the base branch, so this step cannot tell which of its tests a change outside every test file adds. ${ways(file)}\n${esc(lastLines(r.log))}`);
  if (!r.loaded) throw new Stop(`The run of \`${esc(file)}\` on the base branch did not load it, so this step cannot tell which of its tests a change outside every test file adds. ${ways(file)}\n${esc(lastLines(r.log))}`);
  return nameCounts(r.tests);
}

/**
 * The two runs and what they find (D-057): the base's tracked files written over the copy, each compared file listed
 * and run there, the head's written back, then each run on the head. Both finish before anything is changed for
 * judging. Returns the units to judge; `record.compared` names each file compared.
 */
export async function compareRuns({ ctx, record, top, set: all, excused, mechanicalWhy }) {
  // A file the owner kept out or excused is named with that reason, and not run.
  for (const { unit, file, out } of all) if (out) record.compared.push({ file, package: unit.pkg.name, why: out, newNames: null });
  const set = all.filter((s) => !s.out);
  if (!set.length) return [];
  ctx.say(`comparing ${set.length} test files on the base and the head for a change outside every test file`);
  // What the head's install and setup made or changed, kept for the head's runs (the base run is the base's tracked files).
  const held = holdMade(top, record.head, record.base, ctx.dir, ctx.copy);
  writeTree(top, record.base, ctx.dir, ctx.copy, record.head);
  const base = new Map();
  const listedAtBase = new Map();
  for (const { unit, file } of set) {
    if (!listedAtBase.has(unit)) listedAtBase.set(unit, new Set((await listTests(ctx, unit)).map((t) => t.file)));
    // A file the base's call does not list (a config that newly takes it in): every test in it is new.
    base.set(file, listedAtBase.get(unit).has(file) ? await baseCounts(ctx, unit, file) : new Map());
  }
  writeTree(top, record.head, ctx.dir, ctx.copy, record.base);
  held.restore();
  const units = [];
  for (const { unit, file, why } of set) {
    const report = await reportOf(ctx, { ...unit, file });
    const was = base.get(file);
    const counts = nameCounts(report.tests);
    // A name the head holds more times than the base: every row of it is judged, since a name cannot say which is new.
    const grew = new Set([...counts].filter(([name, n]) => n > (was.get(name) ?? 0)).map(([name]) => name));
    record.compared.push({ file, package: unit.pkg.name, why, newNames: grew.size });
    if (!grew.size) continue;
    const text = readFileSync(join(ctx.copy, file), 'utf8');
    const read = safely(spans, file, text);
    const found = newTests(report.tests.filter((t) => grew.has(t.name)), read, { added: new Set(), removedAfter: [] }, text);
    for (const g of found.groups.filter((x) => !x.run)) record.notJudged.push(skippedEntry(file, g));
    const run = found.groups.filter((g) => g.run);
    if (!run.length) continue;
    if (excused) {
      for (const g of run) record.notJudged.push({ file, name: g.name, why: 'mechanical', detail: mechanicalWhy });
      continue;
    }
    units.push({ ...unit, file, text, expects: read.unreadable ? [] : read.expects, groups: run, first: report });
  }
  return units;
}
