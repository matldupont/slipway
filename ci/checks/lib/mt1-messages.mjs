// What the tests-can-fail verdict says (dev/features/tests-can-fail.md §4, §5; D-016): each finding, warning and count
// line, in the project's words, with its next action. A finding and a warning are report.mjs's shape: one sentence
// that says what is wrong, and one fix that starts with a verb (scripts/report.test.mjs holds both to it). Every value
// from the record is a pull request's text and goes through `e` (report.mjs's field escape) once here; the record
// escapes `unreadable[].reason` and `lastUnread` itself, and escaping is idempotent (an escape is plain ASCII), so
// neither is changed twice.

import { codeSpan, escapeControl } from './report.mjs';
import { isSwiftTest } from './skips.mjs';
import { TOO_LONG_REASON } from './test-calls.mjs';

export const e = (v) => escapeControl(String(v ?? ''));
export const file = (f) => codeSpan(e(f));
export const named = (f, name) => (name == null ? file(f) : `${file(f)} › "${e(name)}"`);
// One value of the record at most `max` characters long, escaped after the cut.
const short = (v, max = 200) => {
  const all = [...String(v ?? '')];
  return e(all.length > max ? `${all.slice(0, max - 1).join('')}…` : all.join(''));
};
const EXCUSE = 'or excuse the file in `ci/exceptions.yaml` with a date';
const AGAIN = 'run `pnpm tests-can-fail`';

// §3.6–§3.8's reasons a new test is not judged: the rule's own, and the ones the owner gave (§4).
export const RULE_CAUSED = ['no-subject', 'support-only', 'could-not-be-parsed', 'other-language', 'no-change-to-make', 'every-change-dropped'];
export const OWNER_GAVE = ['excused', 'kept-out', 'mechanical'];

