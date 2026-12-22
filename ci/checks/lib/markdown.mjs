// Minimal markdown reading for body and document checks.

import { hasPlaceholder, withoutHeader } from './frontmatter.mjs';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Each span from a `<!--` to the next `-->`, as `[start, end)`, in one pass: what /<!--[\s\S]*?-->/g matches. The
// pattern looks to the end of the text from every `<!--` that has no `-->` after it, so a document of openers
// costs the square of its length; here the first opener with no closer ends the search, since none after it
// has one either.
// With `unclosed`, a `<!--` with no `-->` after it is a span too, running to the end of the text, as GitHub hides it.
export function commentSpans(md, { unclosed = false } = {}) {
  const spans = [];
  for (let at = md.indexOf('<!--'); at >= 0; ) {
    const close = md.indexOf('-->', at + 4);
    if (close < 0) {
      if (unclosed) spans.push([at, md.length]);
      break;
    }
    spans.push([at, close + 3]);
    at = md.indexOf('<!--', close + 3);
  }
  return spans;
}
// The text with each comment span replaced by `by(comment)`, in one pass: what md.replace(/<!--[\s\S]*?-->/g, by)
// gives, without that pattern's cost (above). `unclosed` as for commentSpans().
export const replaceComments = (md, by, { unclosed = false } = {}) => {
  let out = '';
  let from = 0;
  for (const [start, end] of commentSpans(md, { unclosed })) {
    out += md.slice(from, start) + by(md.slice(start, end));
    from = end;
  }
  return out + md.slice(from);
};
// A comment's line breaks, and nothing else of it: the lines around it keep their numbers.
export const commentLines = (c) => c.replace(/[^\n]/g, '');

