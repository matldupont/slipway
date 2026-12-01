// scripts/mutation.test.mjs, part: a change outside every test file (D-057, #685). The test files that use it run on the
// base and on the head, and a name the head holds more times than the base is new and judged.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { CART, project, testFile } from './project.mjs';

const ROUTES = 'pkgs/app/src/routes.ts';
const ROUTES_TEST = 'pkgs/app/src/routes.test.ts';
// check() comes first, so its line stays where it is when a row is added below it.
const routes = (rows) => `export function check(r) {\n  return r.length > 0;\n}\nexport const routes = [\n${rows.map((r) => `  'r:${r}',\n`).join('')}];\n`;
const routesTest = `import { it, expect } from 'vitest';\nimport { check, routes } from './routes';\n\nit.each(routes)('route %i', (r) => {\n  expect(check(r)).toBe(true);\n});\n`;
const KILL = { failsWhen: [{ file: ROUTES, line: 2, has: 'r.length > 0' }] };
const ROWS = { 'route %i': { file: ROUTES, has: "'r:" } };
const tmpFolder = (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'mutation-compare-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  return tmp;
};
const lines = (path) => (existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);

test('a row a change outside every test file adds to a test file it did not change is new and judged, read from the report, never the listing; the old rows are not (D-057)', (t) => {
  // The listing names the table's call once, as a listing read from the file does: only the report holds each row.
  const p = project({ base: { [ROUTES]: routes(['one', 'two']), [ROUTES_TEST]: routesTest }, config: { listRowsOnce: true, rowsFrom: ROWS, tests: { 'route %i': KILL } } });
  t.after(() => p.remove());
  p.commit({ [ROUTES]: routes(['one', 'two', 'three']) });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.changedTestFiles, []);
  assert.deepEqual(record.compared, [{ file: ROUTES_TEST, package: 'app', why: 'imports', newNames: 1 }]);
  assert.deepEqual(record.tests.map((x) => [x.name, x.state, Boolean(x.failedOn)]), [['route 3', 'judged', true]]);
});

test('a second row with a name the base already had is new: the runs are compared by counts (D-057)', (t) => {
  const twice = `import { it, expect } from 'vitest';\nimport { check, routes } from './routes';\n\nit('same', () => {\n  expect(check('a')).toBe(true);\n});\nit.each(routes)('same', (r) => {\n  expect(check(r)).toBe(true);\n});\n`;
  const p = project({ base: { [ROUTES]: routes([]), [ROUTES_TEST]: twice }, config: { rowsFrom: { 'same@7': { file: ROUTES, has: "'r:" } }, tests: { same: KILL } } });
  t.after(() => p.remove());
  p.commit({ [ROUTES]: routes(['one']) });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared, [{ file: ROUTES_TEST, package: 'app', why: 'imports', newNames: 1 }]);
  // The name cannot say which row is new, so each row of it is judged.
  assert.deepEqual(record.tests.map((x) => [x.name, x.line]).sort(), [['same', 4], ['same', 7]]);
});

test('a changed runner config compares every test file in its package (D-057)', (t) => {
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, 'pkgs/app/src/cart.test.ts': testFile(['adds']), 'pkgs/app/vitest.config.ts': 'export default {};\n' } });
  t.after(() => p.remove());
  p.commit({ 'pkgs/app/vitest.config.ts': 'export default { test: {} };\n' });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared, [{ file: 'pkgs/app/src/cart.test.ts', package: 'app', why: 'package', newNames: 0 }]);
});

test('a test file whose import the step cannot resolve is compared, one that imports nothing changed is not, and a changed source no test file reaches compares the whole package (D-057)', (t) => {
  const p = project({
    base: {
      'pkgs/app/src/cart.ts': CART,
      'pkgs/app/src/lone.ts': 'export const lone = 1;\n',
      'pkgs/app/src/a.test.ts': testFile(['a']),
      'pkgs/app/src/b.test.ts': testFile(['b'], { imports: "import { add } from '@/cart';" }),
      'pkgs/app/src/c.test.ts': testFile(['c'], { imports: "import { lone } from './lone';\nconst add = (x, y) => x + y;" }),
    },
  });
  t.after(() => p.remove());
  p.commit({ 'pkgs/app/src/cart.ts': `${CART}// more\n` });
  let { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why]).sort(), [['pkgs/app/src/a.test.ts', 'imports'], ['pkgs/app/src/b.test.ts', 'unseen']]);
  p.git(['checkout', '-q', '-B', 'work', 'main']);
  p.commit({ 'pkgs/app/src/unused.ts': 'export const unused = 1;\n' });
  ({ status, record } = p.run());
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why]).sort(), [['pkgs/app/src/a.test.ts', 'package'], ['pkgs/app/src/b.test.ts', 'unseen'], ['pkgs/app/src/c.test.ts', 'package']]);
});

