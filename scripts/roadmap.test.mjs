#!/usr/bin/env node
// The roadmap renderer (ci/roadmap.mjs, F-02 step 1): one case per Acceptance block of dev/features/roadmap-page.md.
// The page is the one thing slipway renders for people outside the repo, so the allowlist is pinned two ways: a
// sentinel in every excluded source never reaches the page, and a field added to a model entry never does either.
// Fixture roots are in scripts/fixtures/roadmap/; variants are copied to a temp dir and edited there.
// Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { appetiteClock, noGos, readMilestoneModel } from '../ci/checks/lib/milestones.mjs';
import { project, renderPage } from '../ci/roadmap.mjs';
import { assertGrowth, assertLinear, childMs } from './lib/growth.mjs';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROADMAP = join(SRC, 'ci', 'roadmap.mjs');
const FIX = join(SRC, 'scripts', 'fixtures', 'roadmap');
const SHA = '0123456789abcdef';

const run = (root, args, today = '2026-03-11') =>
  spawnSync(process.execPath, [ROADMAP, root, ...args], { encoding: 'utf8', env: { ...process.env, CHECK_TODAY: today, CHECK_NOW: '' } });

const made = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'roadmap-'));
  made.push(d);
  return d;
};
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

// Render a root to a fresh dir and return the page.
function render(root, today) {
  const out = join(tmp(), 'site');
  const r = run(root, ['--out', out, '--sha', SHA], today);
  assert.equal(r.status, 0, r.stderr);
  return readFileSync(join(out, 'index.html'), 'utf8');
}

// A copy of the full fixture with one milestone file's text changed.
function variant(file, edit) {
  const root = tmp();
  cpSync(join(FIX, 'full'), root, { recursive: true });
  const p = join(root, 'docs', 'milestones', file);
  writeFileSync(p, edit(readFileSync(p, 'utf8')));
  return root;
}

const section = (html, h2) => html.split(`<h2>${h2}</h2>`)[1]?.split('</section>')[0] ?? null;
const scripts = (html) => (html.match(/<script\b/gi) ?? []).length;

test('no row or off: --out writes nothing and says so, --enabled prints false', () => {
  for (const name of ['off', 'off-value']) {
    const out = join(tmp(), 'site');
    const r = run(join(FIX, name), ['--out', out]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'roadmap: off (AGENT.md Roadmap page)\n');
    assert.equal(existsSync(out), false, `${name}: ${out} must not exist`);
    const e = run(join(FIX, name), ['--enabled']);
    assert.equal(e.status, 0);
    assert.equal(e.stdout, 'enabled=false\n');
  }
  assert.equal(run(join(FIX, 'full'), ['--enabled']).stdout, 'enabled=true\n');
});

// An AGENT.md variant of a fixture root. The switch's own cases are in roadmap-switch.test.mjs.
function agent(edit, from = 'off') {
  const root = tmp();
  cpSync(join(FIX, from), root, { recursive: true });
  writeFileSync(join(root, 'AGENT.md'), edit(readFileSync(join(root, 'AGENT.md'), 'utf8')));
  return root;
}

