// The work-order page (F-07, dev/features/work-order.md): one case per Acceptance line, fixture roots in
// scripts/fixtures/work-order/, and a stub `gh` that answers from data below, so no test calls GitHub.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer, request } from 'node:http';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { escapeHtml, escapeShown } from '../ci/checks/lib/html.mjs';
import { collect, DEFAULT_PORT, keepFresh, parseArgs, realGh, render, serve } from '../ci/work-order.mjs';
import { answer } from './fixtures/github-state/gh-stub.mjs';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(SRC, 'scripts', 'fixtures', 'work-order');
const SCRIPT = join(SRC, 'ci', 'work-order.mjs');
const NOW = '2026-03-11T12:00:00Z';
process.env.CHECK_NOW = NOW;
delete process.env.CHECK_TODAY;

const made = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'work-order-'));
  made.push(d);
  return d;
};
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

// The full fixture outside any checkout, so the plan never reads this repository's branches as claims on its issues.
const FULL = tmp();
cpSync(join(FIX, 'full'), FULL, { recursive: true });

// An issue body as the form renders it: every section holds a sentinel except the designation.
const body = ({ blockedBy = 'none', touches, designation = 'mode: `regular` · model: `Sonnet 5` · effort: `medium`', place = 'x' } = {}) =>
  [
    `### Problem\n\nSENTINEL-problem-${place}`,
    `### Acceptance\n\nSENTINEL-acceptance-${place}`,
    `### Contract\n\nSENTINEL-contract-${place}`,
    `### Links\n\nPart of: #9 · Blocked by: ${blockedBy}${touches ? ` · Touches: ${touches}` : ''} · Lane: bounded`,
    `## Recommended Mode / Model / Effort\n\n${designation}`,
  ].join('\n\n');

const issue = (number, extra = {}) => ({ number, title: `Issue ${number}`, state: 'OPEN', stateReason: null, body: body(), ...extra });

// The fixture world of the first Acceptance block.
const world = () => ({
  issues: [
    issue(10, { state: 'CLOSED', stateReason: 'COMPLETED' }),
    issue(11, {
      subIssues: { nodes: [
        issue(12, { state: 'CLOSED', stateReason: 'COMPLETED' }),
        issue(13, { body: body({ touches: 'ci/c/**' }) }),
        issue(14, { body: body({ blockedBy: '#13', touches: 'ci/d/**' }) }),
        issue(15, { body: body({ touches: 'ci/a/**' }) }),
      ] },
    }),
    issue(16, { body: body({ touches: 'ci/b.mjs' }) }),
  ],
  prs: [{ number: 20, isDraft: true, body: 'Closes #13\n\nSENTINEL-pr', closes: [13] }],
});

// `gh` from a world, answered by the stub the status tests use (F-17 §5's calls), counted.
const shared = (w) => ({ viewer: 'owner', issues: w.issues.map((i) => ({ ...i, subIssues: i.subIssues?.nodes })), mine: w.prs, others: w.others, pulls: w.pulls, refs: w.refs });
function stub(w) {
  const calls = [];
  const gh = (args) => {
    calls.push(args);
    return answer(shared(w), args).stdout;
  };
  gh.calls = calls;
  return gh;
}

const page = (w = world(), root = FULL) => render(collect(root, stub(w)));
const between = (html, from, to) => html.split(from)[1]?.split(to)[0] ?? '';
const nextOf = (html) => between(html, '<h2>Next</h2>', '<h2>Items</h2>');
const text = (html) => html.replace(/<[^>]*>/g, '');

