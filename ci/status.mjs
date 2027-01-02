#!/usr/bin/env node
// status — where the project is, and the next step on the slipway path (SLIPWAY.md). Deterministic: read
// from the repository, no model. On --hook and --online it also reads the owner's GitHub work once, with their gh login,
// within 5 seconds (F-17 §5, D-050); never under CI or a fixed test clock. Agents believe whatever state they are handed,
// so the state is computed, never hand-maintained — a hand-kept plan reads "in progress"
// long after the work finished.
//
//   node ci/status.mjs [root]            print
//   node ci/status.mjs --write [root]    also write STATE.md (gitignored)
//   node ci/status.mjs --hook [root]     SessionStart hook output: the same text as context, and STATE.md rewritten; reads GitHub
//   node ci/status.mjs --online [root]   print, reading GitHub as the hook does (pnpm status)
//   node ci/status.mjs --refresh [root]  the Stop hook's call: rewrite STATE.md, print nothing, cut off after 20 s
//   node ci/status.mjs --plan [root]     the work-order page's call: plan from the read on stdin and print it as JSON
//
// Free text a document carries (a risk's assumption and a decision's title in a line, a Contents item, a [NEEDS CLARIFICATION] or
// [PARKED] marker) is quoted through excerpt(): one line, cut at a word, unsafe characters dropped, in double
// quotes the text cannot close. Every other field read from a file (an id, a status word, a version, an appetite, a
// file name, an item number) prints only in its plain shape, else as a fixed phrase in words, and each line passes
// through escapeControl at the end. Anything a session must act on (a command, an id) is built from validated values,
// never from the text. A value a file's header holds is read only when it is a string: a nested key is not text.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isatty } from 'node:tty';
import { fileURLToPath } from 'node:url';
import { today as localToday } from './checks/lib/clock.mjs';
import { unfilledRows } from './checks/lib/agent-rows.mjs';
import { citationFor, decisionThings } from './checks/lib/decision-lines.mjs';
import { resolveDecision } from './checks/lib/decision-ref.mjs';
import { readDecisions, testStart } from './checks/lib/decisions.mjs';
import { existentialRisks } from './checks/lib/first-bet.mjs';
import { decisionDeadlines, openDecisions } from './checks/lib/open-decisions.mjs';
import { openQuestions, questionDeadlines, readDocs } from './checks/lib/open-questions.mjs';
import { designBefore, hasAccessibilityLine } from './checks/lib/design.mjs';
import { frontEnd } from './checks/lib/frame.mjs';
import { frontmatter } from './checks/lib/frontmatter.mjs';
import { fromGitHub, githubLine, holdsClaim, itemWaits, localBranches, notReadThing, parseRead, readOnline, shouldRead } from './checks/lib/github-lines.mjs';
import { dueDate, latestReviews, readLessonReviews, RELATIVE, REVIEWS, slipwayLessons, slipwaysDate } from './checks/lib/lessons.mjs';
import { isTemplate, MANIFEST, NOT_A_FILE, OVERRIDES, readManifest, readProjectFile, sha256 } from './checks/lib/manifest.mjs';
import { section } from './checks/lib/markdown.mjs';
import { appetiteClock, compareMilestones, contents, marker, MILESTONE_ID, MILESTONE_KINDS, MILESTONE_STATUSES, milestoneId, moved, oddId, owing, parseAppetite, readableItems, readMilestones, started } from './checks/lib/milestones.mjs';
import { KINDS, line as lineOf, RED, RED_RESULT, thing } from './checks/lib/owed.mjs';
import { plan } from './checks/lib/plan.mjs';
import { milestonesNamed, readRegister, readsPrior, untrackedSevere } from './checks/lib/register.mjs';
import { escapeControl, excerpt } from './checks/lib/report.mjs';
import { isPrdPath, MISSING, notPlainFile, notPlainFolder, quotedVersion, readPlain, reviewProvenance, versionLines } from './checks/lib/review-header.mjs';
import { owedReviews, readReviews } from './checks/lib/spec-review.mjs';
import { readDeadlines, readRisks, settled, TRACKER } from './checks/lib/risks.mjs';
import { stepLines, STEPS, whoLine } from './checks/lib/steps.mjs';
import { discoverWorkspace } from './checks/lib/workspace.mjs';

const args = process.argv.slice(2);
// --plan is the work-order page's mode (F-17 §5): the page pipes in the GitHub read it made, and status prints its plan
// from it as one line of JSON. It never reads GitHub and never writes STATE.md. With another mode's flag it exits 2 and
// prints nothing; without a read it can use it exits 1 with fixed words and no plan, never the offline one.
const PLAN = args.includes('--plan');
const noPlan = () => {
  process.stderr.write('status: --plan found no GitHub read it can use on stdin\n');
  process.exit(1);
};
let piped = null;
// What a piped read must hold: these lists, `remote`, `branchesMore` and the four counts. Values inside them are taken as
// the read's child wrote them. Stdin only: the session-start read is taken as it always was.
const wholeRead = (d) => ['items', 'leaves', 'prs', 'shaped'].every((k) => Array.isArray(d[k]))
  && d.remote !== null && typeof d.remote === 'object' && !Array.isArray(d.remote)
  && typeof d.branchesMore === 'boolean'
  && ['mine', 'others', 'shapeMine', 'shapeOthers'].every((k) => Number.isSafeInteger(d.counts?.[k]));
