// scripts/mutation.test.mjs, part: a run whose time ends while it compares (§3.5, #847). It names each test file it did
// not compare and what picked it, and is never a pass. No test here waits for a limit: the clock is moved past it at a
// chosen run of the stand-in.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { outsideOf } from '../../ci/checks/lib/mutation-compare.mjs';
import { verdict } from '../../ci/checks/meta/mt1-tests-can-fail.mjs';
import { runMutation } from '../../ci/mutation.mjs';
import { CART, project, testFile } from './project.mjs';

const SRC = 'pkgs/app/src/';
const CART_TS = `${SRC}cart.ts`;
const ROUTES = `${SRC}routes.ts`;
const [OWN, X, Y] = ['cart', 'x', 'y'].map((n) => `${SRC}${n}.test.ts`);
const KILL = { failsWhen: [{ file: CART_TS, line: 2, has: 'return a + b' }] };
const usesRoutes = (name) => testFile([name], { imports: "import { route } from './routes';\nconst add = (a, b) => a + b;" });
const states = (record) => record.tests.map((x) => [x.name, x.state]);
const findings = (record) => verdict(record, { today: '2026-12-24' }).findings;
const ids = (record) => findings(record).map((f) => f.where);

// Runs the step in this process, with the clock past the limit from the `nth` run of `file` on.
async function endsAt(t, { base, config = {}, change, file, nth }) {
  const dir = mkdtempSync(join(tmpdir(), 'mutation-clock-'));
  const log = join(dir, 'log.jsonl');
  const p = project({ base, config: { ...config, presence: { log, paths: [] } } });
  const now = Date.now;
  t.after(() => {
    Date.now = now;
    p.remove();
    rmSync(dir, { recursive: true, force: true });
  });
  p.commit(change);
  const over = () => existsSync(log) && readFileSync(log, 'utf8').split('\n').filter((l) => l.includes(`"file":"${file.slice('pkgs/app/'.length)}"`)).length >= nth;
  Date.now = () => now() + (over() ? 3_600_000 : 0);
  try {
    return await runMutation({ root: p.root });
  } finally {
    Date.now = now;
  }
}

test('a limit that ends in the compare names each file not compared and what picked it, and marks each new test out-of-time (#847)', async (t) => {
  // Each compared file runs once on the base and once on the head: y's second run is the last of the compare. A file the
  // owner kept out is picked too, and is neither run nor left.
  const kept = `${SRC}e2e/flow.test.ts`;
  const record = await endsAt(t, {
    base: {
      [CART_TS]: CART, [ROUTES]: "export const route = 'a';\n", [X]: usesRoutes('x'), [Y]: usesRoutes('y'),
      [kept]: testFile(['flow'], { imports: "import { route } from '../routes';\nconst add = (a, b) => a + b;" }),
      'ci/tests-can-fail.yaml': 'entries:\n  - package: app\n    keep-out: src/e2e\n    reason: browser tests\n',
    },
    config: { tests: { own: KILL } }, change: { [OWN]: testFile(['own']), [ROUTES]: "export const route = 'b';\n" }, file: Y, nth: 2,
  });
  assert.deepEqual([record.stopped, record.outOfTime], [null, true]);
  assert.deepEqual(record.compared.map((c) => [c.file, c.why]).sort(), [[kept, 'kept-out'], [X, 'imports']]);
  assert.deepEqual(record.uncompared, [{ file: Y, package: 'app', why: 'imports', by: [ROUTES] }]);
  assert.deepEqual(states(record), [['own', 'out-of-time']]);
  assert.deepEqual(ids(record), [`${OWN}:4#out-of-time`, 'run#not-compared']);
  assert.match(findings(record)[1].detail, /with 1 of 2 test files compared and 1 left, picked by `pkgs\/app\/src\/routes\.ts`, so this is not a pass/);
});

