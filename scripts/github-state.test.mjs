// The GitHub read of `pnpm status` (F-17 §5–§7, #541): status runs online against a fixture root, with a stub `gh` on a
// PATH outside the repository answering from a world (scripts/fixtures/github-state/gh-stub.mjs). No test calls GitHub.
// The clock is the real one, since a fixed test clock turns the read off (§5 When): dates are written relative to now.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { nextFormBreaks } from '../ci/checks/lib/next-form.mjs';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(SRC, 'scripts', 'fixtures', 'github-state');
const STATUS = join(SRC, 'ci', 'status.mjs');
const made = [];
const tmp = (p) => {
  const d = mkdtempSync(join(tmpdir(), p));
  made.push(d);
  return d;
};
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString();
const ymd = (ms) => iso(ms).slice(0, 10);

// The stub `gh`, once: an executable outside the repository that loads gh-stub.mjs.
const BIN = tmp('gh-bin-');
writeFileSync(join(BIN, 'gh'), `#!${process.execPath}\nimport(${JSON.stringify(join(FIX, 'gh-stub.mjs'))}).then((m) => m.main());\n`);
chmodSync(join(BIN, 'gh'), 0o755);
const EMPTY = tmp('gh-none-');
// git alone, linked into a folder of its own: the folder the real git sits in may hold the real gh too, and no test may reach it.
const GIT_DIR = tmp('gh-git-');
symlinkSync(execFileSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).trim(), join(GIT_DIR, 'git'));

// An issue body as the form renders it.
const body = ({ blockedBy = 'none', touches, extra = '' } = {}) =>
  `### Problem\n\nSENTINEL-problem\n\n### Links\n\nPart of: #9 · Blocked by: ${blockedBy}${touches ? ` · Touches: ${touches}` : ''} · Lane: bounded\n${extra}`;
const issue = (number, f = {}) => ({ number, state: 'OPEN', body: body(f), ...f.issue });

// The base world: M2 holds #10 (done), #11 with sub-issues #12 (done), #13, #14 (blocked by #13) and #15, and #16.
const world = (w = {}) => ({
  viewer: 'owner',
  issues: [
    issue(10, { issue: { state: 'CLOSED', stateReason: 'COMPLETED' } }),
    { ...issue(11), subIssues: [issue(12, { issue: { state: 'CLOSED', stateReason: 'COMPLETED' } }), issue(13, { touches: 'ci/c/**' }), issue(14, { blockedBy: '#13', touches: 'ci/d/**' }), issue(15, { touches: 'ci/a/**' })] },
    issue(16, { touches: 'ci/b.mjs' }),
  ],
  ...w,
});
const CONTENTS = ['1. Finished slice (F-01) · #10', '2. Slice with steps (F-02) · #11', '3. Single slice (F-03) · #16'];

// A root with M2 active around today, optionally a git checkout with branches: [{ name, daysAgo, claim }], each with its
// claim commit unless `claim` is false, and origin/main at the base unless `origin` is false.
function root({ contents = CONTENTS, branches = [], origin = true } = {}) {
  const d = tmp('gh-root-');
  cpSync(join(FIX, 'root'), d, { recursive: true });
  const now = Date.now();
  writeFileSync(join(d, 'docs', 'milestones', 'M2-booking.md'), `---\nid: M2\nstatus: active\nkind: mvp\nappetite: ${ymd(now - 5 * DAY)}..${ymd(now + 20 * DAY)}\n---\n\n# Booking\n\n## Contents\n\n${contents.join('\n')}\n`);
  if (branches.length) {
    const git = (args, env = {}) => execFileSync('git', args, { cwd: d, env: { ...process.env, ...env }, stdio: 'ignore' });
    git(['init', '-q', '-b', 'main']);
    git(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'base']);
    if (origin) git(['update-ref', 'refs/remotes/origin/main', 'main']);
    for (const b of branches) {
      const date = iso(now - b.daysAgo * DAY);
      git(['switch', '-q', '-c', b.name, 'main']);
      git(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', b.claim === false ? 'review notes' : `claim #${b.name.match(/i(\d+)-/)?.[1]}`], { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
      git(['switch', '-q', 'main']);
    }
  }
  return d;
}

