// The names of the tests in a Swift test file (#817), for a record of proof by hand: the function after each `@Test`
// (Swift Testing), and each `func test…(` (XCTest). The file is read as text with nothing stripped, as SK1 reads it
// (skips.mjs), so a commented-out test is named too. An `@Test` with no function that can be named, or a `func test…` whose
// name is not plain letters, digits and `_` before its `(`, makes the file unreadable (decision-defaults §4). So does what
// this reader does not follow between an `@Test` and its function (a raw or multi-line string, `\(`, a regex, a comment in a comment or
// ended by a lone CR), an `@Test` in backticks, after a space or with a comment inside it, and an `@objc(test…)` name on a function not named test. Unseen: a test a macro writes, one a class inherits, one an XCTest suite builds as it runs, one with a comment
// between `func` and its name.

const MARK = /@\s*(?:`?Testing`?\s*\.\s*)?`?Test\b`?/g;
const PLAIN = /^@(?:Testing\s*\.\s*)?Test$/;
const SPLIT = /@\s*(?:`?Testing`?\s*(?:\.\s*)?)?\/[*/]/;
const OBJC = /@objc\s*\(\s*`?test/g;
const XCTEST = /\bfunc\s+`?test/g;
const XCNAME = /func\s+(test[\p{L}\p{N}_]*)\s*\(/uy;
const FUNC = /func\s+(?:`([^`\r\n]+)`|([\p{L}_][\p{L}\p{N}_]*))\s*[(<]/uy;
const WORD = /[\p{L}\p{N}_]/u;

// The first function declared from `at` to `end`, past the strings and comments between an `@Test` and its function (a
// display name can hold the word func). What it cannot follow ends it with none, never at a later function. One pass, so a long file costs its length.
function functionFrom(text, at, end) {
  for (let i = at; i < end; i += 1) {
    if (text.startsWith('#"', i) || text.startsWith('"""', i)) return null;
    if (text[i] === '"') {
      for (i += 1; i < end && text[i] !== '"' && text[i] !== '\n'; i += 1) {
        if (text.startsWith('\\(', i)) return null;
        if (text[i] === '\\') i += 1;
      }
    } else if (text.startsWith('//', i)) {
      while (i < end && text[i] !== '\n') {
        if (text[i] === '\r' && text[i + 1] !== '\n') return null;
        i += 1;
      }
    } else if (text.startsWith('/*', i)) {
      const close = text.indexOf('*/', i + 2);
      if (close < 0 || close >= end || text.slice(i + 2, close).includes('/*')) return null;
      i = close + 1;
    } else if (text[i] === '/') {
      return null;
    } else if (text.startsWith('func', i) && !WORD.test(text[i - 1]) && !WORD.test(text[i + 4] ?? '')) {
      FUNC.lastIndex = i;
      const m = FUNC.exec(text);
      return m ? { name: m[1] ?? m[2], start: i } : null;
    }
  }
  return null;
}

/**
 * @param {string} text
 * @returns {{ names: string[] } | { unreadable: string, func?: boolean }}  `func`: an XCTest method, not an @Test; names in file order; a name two suites share is there twice
 */
export function swiftTestNames(text) {
  const found = new Map();
  const lineOf = (at) => text.slice(0, at).split('\n').length;
  const split = text.search(SPLIT);
  if (split >= 0) return { unreadable: `the attribute at line ${lineOf(split)} has a comment inside it, so this step cannot tell if it is an @Test` };
  const marks = [...text.matchAll(MARK)];
  for (const [i, m] of marks.entries()) {
    if (!PLAIN.test(m[0])) return { unreadable: `the @Test at line ${lineOf(m.index)} is written in backticks or with a space, which this step does not read` };
    const fn = functionFrom(text, m.index + m[0].length, marks[i + 1]?.index ?? text.length);
    if (!fn) return { unreadable: `the @Test at line ${lineOf(m.index)} has no function this step can name` };
    found.set(fn.start, fn.name);
  }
  // XCTest runs a method by its Objective-C name, which the function's own name need not show.
  const renamed = [...text.matchAll(OBJC)];
  for (const [i, m] of renamed.entries()) {
    const fn = functionFrom(text, m.index + m[0].length, renamed[i + 1]?.index ?? text.length);
    if (!fn || !(found.has(fn.start) || fn.name.startsWith('test'))) return { unreadable: `this step cannot read the name of the test function at line ${lineOf(m.index)}`, func: true };
  }
  for (const { index } of text.matchAll(XCTEST)) {
    if (found.has(index)) continue;
    XCNAME.lastIndex = index;
    const name = XCNAME.exec(text)?.[1];
    if (!name) return { unreadable: `this step cannot read the name of the test function at line ${lineOf(index)}`, func: true };
    found.set(index, name);
  }
  return { names: [...found].sort(([a], [b]) => a - b).map(([, name]) => name) };
}
