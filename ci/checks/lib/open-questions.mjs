// The open questions ([NEEDS CLARIFICATION: …]) in the planning documents, and the milestone event at which each one's
// document must hold none: the one reader `pnpm status` lists them from and K1 fails them from (D-065, #791), so the two
// never disagree on what is open. No package dependencies, no process.exit.
//
// The files are docFiles()'s. Each is read as placeholderText() gives it: comments blanked, so line numbers hold, and a
// marker whole inside inline code dropped. A question is read on one line; one its line does not close counts, with the
// rest of the line as its words, since K1 and F1 count such a marker as a placeholder too.

import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { docFiles } from './doc-files.mjs';
import { readFeatureFiles } from './feature-docs.mjs';
import { placeholderText } from './markdown.mjs';
import { builtFeatures, citedItems, milestoneId } from './milestones.mjs';

// `{ path, lines }` for each planning document, in docFiles()'s order; `path` is relative to `root`, with `/`.
export const readDocs = (root) => docFiles(root).map((file) => ({ path: relative(root, file).split(sep).join('/'), lines: placeholderText(readFileSync(file, 'utf8')).split(/\r?\n/) }));

// `{ line, body }` for each open question in a document's lines.
export const openQuestions = (lines) => lines.flatMap((text, i) => [...text.matchAll(/\[NEEDS CLARIFICATION:?([^\]]*)(?:\]|$)/g)].map(([, body]) => ({ line: i + 1, body })));

const underway = (m) => m.fm?.status === 'active' || m.fm?.status === 'closed';

// `dueOf(path)`: what holds the open questions of the document at `path`.
//   { by: 'elsewhere' }              FRAME.md and the PRD, which K1 and F1 hold as placeholder/present
//   { by: 'never' }                  a review, which is a record, and the file of a killed milestone
//   { by: 'underway', id, past }     a milestone's file: once that milestone is active or closed
//   { by: 'built', past }            a feature doc: once a milestone that built the feature is closed
//   { by: 'closed', past }           any other document, and a feature doc with no F-<n>: once any milestone is closed
// `past` is the milestone whose event has happened, as `{ id, status }` with `id` null when it cannot be read, or null while
// it has not. `milestones` are readMilestones()'s.
export function questionDeadlines(root, milestones) {
  const shown = (m) => ({ id: milestoneId(m.fm.id), status: m.fm.status });
  const files = new Map(milestones.map((m) => [`docs/milestones/${m.file}`, m]));
  const closed = milestones.find((m) => m.fm?.status === 'closed');
  const features = new Map(readFeatureFiles(root).map((f) => [f.path, f.ns]));
  let built;
  const builtBy = (ns) => {
    built ??= builtFeatures(milestones.filter((m) => m.fm?.status === 'closed').map((m) => ({ id: milestoneId(m.fm.id), status: 'closed', items: citedItems(m.md) })));
    const n = ns.find((x) => built.has(x));
    return n === undefined ? null : { id: built.get(n), status: 'closed' };
  };
  return (path) => {
    if (path === 'docs/product/FRAME.md' || path === 'docs/PRD.md') return { by: 'elsewhere' };
    if (path.startsWith('docs/reviews/')) return { by: 'never' };
    const m = files.get(path);
    if (m?.fm) return m.fm.status === 'killed' ? { by: 'never' } : { by: 'underway', id: milestoneId(m.fm.id), past: underway(m) ? shown(m) : null };
    const ns = features.get(path);
    if (ns?.length) return { by: 'built', past: builtBy(ns) };
    return { by: 'closed', past: closed ? shown(closed) : null };
  };
}
