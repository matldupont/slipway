#!/usr/bin/env node
// verify — the single gate entry point. CI, agents and humans run this one
// command, so "green" means the same thing to all three.
//
// Day-0 design (decisions.md D-003): run every declared task in every workspace package,
// in topological order, with no affected-package filtering. A filtered runner skips
// dependents (`[HEAD^1]` without `...`) and exits 0 having run nothing when no package
// matches. Filtering is a CI-time optimisation; add it when CI time is a
// measured problem, not before.
//
// Refuses to report green when it could not have proven anything: zero workspace packages
// is BROKEN, a workspace where no package declares `check` or `test` fails before
// anything runs, and so does a package that declares `test` and has no test file.
//
//   node ci/verify.mjs [root]          run
//   node ci/verify.mjs --plan [root]   print what would run, run nothing
//   node ci/verify.mjs --fast [root]   everything but `build` — the inner loop and the Stop
//                                      hook; CI always runs the full set

import { spawnSync } from 'node:child_process';
import { escapeControl, report } from './checks/lib/report.mjs';
import { scanPackage, summary } from './checks/lib/skips.mjs';
import { REQUIRED_TASKS, VERIFY_TASKS } from './checks/lib/tasks.mjs';
import { discoverWorkspace } from './checks/lib/workspace.mjs';

const args = process.argv.slice(2);
const plan = args.includes('--plan');
const fast = args.includes('--fast');
const TASKS = fast ? VERIFY_TASKS.filter((t) => t !== 'build') : VERIFY_TASKS;
const root = args.find((a) => !a.startsWith('--')) ?? '.';
const UNIT = 'workspace packages';

let ws;
try {
  ws = discoverWorkspace(root);
} catch (e) {
  process.exit(report({ id: 'VERIFY', claim: '', scanned: 0, unit: UNIT, broken: e.message }));
}

const { packages } = ws;
if (packages.length === 0) {
  process.exit(
    report({
      id: 'VERIFY',
      claim: '',
      scanned: 0,
      unit: UNIT,
      broken: 'no workspace packages — add an app (BOOTSTRAP.md §1) before verify can prove anything',
    })
  );
}

const findings = [];
const steps = [];
for (const task of TASKS) {
  const declaring = packages.filter((p) => p.scripts[task] !== undefined).map((p) => p.name);
  const list = declaring.length ? `: ${declaring.map(escapeControl).join(', ')}` : '';
  process.stdout.write(`VERIFY: ${task} — declared by ${declaring.length} of ${packages.length} packages${list}\n`);
  if (declaring.length === 0) {
    if (REQUIRED_TASKS.includes(task)) {
      const proves = task === 'test' ? 'behaviour' : 'types';
      findings.push({ where: `task:${task}`, detail: `no package declares \`${task}\` — verify cannot prove ${proves}: add a \`${task}\` script to the app's package.json` });
    }
    continue;
  }
  steps.push({ task, declaring });
}

// L-56: a package that declares `test` says how many skipped-test markers its test files hold, zero included, so a
// package with no test files is not silent. These are markers in the text, not tests that did not run, and SK1
// (ci/checks/meta/sk1-skipped-tests.mjs) is what fails on one with no issue; verify prints them.
// A package that declares `test` and holds no test file is a finding: its `test` script runs nothing the scan can
// find, so a green run would prove nothing (L-56). The scan reads names (lib/skips.mjs), so a package whose runner
// uses other names is told to rename its test files or drop the script: that fails closed.
for (const p of packages.filter((p) => p.scripts.test !== undefined)) {
  const scan = scanPackage(root, p, packages);
  process.stdout.write(`VERIFY: skipped-test markers — ${escapeControl(p.name)}: ${summary(scan)}\n`);
  if (scan.files === 0) {
    findings.push({
      where: `package:${escapeControl(p.name)}`,
      detail: `declares \`test\` and has no test file, so \`test\` proves nothing — add a test, or remove the \`test\` script from its package.json (a package script is owner-only, so ask first; a JavaScript or TypeScript test file is named \`*.test.*\` or \`*.spec.*\`, or sits under a \`test\` or \`__tests__\` folder; a Swift one is named \`*Tests.swift\`, or sits under a folder whose name ends in \`Tests\`; if yours are named otherwise, rename them)${scan.unread.length ? '; some paths were not read, see SK1' : ''}`,
    });
  }
}

const ran = [];
if (!plan && findings.length === 0) {
  for (const s of steps) {
    process.stdout.write(`VERIFY: pnpm -r --workspace-concurrency=1 run ${s.task}\n`);
    const r = spawnSync('pnpm', ['-r', '--workspace-concurrency=1', 'run', s.task], { cwd: root, stdio: 'inherit' });
    if (r.status !== 0) {
      findings.push({ where: `task:${s.task}`, detail: `failed (exit ${r.status ?? r.signal}) — stopped; later tasks did not run. Fix it, then run pnpm verify again` });
      break;
    }
    ran.push(`${s.task} in ${s.declaring.length}`);
  }
}

process.exit(
  report({
    id: 'VERIFY',
    claim: plan ? 'plan only — nothing was run' : `passed: ${ran.join(', ')}${fast ? ' (fast: build skipped)' : ''}`,
    scanned: packages.length,
    unit: UNIT,
    findings,
  })
);
