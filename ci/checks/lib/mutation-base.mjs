// The tests-can-fail step's runs on the base (dev/features/tests-can-fail.md §3.5, D-057): the base's tracked files
// written over the copy once, for #685's compare of a change outside every test file and for #722's relief, then the
// head's written back. Relief: a call of a changed test file that the head's report places no test in, that the pull
// request did not change, whose text (whitespace aside) names one call of the head's file and one of the base's, and
// that base call has the same text byte for byte and no test the base's report places in it, was out before this pull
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
  // After a stop or a time-out inside `fn` nothing more is run or read in the copy: the head is not written back then.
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
 * #722's relief, inside onBase. `held` is each candidate: `{ unit, file, from, line, text, entry }`, a call of changed
 * test file `file` (at `from` on the base) that the head places no test in, that the pull request did not change, and
 * whose text no other call of the head's file has, whitespace aside; `entry` is its `narrowed` entry. Returns the entries
 * for `notJudged`: `out-at-base` for a call whose text, whitespace aside, is that of exactly one call of the base's file,
 * when that call has the same text byte for byte, says no skip, and has no test the base's report places in it; `entry`
 * for any other. Two calls of the base's file whose texts differ only in whitespace relieve nothing (#726). A file the
 * base's call does not list, whose places the base cannot trust, or whose base report places a test in no call the
 * step reads, has no base evidence: its calls keep `entry` (decision-defaults §4). A base run that hangs, writes no report or does not load the file stops the run.
 */
export async function outAtBase(ctx, held, listedAtBase) {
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
      // A base file whose places are not trusted gives no unreported call: nothing is relieved there either.
      if (!read.unreadable) {
        const reported = newTests(r.tests, read, { added: new Set(), removedAfter: [] }, text);
        // A test through another name of `it` is read, and still no evidence here: reading it relieves no call it did not before.
        if (reported.groups.every((g) => g.read && !g.via)) {
          // `once`: one call of the base's file has this text, whitespace aside (#727, #758).
          const deadOnce = new Map(reported.unreported.filter((c) => c.once).map((c) => [c.text, c]));
          for (const h of calls) {
            const dead = deadOnce.get(h.text);
            if (dead && !dead.skip) found.set(h, dead.line);
          }
        }
      }
    }
    for (const h of calls) {
      out.push(found.has(h) ? { file, name: null, why: 'out-at-base', detail: `the runner reports no test in the call at line ${h.line}, nor in the call with its text on the base branch, at line ${found.get(h)}` } : h.entry);
    }
  }
  return out;
}
