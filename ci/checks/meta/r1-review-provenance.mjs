#!/usr/bin/env node
// R1 — review provenance.
//
// Every review in docs/reviews/ records the document it read and that document's version
// line, copied verbatim. R1 checks both against the tree.
//
//   provenance/missing          no `Reviewed: <path> @ <ref>` line
//   provenance/no-version-line  no `Version line: <verbatim text>` line
//   provenance/target-missing   the reviewed path does not exist and no current review names this one, or it
//                               leaves the repository, or is not a regular file of it: a folder, a link or a
//                               path through one, .git/, or it does not exist and is not written plainly
//                               (plainlyGone), which no review retires
//   provenance/stale            the version line is not the reviewed document's `Version:` line — the
//                               document moved on, or the line was written from memory
//   review/owed                 a document with a `Version:` line that no review of it is current on: one
//                               finding ahead of its stale lines, naming the one review that clears them
//   document/version-lines     a reviewed document, or the PRD, has more than one line starting `Version:`:
//                               nothing says which is its version line, so no review of it is current
//   provenance/supersedes-invalid  a `Supersedes:` line names something other than a review of the
//                               same document, or sits in a review that quotes no whole line of it
//   provenance/review-unreadable  a file in docs/reviews/ that is a link, a folder or reached through a link: not read
//   prd/not-a-file              docs/PRD.md is a link, a folder or reached through a link: not read
//   template/provenance-lines   TEMPLATE.md lost either line (so the template cannot drift)
//   review/missing              the PRD has left draft with no review of its current version — the
//                               review was skipped, or written somewhere other than docs/reviews/
//   register/untracked          a review of the PRD's current version has an S0 or S1 finding with no tracker, and the
//                               milestone its Blocks cell names is closed; one that names no milestone that can still
//                               close, once any milestone is closed (D-065, lib/register.mjs, which status lists them
//                               from). No Tracker column tracks nothing. A register nothing can read is a status line only.
//                               A severity that reads none of S0 to S3 counts as severe. A review of an earlier PRD
//                               version written on or after D-065's day, or with no readable Review date, is read too,
//                               for the findings no current review carries (readsPrior(), notCarried()).
//
// WHY: a review written from conversation memory rather than the file cites values the
// document no longer holds, and re-raises findings that were already applied. A
// reviewer who must transcribe the version line has to open the file to do it.
//
// The document's version line is its one line that starts `Version:` (lib/review-header.mjs, shared with
// `pnpm status`). A review is current only while the line it quotes is that line: the same text written anywhere
// else in the document, inside another line or as a line of its own, keeps no review current. A document with
// more than one such line is a finding and is never passed. A document with no line that starts `Version:` has
// none to compare, and a review of it is current while the line it quotes is anywhere in the text; a version line
// written any other way is not looked for. For the PRD, a review counts as one of its current version only when it also names that version, as
// it had to before: that test is never looser than it was.
//
// The missing-review rule fires at the same moment F1's does: while the PRD is a draft it is still
// being written, and once it is not, the shape of the plan has been argued with — or it has not, and
// nothing else would say so. A review of an older version does not count: bump the PRD, review again.
//
// A stale review retires when the review that replaces it says so (D-029): a review that is itself
// current names it, `Supersedes: docs/reviews/<file>`, one line per file. Nothing
// is inferred from a second review being there, so a line written from memory is still reported beside
// an honest review. A stale review's own Supersedes: lines retire nothing, and there is no chain. The
// review that retires another quotes a whole line of the document, not a word found somewhere in it.
//
// A review whose reviewed path does not exist retires the same way (D-043): the document moved, and a current
// review, of the document at its new path, names it. R1 does not tell a move from a deletion, so the naming is
// the statement, and no test ties the naming review's document to the one that is gone. Only a path that is
// plainly not there (plainlyGone): written with letters, digits and `. _ - /` alone, with no `.` or `..` name, and
// reached through real folders. Any other path stays reported whatever names it: one that leaves the repository,
// sits in .git/, is a folder or a link, goes through a link or under a file, or is written any other way. A
// target-missing message never says to edit or delete a review.
//
// The three lines count only in the review's header: the first run of non-blank lines under its title, the
// file's first non-blank line, a `# ` heading. A line lower down, or one in the header that starts with a quote
// mark (`>`), is text the review carries, not what the review says of itself: a block quoted lower in a review
// retires nothing, and a quoted `Reviewed:` is no provenance. A review with no title has no header. A line of
// characters nobody sees is blank, and a byte-order mark before the title is not part of it. What a finding
// prints of a review's own text (the path, the version line, a Supersedes: value) is cut to BOUND characters,
// and says so when it left hidden characters out; matching always uses the whole value.
//
// A review in docs/reviews/ and docs/PRD.md are opened only when they are regular files reached through no link
// (lib/review-header.mjs), by R1 and by `pnpm status` alike. A review file gets at most MAX_SUPERSEDES findings for
// its Supersedes: lines, then one that counts the rest. A reviewed path is the PRD only when it normalises to
// docs/PRD.md.
//
// A header line over MAX_LINE characters is not read, and each pattern applied to a line of a review or of the
// reviewed document takes time linear in its length (lib/review-header.mjs), so one long line costs one pass. The
// reviewed path is opened only when it is a regular file inside the repository, reached through no link, and no
// part of it is git's own folder: a review cannot point R1 at a folder, a device or a file outside the tree.

