#!/usr/bin/env node
// What starts a workflow, as W1 reads it (ci/checks/lib/workflows.mjs workflowTrigger, #239): which `on:` shapes
// count as running on a pull request or a push to a branch, which do not, and which are not read at all.
// The reader under it (the pinned parser, and what is refused in front of it) is scripts/workflow-yaml.test.mjs.
// Every workflow text here is inert: none is run.
// Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { classify, loadOwnership } from '../ci/checks/lib/ownership.mjs';
import { readWorkflow } from '../ci/checks/lib/workflow-yaml.mjs';
import { workflowCommands, workflowTrigger } from '../ci/checks/lib/workflows.mjs';

const JOB = 'jobs:\n  a:\n    steps:\n      - run: pnpm test\n';
const trigger = (on) => workflowTrigger(`name: x\n${on}\n${JOB}`);
const counts = (on) => assert.deepEqual([trigger(on).counts, trigger(on).unread], [true, null], on);
const doesNot = (on) => assert.deepEqual([trigger(on).counts, trigger(on).unread], [false, null], on);
const unread = (on, reason) => {
  const t = trigger(on);
  assert.deepEqual([t.counts, t.issues, t.called], [false, false, false], on);
  assert.match(t.unread ?? '', reason, on);
};

test('a pull request, or a push to a branch, counts', () => {
  counts('on: pull_request');
  counts('on: push');
  counts('on: [pull_request]');
  counts('on: [workflow_dispatch, "push"]  # both');
  counts('"on":\n  pull_request:');
  counts("'on':\n  push:\n    branches: [main]");
  counts('on:\n  - workflow_dispatch\n  - pull_request');
  counts('on:\n  pull_request:\n  push:\n    branches: [main]');
  counts('on:\n  push:\n    branches:\n      - main\n      - "release/**"\n    tags: [v1]');
  counts('on:\n  push:\n    branches-ignore: [wip]');
  counts('on:\n  push:\n    tags: [v1]\n    branches-ignore: [wip]');
  counts('on:\n  workflow_dispatch:\n    inputs:\n      why: { type: string }\n  pull_request: null');
  counts('on:\n  pull_request:\n    types: [opened, edited, synchronize, reopened]');
  counts('on:\n  pull_request:\n    types:\n      - labeled\n      - reopened');
  counts('on:\n  push:\n    branches: [main]\n  workflow_dispatch: {}     # manual run');
  counts('on:\n    schedule:\n        - cron: "0 3 * * *"\n    push:\n');
  counts('on:\r\n  pull_request:\r');
  // Spellings a reader of text refused, which YAML reads as the same value: a text or a bracketed list on the
  // line after its key, a list at its key's indentation, a bracketed list over lines, each spelling of null.
  counts('on:\n  push:\n    branches:\n      main');
  counts('on:\n  push');
  counts('on:\n  push:\n    branches:\n    - main');
  counts('on:\n- workflow_dispatch\n- pull_request');
  counts('on: [push,\n  pull_request]');
  counts('on:\n  pull_request:\n    types:\n      [opened]');
  counts('on:\n  pull_request: ~');
  counts('on:\n  pull_request: Null');
  counts('on:\n  pull_request: NULL');
});

test('a path filter is not read: the event decides', () => {
  counts('on:\n  push:\n    branches: [main]\n    paths-ignore:\n      - "docs/**"\n      - "**.md"');
  counts('on:\n  push:\n    paths: ["src/**"]');
  counts('on:\n  pull_request:\n    paths-ignore: ["**.md"]\n    branches: [main]');
});

test('a tag, a schedule, a dispatch, a reusable workflow and every other event do not count', () => {
  doesNot('on: workflow_dispatch');
  doesNot('on: [workflow_call, schedule]');
  doesNot("on:\n  push:\n    tags: ['v*']");
  doesNot('on:\n  push:\n    tags-ignore:\n      - old');
  doesNot("on:\n  schedule:\n    - cron: '0 3 * * *'");
  doesNot('on:\n  workflow_call:\n    inputs:\n      push:\n        type: string');
  doesNot('on:\n  pull_request_target:');
  doesNot("on:\n  schedule:\n    - cron: '0 9 * * 0'\n  workflow_dispatch: {}");
  doesNot('on:\n  issues:\n    types: [opened, edited]');
  doesNot('on:\n  pull_request:\n    types: [closed]');
  doesNot('on:\n  release:\n    types: [published]\n  workflow_dispatch:');
});

