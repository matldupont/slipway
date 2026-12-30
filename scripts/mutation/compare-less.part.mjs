// scripts/mutation.test.mjs, part: when a change compares fewer test files than its whole package (§3.5, D-057, #847). No
// runner is started: compare-plan.mjs calls the picking on files alone. Each condition has a test on both of its sides.

import assert from 'node:assert/strict';
import test from 'node:test';
import { judge, rec } from '../mt1/records.mjs';
import { plan, vitestPackage } from './compare-plan.mjs';

const uses = (...from) => `import { it, expect } from 'vitest';\n${from.map((f, i) => `import * as m${i} from '${f}';\n`).join('')}it('x', () => {\n  expect(1).toBe(1);\n});\n`;
const TABLE = "export const rows = ['one'];\n";
const [APP, LIB] = ['pkgs/app/', 'pkgs/lib/'];
const [ROWS, OWN, OTHER, THIRD] = ['rows.ts', 'rows.test.ts', 'other.test.ts', 'third.test.ts'].map((n) => `${APP}src/${n}`);
const E2E = `${APP}e2e/page.e2e.ts`;
const PLAYWRIGHT = "import { test, expect } from '@playwright/test';\ntest('p', async () => {});\n";
const app = (extra) => ({ [`${APP}package.json`]: vitestPackage('app', extra) });
const WHOLE = { [OTHER]: 'package', [THIRD]: 'package' };

// A source file changed with its own test.
const own = (files = {}, o = {}) => plan({ files: { ...app(), [ROWS]: TABLE, [OWN]: uses('./rows'), [OTHER]: uses(), [THIRD]: uses(), ...files }, changed: [ROWS, OWN], ...o });
// A changed browser-test file, in a package that depends on Playwright.
const pw = { devDependencies: { vitest: '5.0.3', '@playwright/test': '1.60.0' } };
const e2e = (files = {}, o = {}) => plan({ files: { ...app(pw), [E2E]: PLAYWRIGHT, [OTHER]: uses(), [THIRD]: uses(), ...files }, changed: [E2E], ...o });

test('a source file changed with its own test compares only the test files the step cannot follow or that can read files, and is named (#847)', () => {
  assert.deepEqual([own().listed, own().compared, own().less, own().rests], [['app'], {}, [[ROWS, 'own-test', 2]], { [ROWS]: [OWN] }]);
  const some = own({ [OTHER]: uses('@/rows'), [THIRD]: uses('node:fs'), [`${APP}src/last.test.ts`]: uses() });
  assert.deepEqual([some.compared, some.by[THIRD], some.less], [{ [OTHER]: 'unseen', [THIRD]: 'reads' }, [ROWS], [[ROWS, 'own-test', 1]]]);
  // Nothing was left out, so nothing is named.
  assert.deepEqual(own({ [OTHER]: uses('node:fs'), [THIRD]: uses('@/rows') }).less, []);
});

test('a source file with no changed test of its own compares its whole package (#847)', () => {
  const both = { [OTHER]: 'package', [OWN]: 'package', [THIRD]: 'package' };
  assert.deepEqual(own({ [OWN]: uses() }, { changed: [ROWS] }).compared, both);
  for (const [why, files, o] of [
    ['its test does not import it', { [OWN]: uses() }],
    ['no run lists its test', {}, { lists: (f) => f.endsWith('.test.ts') && f !== OWN }],
    ['the step cannot read its test', { [OWN]: "import './rows';\nit(" }],
    ['its test is kept out', {}, { out: [OWN] }],
    ['its test is in another package', { [OWN]: uses(), 'pkgs/lib/package.json': vitestPackage('lib'), [`${LIB}src/far.test.ts`]: uses('../../app/src/rows') }, { changed: [ROWS, OWN, `${LIB}src/far.test.ts`] }],
    ['a run of its package lists a test of another package', { [OWN]: uses(), 'pkgs/lib/package.json': vitestPackage('lib'), [`${LIB}src/far.test.ts`]: uses('../../app/src/rows') }, { changed: [ROWS, OWN, `${LIB}src/far.test.ts`], extra: { app: [`${LIB}src/far.test.ts`] } }],
    ['its test imports only the package by name', { [OWN]: uses('app') }],
    ['a second changed file has no test', { [`${APP}src/lone.ts`]: TABLE }, { changed: [ROWS, OWN, `${APP}src/lone.ts`] }],
    ['a file of the package that is not source changed too', { [`${APP}data.json`]: '{}\n' }, { changed: [ROWS, OWN, `${APP}data.json`] }],
  ]) {
    const { compared, less } = own(files, o);
    assert.deepEqual([compared, less], [WHOLE, []], why);
  }
});