if (PLAN) {
  if (['--hook', '--online', '--write', '--refresh', '--refresh-run'].some((a) => args.includes(a))) process.exit(2);
  // A read of the wrong shape throws somewhere below: it ends the same way, ahead of report.mjs's handler, so no error
  // text is printed.
  process.prependListener('uncaughtException', noPlan);
  piped = isatty(0) ? null : parseRead(readFileSync(0, 'utf8'));
  if (piped?.state !== 'read' || !wholeRead(piped.data)) noPlan();
}
// The turn-end refresh runs before the gate inside the Stop hook's budget (#397): a read that never returns (a pipe left
// where a file is read) is cut off after 20 s, and the hook goes on.
const REFRESH_LIMIT_MS = 20_000;
if (args.includes('--refresh')) {
  // The work runs in a child killed at the limit, before this process reads anything; a temporary file the child
  // leaves is ignored (.gitignore). Never fails, prints nothing.
  spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--refresh-run', ...args.filter((a) => a !== '--refresh')], { stdio: 'ignore', timeout: REFRESH_LIMIT_MS, killSignal: 'SIGKILL' });
  process.exit(0);
}
const root = args.find((a) => !a.startsWith('--')) ?? '.';
let today;
try {
  today = localToday(root);
} catch (e) {
  process.stderr.write(`status: ${escapeControl(e.message)}\n`);
  process.exit(2);
}
// A file is read only when it is a regular file reached through no link, as readPlain() reads one; a folder is listed only
// when it is a folder reached through no link. Anything else is read as absent: a link out of the tree would bring
// another file's text in, a pipe would never return, and a file where a folder belongs would throw.
const read = (p) => (notPlainFile(root, p) === null ? readFileSync(join(root, p), 'utf8') : null);
const plainFolder = (p) => notPlainFolder(root, p) === null;
// A file name printed in a line: only in the plain shape (folders and a name that each start with a letter, a digit or `_`,
// at most 100 characters in all), else in words: a name a pull request carries is project text.
const named = (f) => (typeof f === 'string' && f.length <= 100 && /^\w[\w.-]*(?:\/\w[\w.-]*)*$/.test(f) ? f : 'a file with an unusual name');
// Ids read from files no check shapes: printed only as M<n> or RISK-n (at most 9 digits), else counted in words.
const MID = new RegExp(`^${MILESTONE_ID}$`);
// A tracker reference is printed only in the shapes the checks read (`owner/repo#n`, `#n`, a decision id), held to
// GitHub's own names (an owner of letters, digits and single inner hyphens, at most 39; a repository of at most 100)
// and to 48 characters in all, a cap shorter than GitHub's own: a longer reference prints as "tracked", as anything
// else does.
const trackerRef = (t) => (typeof t === 'string' && t.length <= 48 && /^(?:[A-Za-z0-9](?:-?[A-Za-z0-9]){0,38}\/(?!\.\.?#)[A-Za-z0-9._-]{1,100})?#\d{1,9}$|^(?:OD|PD|D)-\d{1,9}$/.test(t) ? t : 'tracked');
const RID = /^RISK-\d{1,9}$/i;
// The other fields printed as read before (#501): each in its plain shape, or a closed list of words, else in words.
const VERSION = /^\d{1,4}(?:\.\d{1,4}){0,3}$/;
const LESSON_ID = /^P?L-\d{1,4}$/;
const OD_ID = /^OD-\d{1,4}$/;
const DECISION_ID = /^P?D-\d{1,4}$/;
const word = (v, list, odd) => (typeof v === 'string' && list.includes(v) ? v : odd);
// A Contents item's number, printed and put in a command only when it is a whole number of at most four digits.
const itemNumber = (item) => (Number.isSafeInteger(item.n) && item.n <= 9999 ? item.n : null);
// A header value, only when it is text: `id:` with indented keys under it is an object, and printing one can throw.
const asText = (v) => (typeof v === 'string' ? v : undefined);
const idList = (list, ref, more) => {
  const ok = list.filter((x) => ref.test(String(x.id))).map((x) => x.id);
  const odd = list.length - ok.length;
  const shown = ok.length > 3 ? `${ok.slice(0, 3).join(', ')} and ${ok.length - 3 + odd} more` : ok.join(', ');
  return ok.length ? (odd && ok.length <= 3 ? `${shown} and ${odd} more` : shown) : more;
};
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
// Every line status prints for a person, bar the Next line, the state lines and the headers over check rows, is an owed thing
// (lib/owed.mjs, F-17 §1), printed in §1's form: who acts, the text, what it blocks and what it waits on.
const owe = (kind, f, text) => thing(kind, { ...f, text });
// A list of lines or things, printed one bullet each.
const printed = (a) => (typeof a === 'string' ? a : lineOf(a));

// ---- facts
const agent = read('AGENT.md') ?? '';
// The AGENT.md rows only the owner can fill, still holding their `<…>` placeholder (backticked or not).
const placeholders = unfilledRows(agent);
const bootstrapped = placeholders.length === 0;
let packages = 0;
let packageDirs = [];
try {
  const w = discoverWorkspace(root);
  packages = w.packages.length;
  packageDirs = w.packages.map((p) => p.dir);
} catch { /* reported as 0 */ }

const frameMd = read('docs/product/FRAME.md');
const frame = frameMd ? asText(frontmatter(frameMd)?.status) ?? 'unknown' : 'missing';
const risks = frameMd ? readRisks(root, frameMd).rows : [];
// A value risk with no Result is scheduled when a tracker names where its test is being run, untested
// otherwise. K1 needs the tracker once any milestone is underway.
const untestedValue = risks.filter((r) => r.value && !r.tested);
const untracked = untestedValue.filter((r) => !r.tracker);
// The test milestones, shaping or active, that the owner's decision started for the risk (#477, decisions.mjs → testStart):
// K1 and status read one answer. Read at call time: `ms` is below.
const testedIn = (r) => ms.filter((m) => (m.status === 'shaping' || m.status === 'active') && frees(m, r));
const riskState = (r) => {
  const state = riskStateAlone(r);
  const tests = !r.tested && r.value ? testedIn(r) : [];
  return tests.length ? `${state}, being tested in ${idList(tests, MID, 'a test milestone')}` : state;
};
// Settled by experience only when K1 would pass it: a missing `Wrong if:` line is said, never "settled".
const riskStateAlone = (r) => {
  const id = riskRef(r);
  if (r.claimsExperience && !r.experience) return `${id} needs an experience reason (table stakes, creator is the user or domain expertise)`;
  if (r.experience) return r.refutation ? `${id} settled by experience (${r.experience.rationale})` : `${id} needs a Wrong if: line (experience: ${r.experience.rationale})`;
  if (r.builtAhead) return `${id} built ahead (${r.builtAhead})`;
  if (r.tested) return `${id} tested`;
  if (!r.tracker) return r.value ? `${id} untested (no tracker)` : `${id} untested`;
  const w = r.window === 'unreadable'
    ? ', window unreadable — write yyyy-mm-dd..yyyy-mm-dd'
    : r.window && `, window ${r.window.start}..${r.window.end}${r.window.end < today ? ' — overran' : ''}`;
  return `${id} scheduled (${trackerRef(r.tracker)}${w || ''})`;
};

// A seeded file nobody has edited yet: its bytes are the ones the install manifest recorded. Without a readable manifest
// (slipway itself, a project older than sync) every file that exists counts as edited.
let seeded = {};
try { seeded = readManifest(root)?.files ?? {}; } catch { /* no manifest to compare with */ }
const touched = (p) => {
  const bytes = readProjectFile(root, p);
  return bytes !== null && (bytes === NOT_A_FILE || seeded[p]?.sha256 !== sha256(bytes));
};

const prd = readPlain(root, 'docs/PRD.md') ?? '';
const prdStatus = (prd.match(/^Status:\s*(.+)$/m) ?? [])[1]?.trim() ?? 'missing';
const prdStatusShown = /^(?:draft|approved|missing)$/i.test(prdStatus) ? prdStatus : 'in a status status cannot name';
const ods = [...prd.matchAll(/^###[ \t]+(OD-\d+)[ \t]+—[ \t]+(.+)$/gm)]
  .map((m) => ({ id: m[1], title: m[2].trim(), blocking: /BLOCKING/.test(section(prd, `${m[1]} — ${m[2].trim()}`, 3) ?? '') }))
  .filter((o) => !o.title.startsWith('<'));
const prdVersion = (prd.match(/^Version:\s*(.+)$/m) ?? [])[1]?.trim() ?? null;
// The PRD's version as a sentence prints it: `at` before it when it is in its plain shape, `none` when there is no line.
const prdAt = (at, none) => (prdVersion === null ? none : VERSION.test(prdVersion) ? `${at}${prdVersion}` : 'with an unusual Version: line');
// A review of the PRD's current version, the way R1 counts one: both read the review's header, and compare the line
// it quotes with the PRD's version line, through lib/review-header.mjs; and it names that version, as it always had to.
const prdVersionLines = versionLines(prd);
const reviewsDir = join(root, 'docs', 'reviews');
const prdReviews = plainFolder('docs/reviews')
  ? readdirSync(reviewsDir).filter((f) => f.endsWith('.md') && f !== 'TEMPLATE.md').filter((f) => {
      const text = readPlain(root, `docs/reviews/${f}`);
      if (text === null) return false;
      const { reviewed, version } = reviewProvenance(text);
      return !!reviewed && isPrdPath(reviewed.path) && !!prdVersion && !!version && version.includes(prdVersion) && quotedVersion(prd, version, prdVersionLines) === 'current';
    })
  : [];
// The findings register of each of those reviews. A warning, never a gate: a register that cannot be read is said
// and nothing else changes. Printed text is the review's ids and Blocks cells, so each goes through excerpt().
const registers = prdReviews.map((f) => {
  try {
    return { file: f, ...readRegister(readPlain(root, `docs/reviews/${f}`) ?? '') };
  } catch {
    return { file: f, state: 'unparsed', rows: [], hasTracker: false };
  }
});
// A review of an earlier PRD version, read the way R1 reads it (lib/register.mjs → readsPrior): only its severe
// findings with no tracker, and nothing else about its register.
const priorRegisters = plainFolder('docs/reviews') && prd
  ? readdirSync(reviewsDir).filter((f) => f.endsWith('.md') && f !== 'TEMPLATE.md' && !prdReviews.includes(f)).flatMap((f) => {
      const text = readPlain(root, `docs/reviews/${f}`);
      if (text === null || !readsPrior(text)) return [];
      const { reviewed, version } = reviewProvenance(text);
      if (!reviewed || !version || !isPrdPath(reviewed.path)) return [];
      const r = readRegister(text);
      return [{ file: f, ...r, rows: r.rows.filter((x) => !x.tracked && x.sev !== 'S2' && x.sev !== 'S3'), skipped: 0, hasTracker: true, prior: true }];
    })
  : [];
registers.push(...priorRegisters.filter((r) => r.rows.length));
// Each feature doc not shipped whose current version no review names (#493), the way P1 holds a pull request to one
// (spec-review.mjs → owedReviews): one line each. A doc's id, version and path are printed only in their plain shapes; a
// doc with no `Version:` line, or several, is said so in words.
const featureVersion = (md) => {
  const lines = versionLines(md);
  if (lines.length !== 1) return lines.length ? 'has several Version: lines, so no review can name one' : 'has no Version: line, so no review can name its version: add Version: 0.1 first';
  const v = lines[0].match(/^Version:\s*(\d{1,4}(?:\.\d{1,4}){0,3})(?![\w.-])/)?.[1];
  return v ? `at ${v} has no review of that version` : 'has no review of its current Version: line';
};
// A document with reviews and none of them of its current `Version:` line (#671), as R1's review/owed finding says.
// Its line goes first in Needs attention, above In parallel. The PRD and feature docs keep their planner item, with
// this text; any other document has no item, so its line is printed with fixed words for what it blocks.
const quotes = new Map();
for (const r of readReviews(root)) {
  if (r.path.startsWith('..') || r.path.toLowerCase().split('/').some((s) => s === '.git' || s === 'git~1')) continue;
  if (!quotes.has(r.path)) quotes.set(r.path, []);
  quotes.get(r.path).push(r.version);
}
const owedAgain = new Map([...quotes].flatMap(([path, versions]) => {
  const doc = readPlain(root, path);
  if (doc === null) return [];
  const lines = versionLines(doc);
  if (lines.length !== 1 || versions.some((q) => quotedVersion(doc, q, lines) === 'current')) return [];
  return [[path, { v: lines[0].match(/^Version:\s*(\d{1,4}(?:\.\d{1,4}){0,3})(?![\w.-])/)?.[1], n: versions.length }]];
}));
// The command holds a path only in its plain shape and short enough for a 160-character sentence.
const againText = (path, unusual = 'a document a review names (a file with an unusual name)') => {
  const { v, n } = owedAgain.get(path);
  const plain = named(path) === path;
  const each = n === 1 ? 'the earlier review in a Supersedes: line' : `each of its ${n} earlier reviews in its own Supersedes: line`;
  const fix = (target) => `Fix: run /review-doc ${target} in a fresh session, naming ${each}.`;
  return `Review owed: ${plain ? path : unusual} has no review of ${v ? `version ${v}` : 'its current Version: line'}. ${plain && fix(path).length <= 160 ? fix(path) : fix('on it')}`;
};
// What the decisions record still owes (F-15 §6): ids, event words and paths only.
const record = readDecisions(root);
const { milestones } = readMilestones(root);
const anyClosed = milestones.some((m) => m.fm?.status === 'closed');
const owedDecisions = decisionThings(record, today, { closed: anyClosed, uncited: record.owedAtClose() });
const featureLines = owedReviews(root).map((f) => {
  const ids = f.ns.filter((n) => Number.isSafeInteger(n) && n <= 9999).slice(0, 3).map((n) => `F-${n}`).join(', ') || 'Its feature';
  const doc = named(f.path) === f.path ? f.path : `on the doc for ${ids} (a file with an unusual name)`;
  // The review waits on the decision citation for its feature, when one is listed.
  const citation = citationFor(owedDecisions, f.ns);
  const waits = citation ? { waits: citation.key, waitsWords: 'the decision citation that status lists in this report' } : {};
  return owe('feature-review', { key: `feature-review:${f.path}`, ...waits }, owedAgain.has(f.path) ? againText(f.path, `the doc for ${ids} (a file with an unusual name)`) : `Run /review-doc ${doc} in a fresh session. ${ids} ${featureVersion(f.md)}.`);
});
const decisions = read('decisions.md') ?? '';
// Marker text, quoted through excerpt(); empty when nothing printable is left (or no text, or a cap `max` is given).
const quoted = (t, max) => {
  const q = t == null ? '' : excerpt(t, max);
  return q ? `"${q}"` : '';
};
// A heading's title is project text: quoted through excerpt(), and its status is said only in the two shapes the record uses.
const openSince = (status) => {
  const m = status.match(/^open — (week \d{1,3}|reopened \d{4}-\d{2}-\d{2})$/);
  return m ? (m[1].startsWith('week') ? `open since ${m[1]}` : `open, ${m[1]}`) : 'open';
};
// An id prints only in its plain shape. The reader is lib/open-decisions.mjs, which DC1 fails an overdue one from: one that
// says when it returns never fails, and one marked reopened fails only at a milestone that starts after that date.
const decisionBlocks = ({ deferred, after, past }) => (past ? { words: RED } : deferred ? { rank: 5, words: 'nothing until its condition happens' } : after ? { words: `the checks, once a milestone past the skeleton starts after ${after}` } : {});
const openThings = decisionDeadlines(openDecisions(decisions, record.entries), record.entries, milestones, today).map(({ id, title, status, ...due }) => owe('open-decision', { key: `open-decision:${id}`, ...decisionBlocks(due) }, `${title.endsWith('?') ? 'Answer' : 'Decide'} ${quoted(title) || 'the open decision'} (${DECISION_ID.test(id) ? `${id}, ` : ''}${openSince(status)})`));

let decisionsByKey;
const decisionOf = (key) => (decisionsByKey ??= new Map(record.entries.map((e) => [e.key, e]))).get(key);
// Whether a test milestone is started, by the owner's decision, for this risk.
const frees = (m, r) => Boolean(testStart(m, decisionOf)?.released.includes((r.id ?? '').toUpperCase()));
const ms = milestones
  .filter((m) => typeof m.fm?.id === 'string' && m.fm.id)
  .map((m) => ({ ...m.fm, status: asText(m.fm.status), kind: asText(m.fm.kind), appetite: asText(m.fm.appetite), file: m.file, md: m.md, title: (m.md.match(/^#\s+(.+)$/m) ?? [])[1] ?? m.fm.id }));
// A milestone whose id: line holds keys under it, not text: never read as a milestone, and said so.
const oddIds = milestones.filter((m) => oddId(m.fm)).map((m) => owe('odd-id', { key: `odd-id:${m.file}`, files: [`docs/milestones/${m.file}`] }, `docs/milestones/${named(m.file)} has an id: line that is not text, so status skips it: write it as id: M<n>`));
const active = ms.filter((m) => m.status === 'active');
const cur = active[0];
// Design before screens (F-14 §4), asked of a plan: DS1 holds the active milestone, status says what each shaping one in a
// front-end project has no place for yet. A design item counts in any earlier milestone but a killed one, a shaping one
// included (lib/design.mjs designBefore()). A frame still holding the template's line is unfinished, and Next already
// sends its owner to /kickoff, which asks; with the front end unrecorded no milestone is held to anything.
const fe = frameMd ? frontEnd(frameMd) : null;
const designLines = (() => {
  if (fe?.state === 'unrecorded') return fe.why === 'placeholder' ? [] : [owe('design-frame', {}, 'docs/product/FRAME.md does not say where people use the product: write its Front end: line')];
  if (fe?.state !== 'screens') return [];
  return milestones
    .filter((m) => m.fm?.id && m.fm.status === 'shaping' && !(typeof m.fm.screens === 'string' && m.fm.screens.trim().toLowerCase() === 'none'))
    .flatMap((m, i) => {
      // An id is printed only in the shape the skills accept, else in words (milestoneRef below).
      const id = milestoneId(m.fm.id) ?? 'A shaping milestone';
      const named = typeof m.fm.design === 'string' && resolveDecision(decisions, m.fm.design, { decided: true }).ok;
      const blocks = { words: `${id === 'A shaping milestone' ? 'a milestone' : id} going active`, milestone: [m.fm.id] };
      return [
        ...(m.fm.kind !== 'skeleton' && !named && !designBefore(m, milestones, ['shaping', 'active', 'closed']) ? [owe('design', { key: `design:${i}:item`, ...blocks }, `${id} has no design item before it: add one to an earlier milestone, or as its item 1`)] : []),
        ...(hasAccessibilityLine(m.md) ? [] : [owe('design', { key: `design:${i}:gate`, ...blocks }, `${id}'s Gate does not say how its screens meet WCAG 2.2 AA: write the line with what holds it, or set screens: none`)]),
      ];
    });
})();
const curAppetite = cur && parseAppetite(cur.appetite);
// What an untested value risk holds back: K1 refuses any milestone past the skeleton until it has a Result, except a
// test milestone for the risks its `tests:` line names (#477) until it closes; every other untested value risk still holds it.
const held = (m) => m.kind !== 'skeleton' && untestedValue.some((r) => m.status === 'closed' || !frees(m, r));
const pastSkeletonUnderway = ms.filter((m) => held(m) && (m.status === 'active' || m.status === 'closed'));
const blockedByRisk = ms.filter((m) => held(m) && m.status === 'shaping').map((m) => m.id);
// What an untested value risk holds back, in words: the `It blocks` words of its owed thing and of its sentence when no milestone is underway; an underway one is said in the sentence alone.
const riskBlockedWords = pastSkeletonUnderway.length
  ? RED_RESULT
  : `${blockedByRisk.length ? `${idList(ms.filter((m) => blockedByRisk.includes(m.id)), MID, 'a milestone')} activation` : 'every milestone past the skeleton'}`;
const riskBlocks = pastSkeletonUnderway.length
  ? `${idList(pastSkeletonUnderway, MID, 'a milestone')} underway with it untested — pnpm meta is red until it has a Result`
  : `blocks ${riskBlockedWords}`;
// A milestone id is printed only in the shape the skills accept; any other is said in words.
const milestoneRef = (m, fallback) => (MID.test(String(m.id)) ? m.id : fallback);
// Said beside the risk-test thing when a milestone past the skeleton is underway with a risk untested: which one, and the way out
// (D-047). Its `It blocks` words are riskBlockedWords, which the form adds; a milestone id is printed only in the shape the skills accept.
// A test milestone frees only itself (#529): an active one can take the risk, and no test milestone frees the others.
const testers = pastSkeletonUnderway.filter((m) => m.status === 'active' && m.kind === 'test');
const others = pastSkeletonUnderway.filter((m) => !testers.includes(m));
const onlyItself = others.length ? ` A \`kind: test\` milestone frees only itself, so running the test in one does not free ${idList(others, MID, 'a milestone')} (D-047).` : '';
const canTake = testers.length ? ` The owner can name the untested risk on the tests: and Starts: lines of ${idList(testers, MID, 'the test milestone')} (D-047), which frees no other milestone.` : '';
const riskUnderway = pastSkeletonUnderway.length
  ? ` ${idList(pastSkeletonUnderway, MID, 'A milestone')} ${pastSkeletonUnderway.length > 1 ? 'are' : 'is'} underway with it untested, so the checks stay red until it has a result.${canTake}${onlyItself}`
  : '';
// An existential risk (any category, so K1's value gate may not cover it) whose test the PRD schedules after the first
// milestone past the skeleton starts, or at no milestone at all. The reader is lib/first-bet.mjs, which K1 fails one from
// once that milestone is active; building ahead of the risk on purpose is a recorded decision.
const prdDeadlines = readDeadlines(prd);
const existential = existentialRisks({ risks, deadlines: prdDeadlines, fms: milestones.filter((m) => m.fm).map((m) => m.fm), frees }).map(({ risk: r, deadline: d, firstBet, past }) => {
  const when = !prdDeadlines ? 'nothing in the PRD schedules its test (no Resolves by column)' : !d ? 'has no row in the PRD risk table' : d.before ? `resolves ${quoted(d.cell) || 'in a cell that cannot be shown'}, after ${firstBet ?? 'a milestone past the skeleton'} starts` : `resolves ${quoted(d.cell || 'blank')}, which names no milestone`;
  const id = RID.test(String(r.id)) ? r.id : null;
  // Once the bet is underway, no schedule clears it: only a Result does, the owner's decision to build ahead included.
  const fix = past ? 'record its test\'s result, or' : `schedule its test before ${firstBet}, or`;
  return owe('existential', { key: `existential:${id ?? 'unusual'}`, ...(past ? { words: RED } : { words: `the first bet (${firstBet}) going active`, milestone: [firstBet] }) }, `Existential risk: ${id ?? 'A risk with an unusual id'} is existential and untested, and ${when}: ${fix} record a decision in decisions.md to build ahead (cost if wrong, and what reopens it) and put its id in ${id ? `${id}'s` : 'its'} Result`);
});

// A high-severity finding with no tracker, and the active or closed milestone its Blocks cell names. A cell that
// names no milestone adds nothing.
// At most this many lines in all: a long register, or many reviews, must not fill the session's context. The
// findings that matter most come first: the ones that block an active or closed milestone, then S0, then S1; what
// is left out is counted, with how many of it are S0 or block a milestone.
const REGISTER_LINES = 20;
const registerLines = [];
let registerKey = 0;
let registerLeft = REGISTER_LINES;
let registerUnlisted = 0;
let registerHot = 0;
// `f` carries the thing's facts: the review's file, and the milestone a finding blocks when it is active.
const say = (line, f) => (registerLeft > 0 ? (registerLeft--, registerLines.push(owe('register', { key: `register:${registerKey++}`, ...f }, line))) : registerUnlisted++);
const ended = ms.map((m) => ({ id: milestoneId(m.id), status: m.status }));
const waitsFor = (row) => milestonesNamed(row.blocks).map(milestoneId).filter((id) => ended.some((m) => m.id === id && m.status === 'shaping'));
// A register nothing can read: R1 does not fail on it (D-065). A finding whose severity reads none of S0 to S3 counts as
// severe, so R1 fails on it as on an S1 (lib/register.mjs).
const NO_CHECK = { rank: 5, words: 'nothing status tracks' };
for (const r of registers) {
  const of = { files: [`docs/reviews/${r.file}`] };
  if (r.state === 'unparsed') say(`Review register in ${named(r.file)} cannot be read — it has no ID and Sev columns`, { ...of, ...NO_CHECK });
  if (r.state !== 'ok') continue;
  if (r.skipped) say(`Review register in ${named(r.file)} has ${r.skipped} finding(s) whose severity reads none of S0 to S3 — each counts as severe until it is written as S0, S1, S2 or S3`, { ...of, ...(r.rows.some((f) => !f.sev && !f.tracked) ? {} : NO_CHECK) });
  // The findings R1 fails on, with what holds each (lib/register.mjs). A register with no Tracker column is one line.
  const severe = untrackedSevere(r, ended);
  if (!r.hasTracker) {
    say(`Review register in ${named(r.file)} has no Tracker column — none of its findings counts as tracked; add the column (docs/reviews/TEMPLATE.md)`, { ...of, ...(!severe.length ? NO_CHECK : severe.some((x) => x.past) ? { words: RED } : {}) });
    continue;
  }
  const untracked = severe
    .map(({ row, held, past }) => ({ f: row, past, active: held.filter((m) => m.status === 'active').map((m) => m.id), held: held.map((m) => `${m.id} (${m.status})`), waits: waitsFor(row) }))
    .sort((x, y) => (y.held.length > 0) - (x.held.length > 0) || (x.f.sev ?? 'S1').localeCompare(y.f.sev ?? 'S1'));
  const shown = untracked.slice(0, Math.max(registerLeft, 0));
  for (const { f, held, active: now, past, waits } of shown) {
    const blocks = now.length ? { rank: 1, words: `${now.join(', ')} closing`, milestone: milestonesNamed(f.blocks) } : past ? { words: RED } : waits.length ? { words: `${waits.join(', ')} closing`, milestone: waits } : {};
    say(`Review finding "${excerpt(f.id)}" (${f.sev ?? 'severity unread'}) in ${named(r.file)} has no tracker${held.length ? `; blocks ${held.join(', ')}` : ''}`, { ...of, ...blocks });
  }
  const rest = untracked.slice(shown.length);
  if (rest.length) {
    const hot = rest.filter(({ f, held }) => f.sev === 'S0' || held.length).length;
    registerUnlisted += rest.length;
    registerHot += hot;
  }
}
if (registerUnlisted) registerLines.push(owe('register', { key: 'register:more', files: [] }, `Review registers: ${registerUnlisted} more line(s) not listed${registerHot ? `, ${registerHot} of them S0 or blocking a milestone` : ''} — fix the ones above first`));
// Per severity, how many findings of the register have a tracker and how many do not.
const registerStanding = (r) => {
  const sevs = ['S0', 'S1', 'S2', 'S3'].filter((s) => r.rows.some((f) => f.sev === s));
  return `${named(r.file)}: ${sevs.map((s) => `${s} ${r.rows.filter((f) => f.sev === s && f.tracked).length} with a tracker, ${r.rows.filter((f) => f.sev === s && !f.tracked).length} without`).join(' · ')}`;
};

// The files are docFiles()'s, read by lib/open-questions.mjs, which K1 fails the late ones from.
// Open questions, with the question itself: a count tells nobody what to answer. Parked ones
// (assumption + cost + tracker) are listed apart — they are decided-enough to build on.
// Marker text, quoted through excerpt(); empty when nothing printable is left.
const open_ = [];
const parked_ = [];
// What an open question in a file holds back, by file (F-17 §2): the frame or the PRD's approval, a feature's review, its
// milestone, else the checks; and the checks alone once K1 fails on it (lib/open-questions.mjs).
const dueOf = questionDeadlines(root, milestones);
const questionBlocks = (rel) => {
  if (rel === 'docs/product/FRAME.md') return { words: 'the frame being done' };
  if (rel === 'docs/PRD.md') return { words: "the PRD's approval" };
  const { by, id, past } = dueOf(rel);
  if (past) return { words: RED };
  if (by === 'never') return { rank: 5, words: 'nothing status tracks' };
  if (by === 'underway') return id ? { words: `${id} going active`, milestone: [id] } : { words: 'a milestone going active' };
  return rel.startsWith('docs/features/') ? { rank: 3, words: "the feature's review" } : {};
};
for (const { path: raw_, lines } of readDocs(root)) {
  const rel_ = named(raw_);
  const blocks = questionBlocks(raw_);
  for (const { line, body } of openQuestions(lines)) open_.push(owe('open-question', { key: `open-question:${raw_}:${line}`, files: [raw_], ...blocks }, `Open question: ${rel_}:${line} — ${quoted(body) || 'no question written'}`));
  lines.forEach((line, i) => {
    for (const [, body] of line.matchAll(/\[PARKED:([^\]]*)\]/g)) {
      const found = body.match(TRACKER)?.[0];
      // The tracker is what it waits on, in the line's last sentence; nothing is to do until it moves.
      parked_.push(owe('parked', { key: `parked:${raw_}:${i + 1}`, waits: found ? trackerRef(found) : 'a tracker nobody has named' }, `Parked: ${rel_}:${i + 1} — ${quoted(body.split('·')[0]) || 'no text'} — nothing to do now.`));
    }
  });
}

// Checks the active milestone's items still owe (F-09): moved to after merge and not recorded, failed with no bug
// named, or written in a way nothing can read. These lines enter every session through the hook, and a milestone
// doc is text a pull request can carry, so they print no project text from a check line: only the item's number,
// its issue's number, a count, a date that is a calendar day, an environment from the fixed list, and the file to
// open. Each kind prints its instruction once, then one short line per item (#537).
const CHECK_ENVS = ['staging', 'production'];
const checkRows = { owed: [], failed: [], unreadable: [] };
const checkShort = new Map();
const CHECK_DOES = {
  'owed-check': 'Run the owed check and comment its result on its issue',
  'failed-check': 'Fix the failed check and run it again, or file the bug and name it on its Ran line',
  'unreadable-check': 'Write the unreadable check line as Owed: or Ran:',
};
// The label normalises the number and drops the issue of an item in another repository, so two items can print alike; each of them
// says which of the same label it is, by count only (never project text).
const curContents = cur ? contents(cur.md) : [];
const checkItems = curContents.map((item) => ({ item, owes: owing(item) })).filter((c) => c.owes.length);
// The item issues of this repository with a check line not passed: an owed, failed or unreadable one.
const owingIssues = new Set(checkItems.map((c) => marker(c.item.text)).filter((m) => m && !m.repo).map((m) => m.issue));
// The GitHub read (F-17 §5, D-050): once, on --hook and --online, for the plan only; never under CI, a fixed test clock or
// the turn-end refresh. Its model holds numbers, validated ids and paths, and nothing it holds is printed but those.
const ghWhen = shouldRead(args);
const curItems = readableItems(curContents);
const gh = piped ?? (ghWhen.read && cur ? readOnline(root, curItems.map(({ m }) => m.issue)) : ghWhen.read ? readOnline(root, []) : { state: 'offline' });
const online = gh.state === 'read'
  ? fromGitHub(gh.data, {
    cur: cur && MID.test(String(cur.id)) ? { id: cur.id } : null,
    itemOf: new Map(curItems.map(({ i, m }) => [m.issue, itemNumber(i) ?? 'number unreadable'])),
    owes: owingIssues,
    // Live items whose issue is in another repository (#787): never read, and each holds the close row.
    away: curContents.filter((i) => !i.text.trim().startsWith('<') && marker(i.text)?.repo).map((i) => itemNumber(i) ?? 'number unreadable'),
    local: localBranches(root),
    holds: (name, n) => holdsClaim(root, name, n),
  })
  : null;
// An item whose issue is in another repository prints a fixed token, never a bare #n that reads as this one's.
const checkLabel = (item) => {
  const m = marker(item.text);
  return `${m?.issue === undefined ? '' : m.repo ? 'other repo · ' : `#${m.issue} · `}item ${itemNumber(item) ?? 'number unreadable'}`;
};
const checkSame = new Map();
for (const { item } of checkItems) checkSame.set(checkLabel(item), (checkSame.get(checkLabel(item)) ?? 0) + 1);
const checkSeen = new Map();
for (const { item, owes } of checkItems) {
  const issue = marker(item.text)?.issue;
  const label = checkLabel(item);
  checkSeen.set(label, (checkSeen.get(label) ?? 0) + 1);
  const at = checkSame.get(label) > 1 ? `${label} (${checkSeen.get(label)} of ${checkSame.get(label)})` : label;
  const [owed, failed, unreadable] = ['owed', 'ran', 'unreadable'].map((k) => owes.filter((c) => c.kind === k));
  const envs = (cs) => CHECK_ENVS.filter((e) => cs.some((c) => c.env === e));
  const row = (kind, cs, what) => {
    // Every check in `cs` has the same optional parts (#706), each a validated number or a fixed word.
    const { after, by, record } = cs[0] ?? {};
    // A part's issue is in the item's repository, so another repository's never prints as a bare #n.
    const elsewhere = marker(item.text)?.repo ? ' in the other repository' : '';
    const on = record ? `#${record}${elsewhere}` : '';
    const does = on ? CHECK_DOES[kind].replace('on its issue', `on ${on}`) : CHECK_DOES[kind];
    const base = `${kind}:${issue ?? 'none'}:${itemNumber(item) ?? 'unreadable'}`;
    const key = checkShort.has(base) ? `${base}:${checkShort.size}` : base;
    const short = [at, what, ...envs(cs), ...(on ? [`result on ${on}`] : [])].join(' · ');
    // Under its header a row is short; beside the main step it stands alone, so it says what to do (checkRows below).
    checkShort.set(key, short);
    // An owed check in staging or production is the owner's to run; any other environment stays you or an agent (#682).
    const who = by || (kind === 'owed-check' && envs(cs).length) ? 'you' : undefined;
    // With no wait of its own, an owed row waits on what its item's issue is blocked by: unknown when GitHub was not read (#706).
    const blockedBy = kind !== 'owed-check' || issue === undefined ? null : itemWaits(gh, issue, Boolean(elsewhere));
    const waits = after !== undefined ? { waits: after === 'deploy' ? 'a deploy' : `#${after}${elsewhere}` } : blockedBy ? { waits: blockedBy } : {};
    return owe(kind, { key, who, ...waits, files: [`docs/milestones/${cur.file}`] }, `${does}: ${short}.`);
  };
  // One row per set of parts, so a row never says a wait, a person or an issue that only some of its checks have.
  const byParts = (cs) => [...Map.groupBy(cs, (c) => `${c.after ?? ''} ${c.by ?? ''} ${c.record ?? ''}`).values()];
  for (const cs of byParts(owed)) checkRows.owed.push(row('owed-check', cs, `${cs.length} owed`));
  for (const cs of byParts(failed)) checkRows.failed.push(row('failed-check', cs, `${cs.length} failed (${[...new Set(cs.map((c) => c.date))].sort().reverse().slice(0, 2).join(', ')})`));
  if (unreadable.length) checkRows.unreadable.push(row('unreadable-check', [], `${unreadable.length} unreadable`));
}
const checkFile = cur ? `docs/milestones/${named(cur.file)}` : '';
const recordsElsewhere = checkItems.some((c) => c.owes.some((o) => o.record));
const checkHeads = {
  owed: `Owed checks (${checkFile}): run each, comment the result on its issue${recordsElsewhere ? ', or the one its row names' : ''}, then change Owed to Ran with that comment's link. An item's issue stays open until then; reopen it if it was closed.`,
  failed: `Failed checks (${checkFile}): fix and run each again, file the bug and name it on the Ran line, or, when the owner accepts the result, remove its line in a pull request that records that decision.`,
  unreadable: `Unreadable check lines (${checkFile}): each counts as owed. Write it as Owed: or Ran:.`,
};
const owed_ = [...checkRows.owed, ...checkRows.failed, ...checkRows.unreadable];
// The header that stands over a kind's rows in Needs attention, printed once before the first of them.
const checkHead = { 'owed-check': checkHeads.owed, 'failed-check': checkHeads.failed, 'unreadable-check': checkHeads.unreadable };

const anchor = (read('process/anchor') ?? '').trim();
const lessonsDir = join(root, 'process', 'lessons');
// The lessons whose fixed review date is slipway's in this project (#555, D-052), read through lessons.mjs, the reader L1
// uses, never a second list: L1 leaves their dates to slipway, so status asks the project for no review of one, and once
// the date has passed, says a sync brings the reviewed copy. A .slipway file that is a link or not a regular file, or a
// lessons folder that is not plain, gives slipway no lesson, and each date prints as before: a line here follows no link.
const slipways = plainFolder('process/lessons') && [MANIFEST, OVERRIDES].every((p) => [null, MISSING].includes(notPlainFile(root, p))) ? slipwayLessons(root) : new Set();
const lessonFiles = plainFolder('process/lessons')
  ? readdirSync(lessonsDir).sort().filter((f) => /^P?L-.*\.md$/.test(f) && notPlainFile(root, `process/lessons/${f}`) === null).map((f) => ({ f, fm: frontmatter(readFileSync(join(lessonsDir, f), 'utf8')) }))
  : null;
// The project's answers to +<N>d reviews (#554), through the reader and the rules L1 uses: a +<N>d clock counts from the
// latest review day. A file that is a link or not a regular file, or that cannot be read, answers nothing and says so.
const answers = [null, MISSING].includes(notPlainFile(root, REVIEWS)) ? readLessonReviews(root) : { exists: true, reviews: [], error: 'not a regular file' };
// Only the line number of the reader's error: its text quotes the project's line, which no quotes here could hold.
const unreadableAt = (error) => { const n = String(error).match(/^line (\d{1,6}):/)?.[1]; return n ? ` at line ${n}` : ''; };
const lessonIds = new Map((lessonFiles ?? []).filter(({ fm }) => asText(fm?.id)).map(({ fm }) => [asText(fm.id), asText(fm?.enforcement?.['review-by'])]).reverse());
const slipwaysIds = new Set((lessonFiles ?? []).filter(({ f, fm }) => slipwaysDate(slipways, f, asText(fm?.id) ?? '', asText(fm?.enforcement?.['review-by']) ?? '')).map(({ fm }) => asText(fm.id)));
const reviewed = latestReviews(answers.reviews, lessonIds, today, slipwaysIds);
// The reviews L1 will hold a pull request to (#741): from its date a prose or declined lesson turns every pull request red, so
// status lists it LESSON_LEAD days ahead and Next names it LESSON_NEXT days ahead. slipway's seed lessons fall due in batches
// 30 days apart, so a longer lead would list a second batch before the first is due. L1 reads no date for
// any other status, so its line makes no such claim.
const LESSON_LEAD = 30;
const LESSON_NEXT = 7;
const DATED = ['prose', 'declined'];
const lessonsDue = [];
const dueSoon = lessonFiles
  ? [
    ...(answers.error ? [owe('lesson', { key: 'lesson:reviews', rank: 5, words: 'nothing status tracks', files: [REVIEWS] }, `${REVIEWS} cannot be read${unreadableAt(answers.error)}, so no review in it counts: pnpm meta's L1 names the problem.`)] : []),
    ...lessonFiles.flatMap(({ f, fm }) => {
      const rb = asText(fm?.enforcement?.['review-by']);
      if (!rb) return [];
      const id = asText(fm.id) ?? '';
      const file = [`process/lessons/${f}`];
      if (slipwaysDate(slipways, f, id, rb)) return rb <= today ? [owe('lesson', { key: `lesson:${f}`, rank: 5, words: 'nothing status tracks', files: file }, `slipway's ${LESSON_ID.test(id) ? id : `lesson in process/lessons/${named(f)}`} passed its review date; a sync brings the reviewed one.`)] : [];
      // L1's date, from lib/lessons.mjs: a +<N>d clock counts from the latest review, else from the anchor. An anchor that
      // is not a date, or a day count that runs past any date, leaves no date to compare, and never throws.
      const due = dueDate(rb, anchor || null, reviewed.get(id) ?? null);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || !(days(today, due) <= LESSON_LEAD)) return []; // a day that is not real compares as neither
      if (!DATED.includes(asText(fm.enforcement.status))) return [owe('lesson', { key: `lesson:${f}`, date: due, files: file }, `Review the lesson ${LESSON_ID.test(id) ? `(${id})` : `in process/lessons/${named(f)}`} by ${due}.`)];
      lessonsDue.push({ f, id, due, relative: RELATIVE.test(rb) });
      return [];
    }),
  ]
  : [];
lessonsDue.sort((a, b) => a.due.localeCompare(b.due) || a.f.localeCompare(b.f));
// Where a review is answered, as L1 takes it: a +<N>d date in the project's own file, a fixed date in the lesson. Slipway's own
// copy of that file stays empty, so there every answer is in the lesson.
const answerIn = (list) => (list.every((l) => !l.relative) || isTemplate(root)
  ? `The answer${list.length === 1 ? ' goes in the' : 's go in each'} lesson's own file, as a new date with the reason.`
  : `The answer${list.length === 1 ? ' goes' : 's go'} in ${REVIEWS}${list.every((l) => l.relative) ? '' : ', or in the lesson when its date is fixed'}.`);
// L1 fails on the date itself, so the line says before it, and what happens from it. A list that mixes late reviews with later ones says how many are late.
const lessonDeadline = (list) => (list[0].due <= today
  ? { by: list.at(-1).due <= today ? '' : `, ${list.filter((l) => l.due <= today).length} past due`, then: `${list.length === 1 ? 'It' : 'The earliest'} was due ${list[0].due}, so every pull request fails \`pnpm meta\`.` }
  : { by: ` before ${list[0].due}`, then: 'From that date every pull request fails `pnpm meta`.' });
// The Next line while a review is that close: it holds up every pull request. Null when none is. Step 0 keeps the line all the
// same (reviewsFirst below): /bootstrap starts only when Next says to run it.
const lessonsNext = () => {
  const near = lessonsDue.filter((l) => days(today, l.due) <= LESSON_NEXT);
  if (!near.length) return null;
  const { by, then } = lessonDeadline(near);
  return `Answer ${near.length} lesson review${near.length === 1 ? '' : 's'}${by} (${idList(near, LESSON_ID, 'named below')}). ${then} ${answerIn(near)} You, not an agent.`;
};
// The files a review is answered in: what the owner writes while the reviews lead.
const reviewFiles = [REVIEWS, ...lessonsDue.map(({ f }) => `process/lessons/${f}`)];
if (lessonsDue.length) {
  const { by, then } = lessonDeadline(lessonsDue);
  const which = lessonsDue.map(({ f, id }) => (LESSON_ID.test(id) ? id : `process/lessons/${named(f)}`)).join(', ');
  dueSoon.push(owe('lesson', { key: 'lesson:due', date: lessonsDue[0].due, words: lessonsDue.length === 1 ? 'its date' : 'their dates', files: reviewFiles },
    `Answer ${lessonsDue.length} lesson review${lessonsDue.length === 1 ? '' : 's'}${by}${lessonsDue.length > 1 && lessonsDue[0].due > today ? ', the earliest date' : ''} (${which}). ${then} A review says whether the lesson still holds. ${answerIn(lessonsDue)}`));
}

// Step 0 while there is no app, or while rows are unfilled and no milestone is underway yet. A running project
// synced onto rows it never had is not sent back to bootstrap: the rows go under Needs attention instead.
const step0 = packages === 0 || (!bootstrapped && !ms.some((m) => m.status === 'active' || m.status === 'closed'));

// ---- the next step on the slipway path
// Each Next line is two to four sentences: the action, the reason, and who does it and how long (process/writing.md; S1 holds
// the form). The who and the time are read from the step list, never spelled here. Project text (a risk's assumption, a
// Contents item) is quoted through excerpt(); an id is printed only where it is read from a file the checks already validate.
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// The first untested value risk, named for the person who tests it, and how many more wait behind it.
// A risk's id is read from the frame's ID column, which no check shapes: it is printed only as RISK-n, else as words.
const riskRef = (r) => (RID.test(String(r.id)) ? r.id : 'a risk with an unusual id');
const firstRisk = () => {
  const r = untestedValue[0];
  const more = untestedValue.length - 1;
  const quote = quoted(r.assumption, 30);
  const named = quote ? `${riskRef(r)}, ${quote}` : riskRef(r);
  return { r, text: more ? `${named}${quote ? ',' : ''} and ${more} more` : named };
};
// Set when the Next line names the risk, so Needs attention says how to build ahead of it.
let riskNamed = null;
// The walking skeleton still shaping, and the files activating it writes: its milestone file, each workspace package
// folder, and the root manifest and lockfile (F-17 §2).
const skeletonShaping = ms.find((m) => m.kind === 'skeleton' && m.status === 'shaping');
const skeletonFiles = skeletonShaping ? [`docs/milestones/${skeletonShaping.file}`, ...packageDirs.map((d) => `${d}/**`), 'package.json', 'pnpm-lock.yaml'] : null;
// The main step as the planner reads it (F-17 §4): the Next line, who does it (the step list's word, `you`, `you or an agent`, or `nobody`), and the files
// it writes (null when unknown); `kind: 'shape'` marks the step that shapes a Contents item.
const main = (text, who, files, extra = {}) => ({ text, who, files, ...extra });
const CLOSING_FILES = ['docs/**', 'decisions.md', 'process/lessons/**', 'docs/features/**', 'dev/features/**'];
const testTheRisk = () => {
  const { r, text } = firstRisk();
  riskNamed = riskRef(r);
  return main(r.tracker
    ? `Finish testing ${text}. Its test is already scheduled. Nothing past the skeleton can start until every value risk has a result in docs/product/evidence/. ${whoLine(2)}`
    : `Test ${text} with real people. Nothing past the skeleton can start until every value risk has a result in docs/product/evidence/. An agent prepares the materials. ${whoLine(2)}`, STEPS[2].who, ['docs/product/evidence/**', 'docs/product/FRAME.md']);
};
// The first Contents item of the active milestone no issue has started and that was not moved to another milestone, when the milestone has a numbered id: the item the
// Next line offers to shape, and the one the planner may offer beside another main step.
let shapeItem = null;
function next() {
  if (step0) {
    return main(placeholders.length
      ? `Run /bootstrap. It fills the ${plural(placeholders.length, 'setting', 'settings')} AGENT.md still needs (${placeholders.join(', ')})${packages === 0 ? ' and sets up the app' : ''}. ${whoLine(0)}`
      : `Run /bootstrap. There is no app yet, so it scaffolds one and opens the first PR. ${whoLine(0)}`, STEPS[0].who, ['**']);
  }
  if (frame !== 'framed') return main(`Run /kickoff to finish docs/product/FRAME.md. Its open questions need an answer or a parked assumption before the frame is done. ${whoLine(1)}`, STEPS[1].who, ['docs/**', 'decisions.md']);
  if (!ms.some((m) => m.status !== 'shaping') && untestedValue.length) return testTheRisk();
  if (prdStatus === 'draft' && !cur && !ms.some((m) => m.status === 'closed')) {
    return main(prdReviews.length
      ? `Resolve the review's findings in docs/PRD.md, then set Status: approved. PRD ${prdAt('', '')} has its review, and a milestone can go active once the PRD is approved. ${whoLine(3)}`
      : `Finish /kickoff, then run /review-doc docs/PRD.md in a new session. The PRD needs a review before it is approved, or the checks go red. ${whoLine(3)}`, STEPS[3].who, ['docs/PRD.md', 'docs/reviews/**']);
  }
  if (active.length > 1) return main(`Set every milestone but one to shaping or closed. ${idList(active, MID, 'Several milestones')} are all active, and the checks stay red until one is. You.`, 'you', ['docs/milestones/**']);
  if (cur && curAppetite && curAppetite.end < today && !cur.extended) {
    return main(`Close ${milestoneRef(cur, 'the active milestone')} with /close-milestone, kill it, or record an extension. Its appetite ended ${curAppetite.end}. You.`, 'you', CLOSING_FILES);
  }
  if (cur) {
    const stepN = cur.kind === 'skeleton' ? 4 : 5;
    // The command is built from the id and the item's number, never from its text, and only for an id the
    // skill accepts (process/intake.md → Milestone item): this line enters every session through the hook.
    const items = curContents.filter((i) => !i.text.trim().startsWith('<'));
    if (items.length && MID.test(String(cur.id))) {
      // Online, a ready issue that shares no file with work in progress comes first (F-17 §4).
      const item = items.find((i) => !started(i.text) && !moved(i.text));
      // Shaping is offered beside an online pick while the owner is free (§3).
      if (online?.pick) {
        if (item && itemNumber(item) !== null) shapeItem = { id: cur.id, n: itemNumber(item) };
        return main(`Start #${online.pick} in a fresh session with /work-ticket ${online.pick}. It is ready, and it shares no file with work in progress. ${whoLine(5)}`, STEPS[5].who, online.pickFiles, { issue: online.pick });
      }
      if (item && itemNumber(item) === null) return main(`Pick the next slice from ${cur.id}'s Contents. Its next item's number is too long to read. ${whoLine(stepN)}`, STEPS[stepN].who, null);
      if (!item) {
        // Every started item owes only `Owed:` lines, or has nothing left: the checks are what is left, so Next names them (#682).
        // An item with no check line may still be open, and a check line under a moved or placeholder item is unreadable: both keep the old line.
        // Online, an item issue left open over closed sub-issues with a check still owed is named whatever the others hold (#772).
        const live = items.filter((i) => !moved(i.text));
        const owesOf = new Map(checkItems.map((c) => [c.item, c.owes]));
        const left = live.map((i) => owesOf.get(i) ?? (i.checks?.length ? [] : null));
        const liveSet = new Set(live);
        const openOwed = live.some((i) => { const m = marker(i.text); return m && !m.repo && online?.openItems.includes(m.issue) && owesOf.get(i)?.some((c) => c.kind === 'owed'); });
        const stray = curContents.some((i) => !liveSet.has(i) && i.checks?.length);
        if (!stray && left.every((o) => (o === null ? openOwed : o.every((c) => c.kind === 'owed'))) && left.some((o) => o?.length)) {
          const count = left.reduce((n, o) => n + (o?.length ?? 0), 0);
          const envs = CHECK_ENVS.filter((e) => left.some((o) => o?.some((c) => c.env === e)));
          const at = live.filter((_, k) => left[k]?.length).map((i) => { const m = marker(i.text); return m && !m.repo ? `#${m.issue}` : `item ${itemNumber(i) ?? 'number unreadable'}`; });
          const named = `${at.slice(0, 3).join(', ')}${at.length > 3 ? `, and ${at.length - 3} more` : ''}${envs.length ? ` (${envs.join(', ')})` : ''}.`;
          const all = left.flatMap((o) => o ?? []);
          const who = envs.length || all.some((c) => c.by) ? 'you' : 'you or an agent';
          const over = all.some((c) => c.after !== undefined) ? ' and its wait is over' : '';
          const where = all.some((c) => c.record) ? 'where its row says' : 'on its issue';
          return main(`Run the ${plural(count, 'owed check', 'owed checks')} on ${named} Run each once its code has merged${over}, comment the result ${where}, and change Owed to Ran. Then run /close-milestone once its gate is green. ${who[0].toUpperCase()}${who.slice(1)}.`, who, [`docs/milestones/${cur.file}`]);
        }
        // Closing that issue is what is left (#772). Never offered while any open item issue has a check not passed, since
        // an owed one keeps its issue open.
        const close = online && !online.openItems.some((n) => owingIssues.has(n))
          ? live.map((i) => marker(i.text)).find((m) => m && !m.repo && online.closable.includes(m.issue))
          : null;
        if (close) return main(`Close #${close.issue}, or file what is left on it as a sub-issue. Every sub-issue of it is closed. You.`, 'you', []);
      }
      // An item whose issue is in another repository is never read, so it holds this row as a sub-issue there does (#772).
      if (!item && online?.allDone && !items.some((i) => marker(i.text)?.repo)) return main(`Run /close-milestone for ${cur.id}. Every issue of it is closed. ${whoLine(6)}`, STEPS[6].who, CLOSING_FILES);
      // No issue of it ready: what holds them comes first, whatever else is open (the owner, 2026-12-14: "Clear row").
      if (!item && online && !online.anyReady) return main(`Clear what holds ${cur.id}'s open issues. None is ready, and the lines below say what each waits on. ${whoLine(5)}`, STEPS[5].who, []);
      if (!item && online?.wip.length) {
        const w = online.wip;
        const files = online.inProgress.map((x) => x.files);
        return main(`Finish the open work on ${cur.id} (${w.slice(0, 2).map((n) => `#${n}`).join(', ')}${w.length > 2 ? ` and ${w.length - 2} more` : ''}). No other issue of ${cur.id} can start beside it yet. ${whoLine(5)}`, STEPS[5].who, files.every(Array.isArray) ? files.flat() : null);
      }
      // Only your open pull requests are named. Other work in progress gives a Wait row with nothing for an agent to act on (the owner, 2026-12-14).
      // Wait and Clear write no file, and waiting takes none of your time, so the planner treats you as free on Wait (#771).
      if (!item && online?.inProgress.length) return main(`Wait for the open work on ${cur.id}. Every ready issue of it is claimed or shares files with work in progress. You.`, 'nobody', []);
      if (!item && online) return main(`Clear what holds ${cur.id}'s open issues. None is ready, and the lines below say what each waits on. ${whoLine(5)}`, STEPS[5].who, []);
      if (!item) return main(`Finish ${cur.id}'s open issues, then run /close-milestone once its gate is green. Status did not read GitHub, so it cannot name the next issue. ${whoLine(5)}`, STEPS[5].who, null);
      shapeItem = { id: cur.id, n: itemNumber(item) };
      return main(`Start item ${item.n} of ${cur.id} in a fresh session with /log-feature ${cur.id}#${item.n}. It reads "${excerpt(item.text)}". You and an agent, ${STEPS[5].time}.`, 'you and an agent', KINDS.shape.files, { kind: 'shape' });
    }
    return main(`Pick the next slice from ${milestoneRef(cur, 'the active milestone')}'s Contents. Then size the process it needs (process/slipway-rules.md#Lanes). ${whoLine(stepN)}`, STEPS[stepN].who, null);
  }
  const shaping = ms.filter((m) => m.status === 'shaping');
  if (skeletonShaping) return main(`Activate ${milestoneRef(skeletonShaping, 'the skeleton milestone')} with real appetite dates and status active. Then build its first slice. ${whoLine(4)}`, STEPS[4].who, skeletonFiles);
  if (untestedValue.length) return testTheRisk();
  return shaping.length
    ? main(`Activate one of ${idList(shaping, MID, 'the shaping milestones')}, or shape a new bet. Set its appetite dates when it goes active. ${whoLine(6)}`, STEPS[6].who, ['docs/milestones/**'])
    : main(`Shape the next bet from docs/product/metrics.md. No milestone is active or shaped. ${whoLine(7)}`, STEPS[7].who, ['docs/milestones/**', 'docs/product/metrics.md']);
}

// ---- render
const mainStep = next();
const reviewsFirst = step0 ? null : lessonsNext();
// Work that is not the Next line but is not waiting on it either: status asks the planner (lib/plan.mjs, F-17 §3) which owed
// things can run beside the main step without colliding, and prints the rest under Needs attention.
const risksOwed = [];
if (cur && untestedValue.length) risksOwed.push(owe('risk-test', { words: riskBlockedWords, ...(pastSkeletonUnderway.length ? {} : { milestone: blockedByRisk }) }, `Test the untested value risks (${idList(untestedValue, RID, 'the risks')}).${riskUnderway}`));
const skeletonOwed = [];
if (frame === 'framed' && !cur && skeletonShaping && untestedValue.length) {
  const first = untracked.length ? ` Then name where ${idList(untracked, RID, 'each risk')} is being tested, in the Tracker column of docs/product/FRAME.md.` : '';
  skeletonOwed.push(owe('skeleton', { key: `skeleton:${skeletonShaping.file}`, files: skeletonFiles }, `Activate the walking skeleton (${milestoneRef(skeletonShaping, 'the skeleton milestone')}) and build it in parallel. An untested value risk does not block it.${first}`));
}

// Every owed thing, in the order status prints the kinds (§2); the plan takes some beside the main step and leaves the rest.
const owed = [
  ...(prd && !prdReviews.length && (owedAgain.has('docs/PRD.md') || frame === 'framed' || prdStatus !== 'draft') ? [owe('prd-review', {}, owedAgain.has('docs/PRD.md') ? againText('docs/PRD.md') : `Run /review-doc docs/PRD.md in a fresh session. PRD ${prdAt('', '')} has no adversarial review, and it needs one before it leaves draft.`)] : []),
  // While no milestone is active or closed the step 3 line is the Next line (next() above); with one, the approval is still owed.
  ...(prdStatus === 'draft' && prdReviews.length && (cur || ms.some((m) => m.status === 'closed')) ? [owe('prd-approve', {}, `Resolve the review's findings in docs/PRD.md, then set Status: approved. PRD ${prdAt('', '')} is reviewed (${prdReviews.map(named).join(', ')}) and still a draft.`)] : []),
  ...(!bootstrapped && !step0 ? [owe('agent-rows', milestones.some((m) => m.fm?.status === 'active' || m.fm?.status === 'closed') ? { words: RED } : {}, `Fill each unfilled AGENT.md row: ${placeholders.join(', ')}. The skills read them${placeholders.includes('Timezone') ? ', and Timezone also sets when a deadline day ends' : ''}.`)] : []),
  ...risksOwed,
  ...(riskNamed ? [owe('build-ahead', {}, `To build ahead of the risk (${riskNamed}), record a decision with the cost if wrong and what reopens it, and put its id in the risk's Result${pastSkeletonUnderway.length ? `.${onlyItself}` : "; or run its test in a \`kind: test\` milestone (the owner's call, D-047)."}`)] : []),
  ...((riskNamed || (cur && untestedValue.length)) && untracked.length ? [owe('risk-tracker', {}, 'File the issue that runs each untested value risk, and name it in the Tracker column of docs/product/FRAME.md.')] : []),
  ...skeletonOwed,
  ...registerLines,
  ...featureLines,
  ...designLines,
  ...oddIds,
  ...existential,
  ...openThings,
  ...owedDecisions,
  ...open_,
  ...owed_,
  ...parked_,
  ...dueSoon,
  // What the GitHub read found (§5, §6), or the one line saying it failed; an offline run adds nothing.
  ...(online ? online.things : []),
  ...(gh.state === 'unread' ? [notReadThing(gh)] : []),
];
// The owed-again items are not planned: they lead Needs attention, never beside the main step.
const keyOf = (path) => (path === 'docs/PRD.md' ? 'prd-review' : `feature-review:${path}`);
const againKeys = new Set([...owedAgain.keys()].map(keyOf));
const again = owed.filter((t) => againKeys.has(t.key));
// A thing that blocks only milestones later than near folds into one line (#612); the plan decides which.
// While lesson reviews take the Next line, the plan runs beside the step they displace, with the owner busy and the reviews' files in use (#741).
const { parallel, rest, later } = plan({ main: reviewsFirst ? { ...mainStep, who: 'you', files: mainStep.files && [...mainStep.files, ...reviewFiles] } : mainStep, owed: owed.filter((t) => !againKeys.has(t.key)), shape: shapeItem, online: Boolean(online), leaves: online?.leaves ?? [], inProgress: online?.inProgress ?? [], milestones: ms.map(({ id, status }) => ({ id, status })) });
const lead = [
  ...again.map((t) => printed({ ...t, startable: !owed.some((o) => o.key === t.waits) })),
  ...[...owedAgain.keys()].filter((path) => !again.some((t) => t.key === keyOf(path))).map((path) => `(fresh session) ${againText(path)} It blocks nothing status tracks. It waits on nothing.`),
];

const L = [];
L.push(`# STATE — generated by \`pnpm status\` on ${today}. Do not edit; regenerate.`, '');
// Lesson reviews that close take the Next line, and the step they displace is printed whole straight under it (#741).
L.push(`**Next:** ${reviewsFirst ?? mainStep.text}`, ...(reviewsFirst ? [`**Then:** ${mainStep.text}`] : []), '');
// Needs attention moves up here, ahead of In parallel, when a review is owed again.
const attentionAt = L.length;
if (parallel.length) L.push('**In parallel:**', ...parallel.map((a) => `- ${printed(a)}`), '');

L.push('## Where things stand', '');
// Every step at once: the Next line names one, but step 4 runs beside step 2 and step 7 sends the project back to 5.
const valueRisks = risks.filter((r) => r.value);
L.push(...stepLines({
  bootstrapped,
  packages,
  frame,
  frameTouched: touched('docs/product/FRAME.md'),
  valueRisks: valueRisks.length,
  settled: valueRisks.filter(settled).length,
  scheduled: valueRisks.filter((r) => !settled(r) && r.tracker).length,
  prdStatus,
  prdTouched: touched('docs/PRD.md'),
  milestones: ms,
  riskBlocks: riskBlockedWords,
}), '');
L.push(`- Bootstrap: ${bootstrapped ? 'AGENT.md filled' : 'AGENT.md has placeholders'} · ${packages} workspace package(s)`);
L.push(`- Frame: ${word(frame, ['draft', 'framed', 'missing', 'unknown'], 'in a status status cannot name')}${risks.length ? ` · risks: ${risks.map(riskState).join(', ')}${untestedValue.length ? ` · ${riskBlocks}` : ''}` : ''}`);
L.push(`- PRD: ${prdStatusShown}${prdVersion ? ` ${prdAt('', '')}` : ''} · review: ${prdReviews.length ? prdReviews.map(named).join(', ') : 'none for this version'}${ods.length ? ` · open questions: ${ods.map((o) => (OD_ID.test(o.id) ? o.id : 'one with an unusual id') + (o.blocking ? ' (BLOCKING)' : '')).join(', ')}` : ''}`);
for (const r of registers) if (r.state === 'ok' && r.hasTracker && r.rows.length && !r.prior) L.push(`- Review register: ${registerStanding(r)}`);
if (cur) {
  const c = curAppetite && appetiteClock(curAppetite, today);
  const clock = c ? `day ${c.day} of ${c.of}, last day ${c.end}${c.overrun ? ' — OVERRUN' : ''}` : 'no appetite';
  // The title is project text: quoted through excerpt(), like a Contents item.
  L.push(`- Active milestone: ${quoted(cur.title) || milestoneRef(cur, 'one with an unusual id')} (${cur.kind ? word(cur.kind, MILESTONE_KINDS, 'an unusual kind') : 'no kind'}) · ${clock}`);
} else L.push('- Active milestone: none');
L.push(githubLine(gh, ghWhen.why));
L.push('');
if (ms.length) {
  L.push('## Milestones', '', '| id | status | kind | appetite | file |', '|---|---|---|---|---|');
  for (const m of ms) {
    const a = parseAppetite(m.appetite);
    const appetite = a ? `${a.start}..${a.end}` : m.appetite ? 'unreadable' : '';
    L.push(`| ${milestoneRef(m, 'unusual')} | ${word(m.status, MILESTONE_STATUSES, 'unusual')} | ${m.kind ? word(m.kind, MILESTONE_KINDS, 'unusual') : ''} | ${appetite} | docs/milestones/${named(m.file)} |`);
  }
  L.push('');
}
// Needs attention: what the plan left, in the order status prints the kinds. A header stands over each kind of check row,
// once, and the row under it is the short one; beside the main step the row says what to do itself.
const sectionAt = L.length;
L.push('## Needs attention', '');
for (const a of lead) L.push(`- ${a}`);
const heads = new Set();
const lines = rest.flatMap((t) => {
  const head = checkHead[t.kind];
  const row = checkShort.has(t.key) ? { ...t, text: `${checkShort.get(t.key)}.` } : t;
  const first = head && !heads.has(t.kind);
  heads.add(t.kind);
  return first ? [head, printed(row)] : [printed(row)];
});
// One at a time: a list spread into one call overflows the stack when it is long enough.
// The fold line comes last and counts every folded thing, so none is dropped. Its ids are milestoneId()'s, the only ones printed.
if (later.length) {
  const ids = [...new Set(later.flatMap((t) => t.blocks.milestone))].sort(compareMilestones);
  lines.push(`${later.length} item${later.length === 1 ? '' : 's'} for ${ids.length === 1 ? 'a later milestone' : 'later milestones'} (${ids.join(', ')}).`);
}
for (const a of lines.length || lead.length ? lines : ['nothing']) L.push(`- ${a}`);
L.push('');
// Pushed one at a time, like the rows above: a section spread into one call overflows the stack.
if (lead.length) {
  const section = L.splice(sectionAt);
  for (const l of L.splice(attentionAt).reduce((all, line) => (all.push(line), all), section)) L.push(l);
}
// Every field above is shaped or quoted; each line is still escaped on its own, as a last guard, so a line break or a
// control character a value might carry is shown as \u000a and never starts a line (a forged Next:, a CI log
// command), here and in the hook's context.
const text = L.map(escapeControl).join('\n');

// The two hook modes keep STATE.md current (#374). The guard runs them only from the working tree it has cleared, so a
// session whose gate files changed never reaches this line. A folder that cannot be written does not stop the hook: it
// still hands on the state and exits 0.
// The file is written beside STATE.md and renamed over it: a link or a pipe left at that ignored path is replaced, never
// written through, and a reader never sees half a file.
// --write uses the same write, and still fails loudly where the hooks stay quiet.
const writeState = () => {
  const tmp = join(root, `.STATE.md.${process.pid}.tmp`);
  try {
    writeFileSync(tmp, text + '\n', { flag: 'wx' });
    renameSync(tmp, join(root, 'STATE.md'));
  } catch (e) {
    // An EEXIST file is not this run's to remove; a clean-up that fails changes nothing about the error.
    if (e.code !== 'EEXIST') try { rmSync(tmp, { force: true }); } catch { /* the original error is the one to report */ }
    throw e;
  }
};
const refresh = () => {
  try { writeState(); } catch { /* read-only folder, or a folder where the file goes: nothing to keep current */ }
};
if (args.includes('--hook')) {
  refresh();
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } }) + '\n');
} else if (args.includes('--refresh-run')) {
  refresh();
} else if (PLAN) {
  // What the page renders: the Next line's step, the picks beside it in order, and the leaves as the planner took them.
  const { text: step, who, issue, kind } = mainStep;
  const picks = parallel.map((t) => ({ kind: t.kind, n: t.n, line: lineOf(t) }));
  process.stdout.write(JSON.stringify({ reviews: reviewsFirst, main: { text: step, who, issue, kind }, shape: shapeItem, picks, leaves: online?.leaves ?? [] }) + '\n');
} else {
  process.stdout.write(text + '\n');
  if (args.includes('--write')) writeState();
}