import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { excerpt, report, UNSAFE } from '../lib/report.mjs';
import { milestoneId, readMilestones } from '../lib/milestones.mjs';
import { notCarried, readRegister, readsPrior, untrackedSevere } from '../lib/register.mjs';
import { docLines, isPrdPath, MAX_LINE, MISSING, notPlainFile, quotedVersion, readings, readPlain, reviewProvenance, versionLines } from '../lib/review-header.mjs';

const root = process.argv[2] ?? '.';
const prdPath = join(root, 'docs', 'PRD.md');
const prdWhy = notPlainFile(root, 'docs/PRD.md');
const prd = prdWhy === null ? readFileSync(prdPath, 'utf8') : null;
const prdStatus = prd ? ((prd.match(/^Status:\s*(.+)$/m) ?? [])[1]?.trim().toLowerCase() ?? 'draft') : 'draft';
const prdVersion = prd ? (prd.match(/^Version:\s*(.+)$/m) ?? [])[1]?.trim() : null;
const reviewedPrd = [];
// Reviews of the PRD at another version, read for their untracked severe findings (lib/register.mjs → readsPrior).
const priorPrd = [];
const dir = join(root, 'docs', 'reviews');
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : [];
const findings = [];
const reviews = [];
// Reviews whose reviewed path does not exist, by their own path: a current review may name one (D-043).
const gone = new Map();
// Reviewed documents with more than one `Version:` line, by normalised path, with the count: each is reported once.
const severalVersions = new Map();

const BOUND = 120;
// One review file gets at most this many Supersedes: findings; the rest are counted in one more.
const MAX_SUPERSEDES = 10;
const shown = (s) => `${excerpt(s, BOUND)}${UNSAFE.test(s) ? ' [hidden characters left out]' : ''}`;
// The one condition under which a review changes, said in each target-missing finding (process/intake.md).
const OWNER_ONLY = "a review is not edited or deleted without the owner's yes";
// Said beside a missing line: the line may be there, and too long to be read.
const unreadNote = (unread) => (unread.length
  ? ` (line ${unread.slice(0, 3).join(', ')}${unread.length > 3 ? ` and ${unread.length - 3} more` : ''} of this file is in the header and over ${MAX_LINE} characters: a header line that long is not read, so shorten it)`
  : '');

// git's own folder under the spellings a filesystem is known to take for it: letter case, characters nobody sees
// (the three UNSAFE leaves for emoji too), trailing dots and spaces, the short name. Not every spelling there is.
const hiddenAll = new RegExp(`${UNSAFE.source}|[\u200d\ufe0e\ufe0f]`, 'gv');
const gitFolder = (seg) => {
  const s = seg.replace(hiddenAll, '');
  let end = s.length;
  while (end > 0 && (s[end - 1] === '.' || s[end - 1] === ' ')) end--;
  return ['.git', 'git~1'].includes(s.slice(0, end).toLowerCase());
};
// Why R1 will not open the reviewed path, or null when it is a regular file of the repository reached through no link.
const unreadable = (rel) => {
  const norm = posix.normalize(rel);
  if (norm.startsWith('..')) return 'leaves the repository';
  if (norm.split('/').some(gitFolder)) return 'is inside .git/, which holds no document';
  return notPlainFile(root, norm);
};

