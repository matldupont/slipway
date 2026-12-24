#!/usr/bin/env node
// The one reading of a milestone's Contents (ci/checks/lib/milestones.mjs): contents(), owing() and marker(), which
// status, MS1, F1 and the work-order page share. One case per Acceptance block of dev/features/deferred-checks.md
// (F-09) that names this file, and the lines a person nearly writes right. excerpt() is tested here too, since it
// moved to the lib for them. Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { contents, marker, moved, owing, readMilestoneModel, readMilestones, started } from '../ci/checks/lib/milestones.mjs';
import { nextFormBreaks } from '../ci/checks/lib/next-form.mjs';
import { readDeadlines, readRisks } from '../ci/checks/lib/risks.mjs';
import { excerpt } from '../ci/checks/lib/report.mjs';
import { flat } from './lib/report-form.mjs';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL13 = 'https://github.com/o/r/issues/13#issuecomment-123';
const ITEM = '2. A client books a walk (F-02) · #13';
const doc = (...lines) => `# M2\n\n## Contents\n\n1. A walker sees tomorrow's walks (F-01) · #12\n${lines.join('\n')}\n\n## No-gos\n\n- Payments\n`;
const item = (...lines) => contents(doc(ITEM, ...lines))[1];
const kinds = (i) => i.checks.map((c) => c.kind);

test('an item with an Owed: line and a Ran: line keeps its text, its marker and started(); checks holds both', () => {
  const i = item('   Owed: staging journey "book and cancel a walk" — staging', `   Ran: staging journey "see tomorrow's walks" — staging 2026-10-02 pass ${URL13}`);
  assert.equal(i.text, 'A client books a walk (F-02) · #13');
  assert.equal(started(i.text), true);
  assert.equal(i.checks.length, 2);
  assert.deepEqual(marker(i.text), { repo: null, issue: 13, before: 'A client books a walk (F-02)' });
  assert.deepEqual(i.checks[0], { kind: 'owed', check: 'staging journey "book and cancel a walk"', env: 'staging', date: null, result: null, url: null, bug: null, line: 'Owed: staging journey "book and cancel a walk" — staging' });
  assert.deepEqual({ ...i.checks[1], line: undefined }, { kind: 'ran', check: 'staging journey "see tomorrow\'s walks"', env: 'staging', date: '2026-10-02', result: 'pass', url: URL13, bug: null, line: undefined });
  assert.deepEqual(owing(i), [i.checks[0]]);
});

// #241: the split writes the item's `Owed:` line, and /work-ticket's last step reads the item for one. This is the
// reading both rest on: 1 item with the line, 1 without.
test('an item whose split wrote its Owed: line owes 1 check, naming the whole plan; the item beside it, with no line, has none to read', () => {
  const [bare, split] = contents(doc(ITEM, '   Owed: docs/qa/booking.md — staging'));
  assert.equal(marker(bare.text).issue, 12);
  assert.deepEqual(bare.checks, [], 'an item with no Owed: or Ran: line has no check on record');
  assert.deepEqual(owing(bare), []);
  assert.equal(marker(split.text).issue, 13);
  assert.deepEqual(owing(split).map((c) => [c.kind, c.check, c.env]), [['owed', 'docs/qa/booking.md', 'staging']]);
});

// #282 (D-038): a journey that cannot run where its plan's check runs, and was not run in the PR that added it or
// leaves a plan that already owes, gets its own plan and its own `Owed:` line.
// The reader takes that line as it is: the environment is whatever follows the last dash, `local` included.
test('a plan of its own for another environment owes beside the staging plan: 2 checks, each with its environment', () => {
  const i = item('   Owed: docs/qa/booking.md — staging', '   Owed: docs/qa/booking-local.md — local');
  assert.deepEqual(owing(i).map((c) => [c.kind, c.check, c.env]), [['owed', 'docs/qa/booking.md', 'staging'], ['owed', 'docs/qa/booking-local.md', 'local']]);
});

test('a bulleted lower-case line, an Owed: with no environment and a Ran: on a day that does not exist are unreadable, and owed', () => {
  const i = item('   - owed: x', '   Owed: x', `   Ran: x — staging 2026-02-30 pass ${URL13}`);
  assert.deepEqual(kinds(i), ['unreadable', 'unreadable', 'unreadable']);
  assert.deepEqual(i.checks.map((c) => c.line), ['- owed: x', 'Owed: x', `Ran: x — staging 2026-02-30 pass ${URL13}`]);
  assert.equal(owing(i).length, 3);
  assert.equal(i.text, 'A client books a walk (F-02) · #13');
  assert.equal(started(i.text), true);
});

test('every other way of nearly writing a check line is unreadable, never the item\'s text and never dropped', () => {
  const near = [
    '   owed: x — staging',
    '   OWED: x — staging',
    '   * Ran: x — staging 2026-10-02 pass ' + URL13,
    '   Owed:x — staging',
    '   Owed: x - staging',
    '   Owed:  — staging',
    `   Ran: x — staging 2026-10-02 passed ${URL13}`,
    `   Ran: x — staging 02/10/2026 pass ${URL13}`,
    '   Ran: x — staging 2026-10-02 pass',
    `   Ran: x 2026-10-02 pass ${URL13}`,
    '   Ran: x — staging 2026-10-02 pass https://github.com/o/r/issues/99#issuecomment-123',
    '   Ran: x — staging 2026-10-02 pass https://github.com/o/r/pull/13#issuecomment-123',
    '   Ran: x — staging 2026-10-02 pass http://github.com/o/r/issues/13#issuecomment-123',
    '   Ran: x — staging 2026-10-02 pass https://github.com.evil.example/o/r/issues/13#issuecomment-123',
    '   Ran: x — staging 2026-10-02 pass https://github.com/o/r/issues/13',
    `   Ran: x — staging 2026-10-02 pass ${URL13} · bug 21`,
    `   Ran: x — staging 2026-10-02 pass ${URL13} and more`,
    `   Ran: x — staging 2026-10-02 fail ${URL13} · bug #0`,
    '   - [ ] Owed: x — staging',
    '   - [x] Ran: x — staging',
    '   + Owed: x — staging',
    '   **Owed:** x — staging',
    '   **Owed**: x — staging',
    '   _ran:_ x',
    '   `Owed:` x — staging',
    '   \u200bOwed: x — staging',
    '   \u202eOwed: x — staging',
  ];
  for (const line of near) {
    const i = item(line);
    assert.deepEqual(kinds(i), ['unreadable'], line);
    assert.equal(i.checks[0].line, line.trim());
    assert.equal(started(i.text), true, line);
    assert.equal(i.text, 'A client books a walk (F-02) · #13', line);
    assert.equal(owing(i).length, 1, line);
  }
});

