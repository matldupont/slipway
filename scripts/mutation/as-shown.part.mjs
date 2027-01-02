// scripts/mutation.test.mjs, part: the files that decide what is judged and run are read as a pull request shows them
// (#695): the characters a list may hold, the attributes git gives a file, and package.json as the commit holds it.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { hiddenInDiff } from '../../ci/checks/lib/mutation-git.mjs';
import { runMutation } from '../../ci/mutation.mjs';
import { start, SWIFT, swift, excuse, VITEST } from './by-hand-project.mjs';
import { testFile } from './project.mjs';

const CONFIG = 'ci/tests-can-fail.yaml';
const keepOut = (path, note = '') => `# note${note}\nentries:\n  - package: app\n    keep-out: ${path}\n    reason: slow\n`;
// §5's next actions for these stops. `mend`: a line at the head that cannot be read, where the message names the line alone.
const ACTIONS = ['delete it', 'Mend it in a pull request with no new test, and merge that one first', 'type a plain space there', 'Save it as a regular file', 'Save the file itself there', 'Write `-linguist-generated` in its place', 'Take that attribute off this file', 'Take `linguist-generated` off this file', 'Take off the `.gitattributes` line that rewrites it'];
const stopped = (p, want, { mend = false } = {}) => {
  const { status, record } = p.run();
  assert.equal(status, 2, JSON.stringify(record));
  assert.match(record.stopped, want);
  assert.equal(ACTIONS.some((a) => record.stopped.includes(a)), !mend, `its next action: ${record.stopped}`);
  assert.doesNotMatch(record.stopped, /MT1/);
  assert.deepEqual([record.tests, record.notJudged], [[], []]);
};
// hiddenInDiff's answer; a git that warns or does not answer has its own next actions in §5.
const hidden = (...args) => {
  const why = hiddenInDiff(...args);
  if (why !== null) assert.match(why, /^(?!.*MT1).*(?:Correct what it warns about in |Make `git [^`]+` answer)/);
  return why;
};
// Puts first on PATH a git that answers about attributes only after 5 seconds, under git's own 30, so a shorter limit
// ends that call on a machine of any speed. Returns what takes it off again.
function slowGit(t) {
  const bin = realpathSync(mkdtempSync(join(tmpdir(), 'as-shown-')));
  const path = process.env.PATH;
  const off = () => {
    process.env.PATH = path;
    rmSync(bin, { recursive: true, force: true });
  };
  t.after(off);
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\ncase " $* " in *" check-attr "*) sleep 5 ;; esac\nexec '${real}' "$@"\n`, { mode: 0o755 });
  process.env.PATH = `${bin}:${path}`;
  return off;
}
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
  stopped(p, /^ci\/exceptions\.yaml: line 8: cannot read "other: x"$/, { mend: true });
  p.commit({ 'ci/exceptions.yaml': null, 'ci/tests-by-hand.yaml': `# note\0\nentries:\n${p.entries(VITEST, ['a'])}` });
  stopped(p, /^ci\/tests-by-hand\.yaml: line 1: .*U\+0000/);
});

test('exceptions on the base with a line that cannot be read stop the run, by the line\'s own number, the pull request that mends them too (#901)', (t) => {
  const p = start(t);
  const registry = excuse('tests-can-fail#mechanical')['ci/exceptions.yaml'];
  p.commit({ 'ci/exceptions.yaml': `\n\n\n${registry}    other: x\n` });
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ 'ci/exceptions.yaml': registry });
  const onBase = /^ci\/exceptions\.yaml: line 9: cannot read "other: x"\. That line is in the file on the default branch, .* Mend it in a pull request with no new test, and merge that one first: this step stops on it too\. If it is mended there already, merge the default branch into this one\.$/;
  stopped(p, onBase);
  assert.equal(p.step().status, 2, 'the pull request that only mends them is red');
  p.commit({ [VITEST]: testFile(['a']) });
  stopped(p, onBase);
  // Mended on the default branch, the older branch stops in the same words until it holds that merge.
  p.git(['checkout', '-q', 'main']);
  // A message of its own: git gives two equal commits of one second the same id, and the branch would hold the mend.
  p.commit({ 'ci/exceptions.yaml': registry }, 'the mend on main');
  p.git(['checkout', '-q', 'work']);
  stopped(p, onBase);
  p.git(['merge', '-q', '--no-edit', 'main']);
  const merged = p.run();
  assert.deepEqual([merged.status, merged.record.stopped, merged.record.tests.map((x) => x.state)], [0, null, ['judged']], 'the branch that holds the mend');
  // The line's own text is a project's, so it is escaped.
  p.git(['checkout', '-q', 'main']);
  p.commit({ 'ci/exceptions.yaml': `${registry}    other: \u001b[31m\n` });
  p.git(['checkout', '-q', '-B', 'work']);
  p.commit({ 'ci/exceptions.yaml': registry });
  stopped(p, /^ci\/exceptions\.yaml: line 6: cannot read "other: \\u001b\[31m"\. That line is in the file on the default branch/);
});

