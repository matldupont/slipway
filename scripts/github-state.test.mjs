// The GitHub read of `pnpm status` (F-17 §5–§7, #541): status runs online against a fixture root, with a stub `gh` on a
// PATH outside the repository answering from a world (scripts/fixtures/github-state/gh-stub.mjs). No test calls GitHub.
// The clock is the real one, since a fixed test clock turns the read off (§5 When): dates are written relative to now.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { itemWaits, localBranches, WAIT_CUT } from '../ci/checks/lib/github-lines.mjs';
import { readGitHub } from '../ci/checks/lib/github-state.mjs';
import { answer } from './fixtures/github-state/gh-stub.mjs';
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
// The test's own git calls: no GIT_* variable a hook may export, and no personal or system config.
const GIT_ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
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
  titlesAlways: true,
  issues: [
    issue(10, { issue: { state: 'CLOSED', stateReason: 'COMPLETED' } }),
    { ...issue(11), subIssues: [issue(12, { issue: { state: 'CLOSED', stateReason: 'COMPLETED' } }), issue(13, { touches: 'ci/c/**' }), issue(14, { blockedBy: '#13', touches: 'ci/d/**' }), issue(15, { touches: 'ci/a/**' })] },
    issue(16, { touches: 'ci/b.mjs' }),
  ],
  ...w,
});
const CONTENTS = ['1. Finished slice (F-01) · #10', '2. Slice with steps (F-02) · #11', '3. Single slice (F-03) · #16'];

