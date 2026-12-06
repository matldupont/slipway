#!/usr/bin/env node
// The reader of instruction-file imports (ci/checks/lib/instruction-imports.mjs, F-19, D-061): what it counts, what it
// skips and what it fails closed on, on trees held in memory, and its git tree on a real repository. Internal: `pnpm meta`
// runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { gitTree, ImportError, importsOf, MAX_FILES } from '../ci/checks/lib/instruction-imports.mjs';

// A tree: `{ path: text }` for files, `{ path: { link: true } }` for a symlink, `{ path: { other: true } }` for a submodule.
function tree(files) {
  const dirs = new Set();
  for (const p of Object.keys(files)) {
    const segs = p.split('/');
    for (let i = 1; i < segs.length; i++) dirs.add(segs.slice(0, i).join('/'));
  }
  return {
    paths: Object.keys(files),
    kindOf: (p) => {
      const f = files[p];
      if (p === '') return 'dir';
      if (typeof f === 'string') return 'file';
      if (f?.link) return 'link';
      if (f?.other) return 'other';
      if (f?.unreadable) return 'file';
      return dirs.has(p) ? 'dir' : 'missing';
    },
    textOf: (p) => {
      if (typeof files[p] !== 'string') throw new Error('unreadable');
      return files[p];
    },
  };
}
const imports = (files) => importsOf(tree(files));
const throwsOn = (files, re) => assert.throws(() => imports(files), (e) => e instanceof ImportError && re.test(e.message));

test('a root import and its own imports count, from the file\'s folder and from the root', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': 'see @docs/a.md', 'docs/a.md': 'and @b.md' }), ['b.md', 'docs/a.md', 'docs/b.md']);
});

test('a nested root counts its imports from its own folder and from the root', () => {
  assert.deepEqual(imports({ 'sub/CLAUDE.md': '@b.md' }), ['b.md', 'sub/b.md']);
  assert.deepEqual(imports({ 'x/y/AGENT.md': '@../z.md' }), ['x/z.md']);
  assert.deepEqual(imports({ 'deep/CLAUDE.local.md': '@n.md' }), ['deep/n.md', 'n.md']);
  assert.deepEqual(imports({ 'Sub/Claude.MD': '@c.md' }), ['Sub/c.md', 'c.md']);
});

test('a chain is followed to any depth, and a cycle ends', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@a.md', 'a.md': '@b.md', 'b.md': '@c.md', 'c.md': '@a.md' }), ['a.md', 'b.md', 'c.md']);
});

