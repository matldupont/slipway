// scripts/mt1.test.mjs, part: what the verdict says about tests proven by hand (#817): the words of a record print
// escaped and cut, and each entry that proved nothing has its own warning.

import assert from 'node:assert/strict';
import test from 'node:test';
import { rawCharacters } from '../../ci/checks/lib/raw-output.mjs';
import { judge, rec } from './records.mjs';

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
  const kinds = ['other-version', 'no-test', 'unreadable', 'unreadable-func', 'no-such-test', 'not-needed', 'not-changed'];
  const v = judge(rec({ handUnused: kinds.map((why) => ({ file: FILE, why, detail: 'd' })) }));
  assert.equal(v.exit, 0);
  assert.deepEqual(v.warned, kinds.map((why) => `ci/tests-by-hand.yaml:${FILE}#${why}`));
  assert.equal(new Set(v.warnings.map((w) => w.detail + w.fix)).size, kinds.length);
  const more = judge(rec({ handUnused: [{ file: FILE, why: 'other-version', detail: null }, { file: FILE, why: 'not-needed', detail: 'not-swift' }] }));
  assert.equal(new Set([...v.warnings, ...more.warnings].map((w) => w.detail + w.fix)).size, kinds.length + 2);
  for (const w of [...v.warnings, ...more.warnings]) assert.ok(w.detail.includes(`\`${FILE}\``) && w.detail.length <= 160 && w.fix.length <= 160, w.detail);
});
