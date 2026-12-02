// scripts/mutation.test.mjs, part: the base swap of the copy (D-057, #685, the review of #721). The base run sees the
// base's tracked files exactly; the head's runs after it see what the head's setup made and changed; and nothing is
// removed through a link that leads out of the copy.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { holdMade, writeCopy, writeTree } from '../../ci/checks/lib/mutation-git.mjs';

// A repository with a base commit and a head commit, each writing `files` (null removes one), and a folder for the copy.
function repo(t, base, head) {
  const top = realpathSync(mkdtempSync(join(tmpdir(), 'mutation-swap-')));
  t.after(() => rmSync(top, { recursive: true, force: true }));
  const root = join(top, 'repo');
  const dir = join(top, 'dir');
  mkdirSync(root);
  mkdirSync(dir);
  const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  const commit = (files) => {
    for (const [path, text] of Object.entries(files)) {
      if (text === null) rmSync(join(root, path), { force: true });
      else {
        mkdirSync(join(root, path, '..'), { recursive: true });
        writeFileSync(join(root, path), text);
      }
    }
    git('add', '-A');
    git('-c', 'user.email=t@example.com', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'c');
    return git('rev-parse', 'HEAD');
  };
  return { top, root, dir, copy: join(dir, 'copy'), base: commit(base), head: commit(head) };
}
const read = (r, path) => (existsSync(join(r.copy, path)) ? readFileSync(join(r.copy, path), 'utf8') : null);

test('the base swap keeps what the head setup changed or made, for the head runs after it (D-057)', (t) => {
  const r = repo(t, { 'a.ts': 'a1\n', 'gen.ts': 'tracked\n', 'gone.ts': 'g\n' }, { 'a.ts': 'a2\n', 'gen.ts': null });
  writeCopy(r.root, r.head, r.dir, r.copy);
  // What the setup does: edits a tracked file, makes a file at a path only the base tracks, removes a tracked file.
  writeFileSync(join(r.copy, 'a.ts'), 'a2 set up\n');
  writeFileSync(join(r.copy, 'gen.ts'), 'made\n');
  rmSync(join(r.copy, 'gone.ts'));
  const held = holdMade(r.root, r.head, r.base, r.dir, r.copy);
  writeTree(r.root, r.base, r.dir, r.copy, r.head);
  assert.deepEqual(['a.ts', 'gen.ts', 'gone.ts'].map((p) => read(r, p)), ['a1\n', 'tracked\n', 'g\n']);
  writeTree(r.root, r.head, r.dir, r.copy, r.base);
  held.restore();
  assert.deepEqual(['a.ts', 'gen.ts', 'gone.ts'].map((p) => read(r, p)), ['a2 set up\n', 'made\n', null]);
});

test('the base swap removes nothing through a link that leads out of the copy: the run stops (D-057)', (t) => {
  const r = repo(t, { 'a.ts': 'a\n' }, { 'a.ts': 'a\n', 'dep/file.ts': 'f\n' });
  writeCopy(r.root, r.head, r.dir, r.copy);
  // An inert folder outside the copy, and a link in place of the copy's `dep` folder, as an install could leave.
  const outside = join(r.top, 'outside');
  mkdirSync(outside);
  writeFileSync(join(outside, 'file.ts'), 'marker\n');
  rmSync(join(r.copy, 'dep'), { recursive: true });
  symlinkSync(outside, join(r.copy, 'dep'));
  assert.throws(() => writeTree(r.root, r.base, r.dir, r.copy, r.head), /`dep\/file\.ts` in the copy sits under a link that leads outside it/);
  assert.equal(readFileSync(join(outside, 'file.ts'), 'utf8'), 'marker\n');
});

test('the hold runs no filter the pull request\'s attributes name, and makes no folder through a link out of the copy (D-057)', (t) => {
  const r = repo(t, { 'a.ts': 'a\n' }, { 'a.ts': 'a\n', '.gitattributes': '* filter=probe\n' });
  const marker = join(r.top, 'filter-ran');
  execFileSync('git', ['-C', r.root, 'config', 'filter.probe.clean', `sh -c 'echo x >> ${marker}; cat'`]);
  execFileSync('git', ['-C', r.root, 'config', 'filter.probe.smudge', 'cat']);
  writeCopy(r.root, r.head, r.dir, r.copy);
  rmSync(marker, { force: true });
  holdMade(r.root, r.head, r.base, r.dir, r.copy);
  assert.equal(existsSync(marker), false, 'a clean filter ran');
  // A saved file whose folder is, by the time it is put back, a link out of the copy: the run stops, and nothing is made
  // outside.
  const s = repo(t, { 'k/a/b/y.ts': 'y\n' }, { 'k/keep.ts': 'k\n' });
  writeCopy(s.root, s.head, s.dir, s.copy);
  mkdirSync(join(s.copy, 'k/a/b'), { recursive: true });
  writeFileSync(join(s.copy, 'k/a/b/y.ts'), 'made\n');
  const held = holdMade(s.root, s.head, s.base, s.dir, s.copy);
  const outside = join(s.top, 'outside');
  mkdirSync(outside);
  rmSync(join(s.copy, 'k'), { recursive: true });
  symlinkSync(outside, join(s.copy, 'k'));
  assert.throws(() => held.restore(), /sits under a link that leads outside it/);
  assert.equal(existsSync(join(outside, 'a')), false, 'a folder was made outside the copy');
});
