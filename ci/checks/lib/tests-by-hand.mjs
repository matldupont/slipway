// The record of tests proven by hand, ci/tests-by-hand.yaml (dev/features/tests-can-fail.md §3.3, #817): one entry per
// test this step cannot run, saying what was broken in the code and the line the test failed with, and when. It is read
// from the commit, as ci/exceptions.yaml is. An entry counts only in the pull request that adds it, as the mechanical
// entry does, so no proof counts without a change to a file the owner is asked about; and only for the version of the
// test file it names (`blob`), so an edit to that file ends it. Whether what an entry says is true is the reviewer's to judge; the step reads that it is there.

import { expiryProblem } from './exceptions.mjs';
import { esc, Stop } from './mutation-calls.mjs';
import { blobText, kindAt, showBlob } from './mutation-git.mjs';
import { isSwiftTest } from './skips.mjs';
import { swiftTestNames } from './swift-tests.mjs';
import { asSeen, readBaseList, readList } from './yaml-list.mjs';

export const BY_HAND = 'ci/tests-by-hand.yaml';
const KEYS = ['file', 'blob', 'test', 'date', 'broke', 'output'];
// Blank, YAML's spellings of no value, a block indicator and punctuation alone say nothing. A function can be named
// `null`, so a `test:` says nothing only when nothing is written.
const says = (v, k) => typeof v === 'string' && (k === 'test' ? v.trim() !== '' : /[\p{L}\p{N}]/u.test(v) && v.trim().toLowerCase() !== 'null');

/** The entries, read strictly: an unknown line, or an entry with a field missing or blank, throws with its line. */
export function readByHand(text, { base = false } = {}) {
  let entries;
  try {
    entries = base ? readBaseList(text, KEYS) : readList(text, KEYS, { strict: true });
  } catch (e) {
    throw new Error(`${BY_HAND}: ${e.message}`);
  }
  for (const entry of entries) {
    const lacks = KEYS.filter((k) => !says(entry[k], k));
    if (lacks.length) throw new Error(`${BY_HAND}: line ${entry.line}: the entry has no ${lacks.map((k) => `\`${k}:\``).join(' and no ')}. Each entry says the test file, its blob, one test, the day it was seen to fail, what was broken and the line it failed with, each on one line`);
    // The registry's rule for a real day; no day is past an empty one, so only the spelling is judged.
    if (expiryProblem(entry.date, '')) throw new Error(`${BY_HAND}: line ${entry.line}: \`date:\` is not a real day written yyyy-mm-dd: ${entry.date}`);
  }
  return entries;
}

