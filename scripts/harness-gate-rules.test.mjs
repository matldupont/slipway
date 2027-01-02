#!/usr/bin/env node
// What the guard reads, and for how long (#894): every gate rule of the pinned settings, wherever it stands and whatever
// its path holds; and git held to a limit of processor time, so a listing git cannot finish holds the session instead of
// losing the block. Fixture: harness-fixture.mjs. Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { gateGlobs } from '../ci/checks/lib/gate-files.mjs';
import { SRC, TRUST, SID, STATE, T, commands, work, git, put, marks, reset, clean, head, commitAll, pinTo, allRun, held, run, say } from './harness-fixture.mjs';

// #894: the guard's own reader, cut out of its text and run on a settings file. BEFORE is the reader it replaced, which
// read one rule a line: every rule it found must still be found, in the same order.
const GUARD = readFileSync(join(SRC, 'process/harness/hooks/base-guard.sh'), 'utf8');
const reader = GUARD.match(/^paths\(\) \{\n[\s\S]*?\n\}\n/m)?.[0] ?? 'paths() { echo no reader found >&2; }\n';
const BEFORE = `paths() { g x | sed -n 's/^[[:space:]]*"Edit(\\([^/~][^)]*\\))",\\{0,1\\}[[:space:]]*$/\\1/p'; }\n`;
const rules = (text, fn = reader, env = {}) => {
  const r = spawnSync('/bin/sh', ['-c', `g() { cat "$F"; }\n${fn}paths x`], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', F: join(T, 'rules.json'), ...env }, input: writeFileSync(join(T, 'rules.json'), text) ?? '' });
  assert.equal(`${r.status} ${r.stderr}`, '0 ', text.slice(0, 80));
  return r.stdout.split('\n').filter(Boolean);
};

test('the guard reads every gate rule the harness settings hold, as the PR check reads them', () => {
  const text = readFileSync(join(SRC, 'process/harness/settings.json'), 'utf8');
  const found = rules(text);
  assert.ok(found.length > 40, `${found.length} rules`);
  assert.deepEqual(found, rules(text, BEFORE), 'a rule the old reader found is lost, or one is new');
  assert.deepEqual(found, gateGlobs(text).filter((g) => !/^[/~]/.test(g)), 'the guard and the PR check read different rules');
  const all = { permissions: { ask: gateGlobs(text).map((g) => `Edit(${g})`) } };
  for (const space of [0, 1, '\t']) assert.deepEqual(rules(JSON.stringify(all, null, space)), found, `written with ${JSON.stringify(space)}`);
});

test('a gate rule is read wherever it stands on a line, and text that only quotes one is not a rule', () => {
  const kept = { // [the rules the old reader found, the text]
    'one a line, spaces and tabs around it': '{ "ask": [\n  "Edit(a/**)",\n\t\t"Edit(**/b.json)" \t\n ] }',
    'a line ending of two characters': '[\r\n  "Edit(a/**)",\r\n  "Edit(b)"\r\n]',
    'the comma on the next line': '[\n  "Edit(a)"\n  , "Bash(x)"\n]',
    'a space in the path, and one at each end': '[\n"Edit(my tools/**)",\n"Edit( a )"\n]',
    'none': '{ "permissions": { "ask": ["Bash(rm:*)"] } }\n',
    'nothing at all': '',
  };
  for (const [why, text] of Object.entries(kept)) assert.deepEqual(rules(text), rules(text, BEFORE).map((g) => g.trim()), why);
  assert.deepEqual(rules('{"permissions":{"ask":["Edit(a/**)", "Edit(b c/**)","Bash(x)","Edit(d)"]}}'), ['a/**', 'b c/**', 'd'], 'several on one line');
  assert.deepEqual(rules('["Edit(/tmp/**)", "Edit(~/x)", "Edit( ~/y )", "Edit()", "Edit(a)"]'), ['a'], 'a path outside the repository');
  assert.deepEqual(rules('{"command": "echo \\"Edit(a)\\" \\\\", "ask": ["Edit(b)"]}'), ['b'], 'a rule quoted inside another string');
});

test('a path that holds a bracket is read whole, and a byte that is not text costs no other rule', () => {
  assert.deepEqual(rules('["Edit(**/app/(gate)/**)", "Edit(b)"]'), ['**/app/(gate)/**', 'b']);
  const text = readFileSync(join(SRC, 'process/harness/settings.json'), 'utf8');
  const at = text.indexOf('"Edit(') + 6;
  const bad = Buffer.concat([Buffer.from(text.slice(0, at)), Buffer.from([0xff]), Buffer.from(text.slice(at))]);
  const got = rules(bad, reader, { LANG: 'en_US.UTF-8' });
  assert.ok(rules(text).length > 1);
  assert.deepEqual(got.slice(1), rules(text).slice(1));
});

// The git commands that read no ignore or attributes rule, in the form the guard uses them: any other needs the limit.
const FREE = /^(cat-file|config|ls-remote|ls-tree|ls-files -c|merge-base|rev-list|rev-parse|hash-object --no-filters)\b|^(remote set-head|has to quote)/; // the last two are words in a message
test('every git call that matches ignore or attributes rules goes through the limit of 10 seconds', () => {
  const code = GUARD.replace(/\\\n\s*/g, ' ').split('\n').filter((l) => !/^\s*(#|see=|held "\$why|lost=)/.test(l)).join('\n').replace(/'git [^']*'/g, '');
  const calls = [...code.matchAll(/(?<![\w$./-])(g|git|lim) +((?:(?:-[cC] +("[^"]*"|\S+)|--[\w-]+(?:=\S+)?|-[^cC\s]\S*) +)*)(\w[^|;)&\n]*)/g)].map((m) => [m[1], m[4]]);
  assert.ok(calls.filter(([by]) => by !== 'lim').length > 15, 'the calls are not where this test reads them');
  assert.deepEqual(calls.filter(([by, c]) => by !== 'lim' && !FREE.test(c)), []);
  assert.deepEqual(calls.filter(([by]) => by === 'lim').map(([, c]) => c.split(' ')[0]), ['diff', 'ls-files', 'diff', 'status']);
  assert.match(GUARD, /^cpu=10$/m);
});

test('a gate rule with a space in its path, or beside another on its line, stops the hooks when its file changes', () => {
  clean();
  const text = readFileSync(join(work, 'process/harness/settings.json'), 'utf8').replace('"Edit(**/ci/**)",', '"Edit(**/build tools/**)", "Edit(**/gates/**)", "Edit(**/ci/**)",');
  put('process/harness/settings.json', text);
  commitAll('ruled', 'two rules more');
  const base = head();
  for (const p of ['build tools/x.mjs', 'app/gates/x.mjs', 'ci/new.mjs']) {
    git('-C', work, 'clean', '-q', '-ffdx');
    pinTo(base);
    allRun(`${p}: nothing changed yet`);
    put(p, '// changed\n');
    held(p, new RegExp(`Gate files: ${p.replace(' ', '\\?')} `));
  }
});

// The pin holds the shipped guard with a limit of 1 second in place of its own, so a case costs seconds. The costly file
// is never committed and is removed before the fixture's own git runs again. Every process `bounded` starts also has a
// hard limit, so a guard with no limit of its own ends too, and the processor time it used shows that.
const costly = `${'**/'.repeat(40)}zz`;
const deep = `${'d/'.repeat(24)}f`;
const bounded = (hook, input = '{}') => {
  reset();
  const r = spawnSync('/bin/sh', ['-c', `ulimit -t 15; (${commands.get(hook)}); times > '${join(T, 'times')}'`], { input, encoding: 'utf8', cwd: work, env: { PATH: '/usr/bin:/bin', HOME: T, CLAUDE_PROJECT_DIR: work, CLAUDE_CODE_SESSION_ID: SID } });
  assert.deepEqual(marks(), [], `${hook} ran`);
  const [, min, sec] = readFileSync(join(T, 'times'), 'utf8').split('\n')[1].match(/^(\d+)m([\d.]+)s/); // the children's
  return { status: r.status, err: r.stderr, out: JSON.parse(r.stdout || '{}'), used: min * 60 + Number(sec) };
};

for (const [name, file, body, edited] of [
  ['1', '.gitignore', `${costly}\n`, `${deep}-new`],
  ['2', '.gitattributes', `${costly} text\n`, deep],
]) {
  test(`a listing git cannot finish holds the session, case ${name}: the Stop hook blocks and says why to the agent and the owner`, () => {
    clean();
    const short = GUARD.replace(/^cpu=\d+$/m, 'cpu=1');
    assert.notEqual(short, GUARD, 'the guard\'s limit is not where this test reads it');
    put('process/harness/hooks/base-guard.sh', short);
    put(deep, '1\n');
    commitAll(`limit${file}`, 'a pin for the limit');
    pinTo(head());
    put(edited, 'edited in the session\n');
    put(file, body);
    let r;
    try {
      r = bounded('stop-verify.sh');
    } finally {
      rmSync(join(work, file));
    }
    const { status, err, out, used } = r;
    assert.ok(used < 8, `the guard used ${used} s of processor time`);
    assert.equal(`${status} ${err}`, '0 ');
    assert.equal(out.decision, 'block');
    assert.match(out.reason, /^stop-verify did not run: git (diff|ls-files) failed or ran past its time limit, .* Tell the owner\. /);
    assert.match(out.systemMessage, /^base-guard: git (diff|ls-files) failed or ran past its time limit, /);
    for (const said of [out.reason, out.systemMessage]) assert.match(said, /stop either if it does not end/);
    assert.doesNotMatch(JSON.stringify(out), /trust gates/, 'the message offers a yes that cannot be recorded');
  });
}

test('a git failure holds the session too: each hook that can speak says why, no yes is recorded, and the next answer from git lets the hooks run', () => {
  clean();
  const index = join(work, '.git/index');
  const good = readFileSync(index);
  writeFileSync(index, 'not an index');
  const stop = bounded('stop-verify.sh').out;
  for (const said of [stop.reason, stop.systemMessage]) assert.match(said, new RegExp(`git diff --raw ${head()}, then git --no-optional-locks status, in the folder this session started in`));
  assert.match(stop.reason, /index\.lock exists and no git is running here, .* once the cause is fixed, it can be deleted/);
  assert.equal(stop.decision, 'block');
  assert.match(stop.reason, /git diff failed or ran past its time limit/);
  assert.equal(run('stop-verify.sh', '{"stop_hook_active":true}').out, '', 'a second block in one stop');
  const begun = bounded('session-state.sh').out;
  assert.match(begun.systemMessage, /^base-guard: git diff failed/);
  assert.match(begun.hookSpecificOutput.additionalContext, /^session-state did not run: git diff failed/);
  for (const h of ['intake-reminder.sh', 'lessons-first.sh', 'absence-search.sh']) assert.deepEqual(bounded(h).out, {}, `${h} spoke`);
  assert.match(bounded(TRUST, say('trust gates')).out.systemMessage, /^base-guard: git diff failed [^.]* for this session, so no yes was recorded\.$/);
  assert.ok(!existsSync(join(STATE, SID, 'yes')), 'a yes was written');
  writeFileSync(index, good);
  allRun('git answers again');
});

test('a hook the guard runs has the limit it was started with, not the guard\'s', () => {
  clean();
  const told = join(T, 'told');
  put('process/harness/hooks/stop-verify.sh', `#!/bin/sh\nulimit -t > '${told}'\n`);
  commitAll('tells', 'a Stop hook that writes its limit down');
  pinTo(head());
  const mine = spawnSync('/bin/sh', ['-c', 'ulimit -t'], { encoding: 'utf8' }).stdout;
  put('src/app.ts', 'export const edited = 1;\n');
  run('stop-verify.sh');
  assert.equal(readFileSync(told, 'utf8'), mine);
});
