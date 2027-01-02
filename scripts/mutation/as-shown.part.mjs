// scripts/mutation.test.mjs, part: the files that decide what is judged and run are read as a pull request shows them
// (#695): the characters a list may hold, the attributes git gives a file, and package.json as the commit holds it.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { hiddenInDiff } from '../../ci/checks/lib/mutation-git.mjs';
import { discoverWorkspace } from '../../ci/checks/lib/workspace.mjs';
import { start, SWIFT, swift, excuse, VITEST } from './by-hand-project.mjs';
import { testFile } from './project.mjs';

const CONFIG = 'ci/tests-can-fail.yaml';
const keepOut = (path, note = '') => `# note${note}\nentries:\n  - package: app\n    keep-out: ${path}\n    reason: slow\n`;
const stopped = (p, want) => {
  const { status, record } = p.run();
  assert.equal(status, 2, JSON.stringify(record));
  assert.match(record.stopped, want);
  assert.deepEqual([record.tests, record.notJudged], [[], []]);
};
// Commits one file as written, past the attributes that would rewrite the others.
const only = (p, path, text) => {
  p.write({ [path]: text });
  p.git(['add', path]);
  p.git(['commit', '-qm', path]);
};

test('a config with a character a reader does not show stops the run, by its code', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), [CONFIG]: keepOut('src', '\0') });
  stopped(p, /^ci\/tests-can-fail\.yaml: line 1: .*U\+0000/);
  p.commit({ [CONFIG]: keepOut('src\ufeff#/other.test.ts') });
  stopped(p, /^ci\/tests-can-fail\.yaml: line 4: .*U\+FEFF/);
  p.commit({ [CONFIG]: keepOut('src\u00a0#/other.test.ts') });
  stopped(p, /^ci\/tests-can-fail\.yaml: line 4: .*U\+00A0/);
  p.commit({ [CONFIG]: null, 'ci/exceptions.yaml': `# note\0\n${excuse('tests-can-fail#mechanical')['ci/exceptions.yaml']}` });
  stopped(p, /^ci\/exceptions\.yaml: line 1: .*U\+0000/);
  p.commit({ 'ci/exceptions.yaml': `\ufeff# note\n${excuse('tests-can-fail#mechanical')['ci/exceptions.yaml']}` });
  stopped(p, /^ci\/exceptions\.yaml: line 1: .*U\+FEFF/);
  p.commit({ 'ci/exceptions.yaml': `\n\n${excuse('tests-can-fail#mechanical')['ci/exceptions.yaml']}    other: x\n` });
  stopped(p, /^ci\/exceptions\.yaml: line 8: cannot read "other: x"/);
});

test('exceptions that are not a plain file stop the run and the verdict', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']) });
  mkdirSync(join(p.root, 'ci'), { recursive: true });
  // A link's own text can read as a list.
  symlinkSync(excuse('tests-can-fail#mechanical')['ci/exceptions.yaml'], join(p.root, 'ci/exceptions.yaml'));
  p.git(['add', '-A']);
  p.git(['commit', '-qm', 'link']);
  stopped(p, /^ci\/exceptions\.yaml: it is not a plain file in this commit/);
  assert.equal(p.step().status, 2);
});

test('the pull request that takes such a character out of a list on the base is judged', (t) => {
  const p = start(t);
  const registry = excuse('tests-can-fail#mechanical')['ci/exceptions.yaml'];
  p.commit({ 'ci/exceptions.yaml': `# note\0\n${registry}` });
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ 'ci/exceptions.yaml': registry, [VITEST]: testFile(['a']) });
  const { record } = p.run();
  assert.deepEqual([record.stopped, record.mechanical, record.mechanicalSpent], [null, false, true], 'the entry was there before');
});

test('a mechanical entry whose id only loses a hidden character is the base\'s, and excuses nothing', (t) => {
  for (const c of ['\u200d', '\ufe0f', '\u200b']) {
    const p = start(t);
    const registry = excuse('tests-can-fail#mechanical')['ci/exceptions.yaml'];
    p.commit({ 'ci/exceptions.yaml': registry.replace('mechanical', `mech${c}anical`) });
    p.git(['branch', '-f', 'main', 'work']);
    p.commit({ 'ci/exceptions.yaml': registry, [VITEST]: testFile(['a']) });
    const { record } = p.run();
    assert.deepEqual([record.stopped, record.mechanical, record.mechanicalSpent], [null, false, true], c.codePointAt(0).toString(16));
  }
});