// The entries of the head that the base does not hold, whole entry by whole entry and counted: two equal ones on the base
// and three at the head add one. The base's are read as strictly as the head's, but for a character a person cannot see
// (readBaseList). When they cannot be read, the answer is null and no entry counts: which ones the pull request adds is
// not known, and mending one line can change how the entry above it reads. The pull request that mends the record is not
// stopped, and one warning says its entries prove nothing.
//
// Two comparisons (#695). As written, an entry that differs in any way is one the pull request adds, so its file has a
// record. As a person sees both records (asSeen), one that differs only by a character that does not show is the base's:
// its `proves` is false, and it proves no test. That decides nothing else: an entry is matched to a file and a test as
// written.
const wholeEntry = (entry) => JSON.stringify(KEYS.map((k) => entry[k] ?? null));
const without = (entries, before) => {
  const left = before.map(wholeEntry);
  return entries.filter((entry) => {
    const at = left.indexOf(wholeEntry(entry));
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
};
function added(head, headText, baseText) {
  let fresh;
  try {
    fresh = without(head, readByHand(baseText, { base: true }));
  } catch {
    return null;
  }
  let seen = [];
  try {
    seen = without(readByHand(asSeen(headText)), readByHand(asSeen(baseText))).map((e) => e.line);
  } catch {
    /* a record that says nothing once it is seen as a person sees it proves nothing */
  }
  return fresh.map((e) => ({ ...e, proves: seen.includes(e.line) }));
}

/**
 * What the record of the commit under review proves; one that cannot be read stops the run. `test(entry, pkg)` sorts the
 * tests of one changed Swift file into the run's record: `mechanical` under that excuse (`mechanicalWhy`), and
 * `other-runner` for a file with no record of this version. With one: `byHand` for each test proven, `not-proven` for each
 * one it leaves out, `record-unreadable` for a file the step cannot read (`detail` says where and why), and
 * `record-no-test` for one it finds no test in; the last three fail the pull request. `rest(changed)` names, once per file, each entry this pull request adds
 * that proved nothing; one already on the base is left alone.
 * @param {{ top: string, record: object, mechanicalWhy: string | null }} o
 */
export function handProofs({ top, record, mechanicalWhy }) {
  const unused = (file, why, detail = null) => record.handUnused.push({ file, why, detail });
  let entries = [];
  try {
    const now = kindAt(top, record.head, BY_HAND);
    if (now === 'other') throw new Error(`\`${BY_HAND}\` is not a plain file in this commit, so no proof can be read. Save it as a regular file and commit it.`);
    if (now === 'file') {
      const text = showBlob(top, record.head, BY_HAND);
      const head = readByHand(text);
      const was = kindAt(top, record.base, BY_HAND);
      // A record the base holds and git cannot show stops the run: it is never taken for no record.
      const before = was === 'file' ? showBlob(top, record.base, BY_HAND) : '';
      const fresh = was === 'other' ? null : added(head, text, before);
      if (fresh === null && head.length) unused(BY_HAND, 'base-unreadable');
      entries = fresh ?? [];
    }
  } catch (e) {
    throw new Stop(esc(e.message));
  }
  const read = new Set();
  const test = ({ file, blob, same, plain }, pkg) => {
    // A change of mode alone has nothing to prove (§3.2).
    if (same) return undefined;
    if (mechanicalWhy) return record.notJudged.push({ file, name: null, why: 'mechanical', detail: mechanicalWhy });
    const noted = (why, detail) => record.notJudged.push({ file, name: null, why, detail });
    const otherRunner = () => noted('other-runner', pkg?.name ?? null);
    const own = entries.filter((x) => x.file === file);
    if (!own.length) return otherRunner();
    read.add(file);
    const left = own.filter((x) => x.blob === blob);
    // With entries for this version too, the others are only to remove.
    if (left.length < own.length) unused(file, 'other-version', left.length ? null : blob);
    if (!left.length) return otherRunner();
    // A symlink or a submodule is not read, so it has no test to prove.
    const found = plain ? swiftTestNames(blobText(top, blob)) : { names: [] };
    if (found.unreadable) return noted('record-unreadable', { ...found.unreadable, reason: esc(found.unreadable.reason) });
    if (!found.names.length) return noted('record-no-test', null);
    // An entry proves one test, so a name two suites share needs two.
    for (const name of found.names) {
      const proof = left.findIndex((x) => x.test === name && x.proves);
      const at = proof < 0 ? left.findIndex((x) => x.test === name) : proof;
      const [entry] = at < 0 ? [] : left.splice(at, 1);
      if (proof < 0) record.notJudged.push({ file, name, why: 'not-proven', detail: null });
      else record.byHand.push({ file, name, date: entry.date, broke: entry.broke, output: entry.output });
    }
    if (left.length) unused(file, 'no-such-test', left[0].test);
    return undefined;
  };
  const rest = (changed) => {
    const now = new Set(changed.filter((c) => !c.same).map((c) => c.file));
    for (const file of new Set(entries.map((x) => x.file))) {
      if (!isSwiftTest(file)) unused(file, 'not-needed', 'not-swift');
      else if (!read.has(file)) unused(file, now.has(file) ? 'not-needed' : 'not-changed');
    }
  };
  return { test, rest };
}