// A root with M2 active around today, optionally a git checkout with branches: [{ name, daysAgo, claim }], each with its
// claim commit by t@t unless `claim` is false; origin/main at the base unless `origin` is false. A branch with `tracks`
// is the session's own: origin's branch of its name is its upstream, and user.email is its claim commit's author.
function root({ contents = CONTENTS, branches = [], origin = true } = {}) {
  const d = tmp('gh-root-');
  cpSync(join(FIX, 'root'), d, { recursive: true });
  const now = Date.now();
  writeFileSync(join(d, 'docs', 'milestones', 'M2-booking.md'), `---\nid: M2\nstatus: active\nkind: mvp\nappetite: ${ymd(now - 5 * DAY)}..${ymd(now + 20 * DAY)}\n---\n\n# Booking\n\n## Contents\n\n${contents.join('\n')}\n`);
  if (branches.length) {
    const git = (args, env = {}) => execFileSync('git', args, { cwd: d, env: { ...GIT_ENV, ...env }, stdio: 'ignore' });
    git(['init', '-q', '-b', 'main']);
    git(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'base']);
    if (origin) git(['update-ref', 'refs/remotes/origin/main', 'main']);
    if (branches.some((b) => b.tracks)) {
      git(['remote', 'add', 'origin', 'https://example.invalid/r.git']);
      git(['config', 'user.email', 't@t']);
    }
    for (const b of branches) {
      const date = iso(now - b.daysAgo * DAY);
      git(['switch', '-q', '-c', b.name, 'main']);
      git(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', b.claim === false ? 'review notes' : `claim #${b.name.match(/i(\d+)-/)?.[1]}`], { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
      if (b.tracks) {
        git(['update-ref', `refs/remotes/origin/${b.name}`, b.name]);
        git(['branch', `--set-upstream-to=origin/${b.name}`, b.name]);
      }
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
const at = (h) => `2026-12-01T${String(h).padStart(2, '0')}:00:00Z`;
const check = (name, conclusion = 'SUCCESS', h = 10) => ({ name, conclusion, startedAt: h === null ? null : at(h) });
const META = check('meta');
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
  // The slower of two offline runs, so one quick run does not set the bound.
  const offline = Math.max(run(world(), { dir, flags: [] }).ms, run(world(), { dir, flags: [] }).ms);
  // #20 is ready and green, so its merge line would print had the read ended.
  const r = run(world({ sleepMs: 6000, mine: [pr(20)] }), { dir });
  assert.equal(r.status, 0);
  assert.ok(r.lines.includes('- GitHub: not read (timed out after 5 seconds)'), r.stdout);
  assert.ok(r.ms < 5000 + offline, `${r.ms} ms, offline ${offline} ms`);
  assert.match(r.stdout, /Status did not read GitHub this time \(timed out after 5 seconds\)/);
  assert.doesNotMatch(r.stdout, /#20|Merge #|merge it/);
});

test("other people's pull requests and issues are counted, never listed, and their number never turns the read off", () => {
  // A ready green mergeable pull request and a red one, by another author, among 150; and a stranger's needs-shape issue.
  const ready = { login: 'p0', number: 40, rollup: 'SUCCESS', closes: [16], files: ['src/y.mjs'] };
  const red = { login: 'p1', number: 41, rollup: 'FAILURE', files: ['src/z.mjs'] };
  const others = [ready, red, ...Array.from({ length: 148 }, (_, k) => ({ login: `p${k + 2}` }))];
  const r = run(world({ mine: [], others, othersTotal: 150, shaped: [], shapeAll: 1 }));
  assert.match(r.stdout, /^- GitHub: read · 0 open pull requests of yours, 150 by other people \(counted\) · 0 issues of yours marked needs-shape, 1 by other people$/m);
  assert.doesNotMatch(r.stdout, /Merge #|red check|Shape #|#4[01]/);
  // Others are the total less the owner's own.
  const mixed = run(world({ mine: [pr(20, { isDraft: true }), pr(21, { isDraft: true })], othersTotal: 5 }));
  assert.match(mixed.stdout, /^- GitHub: read · 2 open pull requests of yours, 3 by other people \(counted\)/m);
});

test('a sentinel planted wherever GitHub text reaches the read appears nowhere in the output or STATE.md', () => {
  const doc = 'dev/features/thing.md';
  const rev = 'docs/reviews/2026-12-01-thing.md';
  const a = 'a'.repeat(40);
  const w = world({
    issues: world().issues.map((i) => (i.number === 16 ? { ...i, title: 'SENTINEL title', body: body({ touches: 'ci/b.mjs, SENTINEL/x', blockedBy: '#10 SENTINEL' }) } : i.number === 11 ? { ...i, subIssues: i.subIssues.map((s) => ({ ...s, title: `SENTINEL leaf ${s.number}` })) } : i)),
    // Ready and green, so its merge line prints beside the review-owed line: both are built from its number only.
    mine: [pr(20, { body: 'Closes #13 SENTINEL', closes: [30], files: [doc, rev, 'src/SENTINEL.mjs'], checks: [META, check('verify'), check('SENTINEL')] })],
    refs: [{ name: 'i13-SENTINEL', date: iso(Date.now()) }],
    others: [{ login: 'SENTINEL' }],
    blobs: { [`${a}:${doc}`]: '# F-9 SENTINEL\n\nVersion: 0.2 SENTINEL\n', [`${a}:${rev}`]: '# SENTINEL\n\nReviewed: SENTINEL @ x\nVersion line: SENTINEL\n' },
  });
  // #30 is closed by the pull request and is no leaf: its title, body and Touches entries stay inside the read.
  w.issues.push({ ...issue(30, { touches: 'SENTINEL/y', extra: '\nSENTINEL-closing' }), title: 'SENTINEL closing' });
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

test("an open pull request holds its closing issue's Touches as well as its changed paths, and no more (#774)", () => {
  // #30 is outside the milestone. The draft changes only #16's file, so #13 is held by #30's Touches alone, and #15 is free.
  const w = world({ mine: [pr(20, { isDraft: true, closes: [30], files: ['ci/b.mjs'] })] });
  w.issues.push(issue(30, { touches: 'ci/c/x.mjs' }));
  assert.match(run(w).next, /^Start #15 /);
  // An issue closed in another repository adds nothing: #15 is still free.
  assert.match(run({ ...w, mine: [pr(20, { isDraft: true, closes: [30, { number: 31, repo: 'other/repo' }], files: ['ci/b.mjs'] })] }).next, /^Start #15 /);
  // A closing issue that is a leaf of the milestone holds its Touches too: #13's files hold #16.
  w.issues = w.issues.map((i) => (i.number === 16 ? { ...i, body: body({ touches: 'ci/c/y.mjs' }) } : i));
  assert.match(run({ ...w, mine: [pr(20, { isDraft: true, closes: [13], files: ['ci/a/x.mjs'] })] }).next, /^Finish the open work on M2 \(#13\)\./);
});

test('a pull request whose closing issues are not all read with a readable Touches holds every file (#774)', () => {
  const cases = [
    ['no Touches line', {}, {}],
    ['an unreadable Touches line', { touches: 'the docs (note)' }, {}],
    ['a closing issue past the 20 read', { touches: 'ci/z.mjs' }, { closesTotal: 21 }],
    ['a closing issue counted but not returned', { touches: 'ci/z.mjs' }, { closesTotal: 2 }],
    ['more changed files than were read', { touches: 'ci/z.mjs' }, { filesTotal: 101 }],
  ];
  for (const [name, closing, f] of cases) {
    const w = world({ mine: [pr(20, { isDraft: true, closes: [30], files: ['src/x.mjs'], ...f })] });
    w.issues.push(issue(30, closing));
    const r = run(w);
    assert.equal(r.next, 'Finish the open work on M2 (#20). No other issue of M2 can start beside it yet. Agent, one issue per session.', name);
    assert.doesNotMatch(r.stdout, /Start #1[356]/, name);
  }
});

test('a Touches line cut at 500 characters is unknown only when the cut falls inside it, for a leaf and a closing issue (#774)', () => {
  // The cut falls inside a path, so what is left of the line still reads as a list: only the cut mark makes it unknown.
  const inside = `${Array.from({ length: 20 }, (_, k) => `lib/a-long-folders/file-${k}.mjs`).join(', ')}, ci/b.mjs`;
  assert.match(`Part of: #9 · Blocked by: none · Touches: ${inside}`.slice(0, 500), /[a-z]$/);
  const after = (t) => `${t} · Note: ${'x'.repeat(600)}`;
  const closing = (touches) => {
    const w = world({ mine: [pr(20, { isDraft: true, closes: [30], files: ['src/x.mjs'] })] });
    w.issues.push(issue(30, { touches }));
    return run(w).next;
  };
  assert.match(closing(inside), /^Finish the open work on M2 \(#20\)\./);
  assert.match(closing(after('ci/c/x.mjs')), /^Start #15 /);
  // A leaf, #13, beside a pull request of yours on other files: unknown is not picked beside it, a whole list is.
  const leaf = (touches) => {
    const w = world({ mine: [pr(20, { isDraft: true, files: ['src/x.mjs'] })] });
    w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 13 ? { ...s, body: body({ touches }) } : s));
    return run(w).next;
  };
  assert.match(leaf(inside), /^Start #15 /);
  assert.match(leaf(after('ci/c/**')), /^Start #13 /);
});

test('a Blocked by part past the cut at 500 characters holds its leaf, with the reason; one that ends before it is read as today (#781)', () => {
  // #15 is closed, so #13 is the only leaf that could be offered ahead of #16.
  const leaf = (text) => {
    const w = world();
    w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 13 ? { ...s, body: text } : s.number === 15 ? { ...s, state: 'CLOSED', stateReason: 'COMPLETED' } : s));
    return run(w);
  };
  const links = (l) => `### Links\n\n${l}\n`;
  const long = 'x'.repeat(600);
  // Every number before the cut is a done issue: read short, the leaf would be ready.
  const past = links(`Part of: #9 · Touches: ci/c/** · Blocked by: ${'#10, '.repeat(100)}#16 · Lane: bounded`);
  const labelPast = links(`Part of: #9 · Touches: ci/c/** · Note: ${long} · Blocked by: #16`);
  for (const text of [past, labelPast]) {
    const r = leaf(text);
    assert.match(r.next, /^Start #16 /);
    assert.ok(r.lines.includes("- (you) Shorten the line over 500 characters in #13's issue, its Links line or one with a long HTML comment. Status cuts lines there, so it cannot read what blocks #13. It blocks #13 being offered. It waits on nothing."), r.stdout);
  }
  // The same long line, cut after the part: a done blocker leaves #13 ready, and an open one holds it.
  const done = leaf(links(`Part of: #9 · Touches: ci/c/** · Blocked by: #10 · Note: ${long}`));
  assert.match(done.next, /^Start #13 /);
  assert.doesNotMatch(done.stdout, /Shorten the line/);
  const open = leaf(links(`Part of: #9 · Touches: ci/c/** · Blocked by: #16 · Note: ${long}`));
  assert.match(open.next, /^Start #16 /);
  assert.doesNotMatch(open.stdout, /Shorten the line/);
  // A part that ends on character 500 is whole, with the separator itself cut.
  const head = 'Part of: #9 · Touches: ci/c/** · Blocked by: ';
  const exact = `${head}${' '.repeat(500 - head.length - 3)}#10 · Note: ${long}`;
  assert.equal(exact.indexOf(' · Note'), 500);
  assert.match(leaf(links(exact)).next, /^Start #13 /);
});

test('a Links part is unknown whatever moves it past the cut, and read as today when the cut leaves it whole (#781)', () => {
  // The read alone, with the stub answering in process: #13's body, then what status holds for it.
  const read = (text) => {
    const w = world();
    w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 13 ? { ...s, body: text } : s));
    const dir = root();
    writeFileSync(join(dir, 'AGENT.md'), readFileSync(join(FIX, 'root', 'AGENT.md')));
    return readGitHub(dir, (args) => answer(w, args).stdout, [11]);
  };
  const leaf = (text) => read(text).leaves.find((l) => l.n === 13);
  const long = 'x'.repeat(600);
  const hide = `<!-- ${long} -->`;
  const held = [
    ['a comment before the label', `### Links\n\nPart of: #9 · Touches: ci/c/** · ${hide} Blocked by: #16\n`],
    ['a comment inside the part', `### Links\n\nPart of: #9 · Touches: ci/c/** · Blocked by: #10, ${hide} #16\n`],
    ['indentation', `### Links\n\n${' '.repeat(470)}Part of: #9 · Touches: ci/c/** · Blocked by: #10, #16\n`],
    ['lone CR line ends', `### Links\r\rPart of: #9 · Touches: ci/c/** · Blocked by: ${'#10, '.repeat(100)}#16\r`],
    ['a comment the cut leaves open, closed on the Links line', `### Problem\n\n${hide}\n\n### Links\n\nBlocked by: #16 <!-- why -->\n`],
  ];
  for (const [name, text] of held) assert.deepEqual([leaf(text).cut, leaf(text).unfiled], [true, true], name);
  // Touches: a comment before the part pushes its last entries past the cut.
  const paths = Array.from({ length: 14 }, (_, k) => `ci/file-${k}.mjs`).join(', ');
  assert.equal(leaf(`### Links\n\nBlocked by: none · <!-- ${'x'.repeat(330)} --> · Touches: ${paths}\n`).touches, null);
  assert.deepEqual(leaf(`### Links\n\nBlocked by: none · Touches: ${paths}\n`).touches?.length, 14);
  // Whole, with the separator after the part cut at each of its characters, or the heading padded past the cut.
  const head = 'Part of: #9 · Touches: ci/c/** · Blocked by: ';
  for (const end of [497, 498, 499, 500]) {
    const l = leaf(`### Links\n\n${head}${' '.repeat(end - head.length - 3)}#10 · Note: ${long}\n`);
    assert.deepEqual([l.cut, l.unfiled, l.blockers], [false, false, [{ n: 10, status: 'done' }]], String(end));
  }
  assert.equal(leaf(`### Links${' '.repeat(600)}\n\n${head}#10\n`).cut, false);
  // An item issue's own Blocked by: what it owes waits on an unknown issue, with the reason.
  const w = world();
  w.issues = w.issues.map((i) => (i.number === 16 ? { ...i, body: `### Links\n\nNote: ${long} · Blocked by: #13\n` } : i));
  const data = readGitHub(root(), (args) => answer(w, args).stdout, [16]);
  assert.equal(itemWaits({ state: 'read', data }, 16), WAIT_CUT);
});

test("a red check is held by its closing issue's Touches too (#774)", () => {
  // #13 makes the row block the milestone, so it may run beside the main step; #30 is outside it.
  const mine = [pr(20, { rollup: 'FAILURE', closes: [13, 30], files: ['src/x.mjs'] }), pr(21, { isDraft: true, files: ['lib/y.mjs'] })];
  const beside = (touches) => {
    const w = world({ mine });
    w.issues.push(issue(30, { touches }));
    const par = run(w).stdout.split('**In parallel:**')[1]?.split('## Where')[0] ?? '';
    return par.includes('Look at the red check on #20');
  };
  assert.equal(beside('docs/z.md'), true);
  assert.equal(beside('lib/y.mjs'), false);
});

test("claims: a fresh remote claim and a stale local one hold their issues, and only the stale one gets a line", () => {
  const dir = root({ branches: [{ name: 'feat/i16-y', daysAgo: 3 }] });
  const r = run(world({ refs: [{ name: 'i15-x', date: iso(Date.now()) }] }), { dir });
  assert.doesNotMatch(r.stdout, /Start #15|Start #16/);
  assert.doesNotMatch(r.stdout, /stale branch holds #15/);
  assert.ok(r.lines.includes('- (you) A stale branch holds #16: resume it or delete it. It has had no commit for 2 days, and no open pull request is linked to #16. It blocks #16 being offered. It waits on nothing.'), r.stdout);
  assert.doesNotMatch(r.stdout, /feat\/i16-y|i15-x/);
  // A longer number, or `i` inside a word, names no claim.
  assert.match(run(world({ refs: [{ name: 'i150-z', date: iso(Date.now()) }, { name: 'xi15-', date: iso(Date.now()) }] })).stdout, /Start #15/);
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

test('a milestone item whose issue GitHub does not hold is held: its run matches one where #17 is held, never one where it is open', () => {
  const dir = root({ contents: [...CONTENTS, '4. Lost slice (F-04) · #17'] });
  const mine = [pr(20, { closes: [16] })];
  const lost = run(world({ mine }), { dir });
  assert.match(lost.stdout, /GitHub: read/);
  assert.equal(lost.lines.filter((l) => /^- \(you\) Check item 4 of M2: its issue #17 is not in this repository, as GitHub reads it\. Correct the item's marker in the milestone file\.( It can start now, after the steps above\.)? It blocks the active milestone closing\. It waits on nothing\.$/.test(l)).length, 1, lost.stdout);
  // #17 held (blocked by open #13) and #17 open give these runs; the lost one matches the held one, line for line.
  const held = run(world({ mine, issues: [...world().issues, issue(17, { blockedBy: '#13', touches: 'ci/e/**' })] }), { dir });
  const rest = (r) => r.lines.filter((l) => !l.includes('#17') && !/^- \(you\) Check item 4/.test(l) && l !== '- nothing');
  assert.deepEqual(rest(lost), rest(held));
  // Open, #17 would be offered: the case the lost one must never match.
  // With nothing in progress, an open #17 with no sub-issues would be offered even with unknown files.
  const open = run(world({ issues: [...world().issues, issue(17)] }), { dir: root({ contents: ['4. Lost slice (F-04) · #17'] }) });
  assert.match(open.next, /^Start #17 /);
  const lostAlone = run(world(), { dir: root({ contents: ['4. Lost slice (F-04) · #17'] }) });
  assert.doesNotMatch(lostAlone.next, /^Start #17 /);
  assert.doesNotMatch(lost.stdout, /Start #17/);
  assert.match(lost.stdout, /Merge #20 yourself/);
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
  assert.match(big.stdout, /Check by hand whether #20 changes a feature doc and, if it does, that the doc has a current review\. Status cannot read all of its changed paths\./);
  assert.doesNotMatch(big.stdout, /#20's feature doc/);
  assert.match(big.stdout, /Check by hand that #21's feature doc has a current review\. Status would have to read too many of its files\./);
  const odd = run(world({ mine: [pr(23, { files: ['ci/a b.mjs'] })] }));
  assert.match(odd.stdout, /Check by hand whether #23 changes a feature doc/);
  assert.doesNotMatch(odd.stdout, /#23's feature doc/);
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

test('an error answer, a forbidden token among them, asks for a rerun and then gh auth status', () => {
  const r = run(world({ fail: { call: 1, exit: 1, stdout: JSON.stringify({ data: { repository: null }, errors: [{ type: 'FORBIDDEN', path: ['repository'] }] }) } }));
  assert.ok(r.lines.includes('- GitHub: not read (GitHub answered with an error)'), r.stdout);
  assert.match(r.stdout, /Run pnpm status again; if it fails again, run gh auth status\. Status did not read GitHub this time \(GitHub answered with an error\)/);
});

test('a sub-issue in another repository is never offered, and keeps the milestone from reading as done', () => {
  const w = world();
  w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 15 ? { ...s, repo: 'other/repo' } : s));
  const r = run(w);
  assert.doesNotMatch(r.stdout, /#15/);
  const done = world();
  const shut = { state: 'CLOSED', stateReason: 'COMPLETED' };
  done.issues = done.issues.map((i) => ({ ...i, ...shut, subIssues: i.subIssues?.map((s) => ({ ...s, ...shut, ...(s.number === 15 ? { repo: 'other/repo', state: 'OPEN', stateReason: null } : {}) })) }));
  assert.doesNotMatch(run(done).next, /^Run \/close-milestone/);
});

test("an item's own issue left open over closed sub-issues keeps the milestone from reading as done (#767)", () => {
  const shut = { state: 'CLOSED', stateReason: 'COMPLETED' };
  const all = world();
  all.issues = all.issues.map((i) => ({ ...i, ...shut, subIssues: i.subIssues?.map((s) => ({ ...s, ...shut })) }));
  const open = { ...all, issues: all.issues.map((i) => (i.number === 11 ? { ...i, state: 'OPEN', stateReason: null } : i)) };
  const r = run(open);
  assert.match(r.stdout, /GitHub: read/);
  assert.equal(r.next, 'Close #11, or file what is left on it as a sub-issue. Every sub-issue of it is closed. You.');
  assert.equal(run(all).next, 'Run /close-milestone for M2. Every issue of it is closed. You, an afternoon.');
});

test('local branches git cannot list claim every open leaf', () => {
  const dir = root();
  writeFileSync(join(dir, '.git'), 'gitdir: /nonexistent/slipway-test\n');
  const r = run(world(), { dir });
  assert.match(r.stdout, /GitHub: read/);
  assert.doesNotMatch(r.next, /^Start #/);
  // From a folder below the checkout's top too; a folder in no checkout has no branches.
  mkdirSync(join(dir, 'docs', 'deep'));
  assert.equal(localBranches(join(dir, 'docs', 'deep')), null);
  // Reached through a link from outside the checkout, as git finds it: from the real path.
  const link = join(tmp('gh-link-'), 'deep');
  symlinkSync(join(dir, 'docs', 'deep'), link);
  assert.equal(localBranches(link), null);
  assert.deepEqual(localBranches(tmp('gh-plain-')), []);
});

test("Next's online rows: a ready leaf with unknown files when nothing is in progress, your own pull request as open work, every issue closed, and none ready", () => {
  const shut = { state: 'CLOSED', stateReason: 'COMPLETED' };
  // Only #16 is open, with no Touches line.
  const one = world();
  one.issues = one.issues.map((i) => (i.number === 16 ? { ...i, body: body() } : { ...i, ...shut, subIssues: i.subIssues?.map((s) => ({ ...s, ...shut })) }));
  assert.match(run(one).next, /^Start #16 /);
  // With your draft pull request open and naming no leaf, that leaf's unknown files overlap it: the open work is named.
  assert.equal(run({ ...one, mine: [pr(20, { isDraft: true })] }).next, 'Finish the open work on M2 (#20). No other issue of M2 can start beside it yet. Agent, one issue per session.');
  // Every issue closed.
  const all = world();
  all.issues = all.issues.map((i) => ({ ...i, ...shut, subIssues: i.subIssues?.map((s) => ({ ...s, ...shut })) }));
  assert.equal(run(all).next, 'Run /close-milestone for M2. Every issue of it is closed. You, an afternoon.');
  // Open issues, none ready and none in progress.
  const held = { ...one, issues: one.issues.map((i) => (i.number === 16 ? { ...i, body: body({ blockedBy: '#13' }) } : i.number === 11 ? { ...i, subIssues: i.subIssues.map((s) => (s.number === 13 ? { ...s, state: 'OPEN', stateReason: null, body: body({ blockedBy: '#99' }) } : s)) } : i)), pulls: [{ number: 99, state: 'OPEN' }] };
  assert.equal(run(held).next, "Clear what holds M2's open issues. None is ready, and the lines below say what each waits on. Agent, one issue per session.");
});

test('while a lesson review leads, no issue that writes its files is offered beside it (#741)', () => {
  const w = world();
  w.issues.find((i) => i.number === 16).body = body({ touches: 'process/lessons/**' });
  const offered = (ahead) => {
    const dir = root();
    mkdirSync(join(dir, 'process', 'lessons'), { recursive: true });
    writeFileSync(join(dir, 'process', 'lessons', 'PL-1-x.md'), `---\nid: PL-1\nrule: x\nenforcement:\n  status: prose\n  pointer: AGENT.md\n  review-by: ${ymd(Date.now() + ahead * DAY)}\n---\n`);
    const r = run(w, { dir });
    return { r, par: r.stdout.split('**In parallel:**')[1]?.split('## Where')[0] ?? '' };
  };
  const near = offered(5);
  assert.match(near.r.next, /^Answer 1 lesson review before /);
  assert.match(near.r.stdout, /^\*\*Then:\*\* Start #/m);
  assert.doesNotMatch(near.par, /Start #16/);
  assert.match(offered(20).par, /Start #16/, 'a review that does not lead holds nothing');
});

test('shaping is offered beside an online pick with one ready issue', () => {
  const w = world();
  w.issues = w.issues.map((i) => (i.number === 16 ? { ...i, state: 'CLOSED', stateReason: 'COMPLETED' } : i.number === 11 ? { ...i, subIssues: i.subIssues.map((s) => (s.number === 15 ? { ...s, state: 'CLOSED', stateReason: 'COMPLETED' } : s)) } : i));
  const r = run(w, { dir: root({ contents: [...CONTENTS, '4. New slice (F-05)'] }) });
  assert.match(r.next, /^Start #13 /);
  const par = r.stdout.split('**In parallel:**')[1]?.split('## Where')[0] ?? '';
  assert.match(par, /\/log-feature M2#4/);
});

test('an owed row waits on an unknown issue when GitHub was read but could not read its issue', () => {
  // #16 of another repository shares its number with this repository's #16, which waits on #13.
  const contents = ['1. Shipped slice (F-01) · other/repo#16', '   Owed: journey "book a walk" — local', '2. Lost slice (F-02) · #17', '   Owed: journey "pay" — local', '3. Single slice (F-03) · #16'];
  const w = world();
  w.issues = w.issues.map((i) => (i.number === 16 ? { ...i, body: body({ blockedBy: '#13', touches: 'ci/b.mjs' }) } : i));
  const r = run(w, { dir: root({ contents }) });
  assert.match(r.stdout, /GitHub: read/);
  assert.equal(r.lines.filter((l) => l.includes('It waits on an unknown issue, since status could not read its issue.')).length, 2, r.stdout);
  assert.doesNotMatch(r.stdout, /since status did not read GitHub/);
});

test('a ready leaf is not offered when its Blocked by line is unreadable or its item still owes a check', () => {
  const w = world();
  w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 13 ? { ...s, body: body({ blockedBy: 'after the spike', touches: 'ci/c/**' }) } : s));
  assert.match(run(w).next, /^Start #15 /);
  const shut = { state: 'CLOSED', stateReason: 'COMPLETED' };
  const only16 = world();
  only16.issues = only16.issues.map((i) => (i.number === 11 ? { ...i, subIssues: i.subIssues.map((s) => ({ ...s, ...shut })) } : i));
  const owes = run(only16, { dir: root({ contents: ['1. Slice with steps (F-02) · #11', '2. Single slice (F-03) · #16', '   Owed: journey "x" — local'] }) });
  assert.match(owes.stdout, /GitHub: read/);
  assert.doesNotMatch(owes.stdout, /Start #16/);
});

test('the stale line needs a dated claim, and an open pull request naming the leaf keeps it quiet', () => {
  const refs = Array.from({ length: 100 }, (_, k) => ({ name: `b${k}`, date: iso(Date.now()) }));
  assert.doesNotMatch(run(world({ refs, refsTotal: 101 })).stdout, /stale branch/);
  const dir = root({ branches: [{ name: 'feat/i16-y', daysAgo: 3 }] });
  assert.doesNotMatch(run(world({ mine: [pr(20, { isDraft: true, body: 'Part of #16' })] }), { dir }).stdout, /stale branch/);
});

test('AR-3: a branch past 500 commits claims, whatever its subjects', () => {
  const dir = root({ branches: [{ name: 'owner/i13-review', daysAgo: 0, claim: false }] });
  const marks = Array.from({ length: 500 }, (_, k) => `commit refs/heads/owner/i13-review\ncommitter t <t@t> 1700000000 +0000\ndata 3\nc${String(k).padStart(2, '0').slice(-2)}\n${k === 0 ? 'from refs/heads/owner/i13-review^0\n' : ''}`).join('\n');
  execFileSync('git', ['fast-import', '--quiet'], { cwd: dir, input: marks, env: GIT_ENV, stdio: ['pipe', 'ignore', 'ignore'] });
  assert.doesNotMatch(run(world(), { dir }).next, /^Start #13 /);
});

test('merge and red-check lines: not with changes requested, and not on a draft', () => {
  const r = run(world({ mine: [pr(20, { reviewDecision: 'CHANGES_REQUESTED' }), pr(21, { isDraft: true, rollup: 'FAILURE' })] }));
  assert.match(r.stdout, /GitHub: read · 2 open pull requests/);
  assert.doesNotMatch(r.stdout, /Merge #20|red check on #21/);
});

// The needed checks on the head commit (F-17 §6): green alone covers only the checks that reported.
const YET = /\(you\) Do not merge #20 yet: `verify` has not passed on its head commit\. Re-run all jobs of its CI run, or push a commit\./;

test('the merge line needs a successful `verify` and `meta` on the head commit; without one, a line says which', () => {
  const cases = [
    ['verify absent', [META], YET],
    ['verify skipped', [META, check('verify', 'SKIPPED')], YET],
    ['a skipped job under another name', [META, check("x && 'verify' || 'verify (not run)'", 'SKIPPED')], YET],
    ['meta absent', [check('verify')], /Do not merge #20 yet: `meta` has not passed on its head commit\./],
    ['both absent', [check('Pages')], /Do not merge #20 yet: `meta` and `verify` have not passed on its head commit\./],
    ['another kind of context', [META, {}], YET],
  ];
  for (const [what, checks, line] of cases) {
    const r = run(world({ mine: [pr(20, { closes: [16], checks })] }));
    assert.match(r.stdout, /GitHub: read/, what);
    assert.match(r.stdout, line, what);
    assert.doesNotMatch(r.stdout, /Merge #20 yourself/, what);
    assert.equal(r.lines.filter((l) => /#20\b/.test(l) && /merge/i.test(l)).length, 1, `${what}\n${r.stdout}`);
  }
});

test('the newest run of a check decides: a later failure, pending or cancelled run after a success holds the merge line', () => {
  // The rollup is held green, so only the names can hold the line.
  const later = [['failed', check('verify', 'FAILURE', 12)], ['pending', check('verify', null, 12)], ['queued, with no start', check('verify', null, null)], ['cancelled', check('verify', 'CANCELLED', 12)], ['failed at the same second', check('verify', 'FAILURE', 11)]];
  for (const [what, c] of later) for (const checks of [[META, check('verify', 'SUCCESS', 11), c], [c, check('verify', 'SUCCESS', 11), META]]) {
    const r = run(world({ mine: [pr(20, { checks })] }));
    assert.match(r.stdout, YET, what);
    assert.doesNotMatch(r.stdout, /Merge #20 yourself/, what);
  }
  for (const [what, checks] of [['a draft skip, then a pass', [META, check('verify', 'SKIPPED', 10), check('verify', 'SUCCESS', 12)]], ['a pass, then a skip', [META, check('verify', 'SUCCESS', 10), check('verify', 'SKIPPED', 12)]], ['cancelled, then a pass', [META, check('verify', 'CANCELLED', 10), check('verify', 'SUCCESS', 12)]]]) {
    assert.match(run(world({ mine: [pr(20, { checks })] })).stdout, /Merge #20 yourself/, what);
  }
});

test('a repository marked as a template needs no `verify`, and still needs `meta`', () => {
  assert.match(run(world({ isTemplate: true, mine: [pr(20, { checks: [META] })] })).stdout, /Merge #20 yourself/);
  assert.match(run(world({ isTemplate: true, mine: [pr(20, { checks: [check('Pages')] })] })).stdout, /Do not merge #20 yet: `meta` has not passed/);
});

test('checks GitHub did not list, or listed in part, give a line to look on GitHub, never a merge line and never silence', () => {
  for (const [what, w] of [['none sent', { mine: [pr(20, { checks: null })] }], ['over 100', { mine: [pr(20, { checksTotal: 101 })] }], ['no isTemplate', { isTemplate: null, mine: [pr(20)] }]]) {
    const r = run(world(w));
    assert.match(r.stdout, /\(you\) Check on GitHub that every required check passed on #20 before you merge it\. Status could not read which checks ran\./, what);
    assert.doesNotMatch(r.stdout, /Merge #20 yourself|Do not merge #20/, what);
  }
});

test('red, pending and draft pull requests read as before, whatever checks are missing', () => {
  const r = run(world({ mine: [pr(20, { rollup: 'FAILURE', checks: [] }), pr(21, { rollup: 'PENDING', checks: [] }), pr(22, { isDraft: true, checks: [] })] }));
  assert.match(r.stdout, /Look at the red check on #20\./);
  assert.doesNotMatch(r.stdout, /merge #2[012]|#2[12] before you merge/i);
});

test('no review-owed line when the Version line did not move, or a review in the checkout names it', () => {
  const doc = 'dev/features/thing.md';
  const [a, b] = ['a'.repeat(40), 'b'.repeat(40)];
  const same = run(world({ mine: [pr(20, { isDraft: true, files: [doc], head: a, base: b })], blobs: { [`${a}:${doc}`]: '# F-9 — Thing\n\nVersion: 0.2 (2026-12-01)\n', [`${b}:${doc}`]: '# F-9 — Thing\n\nVersion: 0.2 (2026-12-01)\n' } }));
  assert.match(same.stdout, /GitHub: read/);
  assert.doesNotMatch(same.stdout, /review-doc in a fresh session on #20/);
  const dir = root();
  mkdirSync(join(dir, 'docs', 'reviews'));
  writeFileSync(join(dir, 'docs', 'reviews', '2026-12-01-thing-0.2.md'), `# Review\n\nReviewed: ${doc} @ abc1234\nVersion line: Version: 0.2 (2026-12-01)\n`);
  const local = run(world({ mine: [pr(20, { isDraft: true, files: [doc], head: a, base: b })], blobs: { [`${a}:${doc}`]: '# F-9 — Thing\n\nVersion: 0.2 (2026-12-01)\n', [`${b}:${doc}`]: '# F-9 — Thing\n\nVersion: 0.1 (2026-11-01)\n' } }), { dir });
  assert.match(local.stdout, /GitHub: read/);
  assert.doesNotMatch(local.stdout, /review-doc in a fresh session on #20/);
});

test("Next names only your open pull requests: a remote claim and your own local claim commit hold their issue, unnamed", () => {
  const shut = { state: 'CLOSED', stateReason: 'COMPLETED' };
  // Only #15 is ready.
  const w = world();
  w.issues = w.issues.map((i) => (i.number === 16 ? { ...i, ...shut } : i.number === 11 ? { ...i, subIssues: i.subIssues.map((s) => (s.number === 15 ? s : { ...s, ...shut })) } : i));
  const wait = 'Wait for the open work on M2. Every ready issue of it is claimed or shares files with work in progress. You.';
  const theirs = run({ ...w, refs: [{ name: 'i15-x', date: iso(Date.now()) }] });
  assert.equal(theirs.next, wait);
  assert.deepEqual(nextFormBreaks(theirs.next), []);
  // A local branch for #15 that is the session's own and holds its claim commit, and nothing else in progress.
  const own = run(w, { dir: root({ branches: [{ name: 'feat/i15-y', daysAgo: 0, tracks: true }] }) });
  assert.equal(own.next, wait);
  assert.doesNotMatch(own.next, /#15/);
  // Your open pull request naming #15 is named.
  assert.equal(run({ ...w, mine: [pr(20, { isDraft: true, body: 'Part of #15', files: ['ci/a/x.mjs'] })] }).next, 'Finish the open work on M2 (#15). No other issue of M2 can start beside it yet. Agent, one issue per session.');
});

test('a count GitHub gives that is not a whole number fails the read', () => {
  for (const bad of [1.5, '3']) {
    const r = run(world({ othersTotal: bad }));
    assert.ok(r.lines.includes('- GitHub: not read (GitHub answered with an error)'), `${bad}\n${r.stdout}`);
  }
});

test('an issue your pull request closes in another repository is not taken for this one', () => {
  const r = run(world({ mine: [pr(20, { isDraft: true, closes: [{ number: 13, repo: 'other/repo' }], files: ['src/x.mjs'] })] }));
  assert.match(r.next, /^Start #13 /);
});

test('no ready issue gives the Clear row, whatever else is open', () => {
  const held = world();
  held.issues = held.issues.map((i) => (i.number === 16 ? { ...i, body: body({ blockedBy: '#99', touches: 'ci/b.mjs' }) } : i.number === 11 ? { ...i, subIssues: i.subIssues.map((s) => (s.number === 12 ? s : { ...s, body: body({ blockedBy: '#99', touches: 'ci/c/**' }) })) } : i));
  held.pulls = [{ number: 99, state: 'OPEN' }];
  const clear = "Clear what holds M2's open issues. None is ready, and the lines below say what each waits on. Agent, one issue per session.";
  // Your own pull request that names none of them.
  assert.equal(run({ ...held, mine: [pr(50, { isDraft: true, files: ['README.md'] })] }).next, clear);
  // Only another person's claim.
  assert.equal(run({ ...held, refs: [{ name: 'i15-x', date: iso(Date.now()) }] }).next, clear);
});

// A root that owes two file-writing things: the review of a feature doc (a fresh session's) and an open question in it (the owner's).
function owingRoot() {
  const dir = root();
  mkdirSync(join(dir, 'docs', 'features'));
  writeFileSync(join(dir, 'docs', 'features', 'thing.md'), '# F-9 — Thing\n\nVersion: 0.1 (2026-12-01)\n\n[NEEDS CLARIFICATION: which colour]\n');
  return dir;
}
const beside = (r) => {
  const at = r.lines.indexOf('**In parallel:**');
  return at < 0 ? '' : r.lines.slice(at + 1, r.lines.indexOf('', at + 1)).join('\n');
};

test('the Wait row writes no file and leaves you free, so file-writing work of yours and an agent is offered beside it (#771)', () => {
  const shut = { state: 'CLOSED', stateReason: 'COMPLETED' };
  const w = world();
  w.issues = w.issues.map((i) => (i.number === 16 ? { ...i, ...shut } : i.number === 11 ? { ...i, subIssues: i.subIssues.map((s) => (s.number === 15 ? s : { ...s, ...shut })) } : i));
  const r = run({ ...w, refs: [{ name: 'i15-x', date: iso(Date.now()) }] }, { dir: owingRoot() });
  assert.match(r.next, /^Wait for the open work on M2\./);
  assert.match(beside(r), /Run \/review-doc docs\/features\/thing\.md/);
  assert.match(beside(r), /\(you\) Open question: docs\/features\/thing\.md/);
});

test('the Clear row writes no file, so file-writing work is offered beside it (#771)', () => {
  const held = world();
  held.issues = held.issues.map((i) => (i.number === 16 ? { ...i, body: body({ blockedBy: '#99', touches: 'ci/b.mjs' }) } : i.number === 11 ? { ...i, subIssues: i.subIssues.map((s) => (s.number === 12 ? s : { ...s, body: body({ blockedBy: '#99', touches: 'ci/c/**' }) })) } : i));
  held.pulls = [{ number: 99, state: 'OPEN' }];
  const r = run(held, { dir: owingRoot() });
  assert.match(r.next, /^Clear what holds M2's open issues\./);
  assert.match(beside(r), /Run \/review-doc docs\/features\/thing\.md/);
});

// #772: M2 with every issue closed but item #11's own.
const openItem = () => {
  const shut = { state: 'CLOSED', stateReason: 'COMPLETED' };
  const w = world();
  w.issues = w.issues.map((i) => ({ ...i, ...shut, subIssues: i.subIssues?.map((s) => ({ ...s, ...shut })), ...(i.number === 11 ? { state: 'OPEN', stateReason: null } : {}) }));
  return w;
};
const CLOSE_11 = 'Close #11, or file what is left on it as a sub-issue. Every sub-issue of it is closed. You.';
const OWED = '   Owed: journey "x" — local';

test('an open item issue with an owed check is named by the owed-check line, even when another item has no check line (#772)', () => {
  const contents = [CONTENTS[0], CONTENTS[1], OWED, CONTENTS[2]];
  const r = run(openItem(), { dir: root({ contents }) });
  assert.match(r.next, /^Run the 1 owed check on #11\. /);
  assert.doesNotMatch(r.next, /Close #/);
  assert.deepEqual(nextFormBreaks(r.next), []);
});

test('an open item issue with no check left is named for closing, and never while any open item has a check not passed (#772)', () => {
  const r = run(openItem());
  assert.equal(r.next, CLOSE_11);
  assert.deepEqual(nextFormBreaks(r.next), []);
  // A passed check is not owed.
  const passed = '   Ran: journey "x" — local 2026-12-01 pass https://github.com/o/r/issues/11#issuecomment-1';
  assert.equal(run(openItem(), { dir: root({ contents: [CONTENTS[0], CONTENTS[1], passed, CONTENTS[2]] }) }).next, CLOSE_11);
  // A second open item with no check line never names #11 for closing while #11 owes, nor the second while #11 owes.
  const two = openItem();
  two.issues = two.issues.map((i) => (i.number === 16 ? { ...i, state: 'OPEN', stateReason: null, subIssues: [issue(12, { issue: { state: 'CLOSED', stateReason: 'COMPLETED' } })] } : i));
  const unreadable = '   Owed: journey';
  for (const line of [OWED, unreadable]) assert.doesNotMatch(run(two, { dir: root({ contents: [CONTENTS[0], CONTENTS[1], line, CONTENTS[2]] }) }).next, /Close #/);
  // Your open pull request naming the issue keeps it off the line.
  assert.doesNotMatch(run({ ...openItem(), mine: [pr(20, { isDraft: true, body: 'Part of #11' })] }).next, /^Close #/);
  // Nor is an issue with a sub-issue in another repository, which status does not read.
  const away = openItem();
  away.issues[1].subIssues = away.issues[1].subIssues.map((s) => (s.number === 15 ? { ...s, repo: 'other/repo' } : s));
  assert.doesNotMatch(run(away).next, /^Close #/);
  // Nor one with more than 50 sub-issues, whose others status never read.
  const many = openItem();
  many.issues[1] = { ...many.issues[1], subTotal: 51 };
  assert.doesNotMatch(run(many).next, /^Close #/);
  // Another repository's #16, listed first, is not this repository's #16: the first item of this one is named.
  assert.equal(run(two, { dir: root({ contents: [CONTENTS[0], '2. Away slice (F-05) · other/repo#16', CONTENTS[1], CONTENTS[2]] }) }).next, CLOSE_11);
});

test('the owed-check line passes over an item with no check line only while an owed item issue is open (#772)', () => {
  // Offline, nothing says an item issue is open: the item with no check line keeps the old line (#682).
  const contents = [CONTENTS[0], CONTENTS[1], OWED, CONTENTS[2]];
  assert.doesNotMatch(run(openItem(), { dir: root({ contents }), flags: [] }).next, /owed check/);
  // Online, the item that owes is closed and the open one has no check line: the open one is named.
  assert.equal(run(openItem(), { dir: root({ contents: [CONTENTS[0], CONTENTS[1], CONTENTS[2], OWED] }) }).next, CLOSE_11);
});

test('an item whose issue is in another repository keeps the milestone from reading as done (#772)', () => {
  const all = openItem();
  all.issues = all.issues.map((i) => (i.number === 11 ? { ...i, state: 'CLOSED', stateReason: 'COMPLETED' } : i));
  const r = run(all, { dir: root({ contents: [...CONTENTS, '4. Away slice (F-05) · other/repo#7'] }) });
  assert.match(r.stdout, /GitHub: read/);
  assert.doesNotMatch(r.next, /Run \/close-milestone/);
  // Moved on, it is another milestone's.
  assert.match(run(all, { dir: root({ contents: [...CONTENTS, '4. Away slice (F-05) · other/repo#7 · moved to M3#1'] }) }).next, /^Run \/close-milestone/);
});

// #787: the lines that say why the close row is held. Each needs no open leaf, so the Clear row or the owed-check row stands as Next.
const heldLines = (r) => r.lines.filter((l) => /^- \(you\) (Check item|Check #|Close #|Finish #)/.test(l));
const away = (n = 4) => `${n}. Away slice (F-05) · other/repo#7`;
const reopened = (i) => ({ ...i, state: 'OPEN', stateReason: null, subIssues: [issue(12, { issue: { state: 'CLOSED', stateReason: 'COMPLETED' } })] });
const closed = (w) => ({ ...w, issues: w.issues.map((i) => (i.number === 11 ? { ...i, state: 'CLOSED', stateReason: 'COMPLETED' } : i)) });

test('an item whose issue is in another repository is named in Needs attention once every issue here is closed (#787)', () => {
  const r = run(closed(openItem()), { dir: root({ contents: [...CONTENTS, away()] }) });
  assert.match(r.next, /^Clear what holds M2's open issues\./);
  const held = heldLines(r);
  assert.equal(held.length, 1, r.stdout);
  assert.match(held[0], /Check item 4 of M2: its issue is in another repository, which status does not read\. Close it there if it is still open\. Once every item of M2 is done and M2's gate is green, run \/close-milestone by hand\. .*It blocks the active milestone closing/);
  // Moved on, it is another milestone's and holds nothing.
  assert.deepEqual(heldLines(run(closed(openItem()), { dir: root({ contents: [...CONTENTS, `${away()} · moved to M3#1`] }) })), []);
  // With a leaf still open, the other repository is not what holds the milestone yet.
  assert.deepEqual(heldLines(run(world(), { dir: root({ contents: [...CONTENTS, away()] }) })), []);
});

test('an open pull request of yours naming an open item issue is named beside the Clear row (#787)', () => {
  const r = run({ ...openItem(), mine: [pr(20, { isDraft: true, body: 'Part of #11' })] });
  assert.match(r.next, /^Clear what holds M2's open issues\./);
  const held = heldLines(r);
  assert.equal(held.length, 1, r.stdout);
  assert.match(held[0], /Finish #20, which names #11 \(item 2 of M2\)\. Then close #11, or file what is left on it as a sub-issue\./);
});

test('a sub-issue in another repository names the item that has it (#787)', () => {
  const w = openItem();
  w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 15 ? { ...s, repo: 'other/repo' } : s));
  const held = heldLines(run(w));
  assert.equal(held.length, 1);
  assert.match(held[0], /Check #11 \(item 2 of M2\): it has a sub-issue in another repository, which status does not read\. Close that one if it is still open, then close #11\. Once every item of M2 is done and M2's gate is green, run \/close-milestone by hand\./);
});

test('the lines for an item and a sub-issue in another repository use one wording about /close-milestone (#796)', () => {
  const w = openItem();
  w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 15 ? { ...s, repo: 'other/repo' } : s));
  const held = heldLines(run(w, { dir: root({ contents: [...CONTENTS, away()] }) }));
  assert.equal(held.length, 2);
  const said = held.map((l) => l.match(/[^.]*run \/close-milestone[^.]*\./)?.[0]);
  assert.deepEqual(said, Array(2).fill(" Once every item of M2 is done and M2's gate is green, run /close-milestone by hand."));
});

test('beside an unstarted item, a held line in another repository waits on every item and the gate (#796)', () => {
  const r = run(closed(openItem()), { dir: root({ contents: [...CONTENTS, away(), '5. New slice (F-04)'] }) });
  assert.match(r.next, /^Start item 5 of M2/);
  const held = heldLines(r);
  assert.equal(held.length, 1, r.stdout);
  assert.match(held[0], /Once every item of M2 is done and M2's gate is green, run \/close-milestone by hand\./);
});

test('an owed check on one open item issue is named beside a line for the other items that hold the close (#787)', () => {
  // #11 owes a check; #16 is open with none, and item 4 is in another repository.
  const two = openItem();
  two.issues = two.issues.map((i) => (i.number === 16 ? reopened(i) : i));
  const r = run(two, { dir: root({ contents: [CONTENTS[0], CONTENTS[1], OWED, CONTENTS[2], away()] }) });
  assert.match(r.next, /^Run the 1 owed check on #11\. /);
  const held = heldLines(r);
  assert.equal(held.length, 2, r.stdout);
  assert.ok(held.some((l) => /Check item 4 of M2: its issue is in another repository/.test(l)), r.stdout);
  assert.ok(held.some((l) => /Close #16 \(item 3 of M2\), or file what is left on it as a sub-issue\. Every sub-issue of it is closed; do it once the owed checks have run\./.test(l)), r.stdout);
  // The issue that owes the check has the owed-check line, and no line of its own.
  assert.ok(!held.some((l) => /#11/.test(l)));
});

test('every open item issue has its line, the one the Close row names too, so the list is whole whatever row leads (#787)', () => {
  const two = openItem();
  two.issues = two.issues.map((i) => (i.number === 16 ? reopened(i) : i));
  const r = run(two);
  assert.equal(r.next, CLOSE_11);
  assert.equal(heldLines(r).length, 2, r.stdout);
  assert.match(heldLines(r).join('\n'), /Close #11 \(item 2 of M2\)[^\n]*\n- \(you\) Close #16 \(item 3 of M2\), or file what is left on it as a sub-issue\. Every sub-issue of it is closed\. /);
  // An unstarted item leads Next, and the open item issues are listed all the same.
  const unstarted = run(two, { dir: root({ contents: [...CONTENTS, '4. New slice (F-04)'] }) });
  assert.match(unstarted.next, /^Start item 4 of M2/);
  assert.equal(heldLines(unstarted).length, 2, unstarted.stdout);
  // An item issue over 50 sub-issues keeps its unplannable line and gets no second one.
  const many = openItem();
  many.issues[1] = { ...many.issues[1], subTotal: 51 };
  const big = run(many);
  assert.deepEqual(heldLines(big), [], big.stdout);
  assert.match(big.stdout, /more than 50 sub-issues/);
});

test('a closed item issue with a sub-issue in another repository is named too, and no held line is offered In parallel (#787)', () => {
  const w = closed(openItem());
  w.issues[1].subIssues = w.issues[1].subIssues.map((s) => (s.number === 15 ? { ...s, repo: 'other/repo' } : s));
  const r = run(w);
  assert.match(r.next, /^Clear what holds M2's open issues\./);
  assert.equal(heldLines(r).length, 1, r.stdout);
  assert.match(heldLines(r)[0], /Check #11 \(item 2 of M2\): it has a sub-issue in another repository[^\n]*Close that one if it is still open\. Once every item of M2 is done and M2's gate is green, run \/close-milestone by hand\./);
  // Held lines have unknown files, so they stand in Needs attention and never beside the main step.
  assert.equal(beside(r).includes('Check #11'), false, r.stdout);
  assert.ok(r.lines.indexOf('## Needs attention') < r.lines.findIndex((l) => l.includes('Check #11')));
  // Three or more pull requests are named by their count past three.
  const many = run({ ...openItem(), mine: [20, 21, 22, 23].map((n) => pr(n, { isDraft: true, body: 'Part of #11' })) });
  assert.match(heldLines(many)[0], /^- \(you\) Finish #\d+, #\d+, #\d+ and 1 more, which name #11/);
});
