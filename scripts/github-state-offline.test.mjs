// No gate and no test reads the network (F-17 §5 When, AR-5; #541): a recording `gh` stub on a PATH outside the
// repository sees no call from the turn-end refresh, from S1 over its fixtures, from --hook under CI=1, or from --hook
// with a fixed test clock. The last case proves the stub records: --hook with none of those set calls it.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(SRC, 'scripts', 'fixtures', 'github-state');
const STATUS = join(SRC, 'ci', 'status.mjs');
const S1 = join(SRC, 'ci', 'checks', 'meta', 's1-status.mjs');
const made = [];
const tmp = (p) => {
  const d = mkdtempSync(join(tmpdir(), p));
  made.push(d);
  return d;
};
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

const BIN = tmp('gh-rec-');
writeFileSync(join(BIN, 'gh'), `#!${process.execPath}\nimport(${JSON.stringify(join(FIX, 'gh-stub.mjs'))}).then((m) => m.main());\n`);
chmodSync(join(BIN, 'gh'), 0o755);
// git alone, never the folder it sits in, which may hold the real gh.
symlinkSync(execFileSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).trim(), join(BIN, 'git'));

const root = () => {
  const d = tmp('gh-off-');
  cpSync(join(FIX, 'root'), d, { recursive: true });
  const day = (k) => new Date(Date.now() + k * 86_400_000).toISOString().slice(0, 10);
  writeFileSync(join(d, 'docs', 'milestones', 'M2-booking.md'), `---\nid: M2\nstatus: active\nkind: mvp\nappetite: ${day(-5)}..${day(20)}\n---\n\n# Booking\n\n## Contents\n\n1. A slice (F-01) · #11\n`);
  return d;
};
const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => !['CI', 'CHECK_TODAY', 'CHECK_NOW'].includes(k)));

// The calls the stub recorded while `args` ran with `env` added.
function calls(args, env = {}) {
  const log = join(tmp('gh-log-'), 'calls.jsonl');
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...base, PATH: BIN, GH_LOG: log, GH_WORLD: '', ...env } });
  return { r, n: existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0 };
}

test('the turn-end refresh reads no GitHub, and its STATE.md says so', () => {
  const d = root();
  const { r, n } = calls([STATUS, '--refresh', d]);
  assert.equal(r.status, 0);
  assert.equal(n, 0);
  assert.match(readFileSync(join(d, 'STATE.md'), 'utf8'), /^- GitHub: not read \(turn-end refresh\)$/m);
});

test('S1 over its fixtures reads no GitHub', () => {
  const { r, n } = calls([S1, join(SRC, 'ci', 'fixtures', 'status')]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(n, 0);
});

test('--hook under CI=1, and --hook or --online with a fixed test clock, read no GitHub', () => {
  for (const [args, env] of [[['--hook'], { CI: '1' }], [['--hook'], { CHECK_TODAY: '2026-03-10' }], [['--online'], { CHECK_NOW: '2026-03-10T12:00:00Z' }]]) {
    const d = root();
    const { r, n } = calls([STATUS, ...args, d], env);
    assert.equal(r.status, 0, JSON.stringify(env));
    assert.equal(n, 0, JSON.stringify(env));
    assert.match(args[0] === '--hook' ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : r.stdout, /- GitHub: not read \(offline run\)/);
  }
});

test('the stub records a call when status does read: --hook with nothing set', () => {
  const { r, n } = calls([STATUS, '--hook', root()]);
  assert.equal(r.status, 0);
  assert.ok(n >= 1, `${n} calls`);
});
