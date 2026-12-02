// scripts/mutation.test.mjs, part: the base swap of the copy (D-057, #685, the review of #721). The base run sees the
// base's tracked files exactly; the head's runs after it see what the head's setup made and changed; and nothing is
// removed through a link that leads out of the copy.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { holdMade, splitTree, writeCopy, writeTree } from '../../ci/checks/lib/mutation-git.mjs';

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

test('the base swap removes the folders the head\'s files leave empty, and keeps a folder that still holds a file (D-057)', (t) => {
  const r = repo(t, { 'cases/one/x.txt': '1\n' }, { 'cases/three/x.txt': '3\n', 'deep/a/b/c.txt': 'c\n' });
  writeCopy(r.root, r.head, r.dir, r.copy);
  writeFileSync(join(r.copy, 'deep/a/made.log'), 'setup\n');
  writeTree(r.root, r.base, r.dir, r.copy, r.head);
  assert.equal(existsSync(join(r.copy, 'cases/three')), false, 'an empty folder of the head was left');
  assert.equal(existsSync(join(r.copy, 'cases/one/x.txt')), true);
  assert.equal(existsSync(join(r.copy, 'deep/a/b')), false);
  assert.equal(existsSync(join(r.copy, 'deep/a/made.log')), true, 'a folder holding a file was removed');
});

test('a tracked path that is not valid UTF-8 stops the run; one that is, is read whole (D-057)', () => {
  const entry = (path) => Buffer.concat([Buffer.from('100644 blob 0123456789012345678901234567890123456789\t'), path, Buffer.from([0])]);
  assert.deepEqual(splitTree(entry(Buffer.from('a/é b.ts'))).map((e) => e.path), ['a/é b.ts']);
  assert.throws(() => splitTree(entry(Buffer.from([0x61, 0xff, 0x2e, 0x74, 0x73]))), /not valid UTF-8/);
});

test('the hold keeps a file the setup turned into a folder, a mode it changed, and paths with a line break or a carriage return (D-057)', (t) => {
  // `c` holds what `c\r` held, so a hash of the one read for the other would find nothing changed; `d.ts` comes after
  // `c\r`, so its line is not the last one git reads, the line whose carriage return it keeps.
  const files = { 'a.ts': 'a\n', 'run.sh': 'echo\n', c: 'cr\n', 'c\r': 'cr\n', 'd.ts': 'd\n', 'n\nl.ts': 'nl\n' };
  const r = repo(t, files, { 'b.ts': 'b\n' });
  writeCopy(r.root, r.head, r.dir, r.copy);
  rmSync(join(r.copy, 'a.ts'));
  mkdirSync(join(r.copy, 'a.ts'));
  writeFileSync(join(r.copy, 'a.ts/inner'), 'made\n');
  chmodSync(join(r.copy, 'run.sh'), 0o755);
  writeFileSync(join(r.copy, 'c\r'), 'cr set up\n');
  writeFileSync(join(r.copy, 'n\nl.ts'), 'nl set up\n');
  const held = holdMade(r.root, r.head, r.base, r.dir, r.copy);
  writeTree(r.root, r.base, r.dir, r.copy, r.head);
  writeTree(r.root, r.head, r.dir, r.copy, r.base);
  held.restore();
  assert.equal(read(r, 'a.ts/inner'), 'made\n');
  assert.equal(statSync(join(r.copy, 'run.sh')).mode & 0o100, 0o100, 'the mode the setup gave was lost');
  assert.deepEqual([read(r, 'c'), read(r, 'c\r'), read(r, 'n\nl.ts')], ['cr\n', 'cr set up\n', 'nl set up\n']);
});

test('the hold keeps a link the setup pointed elsewhere, even at a file that holds the old link\'s own text (D-057)', (t) => {
  const r = repo(t, { 'a.ts': 'a\n' }, { 'b.ts': 'b\n' });
  execFileSync('git', ['-C', r.root, 'checkout', '-q', r.head]);
  symlinkSync('a.ts', join(r.root, 'l'));
  execFileSync('git', ['-C', r.root, 'add', 'l']);
  execFileSync('git', ['-C', r.root, '-c', 'user.email=t@example.com', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'link']);
  const head = execFileSync('git', ['-C', r.root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  writeCopy(r.root, head, r.dir, r.copy);
  // The file the link now names holds `a.ts`, the bytes the tracked link stores.
  writeFileSync(join(r.copy, 'z'), 'a.ts');
  rmSync(join(r.copy, 'l'));
  symlinkSync('z', join(r.copy, 'l'));
  const held = holdMade(r.root, head, r.base, r.dir, r.copy);
  writeTree(r.root, r.base, r.dir, r.copy, head);
  writeTree(r.root, head, r.dir, r.copy, r.base);
  held.restore();
  assert.equal(readlinkSync(join(r.copy, 'l')), 'z');
});

test('the hold never reads a file the setup turned into a pipe, so it cannot hang the run (D-057)', (t) => {
  const r = repo(t, { 'a.ts': 'a\n' }, { 'b.ts': 'b\n' });
  writeCopy(r.root, r.head, r.dir, r.copy);
  rmSync(join(r.copy, 'a.ts'));
  execFileSync('mkfifo', [join(r.copy, 'a.ts')]);
  const lib = new URL('../../ci/checks/lib/mutation-git.mjs', import.meta.url).href;
  const script = `import(${JSON.stringify(lib)}).then((m) => { try { m.holdMade(...${JSON.stringify([r.root, r.head, r.base, r.dir, r.copy])}); } catch {} });`;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], { timeout: 15_000, encoding: 'utf8' });
  assert.equal(run.signal, null, 'the hold hung on the pipe');
});
