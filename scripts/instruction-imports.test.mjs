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
import { gitTree, ImportError, importsOf, MAX_FILES, MAX_WORD } from '../ci/checks/lib/instruction-imports.mjs';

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
// Any of the errors the walk found matches, each naming the file and the word.
const throwsAny = (files, re) => assert.throws(() => imports(files), (e) => e instanceof ImportError && e.errors.some((x) => re.test(x.message)));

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
  assert.deepEqual(imports({ 'CLAUDE.md': '**@a.md** >@b.md [@c.md](d) \u00a0@e.md' }), ['a.md', 'b.md', 'c.md', 'c.md]', 'c.md](d', 'c.md](d)', 'e.md']);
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

test('prose that names a folder only by a loose reading counts it and does not throw', () => {
  const tree = { 'CLAUDE.md': 'see @docs, then @ci/x.md \u2014 @Jos\u00e9 `@lib`', 'docs/a.md': '', 'ci/x.md': '', 'lib/b.md': '', 'sub/CLAUDE.md': '@ci and @l.md' };
  assert.deepEqual(imports({ ...tree }), ['Jos\u00e9', 'ci', 'ci/x.md', 'docs', 'docs,', 'lib', 'lib`', 'sub/ci', 'sub/l.md', 'l.md'].sort());
  // The same folder named by the whole word fails closed.
  throwsOn({ 'CLAUDE.md': '@docs', 'docs/a.md': '' }, /is a folder/);
  throwsOn({ 'CLAUDE.md': '@docs#part', 'docs/a.md': '' }, /is a folder/);
});

test('a link fails closed for a loose reading from the file\'s folder too, and not for the root reading', () => {
  for (const text of ['**@l.md**', '[@l.md](x)', 'see @l.md\\\nnext', 'see @l.md, then']) {
    throwsOn({ 'CLAUDE.md': text, 'l.md': { link: true } }, /is a symlink/);
  }
  throwsAny({ 'CLAUDE.md': 'read **@shared/rules.md** first', shared: { link: true } }, /^CLAUDE\.md: the import @"shared\/rules\.md\*\*" goes through a symlink/);
  // Only the loose reading (the cut at `*`) reaches m: the whole word `m**` names nothing.
  throwsOn({ 'CLAUDE.md': '**@m**', m: { other: true } }, /is not a regular file/);
  // sub/CLAUDE.md reads @l.md as sub/l.md; the root's l.md is only the reader's over-count.
  assert.deepEqual(imports({ 'sub/CLAUDE.md': '@l.md', 'l.md': { link: true } }), ['l.md', 'sub/l.md']);
});

test('a .. that steps back out of a link or a non-folder fails closed', () => {
  throwsOn({ 'CLAUDE.md': '@link/../secret.md', link: { link: true }, 'secret.md': '' }, /steps back out of a symlink.*"link"/);
  throwsOn({ 'CLAUDE.md': '**@docs/link/x/../../s.md**', 'docs/link': { link: true } }, /steps back out of a symlink.*"docs\/link"/);
  throwsOn({ 'CLAUDE.md': '@m/../a.md', m: { other: true } }, /steps back out/);
  assert.deepEqual(imports({ 'CLAUDE.md': '@docs/x/../a.md', 'docs/x/y.md': '', 'docs/a.md': '' }), ['docs/a.md']);
});

test('a word is cut at every prose or markdown mark, so a name that holds one is read whole', () => {
  const has = (text, want, extra = {}) => {
    const got = imports({ 'CLAUDE.md': text, ...extra });
    assert.ok(want.every((w) => got.includes(w)), `${text}: ${got}`);
  };
  has('**@docs/rules(v2).md**', ['docs/rules', 'docs/rules(v2).md']);
  has("[@docs/team's.md](x)", ["docs/team's.md"]);
  has('@docs/a,b.md\\\nnext', ['docs/a,b.md']);
  has('**@docs/2024:notes.md**', ['docs/2024:notes.md']);
  has('@docs/a(1).md`x`', ['docs/a(1).md']);
  has('@docs/a(1).md<br>', ['docs/a(1).md']);
  has('@docs/a(1).md_x_', ['docs/a(1).md']);
  // A cut reading that names a file is read too.
  has('**@docs/r(v2).md#x**', ['docs/r(v2).md', 'deep.md'], { 'docs/r(v2).md': '@../deep.md' });
});

test('a word is read as written: an HTML comment inside it is not taken out (F-19 Known limitations)', () => {
  const got = imports({ 'CLAUDE.md': '<!-- keep it short -->@docs/<!-- owner -->style.md' });
  assert.ok(got.includes('docs') && !got.includes('docs/style.md'), `${got}`);
  // A flood of comment openers costs one scan, not one per opener.
  const start = Date.now();
  assert.deepEqual(imports({ 'CLAUDE.local.md': '<!--'.repeat(262_144) }), []);
  assert.ok(Date.now() - start < 2_000, `${Date.now() - start} ms`);
});

