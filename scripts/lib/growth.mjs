// The one measure of a timing test (#488): how a reader's cost grows with its input, never how long it takes.
// A limit in milliseconds measures the machine as much as the code; see scripts/README.md.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

// A linear reader grows 4 times from n to 4n, a quadratic one 16.
const BOUND = 8;
const ROUNDS = 3;
const MOST_ROUNDS = 15;
// No further round once the samples have taken this much CPU time: a quadratic reader goes red in seconds, not minutes.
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

// `small` and `large` each read their input once, at size n and 4n, and return the CPU time it took in ms. One
// sample is 4 reads at n against 1 read at 4n, so both cost a linear reader the same time and a busy machine gets
// the same chance to slow either. The samples alternate, and the lowest of each is kept: load only adds time.
// Further rounds run only while the growth is still over the bound; a quadratic reader's lowest samples are 16
// times apart, so more of them do not bring it under. A sample under a millisecond counts as one.
function growth(small, large) {
  let four = Infinity;
  let one = Infinity;
  let spent = 0;
  const grew = () => (4 * one) / Math.max(1, four);
  for (let round = 1; round <= MOST_ROUNDS; round++) {
    const samples = [small() + small() + small() + small(), large()];
    four = Math.min(four, samples[0]);
    one = Math.min(one, samples[1]);
    spent += samples[0] + samples[1];
    if (round >= ROUNDS && (grew() < BOUND || spent > MOST_MS)) break;
  }
  return grew();
}

export function assertGrowth(what, small, large) {
  const g = growth(small, large);
  assert.ok(g < BOUND, `${what}: grew ${g.toFixed(1)} times from n to 4n, at or over ${BOUND}`);
}

// The usual case: `make(n)` builds an input of size n, and `read(input)` is what is measured. Every read gets an input
// built for it, outside the time: the engine may keep what a pattern said of a string it has read before, which would
// make a repeated read look cheap.
export function assertLinear(what, n, make, read) {
  const ms = (size) => () => {
    const input = make(size);
    return cpuMs(() => read(input));
  };
  assertGrowth(what, ms(n), ms(4 * n));
}
