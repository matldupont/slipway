// scripts/mutation.test.mjs, part: what the test runner loads itself (§3.5, #847). A changed file its config, a setup
// file or a file under `__mocks__/` reaches compares the whole package, and so does a config the step cannot follow. No
// runner is started (compare-plan.mjs).

import assert from 'node:assert/strict';
import test from 'node:test';
import { plan, vitestPackage } from './compare-plan.mjs';

const APP = 'pkgs/app/';
const [M1, OWN, OTHER, SETUP, M3, THIRD] = ['src/m1.ts', 'src/m1.test.ts', 'src/m2.test.ts', 'test/setup.ts', 'src/m3.ts', 'src/m3.test.ts'].map((f) => APP + f);
const uses = (from) => `import { it, expect } from 'vitest';\n${from ? `import * as m from '${from}';\n` : ''}it('x', () => {\n  expect(1).toBe(1);\n});\n`;
const base = { [`${APP}package.json`]: vitestPackage('app'), [M1]: 'export const m = 1;\n', [OWN]: uses('./m1'), [OTHER]: uses() };
const config = (test, top = '') => `import { defineConfig } from 'vitest/config';\n${top}export default defineConfig({ test: { ${test} } });\n`;
const setup = { [SETUP]: "import '../src/m1';\n" };
const compared = (files, changed = [M1]) => plan({ files: { ...base, ...files }, changed }).compared;
const WHOLE = { [OWN]: 'package', [OTHER]: 'package' };
const ONE = { [OWN]: 'imports' };

test('a changed file a setup file imports compares the whole package, in each form a config names a setup file in (#847)', () => {
  const url = "import { fileURLToPath } from 'node:url';\nimport path from 'node:path';\n";
  for (const [value, top] of [
    ["setupFiles: './test/setup.ts'"], ["setupFiles: ['./test/setup.ts']"], ["setupFiles: ['test/setup.ts'] as const"], ["'setupFiles': [`./test/setup`]"],
    ["globalSetup: './test/setup.ts'"], ["environment: './test/setup.ts'"], ["runner: './test/setup.ts'"],
    ["setupFiles: [fileURLToPath(new URL('./test/setup.ts', import.meta.url))]", url], ["setupFiles: new URL('./test/setup.ts', import.meta.url).pathname"],
    ["setupFiles: path.resolve(__dirname, 'test', 'setup.ts')", url], ["setupFiles: path.join(import.meta.dirname, './test/setup.ts')", url],
    ["root: './test', setupFiles: './setup.ts'"], ["projects: [{ test: { name: 'unit', setupFiles: './test/setup.ts' } }]"],
  ]) {
    const files = { ...setup, [`${APP}vitest.config.ts`]: config(value, top), [M3]: 'export const m = 3;\n', [THIRD]: uses('./m3') };
    assert.deepEqual(compared(files), { ...WHOLE, [THIRD]: 'package' }, value);
    // The form is read, not given up on: a file the setup file does not reach still compares only what reaches it.
    assert.deepEqual(compared(files, [M3]), { [THIRD]: 'imports' }, value);
  }
});

test('a setup file named in a config the package\'s own imports, extends, or finds in a folder above is followed too (#847)', () => {
  const shared = "export const shared = { test: { setupFiles: ['./test/setup.ts'] } };\n";
  assert.deepEqual(compared({ ...setup, [`${APP}shared.ts`]: shared, [`${APP}vite.config.ts`]: "import { shared } from './shared';\nexport default shared;\n" }), WHOLE);
  assert.deepEqual(compared({ ...setup, [`${APP}unit.ts`]: config("setupFiles: './test/setup.ts'"), [`${APP}vitest.config.ts`]: config("projects: [{ extends: './unit.ts' }]") }), WHOLE);
  assert.deepEqual(compared({ ...setup, 'vitest.config.ts': config("setupFiles: './test/setup.ts'") }), WHOLE);
  // The nearest folder with a config is the one Vitest reads.
  assert.deepEqual(compared({ ...setup, 'vitest.config.ts': config("setupFiles: './test/setup.ts'"), [`${APP}vitest.config.ts`]: config('globals: true') }), ONE);
});