// §5's not-judged line for each reason, and what to do about it.
const REASONS = {
  // A test that reads files (#659) checks something other than what code does: its way out is the excuse.
  'no-subject': (d) => (d === 'reads files'
    ? ['it imports no source file and reads files instead', 'Excuse the file in `ci/exceptions.yaml` with a date, since it checks files, not what code does.']
    : ['it imports no source file this step follows', `Write its import of the code under test as a relative path, ${EXCUSE}.`]),
  'support-only': (d) => [`every source file it imports is test support (${file(d)})`, `Write an assertion on product code, not test support, ${EXCUSE}.`],
  'could-not-be-parsed': (d) => [`its subject ${file(d)} could not be parsed`, `Edit the subject so it parses, ${EXCUSE}.`],
  'other-language': (d) => [`its subject ${file(d)} is not JavaScript or TypeScript`, 'Add an excuse for the file in `ci/exceptions.yaml` with a date, since nothing here can change it.'],
  'no-change-to-make': (d) => [`there is nothing this step can change in ${file(d)}, which is all it imports`, `Write an assertion on code that does something, ${EXCUSE}.`],
  'every-change-dropped': (d) => [`every change this step made to ${d == null ? 'the code it imports' : file(d)} stopped the test file loading`, `Move what runs as the file loads into a function, ${EXCUSE}.`],
  'kept-out': (d) => [`it is kept out in \`ci/tests-can-fail.yaml\`: ${e(d)}`, 'Remove its `keep-out:` entry from `ci/tests-can-fail.yaml` once the file should be judged.'],
  // A Swift test (#816) has no package to move to Vitest: its way out is the dated entry.
  'other-runner': (d, live, path) => (isSwiftTest(path) ? ['it has the name or folder of a Swift test, and this step judges only Vitest tests', live
    ? 'Keep `tests-can-fail#other-runner` in `ci/exceptions.yaml` only while the project needs it: it excuses every test off Vitest, Swift or not.'
    : 'Add a proof by hand of each test to `ci/tests-by-hand.yaml`, or, once the owner agrees, `tests-can-fail#other-runner`, which excuses every test off Vitest.'] : [`its package ${codeSpan(e(d))} does not use Vitest`, live ? 'Remove it (`tests-can-fail#other-runner` in `ci/exceptions.yaml`) once the package moves to Vitest.' : 'Move the package to Vitest, or excuse its runner with `tests-can-fail#other-runner` in `ci/exceptions.yaml`.']),
  'no-package': () => ['it is in no package of the workspace', 'Rename or move it into a package of the workspace, so a run finds it.'],
  skipped: (d) => [d ? e(d) : 'it is skipped', `Remove the skip, then ${AGAIN} so the test is judged.`],
  // §3.5, §3.8: the clean run skips it, and no skip on its own call or a describe around it says why.
  narrowed: (d) => (String(d ?? '').startsWith('the runner reports no test')
    ? [e(d), `Take the condition off its call, or mark it \`.skip\`, then ${AGAIN}.`]
    : String(d ?? '').startsWith('this step cannot tell whether')
      ? [e(d), `Take off any condition or empty table that keeps that call's tests from running, or mark it \`.skip\`, then ${AGAIN}.`]
      : String(d ?? '').includes('cannot read')
        ? ['the run skips it; the step cannot read its call', `Write it as \`it(…)\` or \`test(…)\`, any \`.skip\` on that call, then ${AGAIN}.`]
        : ['the run skips it; its call has no skip', `Remove the filter, \`.only\` or hook skipping it, or mark its call \`.skip\`, then ${AGAIN}.`]),
  // D-057, #722: a call the pull request did not change, out of the base's run too. Nobody gave it, so it is not
  // OWNER_GAVE; it is no finding, and never makes nothing-judged (mt1-tests-can-fail.mjs).
  'out-at-base': (d) => [e(d), `Make it run, keep it out in \`ci/tests-can-fail.yaml\`, or remove it, then ${AGAIN}.`],
  mechanical: (d) => [`this pull request is excused as a mechanical change ${untilReason(d)}`, 'Remove it from `ci/exceptions.yaml` in the next pull request, as it counts only in this one.'],
  excused: (d) => [`excused ${untilReason(d)}`, 'Remove its entry from `ci/exceptions.yaml` once the test checks what the code does.'],
  // §3.8's notJudged flaky: red, then green, before any change. The tests state `flaky` (§3.9) is a finding, worded apart.
  flaky: () => ['it was red, then green, in a clean copy with nothing changed', `Keep it passing every time, then ${AGAIN}.`],
};
// The record's detail for an excuse is `{reason} (until {date})`: §5 reads "until {date}: {reason}".
function untilReason(detail) {
  const m = String(detail ?? '').match(/^([\s\S]*) \(until ([^()]*)\)$/);
  return m ? `until ${e(m[2])}: ${e(m[1])}` : `: ${e(detail)}`;
}

export function notJudged(n, live) {
  const make = REASONS[n.why] ?? (() => [`its reason, ${codeSpan(e(n.why))}, is not one this step names`, `Run \`pnpm tests-can-fail\` again, and report it if it says this again.`]);
  const [reason, fix] = make(n.detail, live, String(n.file ?? ''));
  return { where: e(`${n.file}#not-judged/${n.why}${n.name == null ? '' : `/${n.name}`}`), detail: `Not judged: ${named(n.file, n.name)} — ${reason}.`, fix };
}

// §5: what to do when the compare used the time (#847). A second run stops at the same place, so it is not "run again".
const HIGHER_LIMIT = 'Set a higher `time-limit-seconds` in `ci/tests-can-fail.yaml`, or read "Out of time" in `BOOTSTRAP.md` for what makes the step compare more files.';