// The base's record holds the entries `hide` makes; the pull request writes them as they should be.
const mended = (t, hide, tests = ['a'], blob = undefined) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift(...tests) });
  const entries = p.entries(SWIFT, ['a']);
  const before = hide(blob ? p.entries(SWIFT, ['a'], blob) : entries);
  assert.notEqual(before, entries);
  p.prove(before);
  p.commit({ [SWIFT]: null });
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: swift(...tests) });
  p.prove(entries);
  return p;
};
const HIDES = ['returned\u200b 0', 'returned\u200d 0', 'returned\ufe0e 0', 'returned\u00a00', 'returned 0 \u200b'].map((to) => (s) => s.replace('returned 0', to));

test('an entry of the by-hand record that only loses a blank at the end of its fields is not one the pull request adds', (t) => {
  const { record } = mended(t, (s) => s.replace(/(?<=.)$/gm, '\u00a0')).run();
  assert.deepEqual([record.stopped, record.byHand, record.notJudged.map((n) => n.why), record.handUnused], [null, [], ['other-runner'], []]);
});

test('an entry that only loses a hidden character proves nothing, and its file still has a record: each test it has is owed a proof', (t) => {
  for (const hide of HIDES) {
    const p = mended(t, hide, ['a', 'b']);
    const { record } = p.run();
    assert.deepEqual([record.stopped, record.byHand, record.notJudged.map((n) => [n.name, n.why]), record.handUnused], [null, [], [['a', 'not-proven'], ['b', 'not-proven']], []]);
    assert.equal(p.step().status, 1);
  }
  // The way out: the proof made again, as a new entry.
  const p = mended(t, HIDES[0]);
  p.prove(p.entries(SWIFT, ['a']).replace('2026-12-22', '2026-12-23'));
  assert.deepEqual([p.step().status, p.run().record.byHand.length], [0, 1]);
});

test('an entry cleaned and written for the file\'s new version proves its test, and the test left out is owed a proof', (t) => {
  for (const hide of HIDES) {
    const p = mended(t, hide, ['a', 'b'], 'a'.repeat(40));
    const { record } = p.run();
    assert.deepEqual([record.byHand.map((b) => b.name), record.notJudged.map((n) => [n.name, n.why])], [['a'], [['b', 'not-proven']]]);
    assert.equal(p.step().status, 1);
  }
});

test('an attribute that can keep a file out of a pull request\'s diff stops the run, and names the file', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), [CONFIG]: keepOut('src') });
  assert.deepEqual([p.run().record.stopped, p.run().record.notJudged.map((n) => n.why)], [null, ['kept-out']]);
  const diff = /takes the diff of `ci\/tests-can-fail\.yaml` away/;
  const generated = /marks `ci\/tests-can-fail\.yaml` as generated/;
  // A value git prints as one of its states is still a value.
  const value = /^`ci\/\.gitattributes` gives `linguist-generated` the value `unset` or `unspecified`/;
  for (const [files, want] of [
    [{ '.gitattributes': `${CONFIG} -diff\n` }, diff],
    [{ '.gitattributes': '', 'ci/.gitattributes': 'tests-can-fail.yaml binary\n' }, diff],
    [{ 'ci/.gitattributes': '*.yaml linguist-generated\n' }, generated],
    [{ 'ci/.gitattributes': '*.yaml linguist-generated=true\n' }, generated],
    [{ 'ci/.gitattributes': '*.yaml linguist-generated=unset\n' }, value],
    [{ 'ci/.gitattributes': '[attr]made -text linguist-generated=unspecified\r\n*.yaml made\r\n' }, value],
  ]) {
    p.commit(files);
    stopped(p, want);
  }
  for (const line of ['*.yaml diff\n', '*.yaml diff=yaml\n', '*.yaml -linguist-generated\n', '# linguist-generated=unset\n*.yaml linguist-generated=false\n', 'other.yaml -diff\n']) {
    p.commit({ 'ci/.gitattributes': line });
    assert.equal(p.run().record.stopped, null, line);
  }
});

