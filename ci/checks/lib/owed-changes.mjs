#!/usr/bin/env node
// The OWED lines of D-063 whose issue is no longer open and that no `OWED cleared` line follows (#798). /close-milestone
// runs it before it closes a milestone. It reads GitHub, so no check and no part of `pnpm meta` runs it (D-022):
//
//   node ci/checks/lib/owed-changes.mjs [root]
//
// Read in the `## Changes` section of every file readFeatureFiles() lists, comments and fenced code left out:
//
//   - <date> · OWED · <section> still owes <check> · #<issue>        or <owner/name>#<issue>
//   - <date> · OWED cleared · <section> · #<PR>
//
// A cleared line answers the nearest OWED line above it for the same section that none has answered. An item may run on
// over indented lines. The template's own two lines, dated `<date>`, are skipped.
//
// Exit 0: nothing named. Exit 1: each line named needs its check settled. Exit 2: a line, a file or an issue could not be
// read, so nothing is known about it; what was found is printed too. The only call is `gh issue view`, on the project's
// own `Issue repo`: a line naming another repository is not read, and says so.

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { realGh, settings } from '../../work-order.mjs';
import { readFeatureFiles } from './feature-docs.mjs';
import { prose, strictSection } from './markdown.mjs';
import { escapeControl, excerpt, EXIT } from './report.mjs';

const OWED = /^- \S+ · OWED · (.+?) still owes (.+) · ([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)?#([1-9]\d{0,8})$/;
const CLEARED = /^- \S+ · OWED cleared · (.+) · (?:[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)?#[1-9]\d{0,8}$/;

// The list items of a text, each on one line: an indented line that starts no item of its own runs on from the one above.
function items(text) {
  const out = [];
  let open = false;
  for (const line of text.split('\n')) {
    if (/^- /.test(line)) out.push(line.trim());
    else if (open && /^\s+(?![-*+] )\S/.test(line)) out[out.length - 1] += ` ${line.trim()}`;
    else {
      open = false;
      continue;
    }
    open = true;
  }
  return out.map((l) => l.replace(/\s+/g, ' '));
}

// A doc's OWED lines that no cleared line answers: `{ section, check, repo, issue }`, or `{ unreadable }` with the line.
export function unclearedLines(md) {
  const owed = [];
  for (const line of items(strictSection(prose(md), 'Changes', 2) ?? '')) {
    if (line.startsWith('- <date> ')) continue;
    const cleared = line.match(CLEARED);
    if (cleared) {
      const at = owed.findLastIndex((o) => o.section === cleared[1]);
      if (at >= 0) owed.splice(at, 1);
      continue;
    }
    const m = line.match(OWED);
    if (m) owed.push({ section: m[1], check: m[2], repo: m[3] ?? null, issue: Number(m[4]) });
    else if (/^- [^·]*· ?OWED\b/.test(line)) owed.push({ unreadable: line });
  }
  return owed;
}

// What the docs under `root` still owe on an issue that is not open: `{ named, unread, open }`, the first two as lines
// to print, `open` a count. `gh` runs one gh command and returns its output, or throws.
export function owedChanges(root, gh, repo) {
  const named = [];
  const unread = [];
  let open = 0;
  for (const f of readFeatureFiles(root)) {
    if (!f.regular) {
      unread.push(`${f.path}: not a plain ${f.folder ? 'folder' : 'file'}, so it was not read`);
      continue;
    }
    for (const o of unclearedLines(f.md)) {
      if (o.unreadable) {
        unread.push(`${f.path}: "${excerpt(o.unreadable, 100)}" is not \`- <date> · OWED · <section> still owes <check> · #<issue>\` or its cleared line`);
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
  return { named, unread, open };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const root = process.argv[2] ?? '.';
  let r;
  try {
    r = owedChanges(root, realGh(root), settings(root).repo);
  } catch (e) {
    r = { named: [], unread: [`the feature docs were not read (${String(e?.message ?? e).split('\n')[0]})`], open: 0 };
  }
  for (const l of r.named) console.log(escapeControl(`OWED: ${l}. No OWED cleared line follows it.`));
  for (const l of r.unread) console.log(escapeControl(`NOT READ: ${l}.`));
  console.log(`owed-changes: ${r.named.length} to settle, ${r.unread.length} not read, ${r.open} waiting on an open issue`);
  process.exitCode = r.unread.length ? EXIT.BROKEN : r.named.length ? EXIT.FINDINGS : EXIT.GREEN;
}
