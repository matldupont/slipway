#!/usr/bin/env node
// The default branch moves on (#728, #734, D-060): the gate files are compared with up to three commits, each on its
// own: the pin, the newest commit of origin/HEAD's own line the checkout contains, and the commit origin/HEAD names.
// The last two are believed only when the pin leads to them and the remote's address hashes to the one SessionStart
// pinned. Anything else leaves the pin's listing. Fixture: harness-fixture.mjs.
// Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { TRUST, T, SID, origin, work, git, put, run, BASE, start, unpin, clean, say, commit, pinTo, id, allRun, held, head, fetched, save, at, merge, merged, main, short } from './harness-fixture.mjs';

const MERGE = /Merging origin\/HEAD ends the hold/;
const VERIFY = { 'ci/verify.mjs': '// reviewed on main\n' };
const PKG = { 'package.json': '{ "scripts": { "verify": "node ci/verify.mjs --main" } }\n' };
const MINE = { 'ci/mine.mjs': '// the session\'s own gate file\n' };
const trust = () => JSON.parse(run(TRUST, say('trust gates')).out);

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
  merged((O) => {
    allRun('a merge of both gate files held the hooks');
    git('-C', work, 'checkout', '-q', BASE, '--', 'package.json'); // the pin's package.json beside main's ci/verify.mjs
    const reason = held('the pin\'s package.json beside origin/HEAD\'s ci/verify.mjs', /Gate files: package\.json \./);
    assert.ok(reason.includes(short(O)), 'the block does not name the commit compared with');
    assert.doesNotMatch(reason, MERGE, 'the block says to merge a commit already merged');
    const yes = JSON.parse(run(TRUST, say('trust gates')).out);
    assert.match(yes.hookSpecificOutput.additionalContext, /the gate files that differ from commit .* \(package\.json \)/);
    assert.ok(yes.systemMessage.includes(short(O)), 'the yes the owner sees does not name the commit compared with');
  }, both);
});

test('#734: main moves on past the commit the checkout is at, by a fetch alone: every hook runs, and a gate file that differs from that commit still blocks', () => {
  main([VERIFY, PKG], (H) => {
    at(H);
    allRun('a fetch alone held the hooks');
    assert.ok(trust().systemMessage.includes(`no gate file counts as changed against commit ${short(H)}`), 'the reply does not name the commit compared with');
    put('ci/verify.mjs', '// the session\'s own edit\n');
    const reason = held('a gate file that differs from the commit the checkout is at', /Gate files: ci\/verify\.mjs \./);
    assert.ok(reason.includes(short(H)), 'the block does not name the commit compared with');
    assert.doesNotMatch(reason, /this checkout chang/);
    assert.doesNotMatch(reason, MERGE);
  });
});

test('#734: HEAD moved back along main runs the hooks at or after the pin, never before it', () => {
  main([VERIFY, PKG, MINE], (H1, H2) => {
    at(H2);
    allRun('the second commit after the pin');
    at(H1);
    allRun('HEAD moved back one commit on main');
    at(BASE);
    allRun('HEAD moved back to the pin');
    pinTo(H1);
    assert.match(held('HEAD before the pin'), /differ from the base pinned for this session/);
  });
});

test('#734: a commit inside a branch that main merged is not main\'s own', () => {
  main([PKG], (H) => {
    const inside = (at(H, 'side'), save(VERIFY, 'inside the branch'));
    save({ 'ci/verify.mjs': '// as the branch ended\n' }, 'the branch ends');
    at(H, 'main-next');
    merge('--no-ff', 'side');
    fetched(head());
    allRun('the merge commit');
    at(inside);
    const reason = held('a commit inside a merged branch', /Gate files: ci\/verify\.mjs \./);
    assert.ok(reason.includes(short(H)), 'the block does not name the commit main was at');
  });
});

test('#734: a yes still holds when the session\'s gate file lands on main beside another, before the merge and after it', () => {
  main([{ ...MINE, ...VERIFY }], (O) => {
    at(BASE);
    put('ci/mine.mjs', MINE['ci/mine.mjs']);
    assert.ok(trust().systemMessage.includes('the base pinned for this session'), 'the yes does not name the base');
    allRun('fetched, the gate file not committed');
    save(MINE, 'the session\'s gate file');
    allRun('fetched, the gate file committed');
    merge(O);
    allRun('merged');
  });
});

test('#734: a merge in progress, and a landed gate file with nothing else moved, match the commit origin/HEAD names', () => {
  main([{ ...VERIFY, ...PKG }], (O) => {
    at(BASE);
    save({ 'src/app.ts': 'export const mine = 1;\n' }, 'the session\'s work');
    merge('--no-commit', '--no-ff', O);
    allRun('a merge in progress');
  });
  main([MINE], () => {
    at(BASE);
    save(MINE, 'the session\'s gate file');
    allRun('the gate file landed, fetched and not merged');
  });
});

