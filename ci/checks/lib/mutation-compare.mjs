// The tests-can-fail step's compare of two runs (dev/features/tests-can-fail.md §3.5, D-057, #685): a pull request
// that changes a file outside every test file can bring new tests into a test file it did not change, a row of a table
// or a file a config newly takes in. Each test file that uses such a change runs once on the base and once on the head,
// in the copy, before anything is changed for judging. A name the head's report holds more times than the base's is new.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spans } from './mutants.mjs';
import { HELD_OUT_OF_TIME } from './mt1-messages.mjs';
import { reportOf } from './mutation-calls.mjs';
import { baseListing, baseRun, onBase, outAtBase } from './mutation-base.mjs';
import { OutOfTime } from './mutation-judge.mjs';
import { isRunnableName, isTestFile, looksLikeTest } from './mutation-git.mjs';
import { narrowed } from './mutation-narrow.mjs';
import { hitsOf, isSource, reachOf } from './mutation-reach.mjs';
import { mocksOf, runnerReach } from './mutation-runner-files.mjs';
import { newTests, packageOf, safely, skippedEntry } from './mutation-tests.mjs';
import { nameCounts } from './runner-output.mjs';

// A file outside every package that changes how every package's tests run (the owner's answer, 2026-12-01, D-057):
// the root's package.json, the workspace file, a runner or TypeScript config at the root, ci/before-verify.sh, or a
// tracked env file. Any other file outside every package compares nothing.
const ROOT_FILES = [/^package\.json$/, /^pnpm-workspace\.yaml$/, /^(?:vitest|vite)\.config\.[^/]+$/, /^vitest\.workspace\.[^/]+$/, /^tsconfig[^/]*\.json$/, /^ci\/before-verify\.sh$/, /(?:^|\/)\.env[^/]*$/];
// A runner config inside a package: its tests are compared whole, as for any file no test imports.
const CONFIG = /(?:^|\/)(?:vitest|vite)\.(?:config|workspace)\.[^/]+$/;
export const isRootFile = (path) => ROOT_FILES.some((r) => r.test(path));

/**
 * Which of the packages' tests a change outside every test file reaches. `whole` maps each package whose every test
 * file is compared to the changed files that ask for it; `sources` the changed files that are not test files, a helper
 * or table under a test name included, that a test file may use, in any package; `helpers` the changed test files, which
 * a test file that imports one is compared for too.
 */
export function outsideOf(paths, deleted, packages) {
  const whole = new Map();
  const ask = (pkg, path) => whole.set(pkg, [...(whole.get(pkg) ?? []), path]);
  const sources = [];
  const helpers = [];
  for (const path of [...paths, ...deleted]) {
    const pkg = packageOf(packages, path);
    if (isTestFile(path)) {
      if (pkg) helpers.push(path);
      continue;
    }
    if (!pkg) {
      if (isRootFile(path)) for (const p of packages) if (p.vitest) ask(p, path);
      continue;
    }
    // A deleted file, a file that is not source, or a runner config: its package's tests are compared whole. A test file
    // in another package that imports it is compared too.
    if ((deleted.includes(path) || !isSource(path) || CONFIG.test(path)) && pkg.vitest) ask(pkg, path);
    sources.push(path);
  }
  return { whole, sources, helpers };
}

/**
 * The change with what the runner itself loads counted (#847): a package whose runner config, a file that config names
 * or imports, or a file under `__mocks__/` reaches a changed file is compared whole, since the runner can hand it to every
 * test. So is one with a config this step cannot follow, once a file outside every test file changed. `blind` holds
 * the packages that are never compared less, and `mocks` what each package's mocks reach (mutation-narrow.mjs). `scriptsOf(pkg)` gives a package's calls.
 */
export function withRunnerFiles({ copy, tracked, packages, outside, scriptsOf }) {
  const { sources, helpers } = outside;
  const whole = new Map(outside.whole);
  const blind = new Set();
  const cache = new Map();
  // `null` holds the mocks of no package, at the repository's root.
  const mocks = new Map([[null, mocksOf({ copy, tracked, packages, pkg: null, cache })]]);
  for (const pkg of sources.length || helpers.length ? packages : []) {
    mocks.set(pkg, mocksOf({ copy, tracked, packages, pkg, cache }));
    if (!pkg.vitest) continue;
    const r = runnerReach({ copy, tracked, packages, pkg, scripts: scriptsOf(pkg), cache });
    const by = [...new Set([...(whole.get(pkg) ?? []), ...(r.unseen ? sources : []), ...hitsOf(r, outside, packages), ...hitsOf(mocks.get(pkg), outside, packages)])];
    if (by.length) whole.set(pkg, by);
    if (r.blind) blind.add(pkg);
  }
  return { ...outside, whole, blind, mocks };
}

