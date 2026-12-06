#!/usr/bin/env node
// The Stop hook's docs-only path (#729): a change that is plain markdown runs `pnpm meta` and `pnpm check:prose`, not
// `verify:fast`; anything else, and anything the hook cannot read, takes the full path. The real hook runs in a
// throwaway project with the real harness settings and gate-file rules; stub `pnpm`, `vale` and `ci/verify.mjs` log
// what ran. Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const T = mkdtempSync(join(tmpdir(), 'stop-verify-docs-'));
test.after(() => rmSync(T, { recursive: true, force: true }));
const root = join(T, 'project');
const LOG = join(T, 'log');
const SID = 'session-729';
const PIN = join(T, '.claude/slipway/sessions', SID, 'base');
const put = (p, body) => {
  mkdirSync(dirname(join(root, p)), { recursive: true });
  writeFileSync(join(root, p), body);
};
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
const commit = (m) => {
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--no-verify', '-m', m);
  return git('rev-parse', 'HEAD');
};

// Stubs: pnpm logs `pnpm run <script>` and fails a script whose T/fail-<script> exists; vale answers --version.
const bin = (name, withVale) => {
  const dir = join(T, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'pnpm'), `#!/bin/sh\n[ "$1" = -v ] && { echo 9.0.0; exit 0; }\necho "pnpm $*" >> '${LOG}'\n[ -f '${T}/fail-'"$2" ] && { echo "FAIL $2: docs/guide.md has a problem"; exit 1; }\nexit 0\n`);
  chmodSync(join(dir, 'pnpm'), 0o755);
  if (withVale) {
    writeFileSync(join(dir, 'vale'), '#!/bin/sh\necho v3.0.0\n');
    chmodSync(join(dir, 'vale'), 0o755);
  }
  return dir;
};
const BIN = bin('bin', true);
const NO_VALE = bin('bin-no-vale', false);

cpSync(join(SRC, 'process/harness/hooks/stop-verify.mjs'), join(root, 'process/harness/hooks/stop-verify.mjs'));
cpSync(join(SRC, 'process/harness/settings.json'), join(root, 'process/harness/settings.json'));
cpSync(join(SRC, 'ci/checks/lib'), join(root, 'ci/checks/lib'), { recursive: true });
put('ci/verify.mjs', `import { appendFileSync, existsSync } from 'node:fs';\nappendFileSync(${JSON.stringify(LOG)}, 'verify\\n');\nif (existsSync(${JSON.stringify(join(T, 'exit-verify'))})) { console.log('FAIL verify'); process.exit(1); }\n`);
put('package.json', JSON.stringify({ name: 'p', private: true, scripts: { meta: 'm', 'check:prose': 'p' } }) + '\n');
put('pnpm-workspace.yaml', 'packages:\n  - apps/*\n');
put('apps/web/package.json', '{ "name": "web" }\n');
put('.gitignore', '');
for (const p of [
  'README.md', 'docs/guide.md', 'docs/old.md', 'docs/invariants.md', 'apps/web/README.md', 'CLAUDE.md', 'process/slipway-rules.md',
  'process/cold-review.md', 'process/harness/README.md', 'ci/README.md', '.claude/skills/x/SKILL.md', 'docs/reviews/r.md',
]) put(p, `# ${p}\n`);
put('AGENT.md', '# Agent\n\n| Setting | Value |\n|---|---|\n| Domain invariants doc | `docs/invariants.md` |\n');
put('src/app.ts', 'export {};\n');
git('init', '-q', '-b', 'main');
const BASE = commit('base');
const gitDir = git('rev-parse', '--absolute-git-dir');

const pin = (body) => {
  rmSync(PIN, { force: true });
  mkdirSync(dirname(PIN), { recursive: true });
  if (body !== null) writeFileSync(PIN, body);
};
// A fresh case: a branch at `from`, the pin at `pinned`, no caches, no log, no forced failure.
const fresh = (from = BASE, pinned = from) => {
  git('checkout', '-q', '-f', '-B', 'work', from);
  git('clean', '-q', '-fd');
  for (const f of [LOG, join(gitDir, 'stop-verify-ok'), join(gitDir, 'stop-verify-red'), join(T, 'fail-meta'), join(T, 'fail-check:prose')]) rmSync(f, { force: true });
  pin(`${pinned}\n`);
};
// A base the main line does not have: `edit` applied to BASE and committed.
const sideBase = (edit) => {
  git('checkout', '-q', '-f', '-B', 'side', BASE);
  edit();
  return commit('side base');
};
const ran = () => (existsSync(LOG) ? readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean) : []);
function stop({ sid = SID, path = BIN } = {}) {
  const env = { PATH: `${path}:/usr/bin:/bin:${dirname(process.execPath)}`, HOME: T, CLAUDE_PROJECT_DIR: root };
  if (sid !== null) env.CLAUDE_CODE_SESSION_ID = sid;
  const r = spawnSync(process.execPath, [join(root, 'process/harness/hooks/stop-verify.mjs')], { input: '{}', encoding: 'utf8', cwd: root, env });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}