test('an issue being opened is told apart, and never counts as a change', () => {
  const issues = (on, want) => assert.deepEqual(trigger(on), { counts: false, issues: want, called: false, unread: null }, on);
  issues('on: issues', true);
  issues('on: [issues, workflow_dispatch]', true);
  issues('on:\n  issues:\n    types: [opened, edited]', true);
  issues('on:\n  issues:\n    types:\n      - opened', true);
  issues('on:\n  issues:\n    types: [closed]', false);
  issues('on:\n  issue_comment:', false);
  issues('on:\n  workflow_dispatch:\n    inputs:\n      issues:\n        type: string', false);
  assert.deepEqual(trigger('on: [issues, pull_request]'), { counts: true, issues: true, called: false, unread: null });
  unread('on:\n  issues:\n    types: []', /types under issues is empty/);
  unread('on:\n  issues:\n    types: ${{ vars.T }}', /not a filter/);
});

test('a shape that is not read counts for nothing, and the reason holds none of the file\'s text', () => {
  unread('', /no top-level on:/);
  unread('  on: pull_request', /not YAML the parser can read/);
  unread('# on: pull_request', /no top-level on:/);
  unread('on: pull_request\non: push', /written more than once/);
  unread('on:', /is empty/);
  unread('on: { pull_request: {} }', /not an event/);
  unread('on: ${{ vars.EVENTS }}', /not an event/);
  unread('on: *events', /holds an alias/);
  unread('on: &events [pull_request]', /holds an anchor/);
  unread('on: [push, push]', /not an event/);
  unread('on: [pull_request, [push]]', /not an event/);
  unread('on: []', /not an event/);
  unread('on: Pull_Request', /not an event/);
  unread('on:\n  pull_request: { types: [opened] }', /inline value/);
  unread('on:\n  push: [main]', /inline value/);
  unread('on:\n  push: main', /inline value/);
  unread('on:\n  pull_request: ""', /inline value/);
  // Any other case of the word is a text to YAML, so the event has a value: unread.
  for (const text of ['nUlL', 'NULl', 'nULL']) unread(`on:\n  pull_request: ${text}`, /inline value/);
  unread('on:\n  push:\n    tags: [v1]\n    branches: [nUlL]', /holds an empty entry/);
  unread('on:\n  push:\n    Branches: [main]', /not a filter/);
  unread("on:\n  push:\n    tags: [v1]\n    branches: [' ']", /holds an empty entry/);
  unread('on:\n  push:\n    - main', /not a filter/);
  unread('on:\n  secret-name:', /not an event/);
  unread('on:\n  <<: *events', /merge key/);
  unread('on:\n  pull_request:\n  pull_request:', /written more than once/);
  unread('on:\n  - push\n  pull_request:', /not YAML the parser can read/);
  unread('on:\n\tpull_request:', /not YAML the parser can read/);
  unread('on:\n    push:\n  pull_request:', /not YAML the parser can read/);
  unread('on:\n  push:\n    branches: *main', /holds an alias/);
  unread('on:\n  pull_request:\n    types: !!seq [opened]', /holds a tag/);
  unread('on:\n  push:\n    branches: ${{ vars.B }}', /not a filter/);
  unread('on:\n  push:\n    branches: { a: b }', /not a filter/);
  unread('on:\n  push:\n    branches: [a, [b]]', /not a list/);
  unread('on:\n  push:\n    branches:\n      - main\n    branches: [x]', /written more than once/);
  unread('on:\n  push:\n    branches: []', /branches under push is empty/);
  unread('on:\n  push:\n    branches:\n    tags: [v1]', /branches under push is empty/);
  unread('on:\n  pull_request:\n    types: []', /types under pull_request is empty/);
  unread("on:\n  push:\n    tags: [v1]\n    branches: ['']", /holds an empty entry/);
  unread('on:\n  push:\n    tags: [v1]\n    branches: null', /holds an empty entry/);
  unread('on:\n  push:\n    tags: [v1]\n    branches: ~', /holds an empty entry/);
  unread('on:\n  push:\n    tags: [v1]\n    branches: Null', /holds an empty entry/);
  unread('on:\n  push:\n    tags: [v1]\n    branches: [NULL]', /holds an empty entry/);
  unread("on:\n  push:\n    tags: [v1]\n    branches: ['!**']", /only refuses/);
  unread("on:\n  push:\n    tags: ['v*']\n    branches-ignore: ['**']", /ignores every branch/);
  // One quoted entry with commas in it is one type, and none of the three that run on a change.
  doesNot('on:\n  pull_request:\n    types: ["closed,opened,x"]');
  for (const on of ['on: { secret-name: {} }', 'on:\n  secret-name:', 'on:\n  push:\n    branches: *secret', 'on:\n  push:\n    secret: { a: b }']) {
    assert.doesNotMatch(trigger(on).unread, /secret/);
  }
});

