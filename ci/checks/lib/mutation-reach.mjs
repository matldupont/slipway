// Which files a test file, or a file the test runner loads itself, reaches through its imports (dev/features/
// tests-can-fail.md §3.5, D-057, #847). Reads the copy and the parser's answers; starts nothing.

import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, posix } from 'node:path';
import { imports } from './mutants.mjs';
import { EXTENSIONS } from './mutation-git.mjs';
import { entryOf, packageOf, resolve, safely } from './mutation-tests.mjs';

const DEP_KEYS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
// A call this step does not follow, or a comment that gives the test file an environment by its path: a test reaching code
// through one is compared whenever code changed.
const UNSEEN = /\bimport\s*\(|\brequire\s*\(|\bimport\.meta\.glob\b|\bimport(?:Actual|Mock)\b|\bcreateRequire\b|@(?:vitest|jest)-environment\s+\S*[./]/;
// A file a framework compiles, whose imports this step does not read.
const COMPILED = /\.(?:vue|svelte|astro|mdx)$/;

export const isSource = (path) => EXTENSIONS.some((e) => path.endsWith(e));

/**
 * The files one test file reaches through its imports, with no depth cap, into the workspace packages it imports by
 * name too, and those packages. `unseen` when the step cannot follow all of them: an import it cannot resolve (an alias,
 * a generated file), a file it cannot read, a file a framework compiles, or a dynamic `import()`, a `require()` or a
 * glob. `load`, in place of `testFile`, is `[from, spec]`: what one import written in the file `from` reaches.
 */
export function reachOf({ copy, tracked, packages, testFile, load, cache }) {
  const files = new Set(testFile ? [testFile] : []);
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
  const queue = [...files];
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
      reach(resolve(tracked, file, spec));
      return;
    }
    const pkg = packages.find((p) => p.name && p.dir !== '' && (spec === p.name || spec.startsWith(`${p.name}/`)));
    if (pkg) {
      named.add(pkg);
      const at = posix.join(pkg.dir, 'package.json');
      reach(spec === pkg.name ? entryOf(tracked, pkg) : resolve(tracked, at, `./${spec.slice(pkg.name.length + 1)}`));
    } else if (!(spec.startsWith('node:') || builtinModules.includes(spec) || bare(spec) === 'vitest' || known(file).has(bare(spec)))) unseen = true;
  };
  if (load) follow(...load);
  while (queue.length) {
    const file = queue.shift();
    const e = edges(file);
    if (e.unseen) unseen = true;
    for (const spec of e.specs) follow(file, spec);
  }
  return { files, named, unseen };
}

// The changed files a reach holds: a changed test file only when a file imports it, any other changed file also when its
// workspace package is imported by name.
export const hitsOf = (r, { sources, helpers }, packages) => [...sources.filter((s) => r.files.has(s) || r.named.has(packageOf(packages, s))), ...helpers.filter((h) => r.files.has(h))];
