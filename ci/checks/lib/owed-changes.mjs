#!/usr/bin/env node
// The OWED lines of D-063 whose issue is no longer open and that no `OWED cleared` line follows (#798). /close-milestone
// runs it before it closes a milestone. It reads GitHub, so no check and no part of `pnpm meta` runs it (D-022):
//
//   node ci/checks/lib/owed-changes.mjs [root]
//
// Read in every file readFeatureFiles() lists, on every line, whatever it sits in: a comment, a fence or a heading that
// hides a line from a reader would hide a debt from the close, so nothing is skipped (visible(), feature-docs.mjs):
//
//   - <date> · OWED · <section> still owes <check> · #<issue>        or <owner/name>#<issue>
//   - <date> · OWED cleared · <section> · #<PR>
//
// A cleared line answers the nearest OWED line above it for the same section that none has answered. An item may run on
// over indented lines. The template's own two lines, unfilled, are skipped. A list item with OWED right after a
// separator that is not one of these two forms (indented, bold, another bullet, two issues) is not read, and says so. A
// cleared line inside a comment or a fence clears nothing, since a reader still sees the debt: it is not read either.
//
// Exit 0: nothing named. Exit 1: each line named needs its check settled. Exit 2: a line, a file or an issue could not be
// read, so nothing is known about it; what was found is printed too. The only call is `gh issue view`, on the project's
// own `Issue repo`: a line naming another repository is not read, and says so.

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { realGh, settings } from '../../work-order.mjs';
import { readFeatureFiles, visible } from './feature-docs.mjs';
import { escapeControl, excerpt, EXIT } from './report.mjs';

