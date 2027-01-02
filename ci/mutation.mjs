#!/usr/bin/env node
// The tests-can-fail run (dev/features/tests-can-fail.md §1, §3, §7, D-037): it diffs HEAD from its merge base with the
// default branch, copies HEAD outside the project, changes the code a new test imports, runs that test there, stops
// every process it starts, and returns the record of §3.10. The verdict (ci/checks/meta/mt1-tests-can-fail.mjs) reads
// it in the same process. No file of the project is changed or written. Run as a script, it prints the record as JSON
// and exits 2 when the run stopped. Its one argument is `--limit-seconds <n>`; when not given, the limit is the
// `time-limit-seconds` entry of ci/tests-can-fail.yaml, else 600.

import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { today } from './checks/lib/clock.mjs';
import { expiryProblem } from './checks/lib/exceptions.mjs';
import { trustedGit } from './checks/lib/manifest.mjs';
import { IN_NO_CALL } from './checks/lib/mt1-messages.mjs';
import { escapeOutput } from './checks/lib/report.mjs';
import { spans } from './checks/lib/mutants.mjs';
import { argvOf, CALL_LIMIT_MS, esc, leftMessage, listTests, reportOf, runnerEnv, setupMessage, Stop, vitestVersion } from './checks/lib/mutation-calls.mjs';
import { compareRuns, compareSet, outsideOf, reachedPackages } from './checks/lib/mutation-compare.mjs';
import { asCommitted, ATTR_LIMIT_MS, changedFiles, changedLines, defaultBranch, hiddenInDiff, isRunnableName, isTestFile, kindAt, mergeBase, NO_DEFAULT, registryText, revParse, showBlob, trackedFiles, uncommitted, writeCopy } from './checks/lib/mutation-git.mjs';
import { judge, OutOfTime } from './checks/lib/mutation-judge.mjs';
import { Groups, killPids, lastLines, namingFolder } from './checks/lib/mutation-processes.mjs';
import { byPackageOf, keptOut, newTests, safely, skippedEntry, unreportedEntry, workspacePackages } from './checks/lib/mutation-tests.mjs';
import { BY_HAND, handProofs } from './checks/lib/tests-by-hand.mjs';
import { readTestsCanFail, readTimeLimit, runnerCall, unreadableScript } from './checks/lib/runner-call.mjs';
import { isRecordedMajor } from './checks/lib/runner-output.mjs';
import { readBaseList, readList } from './checks/lib/yaml-list.mjs';

export const BUDGET_SECONDS = 120;
export const LIMIT_SECONDS = 600;
const DAY_MS = 24 * 60 * 60 * 1000;
const PREFIX = 'tests-can-fail-';
// After a signal, the run ends within this long, or the process exits without its clean-up.
export const SIGNAL_STOP_MS = 10_000;
const SIGNALS = { SIGINT: 2, SIGTERM: 15, SIGHUP: 1 };

export const emptyRecord = (limit) => ({
  head: null, base: null, seconds: 0, budget: BUDGET_SECONDS, limit, outOfTime: false, stopped: null, signal: null,
  uncommitted: 0, changedTestFiles: [], runs: [], order: [], tests: [], neverRun: [], notJudged: [], unreadable: [],
  support: [], noChange: [], notTests: [], whitespaceOnly: [], removedTestFiles: 0, mechanical: false, mechanicalSpent: false,
  excuseProblems: [], capped: [], leftProcesses: 0, compared: [], uncompared: [], byHand: [], handUnused: [],
});

// §1: each run first removes the tests-can-fail-* folders of the temporary directory more than a day old.
function sweep(now) {
  for (const name of readdirSync(tmpdir())) {
    if (!name.startsWith(PREFIX)) continue;
    const path = join(tmpdir(), name);
    try {
      if (statSync(path).isDirectory() && now - statSync(path).mtimeMs > DAY_MS) rmSync(path, { recursive: true, force: true });
    } catch {
      /* another user's, or gone */
    }
  }
}