const DOCS = ['pnpm run meta', 'pnpm run check:prose'];

test('acceptance 1: markdown only, committed, unstaged, untracked and deleted, runs meta and the prose check, never verify', () => {
  fresh();
  put('docs/guide.md', '# guide, edited\n');
  commit('docs');
  put('README.md', '# readme, edited\n');
  put('docs/new.md', '# new\n');
  rmSync(join(root, 'docs/old.md'));
  assert.equal(stop(), null);
  assert.deepEqual(ran(), DOCS);
  assert.equal(stop(), null);
  assert.deepEqual(ran(), DOCS, 'a green docs-only tree ran again');
  // A docs-only green is not a verify:fast green: a stop that takes the full path runs verify.
  assert.equal(stop({ sid: null }), null);
  assert.deepEqual(ran(), [...DOCS, 'verify'], 'the docs-only green stood in for verify:fast');
});

test('acceptance 1: a red docs check blocks, names the docs checks, runs no later check, and is cached', () => {
  fresh();
  put('docs/guide.md', '# guide, edited\n');
  writeFileSync(join(T, 'fail-meta'), '');
  const out = stop();
  assert.equal(out?.decision, 'block');
  assert.match(out.reason, /^stop-verify: `pnpm meta` and `pnpm check:prose` \(this change is markdown only\) are red \(exit 1\)\.\nFAIL meta/);
  assert.deepEqual(ran(), ['pnpm run meta']);
  const again = stop();
  assert.equal(again?.decision, 'block');
  assert.match(again.reason, /Cached from/);
  assert.deepEqual(ran(), ['pnpm run meta'], 'an unchanged red docs tree ran again');
  rmSync(join(T, 'fail-meta'));
  writeFileSync(join(T, 'fail-check:prose'), '');
  put('docs/guide.md', '# guide, edited twice\n');
  assert.match(stop()?.reason ?? '', /FAIL check:prose/);
});

test('acceptance 2: markdown plus anything else takes the full path', () => {
  const cases = [
    ['a .ts file beside it', () => { put('docs/guide.md', '# e\n'); put('src/app.ts', 'export const a = 1;\n'); }],
    ['markdown inside a workspace package', () => put('apps/web/README.md', '# e\n')],
    ['an .mdx file', () => put('docs/page.mdx', '# e\n')],
    ['an upper-case .MD', () => put('docs/UPPER.MD', '# e\n')],
    ['an untracked link named .md', () => symlinkSync('../src/app.ts', join(root, 'docs/link.md'))],
    ['a committed link named .md', () => { symlinkSync('../src/app.ts', join(root, 'docs/link.md')); commit('link'); }],
    ['an executable .md', () => { put('docs/run.md', '# e\n'); chmodSync(join(root, 'docs/run.md'), 0o755); }],
    ['an executable .md, committed', () => { chmodSync(join(root, 'docs/guide.md'), 0o755); commit('x'); }],
  ];
  for (const [why, change] of cases) {
    fresh();
    change();
    assert.equal(stop(), null, why);
    assert.deepEqual(ran(), ['verify'], `${why}: not the full path`);
  }
});

test('acceptance 3: markdown that is an owner-only or gate path, or reads as one, takes the full path', () => {
  const paths = [
    'CLAUDE.md', 'AGENT.md', 'CLAUDE.local.md', 'docs/CLAUDE.md', 'process/slipway-rules.md', 'ci/README.md', '.claude/skills/x/SKILL.md',
    'process/harness/README.md', 'process/cold-review.md', 'docs/reviews/r.md', 'docs/invariants.md',
    'sub/Claude.md', 'sub/agent.md', 'deep/ci/notes.md',
  ];
  for (const p of paths) {
    fresh();
    put(p, '# edited\n');
    assert.equal(stop(), null, p);
    assert.deepEqual(ran(), ['verify'], `${p}: not the full path`);
  }
});

