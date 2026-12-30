// Which files a test file, or a file the test runner loads itself, reaches through its imports (dev/features/
// tests-can-fail.md §3.5, D-057, #847). Reads the copy and the parser's answers; starts nothing.

import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, posix } from 'node:path';
import { imports } from './mutants.mjs';
import { readsFiles } from './mutation-file-readers.mjs';
import { EXTENSIONS } from './mutation-git.mjs';
import { entryOf, packageOf, resolve, safely } from './mutation-tests.mjs';

const DEP_KEYS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
// A call this step does not follow, or a comment that gives the test file an environment by its path: a test reaching code
// through one is compared whenever code changed.
const UNSEEN = /\bimport\s*\(|\brequire\s*\(|\bimport\.meta\.glob\b|\bimport(?:Actual|Mock)\b|\bcreateRequire\b|@(?:vitest|jest)-environment\s+\S*[./]/;
// A file a framework compiles, whose imports this step does not read.
const COMPILED = /\.(?:vue|svelte|astro|mdx)$/;

// A dependency the install provides; one a link or the workspace provides under another name is not followed.
export const depsOf = (json) => (json && typeof json === 'object' ? DEP_KEYS.flatMap((k) => (json[k] && typeof json[k] === 'object' ? Object.entries(json[k]).filter(([, v]) => !/^(?:workspace|link|file|portal):/.test(String(v))).map(([n]) => n) : [])) : []);
const isBuiltin = (spec) => spec.startsWith('node:') || builtinModules.includes(spec);

// Every file a package's `exports` names for one subpath, under any condition, since the runner's own conditions are not
// read. Null when the entry is a pattern or missing, or any part of it is not a tracked file: then it is not followed.
function exported(tracked, pkg, spec) {
  const exp = pkg.json.exports;
  const key = `.${spec.slice(pkg.name.length)}`;
  if (!exp || typeof exp !== 'object' || Array.isArray(exp) || !Object.hasOwn(exp, key)) return null;
  const targets = [];
  const take = (v) => {
    if (typeof v === 'string') targets.push(v.startsWith('./') ? posix.join(pkg.dir, v) : null);
    else if (v && typeof v === 'object' && Object.values(v).length) Object.values(v).forEach(take);
    else targets.push(null);
  };
  take(exp[key]);
  return targets.every((t) => t !== null && t.startsWith(`${pkg.dir}/`) && tracked.has(t)) ? targets : null;
}

// The tracked file a relative import takes as raw text (`./table.txt?raw`), or null. Any other query is not followed.
function rawText(tracked, from, spec) {
  const path = spec.startsWith('.') && spec.endsWith('?raw') ? posix.join(posix.dirname(from), spec.slice(0, -4)) : null;
  return path !== null && tracked.has(path) ? path : null;
}

export const isSource = (path) => EXTENSIONS.some((e) => path.endsWith(e));

/**
 * The files one test file reaches through its imports, with no depth cap, into the workspace packages it imports by
 * name too, and those packages. `unseen` when the step cannot follow all of them: an import it cannot resolve (an alias,
 * a generated file), a file it cannot read, a file a framework compiles, or a dynamic `import()`, a `require()` or a
 * glob. `load`, in place of `testFile`, is `[from, spec]`: what one import written in the file `from` reaches.
 *
 * Two kinds of import are followed after all others (#847): a workspace package's subpath its `exports` names, and a
 * file taken as raw text. `plain` is the answer without them, `{ files, named, unseen }`, and `later` which it
 * took, `exports` when both, null when neither. `reads` names what lets a file
 * reached find or read others past its imports, null when nothing does (readsFiles).
 */
export function reachOf({ copy, tracked, packages, testFile, load, cache }) {
  const files = new Set(testFile ? [testFile] : []);
  const named = new Set();
  let unseen = false;
  let rootJson = null;
  try {
    rootJson = JSON.parse(readFileSync(join(copy, 'package.json'), 'utf8'));
  } catch {
    /* none */
  }
  const rootDeps = depsOf(rootJson);
  const knownBy = new Map();
  const known = (file) => {
    const pkg = packageOf(packages, file);
    if (!knownBy.has(pkg)) knownBy.set(pkg, new Set([...depsOf(pkg?.json), ...rootDeps]));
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
    const out = specs.unreadable ? { unseen: true, specs: [], reads: { any: null, config: null } } : { unseen: UNSEEN.test(text), specs, reads: readsFiles(file, text, specs, isBuiltin) };
    cache.set(file, out);
    return out;
  };
  const queue = [...files];
  const raw = new Set();
  // The imports of the two later kinds, each as the step that follows it.
  const later = [];
  let kind = null;
  const reads = { any: null, config: null };
  const reach = (target) => {
    if (!target) unseen = true;
    else if (!files.has(target)) {
      files.add(target);
      if (isSource(target)) queue.push(target);
      else if (COMPILED.test(target)) unseen = true;
    }
  };
  const follow = (file, spec) => {
    if (spec.startsWith('.')) {
      const target = resolve(tracked, file, spec);
      if (!target && rawText(tracked, file, spec)) later.push(() => {
        kind ??= 'raw-text';
        raw.add(rawText(tracked, file, spec));
      });
      else reach(target);
      return;
    }
    const pkg = packages.find((p) => p.name && p.dir !== '' && (spec === p.name || spec.startsWith(`${p.name}/`)));
    if (pkg) {
      named.add(pkg);
      const at = posix.join(pkg.dir, 'package.json');
      const target = spec === pkg.name ? entryOf(tracked, pkg) : resolve(tracked, at, `./${spec.slice(pkg.name.length + 1)}`);
      const targets = target || spec === pkg.name ? null : exported(tracked, pkg, spec);
      if (targets) later.push(() => {
        kind = 'exports';
        targets.forEach(reach);
      });
      else reach(target);
    } else if (!(isBuiltin(spec) || bare(spec) === 'vitest' || known(file).has(bare(spec)))) unseen = true;
  };
  const drain = () => {
    while (queue.length) {
      const file = queue.shift();
      const e = edges(file);
      if (e.unseen) unseen = true;
      for (const k of ['any', 'config']) reads[k] ??= e.reads[k];
      for (const spec of e.specs) follow(file, spec);
    }
  };
  if (load) follow(...load);
  drain();
  const plain = { files: new Set(files), named: new Set(named), unseen: unseen || later.length > 0 };
  while (later.length) {
    later.shift()();
    drain();
  }
  return { files: new Set([...files, ...raw]), named, unseen, reads, plain, later: kind };
}

// The changed files a reach holds: a changed test file only when a file imports it, any other changed file also when its
// workspace package is imported by name.
export const hitsOf = (r, { sources, helpers }, packages) => [...sources.filter((s) => r.files.has(s) || r.named.has(packageOf(packages, s))), ...helpers.filter((h) => r.files.has(h))];