// Status, online, on `dir` with the stub answering from `w`. PATH holds the stub (and git) unless `gh: false`.
function run(w, { dir = root(), gh = true, flags = ['--online'], env = {} } = {}) {
  const wf = join(tmp('gh-world-'), 'world.json');
  writeFileSync(wf, JSON.stringify(w));
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !['CI', 'CHECK_TODAY', 'CHECK_NOW'].includes(k)));
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [STATUS, '--write', ...flags, dir], { encoding: 'utf8', env: { ...clean, PATH: `${gh ? BIN : EMPTY}:${GIT_DIR}`, GH_WORLD: wf, ...env } });
  const ms = Date.now() - t0;
  const state = (() => {
    try {
      return readFileSync(join(dir, 'STATE.md'), 'utf8');
    } catch {
      return '';
    }
  })();
  return { ...r, ms, dir, state, next: r.stdout.match(/^\*\*Next:\*\* (.*)$/m)?.[1] ?? '', lines: r.stdout.split('\n') };
}
const ghLines = (r) => r.lines.filter((l) => /GitHub|#\d/.test(l) && !/^- Step|^\| M/.test(l));
const pr = (number, f = {}) => ({ number, rollup: 'SUCCESS', files: ['src/x.mjs'], ...f });

test('a draft pull request whose feature doc moved, with no review naming it, gets one review-owed line', () => {
  const doc = 'dev/features/thing.md';
  const w = world({ mine: [pr(20, { isDraft: true, files: [doc], head: 'a'.repeat(40), base: 'b'.repeat(40) })], blobs: { [`${'a'.repeat(40)}:${doc}`]: '# F-9 — Thing\n\nVersion: 0.2 (2026-12-01)\n', [`${'b'.repeat(40)}:${doc}`]: '# F-9 — Thing\n\nVersion: 0.1 (2026-11-01)\n' } });
  const r = run(w);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^- GitHub: read · 1 open pull request of yours/m);
  assert.equal(r.lines.filter((l) => l.includes("Run /review-doc in a fresh session on #20's branch. Its feature doc (F-9) is at 0.2, and no review names that version.")).length, 1);
  // A doc new in the pull request counts as moved; a review the pull request adds that quotes the head's line clears it.
  const fresh = run({ ...w, blobs: { [`${'a'.repeat(40)}:${doc}`]: w.blobs[`${'a'.repeat(40)}:${doc}`] } });
  assert.match(fresh.stdout, /on #20's branch\. Its feature doc \(F-9\) is at 0\.2/);
  const rev = 'docs/reviews/2026-12-01-thing-0.2.md';
  const reviewed = run({ ...w, mine: [pr(20, { isDraft: true, files: [doc, rev] })], blobs: { ...w.blobs, [`${'a'.repeat(40)}:${rev}`]: `# Review\n\nReviewed: ${doc} @ abc1234\nVersion line: Version: 0.2 (2026-12-01)\n` } });
  assert.doesNotMatch(reviewed.stdout, /review-doc in a fresh session on #20/);
});

test('GitHub not read: each reason prints the offline view, one not-read line and no other GitHub line, and exits 0', () => {
  const cases = [
    ['gh is not installed', { gh: false }, world()],
    ['gh is not signed in', {}, world({ exit4: true })],
    ['gh is not signed in', {}, world({ fail: { call: 1, exit: 1, stderr: 'HTTP 401: Bad credentials (https://api.github.com/graphql)' } })],
    ['GitHub answered with an error', {}, world({ fail: { call: 1, exit: 1, stderr: 'error connecting to api.github.com' } })],
    ['GitHub answered with an error', {}, world({ issues: world().issues.map((i) => (i.number === 16 ? { ...i, body: body({ blockedBy: '#40' }) } : i)), fail: { call: 2, exit: 1, stderr: 'boom' } })],
    ['Issue repo was not found, or your gh login cannot read it', {}, world({ fail: { call: 1, exit: 1, stdout: JSON.stringify({ data: { repository: null }, errors: [{ type: 'NOT_FOUND', path: ['repository'] }] }) } })],
    ['more than 100 open pull requests of yours', {}, world({ mineCount: 101 })],
  ];
  for (const [reason, opts, w] of cases) {
    const r = run(w, opts);
    assert.equal(r.status, 0, reason);
    assert.ok(r.lines.includes(`- GitHub: not read (${reason})`), `${reason}\n${r.stdout}`);
    const others = ghLines(r).filter((l) => !l.startsWith('- GitHub: not read') && !l.includes(`Status did not read GitHub this time (${reason})`) && !/\* \*\*Next|Next:/.test(l));
    assert.deepEqual(others.filter((l) => /Merge #|red check|review-doc in a fresh session on|Shape #|stale branch|Start #/.test(l)), [], reason);
    assert.equal(r.lines.filter((l) => l.includes('Status did not read GitHub this time')).length, 1, reason);
    assert.match(r.next, /Status did not read GitHub, so it cannot name the next issue/, reason);
  }
});

test('a gh that answers after 6 seconds is killed at 5, and status exits 0 within 5 seconds of its offline time', () => {
  const dir = root();
  const offline = run(world(), { dir, flags: [] }).ms;
  const r = run(world({ sleepMs: 6000 }), { dir });
  assert.equal(r.status, 0);
  assert.ok(r.lines.includes('- GitHub: not read (timed out after 5 seconds)'), r.stdout);
  assert.ok(r.ms < 5000 + 2 * offline + 500, `${r.ms} ms, offline ${offline} ms`);
});

test("other people's pull requests and issues are counted, never listed, and their number never turns the read off", () => {
  const others = Array.from({ length: 150 }, (_, k) => ({ login: `p${k}` }));
  const r = run(world({ mine: [], others, othersTotal: 150, shaped: [], shapeAll: 1 }));
  assert.match(r.stdout, /^- GitHub: read · 0 open pull requests of yours, 150 by other people \(counted\) · 0 issues of yours marked needs-shape, 1 by other people$/m);
  assert.doesNotMatch(r.stdout, /Merge #|red check|Shape #/);
});

test('a sentinel planted wherever GitHub text reaches the read appears nowhere in the output or STATE.md', () => {
  const doc = 'dev/features/thing.md';
  const rev = 'docs/reviews/2026-12-01-thing.md';
  const a = 'a'.repeat(40);
  const w = world({
    issues: world().issues.map((i) => (i.number === 16 ? { ...i, title: 'SENTINEL title', body: body({ touches: 'ci/b.mjs, SENTINEL/x', blockedBy: '#10 SENTINEL' }) } : i)),
    // Ready and green, so its merge line prints beside the review-owed line: both are built from its number only.
    mine: [pr(20, { body: 'Closes #13 SENTINEL', files: [doc, rev, 'src/SENTINEL.mjs'] })],
    refs: [{ name: 'i13-SENTINEL', date: iso(Date.now()) }],
    others: [{ login: 'SENTINEL' }],
    blobs: { [`${a}:${doc}`]: '# F-9 SENTINEL\n\nVersion: 0.2 SENTINEL\n', [`${a}:${rev}`]: '# SENTINEL\n\nReviewed: SENTINEL @ x\nVersion line: SENTINEL\n' },
  });
  const r = run(w);
  assert.match(r.stdout, /GitHub: read/);
  assert.match(r.stdout, /Merge #20 yourself/);
  assert.doesNotMatch(r.stdout, /SENTINEL/);
  assert.doesNotMatch(r.state, /SENTINEL/);
  assert.match(r.state, /GitHub: read/);
});

test('Next names the next ready issue, skipping one whose files an open pull request of yours changes', () => {
  const r = run(world({ mine: [pr(20, { isDraft: true, files: ['ci/c/x.mjs'] })] }));
  assert.equal(r.next, 'Start #15 in a fresh session with /work-ticket 15. It is ready, and it shares no file with work in progress. Agent, one issue per session.');
  assert.deepEqual(nextFormBreaks(r.next), []);
});

test("claims: a fresh remote claim and a stale local one hold their issues, and only the stale one gets a line", () => {
  const dir = root({ branches: [{ name: 'feat/i16-y', daysAgo: 3 }] });
  const r = run(world({ refs: [{ name: 'i15-x', date: iso(Date.now()) }] }), { dir });
  assert.doesNotMatch(r.stdout, /Start #15|Start #16/);
  assert.doesNotMatch(r.stdout, /stale branch holds #15/);
  assert.ok(r.lines.includes('- (you) A stale branch holds #16: resume it or delete it. It has had no commit for 2 days, and no open pull request is linked to #16. It blocks #16 being offered. It waits on nothing.'), r.stdout);
  assert.doesNotMatch(r.stdout, /feat\/i16-y|i15-x/);
});

test("a collaborator's linked pull request, or an offline run, keeps a quiet claim from being called stale", () => {
  const dir = root({ branches: [{ name: 'feat/i16-y', daysAgo: 3 }] });
  const linked = world();
  linked.issues = linked.issues.map((i) => (i.number === 16 ? { ...i, linked: 1 } : i));
  for (const r of [run(linked, { dir }), run(world(), { dir, flags: [] })]) {
    assert.doesNotMatch(r.stdout, /Start #16/);
    assert.doesNotMatch(r.stdout, /stale branch/);
  }
});

test('AR-1: a branch naming a closed issue claims nothing and is never called stale', () => {
  const dir = root({ branches: [{ name: 'i15-x', daysAgo: 5 }] });
  const w = world();
  w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 15 ? { ...s, state: 'CLOSED', stateReason: 'COMPLETED', body: body({ touches: 'ci/b.mjs' }) } : s.number === 13 ? { ...s, body: body({ blockedBy: '#99', touches: 'ci/c/**' }) } : s));
  w.pulls = [{ number: 99, state: 'OPEN' }];
  const r = run(w, { dir });
  assert.match(r.next, /^Start #16 /);
  assert.doesNotMatch(r.stdout, /#15/);
});

test('AR-5: a red check on your pull request runs beside an agent main step on other files', () => {
  const r = run(world({ mine: [pr(20, { rollup: 'FAILURE', closes: [13], files: ['src/x.mjs'] })] }));
  assert.match(r.next, /^Start #15 /);
  const par = r.stdout.split('**In parallel:**')[1]?.split('## Where')[0] ?? '';
  assert.match(par, /\(you or an agent\) Look at the red check on #20\. It is marked ready and a check failed\./);
});

test('§6: merge, red-check and needs-shape each list your work, and not their negatives', () => {
  const r = run(world({ mine: [pr(20, { closes: [16] }), pr(21, { isDraft: true }), pr(22, { rollup: 'FAILURE' }), pr(23, { mergeable: 'CONFLICTING' })], shaped: [30] }));
  assert.match(r.stdout, /\(you\) Merge #20 yourself\. It is ready and its checks are green\. An agent asks you and never merges it\..* It blocks the active milestone closing\./);
  assert.doesNotMatch(r.stdout, /Merge #2[123]/);
  assert.match(r.stdout, /Look at the red check on #22\./);
  assert.doesNotMatch(r.stdout, /red check on #2[013]/);
  assert.match(r.stdout, /\(you and an agent\) Shape #30 in a fresh session with \/log-feature #30\./);
  const many = run(world({ shaped: [30, 31, 32, 33, 34], shapedCount: 104 }));
  assert.match(many.stdout, /Shape the 104 issues of yours marked needs-shape \(#30, #31, #32 and 101 more\)/);
});

test('Blocked by numbers (#607): pull requests hold or clear, an unknown number is one line, and a done leaf says nothing', () => {
  const w = world();
  const set = (n, blockedBy) => (w.issues = w.issues.map((i) => (i.number === n ? { ...i, body: body({ blockedBy, touches: 'ci/b.mjs' }) } : i)));
  set(16, '#50, #51, #52, #53');
  w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 15 ? { ...s, body: body({ blockedBy: '#40', touches: 'ci/a/**' }) } : s.number === 13 ? { ...s, body: body({ blockedBy: '#41', touches: 'ci/c/**' }) } : s.number === 12 ? { ...s, body: body({ blockedBy: '#50' }) } : s));
  w.pulls = [{ number: 40, state: 'MERGED' }, { number: 41, state: 'CLOSED' }];
  w.mine = [pr(20, { closes: [16] })];
  const r = run(w);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /GitHub: read/);
  assert.match(r.next, /^Start #15 /);
  assert.ok(r.lines.includes("- (you) Correct or remove #50, #51, #52 and 1 more on #16's Blocked by line. GitHub holds no issue or pull request by those numbers in this repository. It blocks #16 being offered. It waits on nothing."), r.stdout);
  assert.ok(r.lines.includes('- (you) #13 is held: PR #41 closed unmerged; check the wait. It blocks #13 being offered. It waits on nothing.'), r.stdout);
  assert.doesNotMatch(r.stdout, /#12's Blocked by/);
  assert.match(r.stdout, /Merge #20 yourself/);
  // A NOT_FOUND beside an error of another type fails the read.
  const bad = run({ ...w, extraErrors: { 2: [{ type: 'FORBIDDEN', path: ['repository', 'p50'] }] } });
  assert.ok(bad.lines.includes('- GitHub: not read (GitHub answered with an error)'), bad.stdout);
});

test('a milestone item whose issue GitHub does not hold is never offered, gets one line, and every other line stays', () => {
  const r = run(world({ mine: [pr(20, { closes: [16] })] }), { dir: root({ contents: [...CONTENTS, '4. Lost slice (F-04) · #17'] }) });
  assert.match(r.stdout, /GitHub: read/);
  assert.equal(r.lines.filter((l) => /^- \(you\) Check item 4 of M2: its issue #17 is not in this repository, as GitHub reads it\. Correct the item's marker in the milestone file\.( It can start now, after the steps above\.)? It blocks the active milestone closing\. It waits on nothing\.$/.test(l)).length, 1, r.stdout);
  assert.doesNotMatch(r.stdout, /Start #17/);
  assert.match(r.stdout, /Merge #20 yourself/);
});

test("an owed row waits on its item issue's open Blocked by number, and on an unknown issue when GitHub was not read", () => {
  const contents = ['1. Shipped slice (F-01) · #16', '   Owed: journey "book a walk" — local'];
  const w = world();
  w.issues = w.issues.map((i) => (i.number === 16 ? { ...i, body: body({ blockedBy: '#13', touches: 'ci/b.mjs' }) } : i));
  const dir = root({ contents });
  assert.match(run(w, { dir }).stdout, /#16 · item 1 · 1 owed\. It blocks the active milestone closing\. It waits on #13\./);
  assert.match(run(w, { dir, flags: [] }).stdout, /#16 · item 1 · 1 owed\. It blocks the active milestone closing\. It waits on an unknown issue, since status did not read GitHub\./);
});

test('caps: more than 100 branches, 50 sub-issues, 100 changed files or 20 blobs are each said, never silent', () => {
  const refs = Array.from({ length: 100 }, (_, k) => ({ name: `b${k}`, date: iso(Date.now()) }));
  const r = run(world({ refs, refsTotal: 101 }));
  assert.match(r.stdout, /\(you\) Delete the merged branches on GitHub\. The repository has more than 100 branches/);
  assert.doesNotMatch(r.next, /^Start #/);
  const w = world();
  w.issues[1] = { ...w.issues[1], subTotal: 51 };
  assert.match(run(w).stdout, /\(you or an agent\) Split M2 item 2\. Its issue has more than 50 sub-issues, so status cannot plan it\./);
  const big = run(world({ mine: [pr(20, { filesTotal: 101 }), pr(21, { files: Array.from({ length: 21 }, (_, k) => `docs/reviews/r${k}.md`).concat('dev/features/x.md') })] }));
  assert.match(big.stdout, /Check by hand that #20's feature doc has a current review/);
  assert.match(big.stdout, /Check by hand that #21's feature doc has a current review/);
  const closes = run(world({ mine: [pr(22, { closes: [16], closesTotal: 21 })] }));
  assert.match(closes.stdout, /Merge #22 yourself\..* It blocks the active milestone closing, and more\./);
});

test('AR-3: a local branch named for a ticket claims it only with its claim commit; with no base to read, it claims', () => {
  const review = { name: 'owner/i13-review', daysAgo: 3, claim: false };
  const r = run(world(), { dir: root({ branches: [review] }) });
  assert.match(r.next, /^Start #13 /);
  assert.doesNotMatch(r.stdout, /stale branch/);
  const closed = run(world(), { dir: root({ branches: [review], origin: false }) });
  assert.doesNotMatch(closed.next, /^Start #13 /);
  assert.match(closed.stdout, /A stale branch holds #13/);
});