// In the run on the base the copy holds the base's files, so nothing of the pull request's own code is there to judge on.
test('a limit that ends in a compared file\'s run, on the base or on the head, marks the test of an added source file, and of one that had no code on the base, out-of-time (#847)', async (t) => {
  const [FRESH, TYPES] = ['fresh', 'types'].map((n) => `${SRC}${n}.ts`);
  const testOf = (n) => testFile([n], { imports: `import { add } from './${n}';` });
  for (const nth of [1, 2]) {
    const record = await endsAt(t, {
      base: { [CART_TS]: CART, [ROUTES]: "export const route = 'a';\n", [TYPES]: 'export type Price = number;\n', [X]: usesRoutes('x') },
      change: { [ROUTES]: "export const route = 'b';\n", [FRESH]: CART, [TYPES]: CART, [`${SRC}fresh.test.ts`]: testOf('fresh'), [`${SRC}types.test.ts`]: testOf('types') }, file: X, nth,
    });
    assert.equal(record.stopped, null, `run ${nth} of x`);
    assert.deepEqual(states(record), [['fresh', 'out-of-time'], ['types', 'out-of-time']]);
    assert.deepEqual([record.uncompared.map((u) => u.file), record.notJudged, record.order], [[X], [], []]);
    assert.deepEqual(ids(record), [`${SRC}fresh.test.ts:4#out-of-time`, `${SRC}types.test.ts:4#out-of-time`, 'run#not-compared']);
    assert.deepEqual(findings(record).map((f) => /^Set a higher `time-limit-seconds`/.test(f.fix)), [true, true, true]);
  }
});

test('a held call whose base run ended before the limit keeps its answer, and the run is still red (#847, #722)', async (t) => {
  const own = `${testFile(['own'])}\nit.each(rows)('row %i', () => {\n  expect(add(1, 2)).toBe(3);\n});\n`;
  const TABLE = `${SRC}rows.ts`;
  const at = (nth) => endsAt(t, {
    config: { rowsFrom: { 'row %i': { file: TABLE, has: "'r:" } } },
    base: { [CART_TS]: CART, [TABLE]: 'export const rows = [];\n', [ROUTES]: "export const route = 'a';\n", [X]: usesRoutes('x'), [OWN]: own },
    change: { [OWN]: `${own}// touched\n`, [ROUTES]: "export const route = 'b';\n" }, file: X, nth,
  });
  const [early, late] = [await at(1), await at(2)];
  assert.deepEqual([early, late].map((r) => [r.stopped, r.notJudged.map((n) => n.why)]), [[null, ['narrowed']], [null, ['out-at-base']]]);
  assert.match(early.notJudged[0].detail, /, and time ran out before the runs on the base branch ended$/);
  assert.ok(ids(early).some((id) => id.endsWith('#left-out')) && !ids(late).some((id) => id.endsWith('#left-out')));
  for (const r of [early, late]) assert.ok(ids(r).includes('run#not-compared'));
});

test('a limit that ends in the first base run names every picked file, by what picked it, also with no test file changed (#847)', async (t) => {
  const lone = `${SRC}lone.ts`;
  const Z = `${SRC}z.test.ts`;
  const record = await endsAt(t, {
    base: { [CART_TS]: CART, [ROUTES]: "export const route = 'a';\n", [X]: usesRoutes('x'), [Y]: testFile(['y'], { imports: "import { add } from '@/cart';" }), [Z]: testFile(['z']) },
    change: { [ROUTES]: "export const route = 'b';\n", [lone]: 'export const lone = 1;\n' }, file: X, nth: 1,
  });
  assert.deepEqual([record.stopped, record.outOfTime], [null, true]);
  assert.deepEqual([record.compared, record.tests], [[], []]);
  assert.deepEqual(record.uncompared.map((u) => [u.file, u.why, u.by]).sort(), [[X, 'imports', [ROUTES]], [Y, 'unseen', [lone, ROUTES]], [Z, 'package', [lone]]]);
  assert.deepEqual(ids(record), ['run#not-compared']);
});

test('a changed file that is not source, in a package compared whole, is named as what picked each file left (#847)', async (t) => {
  const data = 'pkgs/app/data.json';
  const record = await endsAt(t, { base: { [CART_TS]: CART, [X]: testFile(['x']), [Y]: testFile(['y']) }, change: { [data]: '{}\n' }, file: X, nth: 1 });
  assert.deepEqual(record.uncompared.map((u) => [u.file, u.why, u.by]), [[X, 'package', [data]], [Y, 'package', [data]]]);
  assert.match(findings(record)[0].detail, /with 0 of 2 test files compared and 2 left, 2 of them picked by `pkgs\/app\/data\.json`, so/);
});