const OWED = /^- \S+ · OWED · (.+?) still owes (.+) · ([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)?#([1-9]\d{0,8})$/;
const CLEARED = /^- \S+ · OWED cleared · (.+) · (?:[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)?#[1-9]\d{0,8}$/;

const TEMPLATE = /^- <date> · OWED (?:· <section> still owes <check> · #<issue>|cleared · <section> · #(?:PR|<PR>))$/;
const ITEM = /^[ \t>]*(?:[-*+]|\d{1,9}[.)])[ \t]/;
// OWED as a field of its own, after a date or a separator and maybe in bold or code: what a hand-written OWED line keeps.
// In lower case, or first in its item, it needs a separator after it too, so a sentence about `Owed:` lines is not one.
const BEFORE = String.raw`(?:[·•・|] ?| - |\d{4}-\d\d-\d\d[: ]*|<date> ?)[*_\x60~]*`;
const AFTER = String.raw`(?: cleared)?[*_\x60~]* ?(?:[·•・|]|- )`;
const FIELD = new RegExp(`${BEFORE}(?:OWED\\b|[Oo]wed${AFTER})|${ITEM.source}[*_\\x60~]*OWED${AFTER}`);
const REF = /· ?[A-Za-z0-9._/-]*#\d/g;

// Whether each line of a text sits in a comment or a fence, by index, the lines split as visible() splits them. Read from
// the text as written: a comment opens where GitHub hides one, at a line's start, and what nothing closes runs to the end.
function hiddenLines(md) {
  let fence = null;
  let comment = false;
  return md.split(/\r\n|\r|\n/).map((line) => {
    if (fence) {
      const mark = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/)?.[1];
      if (mark && mark[0] === fence[0] && mark.length >= fence.length) fence = null;
      return true;
    }
    if (comment || /^ {0,3}<!--/.test(line)) {
      comment = !line.includes('-->');
      return true;
    }
    fence = line.match(/^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/)?.[1] ?? null;
    return fence !== null;
  });
}

// The list items of a text, each `{ line, hidden }` on one line: an indented line that starts no item of its own runs on
// from the one above. `hidden` is true when any line of it sits in a comment or a fence.
function items(md) {
  const hidden = hiddenLines(md);
  const out = [];
  let open = false;
  for (const { line: n, text } of visible(md)) {
    if (ITEM.test(text)) out.push({ line: text.trimEnd(), hidden: hidden[n - 1] });
    else if (open && /^\s+\S/.test(text)) {
      out.at(-1).line += ` ${text.trim()}`;
      out.at(-1).hidden ||= hidden[n - 1];
    } else {
      open = false;
      continue;
    }
    open = true;
  }
  return out.map((i) => ({ ...i, line: i.line.replace(/\s+/g, ' ') }));
}

// A doc's OWED lines that no cleared line answers: `{ section, check, repo, issue }`, or `{ unreadable }` with the line,
// `hiddenClear` true when it is a cleared line in a comment or a fence.
export function unclearedLines(md) {
  const owed = [];
  for (const { line, hidden } of items(md)) {
    if (TEMPLATE.test(line)) continue;
    const one = (line.match(REF) ?? []).length === 1;
    const cleared = one && line.match(CLEARED);
    const m = one && line.match(OWED);
    if (cleared && hidden) owed.push({ unreadable: line, hiddenClear: true });
    else if (cleared) {
      const at = owed.findLastIndex((o) => o.section === cleared[1]);
      if (at >= 0) owed.splice(at, 1);
    } else if (m) owed.push({ section: m[1], check: m[2], repo: m[3] ?? null, issue: Number(m[4]) });
    else if (FIELD.test(line)) owed.push({ unreadable: line });
  }
  return owed;
}

// What the docs under `root` still owe on an issue that is not open: `{ named, unread, open, docs }`, the first two as lines
// to print, `open` a count and `docs` how many files were read. `gh` runs one gh command and returns its output, or throws.
export function owedChanges(root, gh, repo) {
  const named = [];
  const unread = [];
  let open = 0;
  let docs = 0;
  for (const f of readFeatureFiles(root)) {
    if (!f.regular) {
      unread.push(`${f.path}: not a plain ${f.folder ? 'folder' : 'file'}, so it was not read`);
      continue;
    }
    docs++;
    for (const o of unclearedLines(f.md)) {
      if (o.unreadable) {
        const quote = `${f.path}: "${excerpt(o.unreadable, 100)}"`;
        unread.push(o.hiddenClear ? `${quote}: a cleared line inside a comment or a fence clears nothing: move it out or delete it` : `${quote} is not \`- <date> · OWED · <section> still owes <check> · #<issue>\` or its cleared line`);
        continue;
      }
      const ref = `${o.repo ?? ''}#${o.issue}`;
      const what = `${f.path}: section "${excerpt(o.section)}" still owes "${excerpt(o.check)}"`;
      if (o.repo && o.repo.toLowerCase() !== repo.toLowerCase()) {
        unread.push(`${what} on ${ref}, in a repository other than Issue repo`);
        continue;
      }
      let issue;
      try {
        issue = JSON.parse(gh(['issue', 'view', String(o.issue), '--repo', repo, '--json', 'state,url']));
      } catch {
        issue = null;
      }
      const pull = typeof issue?.url === 'string' && issue.url.includes('/pull/');
      if (pull) named.push(`${what}, and ${ref} is a pull request, not an issue`);
      else if (issue?.state === 'CLOSED') named.push(`${what}, and ${ref} is closed`);
      else if (issue?.state === 'OPEN') open++;
      else unread.push(`${what}, and gh could not read ${ref}`);
    }
  }
  return { named, unread, open, docs };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const root = process.argv[2] ?? '.';
  let r;
  try {
    r = owedChanges(root, realGh(root), settings(root).repo);
  } catch (e) {
    r = { named: [], unread: [`the feature docs were not read (${String(e?.message ?? e).split('\n')[0]})`], open: 0, docs: 0 };
  }
  for (const l of r.named) console.log(escapeControl(`OWED: ${l}. No OWED cleared line follows it.`));
  for (const l of r.unread) console.log(escapeControl(`NOT READ: ${l}.`));
  console.log(`owed-changes: ${r.named.length} to settle, ${r.unread.length} not read, ${r.open} waiting on an open issue, in ${r.docs} feature docs`);
  process.exitCode = r.unread.length ? EXIT.BROKEN : r.named.length ? EXIT.FINDINGS : EXIT.GREEN;
}