const ENTRY_KEYS = ['id', 'expires', 'reason', 'owner'];
export const registryOf = (text) => (text === null ? [] : readList(text, ENTRY_KEYS, { strict: true }));
// A blank before the first entry of the base's copy is dropped, and its line breaks stay, so a line named is the file's.
const fromFirstLine = (text) => text.trimEnd().replace(/^\s+/, (blank) => blank.replace(/[^\n]/g, ''));
const baseRegistryOf = (text) => {
  if (text === null) return [];
  try {
    return readBaseList(fromFirstLine(text), ENTRY_KEYS);
  } catch (e) {
    throw new Error(`${e.message}. That line is in the file on the default branch, so this step cannot tell which exceptions a pull request adds. Mend it in a pull request with no new test, and merge that one first: this step stops on it too. If it is mended there already, merge the default branch into this one.`);
  }
};

/**
 * @param {{ root?: string, limitSeconds?: number }} [o]  `limitSeconds`, when given, wins over ci/tests-can-fail.yaml (§7)
 * @returns {Promise<object>} the record of §3.10, complete on every exit path
 */
export async function runMutation({ root = process.cwd(), limitSeconds, say = () => {} } = {}) {
  const started = Date.now();
  // A whole number of milliseconds: a call to git takes no other time limit.
  let deadline = started + Math.floor((limitSeconds ?? LIMIT_SECONDS) * 1000);
  const record = emptyRecord(limitSeconds ?? LIMIT_SECONDS);
  const groups = new Groups();
  const ctx = { groups, top: null, dir: null, copy: null, env: runnerEnv(), signalled: null, say };
  ctx.callLimit = () => Math.min(CALL_LIMIT_MS, deadline - Date.now());
  // §7: the commit's own limit, read before the install or any test run; a limit given to this call wins.
  ctx.setLimit = (seconds) => {
    if (limitSeconds !== undefined) return;
    record.limit = seconds;
    deadline = started + seconds * 1000;
  };
  ctx.checkpoint = (r) => {
    if (ctx.signalled) throw new Stop(`The run was stopped by ${ctx.signalled}.`);
    if (r?.timedOut && Date.now() >= deadline - 50) throw new OutOfTime();
    if (Date.now() >= deadline) throw new OutOfTime();
  };
  const handlers = Object.keys(SIGNALS).map((sig) => {
    const on = () => {
      if (ctx.signalled) return;
      ctx.signalled = sig;
      record.signal = sig;
      groups.stopAll();
      setTimeout(() => process.exit(128 + SIGNALS[sig]), SIGNAL_STOP_MS).unref();
    };
    process.on(sig, on);
    return [sig, on];
  });
  try {
    sweep(started);
    await body(root, record, ctx);
  } catch (e) {
    if (e instanceof OutOfTime) record.outOfTime = true;
    else record.stopped ??= e instanceof Stop ? e.message : `The step stopped on an error it did not foresee: ${esc(e?.message ?? e)}`;
  } finally {
    await groups.stopAll();
    if (ctx.dir) {
      const left = namingFolder(ctx.dir, ctx.top);
      if (left === null) record.stopped ??= 'pgrep could not say whether a process this check started is still running, so the run cannot show it leaves nothing running.';
      else if (left.length) {
        killPids(left);
        record.leftProcesses = left.length;
        record.stopped ??= leftMessage(left.length);
      }
      try {
        rmSync(ctx.dir, { recursive: true, force: true });
      } catch (e) {
        record.stopped ??= `The copy at ${esc(ctx.dir)} could not be removed: ${esc(e?.message ?? e)}`;
      }
    }
    for (const [sig, on] of handlers) process.off(sig, on);
    record.seconds = Math.round((Date.now() - started) / 100) / 10;
  }
  return record;
}

