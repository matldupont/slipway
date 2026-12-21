// The untested existential risks whose test is not due before the first bet: the one reader `pnpm status` warns from and
// K1 fails from (D-065, #791). No package dependencies, no process.exit.
//
// Existential is the owner's word: the risk's Impact cell starts with it (`Existential: no lawful revenue`), so "not
// existential" is not. The PRD's risk table, where it has a Resolves by column (readDeadlines()), can schedule the test
// before the first bet. With no such column, or no PRD, nothing schedules it, so the risk is due at the first bet: deleting
// the column never switches the check off (AR-6 of F-17 0.13's review).

import { plain } from './markdown.mjs';
import { compareMilestones, milestoneId, milestoneKey } from './milestones.mjs';

// The first milestone past the skeleton, as an id, or null when none can be told. For one risk, a test milestone started
// for it is not a bet: it runs the test this asks for (#477). A killed test milestone is no bet either. With no bet
// written yet, it is the number after the last skeleton. `fms` are the milestones' headers, `frees(fm, risk)` whether a
// test milestone is started, by the owner's decision, for that risk.
const isBet = (fm, r, frees) => fm.kind !== 'skeleton' && !(fm.kind === 'test' && (fm.status === 'killed' || frees(fm, r)));
export function firstBetFor(r, fms, frees) {
  const ids = (pred) => fms.filter(pred).map((fm) => milestoneId(fm.id)).filter(Boolean).sort(compareMilestones);
  const skeleton = ids((fm) => fm.kind === 'skeleton').at(-1);
  return ids((fm) => isBet(fm, r, frees))[0] ?? (skeleton ? `M${milestoneKey(skeleton)[0] + 1}` : null);
}

// `[{ risk, deadline, firstBet, past }]`: `deadline` is readDeadlines()'s row for the risk or undefined, `firstBet` an id
// or null, and `past` the header of a bet that is active or closed, or null. A bet later than the first counts, as a
// skipped or killed first bet does not defer the risk (as risk/overdue reads it), and so does one whose id cannot be
// compared: what cannot be told is not let through.
export function existentialRisks({ risks, deadlines, fms, frees }) {
  return risks.filter((r) => !r.tested && /^\W*existential\b/i.test(plain(r.impact ?? ''))).flatMap((risk) => {
    const deadline = deadlines?.get((risk.id ?? '').toUpperCase());
    const firstBet = firstBetFor(risk, fms, frees);
    const past = fms.find((fm) => ['active', 'closed'].includes(fm.status) && isBet(fm, risk, frees) && !(compareMilestones(fm.id, firstBet) < 0)) ?? null;
    if ((firstBet === null && !past) || (deadline?.before && firstBet !== null && compareMilestones(deadline.before, firstBet) <= 0)) return [];
    return [{ risk, deadline, firstBet, past }];
  });
}
