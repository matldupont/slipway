// The tests-can-fail step's runs on the base (dev/features/tests-can-fail.md §3.5, D-057): the base's tracked files
// written over the copy once, for #685's compare of a change outside every test file and for #722's relief, then the
// head's written back. Relief: a call of a changed test file that the head's report places no test in, that the pull
// request did not change, and that sits at the same place in the base's file, unchanged, with no test the base's report
// places in it, was out before this pull request. It is named `out-at-base`, never a finding.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spans } from './mutants.mjs';
import { esc, listTests, placed, runFile, Stop } from './mutation-calls.mjs';
import { trustedGit } from './manifest.mjs';
import { holdMade, writeTree } from './mutation-git.mjs';
import { lastLines } from './mutation-processes.mjs';
import { newTests, safely } from './mutation-tests.mjs';

/**
 * Runs `fn` with the base's tracked files in the copy, and the head's back after it. What the head's install and setup
 * made or changed is held and restored, so the head's later runs keep it.
 */
export async function onBase({ ctx, record, top }, fn) {
  const held = holdMade(top, record.head, record.base, ctx.dir, ctx.copy);
  writeTree(top, record.base, ctx.dir, ctx.copy, record.head);
  // A stop inside `fn` ends the run, whose copy is removed: the head is not written back then.
  const value = await fn();
  writeTree(top, record.head, ctx.dir, ctx.copy, record.base);
  held.restore();
  return value;
}

/** The test files a call lists on the base, listed once per call; to be called inside onBase. */
export function baseListing(ctx) {
  const listed = new Map();
  return async (unit) => {
    if (!listed.has(unit)) listed.set(unit, new Set((await listTests(ctx, unit)).map((t) => t.file)));
    return listed.get(unit);
  };
}

// What to do when a base run cannot be read: make the file load there, or excuse it by its path on the head, the path
// `ci/exceptions.yaml` names it by.
export const ways = (from, file = from) => `Make it load on the base branch, or excuse \`${esc(file)}\` in \`ci/exceptions.yaml\` with \`id: tests-can-fail#${esc(file)}\` and a date, then run \`pnpm tests-can-fail\` again.`;

/**
 * One run of a file on the base, at its base path `from`, inside onBase. One that hangs, writes no report or does not
 * load the file is never a pass: the run stops, saying what it could not tell (`what`) and the ways out (`ways`).
 */
export async function baseRun(ctx, unit, from, what, file = from) {
  const r = await runFile(ctx, { ...unit, file: from });
  const why = `so this step cannot tell ${what}. ${ways(from, file)}`;
  if (r.hung) throw new Stop(`The run of \`${esc(from)}\` on the base branch did not finish in its limit, ${why}`);
  if (r.none) throw new Stop(`The test runner wrote no report of \`${esc(from)}\` on the base branch, ${why}\n${esc(lastLines(r.log))}`);
  if (!r.loaded) throw new Stop(`The run of \`${esc(from)}\` on the base branch did not load it, ${why}\n${esc(lastLines(r.log))}`);
  return r;
}

/**
 * The base line each head line of `file` sits at, by a whitespace-sensitive diff from `from` on the base to `file` on the
 * head (`changedLines`' diff without `-w` and `--ignore-blank-lines`), read by its hunk headers only. Returns a function
 * giving a head line's base line, or null for a line in a hunk; null in place of the function when the diff is not of
 * one file pair (a rename git did not pair), so nothing is mapped.
 */
export function baseLines(top, base, head, { file, from }) {
  const args = ['--literal-pathspecs', 'diff', '--text', '--no-textconv', '-U0', '-M', '--no-color', '--no-ext-diff', base, head, '--'];
  const out = trustedGit(top, from === file ? [...args, file] : [...args, from, file]);
  if ((out.match(/^diff --git /gm) ?? []).length > 1) return null;
  const hunks = [...out.matchAll(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map((m) => ({ removed: m[1] === undefined ? 1 : Number(m[1]), at: Number(m[2]), added: m[3] === undefined ? 1 : Number(m[3]) }));
  return (line) => {
    let shift = 0;
    for (const h of hunks) {
      // A hunk that only removes lines sits after line `at` of the head (`@@ -12,2 +11,0 @@` sits after line 11).
      if (h.added && line >= h.at && line < h.at + h.added) return null;
      if (h.added ? h.at + h.added - 1 < line : h.at < line) shift += h.removed - h.added;
    }
    return line + shift;
  };
}

/**
 * #722's relief, inside onBase. `held` is each candidate: `{ unit, file, from, line, text, lines, entry }`, a call of
 * changed test file `file` (at `from` on the base) that the head places no test in and that the pull request did not
 * change; `lines` are the head's lines it spans, `entry` its `narrowed` entry. Returns the entries for `notJudged`:
 * `out-at-base` for a call found at the same place on the base, and `entry` for any other. The same place: every line of
 * the call sits outside every hunk of a whitespace-sensitive diff of the file (`baseLines`), at consecutive base lines,
 * and those base lines are the head's byte for byte; exactly one base call starts on the first of them, spans them all,
 * has the call's text, says no skip, and has no test the base's report places in it; and no other held call maps to
 * it. A moved call, or one with any change on its lines, whitespace included, keeps `entry`. So does every call of a
 * file the base's call does not list, whose places the base cannot trust, or whose base report places a test in no
 * call the step reads: there is no base evidence (decision-defaults §4). A base run that hangs, writes no report or does
 * not load the file stops the run.
 */
export async function outAtBase(ctx, held, listedAtBase, { top, base, head }) {
  const out = [];
  const byFile = new Map();
  for (const h of held) byFile.set(h.file, [...(byFile.get(h.file) ?? []), h]);
  for (const [file, calls] of byFile) {
    const { unit, from } = calls[0];
    const found = new Map();
    if ((await listedAtBase(unit)).has(from)) {
      const r = placed({ ...unit, file: from }, await baseRun(ctx, unit, from, `which of the calls of \`${esc(file)}\` the base already left out`, file));
      const text = readFileSync(join(ctx.copy, from), 'utf8');
      const read = safely(spans, from, text);
      const at = baseLines(top, base, head, { file, from });
      if (at && !read.unreadable && !read.untrusted) {
        const reported = newTests(r.tests, read, { added: new Set(), removedAfter: [] }, text);
        const lines = text.split('\n');
        if (reported.groups.every((g) => g.read)) {
          const seen = new Map();
          for (const h of calls) {
            const first = at(h.line);
            if (first === null || h.lines.some((l, i) => at(h.line + i) !== first + i || lines[first + i - 1] !== l)) continue;
            const starts = read.tests.filter((c) => c.first === first);
            const dead = reported.unreported.find((c) => c.line === first);
            if (starts.length !== 1 || !dead || dead.skip || dead.text !== h.text || dead.last - first !== h.lines.length - 1) continue;
            seen.set(first, (seen.get(first) ?? 0) + 1);
            found.set(h, first);
          }
          for (const [h, first] of found) if (seen.get(first) !== 1) found.delete(h);
        }
      }
    }
    for (const h of calls) {
      out.push(found.has(h) ? { file, name: null, why: 'out-at-base', detail: `the runner reports no test in the call at line ${h.line}, nor in the same call, at line ${found.get(h)}, on the base branch` } : h.entry);
    }
  }
  return out;
}