test('a word in a code span or a fenced block counts too', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': 'run `x @a.md`\n```\n@b.md\n```' }), ['a.md', 'a.md`', 'b.md']);
});

test('an anchor, an escaped space, prose marks and a trailing dot each count both ways', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@a.md#part' }), ['a.md', 'a.md#part']);
  assert.deepEqual(imports({ 'CLAUDE.md': '@my\\ file.md and more' }), ['my file.md', 'my\\ file.md']);
  assert.deepEqual(imports({ 'CLAUDE.md': 'read @a.md), then @b.md.' }), ['a.md', 'a.md)', 'a.md),', 'b.md', 'b.md.']);
});

test('a word starts at any @ that follows no ASCII letter or digit, markup included', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': 'mail me@a.md or x9@c.md\n@b.md' }), ['b.md']);
  assert.deepEqual(imports({ 'CLAUDE.md': '**@a.md** >@b.md [@c.md](d) \u00a0@e.md' }), ['a.md', 'b.md', 'c.md', 'c.md](d)', 'e.md']);
});

test('an @ inside an earlier word starts its own word', () => {
  for (const text of ['**@a.md**@b.md', '[@a.md](@b.md)', '@a.md,@b.md']) {
    const got = imports({ 'CLAUDE.md': text });
    assert.ok(got.includes('a.md') && got.includes('b.md'), `${text}: ${got}`);
  }
});

test('a word is cut at a backslash that is not an escaped space, and a reading with * is dropped', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@a.md\\n' }), ['a.md', 'a.md\\n']);
  assert.deepEqual(imports({ 'CLAUDE.md': '@** @docs/*.md' }), ['docs']);
});

test('a missing file counts as a path, and is not read', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@nobody/has.md' }), ['nobody/has.md']);
});

test('an instruction file under ci/fixtures/ is test data, not a root', () => {
  assert.deepEqual(imports({ 'ci/fixtures/x/CLAUDE.md': '@a.md', 'ci/fixtures/y/AGENT.md': { link: true } }), []);
});

test('an instruction file that is a link or not a regular file fails closed', () => {
  throwsOn({ 'AGENT.md': { link: true } }, /^AGENT\.md: this instruction file is a symlink or not a regular file/);
  throwsOn({ 'sub/CLAUDE.md': { other: true } }, /not a regular file/);
});

test('a name the tree spells two ways counts each spelling, and each is read', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@DOCS/a.md', 'docs/a.md': '@x.md', 'Docs/a.md': '@y.md' }), ['DOCS/a.md', 'Docs/a.md', 'Docs/y.md', 'docs/a.md', 'docs/x.md', 'x.md', 'y.md']);
});

test('every spelling the tree holds is read, even where the path as written also names a folder', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@docs/a.md', 'docs/b.md': '', 'Docs/a.md': '@x.md' }), ['Docs/a.md', 'Docs/x.md', 'docs/a.md', 'x.md']);
});

test('a throw names the files a repair changes, and carries what the walk had counted', () => {
  try {
    imports({ 'CLAUDE.md': '@keep.md @a.md', 'a.md': { unreadable: true } });
    assert.fail('no throw');
  } catch (e) {
    assert.deepEqual(e.files, ['a.md', 'CLAUDE.md'], 'an unreadable file and the file that imports it');
    assert.deepEqual(e.partial, ['a.md', 'keep.md']);
  }
  const files = { 'CLAUDE.md': '@f1.md' };
  for (let i = 1; i <= MAX_FILES + 1; i++) files[`f${i}.md`] = `@f${i + 1}.md`;
  try {
    imports(files);
    assert.fail('no throw');
  } catch (e) {
    assert.ok(e.files.includes('CLAUDE.md') && e.files.includes('f250.md'), 'past the cap, every file read');
  }
});

// Each error names the file a repair changes; the walk goes on after one, so what it counts and every importer are known.
const caught = (files) => {
  try {
    imports(files);
  } catch (e) {
    return e;
  }
  assert.fail('no throw');
};

test('a folder or a link a strict reading names is the error of the file that holds the word', () => {
  assert.deepEqual(caught({ 'CLAUDE.md': '@k.md', 'k.md': '@docs', 'docs/q.md': '' }).files, ['k.md']);
  assert.deepEqual(caught({ 'CLAUDE.md': '@k.md', 'k.md': '@l.md', 'l.md': { link: true } }).files, ['k.md']);
});

test('the walk goes on after an error: it counts past it, names every importer, and throws every error at the end', () => {
  const e = caught({ 'CLAUDE.md': '@a.md @rules.md @keep.md', 'rules.md': '@../x.md', 'keep.md': '@deep.md', 'deep.md': '', 'a.md': '@x.md', z: '', 'sub/CLAUDE.md': '@../../x.md' });
  assert.ok(e.partial.includes('deep.md'), 'a file imported past the error was not counted');
  assert.deepEqual(e.errors.map((x) => x.files), [['sub/CLAUDE.md'], ['rules.md']]);
  const u = caught({ 'CLAUDE.md': '@x.md', 'z/CLAUDE.md': '@../x.md', 'x.md': { unreadable: true } });
  assert.deepEqual(u.files, ['x.md', 'CLAUDE.md', 'z/CLAUDE.md'], 'every file that imports the unreadable one');
});

test('a name the tree holds in another case is read as the tree spells it', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@Docs/A.md', 'docs/a.md': '@b.md' }), ['Docs/A.md', 'b.md', 'docs/a.md', 'docs/b.md']);
  throwsOn({ 'CLAUDE.md': '@Docs/x.md', docs: { link: true } }, /symlink/);
});

test('a home or an absolute path is skipped', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@~/notes.md @/etc/x.md @/' }), []);
  // Only `~/` is a home path: `@~draft.md` names a file in the repository.
  assert.deepEqual(imports({ 'CLAUDE.md': '@~draft.md' }), ['~draft.md']);
});

test('no instruction file, no imports', () => {
  assert.deepEqual(imports({ 'README.md': '@a.md' }), []);
});

test('a .. that leaves the repository fails closed', () => {
  throwsOn({ 'CLAUDE.md': '@../x.md' }, /^CLAUDE\.md: the import @"\.\.\/x\.md" leaves the repository/);
  throwsOn({ 'sub/CLAUDE.md': '@../../x.md' }, /leaves the repository/);
  throwsOn({ 'CLAUDE.md': '@a/../../x.md' }, /leaves the repository/);
});

test('a link, a link in a parent folder and a submodule fail closed', () => {
  throwsOn({ 'CLAUDE.md': '@a.md', 'a.md': { link: true } }, /is a symlink/);
  throwsOn({ 'CLAUDE.md': '@d/a.md', d: { link: true } }, /goes through a symlink/);
  throwsOn({ 'CLAUDE.md': '@m/a.md', m: { other: true } }, /goes through something that is not a folder/);
  throwsOn({ 'CLAUDE.md': '@m', m: { other: true } }, /is not a regular file/);
  throwsOn({ 'CLAUDE.md': '@docs', 'docs/x.md': '' }, /is a folder/);
});

test('a name outside ASCII counts as a path, compared in canonical form, and is read as the tree spells it', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@notes\u00e9.md' }), ['notes\u00e9.md']);
  // NFC in the word, NFD in the tree: one canonical form, so the tree's file is read.
  assert.deepEqual(imports({ 'CLAUDE.md': '@caf\u00e9.md', 'cafe\u0301.md': '@z.md' }), ['caf\u00e9.md', 'cafe\u0301.md', 'z.md'].sort());
});

test('prose that names a folder or a link only by a loose reading counts it and does not throw', () => {
  const tree = { 'CLAUDE.md': 'see @docs, then @ci/x.md \u2014 @Jos\u00e9 `@lib`', 'docs/a.md': '', 'ci/x.md': '', 'lib/b.md': '', 'sub/CLAUDE.md': '@ci and @l.md' };
  assert.deepEqual(imports({ ...tree }), ['Jos\u00e9', 'ci', 'ci/x.md', 'docs', 'docs,', 'lib', 'lib`', 'sub/ci', 'sub/l.md', 'l.md'].sort());
  // The same folder named by the whole word fails closed.
  throwsOn({ 'CLAUDE.md': '@docs', 'docs/a.md': '' }, /is a folder/);
  throwsOn({ 'CLAUDE.md': '@docs#part', 'docs/a.md': '' }, /is a folder/);
});

