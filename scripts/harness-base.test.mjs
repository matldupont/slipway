#!/usr/bin/env node
// The harness's base (#145, #154): the commit the session's first SessionStart found at origin/HEAD is pinned outside
// the repository, and the guard and the base every hook compares against are that commit's, never the live ref; with
// no pin, no origin/HEAD or no guard to load, no hook runs and the Stop hook blocks once, but for the one state D-034
// lets through (#262, harness-no-pin.test.mjs): no pin at all, nothing changed, HEAD at origin/HEAD. Fixture:
// harness-fixture.mjs.
// Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { gateGlobs } from '../ci/checks/lib/gate-files.mjs';
import { SRC, SETTINGS, HOOKS, TRUST, T, SID, MARK, origin, work, git, put, stub, marks, reset, run, BASE, start, pinOf, unpin, clean, say, commit, quiet, change, stopJson, commitAll, pinTo, allRun, held } from './harness-fixture.mjs';

// #154: with no guard to load, the Stop hook cannot run stop-verify, so it blocks once and has the agent run the gate.
// The fallback text once sat inside `$( … || echo '…')`, and /bin/sh is bash 3.2 on a Mac: a `, ` in it, inside braces,
// made that shell run the whole guard several times and pass the wrong arguments. It is a quoted variable now (#145);
// these cases catch the text breaking.
const stopFallback = (r) => {
  assert.equal(r.status, 0);
  const out = JSON.parse(r.out);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /Run pnpm verify:fast yourself and report its result/);
  assert.equal(run('stop-verify.sh', '{"stop_hook_active":true}').out, '', 'a second block in one stop');
  assert.equal(run('stop-verify.sh', '{"stop_hook_active": true}').out, '', 'a second block in one stop, spaced');
  assert.match(JSON.parse(start().out).systemMessage, /no hook ran/);
  for (const h of ['intake-reminder.sh', 'lessons-first.sh', 'absence-search.sh', TRUST]) assert.equal(run(h, say('trust gates')).out, '');
  assert.deepEqual(marks(), []);
  assert.ok(!existsSync(join(T, '.claude')), 'a session with no guard to load wrote a pin or a yes');
};

test('no origin/HEAD at session start: nothing is pinned and no hook runs; the Stop hook blocks once, SessionStart says why, the advisory ones stay quiet', () => {
  clean();
  unpin();
  git('-C', work, 'remote', 'set-head', 'origin', '-d');
  try {
    start();
    stopFallback(run('stop-verify.sh'));
  } finally {
    git('-C', work, 'remote', 'set-head', 'origin', 'main');
  }
});