test('a source file no test file reaches picks the test files of its own package only (#847)', async (t) => {
  const [lone, other, Z] = [`${SRC}lone.ts`, 'pkgs/zed/src/other.ts', 'pkgs/zed/src/z.test.ts'];
  const zed = { name: 'zed', private: true, scripts: { test: 'vitest run' }, devDependencies: { vitest: 'link:../../standin' } };
  const record = await endsAt(t, {
    base: { [CART_TS]: CART, [X]: testFile(['x']), 'pkgs/zed/package.json': JSON.stringify(zed), 'pkgs/zed/src/cart.ts': CART, [Z]: testFile(['z']) },
    change: { [lone]: 'export const lone = 1;\n', [other]: 'export const other = 1;\n' }, file: X, nth: 1,
  });
  assert.deepEqual(record.uncompared.map((u) => [u.file, u.package, u.by]).sort(), [[X, 'app', [lone]], [Z, 'zed', [other]]]);
});

test('a new test the compare found before time ran out is out-of-time, never dropped (#847)', async (t) => {
  const rows = (n) => `export const routes = [\n${Array.from({ length: n }, (_, i) => `  'r:${i}',\n`).join('')}];\n`;
  const table = (name) => `import { it, expect } from 'vitest';\nimport { routes } from './routes';\nimport { add } from './cart';\n\nit.each(routes)('${name} %i', () => {\n  expect(add(1, 2)).toBe(3);\n});\n`;
  const record = await endsAt(t, {
    base: { [CART_TS]: CART, [ROUTES]: rows(1), [X]: table('x'), [Y]: table('y') },
    config: { rowsFrom: { 'x %i': { file: ROUTES, has: "'r:" }, 'y %i': { file: ROUTES, has: "'r:" } } }, change: { [ROUTES]: rows(2) }, file: Y, nth: 2,
  });
  assert.equal(record.stopped, null);
  assert.deepEqual(states(record), [['x 2', 'out-of-time']]);
  assert.deepEqual(record.uncompared.map((u) => u.file), [Y]);
});

test('a limit that ends in a changed file\'s clean run, before any file is picked, is out-of-time on the run (#847)', async (t) => {
  const record = await endsAt(t, { base: { [CART_TS]: CART, [X]: testFile(['x']) }, change: { [OWN]: testFile(['own']), [CART_TS]: `${CART}// more\n` }, file: OWN, nth: 1 });
  assert.deepEqual([record.outOfTime, record.tests, record.uncompared], [true, [], []]);
  assert.deepEqual(ids(record), ['run#out-of-time']);
});

test('a run that ends in time leaves nothing uncompared (#847)', (t) => {
  const p = project({ base: { [CART_TS]: CART, [ROUTES]: "export const route = 'a';\n", [X]: usesRoutes('x') }, config: { tests: { own: KILL } } });
  t.after(() => p.remove());
  p.commit({ [OWN]: testFile(['own']), [ROUTES]: "export const route = 'b';\n" });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual([record.outOfTime, record.uncompared, record.compared.map((c) => c.file), states(record), ids(record)], [false, [], [X], [['own', 'judged']], []]);
});

test('a run names in its record the changed source file it compared less for, and passes (#847)', (t) => {
  const p = project({ base: { [CART_TS]: CART, [ROUTES]: "export const route = 'a';\n", [X]: usesRoutes('x') }, config: { tests: { own: KILL } } });
  t.after(() => p.remove());
  p.commit({ [OWN]: testFile(['own']), [CART_TS]: `${CART}// more\n` });
  const { status, record } = p.run();
  assert.equal(status, 0, record?.stopped);
  assert.deepEqual([record.compared, record.comparedLess, ids(record)], [[], [{ file: CART_TS, package: 'app', cause: 'own-test', by: [OWN], left: [X] }], []]);
});

test('a package compared whole keeps each changed file that asked for it (#847)', () => {
  const packages = [{ dir: 'pkgs/app', name: 'app', vitest: true, json: {} }, { dir: 'pkgs/api', name: 'api', vitest: true, json: {} }];
  const { whole } = outsideOf(['tsconfig.json', 'pkgs/app/data.json', CART_TS], [`${SRC}gone.ts`], packages);
  assert.deepEqual([...whole].map(([p, by]) => [p.name, by]), [['app', ['tsconfig.json', 'pkgs/app/data.json', `${SRC}gone.ts`]], ['api', ['tsconfig.json']]]);
});
