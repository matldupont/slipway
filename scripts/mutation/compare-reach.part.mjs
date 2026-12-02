// scripts/mutation.test.mjs, part: which test files a change outside every test file reaches (D-057, #685, the review
// of #721). Each test file whose imports reach the change is compared, wherever the change sits and however far down.

import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { reachOf } from '../../ci/checks/lib/mutation-compare.mjs';
import { CART, project, testFile } from './project.mjs';

const KILL = (file, line, has) => ({ failsWhen: [{ file, line, has }] });
// check() comes first, so its line stays where it is when a row is added below it.
const table = (rows) => `export function check(r) {\n  return r.length > 2;\n}\nexport const routes = [\n${rows.map((r) => `  'r:${r}',\n`).join('')}];\n`;
const tableTest = (from) => `import { it, expect } from 'vitest';\nimport { check, routes } from '${from}';\n\nit.each(routes)('route %i', (r) => {\n  expect(check(r)).toBe(true);\n});\n`;
const pkgJson = (name, extra = {}) => JSON.stringify({ name, private: true, ...extra });
const rowsFrom = (file) => ({ 'route %i': { file, has: "'r:" } });
const judged = (record) => record.tests.map((x) => [x.name, x.state]);

test('a test file whose only change is its mode is compared like one the pull request did not change (D-057)', (t) => {
  const TABLE = 'pkgs/app/src/routes.ts';
  const TEST = 'pkgs/app/src/routes.test.ts';
  const p = project({ base: { [TABLE]: table(['one', 'two']), [TEST]: tableTest('./routes') }, config: { rowsFrom: rowsFrom(TABLE), tests: { 'route %i': KILL(TABLE, 2, 'r.length > 2') } } });
  t.after(() => p.remove());
  p.write({ [TABLE]: table(['one', 'two', 'three']) });
  chmodSync(join(p.root, TEST), 0o755);
  p.commit({});
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why, c.newNames]), [[TEST, 'imports', 1]]);
  assert.deepEqual(judged(record), [['route 3', 'judged']]);
});

test('a changed helper under a test folder compares each test file that imports it, and names its new rows (D-057)', (t) => {
  const TABLE = 'pkgs/app/src/__tests__/table.ts';
  const TEST = 'pkgs/app/src/__tests__/routes.test.ts';
  const p = project({ base: { [TABLE]: table(['one', 'two']), [TEST]: tableTest('./table') }, config: { rowsFrom: rowsFrom(TABLE), tests: { 'route %i': KILL(TABLE, 2, 'r.length > 2') } } });
  t.after(() => p.remove());
  p.commit({ [TABLE]: table(['one', 'two', 'three']) });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why, c.newNames]), [[TEST, 'imports', 1]]);
  // Its only subject is test support (§3.6), so the new row is named, never dropped.
  assert.deepEqual(record.notJudged.map((n) => [n.name, n.why]), [['route 3', 'support-only']]);
});

test('a data file in a package without Vitest compares the test files of another package that import it (D-057)', (t) => {
  const DATA = 'pkgs/data/routes.json';
  const TEST = 'pkgs/app/src/routes.test.ts';
  const json = (rows) => `[\n${rows.map((r) => `  "'r:${r}'"`).join(',\n')}\n]\n`;
  const p = project({ base: { 'pkgs/data/package.json': pkgJson('data'), [DATA]: json(['one', 'two']), [TEST]: tableTest('../../data/routes.json') }, config: { rowsFrom: rowsFrom(DATA) } });
  t.after(() => p.remove());
  p.commit({ [DATA]: json(['one', 'two', 'three']) });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why, c.newNames]), [[TEST, 'imports', 1]]);
});

test('a change two packages down, through imports by name, compares the test file at the top (D-057)', (t) => {
  const DATA = 'pkgs/data/index.ts';
  const TEST = 'pkgs/app/src/routes.test.ts';
  const p = project({
    base: {
      'pkgs/lib/package.json': pkgJson('lib', { main: 'index.ts' }),
      'pkgs/lib/index.ts': "export { routes } from 'data';\n",
      'pkgs/data/package.json': pkgJson('data', { main: 'index.ts' }),
      [DATA]: table(['one', 'two']),
      [TEST]: tableTest('lib'),
    },
    config: { rowsFrom: rowsFrom(DATA) },
  });
  t.after(() => p.remove());
  p.commit({ [DATA]: table(['one', 'two', 'three']) });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why, c.newNames]), [[TEST, 'imports', 1]]);
});

test('a test file that loads files by a glob is compared whenever code changes, even when another test file reaches the change (D-057)', (t) => {
  const p = project({
    base: {
      'pkgs/app/src/cart.ts': CART,
      'pkgs/app/src/cart.test.ts': testFile(['adds']),
      'pkgs/app/src/glob.test.ts': `${testFile(['globbed'], { imports: 'const add = (a, b) => a + b;' })}const cases = import.meta.glob('./*.ts');\n`,
    },
  });
  t.after(() => p.remove());
  p.commit({ 'pkgs/app/src/cart.ts': `${CART}// more\n` });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why]).sort(), [['pkgs/app/src/cart.test.ts', 'imports'], ['pkgs/app/src/glob.test.ts', 'unseen']]);
});