// Whether a reviewed path that could not be opened is plainly not there (D-043). One rule says which paths can be:
// the path as the review wrote it, before any normalising, is names of letters, digits and `. _ -` joined by single
// slashes, and no name is `.` or `..`. So a space, a character nobody sees, a letter outside A-Z, a leading or
// trailing slash and a path that climbs are all refused by what the rule admits, not by a list of what it refuses.
// Then every folder on the way to the first missing name is a real folder: a path through a link or under a file,
// or one the filesystem refuses for any reason other than "no such entry", is not gone. Nothing retires a review
// of a path this answers no for.
const PLAIN_PATH = /^[A-Za-z0-9._\-]+(?:\/[A-Za-z0-9._\-]+)*$/;
const plainlyGone = (rel) => {
  if (!PLAIN_PATH.test(rel)) return false;
  const segs = rel.split('/');
  if (segs.some((seg) => seg === '.' || seg === '..')) return false;
  let at = root;
  for (const seg of segs) {
    at = join(at, seg);
    let st;
    try {
      st = lstatSync(at);
    } catch (e) {
      return e.code === 'ENOENT';
    }
    if (!st.isDirectory()) return false;
  }
  return false;
};

for (const f of files) {
  const rel = `docs/reviews/${f}`;
  const unplain = notPlainFile(root, rel);
  if (unplain !== null) {
    findings.push({ where: `${rel}#provenance/review-unreadable`, detail: `this review ${unplain}: R1 and \`pnpm status\` read only a regular file reached through no link, so it is not read; replace it with the review's text, or delete it` });
    continue;
  }
  const { reviewed, version, supersedes, unread, unreadSupersedes } = reviewProvenance(readFileSync(join(dir, f), 'utf8'));

  if (f === 'TEMPLATE.md') {
    if (!reviewed || !version) {
      findings.push({ where: `${rel}#template/provenance-lines`, detail: `the review template must carry \`Reviewed:\` and \`Version line:\` in its header, the lines under its title${unreadNote(unread)}` });
    }
    continue;
  }
  if (!reviewed) findings.push({ where: `${rel}#provenance/missing`, detail: `no \`Reviewed: <path> @ <ref>\` line: add one in the header (the lines under the title, before the first blank line, not quoted), naming the file read and the commit it was read at${unreadNote(unread)}` });
  if (!version) findings.push({ where: `${rel}#provenance/no-version-line`, detail: `no \`Version line: <verbatim text>\` line: add one in the header, copying the reviewed document's Version line as it is${unreadNote(unread)}` });
  // A Supersedes: line too long to be read retires nothing, and says so as an unreadable name always has.
  for (const n of unreadSupersedes.slice(0, 3)) findings.push({ where: `${rel}#provenance/supersedes-invalid`, detail: `the Supersedes: line at line ${n} of this file is over ${MAX_LINE} characters and is not read, so it retires nothing: name an earlier review of the same document by its path, or remove the line` });
  if (!reviewed || !version) continue;

  const targetRel = reviewed.path;
  const why = unreadable(targetRel);
  if (why) {
    // A path that is not there may be a document that moved: reported after the Supersedes: lines are read.
    if (why === MISSING && plainlyGone(targetRel)) gone.set(rel, { rel, targetRel });
    else findings.push({ where: `${rel}#provenance/target-missing`, detail: `reviewed path ${shown(targetRel) || '(empty)'} ${why}: R1 reads a review only against a regular file of the repository, and no Supersedes: line retires this one; ${OWNER_ONLY}` });
    continue;
  }
  const want = version;
  const doc = readFileSync(join(root, targetRel), 'utf8');
  const versions = versionLines(doc);
  const quoted = quotedVersion(doc, want, versions);
  if (versions.length > 1) severalVersions.set(posix.normalize(targetRel), versions.length);
  // The PRD is reviewed by a review that names its version, as before, and that R1 does not also call stale.
  if (isPrdPath(targetRel) && prdVersion && want.includes(prdVersion) && quoted === 'current') reviewedPrd.push(rel);
  else if (isPrdPath(targetRel)) priorPrd.push(rel);
  // To retire another review, the version line has to be a whole line of the document. In a document with no
  // `Version:` line, a word that is merely somewhere in it ("#", "Spec") keeps this review from being stale, as
  // it always has, and no more: such a document's lines are split as they always were, so nothing about it changes.
  const wholeLine = (versions.length ? docLines(doc) : doc.split(/\r?\n/)).some((l) => readings(l).includes(want));
  reviews.push({ rel, want, targetRel, doc: posix.normalize(targetRel), stale: quoted !== 'current', quoted, versions: versions.length, versionLine: versions[0], wholeLine, supersedes });
}

