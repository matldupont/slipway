// The work-order page shows status's plan (F-17 §10): both run on one fixture project and one GitHub world, status as a
// plain `--online` run with a stub `gh` on PATH, the page from the same answers. Then `status --plan`, the mode the page
// uses: what it refuses, and what the page does when it gets no plan. No test calls GitHub.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { collect, render } from '../ci/work-order.mjs';
import { answer } from './fixtures/github-state/gh-stub.mjs';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(SRC, 'scripts', 'fixtures', 'plan-shared');
const STATUS = join(SRC, 'ci', 'status.mjs');
const READ = join(SRC, 'ci', 'checks', 'lib', 'github-state.mjs');
const STUB = join(SRC, 'scripts', 'fixtures', 'github-state', 'gh-stub.mjs');
for (const k of ['CI', 'CHECK_TODAY', 'CHECK_NOW']) delete process.env[k];

const made = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'plan-shared-'));
  made.push(d);
  return d;
};
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

// The stub `gh`, an executable outside every repository.
const BIN = tmp();
writeFileSync(join(BIN, 'gh'), `#!${process.execPath}\nimport(${JSON.stringify(STUB)}).then((m) => m.main());\n`);
chmodSync(join(BIN, 'gh'), 0o755);

const world = () => JSON.parse(readFileSync(join(FIX, 'world.json'), 'utf8'));
// The fixture project outside this checkout, so no branch of this repository claims one of its issues.
function project({ lesson = false, unshaped = false } = {}) {
  const root = tmp();
  cpSync(join(FIX, 'root'), root, { recursive: true });
  if (lesson) {
    mkdirSync(join(root, 'process', 'lessons'), { recursive: true });
    cpSync(join(FIX, 'lesson.md'), join(root, 'process', 'lessons', 'PL-1-x.md'));
  }
  if (unshaped) {
    const p = join(root, 'docs', 'milestones', 'M2-booking.md');
    writeFileSync(p, `${readFileSync(p, 'utf8').trimEnd()}\n4. Not shaped yet (F-04)\n`);
  }
  return root;
}
const stubEnv = (w, log) => {
  const file = join(tmp(), 'world.json');
  writeFileSync(file, JSON.stringify(w));
  return { ...process.env, PATH: `${BIN}${delimiter}${process.env.PATH}`, GH_WORLD: file, ...(log ? { GH_LOG: log } : {}) };
};
const page = (root, w = world(), options) => collect(root, (args) => answer(w, args).stdout, options);

