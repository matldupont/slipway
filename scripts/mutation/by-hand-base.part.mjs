// scripts/mutation.test.mjs, part: which entries of ci/tests-by-hand.yaml a pull request adds (#817, #826) — an entry
// counts only in the pull request that adds it, compared with the record on the base, and which records stop the run.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { changedFiles } from '../../ci/checks/lib/mutation-git.mjs';
import { handProofs } from '../../ci/checks/lib/tests-by-hand.mjs';
import { excuse, start, SWIFT, swift, VITEST } from './by-hand-project.mjs';
import { testFile } from './project.mjs';

test('a record the base tracks and git cannot show stops the run: it is never taken for no record', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a') });
  p.prove(p.entries(SWIFT, ['a']));
  p.commit({ [SWIFT]: null });
  p.git(['branch', '-f', 'main', 'work']);
  const blob = p.git(['rev-parse', 'HEAD:ci/tests-by-hand.yaml']).trim();
  p.commit({ [SWIFT]: swift('a'), 'ci/tests-by-hand.yaml': `# a comment\n${p.read('ci/tests-by-hand.yaml')}` });
  assert.equal(p.step().status, 1, 'the old entry proves nothing');
  rmSync(join(p.root, '.git/objects', blob.slice(0, 2), blob.slice(2)), { force: true });
  assert.equal(p.step().status, 2);
});

test('when the record on the base is a link, none of the entries of the pull request that replaces it counts', (t) => {
  const p = start(t);
  p.commit({ 'ci/tests-by-hand.yaml': '' });
  rmSync(join(p.root, 'ci/tests-by-hand.yaml'));
  symlinkSync('elsewhere.yaml', join(p.root, 'ci/tests-by-hand.yaml'));
  p.git(['add', '-A']);
  p.git(['commit', '-qm', 'link']);
  p.git(['branch', '-f', 'main', 'work']);
  unlinkSync(join(p.root, 'ci/tests-by-hand.yaml'));
  p.commit({ [SWIFT]: swift('a') });
  p.prove(p.entries(SWIFT, ['a']));
  const { record } = p.run();
  assert.deepEqual([record.byHand, record.notJudged.map((n) => n.why), record.handUnused.map((u) => u.why)], [[], ['other-runner'], ['base-unreadable']]);
  const { status, out } = p.step();
  assert.deepEqual([status, out.includes("No entry in `ci/tests-by-hand.yaml` counts here, since the default branch's copy cannot be read.")], [1, true], out);
  p.commit({ 'ci/tests-by-hand.yaml': '# no entry\n' });
  assert.deepEqual(p.run().record.handUnused, [], 'a head with no entry has nothing to say');
});

