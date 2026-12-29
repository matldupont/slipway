// What the work-order page and status's GitHub read share (F-07, F-17 §5): the project's Issue repo, `gh` run safely,
// what an issue's or pull request's state reads as, and how numbers print. Nothing here imports the page: a module both
// sides import would otherwise load the page a second time and run it twice under --preserve-symlinks-main.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agentRow } from './clock.mjs';
import { trustedEnvAt } from './manifest.mjs';

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

// A failure whose message is fixed words, printed as it is.
export class Stop extends Error {}

export function settings(root) {
  const own = existsSync(join(root, 'dev', 'skill-configuration.md')) && !existsSync(join(root, '.slipway', 'manifest.json'));
  const file = own ? join('dev', 'skill-configuration.md') : 'AGENT.md';
  const repo = agentRow(root, 'Issue repo', 'Skill Configuration', file);
  if (!REPO.test(repo) || repo.split('/').some((s) => /^\.+$/.test(s))) throw new Stop('set Issue repo in AGENT.md (owner/name)');
  const product = agentRow(root, 'Product name', 'Skill Configuration', file);
  return { repo, product: product && !product.startsWith('<') ? product : null };
}

// `gh` for real: a fixed argument array, never a shell, found on a PATH without the repository's or node_modules'
// entries, run from outside the repository. GitHub answers a number it holds nothing for with data, that alias null
// and a NOT_FOUND error whose path names it, exit 1: that answer is used. Any other error, or a NOT_FOUND on an alias
// that has data, is not (#607).
const notFoundOnly = (r) => {
  const repo = r.data?.repository;
  return Boolean(repo) && r.errors?.length > 0 && r.errors.every((x) => x.type === 'NOT_FOUND' && Array.isArray(x.path) && x.path.length === 2 && x.path[0] === 'repository' && typeof x.path[1] === 'string' && Object.hasOwn(repo, x.path[1]) && repo[x.path[1]] === null);
};
export function realGh(root) {
  const env = trustedEnvAt(root);
  return (args) => {
    try {
      return execFileSync('gh', args, { cwd: tmpdir(), env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 });
    } catch (e) {
      try {
        const r = JSON.parse(e.stdout);
        if (notFoundOnly(r)) return e.stdout;
      } catch {}
      throw e;
    }
  };
}

export const statusOf = (i) => (i.state === 'CLOSED' ? (i.stateReason === 'NOT_PLANNED' || i.stateReason === 'DUPLICATE' ? 'dropped' : 'done') : 'open');
// A blocker read by issuesOrPulls: an issue as statusOf has it, a pull request by its state, nothing as unknown.
export const blockerOf = (x) => {
  if (x?.__typename === 'Issue') return statusOf(x);
  if (x?.__typename === 'PullRequest') return x.state === 'MERGED' ? 'pr-merged' : x.state === 'CLOSED' ? 'pr-closed' : 'pr-open';
  return 'unknown';
};
export const CLEARS = new Set(['done', 'dropped', 'pr-merged']);
// "#a, #b, #c and 2 more": the first three numbers, then how many are left.
export const numberList = (ns) => `${ns.slice(0, 3).map((n) => `#${n}`).join(', ')}${ns.length > 3 ? ` and ${ns.length - 3} more` : ''}`;
