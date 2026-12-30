// Which files the test runner loads for a package besides its test files (dev/features/tests-can-fail.md §3.5, #847): its
// config, the files that config imports, the setup files and other options it names, what a flag of the package's call
// names, and the files under `__mocks__/`. A change one of them reaches can reach every test file of the package.

import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { runnerOptions } from './mutants.mjs';
import { EXTENSIONS } from './mutation-git.mjs';
import { isSource, reachOf } from './mutation-reach.mjs';
import { packageOf, resolve, safely } from './mutation-tests.mjs';
import { runnerCall } from './runner-call.mjs';

const CONFIG_NAME = /^(?:vitest|vite)\.config\.(?:[cm]?[jt]s)$/;
// Vitest's own environments, each loaded from the install.
const ENVIRONMENTS = new Set(['node', 'jsdom', 'happy-dom', 'edge-runtime']);
const LOADER_FLAG = /^(?:--import|--require|-r|--loader|--experimental-loader|--setupFiles|--globalSetup|--runner|--environment|--snapshotEnvironment|--snapshotSerializers)$/;
const folderOf = (file) => (posix.dirname(file) === '.' ? '' : posix.dirname(file));
const camel = (flag) => flag.replace(/(?<=^--.+)-([a-z])/g, (_, c) => c.toUpperCase());

// The configs of the nearest folder that has one, from the package's up to the root, as Vitest looks for its own. Every
// one there counts, since `vitest.config` often builds on `vite.config`.
function configsOf(tracked, dir) {
  for (let at = dir; ; at = folderOf(at)) {
    const found = [...tracked].filter((f) => folderOf(f) === at && CONFIG_NAME.test(posix.basename(f)));
    if (found.length || at === '') return found;
  }
}

// What a call's words name: the config it gives, the files its flags load, and whether a flag moves the folder paths
// start from. A call this step cannot read stops the run once its package is listed.
function flagsOf(script) {
  const out = { configs: [], loads: [], unread: false };
  const call = runnerCall(script);
  if (call.unreadable) return out;
  const words = [...call.flags, ...call.args];
  words.forEach((word, i) => {
    const flag = camel(word.split('=')[0]);
    const value = word.includes('=') ? word.slice(word.indexOf('=') + 1) : words[i + 1];
    if (flag === '--config' || (flag === '-c' && call.args.includes(word))) out.configs.push(value ?? '');
    else if (flag === '--root' || (flag === '-r' && call.args.includes(word))) out.unread = true;
    else if (LOADER_FLAG.test(flag)) out.loads.push({ option: flag.replace(/^-+/, ''), path: value ?? '' });
  });
  return out;
}

// The configs one entry of `projects` names from a folder, or null for one this step cannot follow: a file, a folder's
// own, or each of a pattern whose only sign is `*`.
function projectConfigs(tracked, start, path) {
  const target = posix.join(start || '.', path).replace(/\/$/, '');
  if (/[!?{}[\]()]/.test(path)) return null;
  const parts = target.split(/(\*\*\/|\*)/).map((s) => (s === '**/' ? '(?:.*/)?' : s === '*' ? '[^/]*' : s.replace(/[.+^$|\\]/g, '\\$&')));
  const named = new RegExp(`^${target === '.' ? '' : parts.join('')}$`);
  const found = [...tracked].filter((f) => (named.test(f) ? isSource(f) : CONFIG_NAME.test(posix.basename(f)) && named.test(folderOf(f))));
  return found.length || [...tracked].some((f) => named.test(folderOf(f))) ? found : null;
}

/**
 * What the files under a package's `__mocks__/` reach, which the runner hands to a test that asks for a mock: `files` and
 * `named` as reachOf gives them, and `blind` when one holds an import the step cannot follow, or can find or read files.
 */
export function mocksOf({ copy, tracked, packages, pkg, cache }) {
  const out = { files: new Set(), named: new Set(), blind: false };
  for (const f of tracked) {
    if (packageOf(packages, f) !== pkg || !f.split('/').slice(0, -1).includes('__mocks__')) continue;
    const r = reachOf({ copy, tracked, packages, testFile: f, cache });
    for (const x of r.files) out.files.add(x);
    for (const x of r.named) out.named.add(x);
    if (r.unseen || r.reads.any) out.blind = true;
  }
  return out;
}