test('the workspace file and each package.json are held to the same attributes, one reached through a linked folder too', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), [CONFIG]: keepOut('src'), 'libs/b/package.json': '{"name":"b"}' });
  symlinkSync('../libs/b', join(p.root, 'pkgs/b'));
  p.git(['add', '-A']);
  p.git(['commit', '-qm', 'link']);
  for (const path of ['pnpm-workspace.yaml', 'package.json', 'pkgs/app/package.json', 'libs/b/package.json']) {
    p.commit({ '.gitattributes': `/${path} -diff\n` });
    stopped(p, new RegExp(`takes the diff of \`${path}\` away`));
  }
});

test('the exceptions and the by-hand record are held to the same attributes, as the commit has them', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a'), 'ci/.gitattributes': 'tests-by-hand.yaml -diff\n' });
  p.prove(p.entries(SWIFT, ['a']));
  stopped(p, /takes the diff of `ci\/tests-by-hand\.yaml` away/);
  p.write({ 'ci/.gitattributes': '' });
  stopped(p, /takes the diff of `ci\/tests-by-hand\.yaml` away/);
  p.commit({ ...excuse('tests-can-fail#mechanical'), 'ci/.gitattributes': 'exceptions.yaml -diff\n' });
  stopped(p, /takes the diff of `ci\/exceptions\.yaml` away/);
});

test('an attribute git does not answer for, or not in time, is a reason to stop', (t) => {
  const p = start(t);
  p.commit({ [CONFIG]: keepOut('src') });
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'as-shown-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(hiddenInDiff(p.root, 'HEAD', dir, [CONFIG]), null);
  assert.equal(hiddenInDiff(p.root, 'HEAD', dir, []), null);
  assert.match(hiddenInDiff(p.root, 'HEAD', dir, [CONFIG], 1), /^git did not say/);
  assert.match(hiddenInDiff(p.root, 'no-such-commit', dir, [CONFIG]), /^git did not say/);
  assert.match(hiddenInDiff(p.root, 'HEAD', join(dir, 'missing'), [CONFIG]), /^git did not say/);
  // Git leaves out a line too long for it, with a warning.
  p.commit({ '.gitattributes': `${CONFIG} -diff ${'x'.repeat(2100)}\n` });
  assert.match(hiddenInDiff(p.root, 'HEAD', dir, [CONFIG]), /^git did not say .*overly long attributes line/);
});

test('a package.json or workspace file written out with other text than the commit holds stops the run', (t) => {
  const json = (test) => JSON.stringify({ name: 'app', private: true, scripts: { test }, devDependencies: { vitest: 'link:../../standin' } });
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), 'pkgs/app/package.json': json('vitest run\u00a5u0020--passWithNoTests') });
  only(p, '.gitattributes', 'pkgs/app/package.json working-tree-encoding=SHIFT_JIS\n');
  stopped(p, /^`pkgs\/app\/package\.json` is written out with other text/);
  only(p, '.gitattributes', 'package.json ident\n');
  only(p, 'package.json', '{"name":"root","private":true,"description":"$Id$"}');
  stopped(p, /^`package\.json` is written out with other text/);
  only(p, 'pnpm-workspace.yaml', '# $Id$\npackages:\n  - pkgs/*\n');
  only(p, '.gitattributes', 'pnpm-workspace.yaml ident\n');
  stopped(p, /^`pnpm-workspace\.yaml` is written out with other text/);
});

test('a checkout that writes carriage returns is the same text; a package.json that is a link is not read', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), 'package.json': '{\n  "name": "root",\n  "private": true\n}\n' });
  only(p, '.gitattributes', 'package.json text eol=crlf\npnpm-workspace.yaml text eol=crlf\n');
  const { record } = p.run();
  assert.deepEqual([record.stopped, record.runs.length], [null, 1]);
  const link = (to, at) => {
    mkdirSync(join(p.root, at, '..'), { recursive: true });
    rmSync(join(p.root, at), { recursive: true, force: true });
    symlinkSync(to, join(p.root, at));
    p.git(['add', '-A']);
    p.git(['commit', '-qm', `${at} to ${to}`]);
  };
  link('../app/package.json', 'pkgs/other/package.json');
  stopped(p, /^`pkgs\/other\/package\.json` is a link to `\.\.\/app\/package\.json`, so/);
});