// Two spellings of one path that do not normalise alike read as two documents: nothing retires.
const byRel = new Map(reviews.map((r) => [r.rel, r]));
const retired = new Set();
for (const r of reviews) {
  let reported = 0;
  for (const name of r.supersedes) {
    const named = byRel.get(name);
    // A review of a path that is gone has no document to compare with r's: naming it is the statement (D-043).
    const lost = named ? undefined : gone.get(name);
    const notWhole = !r.stale && !r.wholeLine ? `is named by a review whose own version line is not a whole line of ${shown(r.targetRel)}` : null;
    const why = lost ? notWhole
      : !named || named === r
        ? 'is not another review in docs/reviews/ with both provenance lines and a reviewed path that is a document or is gone'
        : named.doc !== r.doc ? `is a review of ${shown(named.targetRel)}, not of ${shown(r.targetRel)}`
          : notWhole;
    if (why && ++reported > MAX_SUPERSEDES) continue;
    if (why) findings.push({ where: `${r.rel}#provenance/supersedes-invalid`, detail: `Supersedes: ${shown(name)} ${why}, so it retires nothing: name an earlier review of the same document, or of it at a path that is gone, by its path, or remove the line` });
    else if (!r.stale) retired.add((named ?? lost).rel);
  }
  if (reported > MAX_SUPERSEDES) findings.push({ where: `${r.rel}#provenance/supersedes-invalid`, detail: `${reported - MAX_SUPERSEDES} more Supersedes: lines are not listed (at most ${MAX_SUPERSEDES} are): each retires nothing, so remove the ones that are not valid` });
}
for (const g of gone.values()) {
  if (retired.has(g.rel)) continue;
  findings.push({ where: `${g.rel}#provenance/target-missing`, detail: `reviewed path ${shown(g.targetRel) || '(empty)'} ${MISSING}: if the document moved, review it at its new path (/review-doc) and name this file in that review's Supersedes: line; ${OWNER_ONLY}` });
}
// The one remedy for a stale review is the one process/intake.md allows: a fresh review that names it. Never an
// edit to the review.
const REMEDY = "review the current version (/review-doc) and name this file in that review's Supersedes: line";
const staleDetail = (r) => (r.quoted === 'unreadable'
  ? `${shown(r.targetRel)} has ${r.versions} lines starting \`Version:\` (see its document/version-lines finding), so "${shown(r.want)}" is not compared with any of them: this review is read again once the document has one`
  : `"${shown(r.want)}" is not ${r.versions === 1 ? 'the Version: line of' : 'in'} ${shown(r.targetRel)} — the document moved on, or the line was written from memory: ${REMEDY}`);
