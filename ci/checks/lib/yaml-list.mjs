// A list of flat mappings in the declared YAML subset (D-004): the `ci/exceptions.yaml` shape.
//
//   exceptions:
//     - id: .github/workflows/ci.yml#detect/filter
//       expires: 2026-12-31
//
// An item starts at `- <first key>:`; the other named keys, indented, belong to the latest item.
// Keys not named are ignored, and so is the list's own `exceptions:`/`paths:` line — unless `strict`,
// where any line that is not an item, a named field or a top-level key throws, so a mistyped key can
// never fold its fields into the item above it, a repeated key throws, and so does a second list.
// A line holding a bare carriage return or a Unicode line separator is not read: a reader that splits on
// lines would split it there, so strict throws and the other mode drops it. A quoted scalar is what lies
// between its quotes, a ` #` inside it included; an unquoted one loses a trailing ` # comment`. A value with
// an opening quote and no closing quote throws under strict. There are no escapes. Every pattern here is linear in the line: none puts a
// lazy quantifier before a trailing `\s*$`, which takes time proportional to the square of a run of spaces.
// A top-level key may carry an empty list (`exceptions: []`), which is how a registry with no entries is written.
//
// Strict also holds a file to what a person sees of it (#695). A control character throws anywhere, a comment included;
// any other hidden or formatting character (UNSAFE) throws on a line that is read. YAML's blanks are the space and the
// tab, and JavaScript's `\s` takes more (a no-break space, a thin space): one of those throws where it would be read as
// a blank, and is text like any other between the words of a value. `readBaseList` is strict without these three rules,
// for the copy of a file on the base branch: a pull request that takes such a character out still has to read it.

import { codePoint, UNSAFE } from './report.mjs';