// An inline code span on one line. An escaped backtick is not code.
export const CODE_SPAN = /(?<!\\)`[^`\n]*`/g;

// A document as the placeholder rules read it (K1 on FRAME.md, F1 on an approved PRD): comments blanked so line
// numbers hold, and a code span holding a [NEEDS CLARIFICATION] or [PARKED] marker dropped, since a marker whole
// inside inline code is the template explaining the syntax, not a question. Every
// span is matched, so the gap between two spans is never read as one.
export const placeholderText = (md) =>
  replaceComments(md, commentLines).replace(CODE_SPAN, (span) => (/\[(?:NEEDS CLARIFICATION|PARKED)[^\]]*\]/.test(span) ? '' : span));

// The 1-based numbers of the lines of placeholderText(md) that still hold a placeholder (hasPlaceholder).
export const placeholderLines = (text) => text.split(/\r?\n/).flatMap((l, i) => (hasPlaceholder(l) ? [i + 1] : []));

// The 1-based line of a `<!--` that no `-->` closes, or null. commentSpans() reads the rest of the document as that
// comment, so every check that skips comments skips it too. Read as text, as commentSpans() reads it: one in inline
// code or a fence counts as well, though GitHub shows it.
export function unclosedComment(md) {
  const last = commentSpans(md, { unclosed: true }).at(-1);
  return last && md.indexOf('-->', last[0] + 4) < 0 ? md.slice(0, last[0]).split('\n').length : null;
}
const withoutComments = (md) => replaceComments(md, () => '');

// The text under a heading with this exact title (case-insensitive), up to the next
// heading of the same or a higher level, with HTML comments removed. null if absent.
// A RegExp title matches the whole heading text: /9\.\s+Estimates?/ for a renamed one.
// Comments are removed first, so a heading or an example inside a template comment
// never counts as content.
export const section = (md, title, level) => sectionLines(md, title, level)?.join('\n').trim() ?? null;

// The same section as its lines, as written: nothing trimmed, so a reader that goes by where a line starts
// (a label at the first column) sees the first line's indent too. null if absent.
export function sectionLines(md, title, level) {
  const lines = withoutComments(md).split(/\r?\n/);
  const text = title instanceof RegExp ? title.source : escapeRe(title);
  const heading = new RegExp(`^#{${level}}\\s+(?:${text})\\s*$`, 'i');
  const start = lines.findIndex((l) => heading.test(l.trim()));
  if (start < 0) return null;
  const body = [];
  for (const l of lines.slice(start + 1)) {
    const h = l.match(/^(#{1,6})\s/);
    if (h && h[1].length <= level) break;
    body.push(l);
  }
  return body;
}

// Whether a span section() removes as a comment holds a heading-shaped line (at any indent: section() finds a
// heading by its trimmed line). The span may be a comment, or a `<!--` written as text (in inline code) and a
// `-->` further down: section() cannot tell, and removing it runs one section on into the next. A reader of text
// other people write asks this first, and does not trust the sections of a body where it is true (#189).
export const commentCrossesHeading = (md) =>
  commentSpans(md).some(([start, end]) => md.slice(start, end - 3).split('\n').slice(1).some((l) => /^#{1,6}(?:\s|$)/.test(l.trim())));

// The text a reader sees as prose, roughly: the frontmatter, HTML comments and fenced code blocks removed (an
// unclosed comment or fence runs to the end). Two simple passes, comments then fences, so it misreads a `<!--` in
// inline code, a ` ``` x ``` ` line and a tab-indented fence (dev/features/roadmap-page.md → Known limitations).
// Read through by owner-only views, by DS1 (a milestone's design items and Gate line, the frame's `Front end:` line) and
// by P1 on a pull request's body; nothing that publishes reads through it. Four-space indented code is not removed either (DS1's Known limitations in
// dev/features/design-before-screens.md names what that costs).
export function prose(md, { frontmatter = true, unclosed = true } = {}) {
  const body = frontmatter ? withoutHeader(md) : md;
  const text = replaceComments(body, () => '', { unclosed });
  const out = [];
  let fence = null;
  for (const line of text.split(/\r?\n/)) {
    const mark = line.match(/^\s{0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      if (mark && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = null;
    } else if (mark) fence = mark;
    else out.push(line);
  }
  return out.join('\n');
}

// The `## ` headings a reader sees written more than once, each as the first spelling it was given. A heading counts
// by its text with case, closing `#`s and runs of spaces ignored. Comments, fenced code, four-space and tab
// indented lines, `###` headings and an empty `##` do not count. A leading `---` block is not frontmatter here:
// GitHub shows it, so a heading in it counts. A `<!--` with no `-->` hides nothing: GitHub shows it as text when it
// is mid-line, and a repeat hidden after one would pass, so the headings after it count (a false alarm costs one
// look). Same two-pass limits as prose(); `<!-->` and a backtick fence with a backtick in its info string are two more.
export function repeatedHeadings(md) {
  const seen = new Map();
  for (const line of prose(md, { frontmatter: false, unclosed: false }).split(/\r?\n/)) {
    // Trimmed first, and the closing `#`s cut apart from the title by a scan from the end: a pattern that spans a run of spaces backtracks quadratically on one.
    const m = line.trimEnd().match(/^ {0,3}##(?!#)[ \t]+(\S.*)$/);
    if (!m) continue;
    let end = m[1].length;
    while (end > 0 && m[1][end - 1] === '#') end--;
    const title = end < m[1].length && /[ \t]/.test(m[1][end - 1] ?? '') ? m[1].slice(0, end).trimEnd() : m[1];
    const key = title.replace(/\s+/g, ' ').toLowerCase();
    const was = seen.get(key);
    if (was) was.count++;
    else seen.set(key, { title: title.replace(/\s+/g, ' '), count: 1 });
  }
  return [...seen].filter(([, h]) => h.count > 1).map(([key, h]) => ({ key, title: h.title, count: h.count }));
}

// Like section(), stricter: the heading must start its line (an indented one may be an example in a code block),
// and the section ends at the next heading of the same or a higher level, indented up to three spaces or empty
// (`##`) included, or at a line of only `=` or only `-` (a setext underline or a thematic break, spaces ignored).
// Linear in the text. Pass prose() text when comments and fences should not count. null if absent.
export function strictSection(text, title, level) {
  const lines = text.split(/\r?\n/);
  const heading = new RegExp(`^#{${level}}\\s+${escapeRe(title)}\\s*$`, 'i');
  const start = lines.findIndex((l) => heading.test(l));
  if (start < 0) return null;
  const atx = new RegExp(`^ {0,3}#{1,${level}}(?:\\s|$)`);
  const end = lines.findIndex((l, i) => i > start && (atx.test(l) || (i > start + 1 && /^(?:=+|-+)$/.test(l.replace(/\s+/g, '')))));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

// GitHub renders an empty issue-form field as `_No response_`.
export const isNoResponse = (s) => s === null || s.trim() === '' || /^_No response_$/i.test(s.trim());

// The cells of a table row, trimmed: `| a | b |`, and also `a | b` with the outer pipes left off
// (GitHub renders both). An escaped `\|` stays inside its cell, as `|`.
export const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.replace(/\\\|/g, '|').trim());

// A cell without emphasis, code marks or link syntax: `**M1**` and `[M1](M1.md)` read as `M1`.
export const plain = (c) => c.replace(/\[([^\][]*)\]\([^()]*\)/g, '$1').replace(/[*_`]/g, '').trim();

// A table's |---|---| line, outer pipes optional.
const SEPARATOR = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?$/;

// The first table in a block of text: its header cells (plain) and its body rows (cells). null when
// the text holds no header row over a separator.
export function table(text) {
  const lines = (text ?? '').split(/\r?\n/).map((l) => l.trim());
  const at = lines.findIndex((l, i) => l.includes('|') && (lines[i + 1] ?? '').includes('|') && SEPARATOR.test(lines[i + 1]));
  if (at < 0) return null;
  const rows = [];
  for (const l of lines.slice(at + 2)) {
    if (!l.includes('|')) break;
    rows.push(cells(l));
  }
  return { header: cells(lines[at]).map(plain), rows };
}
