// A stub `gh` for scripts/github-state*.test.mjs: it answers the three GraphQL calls of F-17 §5 from a world, a JSON file
// named by GH_WORLD, and never reaches GitHub. With GH_LOG set it appends each call's arguments there, one JSON line each.
//
// A world: { viewer, mine: [pull request], others: [{ isCrossRepository, login, ...pull request }], othersTotal, shaped: [n], shapedCount,
// shapeAll, issues: [issue], pulls: [{ number, state }], refs: [{ name, date }], refsTotal, blobs: { "oid:path": text },
// sleepMs, fail: { call: 1 | 2 | 3, exit, stderr, stdout } }. An issue: { number, state, stateReason, body, linked,
// subIssues: [issue], subTotal }. A pull request: { number, isDraft, mergeable, reviewDecision, head, base, body,
// closes: [n | { number, repo }], closesTotal, files: [path], filesTotal, rollup,
// checks: [{ name, conclusion, startedAt }], checksTotal }, its checks `meta` and `verify` passed unless given; null: none sent.
// `isTemplate` is the repository's, false unless given; null: not sent.

import { appendFileSync, readFileSync } from 'node:fs';

const vars = (args) => {
  const v = {};
  for (let k = 0; k < args.length; k++) if (args[k] === '-f' || args[k] === '-F') {
    const [key, ...rest] = args[k + 1].split('=');
    v[key] = args[k] === '-F' ? Number(rest.join('=')) : rest.join('=');
  }
  return v;
};

// Every field the world gives, whatever the query asks: a read that took more would show it. A leaf's title is the one
// field given only when asked, so a read that stops asking for it shows none; a world with `titlesAlways` gives it anyway,
// for the cases that prove status prints no title.
const leaf = (i, titled) => ({ number: i.number, ...(titled ? { title: i.title ?? '' } : {}), state: i.state ?? 'OPEN', stateReason: i.stateReason ?? null, body: i.body ?? '', closedByPullRequestsReferences: { totalCount: i.linked ?? 0 }, repository: { nameWithOwner: i.repo ?? 'acme/harbour' } });
// A closing issue's body is the world's issue's (or the entry's own), and only when the query asks for it.
const closingNode = (c, all, asked) => {
  const n = typeof c === 'number' ? c : c.number;
  return { number: n, title: all.find((i) => i.number === n)?.title ?? '', repository: { nameWithOwner: c.repo ?? 'acme/harbour' }, ...(asked ? { body: c.body ?? all.find((i) => i.number === n)?.body ?? '' } : {}) };
};
const PASSED = ['meta', 'verify'].map((name) => ({ name, conclusion: 'SUCCESS', startedAt: '2026-12-01T10:00:00Z' }));
const contexts = (p) => {
  const nodes = p.checks === undefined ? PASSED : p.checks;
  return nodes ? { contexts: { totalCount: p.checksTotal ?? nodes.length, nodes } } : {};
};
const pr = (p, all, asked, named) => ({
  number: p.number,
  isDraft: p.isDraft ?? false,
  mergeable: p.mergeable ?? 'MERGEABLE',
  reviewDecision: p.reviewDecision ?? null,
  headRefOid: p.head ?? 'a'.repeat(40),
  baseRefOid: p.base ?? 'b'.repeat(40),
  body: p.body ?? '',
  closingIssuesReferences: { totalCount: p.closesTotal ?? (p.closes ?? []).length, nodes: (p.closes ?? []).map((c) => closingNode(c, all, asked)) },
  files: { totalCount: p.filesTotal ?? (p.files ?? []).length, nodes: (p.files ?? []).map((path) => ({ path })) },
  commits: { nodes: [{ commit: { statusCheckRollup: p.rollup ? { state: p.rollup, ...(named ? contexts(p) : {}) } : null } }] },
});

