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

/**
 * @param {string} src
 * @param {string[]} keys  the first key opens an item; the rest are its fields
 * @param {{ strict?: boolean, openers?: string[] }} [o]  `openers`: other keys that open an item of their own
 * @returns {Array<Record<string, string> & { line: number }>}  `line` is the item's 1-based line
 */
export function readList(src, [first, ...fields], { strict = false, openers = [] } = {}) {
  const out = [];
  let cur = null;
  let lists = 0;
  const value = (raw, line) => {
    if (strict && unclosed(raw)) throw new Error(`line ${line}: cannot read a value that opens with a quote and has no closing quote at its end; a quote meant as text goes inside quotes of the other kind`);
    return scalar(raw);
  };
  src.split(/\r?\n/).forEach((line, i) => {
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
    const topKey = /^[\w-]+:\s*(\[\s*\])?$/.test(line);
    if (strict && topKey && ++lists > 1) throw new Error(`line ${i + 1}: a second list — one per file`);
    if (strict && !topKey) throw new Error(`line ${i + 1}: cannot read "${line.trim()}"`);
  });
  return out;
}