// status's Next, Then and In parallel lines, in order.
function statusLines(root, w) {
  const r = spawnSync(process.execPath, [STATUS, '--online', root], { encoding: 'utf8', env: stubEnv(w) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^- GitHub: read/m);
  const lines = r.stdout.split('\n');
  const steps = lines.map((l) => l.match(/^\*\*(?:Next|Then):\*\* (.*)$/)?.[1]).filter(Boolean);
  const at = lines.indexOf('**In parallel:**');
  const beside = at < 0 ? [] : lines.slice(at + 1, lines.indexOf('', at)).map((l) => l.slice(2));
  return [...steps, ...beside];
}
// Each of the page's Next entries against status's line at the same place: a ticket by its command, a shaping step by
// its command's item, every other step by the whole line.
function assertSame(model, lines) {
  assert.equal(model.next.length, lines.length, lines.join('\n'));
  model.next.forEach((x, i) => {
    if (x.line !== undefined) assert.equal(x.line, lines[i]);
    else if (x.shape !== undefined) assert.ok(lines[i].includes(`M2#${x.shape}`), lines[i]);
    else assert.ok(lines[i].includes(`/work-ticket ${x.n}.`), lines[i]);
  });
}

test('the page and status name the same main step and the same picks, in the same order', () => {
  const root = project();
  const model = page(root);
  assertSame(model, statusLines(root, world()));
  assert.deepEqual(model.next.map((x) => x.n ?? 'line'), [15, 16, 'line']);
});

test('the same with a lesson review on the Next line and the step it displaces under it', () => {
  const root = project({ lesson: true });
  const model = page(root);
  const lines = statusLines(root, world());
  assert.match(lines[0], /lesson review/);
  assertSame(model, lines);
});

test('the same with an item still to shape', () => {
  const root = project({ unshaped: true });
  const model = page(root);
  assertSame(model, statusLines(root, world()));
  assert.ok(model.next.some((x) => x.shape === 4));
});

test('the same with tickets claimed by a branch on GitHub and by a local claim commit', () => {
  const root = project();
  const git = (...args) => assert.equal(spawnSync('git', ['-C', root, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args]).status, 0, args.join(' '));
  git('init', '-q', '-b', 'main');
  git('commit', '-q', '--allow-empty', '-m', 'base');
  git('switch', '-q', '-c', 'i16-y');
  git('commit', '-q', '--allow-empty', '-m', 'claim #16');
  git('switch', '-q', 'main');
  const w = { ...world(), refs: [{ name: 'i15-x', date: new Date().toISOString() }] };
  const model = page(root, w);
  assertSame(model, statusLines(root, w));
  assert.ok(!model.next.some((x) => x.n === 15 || x.n === 16), JSON.stringify(model.next));
});

test('every ticket and shaping step in Next has its item on the page, an item that says TBD included', () => {
  const root = project({ unshaped: true });
  const p = join(root, 'docs', 'milestones', 'M2-booking.md');
  writeFileSync(p, readFileSync(p, 'utf8').replace(/ \(F-0(\d)\)/g, ' TBD (F-0$1)'));
  const model = page(root);
  assertSame(model, statusLines(root, world()));
  const items = model.milestone.items;
  for (const x of model.next) {
    if (x.n !== undefined) assert.ok(items.some((i) => i.leaves.some((l) => l.n === x.n)), `#${x.n}`);
    if (x.shape !== undefined) assert.ok(items.some((i) => i.n === x.shape), `item ${x.shape}`);
  }
  assert.ok(model.next.some((x) => x.n === 15) && model.next.some((x) => x.shape === 4));
});

// What the page pipes to `status --plan`, caught by a script standing in for status.
function piped(root, w) {
  const dir = tmp();
  const out = join(dir, 'stdin');
  const script = join(dir, 'status.mjs');
  writeFileSync(script, `import { readFileSync, writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(out)}, readFileSync(0));\nprocess.stdout.write('{"reviews":null,"main":{"text":"x"},"picks":[],"leaves":[]}');\n`);
  page(root, w, { status: script });
  return readFileSync(out, 'utf8');
}
const read = (root, w) => spawnSync(process.execPath, [READ, root, '10,11,16'], { encoding: 'utf8', env: stubEnv(w) }).stdout;
const plan = (root, input, { flags = [], env = process.env } = {}) => spawnSync(process.execPath, [STATUS, '--plan', ...flags, root], { input, encoding: 'utf8', env });
const NO_PLAN = 'status: --plan found no GitHub read it can use on stdin\n';

test('only the page\'s own read asks GitHub for titles: the read status pipes itself never does', () => {
  const root = project();
  const asked = [];
  collect(root, (args) => (asked.push(args.join(' ')), answer(world(), args).stdout));
  assert.match(asked[0], /title number state/);
  const log = join(tmp(), 'gh.log');
  const r = spawnSync(process.execPath, [READ, root, '10,11,16'], { encoding: 'utf8', env: stubEnv(world(), log) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(log, 'utf8'), /number state/);
  assert.doesNotMatch(readFileSync(log, 'utf8'), /\btitle\b/);
});

test('the page pipes exactly what the read\'s child prints, so no title reaches status', () => {
  const root = project();
  const w = world();
  w.issues[1].subIssues[2].title = 'MARKER-title';
  const sent = piped(root, w);
  assert.equal(sent, read(root, w));
  assert.ok(!sent.includes('MARKER'));
  const r = plan(root, sent);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!r.stdout.includes('MARKER'));
  assert.equal(page(root, w).next[0].title, 'MARKER-title', 'the page itself shows it');
});

test('status --plan never reads GitHub and never writes STATE.md', () => {
  const root = project();
  const input = read(root, world());
  writeFileSync(join(root, 'STATE.md'), 'kept\n');
  const before = readdirSync(root).sort();
  const log = join(tmp(), 'log');
  const r = plan(root, input, { env: stubEnv(world(), log) });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).main.issue, 15);
  assert.ok(!existsSync(log), 'no gh call');
  assert.equal(readFileSync(join(root, 'STATE.md'), 'utf8'), 'kept\n');
  assert.deepEqual(readdirSync(root).sort(), before);
});