/**
 * The one rule for which files a change picks (#847), read by the listing of packages and the picking of test files:
 * what one file reaches of the change (`hits`), and why it is picked (null when it is not). `was` is the same answer
 * without the two later kinds of import (reachOf's `plain`): it decides which packages are listed, and what counts as
 * reached, so that following more never lists or compares less by itself. `reached` holds the changed files the file stands
 * for a test of: only a file under a test name does, and another one a call lists is compared, and leaves the changed
 * file's package compared whole.
 */
function reader({ copy, tracked, packages, outside }) {
  const cache = new Map();
  const answers = new Map();
  const rule = (r) => {
    const hits = hitsOf(r, outside, packages);
    return { hits, why: hits.length ? 'imports' : r.unseen && outside.sources.length ? 'unseen' : null };
  };
  return (file) => {
    if (!answers.has(file)) {
      const r = reachOf({ copy, tracked, packages, testFile: file, cache });
      const was = rule(r.plain);
      answers.set(file, { ...r, ...rule(r), was, reached: underTestName(file) ? was.hits : [] });
    }
    return answers.get(file);
  };
}
const underTestName = (file) => isSource(file) && (looksLikeTest(file) || isRunnableName(file));

/**
 * The test files to compare (`picked`): each listed one this pull request did not change, that a change outside every test
 * file reaches, with why and `by`, the changed files that picked it (#847). `listed` maps a package to its calls' listings;
 * `skip(file, pkg)` gives `kept-out` or `excused` for a file the owner took out, which is named with that reason and not
 * run. `less` names what was compared less for, only where a test file was left out by it: a changed source file
 * (`own-test`, `browser-test`), with the test files of its package that were not compared (`left`); and a test file (`exports`,
 * `raw-text`) that uses no changed file, once that later kind of import is followed. `by` holds the changed files the cause
 * rests on: the source's own changed tests, or the changed source files the test file was compared for before.
 */
export function compareSet({ copy, tracked, packages, outside, listed, changedTests, skip }) {
  const { whole, sources, helpers } = outside;
  const read = reader({ copy, tracked, packages, outside });
  const picked = new Map();
  const reached = new Set();
  const followed = [];
  const pick = (pkg, unit, file, why, by) => picked.set(file, { unit, file, why, by, out: skip(file, pkg) || null });
  const unchanged = function* (pkg) {
    for (const { unit, tests } of listed.get(pkg)) for (const file of new Set(tests.map((t) => t.file))) if (!picked.has(file) && !changedTests.has(file)) yield { unit, file };
  };
  for (const pkg of listed.keys()) {
    for (const { unit, file } of unchanged(pkg)) {
      if (whole.has(pkg)) {
        pick(pkg, unit, file, 'package', whole.get(pkg));
        continue;
      }
      if (!sources.length && !helpers.length) continue;
      const r = read(file);
      for (const s of r.reached) reached.add(s);
      if (r.why) pick(pkg, unit, file, r.why, r.hits.length ? r.hits : sources);
      else if (r.was.why) followed.push({ file, pkg });
    }
  }
  // A changed source file no unchanged test file reaches: its package's every test file is compared, since a test can use
  // it in a way this step does not follow. In the two cases of mutation-narrow.mjs only a test file that can read files is.
  const unreached = sources.filter((s) => !reached.has(s));
  const cases = narrowed({ copy, tracked, packages, outside, listed, changedTests, skip, unreached, read, isTest: underTestName });
  const less = [];
  for (const pkg of listed.keys()) {
    const mine = pkg.vitest ? unreached.filter((s) => packageOf(packages, s) === pkg) : [];
    const by = mine.filter((s) => !cases.has(s));
    const left = new Set();
    for (const { unit, file } of mine.length ? unchanged(pkg) : []) {
      if (by.length) pick(pkg, unit, file, 'package', by);
      else if (read(file).reads.any) pick(pkg, unit, file, 'reads', mine);
      else if (!skip(file, pkg)) left.add(file);
    }
    if (left.size) for (const s of mine) less.push({ file: s, package: pkg.name, ...cases.get(s), left: [...left] });
  }
  for (const { file, pkg } of followed) if (!picked.has(file) && !skip(file, pkg)) less.push({ file, package: pkg.name, cause: read(file).later, by: sources, left: [file] });
  return { picked: [...picked.values()], less };
}