/**
 * What the runner loads for one package: `files` and `named` as reachOf gives them, and `unseen` when the step cannot
 * follow all of its config. `blind` is true when a file it loads can find or read others, so the runner can hand a test a
 * changed file with nothing here to show it. It asks for no compare by itself; it keeps the package from being compared
 * less (mutation-narrow.mjs).
 * @param {{ copy: string, tracked: Set<string>, packages: object[], pkg: object, scripts: string[], cache: Map<string, object> }} o
 */
export function runnerReach({ copy, tracked, packages, pkg, scripts, cache }) {
  const files = new Set();
  const named = new Set();
  let unseen = false;
  let blind = false;
  const at = { copy, tracked, packages, cache };
  const add = (r) => {
    for (const f of r.files) files.add(f);
    for (const n of r.named) named.add(n);
    return r;
  };
  const load = (r, kind = 'any') => {
    if (add(r).unseen) unseen = true;
    if (r.reads?.[kind]) blind = true;
    return r;
  };
  const from = (dir) => posix.join(dir || '.', 'package.json');
  const roots = new Set([pkg.dir]);
  // A path is looked for from each folder it can start in; one found in none is an import by name, or cannot be followed.
  const starts = ({ here = false }, folder) => (here ? [folder] : [...roots, folder]);
  const find = (p, folder) => [...new Set(starts(p, folder).map((d) => resolve(tracked, from(d), `./${p.path}`)))].filter(Boolean);
  // The file itself, never a folder's index: a config is a file, and an alias of a folder is no file the runner loads.
  const fileAt = (p, folder) => find(p, folder).filter((f) => starts(p, folder).some((d) => ['', ...EXTENSIONS].some((e) => posix.join(d, p.path) + e === f)));

  const flags = scripts.map(flagsOf);
  if (flags.some((f) => f.unread)) unseen = true;
  const given = flags.flatMap((f) => f.configs);
  const queue = [];
  for (const path of given) {
    const [config] = fileAt({ path }, pkg.dir);
    if (config && isSource(config)) queue.push(config);
    else unseen = true;
  }
  if (given.length < flags.length || !flags.length) queue.push(...configsOf(tracked, pkg.dir));
  const loads = flags.flatMap((f) => f.loads.map((l) => ({ ...l, folder: pkg.dir })));
  const aliases = [];
  const seen = new Set();
  while (queue.length) {
    const config = queue.shift();
    if (seen.has(config)) continue;
    seen.add(config);
    // A config's options can sit in a file it imports, and the paths there still start from the runner's folder.
    for (const file of load(reachOf({ ...at, testFile: config }), 'config').files) {
      if (!isSource(file)) continue;
      const read = safely(runnerOptions, file, readFileSync(join(copy, file), 'utf8'));
      if (read.unreadable || read.unread) {
        unseen = true;
        if (read.unreadable) continue;
      }
      const folder = folderOf(file);
      roots.add(folderOf(config));
      for (const r of read.roots) roots.add(posix.join(r.here ? folder : pkg.dir, r.path).replace(/^\.\/?|\/$/g, ''));
      loads.push(...read.loads.map((l) => ({ ...l, folder })));
      aliases.push(...read.aliases.map((a) => ({ ...a, folder })));
      for (const c of read.configs) {
        const found = c.project ? starts(c, folder).map((d) => projectConfigs(tracked, d, c.path)).find(Boolean) ?? null : fileAt(c, folder);
        if (c.project && found) queue.push(...found);
        else if (!found?.length || found.some((f) => !isSource(f))) unseen = true;
        else queue.push(...found);
      }
    }
  }
  // Read after every config, so a `root` met late still counts for a path met early.
  for (const l of loads) {
    if (/^(?:environment|snapshotEnvironment)$/.test(l.option) && ENVIRONMENTS.has(l.path)) continue;
    const found = find(l, l.folder);
    for (const f of found) load(reachOf({ ...at, testFile: f }));
    if (!found.length) load(l.here || /^(?:\.|\/|$)/.test(l.path) ? { files: [], named: [], unseen: true } : reachOf({ ...at, load: [from(pkg.dir), l.path] }));
  }
  for (const a of aliases) for (const f of fileAt(a, a.folder)) load(reachOf({ ...at, testFile: f }));
  return { files, named, unseen, blind };
}