test('a package no change reaches is not listed, so a Vitest this step cannot read there does not stop the run (D-057)', (t) => {
  const p = project({
    base: {
      'pkgs/app/src/cart.ts': CART,
      'pkgs/app/src/cart.test.ts': testFile(['adds']),
      'pkgs/old/package.json': pkgJson('old', { scripts: { test: 'vitest run' }, devDependencies: { vitest: 'link:../../oldstandin' } }),
      'pkgs/old/src/sum.ts': CART,
      'pkgs/old/src/sum.test.ts': testFile(['sums'], { imports: "import { add } from './sum';" }),
      'oldstandin/package.json': JSON.stringify({ name: 'vitest', version: '3.2.0' }),
    },
  });
  t.after(() => p.remove());
  p.commit({ 'pkgs/app/src/cart.ts': `${CART}// more\n` });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.runs.map((r) => r.package), ['app']);
  assert.deepEqual(record.compared.map((c) => c.file), ['pkgs/app/src/cart.test.ts']);
});

test('a file the head setup makes at a path only the base tracks is there for the head runs after the base run (D-057)', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'mutation-made-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const log = join(tmp, 'presence.jsonl');
  const GEN = 'pkgs/app/src/gen.ts';
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, 'pkgs/app/src/cart.test.ts': testFile(['adds']), [GEN]: 'export const gen = 1;\n' }, config: { presence: { log, paths: [GEN] } } });
  t.after(() => p.remove());
  p.commit({ [GEN]: null, 'ci/before-verify.sh': `printf 'export const gen = 2;\\n' > ${GEN}\n` });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.ok(record.compared.length, 'nothing was compared');
  const lines = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  assert.ok(lines.length >= 4, 'the runner was called too few times');
  assert.deepEqual(lines.filter((l) => !l.there[GEN]), []);
});

test('a test file reaching code by vi.importActual, vi.importMock or createRequire, through a file a framework compiles, or by a renamed workspace dependency is one the step cannot follow (D-057)', (t) => {
  const copy = mkdtempSync(join(tmpdir(), 'mutation-reach-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  const files = {
    'package.json': '{}',
    'pkgs/app/package.json': pkgJson('app', { devDependencies: { core2: 'workspace:core@*' } }),
    'pkgs/app/src/plain.test.ts': "import { add } from './cart';\n",
    'pkgs/app/src/actual.test.ts': "const m = await vi.importActual('./cart');\n",
    'pkgs/app/src/mock.test.ts': "const m = await vi.importMock('./cart');\n",
    'pkgs/app/src/req.test.ts': "import { createRequire } from 'node:module';\nconst load = createRequire(import.meta.url);\n",
    'pkgs/app/src/view.test.ts': "import View from './View.vue';\n",
    'pkgs/app/src/View.vue': '<script setup>import { add } from "./cart";</script>\n',
    'pkgs/app/src/alias.test.ts': "import { add } from 'core2';\n",
    'pkgs/app/src/cart.ts': CART,
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(copy, path, '..'), { recursive: true });
    writeFileSync(join(copy, path), text);
  }
  const packages = [{ name: 'app', dir: 'pkgs/app', json: JSON.parse(files['pkgs/app/package.json']), vitest: true }];
  const unseen = (testFile) => reachOf({ copy, tracked: new Set(Object.keys(files)), packages, testFile, cache: new Map() }).unseen;
  assert.deepEqual(['plain', 'actual', 'mock', 'req', 'view', 'alias'].map((n) => unseen(`pkgs/app/src/${n}.test.ts`)), [false, true, true, true, true, true]);
});

test('a test file the change reaches that the owner excused is named in compared with that reason, and not run (D-057)', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'mutation-out-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const log = join(tmp, 'presence.jsonl');
  const excuse = 'exceptions:\n  - id: tests-can-fail#pkgs/app/src/b.test.ts\n    expires: 2099-01-01\n    reason: a slow test\n    owner: test\n';
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, 'pkgs/app/src/a.test.ts': testFile(['a']), 'pkgs/app/src/b.test.ts': testFile(['b']), 'ci/exceptions.yaml': excuse }, config: { presence: { log, paths: [] } } });
  t.after(() => p.remove());
  p.commit({ 'pkgs/app/src/cart.ts': `${CART}// more\n` });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why, c.newNames]).sort(), [['pkgs/app/src/a.test.ts', 'imports', 0], ['pkgs/app/src/b.test.ts', 'excused', null]]);
  const runs = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((l) => l.call === 'run');
  assert.deepEqual([...new Set(runs.map((l) => l.file))], ['src/a.test.ts']);
});

