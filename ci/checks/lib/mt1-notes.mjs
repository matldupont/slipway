// The tests-can-fail verdict's notes: what it prints before the findings (dev/features/tests-can-fail.md §4). The findings
// and their fixes are mt1-messages.mjs's. A note is a count, not a finding, so the one-sentence shape does not bind it.

import { comparing, e, file, moreTime, named, short } from './mt1-messages.mjs';

const names = (list) => list.map((x) => file(x.file)).join(', ');

// §3.5, #847. An import the step cannot follow picks its file on any code change, so its count says what the changed file
// does not.
function notComparedLines(r) {
  const unseen = r.uncompared.filter((u) => u.why === 'unseen').length;
  return r.uncompared.length ? [`${r.uncompared.length} test files were not compared before time ran out${unseen ? `, ${unseen} of them picked for an import this step cannot follow` : ''}: ${names(r.uncompared)}.`] : [];
}

// §3.5, D-057, #847: each file the step compared less for, and why, so a person can see what the run did not look at.
const LESS = {
  'own-test': 'its own test changed with it',
  'browser-test': 'it is a browser-test file that no test file imports',
};
const FOLLOWED = { exports: 'a path another package exports', 'raw-text': 'a file as raw text' };
function comparedLessLines(r) {
  const lines = r.comparedLess.filter((l) => !FOLLOWED[l.cause]).map((l) => `${file(l.file)} changed and did not have every test file of \`${e(l.package)}\` compared, since ${LESS[l.cause] ?? e(l.cause)}: ${l.left.length} that neither import it nor can read files were left out.`);
  for (const [cause, what] of Object.entries(FOLLOWED)) {
    const files = r.comparedLess.filter((l) => l.cause === cause);
    if (files.length) lines.push(`${files.length} test files were not compared, since this step followed their import of ${what} to no changed file: ${names(files)}.`);
  }
  return lines;
}

// §4, exit 2: time ran out and the run then stopped, so no finding names what it had not done, or says how to give it time.
export function unfinishedLines(r) {
  const left = r.tests.filter((t) => t.state === 'out-of-time');
  return [
    ...notComparedLines(r),
    ...(left.length ? [`${left.length} new tests were not judged before time ran out: ${left.map((t) => named(t.file, t.name)).join(', ')}.`] : []),
    ...(comparing(r) ? [moreTime(r.limit)] : []),
  ];
}

// The count lines after the shares (§4), in the words of §3; each names what the record holds, escaped. They are
// notes, not findings, so the one-sentence shape does not bind them.
export function countLines(r) {
  const lines = [];
  for (const c of r.capped) lines.push(`${file(c.file)} stopped at the cap of 30 changes: ${e(c.untriedBody)} body changes and ${e(c.untriedOther)} others were not tried, so it is not fully checked.`);
  // #817: this step ran none of them, so each says what its record says, for a person to judge.
  if (r.byHand.length) lines.push(`${r.byHand.length} ${r.byHand.length === 1 ? 'test' : 'tests'} proven by hand, on the word of \`ci/tests-by-hand.yaml\`; this step ran none of them.`);
  for (const h of r.byHand) lines.push(`Proven by hand on ${short(h.date, 20)}: ${named(h.file, h.name)} — broke: ${short(h.broke)}; failed with: ${short(h.output)}`);
  // D-057 (#685): the test files run on the base and the head for a change outside every test file.
  const ran = r.compared.filter((c) => c.newNames !== null);
  const out = r.compared.filter((c) => c.newNames === null);
  if (ran.length) {
    const found = ran.filter((c) => c.newNames > 0);
    lines.push(`${ran.length} test files the pull request did not change were run on the base and the head, for a change outside every test file; ${found.length} of them hold new tests${found.length ? `: ${names(found)}` : ''}.`);
  }
  if (out.length) {
    lines.push(`${out.length} test files a change outside every test file reaches were not run, as kept out or excused: ${names(out)}.`);
  }
  lines.push(...notComparedLines(r), ...comparedLessLines(r));
  if (r.removedTestFiles) lines.push(`${e(r.removedTestFiles)} test files were removed or renamed away.`);
  if (r.notTests.length) lines.push(`${r.notTests.length} changed files under a test name or folder are not tests: ${names(r.notTests)}.`);
  // Only a file with a test in `tests`: under the mechanical excuse, or with no subject, its tests were not judged.
  const reformatted = r.whitespaceOnly.filter((x) => r.tests.some((t) => t.file === x.file && t.state === 'judged'));
  if (reformatted.length) lines.push(`${reformatted.length} test files changed only in whitespace, and their tests were judged: ${names(reformatted)}.`);
  if (r.support.length) lines.push(`${r.support.length} test support files were left out of the code under test: ${names(r.support)}.`);
  if (r.uncommitted) lines.push(`${e(r.uncommitted)} tracked files have changes not committed, and were not judged: this step judges the last commit.`);
  return lines;
}
