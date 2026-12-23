#!/usr/bin/env node
// commentCrossesHeading() (ci/checks/lib/markdown.mjs): section() removes every span from a `<!--` to the next
// `-->`, headings included, so a `<!--` in inline code and a `-->` further down run one section on into the next
// (#189). The predicate says when a span holds a heading-shaped line; P1 then reads nothing else in that body.
// repeatedHeadings() (#265) names the `## ` headings written twice; P1's heading-repeated-* fixtures hold the shapes as bodies.
// The P1 fixtures gate-comment-mark.md, gate-swallowed-heading.md and gate-hidden-section.md hold the same
// shapes as pull request bodies. Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import test from 'node:test';
import { commentCrossesHeading, repeatedHeadings, section } from '../ci/checks/lib/markdown.mjs';

const body = (...lines) => lines.join('\n');

test('an opener in inline code and a closer in a later section cross a heading', () => {
  const md = body('## One', 'covers a `<!--` in inline code', '', '## Two', 'ends at `-->`.', '', '## Three', 'three text');
  assert.equal(commentCrossesHeading(md), true);
  // What section() does with it, and why the predicate exists: One runs on into Two, and Two is gone.
  assert.equal(section(md, 'One', 2), 'covers a ``.');
  assert.equal(section(md, 'Two', 2), null);
});

test('a comment that holds a section, or a deeper heading, crosses a heading', () => {
  assert.equal(commentCrossesHeading(body('## One', 'x', '<!--', '## Two', '- `ci/verify.mjs` — the same', '-->')), true);
  assert.equal(commentCrossesHeading(body('## Two', '<!--', '### hidden', '- `ci/verify.mjs` — the same', '-->')), true);
  assert.equal(commentCrossesHeading(body('<!--', '## One', '-->', 'shown')), true);
});

test('a heading counts at every level, at any indent, alone, on the closer\'s line, and with CRLF', () => {
  for (const heading of ['## Two', '  ## Two', '\t## Two', ' ## Two', '# Two', '###### Two', '##', '## Two -->']) {
    assert.equal(commentCrossesHeading(body('## One', 'a <!-- b', heading, heading.endsWith('-->') ? 'd' : 'c --> d')), true, heading);
  }
  assert.equal(commentCrossesHeading(['## One', 'a <!-- b', '## Two', 'c --> d'].join('\r\n')), true);
});

test('a comment with no heading in it crosses nothing, and section() removes it', () => {
  const md = body('## One', 'kept <!-- gone --> kept', '<!--', 'gone', '```', 'pnpm verify', '```', '-->', '', '## Two <!-- a', 'b -->', '<!-- Closes #123 -->');
  assert.equal(commentCrossesHeading(md), false);
  assert.equal(section(md, 'One', 2), 'kept  kept');
  assert.equal(section(md, 'Two', 2), '');
  assert.equal(commentCrossesHeading(body('## One', 'a `<!--` with no closer', '## Two', 'b')), false);
  assert.equal(commentCrossesHeading(body('## One', '`-->` then <!-- a -->', '## Two', 'b')), false);
});

test('a line that only looks like a heading is not one', () => {
  for (const line of ['#123 is the issue', '#tag', '####### seven', 'a # b']) {
    assert.equal(commentCrossesHeading(body('## One', '<!--', line, '-->', 'shown')), false, line);
  }
  // The tail of the opener's line is not a line of its own.
  assert.equal(commentCrossesHeading(body('x <!-- ## not a heading', 'y -->')), false);
});

test('a repeated ## heading is found once, by text, ignoring case, spaces and closing hashes', () => {
  const md = body('## Cold review', 'a', '## cold  REVIEW  ', 'b', '  ## Cold review ##', 'c', '## Links', '## Verification', '## Verification');
  assert.deepEqual(repeatedHeadings(md).map((h) => [h.key, h.title, h.count]), [['cold review', 'Cold review', 3], ['verification', 'Verification', 2]]);
  assert.deepEqual(repeatedHeadings(md.replace(/\n/g, '\r\n')).map((h) => h.count), [3, 2]);
});

test('headings in a fence, a comment, an indented block, or at ### do not count', () => {
  const md = body('## One', '```', '## One', '```', '<!-- ## One -->', '    ## One', '\t## One', '### One', '### One', '##', '##', '##One', '##One');
  assert.deepEqual(repeatedHeadings(md), []);
  assert.deepEqual(repeatedHeadings(body('## One', '### Notes', 'a', '## Two', '### Notes')), []);
});

test('a leading --- block is shown by GitHub, so a heading in it counts', () => {
  assert.equal(repeatedHeadings(body('---', '## One', '---', '## One')).length, 1);
});