test('a file the runner can hand to a test keeps the whole package compared (#847)', () => {
  const config = (options) => `import { defineConfig } from 'vitest/config';\nexport default defineConfig({ test: { ${options} } });\n`;
  const at = `${APP}vitest.config.ts`;
  assert.deepEqual(own({ [at]: config("environment: 'node'") }).compared, {}, 'a config that loads nothing leaves the case as it is');
  for (const [why, files] of [
    ['a setup file imports it', { [at]: config("setupFiles: ['./src/setup.ts']"), [`${APP}src/setup.ts`]: "import './rows';\n" }],
    ['a setup file can read files', { [at]: config("setupFiles: ['./src/setup.ts']"), [`${APP}src/setup.ts`]: "import 'node:fs';\n" }],
    ['the config can read files', { [at]: `import { globSync } from 'fast-glob';\n${config("environment: 'node'")}` }],
    ['the config cannot be read', { [at]: config('setupFiles: files()') }],
    ['a mock holds an import the step cannot follow', { [`${APP}src/__mocks__/dep.ts`]: "import '@/rows';\n" }],
    ['a mock can read files', { [`${APP}src/__mocks__/dep.ts`]: "import 'node:fs';\n" }],
  ]) {
    const { compared, less } = own(files);
    assert.deepEqual([compared, less], [WHOLE, []], why);
  }
  const mock = `${APP}src/__mocks__/dep.ts`;
  assert.deepEqual(own({ [mock]: TABLE, [OWN]: uses('./__mocks__/dep') }, { changed: [mock, OWN] }).compared, WHOLE, 'the changed file is a mock');
});

test('a mock of another package a test file reaches into, or of no package, keeps the whole package compared too (#847)', () => {
  const entry = { ...app({ main: 'src/index.ts' }), [`${APP}src/index.ts`]: 'export {};\n' };
  const far = (mock, spec = '../../far/src/kit', at = 'pkgs/far/src/__mocks__/kit.ts') => own({ ...entry, 'pkgs/far/package.json': JSON.stringify({ name: 'far' }), 'pkgs/far/src/kit.ts': TABLE, [at]: mock, [OTHER]: uses(spec) });
  for (const [why, mock] of [['cannot be followed', "import '@/rows';\n"], ['can read files', "import 'node:fs';\n"], ['reaches the changed file', "import '../../../app/src/rows';\n"], ['imports the package by name', "import 'app';\n"]]) {
    assert.deepEqual([far(mock).compared, far(mock).less], [WHOLE, []], why);
  }
  assert.deepEqual(far(TABLE).compared, {}, 'a mock that is followed to no changed file');
  assert.deepEqual(far("import '@/rows';\n", './rows2').compared, { [OTHER]: 'unseen' }, 'a package no test file here reaches into');
  assert.deepEqual(far("import '@/rows';\n", '../../far/src/kit', '__mocks__/dep.ts').compared, WHOLE, 'at the root, in no package');
});

test('a test file is compared when anything it reaches can find, read or run a file (#847)', () => {
  const helper = `${APP}src/helper.ts`;
  for (const text of ["import 'fs/promises';", "import 'node:child_process';", "import 'node:worker_threads';", "import 'vm';", "import 'node:sqlite';", "import 'fast-glob';", "import 'execa';", "import 'vite';", "import 'vitest/node';", 'export const u = import.meta.url;', 'export const d = import.meta.dirname;', 'export const d = __dirname;', 'export const d = process.cwd();', "export const b = process.getBuiltinModule('fs');", "export const w = new Worker('x');"]) {
    const extra = { devDependencies: { vitest: '5.0.3', 'fast-glob': '3', execa: '9', vite: '8' } };
    assert.deepEqual(own({ ...app(extra), [helper]: `${text}\n`, [OTHER]: uses('./helper') }).compared, { [OTHER]: 'reads' }, text);
  }
  for (const text of ["import 'node:path';", "import 'node:util';", "import 'react';", 'export const u = 1;']) {
    assert.deepEqual(own({ ...app({ devDependencies: { vitest: '5.0.3', react: '19' } }), [helper]: `${text}\n`, [OTHER]: uses('./helper') }).compared, {}, text);
  }
});