test('a pull request that changes only a readme ends before the install, after the files that decide what is judged are read (#901)', (t) => {
  const p = start(t);
  p.commit({ 'README.md': 'a\n' });
  const { record } = p.run();
  assert.deepEqual([record.stopped, record.runs, record.tests], [null, [], []]);
  const { status, out } = p.step();
  assert.equal(status, 0, out);
  assert.match(out, /No tests were added or changed\./);
  p.commit({ '.gitattributes': 'pkgs/app/package.json -diff\n' });
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ 'README.md': 'b\n' });
  stopped(p, /takes the diff of `pkgs\/app\/package\.json` away/);
});

test('git\'s calls about attributes that the run\'s own limit ends are the run out of time, not a stop (#901)', async (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']) });
  slowGit(t);
  // The clock passes the limit as the copy is written, the last thing said before those calls.
  const now = Date.now;
  let past = 0;
  t.mock.method(Date, 'now', () => now.call(Date) + past);
  const said = [];
  const record = await runMutation({
    root: p.root,
    limitSeconds: 600,
    say: (line) => {
      said.push(line);
      if (line.startsWith('copying ')) past = 600_000;
    },
  });
  t.mock.restoreAll();
  assert.deepEqual([record.outOfTime, record.stopped, record.tests], [true, null, []]);
  assert.ok(past && !said.some((line) => line.startsWith('installing ')), 'it ends in those calls, before the install');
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
  // On the base alone, saving the file in this pull request is not the way out: the message says what is.
  p.git(['branch', '-f', 'main', 'work']);
  unlinkSync(join(p.root, 'ci/exceptions.yaml'));
  p.commit(excuse('tests-can-fail#mechanical'));
  assert.equal(p.step().status, 2, 'the pull request that only mends it is red');
  stopped(p, /^ci\/exceptions\.yaml: it is not a plain file on the default branch.* in a pull request with no new test, and merge that one first: .* If it is mended there already, merge the default branch into this one\.$/);
});

test('the verdict run from a folder of the project warns of the same expired entry', (t) => {
  const p = start(t);
  p.commit({ 'ci/exceptions.yaml': excuse('tests-can-fail#mechanical')['ci/exceptions.yaml'].replace('2099', '2020') });
  const mt1 = fileURLToPath(new URL('../../ci/checks/meta/mt1-tests-can-fail.mjs', import.meta.url));
  const [root, folder] = ['.', 'pkgs/app'].map((at) => spawnSync(process.execPath, [mt1, '--run'], { cwd: join(p.root, at), encoding: 'utf8' }));
  assert.match(root.stdout, /excuse-expired/);
  assert.deepEqual([folder.status, folder.stdout], [root.status, root.stdout]);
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

test('an attribute that can keep a file out of a pull request\'s diff stops the run, and names the file', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), [CONFIG]: keepOut('src') });
  assert.deepEqual([p.run().record.stopped, p.run().record.notJudged.map((n) => n.why)], [null, ['kept-out']]);
  const diff = /takes the diff of `ci\/tests-can-fail\.yaml` away/;
  const generated = /marks `ci\/tests-can-fail\.yaml` as generated/;
  // Git prints these two values as its states, so the file's bytes are searched, a comment's too.
  const value = /^`ci\/\.gitattributes` holds `linguist-generated=(?:unset|unspecified)`, which git prints as it prints a state of that attribute/;
  for (const [files, want] of [
    [{ '.gitattributes': `${CONFIG} -diff\n` }, diff],
    [{ '.gitattributes': '', 'ci/.gitattributes': 'tests-can-fail.yaml binary\n' }, diff],
    [{ 'ci/.gitattributes': '*.yaml linguist-generated\n' }, generated],
    [{ 'ci/.gitattributes': '*.yaml linguist-generated=true\n' }, generated],
    [{ 'ci/.gitattributes': '*.yaml linguist-generated=unset\n' }, value],
    [{ 'ci/.gitattributes': '[attr]made -text linguist-generated=unspecified\r\n*.yaml made\r\n' }, value],
    [{ 'ci/.gitattributes': '# linguist-generated=unset\n' }, value],
    [{ 'ci/.gitattributes': '"*.yaml"linguist-generated=unset\n' }, value],
  ]) {
    p.commit(files);
    stopped(p, want);
  }
  for (const line of ['*.yaml diff\n', '*.yaml diff=yaml\n', '*.yaml -linguist-generated\n', '# linguist-generated\n*.yaml linguist-generated=false\n', 'other.yaml -diff\n']) {
    p.commit({ 'ci/.gitattributes': line });
    assert.equal(p.run().record.stopped, null, line);
  }
  // A file the pull request deletes, or never had.
  for (const path of [CONFIG, 'ci/exceptions.yaml']) {
    p.commit({ [CONFIG]: null, 'ci/.gitattributes': null, '.gitattributes': `${path} -diff\n` });
    stopped(p, new RegExp(`takes the diff of \`${path}\` away`));
  }
});

