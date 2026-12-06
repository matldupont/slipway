#!/usr/bin/env node
// A merge of the default branch (#728, D-060): once a gate file the checkout changed matches the commit the local
// origin/HEAD names, its gate files are compared with that commit in place of the pin, and every one must match it. That commit is
// believed only when the pin leads to it and the remote's address hashes to the one SessionStart pinned. Anything else
// leaves the pin's listing. Fixture: harness-fixture.mjs.
// Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { HOOKS, TRUST, T, SID, origin, work, git, put, marks, reset, run, BASE, start, unpin, clean, say, commit, stopJson } from './harness-fixture.mjs';

// #728, D-060: main moves on to O with a reviewed gate-file change, and the session's branch merges it. origin/HEAD is
// moved by its local ref, as a fetch moves it, and put back after.
const id = ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid'];
const allRun = (why) => {
  reset();
  for (const h of HOOKS) run(h);
  assert.deepEqual(marks().sort(), [...HOOKS].sort(), why);
};
const held = (why, named = /Gate files: /) => {
  reset();
  for (const h of HOOKS) run(h);
  assert.deepEqual(marks(), [], `${why}: a hook ran`);
  const out = stopJson();
  assert.equal(out.decision, 'block', why);
  assert.match(out.reason, named, why);
};
const merged = (then, { onMain = () => put('ci/verify.mjs', '// reviewed on main\n'), paths = ['ci/verify.mjs'], merge = true } = {}) => {
  git('-C', work, 'checkout', '-q', '-B', 'main-next', BASE);
  onMain();
  git('-C', work, 'add', '-A', '--', ...paths);
  commit('O, reviewed and merged on main');
  const O = git('-C', work, 'rev-parse', 'HEAD');
  git('-C', work, 'update-ref', 'refs/remotes/origin/main', O);
  git('-C', work, 'checkout', '-q', '-B', 'worker', BASE);
  put('src/app.ts', 'export const mine = 1;\n');
  git('-C', work, 'add', '--', 'src/app.ts');
  commit('the worker\'s own change');
  if (merge) git('-C', work, ...id, 'merge', '-q', '--no-edit', 'main-next');
  try {
    then(O);
  } finally {
    git('-C', work, 'update-ref', 'refs/remotes/origin/main', BASE);
    git('-C', work, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
    git('-C', work, 'remote', 'set-url', 'origin', origin);
  }
};

test('#728: a merge of main that brings a reviewed gate-file change leaves the hooks running; a gate file that differs from both the pin and main still holds them', () => {
  clean();
  assert.ok(existsSync(join(T, '.claude/slipway/sessions', SID, 'url')), 'SessionStart pinned no address');
  merged(() => {
    allRun('a gate file that matches origin/HEAD held the hooks');
    put('ci/verify.mjs', '// the worker\'s own edit\n');
    held('a gate file that differs from both the pin and origin/HEAD', /Gate files: ci\/verify\.mjs \./);
    git('-C', work, 'checkout', '-q', '--', 'ci/verify.mjs');
    rmSync(join(work, 'ci/verify.mjs'));
    held('a gate file the checkout deleted and origin/HEAD keeps', /Gate files: ci\/verify\.mjs \./);
  });
  clean();
  merged(() => allRun('a gate file deleted on main and in the merge held the hooks'), { onMain: () => rmSync(join(work, 'ci/verify.mjs')) });
});

test('#728: an untracked gate file counts whatever origin/HEAD holds', () => {
  clean();
  merged(() => {
    git('-C', work, 'reset', '-q', '--hard', BASE);
    put('ci/new.mjs', '// on main\n');
    held('an untracked gate file that origin/HEAD tracks', /Gate files: ci\/new\.mjs \./);
  }, { onMain: () => put('ci/new.mjs', '// on main\n'), paths: ['ci/new.mjs'], merge: false });
});

test('#728: no origin/HEAD, one the pin does not lead to, another address or none pinned: every gate file that differs from the pin counts', () => {
  clean();
  merged(() => {
    git('-C', work, 'symbolic-ref', '--delete', 'refs/remotes/origin/HEAD');
    held('no origin/HEAD');
  });
  clean();
  merged(() => {
    const loose = git('-C', work, ...id, 'commit-tree', 'HEAD^{tree}', '-m', 'the checkout\'s tree, with no parent');
    git('-C', work, 'update-ref', 'refs/remotes/origin/main', loose);
    held('an origin/HEAD the pin does not lead to');
  });
  clean();
  merged(() => {
    git('-C', work, 'remote', 'set-url', 'origin', join(T, 'elsewhere.git'));
    held('another address');
  });
  clean();
  merged(() => {
    rmSync(join(T, '.claude/slipway/sessions', SID, 'url'));
    held('no address pinned');
  });
});

test('#728: a yes the owner gave before the merge still holds after it', () => {
  clean();
  put('ci/mine.mjs', '// the session\'s own gate file\n');
  assert.match(JSON.parse(run(TRUST, say('trust gates')).out).systemMessage, /your yes is recorded for 1 gate file/);
  merged(() => allRun('the yes no longer held while main moved on, before the merge'), { merge: false });
  merged(() => allRun('the yes no longer held after a merge of main'));
});

test('#728: a link or a name git quotes that the merge brought, matching origin/HEAD, leaves the hooks running', () => {
  clean();
  const link = { onMain: () => symlinkSync('../src/app.ts', join(work, 'docs/main-link')), paths: ['docs/main-link'] };
  merged(() => allRun('a link that matches origin/HEAD held the hooks'), link);
  clean();
  put('ci/mine.mjs', '// the session\'s own gate file\n'); // a yes still decides: a link no yes covers must not be counted
  run(TRUST, say('trust gates'));
  merged(() => allRun('a link that matches origin/HEAD undid a yes'), link);
  clean();
  const quoted = { onMain: () => put('docs/café.md', '# on main\n'), paths: ['docs'] };
  merged(() => allRun('a quoted name that matches origin/HEAD held the hooks'), quoted);
  clean();
  put('ci/mine.mjs', '// the session\'s own gate file\n');
  run(TRUST, say('trust gates'));
  merged(() => allRun('a quoted name that matches origin/HEAD undid a yes'), quoted);
});

test('#728: the address is pinned as a hash, never as its text', () => {
  clean();
  const token = 'INERT-NOT-A-TOKEN';
  git('-C', work, 'remote', 'set-url', 'origin', `https://user:${token}@example.invalid/x.git`);
  try {
    unpin();
    start();
    const url = readFileSync(join(T, '.claude/slipway/sessions', SID, 'url'), 'utf8');
    assert.match(url, /^[0-9a-f]{40,64}\n$/, 'the pinned address is not a hash');
    assert.ok(!url.includes(token) && !url.includes('example.invalid'), 'the pinned address holds the URL\'s text');
  } finally {
    git('-C', work, 'remote', 'set-url', 'origin', origin);
  }
});

test('#728: a second listing git cannot read keeps the first listing, and the Stop hook still blocks', () => {
  clean();
  merged((O) => {
    const tree = git('-C', work, 'rev-parse', `${O}^{tree}`);
    rmSync(join(work, '.git/objects', tree.slice(0, 2), tree.slice(2)));
    held('a second listing that failed', /Gate files: ci\/verify\.mjs \./);
  });
});

test('#728: a mix of the pin\'s gate files and origin/HEAD\'s is never believed', () => {
  clean();
  const both = { onMain: () => { put('ci/verify.mjs', '// reviewed on main\n'); put('package.json', '{ "scripts": { "verify": "node ci/verify.mjs --main" } }\n'); }, paths: ['ci/verify.mjs', 'package.json'] };
  merged(() => {
    allRun('a merge of both gate files held the hooks');
    git('-C', work, 'checkout', '-q', BASE, '--', 'package.json'); // the pin's package.json beside main's ci/verify.mjs
    held('the pin\'s package.json beside origin/HEAD\'s ci/verify.mjs', /compared with that commit, and these differ from it.*Merging origin\/HEAD ends the hold.*Gate files: package\.json \./);
    const yes = JSON.parse(run(TRUST, say('trust gates')).out).hookSpecificOutput.additionalContext;
    assert.match(yes, /the gate files that differ from the commit origin\/HEAD names \(package\.json \)/);
  }, both);
});