// §4: a test or call the run is known to have left out for a reason the owner did not give, or one flaky in its
// baseline. Old tests are judged now (D-057), so each of these fails the pull request by itself.
export const isLeftOut = (n) => n.why === 'flaky' || (n.why === 'narrowed' && !String(n.detail ?? '').startsWith('this step cannot tell whether'));
export const leftOut = (n) => ({
  where: e(`${n.file}#left-out${n.name == null ? '' : `/${n.name}`}`),
  detail: `${named(n.file, n.name)} is left out: ${REASONS[n.why](n.detail)[0]}.`,
  fix: n.why === 'flaky'
    ? 'Keep it passing every time, set `keep-out:` in `ci/tests-can-fail.yaml`, or add a dated excuse to `ci/exceptions.yaml`.'
    : String(n.detail ?? '').endsWith('time ran out before the runs on the base branch ended') ? HIGHER_LIMIT
    : 'Set the env value it needs, remove the filter, `.only` or hook skipping it, keep out in `ci/tests-can-fail.yaml`, or add a dated excuse to `ci/exceptions.yaml`.',
});

// #817: a record of proof by hand for this version of a file leaves out one of its tests. An unexpired
// `other-runner` entry does not hide it: that entry covers a file with no record.
export const notProven = (n) => ({
  where: e(`${n.file}#not-proven/${n.name}`),
  detail: `${named(n.file, n.name)} has no proof by hand in \`ci/tests-by-hand.yaml\`, which has a record for that file.`,
  fix: 'Record its proof in `ci/tests-by-hand.yaml`, rename it if a helper, delete it if a comment, or, if disabled, excuse its file in `ci/exceptions.yaml`.',
});
// #817: a record for a file the step cannot read, or finds no test in. The advice follows the reader's `kind`
// (swift-tests.mjs); §5 says which rule gives which.
export const UNREADABLE_FIX = {
  character: 'Remove that character from the file',
  comment: 'Move the comment or web address away from `Test`, `objc` or `func`',
  attribute: 'Write `@Test`, `@Testing.Test` or `@objc` with nothing between its parts',
  between: 'Move the part it cannot read to a constant outside the `@Test`, take a mention of `@Test` out',
  function: 'Name a test in letters, digits and `_`, start no helper with `test`, reword a comment',
  objc: "Write `@objc` with no brackets, and start a test's own name with `test`",
};
export const RECORD_WHY = ['not-proven', 'record-unreadable', 'record-no-test'];
export function recordFails(n) {
  if (n.why === 'not-proven') return notProven(n);
  const where = e(`${n.file}#${n.why}`);
  const has = `${file(n.file)} has a record in \`ci/tests-by-hand.yaml\`, and this step`;
  if (n.why === 'record-no-test') return { where, detail: `${has} finds no test in the file.`, fix: 'Remove its entries, and excuse the file in `ci/exceptions.yaml` with a date if it holds no test.' };
  // Counted after the escape: with the longest line and reason, the sentence is 160 characters and the path.
  const said = e(`line ${n.detail?.line}, ${n.detail?.reason}`);
  return { where, detail: `${has} cannot read the file: ${said.length > 79 ? `${said.slice(0, 78)}…` : said}.`, fix: `${UNREADABLE_FIX[n.detail?.kind] ?? 'Write it in the plain form'}, ${EXCUSE}.` };
}
// #817: an entry this pull request adds that proved nothing, once per file and reason.
const UNUSED = {
  'other-version': (d) => (d === null ? ['also has entries for another version of the file, which prove nothing', 'Remove the entries whose `blob:` is not the present one.'] : ['is for another version of the file', `Run each test against broken code again, then write its entries with \`blob: ${e(d)}\`.`]),
  'no-such-test': (d) => [`names a test the file does not hold, or holds once: "${short(d, 40)}"`, 'Remove the entry, or write the name as its `func` has it, with no brackets.'],
  'not-needed': (d) => (d === 'not-swift' ? ['proves nothing: only a Swift test can be proven by hand, and this path is not one', 'Remove its entries. A Swift test file is named `*Tests.swift` or `*Test.swift`, or is under a folder such as `Tests`.'] : ['is not needed: the file is excused or kept out', 'Remove its entries.']),
  'not-changed': () => ['is not needed: this pull request does not change the text of a file at that path', 'Remove its entries, or correct `file:`.'],
};
// The summary's share of tests proven by hand, said only when there is one.
export const handCount = (list) => (list.length ? `${list.length} proven by hand, ` : '');
export function handUnused(u) {
  const where = e(`ci/tests-by-hand.yaml:${u.file}#${u.why}`);
  // The base's copy is a link, or holds a fault, so which entries this pull request adds is not known.
  if (u.why === 'base-unreadable') return { where: 'ci/tests-by-hand.yaml#base-unreadable', detail: "No entry in `ci/tests-by-hand.yaml` counts here, since the default branch's copy cannot be read.", fix: 'Fix that copy in a pull request of its own, with no new proof in it, if it is not fixed yet, then merge the default branch into this one.' };
  const [what, fix] = (UNUSED[u.why] ?? (() => ['proves nothing', 'Remove its entries.']))(u.detail);
  return { where, detail: `The proof by hand for ${file(u.file)} ${what}.`, fix };
}

