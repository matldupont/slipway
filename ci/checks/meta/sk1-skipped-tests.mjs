#!/usr/bin/env node
// SK1 — skipped tests are visible (L-56).
//
// A skipped test passes CI while proving nothing. SK1 reads the test files of every workspace package as text
// (lib/skips.mjs) and fails on:
//
//   <file>:<line>#skip/no-issue   a skipped test (`.skip`, `.skipIf`, `.runIf`, `.todo`, `.fixme`, the x-prefixed
//                                 forms, `{ skip: true }` in a test's options, `t.skip()`) with no issue
//                                 reference (`#14`) on the same line; in a Swift test file, `.disabled(`, `XCTSkip`,
//                                 `XCTSkipIf` and `XCTSkipUnless`
//   <file>:<line>#only            a focused test (`.only`, `fit`, `fdescribe`): it silently drops every other
//                                 test in the file, so an issue reference does not excuse it
//   <file>#unread                 a test file or folder SK1 could not read (unreadable, over 2 MB, or a symbolic
//                                 link, which is never followed), so it could not be counted
//
// Every line is read as text and nothing is stripped, so a marker in a comment is a finding too. It counts markers,
// not tests that did not run. It cannot see an aliased `it.skip`, a computed member, a skip a runner's config
// applies, an options object whose key is on a later line than the call, or a marker split over two lines (lib/skips.mjs lists
// the rest). `pnpm verify` prints the same count per package (ci/verify.mjs).
//
// A workspace with no packages, or packages with no test files, is green and says so: the claim names the
// denominator. The workspace is counted as one unit, so a project before /bootstrap is not BROKEN.
//
// WHY: a skip with no issue behind it is work deferred with nothing that brings it back.

import { report } from '../lib/report.mjs';
import { scanPackage } from '../lib/skips.mjs';
import { discoverWorkspace } from '../lib/workspace.mjs';

const root = process.argv[2] ?? '.';
const UNIT = 'items (the workspace, and each test file)';
let ws;
try {
  ws = discoverWorkspace(root);
} catch (e) {
  process.exit(report({ id: 'SK1', claim: '', scanned: 0, unit: UNIT, broken: `could not read the workspace (${e.message}). Fix the pnpm-workspace.yaml or the package.json in this repository that it points at, never a file outside it; if the message names none, check pnpm-workspace.yaml and the package.json of each package, then run again` }));
}

const { packages } = ws;
const findings = [];
let files = 0;
let markers = 0;
for (const pkg of packages) {
  const scan = scanPackage(root, pkg, packages);
  files += scan.files;
  markers += scan.markers.length;
  for (const u of scan.unread) findings.push({ where: `${u.path}#unread`, detail: `${u.path} ${u.why}, so its skipped tests were not counted. ${u.fix}; do not move a test out of its package to get past this` });
  for (const m of scan.markers) {
    const words = ' If the line holds no such option (the word is in a title, a string or a comment, or belongs to another call), reword that text or move that call onto its own line. Never move the test\'s own options to another line: that hides them from this check, it does not fix them';
    const maybe = m.maybe ? ' The name may not be a test: `fit<`, `xit<` and the like can be a variable in a comparison. If it is, rename the variable; if it is a test, fix it as said' : '';
    if (m.kind === 'only') {
      const detail = m.option
        ? `${m.file} line ${m.line} has an \`only\` option in a test call, which would leave every other test in the file out of the run. Remove the option; an issue number on the line does not excuse it.${words}`
        : `${m.file} line ${m.line} runs only this test, so every other test in the file is silently left out. Remove the focus; an issue number on the line does not excuse it.${maybe}`;
      findings.push({ where: `${m.file}:${m.line}#only`, detail });
    } else if (!m.linked) {
      const detail = m.option
        ? `${m.file} line ${m.line} has a \`skip\` or \`todo\` option in a test call and names no issue. If it skips the test, put the issue that brings it back on that line (#14).${words}`
        : `${m.file} line ${m.line} skips a test and names no issue. Put the issue that brings it back on that line (#14), or delete the test.${maybe}`;
      findings.push({ where: `${m.file}:${m.line}#skip/no-issue`, detail });
    }
  }
}

process.exit(
  report({
    id: 'SK1',
    claim: `${files} test files in ${packages.length} packages read; ${markers} skipped-test markers, each with an issue on its line, and none focusing a test`,
    scanned: 1 + files,
    unit: UNIT,
    findings,
  })
);