test('a word is trimmed as Claude Code trims a path, so an escaped space at its end still names the file', () => {
  for (const text of ['- @docs/rules.md\\ ', '# @docs/rules.md\\ \n', 'Rules: @docs/rules.md\\ #x', '@docs/rules.md\\  \nnext']) {
    const got = imports({ 'CLAUDE.md': text, 'docs/rules.md': '@deep.md' });
    assert.ok(got.includes('docs/rules.md') && got.includes('docs/deep.md'), `${JSON.stringify(text)}: ${got}`);
  }
  throwsAny({ 'CLAUDE.md': '- @link\\ ', link: { link: true } }, /^CLAUDE\.md: the import @"link\\\\ " is a symlink/);
});

test('a cut reading is trimmed too, so an escaped space that runs into markup still names the file', () => {
  for (const text of ['Read @docs/rules.md\\ **before any change**.', '@docs/rules.md\\ <!-- owner -->', '- @docs/rules.md\\ `pinned`', '@docs/rules.md\\ [why](x)', '@docs/rules.md\\ _always_', '@docs/rules.md\\ \\*']) {
    const got = imports({ 'CLAUDE.md': text, 'docs/rules.md': '@deep.md' });
    assert.ok(got.includes('docs/rules.md') && got.includes('docs/deep.md'), `${JSON.stringify(text)}: ${got}`);
  }
  // A reading with its trailing dots taken off is trimmed too, however the dots and the white space mix.
  for (const text of ['See @docs/rules.md\\ .', '**@docs/rules.md.\\ .**']) {
    const got = imports({ 'CLAUDE.md': text, 'docs/rules.md': '@deep.md' });
    assert.ok(got.includes('docs/rules.md') && got.includes('docs/deep.md'), `${JSON.stringify(text)}: ${got}`);
  }
  // The whole word is trimmed, as well as its anchor: `@\\ a#b.md` reads `a#b.md` too.
  assert.ok(imports({ 'CLAUDE.md': '@\\ a#b.md' }).includes('a#b.md'));
});

test('a path with * fails closed on anything the tree holds, a link or a submodule on its way included', () => {
  throwsAny({ 'CLAUDE.md': '@li*nk/x.md', 'li*nk': { link: true }, 'docs/x.md': '' }, /^CLAUDE\.md: the import @"li\*nk\/x\.md" names a path with \* in it/);
  throwsAny({ 'CLAUDE.md': '**@d*/lnk/a.md**', 'd*/lnk': { link: true } }, /names a path with \* in it/);
  throwsAny({ 'CLAUDE.md': '@d*/mod/a.md', 'd*/mod': { other: true } }, /names a path with \* in it/);
  // A fullwidth star the tree spells as `*`.
  throwsAny({ 'CLAUDE.md': '@docs/a\uff0ab.md', 'docs/a*b.md': '' }, /names a path with \* in it/);
  assert.ok(!imports({ 'sub/CLAUDE.md': '@docs/a\uff0ab.md', 'docs/a*b.md': '' }).some((p) => p.includes('*')), 'a root reading counted a path with *');
});

test('the fixture folder is matched as written: a name that only folds to it holds roots', () => {
  assert.deepEqual(imports({ '\uff43\uff49/\uff46\uff49\uff58\uff54\uff55\uff52\uff45\uff53/w/CLAUDE.md': '@a.md' }).includes('a.md'), true);
  assert.deepEqual(imports({ 'ci/fixtures/w/CLAUDE.md': '@a.md' }), []);
});

test('an @ glued to an email address starts a word, and an address alone does not', () => {
  assert.ok(imports({ 'CLAUDE.md': 'mail ops@corp.io@docs/escalation.md' }).includes('docs/escalation.md'));
  assert.deepEqual(imports({ 'CLAUDE.md': 'mail ops@corp.io or me@x.md' }), []);
});

test(`a word up to ${MAX_WORD} characters is read, and a longer one fails closed while the rest of its file is read`, () => {
  assert.deepEqual(imports({ 'CLAUDE.md': `@${'a'.repeat(MAX_WORD)}` }), ['a'.repeat(MAX_WORD)]);
  throwsOn({ 'CLAUDE.md': `@${'a'.repeat(MAX_WORD + 1)}` }, /^CLAUDE\.md: the import @"a{80}" is longer than 4096 characters/);
  const e = caught({ 'CLAUDE.md': `@docs/z.md @${'b'.repeat(MAX_WORD + 1)} @other.md @${'c'.repeat(MAX_WORD + 1)}` });
  assert.equal(e.errors.length, 1, 'one error for the file');
  assert.ok(e.partial.includes('other.md'), `the words after the long one were not read: ${e.partial}`);
  throwsOn({ 'CLAUDE.md': `Read @${'./'.repeat(2045)}docs/a.md` }, /longer than 4096 characters/);
});

test('a reading with * counts nothing, and fails closed when the tree holds that name', () => {
  assert.deepEqual(imports({ 'CLAUDE.md': '@rules*.md' }), ['rules']);
  throwsOn({ 'CLAUDE.md': '@rules*.md', 'rules*.md': '' }, /with \* in it/);
  throwsOn({ 'CLAUDE.md': '**@d*/a.md**', 'd*/a.md': '' }, /with \* in it/);
});