test('ready issues not overlapping work in progress are Next, in order; blocked ones are not; an unshaped item is offered', () => {
  const html = page();
  const next = nextOf(html);
  assert.match(next, /#15/);
  assert.match(next, /#16/);
  assert.doesNotMatch(next, /#14/);
  assert.match(next, /Shape item 4/);
  assert.match(next, /<code>\/log-feature M1#4<\/code>/);
  assert.match(items(html), /<code>\/log-feature M1#4<\/code>/);
  assert.match(next, /<code>\/work-ticket 15<\/code>/);
  assert.ok(next.indexOf('#15') < next.indexOf('#16') && next.indexOf('#16') < next.indexOf('Shape item 4'));
  assert.match(text(html), /#13 Issue 13 · PR #20 \(draft\)/);
  assert.match(text(html), /Blocked by #13 \(open\)/);
  const fin = between(html, '<h2>Finished</h2>', '</main>');
  assert.match(fin, /<details><summary>1 finished/, 'closed <details>');
  assert.match(fin, /Finished slice/);
  assert.doesNotMatch(between(html, '<h2>Items</h2>', '<h2>Finished</h2>'), /Finished slice/);
  assert.match(html, /day 3 of 7/);
  assert.match(html, /<h1>Harbour · <span class="id">M1<\/span> Booking<\/h1>/);
});

test('at most two calls here: the read status makes, and the blockers not already fetched; never a pull request list', () => {
  const gh = stub(world());
  collect(FULL, gh);
  assert.equal(gh.calls.length, 1, 'every blocker was already fetched');
  const w = world();
  w.issues[2].body = body({ blockedBy: '#99', touches: 'ci/b.mjs' });
  w.issues.push(issue(99, { state: 'CLOSED', stateReason: 'NOT_PLANNED' }));
  const gh3 = stub(w);
  const model = collect(FULL, gh3);
  assert.deepEqual(gh3.calls.map((c) => c[0]), ['api', 'api']);
  assert.ok(model.next.some((l) => l.n === 16), 'a dropped blocker is closed');
});

test('an issue in progress with an overlapping Touches keeps a ready issue out of Next', () => {
  const w = world();
  w.issues[1].subIssues.nodes[1] = issue(13, { body: body({ touches: 'ci/a/x.mjs' }) });
  const next = nextOf(page(w));
  assert.doesNotMatch(next, /#15/);
  assert.match(next, /#16/);
});

test('an unknown Touches overlaps everything: the first ready issue alone, "Touches: not listed"', () => {
  const w = {
    issues: [issue(10), issue(11, { body: body({ touches: 'ci/a/**' }) }), issue(16, { body: body({ touches: 'ci/b.mjs' }) })],
    prs: [],
  };
  const next = nextOf(page(w));
  assert.match(next, /#10/);
  assert.doesNotMatch(next, /#11|#16/);
  assert.doesNotMatch(next, /Shape item/);
  assert.match(next, /Touches: not listed/);
});

test('hostile text: markup and bidi in titles and designations are escaped, and only the three allowed parts of a body reach the page', () => {
  const w = world();
  const evil = '<script>alert(1)</script>‮"><img src=x onerror=alert(1)>';
  w.issues[2] = issue(16, { title: evil, body: body({ touches: 'ci/b.mjs', designation: evil, place: 'evil' }) });
  w.issues[1].subIssues.nodes[3] = issue(15, { body: body({ touches: 'ci/a/**', blockedBy: '#13 SENTINEL-unfiled', place: 'unfiled' }) });
  const html = page(w);
  assert.equal((html.match(/<script\b/gi) ?? []).length, 0);
  assert.equal((html.match(/<img\b/gi) ?? []).length, 0);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.ok(html.includes('\\u202e'), 'the bidi override is shown as \\u202e');
  assert.ok(!html.includes('‮'), 'and never raw');
  assert.equal((html.match(/SENTINEL/g) ?? []).length, 0);
  assert.match(html, /model: Sonnet 5/, 'the designation is read');
  assert.match(html, /Waits on work not filed yet/);
});

test('a designation is cut at 600 characters, and a Touches entry that breaks the rules makes the whole line unknown', () => {
  const w = world();
  w.issues[2] = issue(16, { body: body({ designation: 'd'.repeat(700), touches: 'ci/b.mjs, ../etc/passwd' }) });
  const model = collect(FULL, stub(w));
  const l = model.milestone.items[2].leaves[0];
  assert.equal(l.designation, `${'d'.repeat(600)}…`);
  assert.equal(l.touches, null);
  for (const bad of ['/abs', 'a b', 'a;b', 'ci/<x>', 'a,,b']) {
    w.issues[2] = issue(16, { body: body({ touches: bad }) });
    assert.equal(collect(FULL, stub(w)).milestone.items[2].leaves[0].touches, null, bad);
  }
});

test('a PR names a leaf only as a whole reference: #1 never matches #10; the lowest PR number wins', () => {
  const w = world();
  w.issues[2] = issue(16, { body: body({ touches: 'ci/b.mjs' }) });
  w.prs = [
    { number: 30, isDraft: false, body: 'Closes #160' },
    { number: 25, isDraft: false, body: 'part of #16' },
    { number: 22, isDraft: true, body: 'FIXES #16' },
    { number: 21, isDraft: false, body: 'See #16' },
  ];
  const leaf = collect(FULL, stub(w)).milestone.items[2].leaves[0];
  assert.deepEqual(leaf.pr, { n: 22, draft: true });
  assert.equal(leaf.status, 'pr');
  w.prs = [{ number: 30, isDraft: false, body: 'Closes #160' }];
  assert.equal(collect(FULL, stub(w)).milestone.items[2].leaves[0].status, 'open');
});

test('only your own open pull requests mark a leaf in progress; other people\'s are counted in the header (F-17 §10)', () => {
  const w = world();
  w.others = [{ number: 21, isDraft: false, body: 'Closes #15', login: 'someone', isCrossRepository: true }];
  const html = page(w);
  assert.match(text(html), /#15 Issue 15 · open/);
  assert.match(nextOf(html), /<code>\/work-ticket 15<\/code>/);
  assert.doesNotMatch(html, /PR #21/);
  assert.match(text(html), /1 open pull request by other people, not read/);
});

test('a ticket a branch claims reads so, with no command, no branch name and no place in Next (F-17 §5)', () => {
  const w = world();
  w.refs = [{ name: 'SENTINEL/i15-x', date: '2026-03-11T09:00:00Z' }];
  const html = page(w);
  assert.match(text(html), /#15 Issue 15 · claimed by a branch/);
  assert.doesNotMatch(html, /work-ticket 15/);
  assert.doesNotMatch(html, /SENTINEL/);
  assert.match(nextOf(html), /work-ticket 16/);
  assert.equal(collect(FULL, stub(w)).milestone.items[1].leaves[3].ready, false);
});

test('a sub-issue in another repository and an item over 50 sub-issues are said, and neither item reads as finished', () => {
  const done = { state: 'CLOSED', stateReason: 'COMPLETED' };
  const w = { issues: [issue(10, done), issue(11, { ...done, subIssues: { nodes: [issue(12, done), issue(7, { repo: 'other/repo' })] } }), issue(16, { ...done, subTotal: 51 })], prs: [] };
  const html = page(w);
  const shown = text(between(html, '<h2>Items</h2>', '<h2>Finished</h2>'));
  assert.match(shown, /A sub-issue of #11 is in another repository, which is not read\./);
  assert.match(shown, /Split M1 item 3\. Its issue has more than 50 sub-issues, so status cannot plan it\./);
  assert.match(between(html, '<h2>Finished</h2>', '</main>'), /1 finished/);
});

test('a step that is neither a ticket nor a shaping item is one escaped line with no command', () => {
  const shut = { state: 'CLOSED', stateReason: 'COMPLETED' };
  const w = { issues: [issue(10, shut), issue(11, { body: body({ touches: 'ci/a/**' }) }), issue(16, shut)], prs: [] };
  const lines = nextOf(page(w)).split('<article>').filter((a) => a.includes('/review-doc'));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^<p>\(fresh session\) Run \/review-doc docs\/PRD\.md [^<]*PRD&#39;s[^<]*<\/p><\/article>\s*$/);
});

test('a started item in another repository is shown, not read; a missing issue says so', () => {
  const root = tmp();
  cpSync(FULL, root, { recursive: true });
  const p = join(root, 'docs', 'milestones', 'M1-booking.md');
  writeFileSync(p, readFileSync(p, 'utf8').replace('· #16', '· other/repo#7').replace('· #10', '· #77'));
  const gh = stub(world());
  const html = render(collect(root, gh));
  assert.match(html, /in other\/repo; not read/);
  assert.match(text(html), /#77 not found/);
  assert.ok(gh.calls.every((c) => !c.join(' ').includes('i7:')), 'the foreign issue is never asked for');
});

test('an item whose sub-issues are all closed is not finished until its own issue is closed', () => {
  const w = world();
  w.issues[1].subIssues.nodes = w.issues[1].subIssues.nodes.map((i) => ({ ...i, state: 'CLOSED', stateReason: 'COMPLETED' }));
  w.prs = [];
  const open = page(w);
  assert.match(items(open), /Slice with steps/);
  assert.doesNotMatch(between(open, '<h2>Finished</h2>', '</main>'), /Slice with steps/);
  for (const stateReason of ['COMPLETED', 'NOT_PLANNED']) {
    w.issues[1] = { ...w.issues[1], state: 'CLOSED', stateReason };
    assert.match(between(page(w), '<h2>Finished</h2>', '</main>'), /Slice with steps/, stateReason);
  }
});

// Deferred checks (F-09, #176): an item that owes a check is not finished, whatever the state of its issue.
const OWED = '   Owed: staging journey "book a walk" — staging';
function owing(n, ...lines) {
  const root = tmp();
  cpSync(FULL, root, { recursive: true });
  const p = join(root, 'docs', 'milestones', 'M1-booking.md');
  const md = readFileSync(p, 'utf8').split('\n');
  md.splice(md.findIndex((l) => l.startsWith(`${n}. `)) + 1, 0, ...lines);
  writeFileSync(p, md.join('\n'));
  return root;
}
const shown = (html) => text(html).replace(/&#39;/g, "'");
const items = (html) => between(html, '<h2>Items</h2>', html.includes('<h2>Finished</h2>') ? '<h2>Finished</h2>' : '</main>');

test('an item with sub-issues that owes a check: its open rows are read as before, the heading says what is owed, and it is not finished', () => {
  const html = page(world(), owing(2, OWED));
  assert.match(nextOf(html), /#15/);
  assert.match(shown(items(html)), /2\. Slice with steps \(F-02\) · owes staging journey 'book a walk'/);
  assert.match(text(html), /#13 Issue 13 · PR #20 \(draft\)/);
  assert.match(html, /<code>\/work-ticket 15<\/code>/);
  assert.match(text(html), /#12 Issue 12 · done/, 'a sub-issue row never says what the item owes');
  assert.doesNotMatch(between(html, 'Slice with steps', '</article>').split('</h3>')[1], /owes/);
  const w = world();
  w.issues[1].subIssues.nodes = w.issues[1].subIssues.nodes.map((i) => ({ ...i, state: 'CLOSED', stateReason: 'COMPLETED' }));
  w.prs = [];
  w.issues[1] = { ...w.issues[1], state: 'CLOSED', stateReason: 'COMPLETED' };
  const shut = page(w, owing(2, OWED));
  assert.match(shown(items(shut)), /2\. Slice with steps \(F-02\) · owes staging journey 'book a walk'/, 'every sub-issue closed, and still not finished');
  assert.match(between(shut, '<h2>Finished</h2>', '</main>'), /<summary>1 finished/);
  assert.match(between(page(w), '<h2>Finished</h2>', '</main>'), /<summary>2 finished/, 'without the Owed: line it is finished');
});

// A copy of the fixture with its milestone file changed by `edit`.
function edited(edit) {
  const root = tmp();
  cpSync(FULL, root, { recursive: true });
  const p = join(root, 'docs', 'milestones', 'M1-booking.md');
  writeFileSync(p, edit(readFileSync(p, 'utf8')));
  return root;
}

test('a Contents line that starts with < is no item', () => {
  const root = edited((md) => `${md.trimEnd()}\n5. <what this slice is> · #99\n`);
  // #99 is open and ready: were its line read, Next would offer it.
  const w = world();
  w.issues.push(issue(99, { body: body({ touches: 'ci/z.mjs' }) }));
  assert.deepEqual(collect(root, stub(w)).milestone.items.map((i) => i.n), [1, 2, 3, 4]);
  assert.doesNotMatch(page(w, root), /work-ticket 99/);
});

test('a marker that names this repository is not read either', () => {
  const html = page(world(), edited((md) => md.replace('· #16', '· acme/harbour#16')));
  assert.match(text(html), /in acme\/harbour; not read/);
  assert.doesNotMatch(html, /work-ticket 16/);
});

test('an issue that owes a check has no command under any item that shows it', () => {
  const root = owing(3, OWED);
  const p = join(root, 'docs', 'milestones', 'M1-booking.md');
  writeFileSync(p, `${readFileSync(p, 'utf8').trimEnd()}\n5. The same issue again (F-05) · #16\n`);
  const w = world();
  w.issues[1].subIssues.nodes.push(issue(16, { body: body({ touches: 'ci/b.mjs' }) }));
  const html = page(w, root);
  assert.equal(shown(items(html)).match(/#16 Issue 16 · owes staging journey/g)?.length, 3);
  assert.doesNotMatch(html, /work-ticket 16/);
});

test('a milestone id that is not an id is in no command', () => {
  const html = page(world(), edited((md) => md.replace('id: M1', 'id: M1 SENTINEL words')));
  assert.match(html, /Slice not shaped yet/);
  assert.doesNotMatch(html, /log-feature M1 SENTINEL/);
});

test('a Blocked by line hidden past 500 characters is said on its ticket, not read as unfiled work', () => {
  const w = world();
  // The cut falls just after the `#`, which alone reads as work not filed.
  const head = 'Part of: #11 · Touches: ci/a/** · Lane: ';
  const tail = ' · Blocked by: #';
  w.issues[1].subIssues.nodes[3].body = `### Links\n\n${head}${'x'.repeat(500 - head.length - tail.length)}${tail}13`;
  const html = page(w);
  assert.match(shown(items(html)), /Shorten the line over 500 characters in #15's issue/);
  assert.doesNotMatch(text(html), /waits on work not filed yet/i);
  assert.doesNotMatch(nextOf(html), /work-ticket 15/);
});

test('only an open ticket shows a pull request', () => {
  const w = world();
  w.issues[1].subIssues.nodes[0] = { ...w.issues[1].subIssues.nodes[0], state: 'CLOSED', stateReason: 'COMPLETED' };
  w.prs = [...w.prs, { number: 30, isDraft: false, body: 'Closes #12' }];
  const html = page(w);
  assert.match(text(html), /#12 Issue 12 · done/);
  assert.doesNotMatch(html, /PR #30/);
});

test('a single-issue item that owes a check: not in Next, its row reads "owes …" with no /work-ticket command, not finished', () => {
  const html = page(world(), owing(3, OWED));
  assert.doesNotMatch(nextOf(html), /work-ticket 16/);
  assert.match(nextOf(page()), /#16/, 'without the Owed: line it is ready');
  assert.match(shown(items(html)), /#16 Issue 16 · owes staging journey 'book a walk'/);
  assert.doesNotMatch(text(html), /#16 Issue 16 · open/);
  assert.doesNotMatch(html, /\/work-ticket 16/);
  const model = collect(owing(3, OWED), stub(world()));
  assert.equal(model.milestone.items[2].leaves[0].ready, false);
});

test('an item whose issue was closed while it owes a check still reads "owes …", shown and not finished', () => {
  const html = page(world(), owing(1, OWED));
  assert.match(shown(items(html)), /1\. Finished slice \(F-01\) · owes staging journey 'book a walk'/);
  assert.match(shown(items(html)), /#10 Issue 10 · owes staging journey 'book a walk'/);
  assert.doesNotMatch(between(html, '<h3><span class="id">1.</span>', '</article>'), /done or dropped/, 'the row is not folded away');
  assert.doesNotMatch(html, /<h2>Finished<\/h2>/);
  assert.doesNotMatch(html, /\/work-ticket 10/);
});

test('a single-issue item with an open PR that owes a check: the row reads "PR #n · owes …"', () => {
  const w = world();
  w.prs.push({ number: 21, isDraft: false, body: 'Part of #16' });
  const html = page(w, owing(3, OWED));
  assert.match(shown(items(html)), /#16 Issue 16 · PR #21 · owes staging journey 'book a walk'/);
  assert.doesNotMatch(nextOf(html), /work-ticket 16/);
});

test('an unresolved fail reads "failed …", an unreadable line "owes" the line itself; a recorded pass owes nothing; project text is escaped', () => {
  const url = (n) => `https://github.com/acme/harbour/issues/16#issuecomment-${n}`;
  const failed = page(world(), owing(3, `   Ran: journey <b>"x"</b> — staging 2026-03-10 fail ${url(1)}`));
  assert.match(items(failed), /Single slice \(F-03\) · failed journey &lt;b&gt;&#39;x&#39;&lt;\/b&gt;<\/h3>/);
  assert.doesNotMatch(failed, /<b>'x'/);
  assert.doesNotMatch(failed, /issuecomment/, 'a URL is never on the page');
  const unreadable = page(world(), owing(3, '- owed: x — staging'));
  assert.match(shown(items(unreadable)), /3\. Single slice \(F-03\) · owes - owed: x — staging/);
  assert.doesNotMatch(nextOf(unreadable), /work-ticket 16/);
  const passed = page(world(), owing(3, `   Ran: x — staging 2026-03-09 fail ${url(1)}`, `   Ran: x — staging 2026-03-10 pass ${url(2)}`));
  assert.equal(passed, page(), 'the page reads as it does with no check lines');
});

test('no active milestone: exit 0 and the page says so', () => {
  const out = join(tmp(), 'page.html');
  const r = spawnSync(process.execPath, [SCRIPT, join(FIX, 'none'), '--out', out], { encoding: 'utf8', env: process.env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), out);
  assert.match(readFileSync(out, 'utf8'), /No milestone is active\. Run <code>pnpm status<\/code> for the next step\./);
});

// A `gh` on PATH that fails, and one planted where a repository could put it.
function fakeGh(dir, script) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'gh'), `#!/bin/sh\n${script}\n`);
  chmodSync(join(dir, 'gh'), 0o755);
  return dir;
}

test('an Issue repo that is not set, or a gh that fails, exits 1 naming the cause and leaves an existing file as it was', () => {
  const out = join(tmp(), 'page.html');
  writeFileSync(out, 'LAST GOOD PAGE');
  const bin = fakeGh(join(tmp(), 'bin'), 'echo "HTTP 401: SENTINEL-stderr" >&2; exit 1');
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  const bad = spawnSync(process.execPath, [SCRIPT, join(FIX, 'bad-repo'), '--out', out], { encoding: 'utf8', env });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /work-order: set Issue repo in AGENT\.md \(owner\/name\)/);
  const failing = spawnSync(process.execPath, [SCRIPT, FULL, '--out', out], { encoding: 'utf8', env });
  assert.equal(failing.status, 1);
  assert.equal(failing.stderr, 'work-order: gh failed (see gh auth status): gh is not signed in\n', 'the reason words, never gh\'s own');
  assert.equal(readFileSync(out, 'utf8'), 'LAST GOOD PAGE');
  assert.equal(existsSync(`${out}.tmp`), false);
});

test('gh is found outside the repository and node_modules: a planted gh never runs', () => {
  const root = tmp();
  cpSync(FULL, root, { recursive: true });
  mkdirSync(join(root, '.git'));
  const marker = join(tmp(), 'ran');
  const planted = fakeGh(join(root, 'node_modules', '.bin'), `touch ${marker}; exit 1`);
  const inRepo = fakeGh(join(root, 'tools'), `touch ${marker}; exit 1`);
  const real = join(tmp(), 'ran-real');
  const outside = fakeGh(join(tmp(), 'bin'), `touch ${real}; exit 1`);
  const elsewhere = fakeGh(join(tmp(), 'node_modules', '.bin'), `touch ${marker}; exit 1`);
  const env = { ...process.env, PATH: [planted, inRepo, elsewhere, outside, process.env.PATH].join(':') };
  const r = spawnSync(process.execPath, [SCRIPT, root, '--out', join(tmp(), 'p.html')], { encoding: 'utf8', env });
  assert.equal(r.status, 1);
  assert.equal(existsSync(real), true, 'the gh outside the repository did not run');
  assert.equal(existsSync(marker), false, 'the planted gh ran');
});

test('the same tree, answers and CHECK_NOW render byte-identical pages', () => {
  assert.equal(page(), page());
});

test('the page is self-contained: no script, no external request, a lang, light and dark, a scroll gutter', () => {
  const html = page();
  assert.doesNotMatch(html, /<script\b|\bsrc=|url\(|@import|<link\b/i);
  assert.match(html, /<html lang="en">/);
  assert.match(html, /prefers-color-scheme: dark/);
  assert.match(html, /html \{ scrollbar-gutter: stable; \}/);
  assert.match(html, /user-select: all/);
  for (const href of html.match(/href="[^"]*"/g) ?? []) assert.match(href, /^href="https:\/\/github\.com\/acme\/harbour\/issues\/\d+"$/);
});

test('escapeHtml drops a bidi override; escapeShown shows it as \\u202e; both escape markup', () => {
  assert.equal(escapeHtml('a‮b<&>"\''), 'ab&lt;&amp;&gt;&quot;&#39;');
  assert.equal(escapeShown('a‮b<&>"\''), 'a\\u202eb&lt;&amp;&gt;&quot;&#39;');
});

test('a root given without --out is the one read, and the page lands in the temp dir', () => {
  const home = tmp();
  const r = spawnSync(process.execPath, [SCRIPT, join(FIX, 'none')], { encoding: 'utf8', cwd: home, env: { ...process.env, TMPDIR: home } });
  assert.equal(r.status, 0, r.stderr);
  const file = join(realpathSync(home), 'work-order', 'acme-harbour.html');
  assert.equal(realpathSync(r.stdout.trim()), file);
  assert.match(readFileSync(file, 'utf8'), /No milestone is active/);
});

test('real gh answers a missing issue with data, a NOT_FOUND error and exit 1: the page says "not found", any other error stops it', () => {
  const run = (extra) => {
    const dir = tmp();
    const w = world();
    w.issues = w.issues.filter((i) => i.number !== 10);
    writeFileSync(join(dir, 'world.json'), JSON.stringify({ ...shared(w), extraErrors: { 1: extra } }));
    writeFileSync(join(dir, 'gh.mjs'), `import { main } from ${JSON.stringify(join(SRC, 'scripts', 'fixtures', 'github-state', 'gh-stub.mjs'))};\nmain();\n`);
    const bin = fakeGh(join(dir, 'bin'), `GH_WORLD='${join(dir, 'world.json')}' exec '${process.execPath}' '${join(dir, 'gh.mjs')}' "$@"`);
    const saved = process.env.PATH;
    process.env.PATH = `${bin}:${saved}`;
    try {
      return render(collect(FULL, realGh(FULL)));
    } finally {
      process.env.PATH = saved;
    }
  };
  assert.match(text(run([])), /#10 not found/);
  assert.throws(() => run([{ type: 'FORBIDDEN' }]), /gh failed/);
});

// Blocked by numbers that are not issues (F-07 0.3, #607): #16 is open, owes nothing and is ready but for its blocker.
const heldBy = (blockedBy, pulls = []) => {
  const w = world();
  w.issues[2] = issue(16, { body: body({ blockedBy, touches: 'ci/b.mjs' }) });
  w.pulls = pulls;
  return collect(FULL, stub(w));
};
const leaf16 = (model) => model.milestone.items.flatMap((i) => i.leaves).find((l) => l.n === 16);

test('a leaf blocked by an open pull request shows it open, linked to the pull request, and is not offered', () => {
  const model = heldBy('#40', [{ number: 40, state: 'OPEN' }]);
  const html = render(model);
  assert.match(text(html), /Blocked by #40 \(pull request, open\)/);
  assert.match(html, /href="https:\/\/github\.com\/acme\/harbour\/pull\/40"/);
  assert.ok(!model.next.some((l) => l.n === 16), 'an open pull request holds its ticket');
  assert.deepEqual(leaf16(model).findings, []);
});

test('a merged blocking pull request clears its leaf; one closed unmerged holds it with "check the wait"', () => {
  const merged = heldBy('#40', [{ number: 40, state: 'MERGED' }]);
  assert.match(text(render(merged)), /Blocked by #40 \(pull request, merged\)/);
  assert.ok(merged.next.some((l) => l.n === 16), 'a merged pull request clears');
  const closed = heldBy('#40', [{ number: 40, state: 'CLOSED' }]);
  const shown = text(render(closed));
  assert.match(shown, /Blocked by #40 \(pull request, closed unmerged\)/);
  assert.match(shown, /PR #40 closed unmerged; check the wait\./);
  assert.ok(!closed.next.some((l) => l.n === 16), 'a pull request closed unmerged holds until the line is edited');
});

test('through real gh, a Blocked by number GitHub holds as neither is unknown with one finding; the rest reads as if it were an open issue', () => {
  const w = world();
  w.issues[2] = issue(16, { body: body({ blockedBy: '#77', touches: 'ci/b.mjs' }) });
  w.issues[1].subIssues.nodes[0] = issue(12, { state: 'CLOSED', stateReason: 'COMPLETED', body: body({ blockedBy: '#77' }) });
  const dir = tmp();
  const answered = stub(w);
  collect(FULL, (args) => {
    const out = answered(args);
    if (args.some((x) => x.includes('viewer{'))) writeFileSync(join(dir, 'i.json'), out);
    return out;
  });
  const run = (answer, code) => {
    writeFileSync(join(dir, 'p.json'), JSON.stringify(answer));
    const bin = fakeGh(join(dir, 'bin'), `case "$*" in *issueOrPullRequest*) cat '${dir}/p.json'; exit ${code};; *) cat '${dir}/i.json'; exit 0;; esac`);
    const saved = process.env.PATH;
    process.env.PATH = `${bin}:${saved}`;
    try {
      return collect(FULL, realGh(FULL));
    } finally {
      process.env.PATH = saved;
    }
  };
  const missing = run({ data: { repository: { p77: null } }, errors: [{ type: 'NOT_FOUND', path: ['repository', 'p77'] }] }, 1);
  const open = run({ data: { repository: { p77: { __typename: 'Issue', state: 'OPEN', stateReason: null } } } }, 0);
  const shown = text(render(missing));
  assert.match(shown, /Blocked by #77 \(unknown\)/);
  assert.match(shown, /Correct or remove #77 on #16&#39;s Blocked by line\. GitHub holds no issue or pull request by that number in this repository\./);
  assert.ok(!missing.next.some((l) => l.n === 16), 'an unknown blocker holds its ticket');
  const leaves = (m) => m.milestone.items.flatMap((i) => i.leaves ?? []);
  assert.deepEqual(leaves(missing).find((l) => l.n === 12).findings, [], 'a done leaf holds nothing, so it gets no finding');
  assert.deepEqual(missing.next, open.next);
  // Every other leaf, and every blocker but #77 itself, reads the same.
  const others = (m) => leaves(m).filter((l) => l.n !== 16).map((l) => ({ ...l, blockers: l.blockers.filter((b) => b.n !== 77) }));
  assert.deepEqual(others(missing), others(open));
  assert.throws(() => run({ data: { repository: { p77: null } }, errors: [{ type: 'NOT_FOUND', path: ['repository', 'p77'] }, { type: 'FORBIDDEN' }] }, 1), /gh failed/);
  assert.throws(() => run({ data: { repository: { p77: { __typename: 'Issue', state: 'OPEN', stateReason: null } } }, errors: [{ type: 'NOT_FOUND', path: ['repository', 'p77'] }] }, 1), /gh failed/, 'a NOT_FOUND on an alias with data is not an answer');
  assert.throws(() => run({ data: { repository: { p77: null } }, errors: [{ type: 'NOT_FOUND' }] }, 1), /gh failed/, 'a NOT_FOUND naming no alias is not an answer');
  assert.throws(() => run({ data: { repository: null }, errors: [{ type: 'NOT_FOUND', path: ['repository'] }] }, 1), /gh failed/, 'a repository GitHub does not find is not an answer');
  assert.throws(() => run({ data: { repository: { p77: null } }, errors: [{ type: 'NOT_FOUND', path: ['repository', 'p77', 'x'] }] }, 1), /gh failed/, 'a NOT_FOUND below an alias is not an answer');
  assert.throws(() => run({ data: { repository: { p77: null } }, errors: [{ type: 'NOT_FOUND', path: ['viewer', 'p77'] }] }, 1), /gh failed/, 'a NOT_FOUND outside the repository is not an answer');
  assert.throws(() => run({ data: { repository: { p77: null } }, errors: [] }, 1), /gh failed/, 'an exit 1 with no error is not an answer');
  assert.throws(() => run({ data: { repository: { p77: null } }, errors: [{ type: 'FORBIDDEN', path: ['repository', 'p77'] }] }, 1), /gh failed/, 'another error on a null alias is not an answer');
});

test('more than three unknown numbers on one leaf give one finding naming three and how many more', () => {
  const l = leaf16(heldBy('#71, #72, #73, #74'));
  assert.deepEqual(l.findings, ["Correct or remove #71, #72, #73 and 1 more on #16's Blocked by line. GitHub holds no issue or pull request by those numbers in this repository."]);
});

test('an issue number too large to be one, or a Touches line too long, never reaches a query or the page', () => {
  const w = world();
  w.issues[2] = issue(16, { body: body({ blockedBy: `#${'9'.repeat(30)}, #13`, touches: Array.from({ length: 31 }, (_, i) => `ci/${i}/**`).join(', ') }) });
  const gh = stub(w);
  const leaf = collect(FULL, gh).milestone.items[2].leaves[0];
  assert.deepEqual(leaf.blockers.map((b) => b.n), [13]);
  assert.equal(leaf.touches, null);
  assert.ok(gh.calls.every((c) => !c.join(' ').includes('999999999')));
});

// --watch (#177): the refresh tag, the interval, the zone of the stamp, and a failed refresh keeping the last page.
test('the refresh tag is on the page only with --watch, carries the interval, and the page still has no script', () => {
  const model = collect(FULL, stub(world()));
  assert.doesNotMatch(render(model), /http-equiv/i);
  const html = render(model, { refresh: 45 });
  assert.match(html, /<meta http-equiv="refresh" content="45">/);
  assert.doesNotMatch(html, /<script\b/i);
  const none = render(collect(join(FIX, 'none'), stub(world())), { refresh: 60 });
  assert.match(none, /<meta http-equiv="refresh" content="60">/);
});

test('--every below 15 seconds, not a whole number, or without --watch is refused; 60 is the default', () => {
  assert.equal(parseArgs(['--watch']).every, 60);
  assert.equal(parseArgs(['--watch', '--every', '15']).every, 15);
  for (const bad of [['--watch', '--every', '14'], ['--watch', '--every', '0'], ['--watch', '--every', '1.5'], ['--watch', '--every', '-20'], ['--watch', '--every', 'soon'], ['--watch', '--every'], ['--every', '30'], ['--watch', '--bogus'], ['a', 'b']]) {
    assert.ok(parseArgs(bad).error, `accepted ${bad.join(' ')}`);
  }
  const r = spawnSync(process.execPath, [SCRIPT, join(FIX, 'none'), '--watch', '--every', '14'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--every is whole seconds, 15 to 86400/);
  assert.equal(r.stdout, '');
});

test('the page says when it was updated, in the project zone', () => {
  assert.match(text(page()), /Updated 2026-03-11 12:00 UTC from acme\/harbour/);
  const root = tmp();
  cpSync(FULL, root, { recursive: true });
  const agent = join(root, 'AGENT.md');
  writeFileSync(agent, readFileSync(agent, 'utf8').replace('| Timezone | `UTC` |', '| Timezone | `America/Toronto` |'));
  assert.match(text(render(collect(root, stub(world())))), /Updated 2026-03-11 08:00 EDT from acme\/harbour/);
});

test('a refresh that fails keeps the last good page, says why and when it was last updated, and the loop goes on', async () => {
  const out = join(tmp(), 'page.html');
  const w = world();
  const good = stub(w);
  let broken = false;
  const gh = (args) => {
    if (broken) throw Object.assign(new Error('x'), { stderr: 'HTTP 502: bad gateway\nsecond line' });
    return good(args);
  };
  const model = collect(FULL, gh);
  const first = render(model, { refresh: 15 });
  writeFileSync(out, first);
  const said = [];
  let round = 0;
  const seen = [];
  await keepFresh(FULL, gh, out, 15, {
    model,
    rounds: 3,
    say: (t) => said.push(t),
    sleep: async () => {
      round += 1;
      broken = round === 2;
      if (round > 1) seen.push(readFileSync(out, 'utf8'));
    },
  });
  seen.push(readFileSync(out, 'utf8'));
  assert.equal(seen.length, 3);
  // seen: after a good refresh, after the failed one, after the next good one.
  const failed = seen[1];
  assert.match(text(failed), /Last updated 2026-03-11 12:00 UTC; the latest refresh failed: gh failed \(see gh auth status\): GitHub answered with an error from acme\/harbour/);
  assert.doesNotMatch(failed, /bad gateway|second line/);
  assert.match(failed, /content="15"/);
  assert.equal(failed.replace(/<p class="meta">[^<]*<\/p>/, ''), first.replace(/<p class="meta">[^<]*<\/p>/, ''), 'the rest of the page is the last good one');
  assert.match(text(seen[2]), /Updated 2026-03-11 12:00 UTC/, 'the next refresh that works clears the line');
  assert.doesNotMatch(seen[0] + seen[2], /refresh failed/);
  assert.equal(said.length, 1);
  assert.match(said[0], /the latest refresh failed: gh failed/);
  assert.equal(existsSync(`${out}.tmp`), false);
});

test('--watch: the first render that fails exits 1; one that works prints the path once, writes a refreshing page and keeps running', async () => {
  const out = join(tmp(), 'page.html');
  const bin = fakeGh(join(tmp(), 'bin'), 'exit 4');
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  const bad = spawnSync(process.execPath, [SCRIPT, FULL, '--out', out, '--watch'], { encoding: 'utf8', env });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /gh auth status.*gh is not signed in/);
  assert.equal(existsSync(out), false);

  const child = spawn(process.execPath, [SCRIPT, join(FIX, 'none'), '--out', out, '--watch', '--every', '15'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  const line = await new Promise((res, rej) => {
    child.on('error', rej);
    child.on('exit', (c) => rej(new Error(`exited ${c} before printing the path`)));
    child.stdout.on('data', (d) => {
      stdout += d;
      if (stdout.includes('\n')) res(stdout);
    });
  }).finally(() => child.removeAllListeners('exit'));
  const exited = new Promise((res) => child.on('exit', (code, signal) => res({ code, signal })));
  try {
    assert.equal(line, `${out}\n`);
    assert.match(readFileSync(out, 'utf8'), /<meta http-equiv="refresh" content="15">/);
    assert.equal(child.exitCode, null, 'still running');
  } finally {
    child.kill('SIGINT');
  }
  const { code } = await exited;
  assert.equal(code, 130);
  assert.equal(existsSync(`${out}.tmp`), false);
});

// #878: the order of two steps, not a race. The preload acts inside the write of the line itself: it counts the Ctrl-C
// handlers there, leaves a half-written page for the clean-up to find, and sends the signal before the write returns.
test('--watch and --serve: Ctrl-C is handled before the line is printed, so one sent with the line exits 130 and leaves no .tmp', () => {
  for (const flag of ['--watch', '--serve']) {
    const dir = tmp();
    const out = join(dir, 'page.html');
    const preload = join(dir, 'ctrl-c-with-the-line.mjs');
    writeFileSync(
      preload,
      `import { writeFileSync, writeSync } from 'node:fs';
const write = process.stdout.write.bind(process.stdout);
process.stdout.write = (...args) => {
  writeSync(2, 'handlers when printed: ' + process.listenerCount('SIGINT'));
  writeFileSync(${JSON.stringify(`${out}.tmp`)}, 'half a page');
  const wrote = write(...args);
  process.kill(process.pid, 'SIGINT');
  return wrote;
};
`,
    );
    // The timeout only ends a child that hangs, so the test fails instead of waiting forever. It is no measure of speed.
    const r = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, SCRIPT, join(FIX, 'none'), '--out', out, flag], { encoding: 'utf8', timeout: 120_000 });
    assert.match(r.stderr, /handlers when printed: 1/, flag);
    assert.match(r.stdout, flag === '--serve' ? /^http:\/\/127\.0\.0\.1:\d+\/\n$/ : /page\.html\n$/);
    assert.deepEqual([r.status, r.signal], [130, null], flag);
    assert.equal(existsSync(`${out}.tmp`), false, `${flag} left its .tmp`);
  }
});

// --serve (#183): the page on 127.0.0.1 for the owner's browser, one fixed file, nothing else.
const PAGE = '<!doctype html><title>page</title><p>SENTINEL-served</p>';
const ask = (port, { method = 'GET', path = '/', host = `127.0.0.1:${port}` } = {}) =>
  new Promise((res, rej) => {
    const r = request({ host: '127.0.0.1', port, method, path, headers: { host } }, (m) => {
      let text = '';
      m.on('data', (d) => (text += d));
      m.on('end', () => res({ status: m.statusCode, headers: m.headers, text }));
    });
    r.on('error', rej);
    r.end();
  });
const served = async (port) => {
  const file = join(tmp(), 'page.html');
  writeFileSync(file, PAGE);
  const s = await serve(file, { port });
  return { ...s, file, stop: () => new Promise((r) => (s.server.closeAllConnections(), s.server.close(r))) };
};

test('--serve implies --watch; --port is 1 to 65535 and only with --serve; without --serve nothing listens', () => {
  assert.deepEqual([parseArgs(['--serve']).serve, parseArgs(['--serve']).watch, parseArgs(['--serve']).port], [true, true, undefined]);
  assert.equal(parseArgs(['--serve', '--port', '8080']).port, 8080);
  assert.equal(parseArgs(['--serve', '--every', '20']).every, 20);
  for (const bad of [['--port', '8080'], ['--serve', '--port', '0'], ['--serve', '--port', '65536'], ['--serve', '--port', 'x'], ['--serve', '--port'], ['--serve', '--port', '-1']]) {
    assert.ok(parseArgs(bad).error, bad.join(' '));
  }
  const plain = parseArgs([]);
  assert.deepEqual([plain.serve, plain.watch], [false, false]);
});

test('the server is bound to 127.0.0.1 only', async () => {
  const s = await served(0);
  try {
    assert.deepEqual([s.server.address().address, s.server.address().family], ['127.0.0.1', 'IPv4']);
    assert.equal(s.url, `http://127.0.0.1:${s.port}/`);
  } finally {
    await s.stop();
  }
});

test('GET and HEAD of / answer 200 with the current page; any other path is 404 and any other method 405', async () => {
  const s = await served(0);
  try {
    const get = await ask(s.port);
    assert.equal(get.status, 200);
    assert.equal(get.text, PAGE);
    const head = await ask(s.port, { method: 'HEAD' });
    assert.deepEqual([head.status, head.text, head.headers['content-length']], [200, '', String(Buffer.byteLength(PAGE))]);
    writeFileSync(s.file, `${PAGE}<p>newer</p>`);
    assert.match((await ask(s.port)).text, /newer/);
    for (const path of ['/index.html', '/..%2f..%2fetc%2fpasswd', '/../../etc/passwd', '/%2e%2e/', '//', '/x/', '/page.html']) {
      const r = await ask(s.port, { path });
      assert.equal(r.status, 404, path);
      assert.doesNotMatch(r.text, /SENTINEL-served/);
    }
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) assert.equal((await ask(s.port, { method })).status, 405, method);
    assert.equal((await ask(s.port, { method: 'POST', path: '/x' })).status, 405);
    assert.equal((await ask(s.port, { method: 'POST' })).headers.allow, 'GET, HEAD');
  } finally {
    await s.stop();
  }
});

test('a Host that is not 127.0.0.1:<port> or localhost:<port> answers 403, and the page never leaves', async () => {
  const s = await served(0);
  try {
    for (const host of [`evil.example:${s.port}`, `evil.example`, `127.0.0.1`, `localhost`, `127.0.0.1:${s.port + 1}`, `[::1]:${s.port}`, `127.0.0.1.evil.example:${s.port}`]) {
      const r = await ask(s.port, { host });
      assert.equal(r.status, 403, JSON.stringify(host));
      assert.doesNotMatch(r.text, /SENTINEL-served/);
    }
    assert.equal((await ask(s.port, { host: `localhost:${s.port}` })).status, 200);
    assert.equal((await ask(s.port, { host: `LOCALHOST:${s.port}` })).status, 200);
    assert.equal((await ask(s.port, { method: 'POST', host: 'evil.example' })).status, 403);
  } finally {
    await s.stop();
  }
});

test('every response carries the content type, no-store, nosniff and a policy that allows inline styles and nothing else', async () => {
  const s = await served(0);
  try {
    for (const r of [await ask(s.port), await ask(s.port, { path: '/x' }), await ask(s.port, { method: 'POST' }), await ask(s.port, { host: 'evil.example' })]) {
      assert.equal(r.headers['cache-control'], 'no-store');
      assert.equal(r.headers['x-content-type-options'], 'nosniff');
      const csp = r.headers['content-security-policy'];
      assert.match(csp, /^default-src 'none'; style-src 'unsafe-inline'/);
      assert.doesNotMatch(csp, /script-src|https?:|\*/);
    }
    assert.equal((await ask(s.port)).headers['content-type'], 'text/html; charset=utf-8');
    assert.doesNotMatch((await ask(s.port)).text, /<script/i);
  } finally {
    await s.stop();
  }
});

test('the rendered page, served, still has no script and a refresh tag', async () => {
  const s = await served(0);
  try {
    writeFileSync(s.file, render(collect(join(FIX, 'none'), () => '[]'), { refresh: 60 }));
    const r = await ask(s.port);
    assert.doesNotMatch(r.text, /<script/i);
    assert.match(r.text, /<meta http-equiv="refresh" content="60">/);
  } finally {
    await s.stop();
  }
});

test('with no port the default is tried first and a taken one falls back to a free port; a taken --port rejects', async () => {
  const taker = createServer();
  const held = await new Promise((res) => {
    taker.once('error', () => res(false));
    taker.listen(DEFAULT_PORT, '127.0.0.1', () => res(true));
  });
  const file = join(tmp(), 'page.html');
  writeFileSync(file, PAGE);
  const s = await serve(file);
  try {
    assert.notEqual(s.port, DEFAULT_PORT, held ? 'the default was ours and taken' : 'the default was taken by something else');
    assert.equal((await ask(s.port)).status, 200);
    await assert.rejects(serve(file, { port: s.port }), /port \d+ is taken/);
  } finally {
    s.server.closeAllConnections();
    s.server.close();
    if (held) taker.close();
  }
});

test('--serve: prints the address once and nothing else, serves until SIGINT, which closes the server; a taken --port exits 1', async () => {
  const out = join(tmp(), 'page.html');
  const child = spawn(process.execPath, [SCRIPT, join(FIX, 'none'), '--out', out, '--serve'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  await new Promise((res, rej) => {
    child.on('error', rej);
    child.on('exit', (c) => rej(new Error(`exited ${c} before printing the address`)));
    child.stdout.on('data', (d) => {
      stdout += d;
      if (stdout.includes('\n')) res();
    });
  }).finally(() => child.removeAllListeners('exit'));
  const exited = new Promise((res) => child.on('exit', (code) => res(code)));
  const m = stdout.match(/^http:\/\/127\.0\.0\.1:(\d+)\/\n$/);
  assert.ok(m, `one address line, got ${JSON.stringify(stdout)}`);
  const port = Number(m[1]);
  try {
    const r = await ask(port);
    assert.equal(r.status, 200);
    assert.equal(r.text, readFileSync(out, 'utf8'));
    assert.match(r.text, /<meta http-equiv="refresh" content="60">/);
    const clash = spawnSync(process.execPath, [SCRIPT, join(FIX, 'none'), '--out', join(tmp(), 'b.html'), '--serve', '--port', String(port)], { encoding: 'utf8' });
    assert.equal(clash.status, 1);
    assert.match(clash.stderr, new RegExp(`port ${port} is taken`));
    assert.equal(clash.stdout, '');
  } finally {
    child.kill('SIGINT');
  }
  assert.equal(await exited, 130);
  await assert.rejects(ask(port), { code: 'ECONNREFUSED' });
});

test('without --serve the run exits on its own (no listener keeps it alive) and prints the file path', async () => {
  const out = join(tmp(), 'page.html');
  const r = spawnSync(process.execPath, [SCRIPT, join(FIX, 'none'), '--out', out], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, `${out}\n`);
});