test('acceptance 4: a base that cannot be read takes the full path', () => {
  const lone = (() => {
    git('checkout', '-q', '-f', '--orphan', 'lone', BASE);
    return commit('no shared history');
  })();
  const cases = [
    ['no session id', () => {}, { sid: null }],
    ['a session id that could leave the folder', () => {}, { sid: '../x' }],
    ['no pin', () => pin(null)],
    ['a pin that is a link', () => { const f = join(T, 'pin-target'); writeFileSync(f, `${BASE}\n`); rmSync(PIN); symlinkSync(f, PIN); }],
    ['a pin that is no commit', () => pin(`${'a'.repeat(40)}\n`)],
    ['a pin that is not hex', () => pin('main\n')],
    ['no merge-base', () => git('checkout', '-q', '-f', 'lone')],
  ];
  for (const [why, setup, opts] of cases) {
    fresh();
    setup();
    put('docs/guide.md', '# edited\n');
    assert.equal(stop(opts), null, why);
    assert.deepEqual(ran(), ['verify'], `${why}: not the full path`);
  }
  assert.ok(lone);
});

test('unreadable rules at the pin take the full path: no gate globs, an AGENT.md row the check cannot read', () => {
  const cases = [
    ['settings with no Edit rules', () => put('process/harness/settings.json', '{ "permissions": {} }\n')],
    ['settings that are not JSON', () => put('process/harness/settings.json', '{')],
    ['no settings', () => rmSync(join(root, 'process/harness/settings.json'))],
    ['an unreadable AGENT.md row', () => put('AGENT.md', '| Domain invariants doc | `docs/a*.md` |\n')],
  ];
  for (const [why, edit] of cases) {
    const side = sideBase(edit);
    fresh(side);
    put('docs/guide.md', '# edited\n');
    assert.equal(stop(), null, why);
    assert.deepEqual(ran(), ['verify'], `${why}: not the full path`);
  }
});

test('markdown only with no vale or no script runs verify:fast and says the prose check did not run', () => {
  fresh();
  put('docs/guide.md', '# edited\n');
  const out = stop({ path: NO_VALE });
  assert.match(out?.systemMessage ?? '', /markdown only, but vale is not on the hook PATH, so `pnpm verify:fast` ran in place of the docs checks, and the prose check did not run/);
  assert.deepEqual(ran(), ['verify']);
  for (const k of ['meta', 'check:prose']) {
    const side = sideBase(() => {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      delete pkg.scripts[k];
      put('package.json', JSON.stringify(pkg) + '\n');
    });
    fresh(side);
    put('docs/guide.md', '# edited\n');
    assert.match(stop()?.systemMessage ?? '', new RegExp(`package.json has no \`${k}\` script`), k);
    assert.deepEqual(ran(), ['verify'], `no ${k}: not the full path`);
  }
});

test('with no workspace package the docs path does not run: verify is asked, as before', () => {
  const side = sideBase(() => rmSync(join(root, 'pnpm-workspace.yaml')));
  fresh(side);
  put('docs/guide.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify']);
});