test('a changed browser-test file is known by its own import, and compares only what the first case does (#847)', () => {
  assert.deepEqual([e2e().compared, e2e().less], [{}, [[E2E, 'browser-test', 2]]]);
  assert.deepEqual(e2e({ ...app(), 'package.json': JSON.stringify({ name: 'root', private: true, devDependencies: { '@playwright/test': '1.60.0' } }) }).compared, {}, 'the root lists it');
  assert.deepEqual(e2e({ [THIRD]: uses('node:fs') }).compared, { [THIRD]: 'reads' });
  for (const [why, files, o] of [
    ['only its name says so', { [E2E]: "import { test } from './fixtures';\n", [`${APP}e2e/fixtures.ts`]: PLAYWRIGHT }],
    ['it takes a type alone', { [E2E]: "import { type Page } from '@playwright/test';\n" }],
    ['it takes a type import', { [E2E]: "import type { Page } from '@playwright/test';\n" }],
    ['it takes no name', { [E2E]: "import '@playwright/test';\n" }],
    ['another package of that maker', { [E2E]: "import { test } from '@playwright/experimental-ct-react';\n" }],
    ['no package lists it as a dependency', app()],
    ['a mock can hand it on', { [`${APP}src/__mocks__/dep.ts`]: "import '@/page';\n" }],
    ['a test file no run lists reaches it', { [`${APP}src/stray.test.ts`]: uses('../e2e/page.e2e') }, { lists: (f) => f.endsWith('.test.ts') && !f.includes('stray') }],
  ]) {
    const { compared, less } = e2e(files, o);
    assert.deepEqual([compared, less], [WHOLE, []], why);
  }
  assert.equal(e2e({}, { lists: (f) => /\.(?:test|e2e)\.ts$/.test(f) }).compared[OTHER], 'package', 'a run lists it');
  const changedTest = e2e({ [THIRD]: uses('../e2e/page.e2e', 'app') }, { changed: [E2E, THIRD] });
  assert.equal(changedTest.less.some(([, why]) => why === 'browser-test'), false, 'a changed test file reaches it');
});

const lib = (exports) => ({ [`${LIB}package.json`]: vitestPackage('lib', { exports }), [`${LIB}src/kit.ts`]: TABLE, [`${LIB}src/kit.d.ts`]: 'export {};\n' });
// A changed file of `app` that an unchanged test file of it imports, so only what each other file uses decides.
const kit = (exports, spec = 'lib/kit', files = {}, changed = [ROWS]) => plan({ files: { ...app(), ...lib(exports), [ROWS]: TABLE, [OWN]: uses('./rows'), [OTHER]: uses(spec), ...files }, changed });

test('a package\'s subpath is followed to every file its exports entry names, and else stays one the step cannot follow (#847)', () => {
  const FOLLOWED = [{ [OWN]: 'imports' }, [[OTHER, 'exports', 1]]];
  for (const entry of ['./src/kit.ts', { import: './src/kit.ts' }, { types: './src/kit.d.ts', node: { default: './src/kit.ts' } }, ['./src/kit.ts']]) {
    const { compared, less } = kit({ './kit': entry });
    assert.deepEqual([compared, less], FOLLOWED, JSON.stringify(entry));
  }
  for (const exports of [
    { './*': './src/*.ts' }, { './kit*': './src/kit.ts' }, { './other': './src/kit.ts' }, { './kit': './dist/kit.js' }, { './kit': null }, { './kit': {} },
    { './kit': { import: './src/kit.ts', default: './dist/kit.js' } }, { './kit': { import: './src/kit.ts', browser: null } }, { './kit': '../app/src/rows.ts' }, { './kit': './../app/src/rows.ts' }, './src/kit.ts', undefined,
  ]) assert.deepEqual([kit(exports).compared[OTHER], kit(exports).less], ['unseen', []], JSON.stringify(exports));
  // What a followed file imports is followed too, and a changed file it reaches picks the test file.
  assert.equal(kit({ './kit': { import: './src/kit.ts', node: './src/node.ts' } }, 'lib/kit', { [`${LIB}src/node.ts`]: "import '../../app/src/rows';\n" }).compared[OTHER], 'imports');
  assert.equal(kit({ './kit': './src/kit.ts' }, 'lib/kit', { [`${LIB}src/kit.ts`]: "import '@/far';\n" }).compared[OTHER], 'unseen');
  assert.equal(kit({ './kit': './src/kit.ts' }, 'lib/kit', {}, [`${LIB}src/kit.ts`]).compared[OTHER], 'imports');
});