test('each fault in the record on the base is one warning, and none of the entries of the pull request that mends it counts', (t) => {
  for (const fault of [(s) => s.replace('- file:', '- fil:'), (s) => s.replace(/output: .*/, 'output:'), (s) => s.replace('2026-12-22', '2026-02-30')]) {
    const p = start(t);
    p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${fault(p.entries('ios/x.swift', ['x'], 'abc'))}` });
    p.git(['branch', '-f', 'main', 'work']);
    p.commit({ [SWIFT]: swift('a') });
    p.prove(p.entries(SWIFT, ['a']));
    const { record } = p.run();
    assert.deepEqual([record.byHand, record.notJudged.map((n) => n.why), record.handUnused.map((u) => u.why)], [[], ['other-runner'], ['base-unreadable']], String(fault));
  }
});

test('a record git holds as an executable file is read, at the head and on the base', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a') });
  p.prove(p.entries(SWIFT, ['a']));
  p.git(['update-index', '--chmod=+x', 'ci/tests-by-hand.yaml']);
  p.git(['commit', '-qm', 'mode']);
  chmodSync(join(p.root, 'ci/tests-by-hand.yaml'), 0o755);
  assert.equal(p.step().status, 0);
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: `${swift('a')}\n` });
  p.commit({ 'ci/tests-by-hand.yaml': p.read('ci/tests-by-hand.yaml') + p.entries(SWIFT, ['a']) });
  assert.equal(p.step().status, 0);
});

test('a link beside a plain file whose path decodes to the same text is not read as that file', (t) => {
  const p = start(t);
  const base = p.git(['rev-parse', 'HEAD']).trim();
  const id = (text) => spawnSync('git', ['-C', p.root, 'hash-object', '-w', '--stdin'], { input: text, encoding: 'utf8' }).stdout.trim();
  const [plain, link] = [id('@Test func a() {}\n'), id('@Test func viaLink() {}')];
  // Written to the index alone: some disks refuse these names.
  const at = (mode, blob, byte) => Buffer.concat([Buffer.from(`${mode} ${blob}\tios/`), Buffer.from([byte]), Buffer.from('Tests.swift\0')]);
  spawnSync('git', ['-C', p.root, 'update-index', '-z', '--add', '--index-info'], { input: Buffer.concat([at('100644', plain, 0xfe), at('120000', link, 0xff)]) });
  const file = 'ios/\ufffdTests.swift';
  const record = `entries:\n${p.entries(file, ['a'], plain)}${p.entries(file, ['viaLink'], link)}`;
  p.git(['update-index', '--add', '--cacheinfo', `100644,${id(record)},ci/tests-by-hand.yaml`]);
  p.git(['commit', '-qm', 'two paths']);
  const run = { base, head: p.git(['rev-parse', 'HEAD']).trim(), notJudged: [], byHand: [], handUnused: [] };
  const proofs = handProofs({ top: p.root, record: run, mechanicalWhy: null });
  for (const change of changedFiles(p.root, run.base, run.head).tests) proofs.test(change);
  assert.deepEqual([run.byHand.map((h) => h.name), run.notJudged.map((n) => n.why)], [['a'], ['record-no-test']]);
});

test('a record that is a link or a folder in the commit stops the run, and says to save it as a file', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a'), 'ci/tests-by-hand.yaml/x': 'x\n' });
  const stops = () => {
    const { status, out } = p.step();
    assert.deepEqual([status, out.includes('`ci/tests-by-hand.yaml` is not a plain file in this commit, so no proof can be read. Save it as a regular file and commit it.')], [2, true], out);
  };
  stops();
  rmSync(join(p.root, 'ci/tests-by-hand.yaml'), { recursive: true });
  symlinkSync('elsewhere.yaml', join(p.root, 'ci/tests-by-hand.yaml'));
  p.git(['add', '-A']);
  p.git(['commit', '-qm', 'link']);
  stops();
});

test('an entry counts only in the pull request that adds it: a proven test taken out and put back beside changed code needs a new one', (t) => {
  const p = start(t);
  const land = () => p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: swift('a') });
  p.prove(p.entries(SWIFT, ['a']));
  assert.equal(p.step().status, 0, 'the pull request that adds the record');
  land();
  p.commit({ [SWIFT]: null });
  assert.equal(p.step().status, 0, 'the pull request that takes the test out');
  land();
  p.commit({ [SWIFT]: swift('a'), 'ios/App/Cart.swift': 'let total = 0\n' });
  const { record } = p.run();
  assert.deepEqual([record.byHand, record.notJudged.map((n) => n.why), record.handUnused], [[], ['other-runner'], []]);
  assert.equal(p.step().status, 1, 'the pull request that puts it back');
  // A second entry for the same test, seen to fail again on another day, is one this pull request adds.
  const old = p.read('ci/tests-by-hand.yaml');
  p.commit({ 'ci/tests-by-hand.yaml': old + p.entries(SWIFT, ['a']).replace('2026-12-22', '2026-12-29') });
  assert.equal(p.step().status, 0);
});

test('a file put back at an earlier proven version needs a new entry, and an old entry is left alone', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a') });
  p.prove(p.entries(SWIFT, ['a']));
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: swift('a', 'b') });
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: swift('a') });
  const { record } = p.run();
  assert.deepEqual([record.byHand, record.handUnused], [[], []]);
  assert.equal(p.step().status, 1);
});

test('entries equal to ones on the base are counted: one more than the base holds adds one, and new quotes or a new place add none', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a', 'a') });
  const both = p.entries(SWIFT, ['a', 'a']);
  p.commit({ [SWIFT]: swift('a') });
  p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${both}` });
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: swift('a', 'a') });
  p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${both.replaceAll('broke: Cart.total returned 0', 'broke: "Cart.total returned 0"')}` });
  assert.deepEqual(p.run().record.byHand, [], 'only the quotes changed');
  p.commit({ 'ci/tests-by-hand.yaml': `# moved down\nentries:\n${p.entries('ios/x.swift', ['x'], 'abc')}${both}` });
  assert.deepEqual(p.run().record.byHand, [], 'an entry that only moved to another line');
  p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${both}${p.entries(SWIFT, ['a'])}` });
  assert.deepEqual(p.run().record.notJudged.map((n) => n.why), ['not-proven'], 'two on the base and three at the head add one');
});

test('when the record on the base cannot be read, the pull request that mends it is not stopped and none of its entries counts', (t) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift('a') });
  const good = p.entries(SWIFT, ['a']);
  const gone = p.entries('ios/x.swift', ['gone'], 'abc');
  // The mistyped line folds the entry under it into the good one above, so mending it changes how the good one reads.
  p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${good}${gone.replace('- file:', '- fil:')}` });
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: null });
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: swift('a') });
  p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${good}${gone}` });
  assert.deepEqual([p.run().record.byHand, p.step().status], [[], 1], 'the old entry above the mended line');
  const again = p.entries(SWIFT, ['a']).replace('2026-12-22', '2026-12-29');
  p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${good}${gone}${again}` });
  assert.deepEqual([p.run().record.byHand, p.step().status], [[], 1], 'a new entry in the same pull request');
  // The mend lands alone; the next pull request adds the proof.
  p.git(['checkout', '-q', 'main']);
  p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${good}${gone}` });
  p.git(['checkout', '-q', '-B', 'work']);
  p.commit({ [SWIFT]: swift('a') });
  p.commit({ 'ci/tests-by-hand.yaml': `entries:\n${good}${gone}${again}` });
  assert.equal(p.step().status, 0, 'the next pull request');
});

// The characters are written as escapes: none shows in an editor.
test('a spent mechanical entry on the base stays spent when the pull request takes a blank off its line', (t) => {
  for (const c of ['\u00a0', '\u00a0# note', '\u000b# note', '\u000c# note', '\ufeff# note']) {
    const p = start(t);
    const registry = excuse('tests-can-fail#mechanical')['ci/exceptions.yaml'];
    p.commit({ 'ci/exceptions.yaml': registry.replace('mechanical', `mechanical${c}`) });
    p.git(['branch', '-f', 'main', 'work']);
    p.commit({ 'ci/exceptions.yaml': registry, [VITEST]: testFile(['a']) });
    const { record } = p.run();
    assert.deepEqual([record.stopped, record.mechanical, record.mechanicalSpent], [null, false, true], JSON.stringify(c));
  }
});

test('exceptions whose first line starts with a blank on the base are read, and the pull request that cleans them is judged', (t) => {
  for (const lead of ['\ufeff', '\u00a0', '  ']) {
    const p = start(t);
    const registry = excuse('tests-can-fail#mechanical')['ci/exceptions.yaml'];
    p.commit({ 'ci/exceptions.yaml': `${lead}${registry}` });
    p.git(['branch', '-f', 'main', 'work']);
    p.commit({ 'ci/exceptions.yaml': registry, [VITEST]: testFile(['a']) });
    const { record } = p.run();
    assert.deepEqual([record.stopped, record.mechanical, record.mechanicalSpent, record.tests.length], [null, false, true, 1], JSON.stringify(lead));
  }
});

// The base's entry for test `a` as `old` writes it, for the file's present version or an older one; the pull request
// writes it as it should be, and brings back the file with its tests.
const cleaned = (t, tests, old, blob = undefined) => {
  const p = start(t);
  p.commit({ [SWIFT]: swift(...tests) });
  const entry = p.entries(SWIFT, ['a']);
  p.prove((blob ? p.entries(SWIFT, ['a'], blob) : entry).replace('returned 0', old));
  p.commit({ [SWIFT]: null });
  p.git(['branch', '-f', 'main', 'work']);
  p.commit({ [SWIFT]: swift(...tests) });
  p.prove(entry);
  const { record } = p.run();
  assert.deepEqual([record.stopped, record.handUnused], [null, []]);
  return record.notJudged.map((n) => [n.name, n.why]);
};

test('an old entry the pull request cleans leaves the second test of its file owed a proof', (t) => {
  for (const blob of [undefined, 'a'.repeat(40)]) assert.deepEqual(cleaned(t, ['a', 'b'], 'returned\u200b 0', blob), [['b', 'not-proven']]);
});

test('an old entry that only loses a blank at the end of a field is not one the pull request adds', (t) => {
  assert.deepEqual(cleaned(t, ['a'], 'returned 0\u00a0'), [[null, 'other-runner']]);
});
