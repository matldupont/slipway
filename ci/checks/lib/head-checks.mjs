// Which of ci.yml's checks have not passed on a pull request's head commit. Read by status's merge line (F-17 §6) and by
// /pr-review's readiness. A commit's rollup is worked out from the checks that reported, so it cannot say one is absent.
// No package dependencies, no side effects.

// `verify` never runs on a repository marked as a template, which slipway itself is (.github/workflows/ci.yml).
const NEEDED = ['meta', 'verify'];

// The needed checks, by name, whose newest run on the head commit did not end in success; `[]` when all did; null when
// that cannot be told. `contexts` are GitHub's check runs `{ name, conclusion, startedAt }`, a pending one with no
// conclusion. `template` is the repository's isTemplate.
//
// A skipped run is no run: a draft's skipped `verify` and the ready pull request's real one sit on the same commit. Of
// the others the newest decides, so a failure, a cancelled run or one still going after a success is not a pass. A run
// with no readable start counts as the newest: null from GitHub, or the year 1 date `gh pr view --json` writes for null.
export function notPassed(contexts, template) {
  if (!Array.isArray(contexts) || typeof template !== 'boolean') return null;
  return NEEDED.filter((n) => !(template && n === 'verify')).filter((name) => {
    const runs = contexts.filter((c) => c?.name === name && c.conclusion !== 'SKIPPED');
    const at = (c) => {
      const t = Date.parse(c.startedAt ?? '');
      return t > 0 ? t : Infinity;
    };
    const newest = Math.max(...runs.map(at));
    return !runs.length || !runs.filter((c) => at(c) === newest).every((c) => c.conclusion === 'SUCCESS');
  });
}