test('ordinary imports stay far inside the work limit, and text made to slow the reader fails closed fast', () => {
  const timed = (f) => {
    const start = Date.now();
    f();
    assert.ok(Date.now() - start < 10_000, `${Date.now() - start} ms`);
  };
  const many = Array.from({ length: 3000 }, (_, i) => `@docs/sub/notes-${i}.md`).join('\n');
  timed(() => assert.equal(imports({ 'CLAUDE.md': many }).length, 3000));
  const slow = Array.from({ length: 2000 }, (_, i) => `@${'a/'.repeat(1500)}${i}`).join(' ');
  timed(() => throwsOn({ 'CLAUDE.md': slow }, /^CLAUDE\.md: the instruction files hold more import text than the reader follows/));
  timed(() => throwsOn({ 'CLAUDE.local.md': '@a/'.repeat(300_000) }, /longer than 4096 characters/));
  // A megabyte of short runs of @: each word is charged as it is scanned and as its readings are built.
  timed(() => throwsOn({ 'CLAUDE.md': `${'@'.repeat(1000)} `.repeat(1000) }, /more import text/));
  // Each character of text is work, though it holds no @.
  timed(() => throwsOn({ 'CLAUDE.md': 'x'.repeat(4_000_001) }, /more import text/));
  // Each @ is charged for the word it scans, though every word is too long to read: 3 million characters of text, and
  // the scans past it.
  timed(() => {
    const flood = caught({ 'CLAUDE.md': `@${'a'.repeat(5000)}`.repeat(600) });
    assert.ok(flood.errors.some((x) => /more import text/.test(x.message)), flood.errors.map((x) => x.message).join('\n'));
  });
  // The readings a word can give are charged before they are built: a word with many cut marks costs more than the
  // short readings it gives.
  timed(() => throwsOn({ 'CLAUDE.md': [1, 2, 3].map((i) => `@${'('.repeat(100)}${'a'.repeat(3900)}${i}`).join(' ') }, /more import text/));
  // Each lookup of a path the tree spells many ways is charged, though each spelling is built once: 2048 spellings of
  // one folder, named by 2048 words that each resolve to it, and by 3000 words that each step back out of it.
  const cased = {};
  for (let m = 0; m < 2048; m++) cased[`${[...'abcdefghijk'].map((ch, b) => (m >> b) & 1 ? ch.toUpperCase() : ch).join('')}/y.md`] = '';
  const ways = Array.from({ length: 2048 }, (_, m) => `@./${Array.from({ length: 11 }, (_, b) => ((m >> b) & 1 ? './' : '/')).join('')}abcdefghijk/x.md`);
  timed(() => throwsOn({ ...cased, 'CLAUDE.md': ways.join(' ') }, /more import text/));
  timed(() => throwsOn({ ...cased, 'CLAUDE.md': Array.from({ length: 3000 }, (_, i) => `@abcdefghijk/../z${i}.md`).join(' ') }, /more import text/));
  // Many words, each written a new way, under folders with fullwidth names: only the time bound is tested here.
  const variants = {};
  for (let i = 0; i < 60; i++) variants[`${String.fromCodePoint(0x1d400 + i % 26)}${i}/CLAUDE.local.md`] = '';
  for (let i = 0; i < 400; i++) variants[`d${'\uff41'.repeat(1)}${i}/x.md`] = '';
  timed(() => {
    try {
      imports({ ...variants, 'CLAUDE.md': Array.from({ length: 20_000 }, (_, i) => `@./${'././'.repeat(i % 50)}d\uff41${i % 400}/x.md`).join(' ') });
    } catch (e) {
      assert.ok(e instanceof ImportError, e);
    }
  });
  // Past the work limit, every file read or queued is named: the roots among them.
  const e = caught({ 'a/CLAUDE.md': '', 'CLAUDE.md': slow });
  assert.ok(e.files.includes('CLAUDE.md') && e.files.includes('a/CLAUDE.md'), `${e.files}`);
});

test('a word never shows the Arabic letter mark either', () => {
  assert.throws(() => imports({ 'CLAUDE.md': '@../\u061cx.md' }), (e) => !/\u061c/.test(e.message));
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
    // A submodule entry (mode 160000), as a checkout without its contents holds it.
    git('update-index', '--add', '--cacheinfo', `160000,${'1'.repeat(40)},vendor`);
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'x');
    const t = gitTree((args) => git(...args), git('rev-parse', 'HEAD').trim());
    assert.equal(t.kindOf('docs'), 'dir');
    assert.equal(t.kindOf('docs/a.md'), 'file');
    assert.equal(t.kindOf('l.md'), 'link');
    assert.equal(t.kindOf('none.md'), 'missing');
    assert.equal(t.kindOf('vendor'), 'other');
    assert.equal(t.textOf('docs/a.md'), 'plain');
    assert.throws(() => importsOf(t), /l\.md.*is a symlink|is a symlink/);
    put('CLAUDE.md', '@docs/a.md');
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qam', 'y');
    assert.deepEqual(importsOf(gitTree((args) => git(...args), 'HEAD')), ['docs/a.md']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
