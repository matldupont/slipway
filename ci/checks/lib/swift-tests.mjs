// The names of the tests in a Swift test file (#817), for a record of proof by hand: the function after each `@Test`
// (Swift Testing), and each `func test…(` (XCTest). The file is read as text with nothing stripped, as SK1 reads it
// (skips.mjs), so a commented-out test is named too. An `@Test` with no function that can be named, or a `func test…` whose
// name is not plain letters, digits and `_` before its `(`, makes the file unreadable (decision-defaults §4). Unseen: a test a macro writes, one a class inherits, one an XCTest suite builds as it runs, one with a comment
// between `func` and its name.

const MARK = /@(?:Testing\s*\.\s*)?Test\b/g;
const XCTEST = /\bfunc\s+`?test/g;
const XCNAME = /func\s+(test[\p{L}\p{N}_]*)\s*\(/uy;
const FUNC = /func\s+(?:`([^`\r\n]+)`|([\p{L}_][\p{L}\p{N}_]*))\s*[(<]/uy;
const WORD = /[\p{L}\p{N}_]/u;

// The first function declared from `at` to `end`, past the strings and comments between an `@Test` and its function (a
// display name can hold the word func). One pass, so a long file costs its length.
function functionFrom(text, at, end) {
  for (let i = at; i < end; i += 1) {
    if (text[i] === '"') {
      for (i += 1; i < end && text[i] !== '"' && text[i] !== '\n'; i += 1) if (text[i] === '\\') i += 1;
    } else if (text.startsWith('//', i)) {
      while (i < end && text[i] !== '\n') i += 1;
    } else if (text.startsWith('/*', i)) {
      const close = text.indexOf('*/', i + 2);
      if (close < 0 || close >= end) return null;
      i = close + 1;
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
  const marks = [...text.matchAll(MARK)];
  for (const [i, m] of marks.entries()) {
    const fn = functionFrom(text, m.index + m[0].length, marks[i + 1]?.index ?? text.length);
    if (!fn) return { unreadable: `the @Test at line ${lineOf(m.index)} has no function this step can name` };
    found.set(fn.start, fn.name);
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