// The stale lines of one document stand together. When no review of it is current, one review/owed finding leads
// them: a `Supersedes:` line retires only the file it names, so the new review names each one.
const byDoc = new Map();
for (const r of reviews) {
  if (!byDoc.has(r.doc)) byDoc.set(r.doc, []);
  byDoc.get(r.doc).push(r);
}
for (const [doc, ofDoc] of byDoc) {
  const stale = ofDoc.filter((r) => r.stale && !retired.has(r.rel));
  if (stale.length && ofDoc.every((r) => r.stale) && stale[0].versions === 1) {
    const version = stale[0].versionLine.match(/^Version:\s*(\d{1,4}(?:\.\d{1,4}){0,3})(?![\w.-])/)?.[1];
    const each = stale.length === 1 ? 'the review below in a `Supersedes:` line to clear it' : `each of the ${stale.length} reviews below in its own \`Supersedes:\` line to clear them`;
    // The command holds a path only in a plain shape (no spaces or other text a reader could take for more of the
    // command) and short enough for a 160-character sentence.
    const command = PLAIN_PATH.test(doc) && doc.length <= 60 ? `/review-doc ${doc}` : '/review-doc on the document named above';
    // 83 leaves room in 160 for the words around the path and the longest version, the hidden-character note included.
    const note = UNSAFE.test(doc) ? ' [hidden characters left out]' : '';
    findings.push({
      where: `${shown(doc)}#review/owed`,
      detail: `${excerpt(doc, 83 - note.length)}${note} has no review of ${version ? `its version ${version}` : 'its current Version: line'}, so a review of it is owed.`,
      fix: `Run ${command} and name ${each}.`,
    });
  }
  for (const r of stale) findings.push({ where: `${r.rel}#provenance/stale`, detail: staleDetail(r) });
}
if (prd && versionLines(prd).length > 1) severalVersions.set('docs/PRD.md', versionLines(prd).length);
for (const [doc, count] of severalVersions) {
  findings.push({ where: `${shown(doc)}#document/version-lines`, detail: `${shown(doc)} has ${count} lines starting \`Version:\`, and nothing says which is its version line, so no review of it is current: leave the current one as the only line that starts that way` });
}

if (prdWhy !== null && prdWhy !== MISSING) {
  findings.push({ where: 'docs/PRD.md#prd/not-a-file', detail: `docs/PRD.md ${prdWhy}: R1 and \`pnpm status\` read only a regular file reached through no link, so the PRD is not read; replace it with the PRD's text` });
}
if (prd && prdStatus !== 'draft' && reviewedPrd.length === 0) {
  findings.push({
    where: 'docs/PRD.md#review/missing',
    detail: `the PRD is "${prdStatus}" (Version: ${prdVersion ?? '?'}) and no review in docs/reviews/ names that version — run /review-doc docs/PRD.md from a fresh session`,
  });
}

const ended = reviewedPrd.length || priorPrd.length ? readMilestones(root).milestones.filter((m) => m.fm).map((m) => ({ id: milestoneId(m.fm.id), status: m.fm.status })) : [];
const current = reviewedPrd.map((rel) => readRegister(readPlain(root, rel) ?? ''));
const prior = priorPrd.map((rel) => [rel, readPlain(root, rel) ?? '']).filter(([, md]) => readsPrior(md)).map(([rel, md]) => [rel, notCarried(readRegister(md), current)]);
for (const [rel, register, earlier] of [...reviewedPrd.map((rel, i) => [rel, current[i], false]), ...prior.map(([rel, r]) => [rel, r, true])]) {
  const late = untrackedSevere(register, ended).filter((f) => f.past);
  if (!late.length) continue;
  findings.push({
    where: `${rel}#register/untracked`,
    detail: `${late.length} severe finding${late.length > 1 ? 's' : ''} in its register ${late.length > 1 ? 'have' : 'has'} no tracker, and ${late[0].past.id ?? 'a milestone'} is closed.`,
    fix: earlier
      ? "Name what tracks each one in its Tracker column, or carry it into the register of the review of the PRD's current version."
      : register.hasTracker
      ? 'Name the issue or decision that tracks each one in the Tracker column (`pnpm status` lists them).'
      : 'Add a Tracker column to its register, and name in it the issue or decision that tracks each one.',
  });
}

process.exit(
  report({
    id: 'R1',
    claim: `every review names the file it read and a version line that is still that file's one \`Version:\` line, or still verbatim in a file that has none, or is named by the review that replaced it, and every reviewed path that is gone is named that way${reviewedPrd.length ? ', and every S0 and S1 finding on the PRD past the milestone it blocks has a tracker' : ''}${prd && prdStatus !== 'draft' ? `, and the PRD at ${prdVersion} has one` : ''}`,
    scanned: files.length + (prd || prdWhy !== MISSING ? 1 : 0),
    unit: `review files${prd ? ` and the PRD (${prdStatus})` : ''}`,
    findings,
  })
);
