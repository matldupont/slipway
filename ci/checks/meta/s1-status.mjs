#!/usr/bin/env node
// S1 — status says what the repository says.
//
// `pnpm status` is the line every agent reads first, so a wrong word in it steers the whole session. S1
// runs `node ci/status.mjs <case>` against fixture roots with the clock fixed, and compares the lines
// that carry the FRAME risk states — `**Next:**` and `- Frame:` — to the text written down in each
// case's expect.json:
//
//   { "today": "yyyy-mm-dd", "next": "<text after **Next:**>", "frame": "<text after - Frame:>",
//     "now": "<ISO instant, optional>", "attention": ["<a Needs attention bullet>", …] (optional),
//     "parallel": ["<an In parallel bullet>", …] (optional),
//     "steps": ["<a step line under Where things stand>", …] (optional),
//     "lines": ["<a whole line of the output>", …] (optional), "maxMs": <a whole number of milliseconds> (optional) }
//
// Without `now`, the clock is fixed to `today` (CHECK_TODAY). With `now`, the instant is fixed instead
// (CHECK_NOW) and status must work out `today` itself in the case's AGENT.md Timezone — so a case at
// 23:30 in Toronto, 03:30 UTC the next day, proves the zone is read. `attention` and `parallel`, when given, are the whole
// Needs attention and In parallel lists, in order; `steps`, the eight `- Step n · name: state` lines, in order;
// `lines`, lines that must each be printed whole, anywhere (the PRD and Active milestone lines, a Milestones row);
// `maxMs`, how long status may run on the case before it is stopped (a reader whose cost grows with the square of a line).
//
//   node ci/checks/meta/s1-status.mjs <dir>    every subdirectory of <dir> is a case
//
// Findings, per case:
//   <case>#next  <case>#frame   the line differs from the expected text, or status printed none
//   <case>#next-form            the Next line breaks the form process/writing.md gives it (ci/checks/lib/next-form.mjs)
//   <case>#today                the date status stamps in its heading is not `today`
//   <case>#attention            the Needs attention list differs from `attention`
//   <case>#parallel             the In parallel list differs from `parallel`
//   <case>#steps                the step lines under Where things stand differ from `steps`
//   <case>#lines                a line `lines` lists is not one of the lines status printed
//   <case>#time                 status ran past `maxMs` and was stopped
//   <case>#recorded             the case holds status.txt, output recorded earlier: S1 reads it in place of running status,
//                               and always says so, so a case can never pass on output status did not print. Only a
//                               known-bad case uses it: one that must hand S1 a Next line no planning file can make status
//                               print any more (#501), so the form check stays proven on output
//   <case>#expect               expect.json is missing, unreadable, lacks next or frame, or has no
//                               yyyy-mm-dd today — without a fixed clock, overran depends on the run date
//   <case>#run                  status exited non-zero
//   <case>#raw                  status printed a control, bidi or separator character raw (lib/raw-output.mjs)
//
// The Next line's form (F-16 §2; ci/checks/lib/next-form.mjs), held on every case with its quoted spans (`"…"`: a risk's assumption, a Contents item,
// project text the rules cannot govern) removed: 2 to 4 sentences, the first of 14 words or fewer, none holding `;` or
// ` — `, "Step n", a check id or a decision id, the last naming who, and the whole line 260 characters or fewer, the
// quoted spans included. A sentence ends at `.`, `?` or `!` followed by white space or the end of the line.
//
// Only the risk-bearing lines are compared, not the whole output: a snapshot of everything turns red
// on every wording change and gets regenerated without being read.
//
// WHY: status reports each risk as tested, scheduled or untested, and whether its evidence Window
// overran or is unreadable. Nothing checked that. Evidence parsing could be switched off entirely and
// every other gate stayed green, while status told the owner a risk was on schedule.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nextFormBreaks } from '../lib/next-form.mjs';
import { rawCharacters } from '../lib/raw-output.mjs';
import { report } from '../lib/report.mjs';

const dir = process.argv[2];
const status = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'status.mjs');
const UNIT = 'status fixture roots';

if (!dir || !existsSync(dir)) {
  process.exit(report({ id: 'S1', claim: '', scanned: 0, unit: UNIT, broken: `no fixture directory at ${dir ?? '(none given)'}` }));
}

// Every subdirectory is a case, so a misnamed expect.json is a finding rather than a case skipped.
const cases = readdirSync(dir)
  .sort()
  .filter((d) => statSync(join(dir, d)).isDirectory());

const LINES = [
  ['next', '**Next:** '],
  ['frame', '- Frame: '],
];

