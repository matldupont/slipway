// When a changed source file no unchanged test file reaches need not have its whole package compared (dev/features/
// tests-can-fail.md §3.5, D-057, #847). Two cases, on the owner's word (2026-12-29): the file changed with its own test,
// or it is a browser-test file. In each, only the test files that could use it unseen are compared, and the run names the
// file. Whatever is unsure keeps the whole package.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsed } from './mutants.mjs';
import { depsOf } from './mutation-reach.mjs';
import { packageOf, safely } from './mutation-tests.mjs';

const BROWSER = '@playwright/test';
// Whether a file takes a value, not only a type, from Playwright's own test package in an import of its own.
const isBrowserTest = (path, text) => (parsed(path, text).body ?? []).some((n) => n.type === 'ImportDeclaration' && n.importKind !== 'type' && n.source.value === BROWSER && n.specifiers.some((s) => s.importKind !== 'type'));

/**
 * The narrowed ones of the `unreached` changed source files, each with why: `own-test` or `browser-test`.
 * @param {{ copy: string, tracked: Set<string>, packages: object[], outside: object, listed: Map<object, object[]>,
 *   changedTests: Set<string>, skip: (file: string, pkg: object) => string | null, unreached: string[],
 *   read: (file: string) => object, isTest: (file: string) => boolean }} o
 *   `read` gives what one test file reaches (mutation-compare.mjs's rule); `outside.blind` holds the packages whose runner
 *   can hand a test a changed file with nothing to show it, and `outside.mocks` what each package's mocks reach.
 * @returns {Map<string, { cause: string, by: string[] }>}
 */
export function narrowed({ copy, tracked, packages, outside, listed, changedTests, skip, unreached, read, isTest }) {
  const out = new Map();
  if (!unreached.length) return out;
  const listedIn = (pkg) => new Set((listed.get(pkg) ?? []).flatMap((c) => c.tests.map((t) => t.file)));
  const everyListed = new Set([...listed.keys()].flatMap((pkg) => [...listedIn(pkg)]));
  let rootDeps = [];
  try {
    rootDeps = depsOf(JSON.parse(readFileSync(join(copy, 'package.json'), 'utf8')));
  } catch {
    /* none */
  }
  // The changed test files of a package that a run lists and this step judges: only one of those is a source's own test.
  const judged = new Map();
  const testsOf = (pkg) => {
    if (!judged.has(pkg)) judged.set(pkg, [...changedTests].filter((t) => packageOf(packages, t) === pkg && listedIn(pkg).has(t) && !skip(t, pkg)));
    return judged.get(pkg);
  };
  // A mock is found beside the file a test asks to mock, in whichever package that is: each package a test file of this one
  // reaches counts, with its mocks, and so do those of no package.
  const near = new Map();
  const mocksNear = (pkg) => {
    if (!near.has(pkg)) {
      const to = new Set([pkg, null]);
      for (const t of listedIn(pkg)) for (const p of [...[...read(t).files].map((f) => packageOf(packages, f)), ...read(t).named]) if (p) to.add(p);
      near.set(pkg, [...to].map((p) => outside.mocks.get(p)));
    }
    return near.get(pkg);
  };
  let anyTest = null;
  for (const s of unreached) {
    const pkg = packageOf(packages, s);
    if (!pkg?.vitest || outside.whole.has(pkg) || outside.blind.has(pkg)) continue;
    if (mocksNear(pkg).some((m) => m.blind || m.files.has(s) || m.named.has(pkg))) continue;
    // Its own test imports it, by a path followed all the way: importing its package by name says too little.
    const by = testsOf(pkg).filter((t) => read(t).plain.files.has(s));
    if (by.length) {
      out.set(s, { cause: 'own-test', by });
      continue;
    }
    if (!(depsOf(pkg.json).includes(BROWSER) || rootDeps.includes(BROWSER))) continue;
    if (safely(isBrowserTest, s, readFileSync(join(copy, s), 'utf8')) !== true) continue;
    // No run lists it and no test file reaches it: not a listed one, which `s` itself would be, and none under a test name.
    anyTest ??= [...new Set([...everyListed, ...[...tracked].filter(isTest)])].filter((t) => tracked.has(t));
    if (!anyTest.some((t) => read(t).files.has(s) || read(t).named.has(pkg))) out.set(s, { cause: 'browser-test', by: [] });
  }
  return out;
}
