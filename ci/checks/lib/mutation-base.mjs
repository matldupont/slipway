// The tests-can-fail step's runs on the base (dev/features/tests-can-fail.md §3.5, D-057): the base's tracked files
// written over the copy once, for #685's compare of a change outside every test file and for #722's relief, then the
// head's written back. Relief: a call of a changed test file that the head's report places no test in, that the pull
// request did not change, and that the base's report of the same file also places no test in, was out before this pull
// request. It is named `out-at-base`, never a finding.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spans } from './mutants.mjs';
import { esc, listTests, placed, runFile, Stop } from './mutation-calls.mjs';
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

const ways = (file) => `Make it load on the base branch, or excuse \`${esc(file)}\` in \`ci/exceptions.yaml\` with \`id: tests-can-fail#${esc(file)}\` and a date, then run \`pnpm tests-can-fail\` again.`;

/**
 * #722's relief, inside onBase. `held` is each candidate: `{ unit, file, from, line, text, entry }`, a call of changed test
 * file `file` (at `from` on the base) that the head places no test in and the pull request did not change, and
 * `entry` its `narrowed` entry. Returns the entries for `notJudged`: `out-at-base` for a call whose text the base's
 * report also places no test in, one base call for each; `entry` for any other. A file the base's call does not list,
 * or whose places the base cannot trust, has no base evidence: its calls keep `entry` (decision-defaults §4). A base run
 * that hangs, writes no report or does not load the file stops the run.
 */
export async function outAtBase(ctx, held, listedAtBase) {
  const out = [];
  const byFile = new Map();
  for (const h of held) byFile.set(h.file, [...(byFile.get(h.file) ?? []), h]);
  for (const [file, calls] of byFile) {
    const { unit, from } = calls[0];
    const left = new Map();
    if ((await listedAtBase(unit)).has(from)) {
      const r = await runFile(ctx, { ...unit, file: from });
      const why = `so this step cannot tell which of the calls of \`${esc(file)}\` the base already left out. ${ways(from)}`;
      if (r.hung) throw new Stop(`The run of \`${esc(from)}\` on the base branch did not finish in its limit, ${why}`);
      if (r.none) throw new Stop(`The test runner wrote no report of \`${esc(from)}\` on the base branch, ${why}\n${esc(lastLines(r.log))}`);
      if (!r.loaded) throw new Stop(`The run of \`${esc(from)}\` on the base branch did not load it, ${why}\n${esc(lastLines(r.log))}`);
      placed({ ...unit, file: from }, r);
      const text = readFileSync(join(ctx.copy, from), 'utf8');
      const read = safely(spans, from, text);
      if (!read.unreadable && !read.untrusted) {
        for (const c of newTests(r.tests, read, { added: new Set(), removedAfter: [] }, text).unreported) {
          if (!c.skip) left.set(c.text, (left.get(c.text) ?? 0) + 1);
        }
      }
    }
    for (const h of calls) {
      const n = left.get(h.text) ?? 0;
      if (n > 0) {
        left.set(h.text, n - 1);
        out.push({ file, name: null, why: 'out-at-base', detail: `the runner reports no test in the call at line ${h.line}, nor in it on the base branch` });
      } else out.push(h.entry);
    }
  }
  return out;
}