// The answer to one call: { stdout, exit, stderr }.
export function answer(w, args) {
  const q = args.find((a) => a.startsWith('query=')) ?? '';
  const v = vars(args);
  const call = q.includes('viewer{') ? 1 : q.includes('issueOrPullRequest') ? 2 : 3;
  if (w.fail && w.fail.call === call) return { stdout: w.fail.stdout ?? '', exit: w.fail.exit ?? 1, stderr: w.fail.stderr ?? 'error' };
  const all = (w.issues ?? []).flatMap((i) => [i, ...(i.subIssues ?? [])]);
  const repository = {};
  const errors = [...(w.extraErrors?.[call] ?? [])];
  const asked = q.includes('nodes{number body repository');
  const titled = Boolean(w.titlesAlways) || /\btitle\b/.test(q);
  const named = q.includes('contexts(first:100){totalCount nodes{... on CheckRun{name conclusion startedAt}}}');
  if (call === 1) {
    if (q.includes('{isTemplate ') && w.isTemplate !== null) repository.isTemplate = w.isTemplate ?? false;
    const mine = w.mine ?? [];
    // Other people's pull requests carry every field the world gives them, and a search not limited to the owner finds
    // them: a read that took their readiness or checks would show it.
    const theirs = (w.others ?? []).filter((o) => o.number);
    Object.assign(repository, {
      pullRequests: { totalCount: w.othersTotal ?? mine.length + (w.others ?? []).length, nodes: [...mine.map((p) => ({ ...pr(p, all, asked, named), isCrossRepository: false, author: { login: w.viewer ?? 'owner' } })), ...(w.others ?? []).map((o) => ({ ...(o.number ? pr(o, all, asked, named) : {}), isCrossRepository: o.isCrossRepository ?? false, author: { login: o.login ?? 'someone' } }))].slice(0, 100) },
      issues: { totalCount: w.shapeAll ?? (w.shaped ?? []).length },
      refs: { totalCount: w.refsTotal ?? (w.refs ?? []).length, nodes: (w.refs ?? []).slice(0, 100).map((b) => ({ name: b.name, target: { committedDate: b.date } })) },
    });
    for (const [k, n] of Object.entries(v).filter(([k]) => /^i\d+$/.test(k))) {
      const i = all.find((x) => x.number === n);
      repository[k] = i ? { ...leaf(i, titled), subIssues: { totalCount: i.subTotal ?? (i.subIssues ?? []).length, nodes: (i.subIssues ?? []).map((s) => leaf(s, titled)) } } : null;
      if (!i) errors.push({ type: 'NOT_FOUND', path: ['repository', k], message: `Could not resolve to an Issue with the number of ${n}.` });
    }
    const data = {
      viewer: { login: w.viewer ?? 'owner' },
      mine: (() => {
        const found = String(v.mine ?? '').includes('author:@me') ? mine : [...mine, ...theirs];
        return { issueCount: w.mineCount ?? found.length, nodes: found.slice(0, 100).map((p) => pr(p, all, asked, named)) };
      })(),
      shaped: { issueCount: w.shapedCount ?? (w.shaped ?? []).length, nodes: (w.shaped ?? []).slice(0, 100).map((number) => ({ number })) },
      repository,
    };
    return done({ data, ...(errors.length ? { errors } : {}) });
  }
  if (call === 2) {
    for (const [k, n] of Object.entries(v).filter(([k]) => /^p\d+$/.test(k))) {
      const i = all.find((x) => x.number === n);
      const p = (w.pulls ?? []).find((x) => x.number === n);
      repository[k] = i ? { __typename: 'Issue', state: i.state ?? 'OPEN', stateReason: i.stateReason ?? null } : p ? { __typename: 'PullRequest', state: p.state } : null;
      if (!i && !p) errors.push({ type: 'NOT_FOUND', path: ['repository', k], message: `Could not resolve to an issue or pull request with the number of ${n}.` });
    }
    return done({ data: { repository }, ...(errors.length ? { errors } : {}) });
  }
  for (const [k, e] of Object.entries(v).filter(([k]) => /^b\d+$/.test(k))) repository[k] = typeof w.blobs?.[e] === 'string' ? { text: w.blobs[e] } : null;
  return done({ data: { repository }, ...(errors.length ? { errors } : {}) });
}
const done = (r) => ({ stdout: JSON.stringify(r), exit: r.errors ? 1 : 0, stderr: r.errors ? 'gh: GraphQL error' : '' });

// The executable's body: GH_WORLD names the world.
export function main() {
  if (process.env.GH_LOG) appendFileSync(process.env.GH_LOG, `${JSON.stringify(process.argv.slice(2))}\n`);
  const w = process.env.GH_WORLD ? JSON.parse(readFileSync(process.env.GH_WORLD, 'utf8')) : {};
  if (w.sleepMs) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, w.sleepMs);
  if (w.exit4) {
    process.stderr.write('To get started with GitHub CLI, please run:  gh auth login\n');
    process.exit(4);
  }
  const r = answer(w, process.argv.slice(2));
  process.stdout.write(r.stdout);
  process.stderr.write(r.stderr);
  process.exit(r.exit);
}