test('a comment opener with no closer hides no heading, and a long run of spaces is read in linear time', () => {
  assert.equal(repeatedHeadings(body('## One', 'x <!-- y', '## One', 'z')).length, 1);
  assert.equal(repeatedHeadings(body('## One', '<!-- closed -->', '## Two')).length, 0);
  const start = Date.now();
  repeatedHeadings(body('## a' + ' '.repeat(100000) + 'b', '## a' + '\t '.repeat(50000) + 'b', '## a' + '#'.repeat(100000) + 'b', '## a ' + '#'.repeat(100000) + 'b'));
  assert.ok(Date.now() - start < 1000);
});

// #612: status and K1 read questions from the same files, through docFiles().
test('docFiles: every docs/**/*.md but TEMPLATE.md, through no link, regular files only', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join, relative } = await import('node:path');
  const { docFiles } = await import('../ci/checks/lib/doc-files.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'docfiles-'));
  try {
    mkdirSync(join(dir, 'docs/features'), { recursive: true });
    mkdirSync(join(dir, 'outside'));
    writeFileSync(join(dir, 'docs/PRD.md'), '#');
    writeFileSync(join(dir, 'docs/TEMPLATE.md'), '#');
    writeFileSync(join(dir, 'docs/features/F-01.md'), '#');
    writeFileSync(join(dir, 'docs/features/notes.txt'), '#');
    writeFileSync(join(dir, 'outside/F-02.md'), '#');
    symlinkSync(join(dir, 'outside'), join(dir, 'docs/linked'));
    symlinkSync(join(dir, 'outside/F-02.md'), join(dir, 'docs/F-02.md'));
    assert.deepEqual(docFiles(dir).map((f) => relative(dir, f)).sort(), ['docs/PRD.md', 'docs/features/F-01.md']);
    assert.deepEqual(docFiles(join(dir, 'outside')), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// K1 on the past-skeleton frame with its parked lines swapped for `added`, FRAME.md reached through a link.
const linkedFrame = async (added) => {
  const { mkdtempSync, cpSync, renameSync, symlinkSync, readFileSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'k1-link-'));
  try {
    cpSync('ci/fixtures/known-bad/k1/past-skeleton', join(dir, 'p'), { recursive: true });
    const frame = join(dir, 'p', 'docs', 'product', 'FRAME.md');
    renameSync(frame, join(dir, 'FRAME.md'));
    const kept = readFileSync(join(dir, 'FRAME.md'), 'utf8').split('\n').filter((l) => !l.includes('[PARKED:'));
    writeFileSync(join(dir, 'FRAME.md'), `${kept.join('\n')}\n${added}\n`);
    symlinkSync(join(dir, 'FRAME.md'), frame);
    return spawnSync(process.execPath, ['ci/checks/meta/k1-frame.mjs', join(dir, 'p')], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test('K1 says a linked FRAME.md\'s parked questions were not read, and reads none of them (#612)', async () => {
  const r = await linkedFrame('[PARKED: which cities first?]');
  assert.match(r.stdout, /FRAME\.md#parked\/unread/);
  assert.match(r.stdout, /not a regular file at that exact name, or is reached through a link/);
  // A file that differs only in case is read, so the message never says it was not.
  assert.doesNotMatch(r.stdout, /were not read|does not list them/);
  // Read through the link, the marker above would be reported as incomplete.
  assert.doesNotMatch(r.stdout, /#parked\/(incomplete|deadline|unclosed)/);
  assert.equal(r.status, 1);
});

test('K1 reports no parked/unread for a linked FRAME.md with no parked marker', async () => {
  const r = await linkedFrame('No questions.');
  assert.match(r.stdout, /\(K1\)/);
  assert.doesNotMatch(r.stdout, /parked\/unread/);
});

test('K1 still fails an opener alone in inline code, and does not call it a question (#794)', async () => {
  const { mkdtempSync, cpSync, appendFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'k1-code-'));
  try {
    cpSync('ci/fixtures/known-bad/k1/past-skeleton', join(dir, 'p'), { recursive: true });
    appendFileSync(join(dir, 'p', 'docs', 'PRD.md'), '\nA question opens with `[PARKED:`.\n\nOr with ``[PARKED:``.\n\n[PARKED: which `map`?\n');
    const r = spawnSync(process.execPath, ['ci/checks/meta/k1-frame.mjs', join(dir, 'p')], { encoding: 'utf8' });
    assert.match(r.stdout, /inline code on docs\/PRD\.md:\d+ holds \[PARKED: with no closing \]/);
    assert.match(r.stdout, /if it is a question, take it out of the inline code and close it/);
    assert.equal(r.stdout.match(/inline code on docs\/PRD\.md:\d+ holds/g).length, 2);
    assert.match(r.stdout, /a parked question opens on docs\/PRD\.md:\d+ and has no closing/);
    assert.equal(r.stdout.match(/#parked\/unclosed/g).length, 3);
    assert.equal(r.status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