const at = (t, id) => e(`${t.file}:${t.line}#${id}`);
const subjects = (t) => (t.subjects?.length ? t.subjects.map(file).join(', ') : 'none named');

export const killsNothing = (t) => ({
  where: at(t, 'kills-nothing'),
  detail: `${named(t.file, t.name)} passed on all ${t.tried} changes made to the code it imports (${subjects(t)}).`,
  fix: `Write an assertion on what the code returns or does, then ${AGAIN}, ${EXCUSE}.`,
});

// A crash counts only inside an `expect(...)` of the test's own file (§3.9).
export const onlyCrashes = (t) => ({
  where: at(t, 'only-crashes'),
  detail: `${named(t.file, t.name)} only crashed, last a ${e(t.lastCrash?.type)} at ${codeSpan(`${e(t.lastCrash?.file)}:${e(t.lastCrash?.line)}`)}; a result read on the line before \`expect\` is no check.`,
  fix: 'Put the check inside an `expect(...)`, or excuse the file in `ci/exceptions.yaml` with a date.',
});

// §3.9's tests state: it failed on the untouched run after its changes. Chance is one cause; state a shared service
// kept from an earlier run of the file is the other (AR-4 of the 0.5 review).
export const flaky = (t) => ({
  where: at(t, 'flaky'),
  detail: `${named(t.file, t.name)} failed with nothing changed after passing in the same copy, by chance or on state a service kept from an earlier run.`,
  fix: `Keep it passing every time, from a clean start each run, then ${AGAIN}.`,
});

const minutes = (limit) => Math.round((limit / 60) * 10) / 10;
export const outOfTime = (t, limit, comparing = false) => ({
  where: at(t, 'out-of-time'),
  detail: `The check ran out of time (${minutes(limit)} minutes) before ${named(t.file, t.name)}, so it is not judged and this is not a pass.`,
  fix: comparing ? HIGHER_LIMIT : 'Run `pnpm tests-can-fail` again, and if it stops here every time read "Tests can fail" in `BOOTSTRAP.md`.',
});

// §7: the run reached its limit before it marked a test out-of-time (the install, ci/before-verify.sh or a listing):
// none was judged, and that is never a pass.
export const outOfTimeRun = (limit) => ({
  where: 'run#out-of-time',
  detail: `The check ran out of time (${minutes(limit)} minutes) before it judged any new test, so this is not a pass.`,
  fix: 'Run `pnpm tests-can-fail` again, and if it stops here every time read "Tests can fail" in `BOOTSTRAP.md`.',
});