test('only the commands of a workflow that counts are read, and an unread file is named', () => {
  const root = mkdtempSync(join(tmpdir(), 'slipway-commands-'));
  try {
    assert.deepEqual(workflowCommands(root), { commands: [], issueCommands: [], files: 0, counted: 0, issueOnly: 0, unread: [], unfollowed: [] });
    const dir = join(root, '.github', 'workflows');
    mkdirSync(dir, { recursive: true });
    const write = (name, on, cmd) => writeFileSync(join(dir, name), `on: ${on}\njobs:\n  a:\n    steps:\n      - run: ${cmd}\n`);
    write('ci.yml', 'pull_request', 'pnpm test');
    write('odd.yaml', '{ push: {} }', 'pnpm lint');
    write('issue.yml', 'issues', 'node ci/checks/meta/i1.mjs');
    write('both.yml', '[issues, push]', 'pnpm build');
    write('release.yml', "\n  push:\n    tags: ['v*']", 'pnpm meta');
    writeFileSync(join(dir, 'notes.txt'), 'on: pull_request\n      - run: pnpm build\n');
    const read = workflowCommands(root);
    assert.deepEqual(read.commands, [{ where: '.github/workflows/both.yml:5', cmd: 'pnpm build' }, { where: '.github/workflows/ci.yml:5', cmd: 'pnpm test' }]);
    assert.deepEqual(read.issueCommands, [{ where: '.github/workflows/issue.yml:5', cmd: 'node ci/checks/meta/i1.mjs' }]);
    assert.deepEqual([read.files, read.counted, read.issueOnly], [5, 2, 1]);
    assert.deepEqual(read.unread.map((u) => u.file), ['.github/workflows/odd.yaml']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a reusable workflow counts when a workflow that counts calls it by local path, one level', () => {
  assert.equal(trigger('on: workflow_call').called, true);
  assert.equal(trigger('on:\n  workflow_call:\n    inputs:\n      x: { type: string }\n  workflow_dispatch: {}').called, true);
  assert.equal(trigger('on: workflow_dispatch').called, false);
  const root = mkdtempSync(join(tmpdir(), 'slipway-commands-'));
  try {
    const dir = join(root, '.github', 'workflows');
    mkdirSync(dir, { recursive: true });
    const reusable = (name, cmd, extra = '') => writeFileSync(join(dir, name), `on:\n  workflow_call:\njobs:\n  a:\n    steps:\n      - run: ${cmd}\n${extra}`);
    const calls = (uses) => uses.map((u, i) => `  j${i}:\n    uses: ${u}\n`).join('');
    reusable('called.yml', 'pnpm test', calls(['./.github/workflows/nested.yml']));
    reusable('nested.yml', 'pnpm lint');
    reusable('tagged.yml', 'pnpm build');
    reusable('nobody.yml', 'pnpm check');
    reusable('dynamic.yml', 'pnpm typecheck');
    writeFileSync(join(dir, 'manual.yml'), 'on: workflow_dispatch\njobs:\n  a:\n    steps:\n      - run: pnpm test:manual\n');
    writeFileSync(join(dir, 'release.yml'), `on:\n  push:\n    tags: [v1]\njobs:\n${calls(['./.github/workflows/tagged.yml'])}`);
    writeFileSync(join(dir, 'ci.yml'), `on: pull_request\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v7\n      - uses: ./.github/actions/setup\n${calls([
      '"./.github/workflows/called.yml"  # quoted, with a comment',
      './.github/workflows/${{ vars.WHICH }}.yml',
      'octo-org/shared/.github/workflows/remote.yml@v1',
      './.github/workflows/missing.yml',
      './.github/workflows/manual.yml',
      './.github/workflows/../workflows/dynamic.yml',
    ])}`);
    const read = workflowCommands(root);
    assert.deepEqual(read.commands.map((c) => c.cmd), ['pnpm test']);
    assert.deepEqual([read.files, read.counted], [8, 2]);
    assert.deepEqual(read.unfollowed.map((u) => u.file.split('/').at(-1)), ['ci.yml', 'ci.yml', 'called.yml', 'ci.yml', 'ci.yml']);
    assert.deepEqual(read.unfollowed.map((u) => u.reason.split(/[,:] /)[1]), ['holds an expression', 'names a workflow outside this repository', 'and what it calls in turn is not followed', 'names a workflow file that is missing', 'names a workflow file that is missing']);
    for (const u of read.unfollowed) assert.doesNotMatch(u.reason, /octo|vars|missing\.yml|manual\.yml/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Review round 1 of #239's pull request: text that only looks like a trigger or a call.
test('an on: line that is text inside a quoted scalar, a bracket or another document is not the trigger', () => {
  const raw = (text, reason) => {
    const t = workflowTrigger(text);
    assert.deepEqual([t.counts, t.issues, t.called], [false, false, false], text);
    assert.match(t.unread ?? '', reason, text);
  };
  raw('on:\n  pull_request: # note\r    types: [closed]\njobs: {}\n', /line break W1 does not read/);
  raw('on:\n  push: # note\u2028    tags: [v1]\n', /line break W1 does not read/);
  raw('on:\n  push: # note\u0085    tags: [v1]\n', /line break W1 does not read/);
  raw('on:\n  push: # note\u2029    tags: [v1]\n', /line break W1 does not read/);
  raw('{ name: "a\non: push\nz", "on": workflow_dispatch, jobs: {} }\n', /top level is not a block of keys/);
  raw('name: "a\non: push\nz"\n"\\x6fn": workflow_dispatch\njobs: {}\n', /not YAML the parser can read/);
  raw("name: 'it''s\non: push\nz'\njobs: {}\n", /not YAML the parser can read/);
  raw('env:\n  A: "x\non: push\n  z"\njobs: {}\n', /not YAML the parser can read/);
  raw('env:\n  A: |\n    "\n  B: "x\non: push\n  z"\n', /not YAML the parser can read/);
  raw('env:\n  A: [a,\non: push\n  ]\n', /not YAML the parser can read/);
  raw('on:\n  push:\n    tags: "v*\n    branches: x"\n', /not YAML the parser can read/);
  raw('on:\n  workflow_dispatch:\n    inputs:\n      a:\n        default: "x\n  pull_request:\n  zzz:\n        "\n', /not YAML the parser can read/);
  raw('name: x\n---\non: push\n', /more than one document/);
  raw('on: push\n"\\x6fn": workflow_dispatch\n', /written more than once/);
  raw('on: push\n? on\n: workflow_dispatch\n', /written more than once/);
  // What a real workflow holds, and none of it hides anything: an apostrophe in plain text, a quote or a bracket
  // inside a run block, a list over several lines.
  const reads = (text) => assert.deepEqual([workflowTrigger(text).counts, workflowTrigger(text).unread], [true, null], text);
  reads("name: Don't panic # it's fine\non: push\njobs:\n  a:\n    steps:\n      - run: |\n          echo \"[\n      - run: echo it's");
  reads('name: a\nenv:\n  M: [\n    a,\n    ]\non: [pull_request]\n');
  // The parser is stricter than some readers here: a closing bracket at its key's
  // indentation is not YAML to it, so the file is unread, and the reason gives the line.
  raw('name: a\nenv:\n  M: [\n    a,\n  ]\non: [pull_request]\n', /not YAML the parser can read, at line 5$/);
  counts('env:\n  NOTE: >-\n    "on: nothing\n\n    more\non: pull_request');
  for (const head of ['A: |', 'A: |2+  # kept', '- |', '- - B: |-']) {
    counts(`env:\n  ${head}\n          "on: nothing\non: pull_request`);
  }
  unread('env:\n  A: !!str >-\n          "on: nothing\non: pull_request', /holds a tag/);
  unread('env:\n  A: &a |2+  # kept\n          "on: nothing\non: pull_request', /holds an anchor/);
  // A long line is refused in time proportional to its length: nesting that deep is not read.
  const started = Date.now();
  unread(`on: push\nx:\n  ${'- '.repeat(200_000)}x`, /not YAML the parser can read/);
  assert.ok(Date.now() - started < 2000, `${Date.now() - started} ms`);
});

test('only a job\'s own uses: calls a workflow: not a step, a with: value, a run block or a quoted text', () => {
  const root = mkdtempSync(join(tmpdir(), 'slipway-commands-'));
  try {
    const dir = join(root, '.github', 'workflows');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'called.yml'), 'on:\n  workflow_call:\njobs:\n  a:\n    steps:\n      - run: pnpm verify\n');
    const USES = 'uses: ./.github/workflows/called.yml';
    const ci = (body) => writeFileSync(join(dir, 'ci.yml'), `on: pull_request\n${body}`);
    const followed = () => workflowCommands(root).commands.map((c) => c.cmd);
    for (const body of [
      `jobs:\n  a:\n    env:\n      NOTE: |\n        ${USES}\n    steps:\n      - run: pnpm test\n`,
      `jobs:\n  a:\n    steps:\n      - ${USES}\n      - run: pnpm test\n`,
      `jobs:\n  a:\n    steps:\n      - uses: some/action@v1\n        with:\n          ${USES}\n      - run: pnpm test\n`,
      `jobs:\n  a:\n    env:\n      ${USES}\n    steps:\n      - run: pnpm test\n`,
      `jobs:\n  a:\n    name: "x\n      ${USES}\n      y"\n    steps:\n      - run: pnpm test\n`,
      `env:\n  ${USES}\njobs:\n  a:\n    steps:\n      - run: pnpm test\n`,
      `${USES}\njobs:\n  a:\n    steps:\n      - run: pnpm test\n`,
    ]) {
      ci(body);
      assert.deepEqual(followed(), ['pnpm test'], body);
    }
    ci(`jobs:\n  a:\n    steps:\n      - run: pnpm test\n  b:\n    name: b\n    ${USES}   # the call\n`);
    assert.deepEqual(followed(), ['pnpm verify', 'pnpm test']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Which jobs and steps of a shipped workflow run in slipway only, or in projects only (F-16 §10, D-051). The prose job and
// pr-body.yml's Vale steps run in both. A step guarded to slipway reads a file a project lacks; this map names that file,
// and the test fails on any other `is_template` guard in a workflow that ships, or a guard missing from one named here.
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RULES = loadOwnership(SRC);
const SHIPPED_WORKFLOWS = readdirSync(join(SRC, '.github', 'workflows')).map((f) => `.github/workflows/${f}`).filter((p) => classify(RULES, p) !== 'internal').sort();
const TEMPLATE = '${{ github.event.repository.is_template }}';
const GUARDED = {
  '.github/workflows/ci.yml': [
    { what: 'job verify', if: "${{ !github.event.repository.is_template && github.event_name == 'pull_request' && (!github.event.pull_request.draft || github.run_attempt > 1) }}", why: 'slipway has no app; a draft and a push to main do not run it (D-068)' },
    { what: 'step node scripts/prose.test.mjs', if: TEMPLATE, reads: ['scripts/prose.test.mjs', 'scripts/prose-job.test.mjs'] },
  ],
};
// Every job and step of a workflow, named by its job id, or its step name or first run line, with its `if:` as written.
const partsOf = (text) => [...readWorkflow(text).root.entries.get('jobs').entries].flatMap(([id, job]) => [
  { what: `job ${id}`, if: job.entries.get('if')?.value },
  ...(job.entries.get('steps')?.items ?? []).map((step) => ({ what: `step ${String(step.entries.get('name')?.value ?? step.entries.get('run')?.value ?? step.entries.get('uses')?.value).split('\n')[0]}`, if: step.entries.get('if')?.value, run: String(step.entries.get('run')?.value ?? '') })),
]);
const guardsIn = (text) => partsOf(text).filter((p) => /is_template/.test(String(p.if ?? ''))).map((p) => ({ what: p.what, if: String(p.if).trim() }));
const read = (p) => readFileSync(join(SRC, p), 'utf8');

test('a shipped workflow guards only the steps named here, each slipway-only one reading a file no project has; the prose job and Vale steps carry none', () => {
  assert.deepEqual(SHIPPED_WORKFLOWS, ['.github/workflows/ci.yml', '.github/workflows/issue-shape.yml', '.github/workflows/pr-body.yml']);
  for (const p of SHIPPED_WORKFLOWS) {
    assert.deepEqual(guardsIn(read(p)), (GUARDED[p] ?? []).map(({ what, if: cond }) => ({ what, if: cond })), p);
    for (const g of (GUARDED[p] ?? []).filter((g) => g.if === TEMPLATE)) {
      for (const f of g.reads) assert.equal(classify(RULES, f), 'internal', `${g.what} reads ${f}, which a project lacks`);
      const step = partsOf(read(p)).find((s) => s.what === g.what);
      assert.deepEqual(step?.run.split('\n').filter(Boolean), g.reads.map((f) => `node ${f}`), `${p} ${g.what} runs only what it reads`);
    }
  }
  const ci = partsOf(read('.github/workflows/ci.yml'));
  const body = partsOf(read('.github/workflows/pr-body.yml'));
  const prose = [...ci.filter((s) => s.what === 'job prose' || s.what === 'step pnpm check:prose'), ...body.filter((s) => s.what === 'job pr-body' || /Vale|chatbot/.test(s.what))];
  assert.deepEqual(prose.map((s) => s.what), ['job prose', 'step pnpm check:prose', 'job pr-body', 'step Install Vale at the pinned version, sha256 checked', 'step Check the PR body for chatbot phrasing']);
  // No condition of any kind: a skipped job reads as a pass to a required check.
  for (const s of prose) assert.equal(s.if, undefined, `${s.what} runs in every project`);
});

test('the guard test fails on a guard put back on the prose job or a Vale step, and on one taken off the prose test step', () => {
  const ci = read('.github/workflows/ci.yml');
  const body = read('.github/workflows/pr-body.yml');
  const back = ci.replace('    name: prose\n', `    name: prose\n    if: ${TEMPLATE}\n`);
  assert.notEqual(back, ci);
  assert.deepEqual(guardsIn(back).map((g) => g.what), ['job verify', 'job prose', 'step node scripts/prose.test.mjs']);
  const vale = body.replace('        timeout-minutes: 5\n', `        if: ${TEMPLATE}\n        timeout-minutes: 5\n`);
  assert.deepEqual(guardsIn(vale).map((g) => g.what), ['step Check the PR body for chatbot phrasing']);
  const off = ci.replace(`      - if: ${TEMPLATE}\n        run: |`, '      - run: |');
  assert.notEqual(off, ci);
  assert.deepEqual(guardsIn(off).map((g) => g.what), ['job verify']);
});

// D-068: `verify` runs on a pull request that is ready for review. ci.yml must then start when a draft is marked ready.
test('ci.yml starts when a pull request is marked ready, and still on every new commit', () => {
  const types = readWorkflow(read('.github/workflows/ci.yml')).root.entries.get('on').entries.get('pull_request').entries.get('types').items.map((t) => t.value);
  assert.deepEqual(types, ['opened', 'synchronize', 'reopened', 'ready_for_review']);
});

// GitHub reads a skipped job's name as the expression's text and a running job's as its value, so both are checked.
test('verify runs on a ready pull request and on any re-run, never on a draft\'s first run, a push to main or slipway itself, and only a run is named verify', () => {
  const job = readWorkflow(read('.github/workflows/ci.yml')).root.entries.get('jobs').entries.get('verify');
  const written = (key) => String(job.entries.get(key).value).trim();
  // The expressions use only what GitHub and JavaScript read the same way: !, &&, ||, ==, >, texts and context paths.
  const valueOf = (key, { event = 'pull_request', draft, attempt = 1, template = false }) => new Function('github', `return ${/^\$\{\{ (.*) \}\}$/.exec(written(key))[1]}`)({
    event_name: event, run_attempt: attempt, event: { repository: { is_template: template }, pull_request: event === 'pull_request' ? { draft } : {} },
  });
  assert.doesNotMatch(written('name'), /^verify$/, 'a skipped job would report as verify');
  for (const [what, state, runs] of [
    ['ready', { draft: false }, true],
    ['draft', { draft: true }, false],
    ['a draft-era run, re-run', { draft: true, attempt: 2 }, true],
    ['push to main', { event: 'push' }, false],
    ['push to main, re-run', { event: 'push', attempt: 2 }, false],
    ['slipway', { draft: false, template: true }, false],
    ['slipway, re-run', { draft: false, attempt: 2, template: true }, false],
  ]) {
    assert.equal(Boolean(valueOf('if', state)), runs, what);
    assert.equal(valueOf('name', state) === 'verify', runs, `${what}: its name`);
  }
});

test('no other job of a shipped workflow that runs on a pull request can be skipped by a condition', () => {
  const conditional = SHIPPED_WORKFLOWS.map((p) => readWorkflow(read(p)).root).filter((w) => w.entries.get('on').entries?.has('pull_request'))
    .flatMap((w) => [...w.entries.get('jobs').entries].filter(([, job]) => job.entries.has('if') || job.entries.has('needs')).map(([id]) => id));
  assert.deepEqual(conditional, ['verify']);
});