test('a 1 MB AGENT.md or milestone file is read in time that grows with its length', () => {
  const MB = 1 << 20;
  // Every long line at once, `n` characters each.
  const long = (n) => [`---${' '.repeat(n)}x`, 'a<!--b-->'.repeat(n / 9), '|  '.repeat(n / 3), '\r'.repeat(n)];
  const cases = [
    // Below the row, so the page is on and the whole file is read: the switch, Product name and Timezone.
    ['long lines below the row, --enabled', (n) => agent((a) => `${a}\n${long(n).join('\n')}\n`, 'full'), ['--enabled'], (r) => assert.equal(r.stdout, 'enabled=true\n')],
    ['long lines below the row, --out', (n) => agent((a) => `${a}\n${long(n).join('\n')}\n`, 'full'), null, (r) => assert.equal(r.status, 0, r.stderr)],
    ['long lines above the row', (n) => agent((a) => `${long(n).join('\n')}\n${a}`, 'full'), ['--enabled'], (r) => assert.match(r.stdout, /^enabled=(true|false)\n/)],
    ['long lines in a milestone', (n) => variant('M1-booking.md', (md) => `${md}\n${long(n).join('\n')}\n`), null, (r) => assert.equal(r.status, 0, r.stderr)],
    // The title holds one shape at a time, so each is read from the start of the title.
    ...long(MB).map((_, i) => [`a long milestone title, shape ${i + 1}`, (n) => variant('M1-booking.md', (md) => md.replace(/^# M1 — .*$/m, () => `# M1 — ${long(n)[i]}`)), null, (r) => assert.equal(r.status, 0, r.stderr)]),
    ['a cell with no closing pipe', (n) => agent((a) => `${a}| Roadmap page |${' '.repeat(n)}x\n`), ['--enabled'], (r) => assert.equal(r.status, 1, 'one long unknown value')],
  ];
  for (const [name, make, args, check] of cases) {
    const ms = (n) => {
      const root = make(n);
      const argv = [ROADMAP, root, ...(args ?? ['--out', join(tmp(), 'site')])];
      return () => {
        const r = childMs(argv);
        check(r);
        return r.ms;
      };
    };
    assertGrowth(name, ms(MB / 32), ms(MB / 8));
    check(childMs([ROADMAP, make(MB), ...(args ?? ['--out', join(tmp(), 'site')])]));
  }
  const own = (n) => `## No-gos\n\n- a\n---${' '.repeat(n)}x\n${'a<!--b-->'.repeat(n / 9)}`;
  // Smaller sizes than the files above: a quadratic reader never finishes at MB / 4, so it would fail with no figure.
  assertLinear('the owner-view reader', MB / 32, own, noGos);
  assert.deepEqual(noGos(own(MB)), ['a'], 'the full size is read');
});

test('public: Now, Next, Done and Stopped, the sha, noindex, and no script', () => {
  const html = render(join(FIX, 'full'));
  const now = section(html, 'Now');
  assert.match(now, /M1<\/span> Online booking/);
  assert.match(now, /day 3 of 7 · time budget ends 2026-03-15/);
  const next = section(html, 'Next');
  assert.match(next, /M2<\/span> Refunds/);
  assert.match(next, /Clients cancel and get their money back\./);
  assert.doesNotMatch(next, /\d{4}-\d{2}-\d{2}/, 'a shaping milestone shows no dates');
  // No-gos are read from the body, so they stay off the public page (D-017, revised 2026-09-30).
  for (const nogo of ['Refunds wait for M2', 'No mobile app', 'No partial refunds', 'Not in this one']) assert.doesNotMatch(html, new RegExp(nogo));
  assert.match(section(html, 'Done'), /M0<\/span>[\s\S]*Ended 2026-02-14/);
  assert.match(section(html, 'Stopped'), /M3<\/span> Marketplace/);
  assert.match(html, /from 0123456\./);
  assert.doesNotMatch(html, /01234567/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<html lang="en">/);
  assert.equal(scripts(html), 0);
  assert.doesNotMatch(html, /\b(?:src|href)=|url\(|@import/i, 'no external request');
});

test('no sentinel from an excluded source reaches the page', () => {
  // Proves the sentinels are really in the fixture, so a renamed file cannot pass this vacuously.
  const planted = ['decisions.md', 'docs/PRD.md', 'docs/product/FRAME.md'].map((f) => readFileSync(join(FIX, 'full', f), 'utf8'));
  for (const text of planted) assert.match(text, /SENTINEL-/);
  for (const m of ['m0', 'm1', 'm2', 'm3']) {
    const md = readFileSync(join(FIX, 'full', 'docs', 'milestones', readdir(m)), 'utf8');
    for (const s of ['why', 'contents', 'rabbit-holes', 'gate', 'kill-criteria', 'retro']) assert.match(md, new RegExp(`SENTINEL-${m}-${s}`));
  }
  assert.match(readFileSync(join(FIX, 'full', 'docs', 'milestones', 'M2-refunds.md'), 'utf8'), /^## No-gos\n\n[\s\S]*SENTINEL-m2-nogo/m);
  const html = render(join(FIX, 'full'));
  assert.deepEqual(html.match(/SENTINEL[\w-]*/g) ?? [], []);
});

test('the title is frontmatter title:, else a plain H1 on the body\'s first line, and nothing further down', () => {
  const fmTitle = render(variant('M1-booking.md', (md) => md.replace(/^summary:/m, 'title: Book a lesson\nsummary:')));
  assert.match(fmTitle, /M1<\/span> Book a lesson</, 'title: wins over the H1');
  const cases = {
    'a frontmatter comment': (md) => md.replace(/^summary:/m, '# SENTINEL-fm-comment\nsummary:'),
    'an HTML comment before the H1': (md) => md.replace(/^# M1 — /m, '<!--\n# SENTINEL-html-comment\n-->\n\n# M1 — '),
    'a fence before the H1': (md) => md.replace(/^# M1 — /m, '```\n# SENTINEL-fence-title\n```\n\n# M1 — '),
    'no H1, a heading line in Contents': (md) => md.replace(/^# M1 — .*$/m, '').replace('## Contents\n', '## Contents\n\n# SENTINEL-contents-h1\n'),
    'a paragraph before the H1': (md) => md.replace(/^# M1 — /m, 'SENTINEL-para\n\n# M1 — '),
  };
  for (const [name, edit] of Object.entries(cases)) {
    const html = render(variant('M1-booking.md', edit));
    assert.deepEqual(html.match(/SENTINEL[\w-]*/g) ?? [], [], name);
    assert.match(section(html, 'Now'), /M1<\/span>/, name);
  }
  assert.match(render(variant('M1-booking.md', cases['a frontmatter comment'])), /M1<\/span> Online booking</, 'the real H1 is still the title');
  assert.match(render(variant('M1-booking.md', cases['an HTML comment before the H1'])), /M1<\/span><\/h3>/, 'not first: no title, the id stands');
  // A first-line H1 that could hide text (a comment, markup, code, a link), or is not `# M<n> — `, is no title.
  for (const h1 of ['# M1 — SENTINEL <!-- note -->', '# M1 — SENTINEL <b', '# M1 — SENTINEL > b', '# M1 — SENTINEL `b', '# M1 — SENTINEL [b', '# M1 — SENTINEL b]', '# SENTINEL']) {
    const html = render(variant('M1-booking.md', (md) => md.replace(/^# M1 — .*$/m, h1)));
    assert.match(html, /M1<\/span><\/h3>/, h1);
    assert.doesNotMatch(html, /SENTINEL|note/, h1);
  }
});

test('the model still reads no-gos for owner-only views, from prose only', () => {
  const m1 = readFileSync(join(FIX, 'full', 'docs', 'milestones', 'M1-booking.md'), 'utf8');
  assert.deepEqual(noGos(m1), ['Refunds wait for M2', 'No mobile app']);
  const hidden = {
    'a fenced No-gos example in Why': '## Why\n\n```\n## No-gos\n\n- SENTINEL\n```\n',
    'a No-gos heading in an HTML comment': '## Why\n\n<!--\n## No-gos\n- SENTINEL\n-->\n',
    'an indented No-gos heading under a Why list': '## Why\n\n- intro\n  ## No-gos\n- SENTINEL\n',
  };
  for (const [name, before] of Object.entries(hidden)) assert.deepEqual(noGos(m1.replace('## Why\n', `${before}\n## Why\n`)), ['Refunds wait for M2', 'No mobile app'], name);
  // Known limitations of the two-pass reader (owner-only view), pinned: an inline-code `<!--` opens a comment, and ``` x ``` or a tab-indented ``` opens a fence.
  const inline = '## Contents\n\nWrite `<!--` to hide a note:\n\n```html\n<!-- a note -->\n## No-gos\n- SENTINEL\n```\n';
  assert.deepEqual(noGos(m1.replace('## Why\n', `${inline}\n## Why\n`)), ['SENTINEL']);
  for (const opener of ['``` x ```', '\t```']) assert.deepEqual(noGos(`${opener}\n\n## No-gos\n\n- real\n`), [], opener);
  for (const end of ['Other\n-----', 'Other\n-', 'Other\n= = =', '##', '# Retro', '   # Retro']) assert.deepEqual(noGos(`## No-gos\n\n- real\n${end}\n\n- SENTINEL\n`), ['real'], end);
});

const readdir = (m) => ({ m0: 'M0-skeleton.md', m1: 'M1-booking.md', m2: 'M2-refunds.md', m3: 'M3-marketplace.md' })[m];

// #476: Next lists by number, then sub-number: M1 before M1.1 (a reader of `M\d+` reads M1.1 as no number, and puts it
// first), M1.1 before M2, and M10 after it, though M10 sorts first by file name.
test('Next lists M1, M1.1, M2 and M10 in that order', () => {
  const root = variant('M1-booking.md', (md) => md.replace(/^status: active$/m, 'status: shaping'));
  const shaping = (id, title) => `---\nid: ${id}\nstatus: shaping\nkind: bet\n---\n\n# ${id} — ${title}\n`;
  writeFileSync(join(root, 'docs', 'milestones', 'M1.1-inserted.md'), shaping('M1.1', 'Inserted'));
  writeFileSync(join(root, 'docs', 'milestones', 'M10-later.md'), shaping('M10', 'Later'));
  const next = section(render(root), 'Next');
  assert.deepEqual([...next.matchAll(/(M[\d.]+)<\/span> (\w+)/g)].map((m) => `${m[1]} ${m[2]}`), ['M1 Online', 'M1.1 Inserted', 'M2 Refunds', 'M10 Later']);
});

test('a field added to a model entry never reaches the page: only project() decides what shows', () => {
  const milestones = readMilestoneModel(join(FIX, 'full'), '2026-03-11').map((m) => ({
    ...m,
    contents: [{ n: 1, text: 'SENTINEL-extra-contents' }],
    why: 'SENTINEL-extra-why',
    appetite: m.appetite && { ...m.appetite, note: 'SENTINEL-extra-nested' },
    clock: m.clock && { ...m.clock, note: 'SENTINEL-extra-clock' },
  }));
  const html = renderPage({ product: 'Harbour', milestones, today: '2026-03-11', sha: SHA });
  assert.match(html, /Online booking/, 'the page rendered');
  assert.deepEqual(html.match(/SENTINEL[\w-]*/g) ?? [], []);
});

test('project() returns exactly the allowlist: frontmatter fields, and dates only where the page shows them', () => {
  const byId = Object.fromEntries(readMilestoneModel(join(FIX, 'full'), '2026-03-11').map((m) => [m.id, { ...m, why: 'x', contents: ['x'] }]));
  assert.deepEqual(byId.M1.noGos, ['Refunds wait for M2', 'No mobile app'], 'the model has no-gos; the page must not');
  const keys = ['id', 'title', 'status', 'kind', 'summary', 'appetite', 'extended', 'clock'];
  for (const m of Object.values(byId)) assert.deepEqual(Object.keys(project(m)), keys, m.id);
  assert.deepEqual(project(byId.M1).clock, { day: 3, of: 7, end: '2026-03-15', overrun: false });
  assert.equal(project(byId.M2).appetite, null, 'a shaping appetite is a guess: no dates');
  for (const id of ['M0', 'M2', 'M3']) assert.equal(project(byId[id]).clock, null);
});

test('a summary with markup is escaped, and control and bidi characters are dropped', () => {
  const root = variant('M1-booking.md', (md) =>
    md.replace(/^summary: .*$/m, 'summary: <script>alert(1)</script> & "q"').replace(/^# M1 — .*$/m, '# M1 — Book‮ing\u0007'),
  );
  const html = render(root);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;q&quot;/);
  assert.match(html, /M1<\/span> Booking</);
  assert.equal(scripts(html), 0);
});

test('an active milestone past its appetite and not extended reads as being wrapped up, with no day count', () => {
  const html = render(join(FIX, 'full'), '2026-03-16');
  const now = section(html, 'Now');
  assert.match(now, /Past its time budget, being wrapped up/);
  assert.doesNotMatch(now, /day \d+ of/);
  const ext = render(variant('M1-booking.md', (md) => md.replace(/^summary:/m, 'extended: PD-3\nsummary:')), '2026-03-16');
  assert.match(section(ext, 'Now'), /Extended · time budget was 2026-03-09 to 2026-03-15/);
  assert.doesNotMatch(section(ext, 'Now'), /wrapped up|day \d+ of/);
});

test('a Roadmap page value it does not know exits 1, names the row and the values, and writes nothing', () => {
  for (const args of [['--out', null], ['--enabled']]) {
    const out = join(tmp(), 'site');
    const r = run(join(FIX, 'typo'), args.map((a) => a ?? out));
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Roadmap page is "pubic": use off or public/);
    assert.equal(r.stdout, '');
    assert.equal(existsSync(out), false);
  }
});

test('no milestones, only TEMPLATE.md, or a placeholder summary', () => {
  const empty = render(join(FIX, 'empty'));
  assert.match(empty, /No milestones yet/);
  assert.doesNotMatch(empty, /<h2>/);
  const bare = tmp();
  cpSync(join(FIX, 'empty', 'AGENT.md'), join(bare, 'AGENT.md'));
  assert.match(render(bare), /No milestones yet/);
  const shaping = render(variant('M2-refunds.md', (md) => md.replace(/^summary: .*$/m, 'summary: <…one line…>')));
  assert.match(section(shaping, 'Next'), /M2<\/span> Refunds[\s\S]*<p>Being shaped<\/p>/);
  assert.doesNotMatch(shaping, /&lt;…/);
});

test('the same tree, today and sha render byte-identical pages', () => {
  assert.equal(render(join(FIX, 'full')), render(join(FIX, 'full')));
});

test('appetiteClock counts both ends inclusive and flags an overrun', () => {
  const a = { start: '2026-03-09', end: '2026-03-15' };
  assert.deepEqual(appetiteClock(a, '2026-03-09'), { day: 1, of: 7, end: '2026-03-15', overrun: false });
  assert.deepEqual(appetiteClock(a, '2026-03-15'), { day: 7, of: 7, end: '2026-03-15', overrun: false });
  assert.deepEqual(appetiteClock(a, '2026-03-16'), { day: 8, of: 7, end: '2026-03-15', overrun: true });
});

test('--sha takes only a hex sha', () => {
  const out = join(tmp(), 'site');
  const r = run(join(FIX, 'full'), ['--out', out, '--sha', '<b>x</b>']);
  assert.equal(r.status, 2);
  assert.equal(existsSync(out), false);
});