export const skippable = (s) => /^\s*(#.*)?$/.test(s);

const quoted = (s) => s[0] === '"' || s[0] === "'";

// Where a value that opens with a quote closes: the first matching quote with only blanks or a comment after it.
function closing(s) {
  const end = /\s*$|\s+#/y;
  for (let i = s.indexOf(s[0], 1); i > 0; i = s.indexOf(s[0], i + 1)) {
    end.lastIndex = i + 1;
    if (end.test(s)) return i;
  }
  return -1;
}

export function scalar(v = '') {
  const s = String(v).trim();
  const at = quoted(s) ? closing(s) : -1;
  if (at > 0) return s.slice(1, at);
  const hash = s.search(/\s#/);
  return hash < 0 ? s : s.slice(0, hash).trimEnd();
}

// A value that opens with a quote, does not close before its end or a comment, and would be read with that
// one quote left in it. Asked of the raw value: a closed one may hold a lone quote of either kind.
const unclosed = (v) => {
  const s = String(v).trim();
  return quoted(s) && closing(s) < 0 && scalar(s).indexOf(s[0], 1) < 0;
};

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufeff]/;
const TOP_KEY = /^[\w-]+:\s*(\[\s*\])?$/;
const ODD_BLANK = /[\p{Zs}--[\x20]]/gv;

// A list as a person sees it, to say whether an entry was already on the base: no hidden character, an emoji's joiner and
// presentation marks among them, and every blank a space. It decides that alone: what is read stays as written.
const HIDDEN = new RegExp(`${UNSAFE.source}|[\\u200d\\ufe0e\\ufe0f]`, 'gv');
export const asSeen = (s) => s.replace(HIDDEN, '').replace(/\p{Zs}/gu, ' ');

// What one line is read as: nothing, a `- key: value`, an indented `key: value`, or another line.
function parts(line) {
  if (skippable(line)) return ['skip'];
  const text = line.trimEnd();
  const pair = (kind, m) => [kind, m[1], scalar(m[2]), unclosed(m[2])];
  const head = text.match(/^\s*-\s*([\w-]+):\s*(.*)$/);
  if (head) return pair('head', head);
  const field = text.match(/^\s+([\w-]+):\s*(.*)$/);
  if (field) return pair('field', field);
  return TOP_KEY.test(text) ? ['top', text.slice(0, text.indexOf(':'))] : ['other', text];
}

// The first blank of a line that is neither a space nor a tab and is read as one, or null. Each such character is
// swapped for one that is never a blank, and the line is read again: it was text when the reading is the same. The one
// named is found by halves: the last of the shortest run of them, from the line's start, that changes the reading.
function oddBlank(line) {
  const at = [...line.matchAll(ODD_BLANK)].map((m) => m.index);
  if (!at.length) return null;
  const mark = (s) => s.replace(ODD_BLANK, '\ue000');
  const as = mark(JSON.stringify(parts(line)));
  const changes = (n) => mark(JSON.stringify(parts(mark(line.slice(0, at[n - 1] + 1)) + line.slice(at[n - 1] + 1)))) !== as;
  let high = at.length;
  if (!changes(high)) return null;
  for (let low = 0; high - low > 1; ) {
    const n = (low + high) >> 1;
    if (changes(n)) high = n;
    else low = n;
  }
  return line[at[high - 1]];
}

function refuseHidden(line, n) {
  const control = CONTROL.exec(line);
  if (control) throw new Error(`line ${n}: cannot read a line with the control or hidden character ${codePoint(control[0])}; delete it`);
  if (!skippable(line)) {
    const hidden = /[\r\u2028\u2029]/.test(line.trimEnd()) ? null : UNSAFE.exec(line.replace(/\r$/, ''));
    if (hidden) throw new Error(`line ${n}: cannot read a line with the hidden character ${codePoint(hidden[0])}; delete it`);
  }
  const odd = oddBlank(line);
  if (odd) throw new Error(`line ${n}: cannot read the blank ${codePoint(odd)} where a space or the end of a value goes; type a plain space there, or delete it`);
}

/**
 * @param {string} src
 * @param {string[]} keys  the first key opens an item; the rest are its fields
 * @param {{ strict?: boolean, openers?: string[] }} [o]  `openers`: other keys that open an item of their own
 * @returns {Array<Record<string, string> & { line: number }>}  `line` is the item's 1-based line
 */
export const readList = (src, keys, { strict = false, openers = [] } = {}) => read(src, keys, { strict, openers, seen: strict });

/** A list as it stands on the base branch, strict but for what a person cannot see. Only a base's copy is read this way. */
export const readBaseList = (src, keys) => read(src, keys, { strict: true, openers: [], seen: false });

function read(src, [first, ...fields], { strict, openers, seen }) {
  const out = [];
  let cur = null;
  let lists = 0;
  const value = (raw, line) => {
    if (strict && unclosed(raw)) throw new Error(`line ${line}: cannot read a value that opens with a quote and has no closing quote at its end; a quote meant as text goes inside quotes of the other kind`);
    return scalar(raw);
  };
  src.split(/\r?\n/).forEach((line, i) => {
    if (seen) refuseHidden(line, i + 1);
    if (skippable(line)) return;
    line = line.trimEnd();
    if (/[\r\u2028\u2029]/.test(line)) {
      if (strict) throw new Error(`line ${i + 1}: cannot read a line with a line break inside it`);
      return;
    }
    const head = line.match(/^\s*-\s*([\w-]+):\s*(.*)$/);
    if (head && (head[1] === first || openers.includes(head[1]))) {
      cur = { [head[1]]: value(head[2], i + 1), line: i + 1 };
      out.push(cur);
      return;
    }
    const kv = line.match(/^\s+([\w-]+):\s*(.*)$/);
    if (kv && cur && fields.includes(kv[1])) {
      if (strict && kv[1] in cur) throw new Error(`line ${i + 1}: "${kv[1]}" repeated in one item`);
      cur[kv[1]] = value(kv[2], i + 1);
      return;
    }
    const topKey = TOP_KEY.test(line);
    if (strict && topKey && ++lists > 1) throw new Error(`line ${i + 1}: a second list — one per file`);
    if (strict && !topKey) throw new Error(`line ${i + 1}: cannot read "${line.trim()}"`);
  });
  return out;
}
