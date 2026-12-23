// A temporary project for the tests of ci/tests-by-hand.yaml (#817): project.mjs's, with a way to write entries for the
// tests of a file and to run the whole step on the commit.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CART, project } from './project.mjs';

const MT1 = fileURLToPath(new URL('../../ci/checks/meta/mt1-tests-can-fail.mjs', import.meta.url));
export const SWIFT = 'ios/AppTests/FooTests.swift';
export const VITEST = 'pkgs/app/src/cart.test.ts';
export const swift = (...names) => `import Testing\n${names.map((n) => `@Test func ${n}() { #expect(1 == 1) }\n`).join('')}`;
export const excuse = (id) => ({ 'ci/exceptions.yaml': `exceptions:\n  - id: ${id}\n    expires: 2099-01-01\n    reason: r\n    owner: o\n` });

export function start(t, base = {}, pkg = {}) {
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, ...base }, pkg });
  t.after(() => p.remove());
  return {
    ...p,
    // Entries for these tests of a file, with the blob of the file as it is written now.
    entries: (file, names, blob = p.git(['hash-object', file]).trim()) => names.map((n) => `  - file: ${file}\n    blob: ${blob}\n    test: ${n}\n    date: 2026-12-22\n    broke: Cart.total returned 0\n    output: 'Expectation failed: (total → 0) == 6'\n`).join(''),
    prove: (...lists) => p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${lists.join('')}` }),
    step() {
      const r = spawnSync(process.execPath, [MT1, '--run'], { cwd: p.root, encoding: 'utf8', timeout: 120_000 });
      return { status: r.status, out: r.stdout.replace(/\s+/g, ' ') };
    },
  };
}
