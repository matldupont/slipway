// scripts/mutation.test.mjs, part: the files that decide what is judged and run are read as a pull request shows them
// (#695): the characters a list may hold, the attributes git gives a file, and package.json as the commit holds it.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { hiddenInDiff } from '../../ci/checks/lib/mutation-git.mjs';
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

test('an entry of the by-hand record that only loses such a character is not one the pull request adds', (t) => {
  for (const hide of [(s) => s.replace(/$/gm, (_, at) => (at && s[at - 1] !== '\n' ? '\u00a0' : '')), (s) => s.replace('returned 0', 'returned\u200b 0')]) {
    const p = start(t);
    p.commit({ [SWIFT]: swift('a') });
    const entries = p.entries(SWIFT, ['a']);
    assert.notEqual(hide(entries), entries);
    p.prove(hide(entries));
    p.commit({ [SWIFT]: null });
    p.git(['branch', '-f', 'main', 'work']);
    p.commit({ [SWIFT]: swift('a') });
    p.prove(entries);
    const { record } = p.run();
    assert.deepEqual([record.stopped, record.byHand, record.notJudged.map((n) => n.why), record.handUnused], [null, [], ['other-runner'], []]);
  }
});

test('an attribute that can keep a list out of a pull request\'s diff stops the run, and names the file and the attribute', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), [CONFIG]: keepOut('src') });
  assert.deepEqual([p.run().record.stopped, p.run().record.notJudged.map((n) => n.why)], [null, ['kept-out']]);
  for (const [files, attr, value] of [
    [{ '.gitattributes': `${CONFIG} -diff\n` }, 'diff', 'unset'],
    [{ '.gitattributes': '', 'ci/.gitattributes': 'tests-can-fail.yaml binary\n' }, 'diff', 'unset'],
    [{ 'ci/.gitattributes': '*.yaml diff=upper\n' }, 'diff', 'upper'],
    [{ 'ci/.gitattributes': '*.yaml linguist-generated\n' }, 'linguist-generated', 'set'],
    [{ 'ci/.gitattributes': '*.yaml linguist-generated=true\n' }, 'linguist-generated', 'true'],
  ]) {
    p.commit(files);
    stopped(p, new RegExp(`\`ci/tests-can-fail\\.yaml\` the attribute \`${attr}\` with the value \`${value}\``));
  }
  for (const line of ['*.yaml diff\n', '*.yaml -linguist-generated\n', '*.yaml linguist-generated=false\n', 'other.yaml -diff\n']) {
    p.commit({ 'ci/.gitattributes': line });
    assert.equal(p.run().record.stopped, null, line);
  }
});

test('the exceptions and the by-hand record are held to the same attributes, as the commit has them', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a'), 'ci/.gitattributes': 'tests-by-hand.yaml -diff\n' });
  p.prove(p.entries(SWIFT, ['a']));
  stopped(p, /`ci\/tests-by-hand\.yaml` the attribute `diff`/);
  p.write({ 'ci/.gitattributes': '' });
  stopped(p, /`ci\/tests-by-hand\.yaml` the attribute `diff`/);
  p.commit({ ...excuse('tests-can-fail#mechanical'), 'ci/.gitattributes': 'exceptions.yaml -diff\n' });
  stopped(p, /`ci\/exceptions\.yaml` the attribute `diff`/);
});

test('an attribute git does not answer for, or not in time, is a reason to stop', (t) => {
  const p = start(t);
  p.commit({ [CONFIG]: keepOut('src') });
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'as-shown-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(hiddenInDiff(p.root, 'HEAD', dir, [CONFIG]), null);
  assert.equal(hiddenInDiff(p.root, 'HEAD', dir, []), null);
  assert.match(hiddenInDiff(p.root, 'HEAD', dir, [CONFIG], 1), /^git did not say how a pull request shows `ci\/tests-can-fail\.yaml`/);
  assert.match(hiddenInDiff(p.root, 'no-such-commit', dir, [CONFIG]), /^git did not say/);
  assert.match(hiddenInDiff(p.root, 'HEAD', join(dir, 'missing'), [CONFIG]), /^git did not say/);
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
  mkdirSync(join(p.root, 'pkgs/other'));
  symlinkSync('../app/package.json', join(p.root, 'pkgs/other/package.json'));
  p.git(['add', '-A']);
  p.git(['commit', '-qm', 'link']);
  stopped(p, /^`pkgs\/other\/package\.json` is not a plain file in this commit/);
});
