// Which test files the tests-can-fail step would compare for a change, on files in a temporary folder and with no test
// runner: the picking and the listing of ci/checks/lib/mutation-compare.mjs, called as ci/mutation.mjs calls them.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compareSet, outsideOf, reachedPackages, withRunnerFiles } from '../../ci/checks/lib/mutation-compare.mjs';
import { isTestFile } from '../../ci/checks/lib/mutation-git.mjs';
import { packageOf, workspacePackages } from '../../ci/checks/lib/mutation-tests.mjs';

const TEST_NAME = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

// A package that uses Vitest, as its package.json's text.
export const vitestPackage = (name, extra = {}) => JSON.stringify({ name, private: true, scripts: { test: 'vitest run' }, devDependencies: { vitest: '5.0.3' }, ...extra });

/**
 * @param {{ files: Record<string, string>, changed: string[], deleted?: string[], lists?: (file: string) => boolean, extra?: Record<string, string[]>, out?: string[] }} o
 *   `files` is the head's tree; `lists` says whether a package's call lists a file, else each *.test.* and *.spec.*;
 *   `extra` gives a package's call files of another package;
 *   `out` holds the test files the owner kept out.
 */
export function plan({ files, changed, deleted = [], lists = (f) => TEST_NAME.test(f), extra = {}, out = [] }) {
  const copy = mkdtempSync(join(tmpdir(), 'mutation-plan-'));
  try {
    const all = { 'package.json': JSON.stringify({ name: 'root', private: true }), 'pnpm-workspace.yaml': 'packages:\n  - pkgs/*\n', ...files };
    for (const [path, text] of Object.entries(all)) {
      mkdirSync(dirname(join(copy, path)), { recursive: true });
      writeFileSync(join(copy, path), text);
    }
    const tracked = new Set(Object.keys(all));
    const packages = workspacePackages(copy);
    const outside = withRunnerFiles({ copy, tracked, packages, scriptsOf: (pkg) => [pkg.json.scripts.test], outside: outsideOf(changed, deleted, packages) });
    const picked = reachedPackages({ copy, tracked, packages, outside });
    const changedTests = new Set(changed.filter((f) => isTestFile(f)));
    // Each package the change lists, and each one holding a changed test file, has its calls listed (ci/mutation.mjs).
    for (const file of changedTests) if (packageOf(packages, file)?.vitest) picked.add(packageOf(packages, file));
    const listed = new Map([...picked].map((pkg) => [pkg, [{ unit: { pkg }, tests: Object.keys(all).filter((f) => (packageOf(packages, f) === pkg && lists(f)) || extra[pkg.name]?.includes(f)).map((file) => ({ file })) }]]));
    const { picked: set, less } = compareSet({ copy, tracked, packages, outside, listed, changedTests, skip: (file) => (out.includes(file) ? 'kept-out' : null) });
    return {
      listed: [...picked].map((p) => p.name).sort(),
      compared: Object.fromEntries(set.map((s) => [s.file, s.why]).sort(([a], [b]) => (a < b ? -1 : 1))),
      by: Object.fromEntries(set.map((s) => [s.file, s.by])),
      rests: Object.fromEntries(less.map((l) => [l.file, l.by])),
      left: Object.fromEntries(less.map((l) => [l.file, l.left])),
      less: less.map((l) => [l.file, l.cause, l.left.length]).sort(([a], [b]) => (a < b ? -1 : 1)),
    };
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}
