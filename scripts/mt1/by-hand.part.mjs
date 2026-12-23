// scripts/mt1.test.mjs, part: what the verdict says about tests proven by hand (#817): the words of a record print
// escaped and cut, and each entry that proved nothing has its own warning.

import assert from 'node:assert/strict';
import test from 'node:test';
import { RECORD_WHY, UNREADABLE_FIX } from '../../ci/checks/lib/mt1-messages.mjs';
import { rawCharacters } from '../../ci/checks/lib/raw-output.mjs';
import { entry, judge, rec } from './records.mjs';

const FILE = 'ios/AppTests/FooTests.swift';

test('what was broken and the failing line print escaped, each cut at 200 characters', () => {
  const v = judge(rec({ changedTestFiles: [FILE], byHand: [{ file: FILE, name: 'a', date: '2026-11-03', broke: `\u001b[31m${'x'.repeat(300)}`, output: '\u202eabc' }] }));
  const line = v.notes.find((n) => n.startsWith('Proven by hand'));
  assert.equal(v.exit, 0);
  assert.equal(rawCharacters(line), null);
  assert.ok(line.includes('\\u001b[31m') && line.includes('\\u202eabc'), line);
  assert.ok(line.includes(`${'x'.repeat(194)}…;`) && !line.includes('x'.repeat(195)), line);
});

test('each kind of entry that proved nothing is a warning that names the file and never changes the exit', () => {
  const kinds = ['other-version', 'no-such-test', 'not-needed', 'not-changed'];
  const v = judge(rec({ handUnused: kinds.map((why) => ({ file: FILE, why, detail: 'd' })) }));
  assert.equal(v.exit, 0);
  assert.deepEqual(v.warned, kinds.map((why) => `ci/tests-by-hand.yaml:${FILE}#${why}`));
  assert.equal(new Set(v.warnings.map((w) => w.detail + w.fix)).size, kinds.length);
  const more = judge(rec({ handUnused: [{ file: FILE, why: 'other-version', detail: null }, { file: FILE, why: 'not-needed', detail: 'not-swift' }] }));
  assert.equal(new Set([...v.warnings, ...more.warnings].map((w) => w.detail + w.fix)).size, kinds.length + 2);
  for (const w of [...v.warnings, ...more.warnings]) assert.ok(w.detail.includes(`\`${FILE}\``) && w.detail.length <= 160 && w.fix.length <= 160, w.detail);
});

// F-13 §5's table: how each kind's fix starts.
const TABLE = {
  character: 'Remove that character from the file, ',
  comment: 'Move the comment or web address away from `Test`, `objc` or `func`, ',
  attribute: 'Write `@Test`, `@Testing.Test` or `@objc` with nothing between its parts, ',
  between: 'Move the part it cannot read to a constant outside the `@Test`, take a mention of `@Test` out, ',
  function: 'Name a test in letters, digits and `_`, start no helper with `test`, reword a comment, ',
  objc: "Write `@objc` with no brackets, and start a test's own name with `test`, ",
};

test('a record for a file the step cannot read is a finding with the line, the reason and the fix its kind has in the table', () => {
  assert.deepEqual(Object.keys(UNREADABLE_FIX), Object.keys(TABLE));
  for (const [kind, starts] of Object.entries(TABLE)) {
    const v = judge(rec({ changedTestFiles: [FILE], notJudged: [{ file: FILE, name: null, why: 'record-unreadable', detail: { line: 12, reason: `r\u001b${'x'.repeat(200)}`, kind } }] }));
    assert.deepEqual([v.exit, v.ids], [1, [`${FILE}#record-unreadable`]], kind);
    const [{ detail, fix }] = v.findings;
    assert.equal(fix, `${starts}or excuse the file in \`ci/exceptions.yaml\` with a date.`);
    assert.ok(fix.length <= 160, `${kind}: ${fix.length}`);
    assert.ok(detail.startsWith(`\`${FILE}\` has a record in \`ci/tests-by-hand.yaml\`, and this step cannot read the file: line 12, r\\u001bxxx`), detail);
    assert.equal(detail.length - FILE.length, 160, 'the line and the reason take 79 characters at most, counted after the escape');
  }
});

test('what a record fails for is its own finding and never nothing-judged, whatever entry there is', () => {
  for (const why of RECORD_WHY) {
    const n = { file: FILE, name: why === 'not-proven' ? 'a' : null, why, detail: why === 'record-unreadable' ? { line: 1, reason: 'r', kind: 'objc' } : null };
    const v = judge(rec({ changedTestFiles: [FILE], notJudged: [n] }), { registry: [entry('tests-can-fail#other-runner')] });
    assert.deepEqual(v.ids, [`${FILE}#${why}${n.name ? '/a' : ''}`]);
    assert.ok(v.findings[0].fix.length <= 160, v.findings[0].fix);
    if (why === 'record-no-test') assert.equal(v.findings[0].fix, 'Remove its entries, and excuse the file in `ci/exceptions.yaml` with a date if it holds no test.');
  }
});

test('a base record that cannot be read is one warning, with where to mend it', () => {
  const v = judge(rec({ handUnused: [{ file: 'ci/tests-by-hand.yaml', why: 'base-unreadable', detail: null }] }));
  assert.deepEqual([v.exit, v.warned], [0, ['ci/tests-by-hand.yaml#base-unreadable']]);
  assert.equal(v.warnings[0].fix, 'Fix that copy in a pull request of its own, with no new proof in it, if it is not fixed yet, then merge the default branch into this one.');
  assert.ok(v.warnings[0].fix.length <= 160 && v.warnings[0].detail.length <= 160);
});