test('a table under a test folder that a test file reads by its path compares the whole package; so does a deleted one (D-057)', (t) => {
  const CASES = 'pkgs/app/src/__tests__/cases.json';
  const TEST = 'pkgs/app/src/routes.test.ts';
  const json = (rows) => `[\n${rows.map((r) => `  "'r:${r}'"`).join(',\n')}\n]\n`;
  const reads = `import { it, expect } from 'vitest';\nimport { readFileSync } from 'node:fs';\n\nconst cases = JSON.parse(readFileSync('src/__tests__/cases.json', 'utf8'));\nit.each(cases)('route %i', (r) => {\n  expect(r.length > 2).toBe(true);\n});\n`;
  const p = project({ base: { [CASES]: json(['one', 'two']), 'pkgs/app/src/__tests__/skip.json': '[]\n', [TEST]: reads }, config: { rowsFrom: rowsFrom(CASES) } });
  t.after(() => p.remove());
  p.commit({ [CASES]: json(['one', 'two', 'three']) });
  let { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why, c.newNames]), [[TEST, 'package', 1]]);
  assert.equal(record.tests.length + record.notJudged.length, 1);
  p.git(['checkout', '-q', '-B', 'work', 'main']);
  p.commit({ 'pkgs/app/src/__tests__/skip.json': null });
  ({ status, record } = p.run());
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why]), [[TEST, 'package']]);
  // Moved out of its package, it is gone from there as a deleted one is.
  p.git(['checkout', '-q', '-B', 'work', 'main']);
  p.git(['mv', 'pkgs/app/src/__tests__/skip.json', 'skip.json']);
  p.commit({});
  ({ status, record } = p.run());
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why]), [[TEST, 'package']]);
});

test('a test file under a snapshot folder that a runner runs is compared, and its new test judged (D-057)', (t) => {
  const ODD = 'pkgs/app/src/__snapshots__/odd.test.ts';
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, [ODD]: testFile(['one'], { imports: "import { add } from '../cart';" }) } });
  t.after(() => p.remove());
  p.commit({ [ODD]: testFile(['one', 'two'], { imports: "import { add } from '../cart';" }) });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.newNames]), [[ODD, 1]]);
  assert.deepEqual(record.tests.map((x) => x.name), ['two']);
});

test('a pull request that changes only a test file compares no test file that only imports its package by name (D-057)', (t) => {
  const p = project({
    base: {
      'pkgs/ui/package.json': pkgJson('ui', { main: 'src/index.ts', scripts: { test: 'vitest run' }, devDependencies: { vitest: 'link:../../standin' } }),
      'pkgs/ui/src/index.ts': CART,
      'pkgs/ui/src/button.test.ts': testFile(['b1'], { imports: "import { add } from './index';" }),
      'pkgs/app/src/page.test.ts': testFile(['p1'], { imports: "import { add } from 'ui';" }),
    },
  });
  t.after(() => p.remove());
  p.commit({ 'pkgs/ui/src/button.test.ts': testFile(['b1', 'b2'], { imports: "import { add } from './index';" }) });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared, []);
  assert.deepEqual([...new Set(record.runs.map((r) => r.package))], ['ui']);
});

test('a changed readme fails closed: a test file this step cannot follow in a package whose Vitest it cannot read stops the run (D-057)', (t) => {
  const p = project({
    base: {
      'pkgs/app/src/cart.ts': CART,
      'pkgs/app/src/cart.test.ts': testFile(['adds']),
      'pkgs/app/README.md': 'one\n',
      'pkgs/old/package.json': pkgJson('old', { scripts: { test: 'vitest run' }, devDependencies: { vitest: 'link:../../oldstandin' } }),
      'pkgs/old/src/sum.test.ts': testFile(['sums'], { imports: "import { add } from '@/sum';" }),
      'oldstandin/package.json': JSON.stringify({ name: 'vitest', version: '3.2.0' }),
    },
  });
  t.after(() => p.remove());
  p.commit({ 'pkgs/app/README.md': 'two\n' });
  const { status, record } = p.run();
  assert.equal(status, 2);
  assert.match(record.stopped, /`old` has Vitest 3\.2\.0/);
});

test('a test file the change reaches that the owner keeps out is named in compared with that reason, and not run (D-057)', (t) => {
  const kept = 'entries:\n  - package: app\n    keep-out: src/e2e\n    reason: browser tests\n';
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, 'pkgs/app/src/e2e/flow.test.ts': testFile(['flows'], { imports: "import { add } from '../cart';" }), 'ci/tests-can-fail.yaml': kept } });
  t.after(() => p.remove());
  p.commit({ 'pkgs/app/src/cart.ts': `${CART}// more\n` });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why, c.newNames]), [['pkgs/app/src/e2e/flow.test.ts', 'kept-out', null]]);
});

test('a changed readme compares a test file this step cannot follow, as any changed file does (D-057)', (t) => {
  const p = project({
    base: {
      'pkgs/app/src/cart.ts': CART,
      'pkgs/app/src/cart.test.ts': testFile(['adds']),
      'pkgs/app/src/alias.test.ts': testFile(['aliased'], { imports: "import { add } from '@/cart';" }),
      'pkgs/docs/package.json': pkgJson('docs'),
      'pkgs/docs/README.md': 'one\n',
    },
  });
  t.after(() => p.remove());
  p.commit({ 'pkgs/docs/README.md': 'two\n', 'pkgs/app/src/cart.test.ts': testFile(['adds', 'adds again']) });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why]), [['pkgs/app/src/alias.test.ts', 'unseen']]);
});