// §3.5, #847: time ran out with test files not compared. The file named is the changed one that picked the most of those
// left, and on a tie the first path in order. A file counts as compared when both its runs ended.
export function notCompared(r) {
  const picks = new Map();
  for (const u of r.uncompared) for (const f of new Set(u.by)) picks.set(f, (picks.get(f) ?? 0) + 1);
  const [most, picked] = [...picks].sort(([a, n], [b, m]) => m - n || (a < b ? -1 : 1))[0] ?? [];
  const left = r.uncompared.length;
  const ran = r.compared.filter((c) => c.newNames !== null).length;
  return {
    where: 'run#not-compared',
    detail: `Time ran out (${minutes(r.limit)} minutes) with ${ran} of ${ran + left} test files compared and ${left} left, ${left === 1 ? '' : `${picked} of them `}picked by ${file(most)}, so this is not a pass.`,
    fix: HIGHER_LIMIT,
  };
}

// A file the runner lists nothing in: no run picks it up, or every test in it is skipped or todo, which the listing
// does not tell apart (§3.5, the owner's call of 2026-11-04).
export const neverRun = (n, runs) => ({
  where: e(`${n.file}#never-run`),
  detail: `${file(n.file)} was changed, and no test run picks it up (${runs.length ? runs.map((r) => `${codeSpan(e(r.package))}: ${codeSpan(e(r.call))}`).join('; ') : 'no test call was read'}), or every test in it is skipped.`,
  fix: 'Rename or move it so a run finds it, remove the skip, or keep it out in `ci/tests-can-fail.yaml` with a reason.',
});

// A fixed length whatever the record holds, so it stays one sentence of at most 160 characters: each reason's next
// action is on its test's not-judged warning, which the verdict writes for every test in notJudged (AR-5 of the 0.3
// review, reworded on the owner's call of 2026-11-04).
export function nothingJudged(counted, total) {
  const k = Object.keys(counted).length;
  return {
    where: 'nothing-judged',
    detail: `None of the ${total} new or edited tests was judged, so this is not a pass, for ${k} ${k === 1 ? 'reason' : 'reasons'}: each test's not-judged warning says why and what to do.`,
    fix: !counted.narrowed
      ? 'Read each test\'s not-judged warning and do what it says, or excuse a test file in `ci/exceptions.yaml` with a date.'
      : k === 1
        ? `Read each new test's not-judged warning and do what it says, so it runs or is skipped by its own call, then ${AGAIN}.`
        : 'Read each not-judged warning and do what it says, so each new test runs or is skipped by its own call, or excuse its file in `ci/exceptions.yaml` with a date.',
  };
}

// AR-10: an entry that names no test file (`#mechanical`, `#other-runner`) gets its words too.
export function excuseExpired(entry, problem) {
  const id = String(entry.id);
  const what = id === 'tests-can-fail#mechanical' ? ' (the mechanical-change excuse)' : id === 'tests-can-fail#other-runner' ? ' (the excuse for tests off Vitest, Swift ones included)' : '';
  const when = problem === 'expired' ? `expired ${e(entry.expires)}` : problem === 'none' ? 'has no `expires:` date' : `has an \`expires:\` that is not a real day (${e(entry.expires)})`;
  return {
    where: e(`ci/exceptions.yaml:${id}#excuse-expired`),
    detail: `${codeSpan(e(id))} in \`ci/exceptions.yaml\`${what} ${when}, so it excuses nothing.`,
    fix: 'Remove it, or set `expires:` to a real future day with a reason.',
  };
}

export const spentMechanical = () => ({
  where: 'ci/exceptions.yaml:tests-can-fail#mechanical#spent',
  detail: '`tests-can-fail#mechanical` in `ci/exceptions.yaml` counted only in the pull request that added it, and excuses nothing now.',
  fix: 'Remove it.',
});