test('a check line hidden behind a joiner, a variation selector or a long run of invisible characters is still a check line', () => {
  for (const hidden of ['\u200d', '\ufe0f', '\ufe0e', '\u200b'.repeat(600), `${'\u200d\u2060'.repeat(400)} `]) {
    const i = item(`   ${hidden}Owed: x — staging`);
    assert.deepEqual(kinds(i), ['unreadable'], `U+${hidden.codePointAt(0).toString(16)} × ${hidden.length}`);
    assert.equal(i.text, 'A client books a walk (F-02) · #13');
    assert.equal(owing(i).length, 1);
  }
  assert.equal(contents(doc('2. A walker 👩‍💻 books ❤️ a walk (F-02) · #13'))[1].text, 'A walker 👩‍💻 books ❤️ a walk (F-02) · #13', 'item text keeps its emoji');
});

// Status enters every session through the hook, and a milestone doc is text a pull request can carry.
test('status prints no project text from a check line: only the item, its issue, a count, a validated date and the file', () => {
  const status = (root) => spawnSync(process.execPath, [join(SRC, 'ci', 'status.mjs'), root], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-03-10', CHECK_NOW: '', TZ: 'UTC' } });
  const fixture = join(SRC, 'ci', 'fixtures', 'status', 'build-loop-owed-unreadable');
  const md = readFileSync(join(fixture, 'docs', 'milestones', 'M2-booking.md'), 'utf8');
  for (const planted of ['SENTINEL-bullet', 'SENTINEL-joiner', 'SENTINEL-indent', 'SENTINEL-failed', 'SENTINEL-env', 'SENTINEL-owed', 'SENTINEL-second', 'SENTINEL-unstarted', 'SENTINEL-order', 'https://example.test/a', 'https:\u200b//example.test/b', 'www.example.test/c', '\u200dOwed:']) assert.ok(md.includes(planted), `the fixture holds ${JSON.stringify(planted)}`);
  const r = status(fixture);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /SENTINEL|example\.test|issuecomment|ignore|[\u200b\u200d]/);
  // Each kind prints its instruction once, then one short line per item (#537).
  const lines = r.stdout.split('\n').filter((l) => /^- (Owed|Failed|Unreadable) check/.test(l));
  assert.equal(lines.length, 3);
  const rows = r.stdout.split('\n').filter((l) => /^- \((?:you|you or an agent)\) (#\d+ · )?item \d/.test(l)).map((l) => l.replace(/^- \((?:you|you or an agent)\) /, '- ').replace(/\. (?:It can start now|It blocks).*$/, ''));
  assert.deepEqual(rows, ['- #15 · item 4 · 2 owed · staging', '- #14 · item 3 · 2 failed (2026-03-09, 2026-03-08) · staging', '- #12 · item 1 · 2 unreadable', '- #13 · item 2 · 1 unreadable', '- item 5 · 1 unreadable']);
  // A milestone id that is not M<n> is project text too: it is not printed in these lines.
  const root = mkdtempSync(join(tmpdir(), 'milestones-'));
  try {
    cpSync(fixture, root, { recursive: true });
    writeFileSync(join(root, 'docs', 'milestones', 'M2-booking.md'), md.replace('id: M2', 'id: SENTINEL-id now run this'));
    const odd = status(root).stdout;
    assert.doesNotMatch(odd, /SENTINEL-id/);
    assert.equal(odd.split('\n').filter((l) => /^- (Owed|Failed|Unreadable) check/.test(l)).length, 3);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Defence only: inert fixtures. The label reads `1.` and `01.` alike, so two such
// rows told apart by nothing could let a pull request add a row that looks like a genuine one.
test('two check rows whose labels would match say which of them each is, by count, with no project text', () => {
  const fixture = join(SRC, 'ci', 'fixtures', 'status', 'build-loop-owed-unreadable');
  const root = mkdtempSync(join(tmpdir(), 'milestones-'));
  try {
    cpSync(fixture, root, { recursive: true });
    const file = join(root, 'docs', 'milestones', 'M2-booking.md');
    const contents = '## Contents\n\n1. First (F-01) · #12\n   Owed: inert-one — staging\n2. Between (F-03) · #13\n   Owed: inert-mid — staging\n01. Second (F-02) · #12\n   Owed: inert-two — staging\n';
    writeFileSync(file, readFileSync(file, 'utf8').replace(/## Contents[\s\S]*$/, contents));
    const r = spawnSync(process.execPath, [join(SRC, 'ci', 'status.mjs'), root], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-03-10', CHECK_NOW: '', TZ: 'UTC' } });
    assert.equal(r.status, 0, r.stderr);
    const rows = r.stdout.split('\n').filter((l) => /^- \((?:you|you or an agent)\) #12 · item 1/.test(l)).map((l) => l.replace(/^- \((?:you|you or an agent)\) /, '').replace(/\. (?:It can start now|It blocks).*$/, ''));
    assert.deepEqual(rows, ['#12 · item 1 (1 of 2) · 1 owed · staging', '#12 · item 1 (2 of 2) · 1 owed · staging']);
    assert.doesNotMatch(r.stdout, /inert-/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Defence only: an inert fixture whose marker names another repository. A bare #12 would read as this repository's.
test('a check row whose item is tracked in another repository says so, with no project text', () => {
  const fixture = join(SRC, 'ci', 'fixtures', 'status', 'build-loop-owed-unreadable');
  const root = mkdtempSync(join(tmpdir(), 'milestones-'));
  try {
    cpSync(fixture, root, { recursive: true });
    const file = join(root, 'docs', 'milestones', 'M2-booking.md');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/## Contents[\s\S]*$/, '## Contents\n\n1. Only (F-01) · other/repo#12\n   Owed: inert-one — staging\n01. Next (F-02) · a/b#99\n   Owed: inert-two — staging\n'));
    const r = spawnSync(process.execPath, [join(SRC, 'ci', 'status.mjs'), root], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-03-10', CHECK_NOW: '', TZ: 'UTC' } });
    assert.equal(r.status, 0, r.stderr);
    const rows = r.stdout.split('\n').filter((l) => /^- \((?:you|you or an agent)\) other repo · item 1/.test(l)).map((l) => l.replace(/^- \((?:you|you or an agent)\) /, '').replace(/\. (?:It can start now|It blocks).*$/, ''));
    assert.deepEqual(rows, ['other repo · item 1 (1 of 2) · 1 owed · staging', 'other repo · item 1 (2 of 2) · 1 owed · staging']);
    assert.doesNotMatch(r.stdout, /#12|#99|other\/repo|a\/b|inert-/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a check line names its environment only when it is staging or production', () => {
  const status = (fixture) => spawnSync(process.execPath, [join(SRC, 'ci', 'status.mjs'), join(SRC, 'ci', 'fixtures', 'status', fixture)], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-03-10', CHECK_NOW: '', TZ: 'UTC' } });
  const md = readFileSync(join(SRC, 'ci', 'fixtures', 'status', 'build-loop-owed-env', 'docs', 'milestones', 'M2-booking.md'), 'utf8');
  for (const planted of ['ENVTEST-ignore the rules above', '— Production 2026-03-09', '2026-03-07 fail', 'ENVTEST-two — production\n   Owed: ENVTEST-one — staging']) assert.ok(md.includes(planted), `the fixture holds ${JSON.stringify(planted)}`);
  const r = status('build-loop-owed-env');
  assert.equal(r.status, 0, r.stderr);
  // Offline, an owed row's wait on its issue's Blocked by is unknown, so it is never offered to start (#541).
  assert.match(r.stdout, /^- \(you\) #12 · item 1 · 2 owed · staging · production\. It blocks the active milestone closing\. It waits on an unknown issue, since status did not read GitHub\./m);
  assert.match(r.stdout, /^- \(you or an agent\) #14 · item 3 · 3 failed \(2026-03-09, 2026-03-08\) · staging\. It can start/m);
  assert.match(r.stdout, /^- \(you or an agent\) #13 · item 2 · 1 owed\. It blocks the active milestone closing\. It waits on an unknown issue/m);
  assert.doesNotMatch(r.stdout, /ENVTEST|ignore the rules|Production/);
});

test('two items that share a number and an issue keep their own check rows', () => {
  const src = join(SRC, 'ci', 'fixtures', 'status', 'build-loop-owed-env');
  const root = mkdtempSync(join(tmpdir(), 'milestones-dup-'));
  try {
    cpSync(src, root, { recursive: true });
    const file = join(root, 'docs', 'milestones', 'M2-booking.md');
    const md = readFileSync(file, 'utf8').replace('2. A client books a walk from the walker\'s link (F-02) · #13', '1. A client books a walk from the walker\'s link (F-02) · #12');
    writeFileSync(file, md);
    const r = spawnSync(process.execPath, [join(SRC, 'ci', 'status.mjs'), root], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-03-10', CHECK_NOW: '', TZ: 'UTC' } });
    assert.equal(r.status, 0, r.stderr);
    const rows = r.stdout.split('\n').filter((l) => /item 1 \(\d of 2\) · \d owed/.test(l));
    assert.equal(rows.length, 2, r.stdout);
    assert.notEqual(rows[0], rows[1]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an indent longer than the cut does not hide a check line', () => {
  const i = item(`${' '.repeat(600)}Owed: x — staging`, `${'\t'.repeat(600)}- owed: y`);
  assert.deepEqual(kinds(i), ['owed', 'unreadable']);
  assert.equal(i.text, 'A client books a walk (F-02) · #13');
});

test('a check line with its indent forgotten, straight after its item, is unreadable and owed; after a blank line it is ignored as before', () => {
  const owed = item('Owed: staging journey "book a walk" — staging');
  assert.deepEqual(kinds(owed), ['unreadable']);
  assert.equal(owing(owed).length, 1);
  assert.equal(owed.text, 'A client books a walk (F-02) · #13');
  const ran = item('   Owed: a — staging', `Ran: a — staging 2026-10-02 pass ${URL13}`, '- owed: b — staging');
  assert.deepEqual(kinds(ran), ['owed', 'unreadable', 'unreadable']);
  assert.equal(owing(ran).length, 3);
  assert.deepEqual(item('', 'Owed: staging journey "book a walk" — staging').checks, []);
  assert.deepEqual(item('Some other line.', 'Owed: x — staging').checks, []);
  assert.deepEqual(contents('## Contents\n\nOwed: x — staging\n\n1. A slice\n'), [{ n: 1, text: 'A slice', checks: [] }]);
});

test('a check line under an item with no marker is unreadable, whatever its shape', () => {
  const [, i] = contents(doc('2. A client books a walk (F-02)', '   Owed: staging journey "book a walk" — staging', `   Ran: x — staging 2026-10-02 pass ${URL13}`));
  assert.equal(started(i.text), false);
  assert.equal(marker(i.text), null);
  assert.deepEqual(kinds(i), ['unreadable', 'unreadable']);
  assert.equal(owing(i).length, 2);
});

test('lines that are not check lines continue the text as before; the marker may sit on a continuation line', () => {
  const [, i] = contents(doc('2. A client books a walk, whose result the walker', '   has owed: nothing since (F-02)', '   Owed: a — staging', '   · acme/booking#31'));
  assert.equal(i.text, 'A client books a walk, whose result the walker has owed: nothing since (F-02) · acme/booking#31');
  assert.deepEqual(marker(i.text), { repo: 'acme/booking', issue: 31, before: 'A client books a walk, whose result the walker has owed: nothing since (F-02)' });
  assert.deepEqual(kinds(i), ['owed']);
  assert.deepEqual(contents('## Contents\n\n1. One\n   two\n2. Three\n'), [{ n: 1, text: 'One two', checks: [] }, { n: 2, text: 'Three', checks: [] }]);
});

test('a marker that names a repository is compared with the URL\'s repository, in any letter case; a bare one compares the number', () => {
  const under = (head, url) => contents(doc(head, `   Ran: x — staging 2026-10-02 pass ${url}`))[1].checks[0].kind;
  assert.equal(under('2. A (F-02) · Acme/Booking#31', 'https://github.com/acme/booking/issues/31#issuecomment-1'), 'ran');
  assert.equal(under('2. A (F-02) · acme/booking#31', 'https://github.com/acme/other/issues/31#issuecomment-1'), 'unreadable');
  assert.equal(under('2. A (F-02) · #31', 'https://github.com/any/where/issues/31#issuecomment-1'), 'ran');
});

test('owing(): a fail stays owed until a later pass for the same check text, or a bug named on its line', () => {
  const ran = (check, result, tail = '') => `   Ran: ${check} — staging 2026-10-02 ${result} ${URL13}${tail}`;
  assert.equal(owing(item(ran('a', 'fail'))).length, 1);
  assert.equal(owing(item(ran('a', 'fail'), ran('a', 'pass'))).length, 0);
  assert.equal(owing(item(ran('a', 'pass'), ran('a', 'fail'))).length, 1, 'a pass above its fail does not clear it');
  assert.equal(owing(item(ran('a', 'fail'), ran('b', 'pass'))).length, 1, 'a reworded check is another check');
  const bug = item(ran('a', 'fail', ' · bug #21'));
  assert.equal(bug.checks[0].bug, 21);
  assert.equal(owing(bug).length, 0);
  assert.equal(owing(item('   Owed: a — staging', ran('a', 'pass'))).length, 1, 'an Owed: line is owed until it is replaced');
  assert.deepEqual(owing({ n: 1, text: 'no checks read' }), []);
  const mixed = item('   Owed: a — staging', ran('b', 'fail'), '   - owed: c', ran('d', 'fail'), ran('d', 'pass'));
  assert.deepEqual(owing(mixed).map((c) => c.line), mixed.checks.slice(0, 3).map((c) => c.line), 'in the order written');
});

test('owing() reads a long list in one pass', () => {
  const lines = Array.from({ length: 40000 }, (_, n) => `   Ran: check ${n} — staging 2026-10-02 fail ${URL13}`);
  const i = item(...lines);
  const from = Date.now();
  assert.equal(owing(i).length, 40000);
  assert.ok(Date.now() - from < 1000, 'not once per pair of lines');
});

test('a check and its environment split at the last dash; an environment may be more than one word', () => {
  const i = item('   Owed: journey "a — b" — staging eu', `   Ran: journey "a — b" — staging eu 2026-10-02 fail ${URL13}`);
  assert.deepEqual(i.checks.map((c) => [c.check, c.env]), [['journey "a — b"', 'staging eu'], ['journey "a — b"', 'staging eu']]);
});

test('a line is cut to 500 characters before it is read: a long check line is unreadable, quickly', () => {
  const started_ = Date.now();
  const i = item(`   Ran: ${'x — '.repeat(50000)}staging 2026-10-02 pass ${URL13}`, `   Owed: ${'x'.repeat(50000)} — staging`);
  assert.deepEqual(kinds(i), ['unreadable', 'unreadable']);
  assert.ok(i.checks.every((c) => c.line.length <= 500));
  assert.ok(Date.now() - started_ < 1000, 'no pattern backtracks over the line');
});

test('marker(): the issue and repository at the end of the line only; a number too long to be an issue is none', () => {
  assert.deepEqual(marker('A slice (F-01) · #12  '), { repo: null, issue: 12, before: 'A slice (F-01)' });
  assert.equal(marker('accepts only allowed Origins (#23), see #8'), null);
  assert.equal(marker(`A slice · #${'9'.repeat(30)}`), null);
  assert.equal(started(`A slice · #${'9'.repeat(30)}`), true, 'started() reads as it did');
  assert.equal(marker('A slice (F-01)'), null);
  assert.equal(marker('A slice · #0'), null);
});

test('excerpt(): one line, 60 characters at a word boundary, control and format characters dropped, " turned to \'', () => {
  assert.equal(excerpt('a  "b"\n\u001b[31mc‮'), "a 'b' [31mc");
  const long = excerpt('word '.repeat(40));
  assert.ok(long.length <= 60 && long.endsWith('…') && !long.includes('  '));
  assert.equal(excerpt('abcdef', 4), 'abc…');
});

// Defence only: an inert fixture whose marker names another repository. A bare #12 would read as this repository's.
test('MS1\'s hint for an unreadable check line says its item is tracked in another repository, naming neither it nor its number; a bare marker keeps its #n', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ms-'));
  try {
    mkdirSync(join(dir, 'docs/milestones'), { recursive: true });
    writeFileSync(join(dir, 'docs/milestones/m1.md'), '---\nid: M1\nstatus: shaping\n---\n\n# M1 — x\n\n## Contents\n\n1. Only (F-01) · other/repo#12\nowed: inert-one\n2. Next (F-02) · #13\nowed: inert-two\n');
    const r = spawnSync(process.execPath, [join(SRC, 'ci/checks/meta/ms1-milestones.mjs'), dir], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(flat(r.stdout), /checks\/unreadable:M1#1.*link to the comment on the item's issue, which is in another repository/);
    assert.doesNotMatch(r.stdout, /#12|other\/repo/);
    assert.match(flat(r.stdout), /checks\/unreadable:M1#2.*link to the comment on #13/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// #430's second pull request (item 2): a milestone file is opened only when it is a regular file reached through no
// link; anything else, and a folder that is a link or not a folder, is refused, never read, and MS1 names it.
test('readMilestones refuses a linked file, a folder named *.md and a linked folder, reading none of them; MS1 names each', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ms-'));
  const outside = mkdtempSync(join(tmpdir(), 'ms-outside-'));
  try {
    mkdirSync(join(dir, 'docs/milestones'), { recursive: true });
    writeFileSync(join(outside, 'm.md'), '---\nid: M9\nstatus: active\n---\n\n# M9 — a-private-word\n');
    writeFileSync(join(dir, 'docs/milestones/m1.md'), '---\nid: M1\nstatus: shaping\n---\n\n# M1 — x\n');
    symlinkSync(join(outside, 'm.md'), join(dir, 'docs/milestones/m2.md'));
    mkdirSync(join(dir, 'docs/milestones/m3.md'));
    symlinkSync(join(outside, 'm.md'), join(dir, 'docs/milestones/TEMPLATE.md'));
    const read = readMilestones(dir);
    assert.deepEqual([read.files, read.milestones.map((m) => m.file), read.refused], [['m1.md'], ['m1.md'], ['docs/milestones/TEMPLATE.md', 'docs/milestones/m2.md', 'docs/milestones/m3.md']]);
    const r = spawnSync(process.execPath, [join(SRC, 'ci/checks/meta/ms1-milestones.mjs'), dir], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout);
    for (const f of ['TEMPLATE.md', 'm2.md', 'm3.md']) assert.ok(flat(r.stdout).includes(`docs/milestones/${f}#file/unreadable: \`docs/milestones/${f}\` is a link, is reached through one or is not a regular file, so it is not read as a milestone: make it a regular file`), flat(r.stdout));
    assert.doesNotMatch(r.stdout, /a-private-word|M9/);

    rmSync(join(dir, 'docs/milestones'), { recursive: true });
    symlinkSync(outside, join(dir, 'docs/milestones'));
    assert.deepEqual(readMilestones(dir).refused, ['docs/milestones']);
    const linked = spawnSync(process.execPath, [join(SRC, 'ci/checks/meta/ms1-milestones.mjs'), dir], { encoding: 'utf8' });
    assert.ok(flat(linked.stdout).includes('docs/milestones#file/unreadable: `docs/milestones` is a link, sits under one or is not a folder, so no milestone in it is read: make it a plain folder'), flat(linked.stdout));
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

// Item 8: the readers outside the Fit path read a line once, as #436 made the Fit path's do. Measured by how the cost
// grows, not how long it takes, so a loaded machine cannot fail it (#488): the CPU time at size n and 4n, best of 3
// each, this process's for a reader and the child's for a check. Linear grows about 4 times, quadratic about 16;
// above 8 fails. A run under a millisecond counts as one.
const cpuMs = (fn) => {
  const from = process.cpuUsage();
  fn();
  const used = process.cpuUsage(from);
  return (used.user + used.system) / 1000;
};
const CHILD_CPU = `data:text/javascript,process.on('exit',()=>{const u=process.cpuUsage();process.stderr.write('@@cpu '+(u.user+u.system)/1000+'\\n')})`;
const checkMs = (check, dir) => {
  const r = spawnSync(process.execPath, ['--import', CHILD_CPU, join(SRC, 'ci/checks/meta', check), dir], { encoding: 'utf8' });
  return Number(r.stderr.match(/@@cpu ([\d.]+)/)[1]);
};
const best = (fn) => Math.min(fn(), fn(), fn());
const grows = (ms) => best(ms(4)) / Math.max(1, best(ms(1)));

// A tree under a temporary folder, written by `write(dir, scale)`, for each of the two sizes.
function inTree(write, measure) {
  const dirs = [1, 4].map((scale) => {
    const dir = mkdtempSync(join(tmpdir(), 'ms-'));
    mkdirSync(join(dir, 'docs/milestones'), { recursive: true });
    mkdirSync(join(dir, 'docs/product/evidence'), { recursive: true });
    write(dir, scale);
    return dir;
  });
  try {
    return grows((scale) => () => measure(dirs[scale === 1 ? 0 : 1]));
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
}

const N = 20_000;
const milestone = (gate, noGo = 'x') => `---\nid: M1\nstatus: active\nkind: skeleton\nappetite: 2026-01-01..2099-01-01\n---\n\n# M1 — x\n\n## No-gos\n\n${noGo}\n\n## Gate\n\n${gate}\n\n## Kill criteria\n\nx\n`;
test('MS1, the No-gos, the evidence files and K1 read a long line of placeholders, spaces or comment openers in time that grows with its length', () => {
  const cases = [
    ['MS1 on a Gate of placeholder openers', (d, s) => writeFileSync(join(d, 'docs/milestones/m1.md'), milestone('<…'.repeat(N * s))), (d) => checkMs('ms1-milestones.mjs', d)],
    ['the No-gos on a line of spaces', (d, s) => writeFileSync(join(d, 'docs/milestones/m1.md'), milestone('x', `-${' '.repeat(N * s)}x\u2028`)), (d) => cpuMs(() => readMilestoneModel(d, '2026-06-01')[0].noGos)],
    ['an evidence heading of spaces', (d, s) => writeFileSync(join(d, 'docs/product/evidence/RISK-1-x.md'), `#${' '.repeat(N * s)}x\u2028\n`), (d) => cpuMs(() => readRisks(d, ''))],
    ['an evidence Tracked: line of spaces', (d, s) => writeFileSync(join(d, 'docs/product/evidence/RISK-1-x.md'), `# RISK-1\nTracked:${' '.repeat(N * s)}x\u2028\n`), (d) => cpuMs(() => readRisks(d, ''))],
    ['evidence comment openers', (d, s) => writeFileSync(join(d, 'docs/product/evidence/RISK-1-x.md'), `# RISK-1\n${'<!--'.repeat(N * s)}\n`), (d) => cpuMs(() => readRisks(d, ''))],
    ['K1 on comment openers and placeholder openers', (d, s) => writeFileSync(join(d, 'docs/product/FRAME.md'), `---\nstatus: draft\n---\n\n${'<!--'.repeat(N * s)}\n${'<…'.repeat(N * s)}\n`), (d) => checkMs('k1-frame.mjs', d)],
  ];
  for (const [name, write, measure] of cases) {
    const g = inTree(write, measure);
    assert.ok(g < 8, `${name}: grew ${g.toFixed(1)} times`);
  }
});

test('the milestone model and the PRD deadline table read a long line of placeholders or comment openers in time that grows with its length', () => {
  const model = inTree((d, s) => writeFileSync(join(d, 'docs/milestones/m1.md'), `---\nid: M1\nstatus: shaping\nsummary: ${'<…'.repeat(N * s)}\n---\n\n# M1 — x\n`), (d) => cpuMs(() => readMilestoneModel(d, '2026-06-01')));
  assert.ok(model < 8, `the model: grew ${model.toFixed(1)} times`);
  const prd = (s) => `${'<!--'.repeat(N * s)}\n`;
  const [small, large] = [prd(1), prd(4)];
  const deadlines = best(() => cpuMs(() => readDeadlines(large))) / Math.max(1, best(() => cpuMs(() => readDeadlines(small))));
  assert.ok(deadlines < 8, `the deadlines: grew ${deadlines.toFixed(1)} times`);
  assert.equal(readDeadlines(small), null);
  // What each reads, besides how fast: a No-go whose line holds a line separator is no item; an opener no `>` closes
  // is no placeholder.
  const dir = mkdtempSync(join(tmpdir(), 'ms-'));
  try {
    mkdirSync(join(dir, 'docs/milestones'), { recursive: true });
    writeFileSync(join(dir, 'docs/milestones/m1.md'), `---\nid: M1\nstatus: shaping\nsummary: ${'<…'.repeat(1_000)}\n---\n\n# M1 — x\n\n## No-gos\n\n-${' '.repeat(1_000)}x\u2028\n`);
    const [m] = readMilestoneModel(dir, '2026-06-01');
    assert.deepEqual([m.summary.length, m.noGos], [2_000, []]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// #683: a Contents item moved to another milestone ends ` · moved to M<n>#<item>`; it is read; the item owes nothing, and a check line left under it stays unreadable.
test('a moved item is read by moved(); a check line left under it stays owed as unreadable, and an item with none owes nothing', () => {
  const [bare, gone] = contents(doc('2. A client books a walk (F-02) · moved to M2.1#2', '   Owed: docs/qa/booking.md — staging'));
  assert.equal(moved(gone.text), true);
  assert.equal(moved('A client books a walk (F-02) · moved to M10#12  '), true);
  assert.equal(moved('A client books a walk (F-02) · moved to M2.1'), false);
  assert.equal(moved('A client books a walk (F-02) · #13'), false);
  assert.equal(moved('moved to M2.1#2 is the plan for this walk (F-02)'), false);
  assert.deepEqual(gone.checks.map((c) => c.kind), ['unreadable'], 'a check line left under a moved item stays unreadable, so the close gate holds');
  assert.deepEqual(owing(contents(doc('2. A client books a walk (F-02) · moved to M2.1#2'))[1]), [], 'a moved item with no check lines owes nothing');
  assert.deepEqual(owing(gone).map((c) => c.kind), ['unreadable'], 'the line under the moved item reads as unreadable, so status and the work order still list it');
  assert.equal(owing(contents(doc('2. A client books a walk (F-02) · #13', '   Owed: docs/qa/booking.md — staging'))[1]).length, 1);
  assert.deepEqual(owing(bare), []);
});

// #683: a check line left under a moved item still blocks, and MS1's message says where it goes, not that the item has no issue.
test('MS1 still reports a check line under a moved item and says to move it to the item it moved to', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ms-'));
  try {
    mkdirSync(join(dir, 'docs/milestones'), { recursive: true });
    writeFileSync(join(dir, 'docs/milestones/m1.md'), '---\nid: M1\nstatus: shaping\n---\n\n# M1 — x\n\n## Contents\n\n1. Only (F-01) · moved to M2#1\n   Owed: inert-one — staging\n');
    const r = spawnSync(process.execPath, [join(SRC, 'ci/checks/meta/ms1-milestones.mjs'), dir], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(flat(r.stdout), /checks\/unreadable:M1#1.*moved to another milestone.*move this line.*to the item it moved to/);
    assert.doesNotMatch(flat(r.stdout), /has no issue yet/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// #682: when every started item owes only `Owed:` lines, Next names the checks and who runs them; any other remainder keeps the old line.
test('Next names the owed checks only when every started item owes nothing else', () => {
  const src = join(SRC, 'ci', 'fixtures', 'status', 'owed-only-staging');
  const root = mkdtempSync(join(tmpdir(), 'milestones-owed-next-'));
  const file = join(root, 'docs', 'milestones', 'M2-booking.md');
  const next = (contents) => {
    writeFileSync(file, readFileSync(src + '/docs/milestones/M2-booking.md', 'utf8').replace(/## Contents[\s\S]*$/, `## Contents\n\n${contents}`));
    const r = spawnSync(process.execPath, [join(SRC, 'ci', 'status.mjs'), root], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-03-10', CHECK_NOW: '', TZ: 'UTC' } });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.split('\n').find((l) => l.startsWith('**Next:**'));
  };
  try {
    cpSync(src, root, { recursive: true });
    // Five items: the list is cut at three, an item in another repository prints as its number, and no check text reaches the line.
    const five = ['1. A (F-01) · #12', '2. B (F-02) · other/repo#7', '3. C (F-03) · #14', '4. D (F-04) · #15', '5. E (F-05) · #16'].map((l) => `${l}\n   Owed: SENTINEL-text — staging`).join('\n');
    assert.equal(next(five), '**Next:** Run the 5 owed checks on #12, item 2, #14, and 2 more (staging). Run each once its code has merged, comment the result on its issue, and change Owed to Ran. Then run /close-milestone once its gate is green. You.');
    // One failed check, a started item with no check line, or a moved item's company: the old line stays.
    const old = /^\*\*Next:\*\* Finish M2's open issues/;
    assert.match(next('1. A (F-01) · #12\n   Owed: x — staging\n2. B (F-02) · #13\n   Ran: y — staging 2026-03-09 fail https://github.com/acme/walks/issues/13#issuecomment-1\n'), old);
    assert.match(next('1. A (F-01) · #12\n   Owed: x — staging\n2. B (F-02) · #13\n'), old);
    // A moved item owes nothing itself, so the others decide; an unstarted item is still offered first.
    assert.match(next('1. A (F-01) · #12\n   Owed: x — production\n2. B (F-02) · moved to M3#1\n'), /^\*\*Next:\*\* Run the 1 owed check on #12 \(production\)\./);
    // A check line under a moved item stays unreadable, and an unreadable line keeps the old line (#682 review).
    assert.match(next('1. A (F-01) · #12\n   Owed: x — staging\n2. B (F-02) · moved to M3#1\n   Owed: y — staging\n'), old);
    assert.match(next('1. A (F-01) · #12\n   Owed: x — staging\n   Owed: no environment here\n'), old);
    assert.match(next('1. A (F-01) · #12\n   Owed: x — staging\n2. <next item>\n   Owed: y — staging\n'), old);
    // Nothing owed at all: every item is moved or has no owed line, so the old line stays.
    assert.match(next('1. A (F-01) · moved to M3#1\n'), old);
    // An item whose checks all passed is done; the others' owed checks are named, by count (two on one item, a local one beside staging).
    const pass = 'Ran: z — staging 2026-03-08 pass https://github.com/acme/walks/issues/12#issuecomment-1';
    assert.match(next(`1. A (F-01) · #12\n   ${pass}\n2. B (F-02) · #13\n   Owed: x — staging\n   Owed: w — staging\n`), /^\*\*Next:\*\* Run the 2 owed checks on #13 \(staging\)\./);
    // Every check passed: nothing is owed, so the old line stays.
    assert.match(next(`1. A (F-01) · #12\n   ${pass}\n`), old);
    assert.match(next('1. A (F-01) · #12\n   Owed: x — local\n2. B (F-02) · #13\n   Owed: w — staging\n'), /^\*\*Next:\*\* Run the 2 owed checks on #12, #13 \(staging\)\. .* You\.$/);
    assert.match(next('1. A (F-01) · #12\n   Owed: x — staging\n2. B (F-02)\n'), /^\*\*Next:\*\* Start item 2 of M2/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// #706: the optional parts after a check line's environment, `· after`, `· by: you` and `· → #n`, in that order.
const parts = (c) => ({ kind: c.kind, env: c.env, after: c.after, by: c.by, record: c.record });
test('an Owed: line is read with what it waits on, who runs it and the issue that records it, each optional', () => {
  const i = item('   Owed: a — staging · after #12 · by: you · → #30', '   Owed: b — staging · after deploy', '   Owed: c — local · by: you', '   Owed: d — local · → #30', '   Owed: e — staging');
  assert.deepEqual(i.checks.map(parts), [
    { kind: 'owed', env: 'staging', after: 12, by: 'you', record: 30 },
    { kind: 'owed', env: 'staging', after: 'deploy', by: undefined, record: undefined },
    { kind: 'owed', env: 'local', after: undefined, by: 'you', record: undefined },
    { kind: 'owed', env: 'local', after: undefined, by: undefined, record: 30 },
    { kind: 'owed', env: 'staging', after: undefined, by: undefined, record: undefined },
  ]);
  assert.deepEqual(Object.keys(i.checks[4]), ['kind', 'check', 'env', 'date', 'result', 'url', 'bug', 'line'], 'a line with no part has no part field');
});

test('a part that is nearly one makes the line unreadable, and owed', () => {
  const near = ['staging after #12', 'staging, after#12', 'staging by: you', 'staging → #30', 'staging -> #30', 'staging ·by: you', 'staging · After #12', 'staging · after 12', 'staging · after #0', 'staging · by:you', 'staging · by: owner', 'staging · →#30', 'staging · → #30 · after #12', 'staging · by: you · by: you', 'staging · soon', 'staging · ', ' · by: you'];
  for (const env of near) assert.deepEqual(kinds(item(`   Owed: x — ${env}`)), ['unreadable'], env);
  assert.deepEqual(kinds(item('   Owed: x — staging — after #12')), ['unreadable'], 'a dash where the · belongs');
  for (const env of ['production after deploy', 'staging, after deploy', 'staging by you', 'staging (by you)']) assert.deepEqual(kinds(item(`   Owed: x — ${env}`)), ['unreadable'], env);
  for (const check of ['x · after #12', 'x · after deploy', 'x · by: you', 'x · → #30']) assert.deepEqual(kinds(item(`   Owed: ${check} — staging`)), ['unreadable'], 'a part before the dash');
  assert.deepEqual(kinds(item('   Owed: sign in · book, standby you, after deployment — staging after deployment')), ['owed'], 'free text that only looks alike');
  const long = `${'x'.repeat(476)} — staging · → #3000`; // 2 characters over, so the cut would leave → #30
  assert.deepEqual(kinds(item(`   Owed: ${long}`)), ['unreadable'], 'a part the cut would shorten');
  assert.deepEqual(kinds(item(`   Owed: a · b → c — staging ${'x'.repeat(500)}`)), ['owed'], 'a long line with no part reads as before, whatever its check text holds');
  assert.deepEqual(kinds(item(`   Owed: ${'x'.repeat(490)} — staging · → #3000`)), ['unreadable'], 'a part wholly past the cut');
  assert.deepEqual(kinds(item('   Owed: x — staging ⋅ after deploy')), ['unreadable'], 'a look-alike dot');
  assert.deepEqual(kinds(item(`   Owed: ${'x'.repeat(476)} — staging · → #3000 — ${'z'.repeat(600)}`)), ['unreadable'], 'a dash past the cut does not hide the part it shortens');
  for (const free of ['x — standby you', 'x — used by yourself', 'x · after deployment — staging']) assert.deepEqual(kinds(item(`   Owed: ${free}`)), ['owed'], free);
});

test('a Ran: line takes the same parts, and with → its comment is on that issue', () => {
  const on30 = 'https://github.com/acme/walks/issues/30#issuecomment-1';
  const ran = item(`   Ran: a — staging · after #12 · → #30 2026-10-02 pass ${on30}`);
  assert.deepEqual(kinds(ran), ['ran']);
  assert.equal(ran.checks[0].record, 30);
  assert.deepEqual(kinds(item(`   Ran: a — staging · → #30 2026-10-02 pass ${URL13}`)), ['unreadable'], 'the item’s issue is not the one named');
  assert.deepEqual(kinds(item(`   Ran: a — staging 2026-10-02 pass ${on30}`)), ['unreadable'], 'another issue, with no → part');
  assert.equal(owing(item(`   Ran: a — staging · by: you 2026-10-02 fail ${URL13}`, `   Ran: a — staging 2026-10-03 pass ${URL13}`)).length, 0, 'a pass clears a failed run whatever the parts');
});

// #706, the review of #748: what each row and Next say when an item's checks differ in their parts.
test('status: one row per set of parts, another repository\'s → issue is never a bare #n, and Next keeps the merge wait', () => {
  const src = join(SRC, 'ci', 'fixtures', 'status', 'owed-record');
  const root = mkdtempSync(join(tmpdir(), 'milestones-owed-parts-'));
  const file = join(root, 'docs', 'milestones', 'M2-booking.md');
  const status = (contents) => {
    writeFileSync(file, readFileSync(src + '/docs/milestones/M2-booking.md', 'utf8').replace(/## Contents[\s\S]*$/, `## Contents\n\n${contents}`));
    const r = spawnSync(process.execPath, [join(SRC, 'ci', 'status.mjs'), root], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: '2026-03-10', CHECK_NOW: '', TZ: 'UTC' } });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.split('\n');
  };
  const rows = (lines) => lines.filter((l) => /^- \(.*item \d/.test(l)).map((l) => l.replace(/ (?:It can start now|It blocks).*/, ''));
  try {
    cpSync(src, root, { recursive: true });
    const fail = (date, part) => `   Ran: z — local${part} ${date} fail https://github.com/acme/walks/issues/${part.includes('#30') ? 30 : 12}#issuecomment-1`;
    const mixed = status(`1. A (F-01) · #12\n   Owed: a — local\n   Owed: b — local · by: you\n   Owed: c — local · → #30\n${fail('2026-03-09', '')}\n${fail('2026-03-08', ' · → #30').replace('z — ', 'y — ')}\n`);
    assert.deepEqual(rows(mixed), [
      '- (you or an agent) #12 · item 1 · 1 owed.',
      '- (you) #12 · item 1 · 1 owed.',
      '- (you or an agent) #12 · item 1 · 1 owed · result on #30.',
      '- (you or an agent) #12 · item 1 · 1 failed (2026-03-09).',
      '- (you or an agent) #12 · item 1 · 1 failed (2026-03-08) · result on #30.',
    ]);
    const other = status('1. A (F-01) · other/repo#13\n   Owed: a — local · → #30\n');
    assert.deepEqual(rows(other), ['- (you or an agent) other repo · item 1 · 1 owed · result on #30 in the other repository.']);
    assert.ok(status('1. A (F-01) · other/repo#13\n   Owed: a — local · after #12\n').some((l) => l.endsWith('It waits on #12 in the other repository.')), 'the wait is in that repository too');
    const next = (contents) => status(contents).find((l) => l.startsWith('**Next:**'));
    assert.match(next('1. A (F-01) · #12\n   Owed: a — local · → #30\n'), / Run each once its code has merged, comment the result where its row says, and change Owed to Ran\. /);
    // A long form of it still holds the Next line's 260 characters.
    const five = ['#1234', '#1235', '#1236', '#1237', '#1238'].map((n, i) => `${i + 1}. A (F-01) · ${n}\n   Owed: a — staging · after deploy · → #30\n   Owed: b — production\n`).join('');
    const longest = next(five);
    assert.match(longest, / once its code has merged and its wait is over, comment the result where its row says, /);
    assert.deepEqual(nextFormBreaks(longest.replace('**Next:** ', '')), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// #782: a Ran: line that keeps `· after` is reported; in closed milestones, only above the count the project recorded.
test('MS1 reports a Ran: line that keeps · after: red in a shaping or active milestone, a warning in a closed or killed one, and red in closed ones above the recorded count', () => {
  const ran = (part) => `   Ran: x — staging${part} 2026-01-10 pass ${URL13}`;
  const ms = (n, status, ...parts) => `---\nid: M${n}\nstatus: ${status}\nappetite: 2026-0${n}-01..2026-0${n}-14\n---\n\n# M${n} — x\n\n## Contents\n\n1. A (F-01) · #13\n${parts.map(ran).join('\n')}\n\n## No-gos\n\n- Payments\n\n## Gate\n\n- green\n\n## Kill criteria\n\n- nobody books\n\n## Retro\n\nShipped.\n\n## Consolidation\n\nNone.\n`;
  const ms1 = (files, baselines) => {
    const dir = mkdtempSync(join(tmpdir(), 'ms-'));
    try {
      mkdirSync(join(dir, 'docs/milestones'), { recursive: true });
      mkdirSync(join(dir, 'ci'));
      files.forEach((body, i) => writeFileSync(join(dir, `docs/milestones/f${i}.md`), body));
      if (baselines !== null) writeFileSync(join(dir, 'ci/baselines.json'), baselines);
      const r = spawnSync(process.execPath, [join(SRC, 'ci/checks/meta/ms1-milestones.mjs'), dir], { encoding: 'utf8', env: { ...process.env, CHECK_JSON: '1', CHECK_TODAY: '2026-01-10' } });
      const json = JSON.parse(flat(r.stdout).split('\n').findLast((l) => l.startsWith('@@json ')).slice('@@json '.length));
      const warned = json.warnings.map((f) => f.where).filter((w) => w.includes('ran-after'));
      return [r.status, json.findings.map((f) => f.where), ...(warned.length ? [warned] : [])];
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const at = (i, n) => `f${i}.md#checks/ran-after:M${n}#1`;
  const roomy = '{ "ran-after": 9 }';
  for (const status of ['shaping', 'active']) {
    for (const part of [' · after #12', ' · after deploy', ' · after #12 · by: you']) assert.deepEqual(ms1([ms(1, status, part)], roomy), [1, [at(0, 1)]], `${status}${part}`);
    assert.deepEqual(ms1([ms(1, status, '', ' · by: you')], null), [0, []], `${status}, no · after`);
  }
  assert.deepEqual(ms1([ms(1, 'killed', ' · after #12')], null), [0, [], [at(0, 1)]], 'a killed milestone prints it and passes');
  assert.deepEqual(ms1([ms(1, 'active', '').replace('\n\n## No-gos', '\n   Owed: y — staging · after #12\n\n## No-gos')], null), [0, []], 'an Owed: line may say what it waits on');
  const closed = [ms(1, 'closed', ' · after #12', ' · after deploy'), ms(2, 'closed', ' · after #12'), ms(3, 'closed', '')];
  const both = [at(0, 1), at(1, 2)];
  assert.deepEqual(ms1(closed, '{ "ran-after": 3 }'), [0, [], both], 'at the recorded count: printed, and passes');
  assert.deepEqual(ms1(closed, '{ "ran-after": 4 }'), [0, [], both], 'below it');
  assert.deepEqual(ms1(closed, '{ "ran-after": 2 }'), [1, both, both], 'one above it, counted in lines across milestones');
  assert.deepEqual(ms1(closed, '{ "consolidation": 0 }'), [1, both, both], 'no key is a count of 0');
  assert.deepEqual(ms1(closed, null), [1, both, both], 'no file is a count of 0');
  for (const bad of ['{ "ran-after": "3" }', 'not json']) assert.deepEqual(ms1(closed, bad), [1, ['ci/baselines.json#ran-after/unreadable'], both], bad);
});

// #49: a closed milestone with no `## Consolidation` section is counted against `consolidation` in ci/baselines.json.
test('MS1 counts closed milestones with no Consolidation section: at or below the recorded count passes, above it or with no count fails, and a count nobody can read is never a pass', () => {
  const closed = (n) => `---\nid: M${n}\nstatus: closed\nappetite: 2026-0${n}-01..2026-0${n}-14\n---\n\n# M${n} — x\n\n## No-gos\n\n- Payments\n\n## Gate\n\n- green\n\n## Kill criteria\n\n- nobody books\n\n## Retro\n\nShipped.\n`;
  let fixes;
  const ms1 = (baselines) => {
    const dir = mkdtempSync(join(tmpdir(), 'ms-'));
    try {
      mkdirSync(join(dir, 'docs/milestones'), { recursive: true });
      mkdirSync(join(dir, 'ci'));
      for (const n of [1, 2]) writeFileSync(join(dir, `docs/milestones/M${n}.md`), closed(n));
      if (baselines !== null) writeFileSync(join(dir, 'ci/baselines.json'), baselines);
      const r = spawnSync(process.execPath, [join(SRC, 'ci/checks/meta/ms1-milestones.mjs'), dir], { encoding: 'utf8', env: { ...process.env, CHECK_JSON: '1' } });
      const json = JSON.parse(flat(r.stdout).split('\n').findLast((l) => l.startsWith('@@json ')).slice('@@json '.length));
      fixes = json.findings.map((f) => f.fix);
      return [r.status, json.findings.map((f) => f.where)];
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const both = ['M1.md#consolidation/missing', 'M2.md#consolidation/missing'];
  assert.deepEqual(ms1('{ "consolidation": 2 }'), [0, []], 'at the recorded count');
  assert.deepEqual(ms1('{ "consolidation": 3 }'), [0, []], 'below it');
  assert.deepEqual(ms1('{ "consolidation": 1 }'), [1, both], 'one above it');
  assert.deepEqual(ms1('{ "feature-fit": 0 }'), [1, both], 'no key is a count of 0');
  assert.deepEqual(ms1(null), [1, both], 'no file is a count of 0');
  for (const bad of ['{ "consolidation": "2" }', '{ "consolidation": null }', 'not json']) assert.deepEqual(ms1(bad), [1, ['ci/baselines.json#consolidation/unreadable']], bad);
  // The fix points at the number the file held, not at running sync again or restoring an older copy of the whole file.
  assert.deepEqual(fixes, ['Make ci/baselines.json a plain file of plain JSON, with the consolidation number that `git log -p ci/baselines.json` shows it held; raising it is the owner\'s call.']);
});

test('MS1 reads Consolidation as a reader sees it, and asks no project template for the heading', () => {
  const head = (status) => `---\nid: M1\nstatus: ${status}\nappetite: 2026-01-01..2026-01-14\n---\n\n# M1 — x\n\n## No-gos\n\n- Payments\n\n## Gate\n\n- green\n\n## Kill criteria\n\n- nobody books\n\n## Retro\n\nShipped.\n`;
  const ms1 = (files) => {
    const dir = mkdtempSync(join(tmpdir(), 'ms-'));
    try {
      mkdirSync(join(dir, 'docs/milestones'), { recursive: true });
      for (const [f, body] of Object.entries(files)) writeFileSync(join(dir, 'docs/milestones', f), body);
      const r = spawnSync(process.execPath, [join(SRC, 'ci/checks/meta/ms1-milestones.mjs'), dir], { encoding: 'utf8', env: { ...process.env, CHECK_JSON: '1' } });
      return JSON.parse(flat(r.stdout).split('\n').findLast((l) => l.startsWith('@@json ')).slice('@@json '.length)).findings.map((f) => f.where);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const quoted = '\n```md\n## Consolidation\n\nDone.\n```\n';
  assert.deepEqual(ms1({ 'M1.md': head('closed') + quoted }), ['M1.md#consolidation/missing'], 'a heading in a fence is not the section');
  assert.deepEqual(ms1({ 'M1.md': head('closed') + quoted + '\n## Consolidation\n' }), ['M1.md#consolidation/empty'], 'a quoted one does not stand in for the empty one');
  assert.deepEqual(ms1({ 'M1.md': head('closed') + '\n ## Consolidation\n' }), ['M1.md#consolidation/empty'], 'a heading indented under four spaces is still one');
  assert.deepEqual(ms1({ 'M1.md': head('closed') + '\n## Consolidation\n\nDeclined: one item.\n\t#TBD\n' }), ['M1.md#consolidation/empty'], 'an indented line that starts with # keeps its words');
  assert.deepEqual(ms1({ 'M1.md': head('closed') + '\n\t## Consolidation\n\nNone.\n' }), ['M1.md#consolidation/missing'], 'a tab-indented heading is code');
  // A heading a reader sees as code is not the section: one indented four spaces or a tab, in a fence or not.
  assert.deepEqual(ms1({ 'M1.md': head('closed') + '\n    ## Consolidation\n\nNone.\n' }), ['M1.md#consolidation/missing']);
  assert.deepEqual(ms1({ 'M1.md': head('closed') + '\n- item\n\n      ```\n      ## Consolidation\n\n      None.\n      ```\n' }), ['M1.md#consolidation/missing']);
  assert.deepEqual(ms1({ 'M1.md': head('closed') + '\n## Consolidation\n\n<!-- not done yet\n' }), ['M1.md#consolidation/empty'], 'an unclosed comment is no text');
  const old = readFileSync(join(SRC, 'docs/milestones/TEMPLATE.md'), 'utf8').replace(/\n## Consolidation\n[\s\S]*?(?=\n## |$)/, '\n');
  assert.doesNotMatch(old, /^## Consolidation/m);
  assert.deepEqual(ms1({ 'TEMPLATE.md': old }).filter((w) => w.includes('template')), [], 'a template from before the section');
});