const findings = [];
for (const name of cases) {
  const root = resolve(dir, name);
  if (!existsSync(join(root, 'expect.json'))) {
    findings.push({ where: `${name}#expect`, detail: 'no expect.json' });
    continue;
  }
  let expect;
  try {
    expect = JSON.parse(readFileSync(join(root, 'expect.json'), 'utf8'));
  } catch (e) {
    findings.push({ where: `${name}#expect`, detail: `expect.json is not valid JSON: ${e.message}` });
    continue;
  }
  if (!expect || typeof expect !== 'object' || Array.isArray(expect)) {
    findings.push({ where: `${name}#expect`, detail: 'expect.json is not an object' });
    continue;
  }
  const absent = [
    ...(/^\d{4}-\d{2}-\d{2}$/.test(expect.today ?? '') ? [] : ['yyyy-mm-dd today']),
    ...LINES.map(([key]) => key).filter((k) => typeof expect[k] !== 'string'),
    ...(expect.now === undefined || (typeof expect.now === 'string' && !Number.isNaN(Date.parse(expect.now))) ? [] : ['ISO instant now']),
    ...(expect.maxMs === undefined || (Number.isSafeInteger(expect.maxMs) && expect.maxMs > 0) ? [] : ['whole number maxMs']),
    ...(expect.lines === undefined || (Array.isArray(expect.lines) && expect.lines.every((a) => typeof a === 'string')) ? [] : ['list of strings lines']),
    ...(expect.steps === undefined || (Array.isArray(expect.steps) && expect.steps.every((a) => typeof a === 'string')) ? [] : ['list of strings steps']),
    ...(expect.parallel === undefined || (Array.isArray(expect.parallel) && expect.parallel.every((a) => typeof a === 'string')) ? [] : ['list of strings parallel']),
    ...(expect.attention === undefined || (Array.isArray(expect.attention) && expect.attention.every((a) => typeof a === 'string')) ? [] : ['list of strings attention']),
  ];
  if (absent.length) {
    findings.push({ where: `${name}#expect`, detail: `expect.json has no ${absent.join(', ')}` });
    continue;
  }
  const recorded = join(root, 'status.txt');
  if (existsSync(recorded)) findings.push({ where: `${name}#recorded`, detail: 'the case hands S1 output recorded earlier, not output status printed now' });
  // TZ is pinned, so a case proves the Timezone row is read even on a machine already in that zone.
  const env = { ...process.env, CHECK_TODAY: undefined, CHECK_NOW: undefined, TZ: 'UTC' };
  if (expect.now) env.CHECK_NOW = expect.now;
  else env.CHECK_TODAY = expect.today;
  const r = existsSync(recorded) ? { status: 0, stdout: readFileSync(recorded, 'utf8'), stderr: '' } : spawnSync(process.execPath, [status, root], { encoding: 'utf8', env: Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined)), ...(expect.maxMs ? { timeout: expect.maxMs, killSignal: 'SIGKILL' } : {}) });
  if (expect.maxMs && r.error?.code === 'ETIMEDOUT') {
    findings.push({ where: `${name}#time`, detail: `status ran past ${expect.maxMs} ms and was stopped` });
    continue;
  }
  if (r.status !== 0) {
    const tail = (r.stderr || r.stdout || '').trim().split('\n').pop();
    findings.push({ where: `${name}#run`, detail: `status exited ${r.status}: ${tail}` });
    continue;
  }
  const raw = rawCharacters(r.stdout, r.stderr);
  if (raw) findings.push({ where: `${name}#raw`, detail: `status printed ${raw} raw: its output reaches every session through the hook` });
  const out = r.stdout.split('\n');
  for (const [key, prefix] of LINES) {
    const got = out.find((l) => l.startsWith(prefix))?.slice(prefix.length);
    if (got === undefined) findings.push({ where: `${name}#${key}`, detail: `status printed no "${prefix.trim()}" line` });
    else if (got !== expect[key]) findings.push({ where: `${name}#${key}`, detail: `expected "${expect[key]}" · got "${got}"` });
  }
  const nextLine = out.find((l) => l.startsWith('**Next:** '))?.slice('**Next:** '.length);
  if (nextLine !== undefined) {
    const broken = nextFormBreaks(nextLine);
    if (broken.length) findings.push({ where: `${name}#next-form`, detail: `the Next line has ${broken.join(', ')}` });
  }
  const stamped = out[0]?.match(/on (\d{4}-\d{2}-\d{2})\./)?.[1];
  if (stamped !== expect.today) findings.push({ where: `${name}#today`, detail: `status stamped ${stamped ?? 'no date'}, expected ${expect.today}` });
  if (expect.steps) {
    const from = out.indexOf('## Where things stand');
    const end = out.findIndex((l, i) => i > from && l.startsWith('## '));
    const got = from < 0 ? [] : out.slice(from + 1, end < 0 ? undefined : end).filter((l) => l.startsWith('- Step ')).map((l) => l.slice(2));
    if (JSON.stringify(got) !== JSON.stringify(expect.steps)) {
      findings.push({ where: `${name}#steps`, detail: `expected ${JSON.stringify(expect.steps)} · got ${JSON.stringify(got)}` });
    }
  }
  for (const line of expect.lines ?? []) {
    if (!out.includes(line)) findings.push({ where: `${name}#lines`, detail: `status printed no line "${line}"` });
  }
  if (expect.parallel) {
    const from = out.indexOf('**In parallel:**');
    const got = from < 0 ? [] : out.slice(from + 1).filter((l, i, rest) => rest.slice(0, i).every((x) => x.startsWith('- ')) && l.startsWith('- ')).map((l) => l.slice(2));
    if (JSON.stringify(got) !== JSON.stringify(expect.parallel)) {
      findings.push({ where: `${name}#parallel`, detail: `expected ${JSON.stringify(expect.parallel)} · got ${JSON.stringify(got)}` });
    }
  }
  if (expect.attention) {
    const from = out.indexOf('## Needs attention');
    // The section ends at the next heading or at In parallel: it stands above both when a review is owed again (#671).
    const end = out.findIndex((l, i) => i > from && (l.startsWith('## ') || l === '**In parallel:**'));
    const got = from < 0 ? [] : out.slice(from + 1, end < 0 ? undefined : end).filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
    if (JSON.stringify(got) !== JSON.stringify(expect.attention)) {
      findings.push({ where: `${name}#attention`, detail: `expected ${JSON.stringify(expect.attention)} · got ${JSON.stringify(got)}` });
    }
  }
}

process.exit(
  report({
    id: 'S1',
    claim: `status prints the expected date, Next and Frame lines — the FRAME risk states — and the step lines, Needs attention and whole lines where a case lists them, within the time a case gives, for ${cases.length} status fixtures`,
    scanned: cases.length,
    unit: UNIT,
    findings,
  })
);
