// The record of tests proven by hand, ci/tests-by-hand.yaml (dev/features/tests-can-fail.md §3.3, #817): one entry per
// test this step cannot run, saying what was broken in the code and the line the test failed with, and when. It is read
// from the commit, as ci/exceptions.yaml is. An entry counts only in the pull request that adds it, as the mechanical
// entry does, so no proof counts without a change to a file the owner is asked about; and only for the version of the
// test file it names (`blob`), so an edit to that file ends it. Whether what an entry says is true is the reviewer's to judge; the step reads that it is there.

import { expiryProblem } from './exceptions.mjs';
import { esc, Stop } from './mutation-calls.mjs';
import { showBlob, showFile, trackedFiles } from './mutation-git.mjs';
import { isSwiftTest } from './skips.mjs';
import { swiftTestNames } from './swift-tests.mjs';
import { readList } from './yaml-list.mjs';

export const BY_HAND = 'ci/tests-by-hand.yaml';
const KEYS = ['file', 'blob', 'test', 'date', 'broke', 'output'];
// Blank, YAML's spellings of no value, a block indicator and punctuation alone say nothing.
const says = (v) => typeof v === 'string' && /[\p{L}\p{N}]/u.test(v) && v.trim().toLowerCase() !== 'null';

/** The entries, read strictly: an unknown line, or an entry with a field missing or blank, throws with its line. */
export function readByHand(text) {
  let entries;
  try {
    entries = readList(text, KEYS, { strict: true });
  } catch (e) {
    throw new Error(`${BY_HAND}: ${e.message}`);
  }
  for (const entry of entries) {
    const lacks = KEYS.filter((k) => !says(entry[k]));
    if (lacks.length) throw new Error(`${BY_HAND}: line ${entry.line}: the entry has no ${lacks.map((k) => `\`${k}:\``).join(' and no ')}. Each entry says the test file, its blob, one test, the day it was seen to fail, what was broken and the line it failed with, each on one line`);
    // The registry's rule for a real day; no day is past an empty one, so only the spelling is judged.
    if (expiryProblem(entry.date, '')) throw new Error(`${BY_HAND}: line ${entry.line}: \`date:\` is not a real day written yyyy-mm-dd: ${entry.date}`);
  }
  return entries;
}

// The entries of the head that the base does not hold, whole entry by whole entry and counted: two equal ones on the base
// and three at the head add one. The base's are read as the head's are. When they cannot be, no entry counts: which ones
// the pull request adds is not known, and mending one line can change how the entry above it reads. The pull request
// that mends the record is not stopped, and its entries prove nothing.
const whole = (entry) => JSON.stringify(KEYS.map((k) => entry[k] ?? null));
function added(head, baseText) {
  let before;
  try {
    before = (baseText === null ? [] : readByHand(baseText)).map(whole);
  } catch {
    return [];
  }
  return head.filter((entry) => {
    const at = before.indexOf(whole(entry));
    if (at >= 0) before.splice(at, 1);
    return at < 0;
  });
}

/**
 * What the record of the commit under review proves; one that cannot be read stops the run. `test(entry, pkg)` sorts the
 * tests of one changed Swift file into the run's record: `mechanical` under that excuse (`mechanicalWhy`), `byHand` for each one proven, `not-proven` for each one a record of this version of the file leaves out, and
 * `other-runner` for a file with no such record. `rest(changed)` names, once per file, each entry this pull request adds
 * that proved nothing; one already on the base is left alone.
 * @param {{ top: string, record: object, tracked: Set<string>, mechanicalWhy: string | null }} o
 */
export function handProofs({ top, record, tracked, mechanicalWhy }) {
  let entries = [];
  try {
    if (tracked.has(BY_HAND)) {
      // A record the base tracks and git cannot show stops the run: it is never taken for no record.
      const before = showFile(top, record.base, BY_HAND);
      if (before === null && trackedFiles(top, record.base).has(BY_HAND)) showBlob(top, record.base, BY_HAND);
      entries = added(readByHand(showBlob(top, record.head, BY_HAND)), before);
    }
  } catch (e) {
    throw new Stop(esc(e.message));
  }
  const read = new Set();
  const unused = (file, why, detail = null) => record.handUnused.push({ file, why, detail });
  const test = ({ file, blob, same }, pkg) => {
    // A change of mode alone has nothing to prove (§3.2).
    if (same) return undefined;
    if (mechanicalWhy) return record.notJudged.push({ file, name: null, why: 'mechanical', detail: mechanicalWhy });
    const otherRunner = () => record.notJudged.push({ file, name: null, why: 'other-runner', detail: pkg?.name ?? null });
    const own = entries.filter((x) => x.file === file);
    if (!own.length) return otherRunner();
    read.add(file);
    const left = own.filter((x) => x.blob === blob);
    // With entries for this version too, the others are only to remove.
    if (left.length < own.length) unused(file, 'other-version', left.length ? null : blob);
    if (!left.length) return otherRunner();
    // A symlink or a submodule is not read, so it has no test to prove.
    const found = tracked.has(file) ? swiftTestNames(showBlob(top, record.head, file)) : { names: [] };
    if (found.unreadable || !found.names.length) {
      unused(file, found.unreadable ? (found.func ? 'unreadable-func' : 'unreadable') : 'no-test', found.unreadable ?? null);
      return otherRunner();
    }
    // An entry proves one test, so a name two suites share needs two.
    for (const name of found.names) {
      const at = left.findIndex((x) => x.test === name);
      if (at < 0) record.notJudged.push({ file, name, why: 'not-proven', detail: null });
      else {
        const [{ date, broke, output }] = left.splice(at, 1);
        record.byHand.push({ file, name, date, broke, output });
      }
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