test('a file taken as raw text is followed when it is tracked, as text alone; any other query is not followed (#847)', () => {
  const TEXT = `${APP}src/page.txt`;
  const raw = (spec, files = {}, changed) => kit({}, spec, { [TEXT]: 'hello\n', ...files }, changed);
  assert.deepEqual([raw('./page.txt?raw').compared, raw('./page.txt?raw').less], [{ [OWN]: 'imports' }, [[OTHER, 'raw-text', 1]]]);
  assert.deepEqual(raw('./page.txt?raw').rests, { [OTHER]: [ROWS] });
  for (const spec of ['./gone.txt?raw', './page?raw', './page.txt?url', './page.txt?raw&inline', './page.txt?inline', '@/page.txt?raw']) assert.equal(raw(spec).compared[OTHER], 'unseen', spec);
  // The text of a source file is a use of it, and what that file imports is not.
  assert.equal(raw('./rows.ts?raw').compared[OTHER], 'imports');
  assert.equal(raw('./user.ts?raw', { [`${APP}src/user.ts`]: "import './rows';\n" }).compared[OTHER], undefined);
});

test('text alone, which only the later kind of import follows, does not stand for a test of the file (#847)', () => {
  const { compared } = plan({ files: { ...app(), [ROWS]: TABLE, [OTHER]: uses('./rows.ts?raw'), [THIRD]: uses() }, changed: [ROWS] });
  assert.deepEqual(compared, { [OTHER]: 'imports', [THIRD]: 'package' });
});

test('a package is still listed for a test file whose later kinds of import are followed to no changed file (#847)', () => {
  const { listed, compared, less } = plan({ files: { ...app(), ...lib({ './kit': './src/kit.ts' }), [`${APP}src/use.test.ts`]: uses('lib/kit'), 'pkgs/core/package.json': JSON.stringify({ name: 'core' }), 'pkgs/core/a.ts': TABLE }, changed: ['pkgs/core/a.ts'] });
  assert.deepEqual([listed, compared, less], [['app'], {}, [[`${APP}src/use.test.ts`, 'exports', 1]]]);
});

test('the verdict names each file compared less for, and why, and stays green (#847)', () => {
  const v = judge(rec({ comparedLess: [
    { file: ROWS, package: 'app', cause: 'own-test', by: [OWN], left: 9 }, { file: E2E, package: 'app', cause: 'browser-test', by: [], left: 9 },
    { file: OTHER, package: 'app', cause: 'exports', by: [ROWS], left: 1 }, { file: THIRD, package: 'app', cause: 'exports', by: [ROWS], left: 1 }, { file: OWN, package: 'app', cause: 'raw-text', by: [ROWS], left: 1 },
  ] }));
  assert.equal(v.exit, 0);
  assert.deepEqual(v.notes, [
    `\`${ROWS}\` changed and did not have every test file of \`app\` compared, since its own test changed with it: 9 that neither import it nor can read files were left out.`,
    `\`${E2E}\` changed and did not have every test file of \`app\` compared, since it is a browser-test file that no test file imports: 9 that neither import it nor can read files were left out.`,
    `2 test files were not compared, since this step followed their import of a path another package exports to no changed file: \`${OTHER}\`, \`${THIRD}\`.`,
    `1 test files were not compared, since this step followed their import of a file as raw text to no changed file: \`${OWN}\`.`,
  ]);
});
