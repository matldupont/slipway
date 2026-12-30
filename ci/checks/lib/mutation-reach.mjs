// Which files a test file, or a file the test runner loads itself, reaches through its imports (dev/features/
// tests-can-fail.md §3.5, D-057, #847). Reads the copy and the parser's answers; starts nothing.

import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, posix } from 'node:path';
import { imports } from './mutants.mjs';
import { EXTENSIONS } from './mutation-git.mjs';
import { answersTo, entriesOf, packageOf, safely } from './mutation-tests.mjs';

const DEP_KEYS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
// A call this step does not follow, or a comment that gives the test file an environment by its path: a test reaching code
// through one is compared whenever code changed.
const UNSEEN = /\bimport\s*\(|\brequire\s*\(|\bimport\.meta\.glob\b|\bimport(?:Actual|Mock)\b|\bcreateRequire\b|@(?:vitest|jest)-environment\s+\S*[./]/;
// A file that brings in no code: data, style, an image, a font, sound or video. Any other ending that is not source, such
// as a file a framework compiles, can hold imports this step does not read.
const NO_CODE = /\.(?:json[5c]?|csv|tsv|txt|ya?ml|toml|xml|sql|css|scss|sass|less|styl|pcss|postcss|png|jpe?g|gif|webp|avif|bmp|ico|svg|woff2?|ttf|otf|eot|mp[34]|m4a|wav|ogg|flac|webm|mov|pdf|wasm|webmanifest)$/i;

export const isSource = (path) => EXTENSIONS.some((e) => path.endsWith(e));

/**
 * The files one test file reaches through its imports, with no depth cap, into the workspace packages it imports by
 * name too, and those packages. `unseen` when the step cannot follow all of them: an import it cannot resolve (an alias,
 * a generated file), a file it cannot read, a file of a kind that can hold imports it does not read, or a dynamic
 * `import()`, a `require()` or a glob. `load`, in place of `testFile`, is `[from, spec]`: what one import written in the
 * file `from` reaches.
 *
 * When several files answer one import, each is reached, since the runner's order can be another one. `first` holds the
 * files and packages reached when only the first answer counts: a file that only another answer reaches is not known to
 * be used.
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
  const others = [];
  const reach = ([target, ...rest]) => {
    others.push(...rest);
    if (!target) unseen = true;
    else if (!files.has(target)) {
      files.add(target);
      if (isSource(target)) queue.push(target);
      else if (!NO_CODE.test(target)) unseen = true;
    }
  };
  const follow = (file, spec) => {
    if (spec.startsWith('.')) {
      reach(answersTo(tracked, file, spec));
      return;
    }
    const pkg = packages.find((p) => p.name && p.dir !== '' && (spec === p.name || spec.startsWith(`${p.name}/`)));
    if (pkg) {
      named.add(pkg);
      const at = posix.join(pkg.dir, 'package.json');
      reach(spec === pkg.name ? entriesOf(tracked, pkg) : answersTo(tracked, at, `./${spec.slice(pkg.name.length + 1)}`));
    } else if (!(spec.startsWith('node:') || builtinModules.includes(spec) || bare(spec) === 'vitest' || known(file).has(bare(spec)))) unseen = true;
  };
  const drain = () => {
    while (queue.length) {
      const file = queue.shift();
      const e = edges(file);
      if (e.unseen) unseen = true;
      for (const spec of e.specs) follow(file, spec);
    }
  };
  if (load) follow(...load);
  drain();
  const first = { files: new Set(files), named: new Set(named) };
  while (others.length) {
    reach([others.shift()]);
    drain();
  }
  return { files, named, unseen, first };
}

// The changed files a reach holds: a changed test file only when a file imports it, any other changed file also when its
// workspace package is imported by name.
export const hitsOf = (r, { sources, helpers }, packages) => [...sources.filter((s) => r.files.has(s) || r.named.has(packageOf(packages, s))), ...helpers.filter((h) => r.files.has(h))];