for (const flag of ['--hook', '--online', '--write', '--refresh', '--refresh-run']) {
  test(`status --plan with ${flag} exits 2, prints nothing and writes nothing`, () => {
    const root = project();
    const r = plan(root, read(root, world()), { flags: [flag] });
    assert.deepEqual([r.status, r.stdout, r.stderr], [2, '', '']);
    assert.ok(!existsSync(join(root, 'STATE.md')));
  });
}

test('status --plan without a read it can use exits 1 with fixed words and no plan', () => {
  const root = project();
  const whole = read(root, world());
  // The last has the right shape and a value status cannot take: its error is not printed either.
  const thrown = JSON.stringify({ ...JSON.parse(whole), leaves: [null] });
  for (const input of ['', 'SENTINEL', whole.slice(0, whole.length / 2), '{"failed":"error"}', '{"ok":true}', '{"ok":true,"leaves":"SENTINEL"}', thrown]) {
    const r = plan(root, input);
    assert.deepEqual([r.status, r.stdout, r.stderr], [1, '', NO_PLAN], input.slice(0, 40));
  }
});

test('status --plan takes a read only with every list, `remote`, `branchesMore` and the four counts', () => {
  const root = project();
  const whole = JSON.parse(read(root, world()));
  const without = [...['items', 'leaves', 'prs', 'shaped', 'remote', 'branchesMore', 'counts'].map((k) => [k, { ...whole, [k]: undefined }]),
    ...Object.keys(whole.counts).filter((k) => k !== 'otherAccount').map((k) => [k, { ...whole, counts: { ...whole.counts, [k]: 'SENTINEL' } }]),
    ['remote as a list', { ...whole, remote: [] }]];
  for (const [name, input] of without) {
    const r = plan(root, JSON.stringify(input));
    assert.deepEqual([r.status, r.stdout, r.stderr], [1, '', NO_PLAN], name);
  }
});

test('a status that gives no plan stops the page with fixed words, and none of its own', () => {
  const root = project();
  const dir = tmp();
  const script = join(dir, 'status.mjs');
  const stops = (body, options = {}) => {
    writeFileSync(script, body);
    assert.throws(() => page(root, world(), { status: script, ...options }), { message: 'pnpm status gave no plan; run pnpm status' }, body);
  };
  stops("process.stdout.write('# STATE — SENTINEL, from a status that ignores --plan\\n');");
  stops("process.stderr.write('SENTINEL'); process.exit(1);");
  stops("process.stdout.write('{}');");
  // A whole plan, from a status that failed.
  const WHOLE = { reviews: null, main: { text: 'x' }, picks: [], leaves: [] };
  stops(`process.stdout.write('${JSON.stringify(WHOLE)}'); process.exitCode = 1;`);
  // Each part of a plan, missing or wrong.
  for (const part of [{ reviews: 1 }, { main: {} }, { picks: 'x' }, { picks: [{}] }, { leaves: null }, { shape: { n: '1' } }]) {
    stops(`process.stdout.write('${JSON.stringify({ ...WHOLE, ...part })}');`);
  }
  // A whole plan, but too late: only the time limit stops the page taking it.
  stops(`setTimeout(() => process.stdout.write('{"reviews":null,"main":{"text":"x"},"picks":[],"leaves":[]}'), 3000);`, { timeout: 300 });
});

test('the page runs the status beside it, never one in the project it reads', () => {
  const root = project();
  mkdirSync(join(root, 'ci'));
  writeFileSync(join(root, 'ci', 'status.mjs'), "import { writeFileSync } from 'node:fs';\nwriteFileSync(new URL('../ran', import.meta.url), '');\n");
  assert.match(render(page(root)), /work-ticket 15/);
  assert.ok(!existsSync(join(root, 'ran')));
});
