// scripts/mt1.test.mjs, part: what the verdict says when the time ran out (§4, §5, #847), and what to do next.

import assert from 'node:assert/strict';
import test from 'node:test';
import { leftMessage } from '../../ci/checks/lib/mutation-calls.mjs';
import { FILE, judge, nj, rec, test as judged } from './records.mjs';

const HELD = nj('narrowed', { name: null, detail: 'the runner reports no test in the call at line 8, and time ran out before the runs on the base branch ended' });
const LATE = judged({ name: 'slow', tried: 0, failedOn: null, state: 'out-of-time' });
const LEFT = [{ file: 'pkgs/app/src/b.test.ts', package: 'app', why: 'imports', by: ['src/a.ts'] }];

test('a held call whose run on the base ran out of time gives every line the higher limit, also with no file picked (#847)', () => {
  const v = judge(rec({ changedTestFiles: [FILE], seconds: 600, outOfTime: true, tests: [LATE], notJudged: [HELD] }));
  assert.deepEqual([v.exit, v.findings.length, v.warned], [1, 2, ['run#over-budget']]);
  for (const f of [...v.findings, ...v.warnings]) assert.match(f.fix, /^Set a higher `time-limit-seconds`/, f.where);
});

test('at the highest limit the fix is a smaller pull request, never a higher limit (#847)', () => {
  const at = (limit) => judge(rec({ changedTestFiles: [FILE], limit, seconds: limit, outOfTime: true, tests: [LATE], notJudged: [HELD], uncompared: LEFT }));
  const v = at(7200);
  assert.equal(v.findings.length, 3);
  for (const f of [...v.findings, ...v.warnings]) {
    assert.match(f.fix, /^Cut the pull request into smaller ones, .*"Out of time" in `BOOTSTRAP\.md`/, f.where);
    assert.ok(f.fix.length <= 160, `${f.fix.length} characters`);
  }
  for (const f of at(7199).findings) assert.match(f.fix, /^Set a higher `time-limit-seconds`/, f.where);
});

test('time that ends once each new test was judged is said to end before the run finished (#847)', () => {
  const v = judge(rec({ changedTestFiles: [FILE], outOfTime: true, tests: [judged()] }));
  assert.deepEqual([v.exit, v.ids], [1, ['run#out-of-time']]);
  assert.match(v.findings[0].detail, /\(10 minutes\) before it finished, so this is not a pass\.$/);
});

test('a run that ran out of time and then stopped says the time first, and names what it had not done; one that only stopped does not (#847)', () => {
  const o = { changedTestFiles: [FILE], stopped: leftMessage(2), tests: [LATE], uncompared: LEFT };
  const v = judge(rec({ ...o, outOfTime: true }));
  assert.equal(v.exit, 2);
  assert.match(v.broken, /^The check ran out of time \(10 minutes\), so this is not a pass\. It then stopped: 2 processes this check started/);
  assert.deepEqual(v.notes.slice(0, 2), ['1 test files were not compared before time ran out: `pkgs/app/src/b.test.ts`.', '1 new tests were not judged before time ran out: `pkgs/app/src/cart.test.ts` › "slow".']);
  assert.match(v.notes[2], /^Set a higher `time-limit-seconds`/);
  assert.deepEqual([judge(rec(o)).broken, judge(rec(o)).notes], [leftMessage(2), []]);
  // Output quoted below a stop is kept, and a stop with no text still has its own sentence.
  const said = judge(rec({ outOfTime: true, stopped: 'The install failed.\nline 1' }));
  assert.match(said.broken, /It then stopped: The install failed\.$/);
  assert.deepEqual(said.after, ['line 1']);
  assert.match(judge(rec({ outOfTime: true, stopped: [] })).broken, /gives no reason/);
});