/**
 * The packages whose calls are listed for the compare, read before the install: each package compared whole, each
 * package of a changed source file, since only the listing shows which test files reach it (#847), and each one holding a
 * file under a test name that reaches a changed file, or that the step cannot follow when code changed. A package nothing
 * here reaches is not installed for or listed.
 */
export function reachedPackages({ copy, tracked, packages, outside }) {
  const { whole, sources, helpers } = outside;
  const out = new Set(whole.keys());
  if (!sources.length && !helpers.length) return out;
  for (const s of sources) if (packageOf(packages, s)?.vitest) out.add(packageOf(packages, s));
  const read = reader({ copy, tracked, packages, outside });
  for (const file of tracked) {
    const pkg = packageOf(packages, file);
    if (pkg?.vitest && !out.has(pkg) && underTestName(file) && read(file).was.why) out.add(pkg);
  }
  return out;
}

// One run on the base: hung, no report, or a file that did not load is never a pass (baseRun).
async function baseCounts(ctx, unit, file) {
  return nameCounts((await baseRun(ctx, unit, file, 'which of its tests a change outside every test file adds')).tests);
}

/**
 * The two runs and what they find (D-057): the base's tracked files written over the copy, each compared file listed
 * and run there, and each of `held`'s changed test files for #722's relief (outAtBase), the head's written back, then
 * each compared file run on the head. Both finish before anything is changed for judging. Returns the units to judge;
 * `record.compared` names each file compared, and `record.notJudged` gets each held call's entry. When time runs out,
 * `record.uncompared` names each file whose two runs did not both end, the held calls stay `left-out` unless their base
 * runs had all ended, and judge() marks every new test `out-of-time` (#847).
 */
export async function compareRuns({ ctx, record, top, set: { picked: all, less }, held = [], excused, mechanicalWhy }) {
  record.comparedLess = less;
  // A file the owner kept out or excused is named with that reason, and not run.
  for (const { unit, file, out } of all) if (out) record.compared.push({ file, package: unit.pkg.name, why: out, newNames: null });
  const set = all.filter((s) => !s.out);
  if (!set.length && !held.length) return [];
  if (set.length) ctx.say(`comparing ${set.length} test files on the base and the head for a change outside every test file`);
  const units = [];
  const done = new Set();
  let relief = null;
  try {
    const base = new Map();
    await onBase({ ctx, record, top }, async () => {
      const listedAtBase = baseListing(ctx);
      for (const { unit, file } of set) {
        // A file the base's call does not list (a config that newly takes it in): every test in it is new.
        base.set(file, (await listedAtBase(unit)).has(file) ? await baseCounts(ctx, unit, file) : new Map());
      }
      relief = await outAtBase(ctx, held, listedAtBase);
    });
    for (const { unit, file, why } of set) {
      const report = await reportOf(ctx, { ...unit, file });
      const was = base.get(file);
      const counts = nameCounts(report.tests);
      // A name the head holds more times than the base: every row of it is judged, since a name cannot say which is new.
      const grew = new Set([...counts].filter(([name, n]) => n > (was.get(name) ?? 0)).map(([name]) => name));
      record.compared.push({ file, package: unit.pkg.name, why, newNames: grew.size });
      done.add(file);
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
  } catch (e) {
    if (!(e instanceof OutOfTime)) throw e;
    record.outOfTime = true;
    for (const { unit, file, why, by } of set) if (!done.has(file)) record.uncompared.push({ file, package: unit.pkg.name, why, by });
  }
  record.notJudged.push(...(relief ?? held.map((h) => ({ ...h.entry, detail: `${h.entry.detail}, and ${HELD_OUT_OF_TIME}` }))));
  return units;
}