test('a package reached through a linked folder is read as the tracked file it leads to; one the commit does not hold stops the run', (t) => {
  const outside = realpathSync(mkdtempSync(join(tmpdir(), 'as-shown-')));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  writeFileSync(join(outside, 'package.json'), '{"name":"b"}');
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), 'libs/b/package.json': '{"name":"b"}' });
  const link = (to) => {
    rmSync(join(p.root, 'pkgs/b'), { force: true, recursive: true });
    symlinkSync(to, join(p.root, 'pkgs/b'));
    p.git(['add', '-A']);
    p.git(['commit', '-qm', `to ${to}`]);
  };
  link('../libs/b');
  const { record } = p.run();
  assert.deepEqual([record.stopped, record.runs.length], [null, 1]);
  only(p, 'libs/b/package.json', '{"name":"b","description":"$Id$"}');
  only(p, '.gitattributes', 'libs/b/package.json ident\n');
  stopped(p, /^`libs\/b\/package\.json` is written out with other text/);
  link(outside);
  stopped(p, /^`pkgs\/b\/package\.json` leads to `\.\.\/.*\/package\.json`, which is not a plain file of this commit/);
});

test('a package.json or workspace file that holds a character a person cannot see stops the run, by its line and code', (t) => {
  const p = start(t);
  const own = JSON.parse(p.read('pkgs/app/package.json'));
  p.commit({ [VITEST]: testFile(['a']), 'pkgs/app/package.json': JSON.stringify({ ...own, devDependencies: { 'vi\u200btest': 'link:../../standin' } }, null, 2) });
  stopped(p, /^`pkgs\/app\/package\.json` line \d+ holds the hidden character U\+200B/);
  p.commit({ 'pkgs/app/package.json': JSON.stringify(own), 'pnpm-workspace.yaml': '# note\u00ad\npackages:\n  - pkgs/*\n' });
  stopped(p, /^`pnpm-workspace\.yaml` line 1 holds the hidden character U\+00AD/);
});

test('a project with no pnpm-workspace.yaml is its root package, held to the same', (t) => {
  const p = start(t);
  const own = JSON.stringify({ name: 'app', private: true, devDependencies: { vitest: 'link:standin' } });
  p.write({ 'pnpm-workspace.yaml': null, 'package.json': own });
  execFileSync('pnpm', ['install', '--offline', '--no-frozen-lockfile'], { cwd: p.root, stdio: 'ignore' });
  p.commit({});
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [VITEST]: testFile(['a']), [CONFIG]: keepOut('pkgs') });
  const { record } = p.run();
  assert.deepEqual([record.stopped, record.notJudged.map((n) => n.why)], [null, ['kept-out']]);
  p.commit({ '.gitattributes': 'package.json -diff\n' });
  stopped(p, /takes the diff of `package\.json` away/);
});

test('the workspace reader throws on a hidden character, on packages it cannot read, and on a package.json that leads nowhere', (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'as-shown-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'pkgs/app'), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{}');
  writeFileSync(join(root, 'pkgs/app/package.json'), '{"name":"app"}');
  const names = (text) => {
    writeFileSync(join(root, 'pnpm-workspace.yaml'), text);
    return discoverWorkspace(root).packages.map((p) => p.name);
  };
  for (const [text, want] of [
    ['packages:\n  - pkgs/*\n', ['app']],
    ['# note\r\npackages:\r\n  - pkgs/* # all\r\n\r\ncatalog:\r\n  a: 1\r\n', ['app']],
    ['onlyBuiltDependencies:\n- esbuild\npackages:\n  - pkgs/*\n', ['app']],
    ['packages: []\n', []],
  ]) assert.deepEqual(names(text), want, JSON.stringify(text));
  for (const [c, code] of [['\r', 'U+000D'], ['\u2028', 'U+2028'], ['\u2029', 'U+2029'], ['\u200b', 'U+200B'], ['\ufeff', 'U+FEFF']]) {
    assert.throws(() => names(`packages:\n# note${c}x\n  - pkgs/*\n`), (e) => e.message.startsWith('pnpm-workspace.yaml line 2:') && e.message.includes(code) && !e.message.includes(c), code);
  }
  for (const text of ['packages: # note\n  - pkgs/*\n', 'packages:\n- pkgs/*\n', 'packages: [pkgs/*]\n', '"packages":\n  - pkgs/*\n']) {
    assert.throws(() => names(text), /^Error: pnpm-workspace\.yaml line \d+: cannot read the packages/, JSON.stringify(text));
  }
  mkdirSync(join(root, 'pkgs/gone'));
  symlinkSync('nowhere.json', join(root, 'pkgs/gone/package.json'));
  assert.throws(() => names('packages:\n  - pkgs/*\n'), /pkgs\/gone\/package\.json is a link that leads nowhere/);
});