test('a named root file compares every package; any other file outside every package, or a lockfile alone, runs nothing (D-057)', (t) => {
  const tmp = tmpFolder(t);
  const log = join(tmp, 'calls.jsonl');
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, 'pkgs/app/src/cart.test.ts': testFile(['adds']), 'tsconfig.json': '{}\n', 'README.md': 'one\n' }, config: { envDump: log } });
  t.after(() => p.remove());
  p.commit({ 'README.md': 'two\n' });
  let { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared, []);
  assert.equal(existsSync(log), false, 'the runner was called');
  p.git(['checkout', '-q', '-B', 'work', 'main']);
  p.commit({ 'pnpm-lock.yaml': `${p.read('pnpm-lock.yaml')}\n` });
  ({ status, record } = p.run());
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared, []);
  assert.equal(existsSync(log), false, 'the runner was called');
  p.git(['checkout', '-q', '-B', 'work', 'main']);
  p.commit({ 'tsconfig.json': '{ "compilerOptions": {} }\n' });
  ({ status, record } = p.run());
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual(record.compared, [{ file: 'pkgs/app/src/cart.test.ts', package: 'app', why: 'package', newNames: 0 }]);
});

test('during the base run the copy holds the base tree exactly, and the head tree after it (D-057)', (t) => {
  const tmp = tmpFolder(t);
  const log = join(tmp, 'presence.jsonl');
  const paths = ['pkgs/app/src/old.ts', 'pkgs/app/src/extra.ts'];
  const p = project({ base: { 'pkgs/app/src/cart.ts': CART, 'pkgs/app/src/cart.test.ts': testFile(['adds']), 'pkgs/app/src/old.ts': 'export const old = 1;\n' }, config: { presence: { log, paths } } });
  t.after(() => p.remove());
  p.commit({ 'pkgs/app/src/old.ts': null, 'pkgs/app/src/extra.ts': 'export const extra = 1;\n' });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  const head = { 'pkgs/app/src/old.ts': false, 'pkgs/app/src/extra.ts': true };
  const base = { 'pkgs/app/src/old.ts': true, 'pkgs/app/src/extra.ts': false };
  assert.deepEqual(lines(log).map((l) => [l.call, l.there]), [['list', head], ['list', base], ['run', base], ['run', head]]);
});

test('a base or head run that writes no report, or a base run that does not load the file, stops the run: it is never a pass (D-057)', (t) => {
  // Each entry holds where line 7 lacks `has`: the first two on the base only, the last on the head only.
  const atBase = { file: ROUTES, line: 7, has: "'r:three'" };
  const atHead = { file: ROUTES, line: 7, has: '];' };
  const excuse = /excuse `pkgs\/app\/src\/routes\.test\.ts` in `ci\/exceptions\.yaml`/;
  for (const [rule, said, ways] of [
    [{ noResultWhen: [atBase] }, /wrote no report of `pkgs\/app\/src\/routes\.test\.ts` on the base branch/, excuse],
    [{ tests: { 'route %i': { ...KILL, loadFailsWhen: [atBase] } } }, /on the base branch did not load it/, excuse],
    [{ noResultWhen: [atHead] }, /wrote no report of `pkgs\/app\/src\/routes\.test\.ts` at the path/, /Vitest config/],
  ]) {
    const p = project({ base: { [ROUTES]: routes(['one', 'two']), [ROUTES_TEST]: routesTest }, config: { rowsFrom: ROWS, ...rule } });
    t.after(() => p.remove());
    p.commit({ [ROUTES]: routes(['one', 'two', 'three']) });
    const { status, record } = p.run();
    assert.equal(status, 2);
    assert.match(record.stopped, said);
    assert.match(record.stopped, ways);
  }
});