// §4: a changed test file the parser cannot read is a finding, since a test the run leaves out of it cannot be seen.
export const unreadableTest = (u) => (Array.isArray(u.lines) && u.lines.length
  ? {
    where: e(`${u.file}#unreadable`),
    detail: `${file(u.file)} uses \`it\` or \`test\` in a way this step cannot follow, or reads a global by a computed key, at line ${e(u.lines[0])}${u.lines.length > 1 ? ` and ${u.lines.length - 1} more` : ''}, so a test left out there cannot be seen.`,
    fix: `Call \`it(...)\` or \`test(...)\` itself or through a name or function of this file, write the key as text, ${EXCUSE}.`,
  }
  : u.link
  ? {
    where: e(`${u.file}#unreadable`),
    detail: `${file(u.file)} is a symlink or a submodule, so this step cannot read the tests in it.`,
    fix: `Save it as a regular file, ${EXCUSE}.`,
  }
  : u.reason === TOO_LONG_REASON
  ? {
    where: e(`${u.file}#unreadable`),
    detail: `${file(u.file)} was not read, so a test the run leaves out of it cannot be seen: ${TOO_LONG_REASON}.`,
    fix: `Split it into smaller test files, ${EXCUSE}.`,
  }
  : {
    where: e(`${u.file}#unreadable`),
    detail: `${file(u.file)} could not be read as tests, so a test the run leaves out of it cannot be seen: ${e(u.reason)}.`,
    fix: `Write each test as \`it(...)\` or \`test(...)\` from \`vitest\`, ${EXCUSE}.`,
  });
// A changed test file holding a test the runner reports in no call this step reads: its tests are judged, and a warning
// names the file (#632).
export const IN_NO_CALL = 'a test the runner reports is in no test call this step reads (one a function of another file makes, for example)';
// Otherwise a file a test imports that the parser cannot read: nothing in it is changed, and the test is judged on the rest.
export const unreadable = (u) => (u.reason === IN_NO_CALL
  ? {
    where: e(`${u.file}#unreadable`),
    detail: `${file(u.file)} holds a test in no call this step reads, such as one that a function of another file makes.`,
    fix: `Write each test as \`it(...)\` or \`test(...)\` from \`vitest\`, ${EXCUSE}.`,
  }
  : {
    where: e(`${u.file}#unreadable`),
    detail: `${file(u.file)} could not be read, so this step changes nothing in it: ${e(u.reason)}.`,
    fix: 'Rename or move the code under test into a file this step can read.',
  });

export const overBudget = (seconds, budget, comparing = false) => ({
  where: 'run#over-budget',
  detail: `The check that new tests can fail took ${e(seconds)} seconds, over its budget of ${e(budget)}.`,
  fix: comparing ? HIGHER_LIMIT : 'Run `pnpm tests-can-fail` again, and if it is slow every time read "Tests can fail" in `BOOTSTRAP.md`.',
});

// The count lines after the shares (§4), in the words of §3; each names what the record holds, escaped. They are
// notes, not findings, so the one-sentence shape does not bind them.
export function countLines(r) {
  const names = (list) => list.map((x) => file(x.file)).join(', ');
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
  // An import the step cannot follow picks its file on any code change, so its count says what the changed file does not.
  const unseen = r.uncompared.filter((u) => u.why === 'unseen').length;
  if (r.uncompared.length) lines.push(`${r.uncompared.length} test files were not compared before time ran out${unseen ? `, ${unseen} of them picked for an import this step cannot follow` : ''}: ${names(r.uncompared)}.`);
  if (r.removedTestFiles) lines.push(`${e(r.removedTestFiles)} test files were removed or renamed away.`);
  if (r.notTests.length) lines.push(`${r.notTests.length} changed files under a test name or folder are not tests: ${names(r.notTests)}.`);
  // Only a file with a test in `tests`: under the mechanical excuse, or with no subject, its tests were not judged.
  const reformatted = r.whitespaceOnly.filter((x) => r.tests.some((t) => t.file === x.file && t.state === 'judged'));
  if (reformatted.length) lines.push(`${reformatted.length} test files changed only in whitespace, and their tests were judged: ${names(reformatted)}.`);
  if (r.support.length) lines.push(`${r.support.length} test support files were left out of the code under test: ${names(r.support)}.`);
  if (r.uncommitted) lines.push(`${e(r.uncommitted)} tracked files have changes not committed, and were not judged: this step judges the last commit.`);
  return lines;
}