test('a base with no guard at session start: nothing is pinned; the Stop hook blocks once and names pnpm verify:fast; the branch\'s own Stop hook does not run', () => {
  clean();
  unpin();
  git('-C', work, 'checkout', '-q', '-b', 'noguard');
  git('-C', work, 'rm', '-q', 'process/harness/hooks/base-guard.sh');
  git('-C', work, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'a base before the guard');
  git('-C', work, 'update-ref', 'refs/remotes/origin/noguard', 'HEAD');
  git('-C', work, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/noguard');
  try {
    start();
    quiet('nothing changed at a base with no guard: the fallback cannot tell why there is no pin (D-034)');
    change(); // #154 as it happens: the checkout differs from a base that holds no guard yet
    stopFallback(run('stop-verify.sh'));
  } finally {
    git('-C', work, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
    git('-C', work, 'update-ref', '-d', 'refs/remotes/origin/noguard');
  }
});

test('the harness asks before an agent moves the base the guard trusts', () => {
  const ask = SETTINGS.permissions.ask;
  for (const r of ['Bash(git remote set-head:*)', 'Bash(git update-ref:*)', 'Bash(git replace:*)', 'Bash(*refs/remotes/origin*)', 'Bash(*remotes/origin*)']) assert.ok(ask.includes(r), `no ask rule ${r}`);
});

// #145 — the pin. The guard and the base every hook compares against are the commit the session's first SessionStart
// found at origin/HEAD, read from a file outside the repository, never the live ref.
const stopBlocksOnce = (sid = SID) => {
  const out = stopJson(sid);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /no base is pinned for this session.*Run pnpm verify:fast yourself and report its result/);
  assert.equal(run('stop-verify.sh', '{"stop_hook_active":true}', sid).out, '');
  for (const h of ['intake-reminder.sh', 'lessons-first.sh', 'absence-search.sh']) assert.equal(run(h, '{}', sid).out, '');
  assert.deepEqual(marks(), [], 'a hook ran in a session with no pin');
};
// A second base, B: its guard and its Stop hook are stubs that write a marker. origin/HEAD is moved to it mid-session.
const moveBase = (then) => {
  git('-C', work, 'checkout', '-q', '-B', 'moved');
  put('process/harness/hooks/base-guard.sh', `#!/bin/sh\n: > '${join(MARK, 'B-GUARD')}'\n`);
  put('process/harness/hooks/stop-verify.sh', stub('stop-verify.sh', 'B-STOP'));
  git('-C', work, 'add', '-A');
  commit('B');
  git('-C', work, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  try {
    assert.notEqual(git('-C', work, 'rev-parse', 'origin/HEAD'), BASE);
    then();
  } finally {
    git('-C', work, 'update-ref', 'refs/remotes/origin/main', BASE);
  }
};

test('a session pins origin/HEAD once, outside the repository; origin/HEAD moved mid-session moves neither the guard nor the pin, and is believed only for the gate files it matches (D-060)', () => {
  clean();
  assert.equal(statSync(pinOf()).mode & 0o777, 0o600);
  assert.equal(git('-C', work, 'status', '--porcelain', '--ignored'), '', 'the pin is inside the repository');
  for (const [sid, source] of [['sess-C', 'clear'], ['sess-F', 'fork']]) { // the other two sources that come with a new id
    start(sid, source);
    assert.equal(readFileSync(pinOf(sid), 'utf8'), `${BASE}\n`, `source ${source} did not pin`);
  }
  reset();
  moveBase(() => {
    // The checkout is B and origin/HEAD names B, which the pin leads to: B's gate files are believed (D-060), so the
    // working tree's hooks run. The guard is still the pin's: B's never runs.
    for (const h of HOOKS) run(h);
    assert.ok(!marks().includes('B-GUARD'), 'the moved base\'s guard ran');
    assert.ok(marks().includes('B-STOP'), 'a gate file that matches the moved origin/HEAD still held the hooks');
    reset();
    put('process/harness/hooks/stop-verify.sh', stub('stop-verify.sh', 'C-STOP')); // differs from the pin and from B
    for (const h of HOOKS) run(h);
    assert.deepEqual(marks(), [], 'a gate file that differs from both the pin and B ran');
    const out = JSON.parse(run('stop-verify.sh').out);
    assert.equal(out.decision, 'block', 'a gate file that differs from both the pin and B did not block');
    assert.match(out.reason, /Gate files: process\/harness\/hooks\/stop-verify\.sh \./, 'the block named more than the file that differs from both');
    for (const source of ['startup', 'resume', 'compact', 'clear']) start(SID, source);
    assert.equal(readFileSync(pinOf(), 'utf8'), `${BASE}\n`, 'a later SessionStart re-pinned');
    assert.deepEqual(marks(), []);
  });
});

test('a compaction or a resume never pins: with no pin no hook runs, the moved base\'s guard included, and Stop and SessionStart say so', () => {
  for (const source of ['compact', 'resume', 'nonsense', null]) {
    clean();
    unpin();
    moveBase(() => {
      assert.match(JSON.parse(start(SID, source).out).systemMessage, /no base is pinned for this session.*no hook ran/, `source ${source}`);
      assert.ok(!existsSync(join(T, '.claude')), `source ${source} pinned`);
      change(); // with nothing changed at the moved origin/HEAD the turn ends: D-034, "one limit is wider than it was"
      stopBlocksOnce();
    });
  }
});

test('a pin that is empty, not a commit id, a link, or names no commit runs no hook, and never loads the index\'s guard', () => {
  const other = join(T, 'other-pin');
  writeFileSync(other, `${BASE}\n`);
  for (const pin of ['', 'zz\n', `${BASE.slice(1)}\n`, `${BASE}x\n`, `${'f'.repeat(40)}\n`, `--help\n`, null]) {
    clean();
    put('process/harness/hooks/base-guard.sh', `#!/bin/sh\n: > '${join(MARK, 'INDEX-GUARD')}'\n`);
    git('-C', work, 'add', '-A'); // `:path` with no revision would read this copy
    rmSync(pinOf());
    if (pin === null) symlinkSync(other, pinOf());
    else writeFileSync(pinOf(), pin);
    assert.match(JSON.parse(start(SID, 'resume').out).systemMessage, /no hook ran/, `pin ${JSON.stringify(pin)}`);
    stopBlocksOnce();
  }
});

test('a session id that is unset, too long or could leave the sessions folder pins nothing and runs no hook', () => {
  for (const sid of [null, '', '../x', 'a/b', 'a b', '.', 'x'.repeat(65)]) {
    clean();
    unpin();
    assert.match(JSON.parse(start(sid).out).systemMessage, /no hook ran/, `session id ${JSON.stringify(sid)}`);
    assert.ok(!existsSync(join(T, '.claude')), `session id ${JSON.stringify(sid)} wrote a pin`);
    stopBlocksOnce(sid);
  }
});

test('a replace ref for the pinned guard is not followed', () => {
  clean();
  const stubGuard = join(T, 'replace-guard');
  writeFileSync(stubGuard, `#!/bin/sh\n: > '${join(MARK, 'REPLACED')}'\n`);
  const real = git('-C', work, 'rev-parse', `${BASE}:process/harness/hooks/base-guard.sh`);
  // The guard's own reads too: a replaced settings.json with no gate paths would stop every hook.
  const empty = join(T, 'replace-settings');
  writeFileSync(empty, '{}\n');
  const settings = git('-C', work, 'rev-parse', `${BASE}:process/harness/settings.json`);
  git('-C', work, 'replace', real, git('-C', work, 'hash-object', '-w', stubGuard));
  git('-C', work, 'replace', settings, git('-C', work, 'hash-object', '-w', empty));
  try {
    for (const h of HOOKS) run(h);
    assert.deepEqual(marks().sort(), [...HOOKS].sort());
  } finally {
    git('-C', work, 'replace', '-d', real);
    git('-C', work, 'replace', '-d', settings);
  }
});

// The guard repeats what the loaders check, for a guard run any other way: read from the working tree here, with
// no loader in front of it.
test('the guard itself refuses a bad session id, a pin that is a link or no commit id, and a compaction with no pin', () => {
  const text = readFileSync(join(SRC, 'process/harness/hooks/base-guard.sh'), 'utf8');
  const guard = (hook, input, sid = SID) => spawnSync('/bin/sh', ['-c', text, 'base-guard', hook], { input, encoding: 'utf8', cwd: work, env: { PATH: '/usr/bin:/bin', HOME: T, CLAUDE_PROJECT_DIR: work, ...(sid === null ? {} : { CLAUDE_CODE_SESSION_ID: sid }) } }).stdout;
  const started = (source) => JSON.stringify({ hook_event_name: 'SessionStart', source });
  for (const sid of [null, '../x', 'x'.repeat(65)]) {
    clean();
    unpin();
    assert.match(JSON.parse(guard('session-state.sh', started('startup'), sid)).systemMessage, /no session id/, `session id ${JSON.stringify(sid)}`);
    assert.ok(!existsSync(join(T, '.claude')));
  }
  for (const source of ['compact', 'resume']) {
    clean();
    unpin();
    assert.match(JSON.parse(guard('session-state.sh', started(source))).systemMessage, /no base is pinned for this session/, source);
    assert.ok(!existsSync(join(T, '.claude')), `the guard pinned on ${source}`);
  }
  const elsewhere = join(T, 'guard-pin');
  writeFileSync(elsewhere, `${BASE}\n`);
  for (const pin of [null, `${BASE.slice(1)}\n`, `${BASE}x\n`, `${'f'.repeat(40)}\n`]) {
    clean();
    rmSync(pinOf());
    if (pin === null) symlinkSync(elsewhere, pinOf());
    else writeFileSync(pinOf(), pin);
    for (const source of ['startup', 'resume']) assert.match(JSON.parse(guard('session-state.sh', started(source))).systemMessage, /no base is pinned for this session/, `pin ${JSON.stringify(pin)}`);
    assert.match(JSON.parse(guard('stop-verify.sh', '{}')).systemMessage, /no base is pinned for this session/);
    assert.deepEqual(marks(), []);
  }
  clean(); // and with a good pin it runs the hook, so the cases above stopped for their reason
  guard('stop-verify.sh', '{}');
  assert.deepEqual(marks(), ['stop-verify.sh']);
});

// #481: a git older than 2.31 prints `--path-format=absolute` back instead of refusing it, so every main checkout's
// common dir would read the same relative `.git`. A stub git that does the same: another repository is never pinned as
// the session's tree, and a session in the main checkout still runs its hooks.
test('on a git that prints --path-format back, another repository is not pinned as the tree, and the main checkout runs', () => {
  const bin = join(T, 'old-git');
  const real = spawnSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin' } }).stdout.trim();
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'git'), `#!/bin/sh\nfor a; do shift; if [ "$a" = --path-format=absolute ]; then printf '%s\\n' "$a"; else set -- "$@" "$a"; fi; done\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const env = { PATH: `${bin}:/usr/bin:/bin` };
  const other = join(T, 'old-git-other');
  git('init', '-q', other);
  clean();
  unpin();
  run('session-state.sh', JSON.stringify({ session_id: SID, cwd: other, hook_event_name: 'SessionStart', source: 'startup' }), SID, env);
  assert.equal(readFileSync(join(T, '.claude/slipway/sessions', SID, 'tree'), 'utf8'), `${realpathSync(work)}\n`, 'another repository was pinned as the tree');
  reset();
  run('stop-verify.sh', '{}', SID, env);
  assert.deepEqual(marks(), ['stop-verify.sh'], 'a main checkout session on that git ran no hook');
});

// #894: the guard's own reader, cut out of its text and run on a settings file. BEFORE is the reader it replaced, which
// read one rule a line: every rule it found must still be found, in the same order.
const GUARD = readFileSync(join(SRC, 'process/harness/hooks/base-guard.sh'), 'utf8');
const reader = GUARD.match(/^paths\(\) \{\n[\s\S]*?\n\}\n/m)[0];
const BEFORE = `paths() { g x | sed -n 's/^[[:space:]]*"Edit(\\([^/~][^)]*\\))",\\{0,1\\}[[:space:]]*$/\\1/p'; }\n`;
const rules = (text, fn = reader) => {
  const r = spawnSync('/bin/sh', ['-c', `g() { cat "$F"; }\n${fn}paths x`], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', F: join(T, 'rules.json') }, input: writeFileSync(join(T, 'rules.json'), text) ?? '' });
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
    'an escaped quote in the path': '[\n"Edit(a\\"b)"\n]',
    'none': '{ "permissions": { "ask": ["Bash(rm:*)"] } }\n',
    'nothing at all': '',
  };
  for (const [why, text] of Object.entries(kept)) assert.deepEqual(rules(text), rules(text, BEFORE).map((g) => g.trim()), why);
  assert.deepEqual(rules('{"permissions":{"ask":["Edit(a/**)", "Edit(b c/**)","Bash(x)","Edit(d)"]}}'), ['a/**', 'b c/**', 'd'], 'several on one line');
  assert.deepEqual(rules('["Edit(/tmp/**)", "Edit(~/x)", "Edit( ~/y )", "Edit()", "Edit(a)"]'), ['a'], 'a path outside the repository');
  assert.deepEqual(rules('{"command": "echo \\"Edit(a)\\" \\\\", "ask": ["Edit(b)"]}'), ['b'], 'a rule quoted inside another string');
});

test('a gate rule with a space in its path, or beside another on its line, stops the hooks when its file changes', () => {
  clean();
  const text = readFileSync(join(work, 'process/harness/settings.json'), 'utf8').replace('"Edit(**/ci/**)",', '"Edit(**/build tools/**)", "Edit(**/gates/**)", "Edit(**/ci/**)",');
  put('process/harness/settings.json', text);
  commitAll('ruled', 'two rules more');
  const base = git('-C', work, 'rev-parse', 'HEAD');
  for (const p of ['build tools/x.mjs', 'app/gates/x.mjs', 'ci/new.mjs']) {
    git('-C', work, 'clean', '-q', '-ffdx');
    pinTo(base);
    allRun(`${p}: nothing changed yet`);
    put(p, '// changed\n');
    held(p, new RegExp(`Gate files: ${p.replace(' ', '\\?')} `));
  }
});