async function body(root, record, ctx) {
  const top = trustedGit(root, ['rev-parse', '--show-toplevel']).trim();
  ctx.top = top;
  record.head = revParse(top, 'HEAD');
  const from = defaultBranch(top);
  if (!from) throw new Stop(NO_DEFAULT);
  record.base = mergeBase(top, from, record.head);
  record.uncommitted = uncommitted(top);
  // §7: the commit's limit, read first, so a bad value stops a pull request that changes no test too.
  // One that is not a plain file stops the run, as the other two lists do (#901).
  const tracked = trackedFiles(top, record.head);
  let configText = null;
  try {
    const kind = kindAt(top, record.head, 'ci/tests-can-fail.yaml');
    if (kind === 'other') throw new Error('`ci/tests-can-fail.yaml` is not a plain file in this commit, so this step cannot read which tests it keeps out. Save it as a regular file and commit it, then run `pnpm tests-can-fail` again.');
    if (kind === 'file') configText = showBlob(top, record.head, 'ci/tests-can-fail.yaml');
    const seconds = configText === null ? null : readTimeLimit(configText);
    if (seconds !== null) ctx.setLimit(seconds);
  } catch (e) {
    throw new Stop(esc(e.message));
  }
  const { tests: changed, paths, removed, deleted } = changedFiles(top, record.base, record.head);
  record.removedTestFiles = removed;
  record.changedTestFiles = changed.map((c) => c.file);
  ctx.say(`${changed.length} changed test files, ${removed} removed or renamed away`);
  // D-057 (#685): a change outside every test file can bring new tests into a test file it did not change.
  if (!changed.length && ![...paths, ...deleted].some((p) => !isTestFile(p))) return;

  // §3.7: the registry is read from the commit; the mechanical entry counts only in the change that adds it.
  let registry;
  let before;
  try {
    registry = registryOf(registryText(top, record.head));
    before = baseRegistryOf(registryText(top, record.base, { base: true }));
  } catch (e) {
    throw new Stop(`ci/exceptions.yaml: ${esc(e.message)}`);
  }
  const day = today(top);
  const live = (id) => registry.find((e) => e.id === id && !expiryProblem(e.expires, day));
  const mechanical = live('tests-can-fail#mechanical');
  if (mechanical && before.some((e) => e.id === 'tests-can-fail#mechanical')) record.mechanicalSpent = true;
  const excused = record.mechanical = Boolean(mechanical && !record.mechanicalSpent); // also with no test on Vitest (#817)
  const mechanicalWhy = excused ? `${mechanical.reason} (until ${mechanical.expires})` : null;
  const byHand = handProofs({ top, record, mechanicalWhy });
  const excuse = (file) => {
    const entry = registry.find((e) => e.id === `tests-can-fail#${file}`);
    if (!entry) return null;
    const problem = expiryProblem(entry.expires, day);
    if (problem) record.excuseProblems.push({ file, problem });
    return problem ? null : entry;
  };

  ctx.dir = realpathSync(mkdtempSync(join(tmpdir(), PREFIX)));
  ctx.copy = join(ctx.dir, 'copy');
  ctx.say(`copying ${record.head.slice(0, 12)} to ${ctx.dir}`);
  writeCopy(top, record.head, ctx.dir, ctx.copy);
  // The files that say which packages there are and how each runs its tests are read from the copy, so they are the
  // commit's own (#695).
  const fromCommit = (path) => {
    const found = asCommitted({ root: top, rev: record.head, dir: ctx.dir, copy: ctx.copy, tracked, path });
    if (found.why) throw new Stop(esc(found.why));
    return found.paths;
  };
  const roots = ['pnpm-workspace.yaml', 'package.json'];
  roots.forEach(fromCommit);
  const packages = workspacePackages(ctx.copy);
  const manifests = packages.flatMap((p) => fromCommit(p.dir ? `${p.dir}/package.json` : 'package.json'));
  // A pull request shows a change to each of them, and to each file that takes a test out, one it deletes too.
  const hidden = hiddenInDiff(top, record.head, ctx.dir, [...new Set(['ci/tests-can-fail.yaml', 'ci/exceptions.yaml', BY_HAND, ...roots, ...manifests])], Math.min(ATTR_LIMIT_MS, ctx.callLimit()));
  if (hidden) {
    // Past the run's own limit, the run is out of time.
    ctx.checkpoint();
    throw new Stop(esc(hidden));
  }
  let config = { runs: new Map(), keepOut: [] };
  if (configText !== null) {
    try {
      config = readTestsCanFail(configText, new Set(packages.map((p) => p.name)));
    } catch (e) {
      throw new Stop(esc(e.message));
    }
  }

  // §3.3, §3.7: which changed test files can be judged at all.
  const { byPackage, stop } = byPackageOf({ changed, packages, config, excuse, live, record, byHand: byHand.test });
  if (stop) throw new Stop(`\`${esc(stop)}\` was added or changed, and no package here uses Vitest, the only test runner this step can judge.`);
  byHand.rest(changed);
  // D-057 (#685): the packages a change outside every test file reaches have their calls listed too.
  const outside = outsideOf(paths, deleted, packages);
  const listing = new Set([...byPackage.keys(), ...reachedPackages({ copy: ctx.copy, tracked, packages, outside })]);
  if (!listing.size) return;

  // §3.4: the install, then ci/before-verify.sh, whose services are kept until the run ends.
  ctx.say('installing in the copy');
  const install = await ctx.groups.run(['pnpm', '--dir', ctx.copy, 'install', '--frozen-lockfile', '--offline'], { cwd: ctx.copy, env: process.env, log: join(ctx.dir, 'install.log'), limitMs: ctx.callLimit() });
  ctx.checkpoint(install);
  if (install.status !== 0) throw new Stop(`The install in the copy of this commit failed:\n${esc(lastLines(join(ctx.dir, 'install.log')))}`);
  const versions = new Map();
  for (const pkg of listing) {
    const version = vitestVersion(ctx.copy, pkg);
    if (!isRecordedMajor(version)) throw new Stop(`\`${esc(pkg.name)}\` has Vitest ${esc(version ?? 'of no version this step can read')}, and this step was written for Vitest 4 and 5. It reads the runner's output only as recorded for those.`);
    versions.set(pkg, version);
  }
  if (tracked.has('ci/before-verify.sh')) {
    const envFile = join(ctx.dir, 'github-env');
    writeFileSync(envFile, '');
    const log = join(ctx.dir, 'setup.log');
    const setup = await ctx.groups.run(['bash', join(ctx.copy, 'ci/before-verify.sh')], { cwd: ctx.copy, env: { ...process.env, GITHUB_ENV: envFile }, log, limitMs: ctx.callLimit(), keep: true });
    ctx.checkpoint(setup);
    if (setup.status !== 0) throw new Stop(setupMessage(lastLines(log)));
    ctx.env = runnerEnv(readFileSync(envFile, 'utf8'));
  }

  // §3.5: the listing of each call, and which tests are new.
  const units = [];
  const held = [];
  const listedBy = new Map();
  for (const pkg of listing) {
    const entries = byPackage.get(pkg) ?? [];
    const scripts = config.runs.get(pkg.name) ?? (typeof pkg.json.scripts?.test === 'string' ? [pkg.json.scripts.test] : []);
    const listed = [];
    for (const script of scripts) {
      const call = runnerCall(script);
      if (call.unreadable) throw new Stop(unreadableScript(esc(pkg.name), esc(script)));
      const unit = { pkg, call, argv: argvOf(ctx.copy, pkg, call), version: versions.get(pkg) };
      record.runs.push({ package: pkg.name, call: script, version: unit.version });
      listed.push({ unit, tests: await listTests(ctx, unit) });
    }
    listedBy.set(pkg, listed);
    for (const entry of entries) {
      const by = listed.find((l) => l.tests.some((t) => t.file === entry.file));
      // Only a regular file the commit tracks is read. A symlink or a submodule with a test name, or that a run lists, is
      // a finding (§4); any other is not a test.
      if (!tracked.has(entry.file)) {
        if (by || isRunnableName(entry.file)) record.unreadable.push({ file: entry.file, reason: 'a symlink or a submodule, which this step does not read', test: true, link: true });
        else record.notTests.push({ file: entry.file });
        continue;
      }
      // A file the runner lists nothing in is never-run, even when each of its tests is skipped or todo: the step
      // cannot tell that from a file no run picks up (§3.5).
      if (!by) {
        (isRunnableName(entry.file) ? record.neverRun : record.notTests).push({ file: entry.file });
        continue;
      }
      // §3.2: a change of mode alone has nothing to judge, once a run is known to pick the file up.
      if (entry.same) continue;
      const text = readFileSync(join(ctx.copy, entry.file), 'utf8');
      const read = safely(spans, entry.file, text);
      // §4: a changed test file the step cannot read is a finding: it cannot see a test the run leaves out of it.
      if (read.unreadable) record.unreadable.push({ file: entry.file, reason: esc(read.unreadable), test: true });
      // §2, §4: `it` or `test` used in a way the step cannot follow could hide a call from it, so that is a finding too.
      if (read.unfollowed) record.unreadable.push({ file: entry.file, reason: `\`it\` or \`test\` is used in a way this step cannot follow, at line ${read.unfollowed[0]}`, test: true, lines: read.unfollowed });
      const lines = changedLines(top, record.base, record.head, entry);
      const listedHere = by.tests.filter((t) => t.file === entry.file);
      // The listing can leave a test out (one skipped before it runs; on Vitest 5, which reads files without running
      // them, any it calls by another name), so the clean run's report says which tests the file has (§3.5, #655).
      const report = excused ? null : await reportOf(ctx, { ...by.unit, file: entry.file });
      const found = newTests(report ? report.tests : listedHere, read, lines, text);
      // A test in no call the step reads, from the report or, under the mechanical excuse, the listing: a warning (§4).
      if (!read.unreadable && !found.untrusted && found.groups.some((g) => !g.read)) record.unreadable.push({ file: entry.file, reason: IN_NO_CALL });
      // §3.1: the content changed and the whitespace-blind diff shows nothing. Its tests are judged, and the summary says so.
      if (!entry.identical && !lines.added.size && !lines.removedAfter.length) record.whitespaceOnly.push({ file: entry.file });
      // A new test the clean run skips is not judged (§3.8).
      for (const g of found.groups.filter((x) => !x.run)) record.notJudged.push(skippedEntry(entry.file, g));
      for (const c of found.unreported) {
        if (excused) record.notJudged.push({ file: entry.file, name: null, why: 'mechanical', detail: mechanicalWhy });
        // A call this pull request did not change, whose text names it alone, waits for the base's run of the file at its
        // base path (#722, compareRuns). An added file has no base evidence (decision-defaults §4).
        else if (!c.untrusted && !c.skip && !c.changed && c.once && !entry.added) held.push({ unit: by.unit, file: entry.file, from: entry.from, line: c.line, text: c.text, entry: unreportedEntry(entry.file, c) });
        else record.notJudged.push(unreportedEntry(entry.file, c));
      }
      const run = found.groups.filter((g) => g.run);
      if (run.length) units.push({ ...by.unit, file: entry.file, text, expects: read.unreadable ? [] : read.expects, groups: run, first: report ?? undefined });
    }
  }

  // D-057 (#685): the test files a change outside every test file reaches, compared on the base and the head; and the
  // held calls' base runs (#722).
  const skip = (file, pkg) => (keptOut(config, pkg, file) ? 'kept-out' : live(`tests-can-fail#${file}`) ? 'excused' : null);
  const set = compareSet({ copy: ctx.copy, tracked, packages, outside, listed: listedBy, changedTests: new Set(changed.filter((c) => !c.same).map((c) => c.file)), skip });
  units.push(...await compareRuns({ ctx, record, top, set, held, excused, mechanicalWhy }));
  if (excused) {
    for (const unit of units) for (const g of unit.groups) record.notJudged.push({ file: unit.file, name: g.name, why: 'mechanical', detail: mechanicalWhy });
    return;
  }
  const own = (file) => (paths.includes(file) ? changedLines(top, record.base, record.head, { file, from: file }).added : new Set());
  await judge({ ctx, record, units, tracked, packages, changed: paths, own });
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const at = process.argv.indexOf('--limit-seconds');
  const limitSeconds = at > 0 ? Number(process.argv[at + 1]) : undefined;
  if (limitSeconds !== undefined && (!Number.isFinite(limitSeconds) || limitSeconds <= 0)) {
    process.stderr.write('--limit-seconds takes a number of seconds above 0\n');
    process.exit(2);
  }
  const record = await runMutation({ limitSeconds, say: (line) => process.stderr.write(`tests-can-fail: ${esc(line).replace(/##\[/g, '\\u0023\\u0023\\u005b')}\n`) });
  // A pull request's text in the record is printed through the report's escape, as JSON escapes.
  process.stdout.write(`${escapeOutput(JSON.stringify(record, null, 1))}\n`);
  process.exit(record.signal ? 128 + SIGNALS[record.signal] : record.stopped ? 2 : 0);
}
