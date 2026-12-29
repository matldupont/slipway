// The one measure of a timing test (#488): how a reader's cost grows with its input, never how long it takes.
// A limit in milliseconds measures the machine as much as the code; see scripts/README.md.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

// A linear reader grows 4 times from n to 4n, a quadratic one 16.
const BOUND = 8;
const ROUNDS = 3;
const MOST_ROUNDS = 15;
const SAMPLE_MS = 10;
// The most reads in one sample, for a reader the timer can hardly see.
const MOST_READS = 2_000;
// No further round after the first ROUNDS once the samples have taken this much CPU time, so a slow quadratic reader is
// not read MOST_ROUNDS times over.
const MOST_MS = 20_000;

export const cpuMs = (fn) => {
  const from = process.cpuUsage();
  fn();
  const used = process.cpuUsage(from);
  return (used.user + used.system) / 1000;
};

const CHILD_CPU = `data:text/javascript,const from=process.cpuUsage();process.on('exit',()=>{const u=process.cpuUsage(from);process.stderr.write('\\n@@cpu '+(u.user+u.system)/1000+'\\n')})`;
// `node ...args` in a child: what spawnSync returns, with `ms`, the CPU time the child used from before its script
// loaded, so Node's own startup is not counted. The timeout stops a hung child only, and is no measure of speed.
export function childMs(args, options = {}) {
  const r = spawnSync(process.execPath, ['--import', CHILD_CPU, ...args], { encoding: 'utf8', timeout: 120_000, ...options });
  const ms = r.stderr?.match(/@@cpu ([\d.]+)/)?.[1];
  assert.ok(ms !== undefined, `the child did not report its CPU time (${r.signal ?? r.status}): ${r.stderr}`);
  return { ...r, ms: Number(ms) };
}

// One sample: `read()` again and again until the reads have taken SAMPLE_MS of CPU time, as the mean time of one. A
// reader that takes microseconds is so read well clear of the timer's noise, and one that takes longer than a sample
// is read once.
function sample(read) {
  let total = 0;
  let count = 0;
  while (total < SAMPLE_MS && count < MOST_READS) {
    total += read();
    count++;
  }
  return { each: total / count, total };
}

// `small` and `large` each read their input once, at size n and 4n, and return the CPU time it took in ms. A reader
// much faster than a sample is sampled over about the same CPU time at both sizes, so a busy machine gets the same
// chance to slow either; one that takes SAMPLE_MS or more, a child among them, is read once a round at each size, and
// only the further rounds even the load out. The samples alternate, and
// the lowest of each is kept: load only adds time. Further rounds run only while the growth is still over the bound; a
// quadratic reader's lowest samples are 16 times apart, so more of them do not bring it under.
function growth(small, large) {
  const lowest = { small: Infinity, large: Infinity };
  let spent = 0;
  const grew = () => lowest.large / lowest.small;
  for (let round = 1; round <= MOST_ROUNDS; round++) {
    for (const [size, read] of [['small', small], ['large', large]]) {
      const { each, total } = sample(read);
      lowest[size] = Math.min(lowest[size], each);
      spent += total;
    }
    if (round >= ROUNDS && (grew() < BOUND || spent > MOST_MS)) break;
  }
  return { times: grew(), ...lowest };
}

export function assertGrowth(what, small, large) {
  const g = growth(small, large);
  const ms = (x) => `${x.toPrecision(3)} ms`;
  assert.ok(g.times < BOUND, `${what}: grew ${g.times.toFixed(1)} times from n to 4n (${ms(g.small)} to ${ms(g.large)} a read), at or over ${BOUND}`);
}

// The usual case: `make(n)` builds an input of size n, and `read(input)` is what is measured. Every read gets an input
// built for it, outside the time: the engine may keep what a pattern said of a string it has read before, which would
// make a repeated read look cheap.
//
// A string input is joined before the time. `repeat` and `+` build a tree of pieces that the first read joins, and
// that join steps up in cost once the result passes 128 KiB (V8's large-object space), so a linear reader read as
// quadratic on CI. Joining is part of building the input, not of reading it. `indexOf` of a character no input holds
// joins it. `charCodeAt` in its place still measured higher in this helper; why is not established.
export function assertLinear(what, n, make, read) {
  const ms = (size) => () => {
    const input = make(size);
    if (typeof input === 'string') assert.equal(input.indexOf('\uffff'), -1, `${what}: the input is joined before the time, and holds no U+FFFF`);
    return cpuMs(() => read(input));
  };
  assertGrowth(what, ms(n), ms(4 * n));
}