test('a project given as a folder, a config or a pattern has its config read, and one with none adds nothing (#847)', () => {
  const [unit, none] = [`${APP}suites/unit/vitest.config.ts`, `${APP}suites/none/readme.ts`];
  const files = { [unit]: config("setupFiles: './setup.ts'"), [`${APP}suites/unit/setup.ts`]: "import '../../src/m1';\n", [none]: 'export {};\n', [M3]: 'export const m = 3;\n', [THIRD]: uses('./m3') };
  for (const entry of ['./suites/unit', 'suites/unit/', './suites/unit/vitest.config.ts', './suites/*', 'suites/**/vitest.config.ts', './suites/*/vitest.*.ts']) {
    const at = { ...files, [`${APP}vitest.config.ts`]: config(`projects: ['${entry}']`) };
    assert.deepEqual(compared(at), { ...WHOLE, [THIRD]: 'package' }, entry);
    assert.deepEqual(compared(at, [M3]), { [THIRD]: 'imports' }, entry);
  }
  assert.deepEqual(compared({ ...files, [`${APP}vitest.config.ts`]: config("projects: ['./suites/none']") }), ONE);
  assert.deepEqual(compared({ ...files, [`${APP}vitest.config.ts`]: config("projects: ['./suites/nones?']") }), { ...WHOLE, [THIRD]: 'package' }, 'a sign other than *');
  assert.deepEqual(compared({ ...files, [`${APP}vitest.config.ts`]: config("projects: [defineProject({ test: { name: 'a', setupFiles: './suites/unit/setup.ts' } })]") }), { ...WHOLE, [THIRD]: 'package' });
});

test('a changed setup file that one unchanged test file imports too compares the whole package (#847)', () => {
  const files = { [SETUP]: 'export const s = 1;\n', [OWN]: uses('../test/setup'), [`${APP}vitest.config.ts`]: config("setupFiles: './test/setup.ts'") };
  assert.deepEqual(compared(files, [SETUP]), WHOLE);
});

test('a file the package\'s call names is followed, and a call that moves the root is one the step cannot follow (#847)', () => {
  const call = (script) => compared({ ...setup, [`${APP}package.json`]: vitestPackage('app', { scripts: { test: script } }), [`${APP}ci/unit.config.ts`]: config("setupFiles: './test/setup.ts'") });
  assert.deepEqual(call('vitest run'), ONE);
  for (const script of ['vitest run --config ci/unit.config.ts', 'vitest run -c=ci/unit.config.ts', 'vitest run --config ci/gone.ts', 'vitest run --setupFiles=./test/setup.ts', 'vitest run --root src', 'node --import=./test/setup.ts node_modules/vitest/vitest.mjs run', 'vitest run --environment ./test/setup.ts']) assert.deepEqual(call(script), WHOLE, script);
  assert.deepEqual(call('vitest run --environment jsdom --passWithNoTests'), ONE);
});

test('a config the step cannot follow compares the whole package once a file outside every test file changed, never for a test file alone (#847)', () => {
  for (const [value, top] of [
    ['setupFiles: files', "const files = ['./test/setup.ts'];\n"], ["setupFiles: [...files, './test/other.ts']", 'const files = [];\n'], ["setupFiles: process.env.CI ? './a.ts' : './b.ts'"],
    ["setupFiles: './test/gone.ts'"], ["setupFiles: 'not-a-dependency'"], ["setupFiles() { return './test/setup.ts'; }"], ["projects: ['packages/*']"], ["projects: ['./!(x)']"], ["projects: ['../../../gone']"], ["projects: [unit({ globals: true })]", "import { unit } from 'vitest';\n"], ["projects: list", "import { list } from 'vitest';\n"],
    ['globals: true', "import x from '@/alias';\n"], ['globals: true', "const x = await import('./x.ts');\n"], ['globals: true', 'const c = {};\nc.setupFiles = [];\n'],
  ]) {
    const files = { ...setup, [`${APP}vitest.config.ts`]: config(value, top) };
    assert.deepEqual(compared(files), WHOLE, value + (top ?? ''));
    assert.deepEqual(compared(files, [OTHER]), {}, value);
  }
  assert.deepEqual(compared({ [`${APP}vitest.config.ts`]: 'export default {\n' }), WHOLE);
});

test('a plain config, a dependency as a setup file and an alias of a folder change nothing: only the files that reach the change are compared (#847)', () => {
  const files = { [`${APP}package.json`]: vitestPackage('app', { devDependencies: { vitest: '5.0.3', '@testing-library/jest-dom': '6.0.0' } }), [`${APP}src/index.ts`]: "export * from './m1';\n" };
  const alias = "resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } }, ";
  for (const value of ["environment: 'jsdom', globals: true", "setupFiles: ['@testing-library/jest-dom/vitest']", "sequence: { setupFiles: 'list' }", 'setupFiles: []', 'projects: [{ extends: true, test: { name: "a" } }]']) {
    assert.deepEqual(compared({ ...files, [`${APP}vitest.config.ts`]: `import { defineConfig } from 'vitest/config';\nexport default defineConfig({ ${alias}test: { ${value} } });\n` }), ONE, value);
  }
});

test('a file an alias of the config names, and a file under __mocks__ with what it imports, compare the whole package (#847)', () => {
  for (const alias of ["{ dep: './src/m1.ts' }", "[{ find: 'dep', replacement: './src/m1.ts' }]"]) assert.deepEqual(compared({ [`${APP}vite.config.ts`]: `export default { resolve: { alias: ${alias} } };\n` }), WHOLE, alias);
  const MOCK = `${APP}src/__mocks__/dep.ts`;
  const direct = { [MOCK]: "export * from '../m1';\n", [OWN]: `${uses('./m1')}import './__mocks__/dep';\n` };
  assert.deepEqual(compared(direct, [MOCK]), WHOLE);
  assert.deepEqual(compared(direct), WHOLE);
});