test('a .gitattributes that is not a plain file stops the run', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), 'docs/a.md': 'a\n' });
  symlinkSync('a.md', join(p.root, 'docs/.gitattributes'));
  p.git(['add', '-A']);
  p.git(['commit', '-qm', 'link']);
  stopped(p, /^`docs\/\.gitattributes` is not a plain file in this commit/);
});

test('the workspace file and each package.json are held to the same attributes, and each link on the way to one', (t) => {
  const p = start(t);
  p.commit({ [VITEST]: testFile(['a']), [CONFIG]: keepOut('src'), 'libs/b/package.json': '{"name":"b"}' });
  symlinkSync('../libs/b', join(p.root, 'libs/link'));
  symlinkSync('../libs/link', join(p.root, 'pkgs/b'));
  p.git(['add', '-A']);
  p.git(['commit', '-qm', 'link']);
  assert.equal(p.run().record.stopped, null);
  for (const path of ['pnpm-workspace.yaml', 'package.json', 'pkgs/app/package.json', 'libs/b/package.json', 'pkgs/b', 'libs/link']) {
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
  assert.equal(hidden(p.root, 'HEAD', dir, [CONFIG]), null);
  const off = slowGit(t);
  assert.match(hidden(p.root, 'HEAD', dir, [CONFIG], 1), /^git did not say .*: "no answer in time"/);
  off();
  assert.match(hidden(p.root, 'no-such-commit', dir, [CONFIG]), /^git did not say/);
  assert.match(hidden(p.root, 'HEAD', join(dir, 'missing'), [CONFIG]), /^git did not say/);
  // Git leaves out a line too long for it, with a warning that names no file: the message does. A folder none of the
  // files is in is not named, and a folder's file is named before those of the folders in it.
  const long = `${CONFIG} -diff ${'x'.repeat(2100)}\n`;
  p.commit({ '.gitattributes': '* text\n', 'a/.gitattributes': long, 'ci/.gitattributes': long });
  assert.match(hidden(p.root, 'HEAD', dir, [CONFIG]), /^git did not say .*overly long attributes line 1"\. Correct what it warns about in `ci\/\.gitattributes`, then/);
  p.commit({ '.gitattributes': long, 'ci/.gitattributes': null, '+x/.gitattributes': '* text\n' });
  assert.match(hidden(p.root, 'HEAD', dir, [CONFIG, '+x/package.json']), /Correct what it warns about in `\.gitattributes`, then/);
  p.commit({ '.gitattributes': null });
  assert.equal(hidden(p.root, 'HEAD', dir, [CONFIG]), null);
  p.write({ '.git/info/attributes': long });
  assert.match(hidden(p.root, 'HEAD', dir, [CONFIG]), /^git did not say .* in the attributes set on this machine/);
});

test('what git says is quoted and shortened, and the command named is the one that failed', (t) => {
  const p = start(t);
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'as-shown-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  p.commit({ [CONFIG]: keepOut('src'), 'ci/.gitattributes': `*.md all".judged^${'y'.repeat(300)}\n` });
  const said = /^git did not say how [^"]*: "([^"]*)"\. Correct what it warns about in `ci\/\.gitattributes`, then/.exec(hidden(p.root, 'HEAD', dir, [CONFIG]))?.[1];
  assert.ok(said?.startsWith("all'.judged^yyy") && said.length <= 200, said);
  const blob = p.git(['rev-parse', 'HEAD:ci/.gitattributes']).trim();
  rmSync(join(p.root, '.git/objects', blob.slice(0, 2), blob.slice(2)), { force: true });
  assert.match(hidden(p.root, 'HEAD', dir, [CONFIG]), /: "[^"]*[a-z][^"]*"\. Make `git cat-file` answer, then/);
});

test('git\'s calls about attributes share one limit, and running out of it is a reason to stop', (t) => {
  const p = start(t);
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'as-shown-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  p.commit({ [CONFIG]: keepOut('src'), ...Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`docs/${i}/.gitattributes`, '* text\n'])) });
  // Each call alone takes a small part of the limit; the 400 of them take more than all of it.
  assert.match(hidden(p.root, 'HEAD', dir, [CONFIG], 150), /: "no answer in time"\. Make `git [a-z-]+` answer, then/);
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
