// scripts/mutation.test.mjs, part: the packages listed for the compare and the test files picked from them follow one
// rule (§3.5, #847). No runner is started: compare-plan.mjs calls the picking and the listing on files alone.

import assert from 'node:assert/strict';
import test from 'node:test';
import { plan, vitestPackage } from './compare-plan.mjs';

const uses = (...from) => `import { it, expect } from 'vitest';\n${from.map((f, i) => `import * as m${i} from '${f}';\n`).join('')}it('x', () => {\n  expect(1).toBe(1);\n});\n`;
const TABLE = "export const rows = ['one'];\n";
const [APP, CORE, LIB] = ['app', 'core', 'lib'].map((n) => `pkgs/${n}/`);
const base = Object.fromEntries(['app', 'core', 'lib'].map((n) => [`pkgs/${n}/package.json`, vitestPackage(n)]));

test('a changed source file has its own package listed and compared whole when only a changed test file of another package imports it (#847)', () => {
  const { listed, compared } = plan({
    files: { ...base, [`${LIB}src/rows.ts`]: TABLE, [`${LIB}src/lib.test.ts`]: uses(), [`${APP}src/app.test.ts`]: uses('../../lib/src/rows') },
    changed: [`${LIB}src/rows.ts`, `${APP}src/app.test.ts`],
  });
  assert.deepEqual([listed, compared], [['app', 'lib'], { [`${LIB}src/lib.test.ts`]: 'package' }]);
});

test('a file with a test name that no call lists does not stand in for a test: the changed file\'s package is compared whole (#847)', () => {
  const files = { ...base, [`${LIB}src/rows.ts`]: TABLE, [`${LIB}src/lib.test.ts`]: uses(), [`${APP}src/other.test.ts`]: uses() };
  for (const stray of [`${APP}src/use.test.ts`, `${APP}src/__tests__/helper.ts`]) {
    const { listed, compared } = plan({ files: { ...files, [stray]: uses('../../lib/src/rows', '../../../lib/src/rows') }, changed: [`${LIB}src/rows.ts`], lists: (f) => /\.test\.ts$/.test(f) && f !== stray });
    assert.ok(listed.includes('lib'), stray);
    assert.equal(compared[`${LIB}src/lib.test.ts`], 'package', stray);
  }
});

// The first fix tried for the test above made this one worse: a package listed only since then holds a test file under
// a name of its own, which must not count as the test that reaches core's file.
test('a listed file under a name that is no test name is compared, and leaves the package of the file it imports compared whole (#847)', () => {
  const check = `${LIB}src/all.check.ts`;
  const { listed, compared } = plan({
    files: {
      ...base,
      [`${CORE}src/table.ts`]: TABLE, [`${CORE}src/table.test.ts`]: uses('node:fs'),
      [`${LIB}src/rows.ts`]: TABLE, [check]: uses('../../core/src/table'), [`${APP}src/app.test.ts`]: uses('../../lib/src/rows'),
    },
    changed: [`${CORE}src/table.ts`, `${LIB}src/rows.ts`, `${APP}src/app.test.ts`],
    lists: (f) => /\.(?:test|check)\.ts$/.test(f),
  });
  assert.deepEqual(listed, ['app', 'core', 'lib']);
  assert.deepEqual(compared, { [`${CORE}src/table.test.ts`]: 'package', [check]: 'imports' });
});

test('a changed source file an unchanged listed test file imports still compares only the files that reach it (#847)', () => {
  const { listed, compared } = plan({
    files: { ...base, [`${LIB}src/rows.ts`]: TABLE, [`${LIB}src/rows.test.ts`]: uses('./rows'), [`${LIB}src/lib.test.ts`]: uses(), [`${APP}src/app.test.ts`]: uses() },
    changed: [`${LIB}src/rows.ts`],
  });
  assert.deepEqual([listed, compared], [['lib'], { [`${LIB}src/rows.test.ts`]: 'imports' }]);
});

test('in a package compared whole for a data file, a changed source file beside it is not named as what picked a test file (#847)', () => {
  const [data, rows, own, other] = [`${LIB}data.json`, `${LIB}src/rows.ts`, `${LIB}src/rows.test.ts`, `${LIB}src/other.test.ts`];
  const { compared, by } = plan({ files: { ...base, [data]: '{}\n', [rows]: TABLE, [own]: uses('./rows'), [other]: uses() }, changed: [data, rows] });
  assert.deepEqual(compared, { [other]: 'package', [own]: 'package' });
  assert.deepEqual(by[other], [data]);
});