test('a setup file of one package that imports another\'s changed file compares its own package whole (#847)', () => {
  const lib = { 'pkgs/lib/package.json': vitestPackage('lib', { main: 'src/index.ts' }), 'pkgs/lib/src/index.ts': 'export const l = 1;\n', 'pkgs/lib/src/l.test.ts': uses('./index') };
  const { listed, compared: got } = plan({ files: { ...base, ...lib, [SETUP]: "import 'lib';\n", [`${APP}vitest.config.ts`]: config("setupFiles: './test/setup.ts'") }, changed: ['pkgs/lib/src/index.ts'] });
  assert.deepEqual([listed, got], [['app', 'lib'], { ...WHOLE, 'pkgs/lib/src/l.test.ts': 'imports' }]);
});

test('a test file that gives itself an environment by its path is one the step cannot follow (#847)', () => {
  assert.deepEqual(compared({ [OTHER]: `// @vitest-environment ./test/env.ts\n${uses()}` }), { ...ONE, [OTHER]: 'unseen' });
  assert.deepEqual(compared({ [OTHER]: `// @vitest-environment happy-dom\n${uses()}` }), ONE);
});

test('a file a loading flag of execArgv names is one the runner loads, in the config and in the call (#847)', () => {
  const keep = { ...setup, [M3]: 'export const m = 3;\n', [THIRD]: uses('./m3') };
  for (const value of ["execArgv: ['--import', './test/setup.ts']", "execArgv: ['--import=./test/setup.ts']", "execArgv: ['--no-warnings', '-r', './test/setup.ts']", "poolOptions: { forks: { execArgv: ['--loader', new URL('./test/setup.ts', import.meta.url)] } }"]) {
    const files = { ...keep, [`${APP}vitest.config.ts`]: config(value) };
    assert.deepEqual(compared(files), { ...WHOLE, [THIRD]: 'package' }, value);
    assert.deepEqual(compared(files, [M3]), { [THIRD]: 'imports' }, value);
  }
  for (const value of ["execArgv: ['--max-old-space-size=4096']", 'execArgv: []']) assert.deepEqual(compared({ ...setup, [`${APP}vitest.config.ts`]: config(value) }), ONE, value);
  for (const value of ["execArgv: ['--import']", 'execArgv: args', "execArgv: [...args, '--no-warnings']", "execArgv: ['--import', args]"]) assert.deepEqual(compared({ ...setup, [`${APP}vitest.config.ts`]: config(value, 'const args = [];\n') }), WHOLE, value);
  const call = (script) => compared({ ...setup, [`${APP}package.json`]: vitestPackage('app', { scripts: { test: script } }) });
  for (const script of ['vitest run --execArgv=--import=./test/setup.ts', 'vitest run --exec-argv=--import --exec-argv=./test/setup.ts', 'vitest run --poolOptions.forks.execArgv=--import=./test/setup.ts', 'vitest run --execArgv=--import']) assert.deepEqual(call(script), WHOLE, script);
  assert.deepEqual(call('vitest run --execArgv=--no-warnings'), ONE);
});

test('options a config takes from a data file are ones the step cannot read, and any other use of one changes nothing (#847)', () => {
  const at = (text) => compared({ ...setup, [`${APP}shared.json`]: '{ "setupFiles": ["./test/setup.ts"] }', [`${APP}vitest.config.ts`]: `import { defineConfig, mergeConfig } from 'vitest/config';\nimport { readFileSync } from 'node:fs';\nimport shared from './shared.json';\n${text}\n` });
  for (const text of [
    'export default defineConfig({ test: { ...shared } });', 'export default defineConfig({ test: { ...shared.unit } });', 'export default defineConfig({ test: shared });', 'export default shared;', 'export default mergeConfig(shared, {});',
    'const { unit } = shared;\nexport default defineConfig({ test: { ...unit } });', 'const own = shared.a;\nconst last = own;\nexport default defineConfig({ test: { ...last } });',
    "export default defineConfig({ test: { ...JSON.parse(readFileSync('./shared.json', 'utf8')) } });", "const read = JSON.parse(readFileSync('./shared.json', 'utf8')) as object;\nexport default defineConfig({ ...read });",
  ]) assert.deepEqual(at(text), WHOLE, text);
  for (const text of ['export default defineConfig({ define: { name: shared.name }, test: { globals: true } });', 'const base = { globals: true };\nexport default defineConfig({ test: { ...base, testTimeout: shared.time } });']) assert.deepEqual(at(text), ONE, text);
});
