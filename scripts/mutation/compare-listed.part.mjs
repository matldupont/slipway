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

test('an import several tracked files answer reaches each, and only the first counts as one a test file uses (#847)', () => {
  const [ts, mts, own, use, other] = ['table.ts', 'table.mts', 'table.test.ts', 'use.test.ts', 'other.test.ts'].map((f) => `${LIB}src/${f}`);
  const at = (changed, more = {}) => plan({ files: { ...base, [ts]: TABLE, [mts]: TABLE, [use]: uses('./table'), [other]: uses(), ...more }, changed });
  // The step cannot tell which one the runner takes, so a change to the second also compares the package whole.
  assert.deepEqual(at([mts]).compared, { [use]: 'imports', [other]: 'package' });
  assert.deepEqual(at([mts, own], { [own]: uses('./table.mts') }).compared, { [use]: 'imports', [other]: 'package' });
  assert.deepEqual(at([ts]).compared, { [use]: 'imports' });
  assert.deepEqual(at([mts], { [use]: uses('./table.ts') }).compared, { [use]: 'package', [other]: 'package' });
  // What the second one imports is reached too, a folder's index is an answer like the others, and so is a package's entry.
  const [deep, index] = [`${LIB}src/deep.ts`, `${LIB}src/table/index.ts`];
  assert.equal(at([deep], { [deep]: TABLE, [mts]: "export * from './deep';\n" }).compared[use], 'imports');
  assert.equal(at([index], { [index]: TABLE }).compared[use], 'imports');
  const entry = { [`${LIB}package.json`]: vitestPackage('lib', { main: './src/table' }), [`${APP}src/app.test.ts`]: uses('lib'), [mts]: "export * from '../../core/src/c';\n", [`${CORE}src/c.ts`]: TABLE };
  assert.equal(at([`${CORE}src/c.ts`], entry).compared[`${APP}src/app.test.ts`], 'imports');
});

test('a file that is neither source nor of a kind that brings in no code can import anything (#847)', () => {
  const [rows, own, use] = [`${LIB}src/rows.ts`, `${LIB}src/rows.test.ts`, `${LIB}src/use.test.ts`];
  const at = (file) => plan({ files: { ...base, [rows]: TABLE, [own]: uses('./rows'), [`${LIB}src/${file}`]: 'x', [use]: uses(`./${file}`) }, changed: [rows] }).compared;
  for (const file of ['view.vue', 'view.svelte', 'view.marko', 'view.gts', 'view.civet', 'view.hbs', 'page.md', 'page.html', 'query.graphql', 'Makefile']) assert.deepEqual(at(file), { [own]: 'imports', [use]: 'unseen' }, file);
  for (const file of ['data.json', 'style.css', 'style.module.scss', 'logo.svg', 'photo.JPG', 'face.woff2', 'rows.csv', 'plan.yaml']) assert.deepEqual(at(file), { [own]: 'imports' }, file);
});
