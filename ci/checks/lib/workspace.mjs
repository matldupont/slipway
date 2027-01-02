// Discovers the pnpm workspace with zero dependencies.
//
// Supported in pnpm-workspace.yaml: an exact directory or `<dir>/*`, either optionally
// negated with `!`. Anything else throws, because every coverage claim built on a
// misread workspace would be wrong.

import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { codePoint, UNSAFE } from './report.mjs';

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

// How many packages a package.json asks for, of every kind pnpm installs (peers too: autoInstallPeers).
const DEP_KEYS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const countDeps = (pkg) => DEP_KEYS.reduce((n, k) => n + (pkg[k] !== null && typeof pkg[k] === 'object' ? Object.keys(pkg[k]).length : 0), 0);

function patterns(root) {
  const p = join(root, 'pnpm-workspace.yaml');
  if (!existsSync(p)) return [];
  const out = [];
  let inPackages = false;
  for (const [i, raw] of readFileSync(p, 'utf8').split(/\r?\n/).entries()) {
    // A character a person cannot see can end a line early or hide one, in a comment too (#695).
    const hidden = UNSAFE.exec(raw);
    if (hidden) throw new Error(`pnpm-workspace.yaml line ${i + 1}: cannot read a line with the hidden character ${codePoint(hidden[0])}; delete it`);
    if (/^\s*(#.*)?$/.test(raw)) continue;
    if (/^\S/.test(raw)) {
      const key = /^packages\s*:\s*(\[\s*\])?\s*$/.exec(raw);
      if ((!key && /^(["']?)packages\1\s*:/.test(raw)) || (inPackages && raw[0] === '-')) throw new Error(`pnpm-workspace.yaml line ${i + 1}: cannot read the packages; write \`packages:\` alone on its line, with each one below it as \`  - apps/*\``);
      inPackages = key !== null && !key[1];
      continue;
    }
    if (!inPackages) continue;
    const m = raw.match(/^\s*-\s*(['"]?)(.+?)\1\s*(#.*)?$/);
    if (!m) throw new Error(`pnpm-workspace.yaml: cannot read "${raw.trim()}"`);
    out.push(m[2]);
  }
  return out;
}

function expand(root, pattern) {
  const clean = pattern.replace(/\/+$/, '');
  if (/[*?[\]{}]/.test(clean.replace(/\/\*$/, ''))) {
    throw new Error(`pnpm-workspace.yaml: unsupported glob "${pattern}" — use <dir> or <dir>/*`);
  }
  if (clean.endsWith('/*')) {
    const dir = join(root, clean.slice(0, -2));
    if (!existsSync(dir)) return [];
    return readdirSync(dir).map((e) => join(dir, e)).filter((d) => statSync(d).isDirectory());
  }
  return [join(root, clean)];
}

export function discoverWorkspace(root) {
  const rootPkgPath = join(root, 'package.json');
  if (!existsSync(rootPkgPath)) throw new Error('no root package.json');
  const rootPkg = readJson(rootPkgPath);
  const include = new Set();
  const exclude = new Set();
  for (const pat of patterns(root)) {
    const negated = pat.startsWith('!');
    for (const d of expand(root, negated ? pat.slice(1) : pat)) (negated ? exclude : include).add(d);
  }
  // A link that leads nowhere is not a folder with no package.json: it would drop the package from every count.
  const isPackage = (d) => {
    const at = join(d, 'package.json');
    if (existsSync(at)) return true;
    if (lstatSync(at, { throwIfNoEntry: false })) throw new Error(`${relative(root, at)} is a link that leads nowhere; save the file itself there, or delete the link`);
    return false;
  };
  const packages = [...include]
    .filter((d) => !exclude.has(d) && isPackage(d))
    .sort()
    .map((d) => {
      const pkg = readJson(join(d, 'package.json'));
      return { name: pkg.name ?? relative(root, d), dir: relative(root, d), scripts: pkg.scripts ?? {}, dependencies: countDeps(pkg) };
    });
  return { root: { name: rootPkg.name ?? '(root)', dir: '.', scripts: rootPkg.scripts ?? {}, dependencies: countDeps(rootPkg) }, packages };
}