test('an imported file that cannot be read fails closed', () => {
  throwsOn({ 'CLAUDE.md': '@a.md', 'a.md': { unreadable: true } }, /could not be read/);
});

test(`${MAX_FILES} imported files are read, ${MAX_FILES + 1} fail closed, and the roots are not counted`, () => {
  const files = { 'CLAUDE.md': '@f1.md', 'a/CLAUDE.md': '', 'b/AGENT.md': '' };
  for (let i = 1; i <= MAX_FILES; i++) files[`f${i}.md`] = `@f${i + 1}.md`;
  assert.equal(imports(files).length, MAX_FILES + 1, 'f1 to f500 read, f501 counted as a missing path');
  files[`f${MAX_FILES + 1}.md`] = '';
  throwsOn(files, /more than 500 files/);
});

test('a word is never shown with its control or direction marks', () => {
  assert.throws(() => imports({ 'CLAUDE.md': '@../\u202ex' }), (e) => !/\u202e/.test(e.message));
});

test('gitTree reads files, links, submodule-like entries and folders at a commit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'imports-'));
  try {
    const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
    git('init', '-q');
    const put = (p, t) => {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), t);
    };
    put('CLAUDE.md', '@docs/a.md @l.md');
    put('docs/a.md', 'plain');
    symlinkSync('docs/a.md', join(dir, 'l.md'));
    git('add', '-A');
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'x');
    const t = gitTree((args) => git(...args), git('rev-parse', 'HEAD').trim());
    assert.equal(t.kindOf('docs'), 'dir');
    assert.equal(t.kindOf('docs/a.md'), 'file');
    assert.equal(t.kindOf('l.md'), 'link');
    assert.equal(t.kindOf('none.md'), 'missing');
    assert.equal(t.textOf('docs/a.md'), 'plain');
    assert.throws(() => importsOf(t), /l\.md.*is a symlink|is a symlink/);
    put('CLAUDE.md', '@docs/a.md');
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qam', 'y');
    assert.deepEqual(importsOf(gitTree((args) => git(...args), 'HEAD')), ['docs/a.md']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