test('#734: the block says a merge ends the hold only when it does', () => {
  main([{ ...MINE, ...VERIFY }], (O) => {
    at(BASE);
    save(MINE, 'the session\'s gate file');
    assert.match(held('landed beside another, with no yes', /Gate files: ci\/mine\.mjs \./), MERGE);
    merge(O);
    allRun('the merge the block advised');
  });
  // The session put back what main took from it, so a merge keeps main's other gate file out.
  main([{ 'src/app.ts': 'export const on = "main";\n' }], (H) => {
    at(BASE, 'side');
    save(VERIFY, 'landed through a merge');
    at(H, 'main-next');
    merge('--no-ff', 'side');
    const O = save(MINE, 'main moves on');
    fetched(O);
    at('side');
    save({ ...MINE, 'ci/verify.mjs': '// the gate\n' }, 'the gate file put back');
    assert.doesNotMatch(held('a landed gate file put back', /Gate files: ci\/mine\.mjs \./), MERGE);
    merge(O);
    held('the merge keeps the file put back', /Gate files: ci\/verify\.mjs \./);
  });
  // Each side merged the other: two merge bases, so the block does not say what a merge would give.
  main([VERIFY], (D) => {
    at(BASE);
    const C = save(MINE, 'the session\'s gate file');
    merge(D);
    at(D, 'main-next');
    merge(C);
    fetched(save(PKG, 'main moves on'));
    at('worker');
    assert.equal(git('-C', work, 'merge-base', '--all', 'HEAD', 'origin/HEAD').split('\n').length, 2, 'the history has one merge base');
    assert.doesNotMatch(held('two merge bases', /Gate files: ci\/mine\.mjs \./), MERGE);
  });
});

test('#734: the block does not advise a merge over a moved submodule: the merge leaves its checkout behind', () => {
  const sub = join(work, 'vend/x');
  const moved = (c, files) => (git('-C', work, 'update-index', '--add', '--cacheinfo', `160000,${c},vend/x`), save(files, 'main moves the submodule'));
  main([VERIFY], (V) => {
    git('init', '-q', sub);
    const [one, two] = ['one', 'two'].map((m) => (git('-C', sub, ...id, 'commit', '-q', '--allow-empty', '-m', m), git('-C', sub, 'rev-parse', 'HEAD')));
    git('-C', sub, 'checkout', '-q', one);
    at(V, 'main-next');
    const H = moved(one, PKG);
    fetched(moved(two, MINE));
    at(H);
    save(MINE, 'the session\'s gate file');
    assert.doesNotMatch(held('the submodule moved on main', /Gate files: ci\/mine\.mjs \./), MERGE);
    merge('main-next');
    held('the submodule\'s checkout, left behind by the merge', /Gate files: vend\/x \./);
  });
});

test('#734: a yes over two gate files, one of them landed: it holds when nothing else moved, and a new one is asked when another gate file did', () => {
  const both = { ...MINE, 'ci/other.mjs': '// the session\'s second\n' };
  const yes = (then) => (O) => {
    fetched(BASE); // the yes comes first, then the fetch
    at(BASE);
    save(both, 'two gate files');
    trust();
    fetched(O);
    merge(O);
    then();
  };
  main([MINE], yes(() => allRun('nothing else moved')));
  main([{ ...MINE, ...VERIFY }], yes(() => {
    held('another gate file moved', /Gate files: ci\/other\.mjs \./);
    trust();
    allRun('the new yes');
  }));
});

test('#734: a yes covers the same files beside any one of the commits, and never another set of files', () => {
  main([{ ...VERIFY, ...PKG }, { 'ci/later.mjs': '// later\n' }], (H) => {
    at(H);
    put('ci/mine.mjs', MINE['ci/mine.mjs']);
    assert.ok(trust().systemMessage.includes(short(H)), 'the yes does not name the commit compared with');
    allRun('the yes, beside the commit it was given against');
    git('-C', work, 'checkout', '-q', BASE, '--', 'ci/verify.mjs');
    held('the yes beside a mix: the pin\'s ci/verify.mjs and the later package.json');
    git('-C', work, 'checkout', '-q', BASE, '--', 'package.json');
    allRun('the yes beside the pin\'s gate files');
    put('ci/mine.mjs', '// changed since\n');
    held('the approved file changed');
  });
});

test('#734: a shallow clone is believed only as far back as git can follow', () => {
  main([VERIFY, PKG], (H) => {
    at(H);
    const shallow = join(work, '.git/shallow');
    try {
      writeFileSync(shallow, `${BASE}\n`);
      allRun('the history reaches the pin');
      writeFileSync(shallow, `${H}\n`);
      held('the history stops after the pin');
    } finally {
      rmSync(shallow, { force: true });
    }
  });
});