test('acceptance 2: code committed on the branch, or untracked, beside a markdown edit takes the full path', () => {
  fresh();
  put('src/app.ts', 'export const committed = 1;\n');
  commit('code');
  put('docs/guide.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'committed code was not seen');
  fresh();
  put('src/new.ts', 'export {};\n');
  put('docs/guide.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'an untracked .ts was not seen');
});

test('a replace ref cannot hide a code change from the docs path', () => {
  fresh();
  put('src/app.ts', 'export const hidden = 1;\n');
  put('docs/guide.md', '# edited\n');
  const was = git('rev-parse', `${BASE}:src/app.ts`);
  const now = git('hash-object', '-w', 'src/app.ts');
  git('replace', was, now);
  try {
    assert.equal(stop(), null);
    assert.deepEqual(ran(), ['verify'], 'a replace ref hid src/app.ts');
  } finally {
    git('replace', '-d', was);
  }
});

test('markdown in a workspace package reached through a link takes the full path', () => {
  const side = sideBase(() => {
    put('packages/web2/package.json', '{ "name": "web2" }\n');
    put('packages/web2/README.md', '# web2\n');
    symlinkSync('../packages/web2', join(root, 'apps/web2'));
  });
  fresh(side);
  put('packages/web2/README.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify']);
});

test('a cached green with no vale still says the prose check did not run', () => {
  fresh();
  put('docs/guide.md', '# edited\n');
  const says = /the prose check did not run/;
  assert.match(stop({ path: NO_VALE })?.systemMessage ?? '', says);
  assert.match(stop({ path: NO_VALE })?.systemMessage ?? '', says, 'the cached green dropped the note');
  assert.deepEqual(ran(), ['verify']);
});

test('fail closed: an unsafe session id with a pin at its escaped path, the root as a package, and no change', () => {
  fresh();
  const escaped = join(T, '.claude/slipway/x/base');
  mkdirSync(dirname(escaped), { recursive: true });
  writeFileSync(escaped, `${BASE}\n`);
  put('docs/guide.md', '# edited\n');
  assert.equal(stop({ sid: '../x' }), null);
  assert.deepEqual(ran(), ['verify'], 'an unsafe session id was used');
  const side = sideBase(() => put('pnpm-workspace.yaml', 'packages:\n  - .\n  - apps/*\n'));
  fresh(side);
  put('docs/guide.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'markdown in the root package took the docs path');
  fresh();
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'an empty change took the docs path');
});

test('a cached red with no vale still says the prose check did not run', () => {
  fresh();
  put('docs/guide.md', '# edited\n');
  writeFileSync(join(T, 'exit-verify'), '');
  const says = /the prose check did not run/;
  const first = stop({ path: NO_VALE });
  assert.equal(first?.decision, 'block');
  assert.match(first.systemMessage ?? '', says);
  const again = stop({ path: NO_VALE });
  assert.match(again?.reason ?? '', /Cached from/);
  assert.match(again.systemMessage ?? '', says, 'the cached red dropped the note');
  rmSync(join(T, 'exit-verify'));
});

// #731 (F-19, D-061): a file an instruction file imports is owner-only, so it takes the full path. So does a pin whose
// imports cannot be read plainly, and a file the working tree's ignored CLAUDE.local.md imports.
test('a file an instruction file imports takes the full path', () => {
  const side = sideBase(() => {
    put('CLAUDE.md', '# Agent instructions\n\n@docs/team-rules.md\n');
    put('docs/team-rules.md', '# rules\n@more.md\n');
    put('docs/more.md', '# more\n');
  });
  fresh(side);
  put('docs/team-rules.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'an imported file took the docs path');
  // Its own import, one hop on, counts too.
  fresh(side);
  put('docs/more.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'a file an imported file imports took the docs path');
  // A file nothing imports is still plain markdown.
  fresh(side);
  put('docs/guide.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), DOCS);
});

test('an import the reader cannot read plainly takes the full path', () => {
  const linked = sideBase(() => {
    put('CLAUDE.md', '# Agent instructions\n\n@shared/rules.md\n');
    put('real/rules.md', '# rules\n');
    symlinkSync('real', join(root, 'shared'));
  });
  fresh(linked);
  put('docs/guide.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'an import through a link took the docs path');
  // The same link named only in bold, a loose reading: Claude Code reads through it.
  const bold = sideBase(() => {
    put('CLAUDE.md', '# Agent instructions\n\nRead **@shared/rules.md** first.\n');
    put('real/rules.md', '# rules\n');
    symlinkSync('real', join(root, 'shared'));
  });
  fresh(bold);
  put('real/rules.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'a bold import through a link took the docs path');
  const escapes = sideBase(() => put('CLAUDE.md', '# Agent instructions\n\n@../outside.md\n'));
  fresh(escapes);
  put('docs/guide.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'an import that leaves the repository took the docs path');
});

test('a file the ignored CLAUDE.local.md imports takes the full path', () => {
  const side = sideBase(() => put('.gitignore', 'CLAUDE.local.md\n'));
  // The disk-only root is read from disk: an edit it does not import still takes the docs path.
  fresh(side);
  put('CLAUDE.local.md', '@docs/mine.md\n');
  put('docs/guide.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), DOCS, 'an ignored CLAUDE.local.md that imports nothing changed took the full path');
  fresh(side);
  put('CLAUDE.local.md', '@docs/mine.md\n');
  put('docs/mine.md', '# mine\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'a file the local instructions import took the docs path');
});

test('a changed path and an import are compared in canonical form', () => {
  const side = sideBase(() => put('CLAUDE.md', '# Agent instructions\n\n@DOCS/NEW.md\n'));
  fresh(side);
  put('docs/new.md', '# new\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'docs/new.md, imported as DOCS/NEW.md, took the docs path');
});

test('a file the pin lacks is read from disk, and its own imports count', () => {
  const side = sideBase(() => {
    put('.gitignore', 'CLAUDE.local.md\nnotes/\n');
    put('docs/deep.md', '# deep\n');
  });
  fresh(side);
  put('CLAUDE.local.md', '@notes/mine.md\n');
  put('notes/mine.md', '@../docs/deep.md\n');
  put('docs/deep.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'a file an ignored, disk-only file imports took the docs path');
  // A disk-only file that is a link fails closed.
  fresh(side);
  put('CLAUDE.local.md', '@notes/mine.md\n');
  rmSync(join(root, 'notes'), { recursive: true, force: true }); // ignored, so the clean left it
  mkdirSync(join(root, 'notes'), { recursive: true });
  symlinkSync('../docs/deep.md', join(root, 'notes/mine.md'));
  put('docs/guide.md', '# edited\n');
  assert.equal(stop(), null);
  assert.deepEqual(ran(), ['verify'], 'a linked disk-only import took the docs path');
});
