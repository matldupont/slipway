#!/usr/bin/env node
// R1 (ci/checks/meta/r1-review-provenance.mjs) and the reader it shares with `pnpm status`
// (ci/checks/lib/review-header.mjs). PC1 covers the known-bad reviews, r1/bounded among them; these cover what a
// shipped fixture cannot hold: a link (symlinks are never shipped), a real `.git/` folder, and the time one long
// line takes (#322, #336). Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { MAX_LINE, quotedVersion, reviewedOf, reviewProvenance, unquote, versionOf } from '../ci/checks/lib/review-header.mjs';
import { assertGrowth, assertLinear, childMs } from './lib/growth.mjs';

const R1 = join(dirname(fileURLToPath(import.meta.url)), '..', 'ci', 'checks', 'meta', 'r1-review-provenance.mjs');
const LONG = 100_000;
const SPEC = '# Spec\n\nVersion: 0.2\n\nContent.\n';
const review = (path, version = 'Version: 0.2') => `# Review\n\nReviewed: ${path} @ 1a2b3c4\nVersion line: ${version}\n`;

// A throwaway project: `files` maps a path to its text, and `links` a path to what it points at.
const project = (files, links = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'r1-test-'));
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
  for (const [p, to] of Object.entries(links)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    symlinkSync(to, join(dir, p));
  }
  return dir;
};
const r1 = (dir) => {
  const r = spawnSync(process.execPath, [R1, dir], { encoding: 'utf8', env: { ...process.env, CHECK_JSON: '1' } });
  const line = r.stdout.split('\n').findLast((l) => l.startsWith('@@json '));
  return { status: r.status, out: r.stdout + r.stderr, findings: line ? JSON.parse(line.slice(7)).findings : [] };
};
// R1 on the project `files(n)` makes, its CPU time at n and 4n (scripts/lib/growth.mjs).
const r1Grows = (what, n, files) => {
  const dirs = [files(n), files(4 * n)].map((f) => project(f));
  try {
    const ms = (dir) => () => childMs([R1, dir]).ms;
    assertGrowth(what, ms(dirs[0]), ms(dirs[1]));
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
};

// --- the reviewed path ---

// The root is given through a link the test makes itself: a temporary folder is behind one on macOS only.
test('a plain file passes when the repository root is itself reached through a link', () => {
  const dir = project({ 'repo/docs/specs/a.md': SPEC, 'repo/docs/reviews/a.md': review('docs/specs/a.md') }, { linked: 'repo' });
  try {
    assert.notEqual(realpathSync(join(dir, 'linked')), join(dir, 'linked'));
    for (const root of [join(dir, 'repo'), join(dir, 'linked')]) {
      const r = r1(root);
      assert.equal(r.status, 0, r.out);
      assert.match(r.out, /^PASS: .* \(R1\)$/m);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a reviewed path that is a link, to a file, a folder or nothing, is target-missing and is not opened', () => {
  const dir = project(
    { 'docs/specs/a.md': SPEC, 'docs/reviews/file.md': review('docs/specs/link.md'), 'docs/reviews/folder.md': review('docs/linked'), 'docs/reviews/nothing.md': review('docs/specs/gone.md') },
    { 'docs/specs/link.md': 'a.md', 'docs/linked': 'specs', 'docs/specs/gone.md': 'not-there.md' },
  );
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.deepEqual(r.findings.map((f) => f.where), ['file', 'folder', 'nothing'].map((n) => `docs/reviews/${n}.md#provenance/target-missing`));
    for (const f of r.findings) assert.match(f.detail, /is a link, not a file/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// D-043 (#277): a review of a path that is gone retires when a current review names it. PC1 pins the rule and
// the limits a shipped fixture can hold (r1/moved); a link is not one of them.
test('a path that is not there under a linked folder is not gone: the review that names it retires nothing, while a plainly gone one retires', () => {
  const names = (...olds) => `${review('docs/specs/a.md')}${olds.map((o) => `Supersedes: docs/reviews/${o}.md\n`).join('')}`;
  const dir = project(
    { 'docs/specs/a.md': SPEC, 'docs/reviews/gone.md': review('docs/old/a.md', 'Version: 0.1'), 'docs/reviews/through.md': review('docs/linked/nope.md', 'Version: 0.1'), 'docs/reviews/new.md': names('gone', 'through') },
    { 'docs/linked': 'specs' },
  );
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.deepEqual(r.findings.map((f) => f.where).sort(), ['docs/reviews/new.md#provenance/supersedes-invalid', 'docs/reviews/through.md#provenance/target-missing']);
    assert.match(r.findings.find((f) => f.where.startsWith('docs/reviews/new.md')).detail, /Supersedes: docs\/reviews\/through\.md/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('no target-missing message tells the reader to fix the Reviewed: line or delete the review; each says when a review changes', () => {
  const dir = project(
    { 'docs/specs/a.md': SPEC, 'docs/reviews/gone.md': review('docs/old/a.md'), 'docs/reviews/folder.md': review('docs/specs'), 'docs/reviews/outside.md': review('../a.md'), 'docs/reviews/git.md': review('.git/config'), 'docs/reviews/slash.md': review('docs/specs/a.md/') },
  );
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.deepEqual(r.findings.map((f) => f.where).sort(), ['folder', 'git', 'gone', 'outside', 'slash'].map((n) => `docs/reviews/${n}.md#provenance/target-missing`));
    for (const f of r.findings) {
      assert.doesNotMatch(f.detail, /fix the Reviewed|delete the review|delete it|edit the review/i, f.detail);
      assert.match(f.detail, /; a review is not edited or deleted without the owner's yes$/, f.detail);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a reviewed path that passes through a linked folder is target-missing, though the file it reaches is a document', () => {
  const dir = project({ 'docs/specs/a.md': SPEC, 'docs/reviews/through.md': review('docs/linked/a.md') }, { 'docs/linked': 'specs' });
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.deepEqual(r.findings.map((f) => f.where), ['docs/reviews/through.md#provenance/target-missing']);
    assert.match(r.findings[0].detail, /docs\/linked\/a\.md is reached through a link/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a file inside git's own folder is target-missing under either spelling, though it exists and holds the version line", () => {
  const dir = project({ '.git/notes.md': SPEC, 'docs/reviews/lower.md': review('.git/notes.md'), 'docs/reviews/upper.md': review('docs/../.GIT/notes.md') });
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.deepEqual(r.findings.map((f) => f.where), ['lower', 'upper'].map((n) => `docs/reviews/${n}.md#provenance/target-missing`));
    for (const f of r.findings) assert.match(f.detail, /is inside \.git\//);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("git's own folder is refused under each spelling a filesystem is known to take for it, and a name that only starts like it is not", () => {
  const refused = ['.git', '.GIT', '.git.', '.git ', '.git. .', 'GIT~1', 'git~1', '.g\u200cit', '.g\u200dit', '.gi\ufe0ft', '\ufeff.git'];
  const files = { 'docs/specs/a.md': SPEC, '.github/a.md': SPEC, '.gitx/a.md': SPEC, 'docs/reviews/ok-1.md': review('.github/a.md'), 'docs/reviews/ok-2.md': review('.gitx/a.md') };
  refused.forEach((seg, i) => {
    files[`docs/reviews/r${String(i).padStart(2, '0')}.md`] = review(`"${seg}/a.md"`);
    files[`docs/reviews/s${String(i).padStart(2, '0')}.md`] = review(`"docs/${seg}/a.md"`);
  });
  const dir = project(files);
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.equal(r.findings.length, refused.length * 2, r.out);
    for (const f of r.findings) assert.match(f.detail, /is inside \.git\//, f.where);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- the files R1 and `pnpm status` open (#341) ---

const STATUS = join(dirname(R1), '..', '..', 'status.mjs');
const statusOf = (dir) => {
  const r = spawnSync(process.execPath, [STATUS, dir], { encoding: 'utf8' });
  return r.stdout + r.stderr;
};
const PRD = '# Acme\n\nVersion: 0.3.0\nStatus: approved\n\nBody.\n';
const prdReview = (path = 'docs/PRD.md') => review(path, 'Version: 0.3.0');

test('a review that is a link, or that sits behind a linked folder, is a finding and is not read', () => {
  const dir = project(
    { 'docs/specs/a.md': SPEC, 'real/r.md': review('docs/specs/a.md') },
    { 'docs/reviews/link.md': '../../real/r.md', 'docs/reviews-real/x': 'y' },
  );
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.deepEqual(r.findings.map((f) => f.where), ['docs/reviews/link.md#provenance/review-unreadable']);
    assert.match(r.findings[0].detail, /is a link, not a file/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('docs/PRD.md that is a link, or a folder, is a finding in R1', () => {
  const asLink = project({ 'real.md': PRD }, { 'docs/PRD.md': '../real.md' });
  const asFolder = project({ 'docs/PRD.md/keep.md': 'x' });
  try {
    for (const [dir, why] of [[asLink, /is a link, not a file/], [asFolder, /is not a regular file/]]) {
      const r = r1(dir);
      assert.equal(r.status, 1, r.out);
      assert.deepEqual(r.findings.map((f) => f.where), ['docs/PRD.md#prd/not-a-file']);
      assert.match(r.findings[0].detail, why);
    }
  } finally {
    rmSync(asLink, { recursive: true, force: true });
    rmSync(asFolder, { recursive: true, force: true });
  }
});

test('`pnpm status` does not read a PRD or a review that R1 refuses', () => {
  const real = project({ 'docs/PRD.md': PRD, 'docs/reviews/r.md': prdReview() });
  const linked = project({ 'real/PRD.md': PRD, 'real/r.md': prdReview() }, { 'docs/PRD.md': '../real/PRD.md', 'docs/reviews/r.md': '../../real/r.md' });
  const linkedReview = project({ 'docs/PRD.md': PRD, 'real/r.md': prdReview() }, { 'docs/reviews/r.md': '../../real/r.md' });
  try {
    assert.match(statusOf(real), /review: r\.md/);
    assert.doesNotMatch(statusOf(linked), /PRD: approved|0\.3\.0/);
    assert.match(statusOf(linkedReview), /review: none for this version/);
  } finally {
    for (const d of [real, linked, linkedReview]) rmSync(d, { recursive: true, force: true });
  }
});

test('R1 lists at most 10 Supersedes: findings for one review, then one that counts the rest', () => {
  const lines = Array.from({ length: 25 }, (_, i) => `Supersedes: docs/reviews/gone-${i}.md`).join('\n');
  const dir = project({ 'docs/specs/a.md': SPEC, 'docs/reviews/a.md': `${review('docs/specs/a.md')}${lines}\n` });
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.equal(r.findings.length, 11, r.out);
    assert.match(r.findings[10].detail, /15 more Supersedes: lines are not listed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a reviewed path counts as the PRD only when it normalises to docs/PRD.md', () => {
  const dir = project({ 'docs/PRD.md': PRD, 'other/docs/PRD.md': PRD, 'docs/reviews/a.md': prdReview('other/docs/PRD.md') });
  const same = project({ 'docs/PRD.md': PRD, 'docs/reviews/a.md': prdReview('./docs/../docs/PRD.md') });
  try {
    assert.deepEqual(r1(dir).findings.map((f) => f.where), ['docs/PRD.md#review/missing']);
    assert.equal(r1(same).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(same, { recursive: true, force: true });
  }
});

// --- the document's version line (#403) ---

const REMEDY = "review the current version (/review-doc) and name this file in that review's Supersedes: line";
const stale = (r, file) => r.findings.find((f) => f.where === `docs/reviews/${file}#provenance/stale`)?.detail;

test("a stale finding names one remedy, the fresh review process/intake.md allows, and never an edit to the review", () => {
  const dir = project({
    'docs/specs/a.md': SPEC,
    'docs/specs/plain.md': '# Spec\n\nContent.\n',
    'docs/reviews/a.md': review('docs/specs/a.md', 'Version: 0.1'),
    'docs/reviews/plain.md': review('docs/specs/plain.md', 'Version: 0.1'),
  });
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.equal(stale(r, 'a.md'), `"Version: 0.1" is not the Version: line of docs/specs/a.md — the document moved on, or the line was written from memory: ${REMEDY}`);
    assert.equal(stale(r, 'plain.md'), `"Version: 0.1" is not in docs/specs/plain.md — the document moved on, or the line was written from memory: ${REMEDY}`);
    assert.doesNotMatch(r.out, /copy the line|edit|delete/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a document with more than one `Version:` line is a finding, once, and a review of it is told to wait for the document', () => {
  const dir = project({
    'docs/specs/a.md': '# Spec\n\nVersion: 0.1\nVersion: 0.2\n',
    'docs/reviews/new.md': review('docs/specs/a.md'),
    'docs/reviews/old.md': review('./docs/specs/a.md', 'Version: 0.1'),
  });
  try {
    const r = r1(dir);
    assert.deepEqual(r.findings.map((f) => f.where).sort(), ['docs/reviews/new.md#provenance/stale', 'docs/reviews/old.md#provenance/stale', 'docs/specs/a.md#document/version-lines']);
    assert.equal(stale(r, 'new.md'), 'docs/specs/a.md has 2 lines starting `Version:` (see its document/version-lines finding), so "Version: 0.2" is not compared with any of them: this review is read again once the document has one');
    assert.equal(r.findings.find((f) => f.where === 'docs/specs/a.md#document/version-lines').detail, 'docs/specs/a.md has 2 lines starting `Version:`, and nothing says which is its version line, so no review of it is current: leave the current one as the only line that starts that way');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a review of a document with no `Version:` line is current while the line it quotes is anywhere in the text, as before', () => {
  const dir = project({ 'docs/specs/a.md': '# Spec\n\n- 2026-01-01 · ADDED · the spec\n', 'docs/reviews/a.md': review('docs/specs/a.md', 'ADDED · the spec') });
  try {
    assert.equal(r1(dir).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('R1 and `pnpm status` count the same reviews of the PRD: one that quotes its version line, and no other', () => {
  const moved = '# Acme\n\nVersion: 0.4.0\nStatus: approved\n\nBody.\n\n## Change log\n\n- 0.4.0 · was "Version: 0.3.0"\n';
  const longer = '# Acme\n\nVersion: 0.3.0-rc.1\nStatus: approved\n\nBody.\n';
  const two = '# Acme\n\nVersion: 0.3.0\nStatus: approved\n\nBody.\n\nVersion: 0.2.0\n';
  const cases = [
    { prd: PRD, reviewed: true, wheres: [] },
    { prd: moved, reviewed: false, wheres: ['docs/PRD.md#review/missing', 'docs/PRD.md#review/owed', 'docs/reviews/r.md#provenance/stale'] },
    { prd: longer, reviewed: false, wheres: ['docs/PRD.md#review/missing', 'docs/PRD.md#review/owed', 'docs/reviews/r.md#provenance/stale'] },
    { prd: two, reviewed: false, wheres: ['docs/PRD.md#document/version-lines', 'docs/PRD.md#review/missing', 'docs/reviews/r.md#provenance/stale'] },
  ];
  for (const { prd, reviewed, wheres } of cases) {
    const dir = project({ 'docs/PRD.md': prd, 'docs/reviews/r.md': prdReview() });
    try {
      assert.deepEqual(r1(dir).findings.map((f) => f.where).sort(), wheres, prd);
      assert.match(statusOf(dir), reviewed ? /review: r\.md/ : /review: none for this version/, prd);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

// The PRD's version is read by a pattern whose `^` follows every line break. The comparison reads the same lines, and
// a review of the PRD still has to name that version, so this site is never looser than it was before #403.
test('a review that does not quote the PRD version line is no review of it, whatever line break stands before that line', () => {
  const at = String.fromCodePoint;
  for (const brk of ['\r', at(0x2028), at(0x2029), '\r\n', '\n']) {
    const prd = `# Acme\n${brk}Version: 0.4.0\nStatus: approved\n\nBody.\n\n- 0.4.0 · was "Version: 0.3.0"\n`;
    for (const quoted of ['Version: 0.3.0', 'Acme']) {
      const dir = project({ 'docs/PRD.md': prd, 'docs/reviews/r.md': review('docs/PRD.md', quoted) });
      try {
        assert.deepEqual(r1(dir).findings.map((f) => f.where).sort(), ['docs/PRD.md#review/missing', 'docs/PRD.md#review/owed', 'docs/reviews/r.md#provenance/stale'], JSON.stringify([brk, quoted]));
        assert.match(statusOf(dir), /review: none for this version/, JSON.stringify([brk, quoted]));
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }
});

test("a review that copies the version line is current under each reading of it: as written, without emphasis marks, without quote marks", () => {
  // A review's header drops `**` and the quote marks around its value, so the document's line is read both ways too.
  for (const [line, quoted] of [['Version: 0.2', 'Version: 0.2'], ['Version: **0.2**', 'Version: **0.2**'], ['Version: "0.2"', 'Version: "0.2"'], ['Version: 0.2  ', 'Version: 0.2']]) {
    const dir = project({ 'docs/specs/a.md': `# Spec\n\n${line}\n`, 'docs/reviews/a.md': review('docs/specs/a.md', quoted) });
    try {
      assert.equal(r1(dir).status, 0, line);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('a byte-order mark before a first-line `Version:` line does not hide it', () => {
  const doc = `${String.fromCodePoint(0xfeff)}Version: 0.2\n\n- was "Version: 0.1"\n`;
  assert.equal(quotedVersion(doc, 'Version: 0.1'), 'stale');
  assert.equal(quotedVersion(doc, 'Version: 0.2'), 'current');
});

test('only a line that starts `Version:` is a version line: a line that merely reads like one changes nothing', () => {
  const looks = ['```yaml\nversion: 3\n```', '- version: integer', '## Version: history', '**Version:** 0.1', ' Version: 0.1'];
  for (const extra of looks) {
    const dir = project({ 'docs/specs/a.md': `${SPEC}\n${extra}\n`, 'docs/reviews/a.md': review('docs/specs/a.md') });
    try {
      assert.equal(r1(dir).status, 0, extra);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

// The clause main had at the PRD site decides alone here: the review copies the line, and does not name the version
// as the PRD's pattern reads it. It was `review/missing` before #403 and still is.
test('a review of the PRD still has to name its version as R1 reads it, as before', () => {
  const dir = project({ 'docs/PRD.md': '# Acme\n\nVersion: "0.3.0"\nStatus: approved\n', 'docs/reviews/r.md': review('docs/PRD.md', 'Version: "0.3.0"') });
  try {
    assert.deepEqual(r1(dir).findings.map((f) => f.where), ['docs/PRD.md#review/missing']);
    assert.match(statusOf(dir), /review: none for this version/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a document with no `Version:` line is split as before: a line that ends in another line break is no whole line of it', () => {
  const dir = project({
    'docs/specs/a.md': '# Spec\r\rv1\rmore\r',
    'docs/reviews/new.md': `${review('docs/specs/a.md', 'v1')}Supersedes: docs/reviews/old.md\n`,
    'docs/reviews/old.md': review('docs/specs/a.md', 'v0'),
  });
  try {
    assert.deepEqual(r1(dir).findings.map((f) => f.where).sort(), ['docs/reviews/new.md#provenance/supersedes-invalid', 'docs/reviews/old.md#provenance/stale']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a current review retires an older one in a document whose lines end in another line break', () => {
  const brk = String.fromCodePoint(0x2028);
  const dir = project({
    'docs/specs/a.md': ['# Spec', '', 'Version: 0.2', ''].join(brk),
    'docs/reviews/new.md': `${review('docs/specs/a.md')}Supersedes: docs/reviews/old.md\n`,
    'docs/reviews/old.md': review('docs/specs/a.md', 'Version: 0.1'),
  });
  try {
    assert.equal(r1(dir).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a PRD with more than one `Version:` line is a finding with no review of it on file', () => {
  const dir = project({ 'docs/PRD.md': '# Acme\n\nVersion: 0.3.0\nVersion: 0.2.0\nStatus: draft\n' });
  try {
    assert.deepEqual(r1(dir).findings.map((f) => f.where), ['docs/PRD.md#document/version-lines']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('quotedVersion reads a document of 100,000 `Version:` lines, and one 100,000-character line, in time that grows with its length', () => {
  const many = (n) => 'Version: 1\n'.repeat(n);
  assert.equal(quotedVersion(many(LONG), 'Version: 1'), 'unreadable');
  const read = (doc) => quotedVersion(doc, 'Version: 1');
  assertLinear('a document of `Version:` lines', LONG / 4, many, read);
  const marks = ['*', ' ', '"', '> ', '`', String.fromCodePoint(0x200b)];
  for (const make of marks.flatMap((m) => [(n) => `Version: ${m.repeat(n)}x`, (n) => `Version: 2\n${m.repeat(n)}x`])) {
    assert.equal(read(make(LONG)), 'stale');
    assertLinear(`a line of ${JSON.stringify(make(1))}`, LONG / 4, make, read);
  }
});

// --- the time one line takes ---

// The shapes that took seconds before: a run of quote marks inside a line, a run of spaces after `Reviewed:` with
// no ` @ ` behind it, a run of spaces before a `Version line:` value that holds a lone CR.
const quotes = (n) => `x${'"'.repeat(n)}y`;
const noAt = (n) => `Reviewed: a${' '.repeat(n)}b`;
const loneCr = (n) => `Version line:${' '.repeat(n)}a\rb`;

// The long lines come before the version line: R1 stops comparing at the first line that matches.
test('R1 reads a reviewed document with a 100,000-character line in time that grows with its length', () => {
  const files = (n) => ({ 'docs/specs/a.md': `# Spec\n\n${quotes(n)}\n${noAt(n)}\n${loneCr(n)}\n\nVersion: 0.2\n`, 'docs/reviews/a.md': review('docs/specs/a.md') });
  const dir = project(files(LONG));
  try {
    const r = r1(dir);
    assert.equal(r.status, 0, r.out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  r1Grows('R1 on a reviewed document of long lines', LONG / 4, files);
});

test('R1 reports a review whose header line is 100,000 characters long, names the line, and takes time that grows with its length', () => {
  const files = (n) => ({ 'docs/specs/a.md': SPEC, 'docs/reviews/a.md': `# Review\n\n${noAt(n)}\nVersion line: Version: 0.2\n` });
  const dir = project(files(LONG));
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.deepEqual(r.findings.map((f) => f.where), ['docs/reviews/a.md#provenance/missing']);
    assert.match(r.findings[0].detail, new RegExp(`line 3 of this file is in the header and over ${MAX_LINE} characters`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  r1Grows('R1 on a review with a long header line', LONG / 4, files);
});

test('reviewProvenance reads a header with 100,000-character lines in time that grows with their length, and reads none of them', () => {
  const text = (n) => `# Review\n\n${noAt(n)}\n${loneCr(n)}\nSupersedes: ${quotes(n)}\nReviewed: docs/specs/a.md @ 1a2b3c4\n`;
  assert.deepEqual(reviewProvenance(text(LONG)), { reviewed: { path: 'docs/specs/a.md', ref: '1a2b3c4' }, version: null, supersedes: [], unread: [3, 4, 5], unreadSupersedes: [5] });
  assertLinear('reviewProvenance()', LONG / 4, text, reviewProvenance);
});

// The limit alone would pass the tests above: each reader is also timed on a long line it is handed directly.
test('each reader of a line is linear without the limit', () => {
  for (const [name, fn, make] of [['unquote', unquote, quotes], ['reviewedOf', reviewedOf, noAt], ['versionOf', versionOf, loneCr]]) assertLinear(name, LONG / 4, make, fn);
  assert.equal(unquote(quotes(LONG)), quotes(LONG));
  assert.equal(reviewedOf(noAt(LONG)), null);
  assert.equal(versionOf(loneCr(LONG)), null);
  assert.deepEqual(reviewedOf(`Reviewed: a${' '.repeat(LONG)}@ b`), { path: 'a', ref: 'b' });
});

// --- the readers read what the patterns they replace read ---

const WAS = {
  unquote: (s) => s.trim().replace(/^[`'"]+|[`'"]+$/g, ''),
  reviewed: (l) => {
    const m = l.match(/^Reviewed:\s*(.+?)\s+@\s+(\S+)/);
    return m ? { path: WAS.unquote(m[1]), ref: m[2] } : null;
  },
  version: (l) => (l.match(/^Version line:\s*(.+)$/) ?? [])[1] ?? null,
};

test('the readers agree with the patterns they replace on every ordinary line', () => {
  const values = ['docs/a.md', '`docs/a.md`', '"docs/a b.md"', "'x'", '``', '"', 'a @ b', 'a@b', 'a  @  b  c', 'a @ b @ c', 'a @', 'a\t@\tb', 'a \r b @ c', 'a\rb @ c', 'a @ b\rc', 'Version: 0.2', '"Version: 0.2', "it's", 'x\u2028y @ z', ''];
  for (const v of values) {
    assert.equal(unquote(v), WAS.unquote(v), JSON.stringify(v));
    for (const gap of ['', ' ', '   ', '\t']) {
      const r = `Reviewed:${gap}${v}`.trim();
      assert.deepEqual(reviewedOf(r), WAS.reviewed(r), JSON.stringify(r));
      const l = `Version line:${gap}${v}`.trim();
      assert.equal(versionOf(l), WAS.version(l), JSON.stringify(l));
    }
  }
  for (const other of ['Reviewed', 'reviewed: a @ b', ' Reviewed: a @ b', 'Version line', 'Supersedes: a']) {
    assert.equal(reviewedOf(other), null);
    assert.equal(versionOf(other), null);
  }
});

test('where the readers differ from the old patterns: a `Reviewed:` line with nothing before its ` @ ` names no path', () => {
  assert.deepEqual(WAS.reviewed('Reviewed:  @ b'), { path: '', ref: 'b' });
  assert.equal(reviewedOf('Reviewed:  @ b'), null);
});

// --- a version move leaves reviews stale (#671) ---

const movedSpec = {
  'docs/features/a.md': '# Spec\n\nVersion: 0.4\n',
  'docs/reviews/1.md': review('docs/features/a.md', 'Version: 0.1'),
  'docs/reviews/2.md': review('docs/other.md', 'Version: 0.1'),
  'docs/reviews/3.md': review('docs/features/a.md', 'Version: 0.2'),
  'docs/reviews/4.md': review('docs/features/a.md', 'Version: 0.3'),
  'docs/other.md': '# Other\n\nVersion: 0.2\n',
};

test("R1 leads each moved document's stale lines with one review/owed finding that counts them", () => {
  const dir = project(movedSpec);
  try {
    const r = r1(dir);
    assert.equal(r.status, 1, r.out);
    assert.deepEqual(r.findings.map((f) => f.where), [
      'docs/features/a.md#review/owed',
      ...[1, 3, 4].map((n) => `docs/reviews/${n}.md#provenance/stale`),
      'docs/other.md#review/owed',
      'docs/reviews/2.md#provenance/stale',
    ]);
    assert.equal(r.findings[0].detail, 'docs/features/a.md has no review of its version 0.4, so a review of it is owed.');
    assert.equal(r.findings[0].fix, 'Run /review-doc docs/features/a.md and name each of the 3 reviews below in its own `Supersedes:` line to clear them.');
    assert.equal(r.findings[4].fix, 'Run /review-doc docs/other.md and name the review below in a `Supersedes:` line to clear it.');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the fix R1 gives clears every stale line, and a current review that names none leaves no review/owed', () => {
  const current = review('docs/features/a.md', 'Version: 0.4');
  const naming = `${current}${[1, 3, 4].map((n) => `Supersedes: docs/reviews/${n}.md\n`).join('')}`;
  const one = Object.fromEntries(Object.entries(movedSpec).filter(([p]) => p !== 'docs/other.md' && p !== 'docs/reviews/2.md'));
  const fixed = project({ ...one, 'docs/reviews/5.md': naming });
  const unnamed = project({ ...one, 'docs/reviews/5.md': current });
  try {
    assert.equal(r1(fixed).status, 0);
    assert.deepEqual(r1(unnamed).findings.map((f) => f.where), [1, 3, 4].map((n) => `docs/reviews/${n}.md#provenance/stale`));
    const out = statusOf(unnamed);
    assert.match(out, /^\*\*Next:\*\* /m);
    assert.doesNotMatch(out, /Review owed/);
  } finally {
    rmSync(fixed, { recursive: true, force: true });
    rmSync(unnamed, { recursive: true, force: true });
  }
});

test('`pnpm status` puts the owed review first in Needs attention, ahead of In parallel, once per document', () => {
  const dir = mkdtempSync(join(tmpdir(), 'r1-test-'));
  try {
    cpSync(join(dirname(R1), '..', '..', 'fixtures', 'status', 'feature-review-owed'), dir, { recursive: true });
    const out = statusOf(dir);
    const lines = out.split('\n');
    const at = lines.indexOf('## Needs attention');
    assert.ok(lines[at + 2].startsWith('- (fresh session) Review owed: docs/features/walks.md has no review of version 0.2. Fix: run /review-doc docs/features/walks.md in a fresh session, naming the earlier review in a Supersedes: line. '), lines[at + 2]);
    assert.match(lines[at + 2], /It blocks the feature's build tickets\./);
    assert.ok(out.indexOf('**In parallel:**') > out.indexOf('Review owed:'), out);
    assert.doesNotMatch(out, /Run \/review-doc docs\/features\/walks\.md in a fresh session\. F-/);
    assert.equal(out.split('## Needs attention').length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a long or unusual path never goes into the command, and every new sentence stays within 160 characters', () => {
  const long = 'docs/features/offline-first-synchronisation-and-conflict-handling-for-shared-lists.md';
  const odd = 'docs/features/a && touch x.md';
  const doc = '# S\n\nVersion: 0.2\n';
  const old = (path) => review(path, 'Version: 0.1');
  const dir = project({ [long]: doc, [odd]: doc, 'docs/reviews/1.md': old(long), 'docs/reviews/2.md': old(odd) });
  try {
    const owed = r1(dir).findings.filter((f) => f.where.endsWith('#review/owed'));
    assert.equal(owed.length, 2);
    for (const f of owed) {
      assert.equal(f.fix, 'Run /review-doc on the document named above and name the review below in a `Supersedes:` line to clear it.');
      assert.ok(f.detail.length <= 160 && f.fix.length <= 160, f.detail);
    }
    const lines = statusOf(dir).split('\n').filter((l) => l.includes('Review owed:'));
    assert.equal(lines.length, 2);
    for (const l of lines) {
      assert.match(l, /Fix: run \/review-doc on it in a fresh session, naming the earlier review/);
      assert.doesNotMatch(l, /touch x/);
      for (const s of l.slice(l.indexOf('Review owed:')).split(/(?<=\.) (?=[A-Z])/)) assert.ok(s.length <= 160, s);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the owed line covers the PRD and any other reviewed document, keeps an unusual feature doc\'s id, and names no version it cannot read', () => {
  const dir = project({
    'docs/PRD.md': '# Acme\n\nVersion: 0.4.0\nStatus: draft\n\nBody.\n',
    'docs/features/My Feature.md': '# F-7 — Mine\n\nVersion: 1.0-rc2\n',
    'docs/specs/x.md': '# S\n\nVersion: 0.2\n',
    'docs/specs/none.md': '# No version\n',
    'docs/reviews/p.md': review('docs/PRD.md', 'Version: 0.3.0'),
    'docs/reviews/f.md': review('docs/features/My Feature.md', 'Version: 0.9'),
    'docs/reviews/x.md': review('docs/specs/x.md', 'Version: 0.1'),
    'docs/reviews/n.md': review('docs/specs/none.md', 'Version: 0.1'),
  });
  try {
    const out = statusOf(dir);
    const owed = out.split('\n').filter((l) => l.includes('Review owed:'));
    assert.equal(owed.length, 3, out);
    assert.ok(owed.some((l) => l.includes('Review owed: docs/PRD.md has no review of version 0.4.0.')), out);
    assert.ok(owed.some((l) => l.includes('the doc for F-7 (a file with an unusual name) has no review of its current Version: line.')), out);
    assert.ok(owed.some((l) => l.includes('Review owed: docs/specs/x.md has no review of version 0.2.') && l.endsWith('It blocks nothing status tracks. It waits on nothing.')), out);
    assert.doesNotMatch(out, /Run \/review-doc docs\/PRD\.md in a fresh session\. PRD/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('status survives a Needs attention list too long for one call while a review is owed again', () => {
  const dir = project({
    'docs/specs/x.md': '# S\n\nVersion: 0.2\n',
    'docs/reviews/x.md': review('docs/specs/x.md', 'Version: 0.1'),
    'docs/q.md': '[NEEDS CLARIFICATION: q]\n'.repeat(140_000),
  });
  try {
    const r = spawnSync(process.execPath, [STATUS, dir], { encoding: 'utf8', maxBuffer: 1 << 28 });
    assert.equal(r.status, 0, r.stderr.slice(0, 500));
    assert.match(r.stdout, /Review owed: docs\/specs\/x\.md/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the longest detail stays within 160 characters, says when it left characters out, and cuts no suffixed version', () => {
  const long = `docs/specs/${'a'.repeat(80)}.md`;
  const hidden = `docs/specs/x${String.fromCodePoint(0x200b)}.md`;
  const dir = project({
    [long]: '# S\n\nVersion: 1234.1234.1234.1234\n',
    [hidden]: '# S\n\nVersion: 1.0-rc2\n',
    'docs/reviews/1.md': review(long, 'Version: 0.1'),
    'docs/reviews/2.md': review(hidden, 'Version: 0.1'),
  });
  try {
    const owed = r1(dir).findings.filter((f) => f.where.endsWith('#review/owed'));
    assert.equal(owed.length, 2);
    for (const f of owed) assert.ok(f.detail.length <= 160, `${f.detail.length}: ${f.detail}`);
    assert.ok(owed.some((f) => f.detail.includes('[hidden characters left out] has no review of its current Version: line,')), JSON.stringify(owed));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('status reads no reviewed document inside git\'s folder, however its case is written', () => {
  const dir = project({ '.GIT/x.md': '# S\n\nVersion: 7.7\n', 'docs/reviews/1.md': review('.GIT/x.md', 'Version: 0.1') });
  try {
    const out = statusOf(dir);
    assert.match(out, /^\*\*Next:\*\* /m);
    assert.doesNotMatch(out, /Review owed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
