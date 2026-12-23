// The names of the tests in a Swift test file (dev/features/tests-can-fail.md §3.3, D-067, #817), for a record of proof
// by hand. It searches for every place a test could start (the words `Test` and `objc`, back to an `@`, and the word
// `func`, on to a name) and reads only the forms §3.3 lists. A place it finds that is no listed form makes the whole file
// unreadable, with the line, the reason and the `kind` that picks the advice (mt1-messages.mjs), so a spelling nobody
// listed fails instead of going unseen. It reads text and is no Swift compiler: only a line that starts with `//` is
// stripped, so a mention in another comment or in a string is read as code.

const NAME = /[\p{L}\p{N}_]/u;
const PUNCTUATION = /[!-/:-@[-^`{-~]/;
const BETWEEN = '@()[]<>,:.=!?&|+-*%^~$';
const FORMS = ['@Test', '@Testing.Test', '@Testing::Test'];
const TEST_NAME = /func(?:\r?\n| )+(?:`([^`\r\n]+)`|((?!\p{N})[\p{L}\p{N}_]+))(?:\r?\n| )*[(<]/uy;
const XCTEST_NAME = /func(?:\r?\n| )+(test[\p{L}\p{N}_]*)(?:\r?\n| )*\(/uy;
const BAD_CHARACTER = /[\u2028\u2029]|(?![\t\n\r])\p{Cc}|\r(?!\n)/u;
const codeOf = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;

/**
 * @param {string} source
 * @returns {{ names: string[] } | { unreadable: { line: number, reason: string, kind: string } }}  names in file order, one
 *   two suites share there twice; or the first place in the file that cannot be read
 */
export function swiftTestNames(source) {
  const raw = source.startsWith('\ufeff') ? source.slice(1) : source;
  // A line that is only a comment is read as empty, unless it may end a block comment or hold code in a string.
  const text = raw.replace(/^[ \t]*\/\/[^\n]*/gm, (line) => (/\*\/|\\/.test(line) ? line : ' '.repeat(line.length)));

  let first = null;
  const stop = (at, kind, reason) => {
    if (!first || at < first.at) first = { at, kind, reason };
  };
  const odd = BAD_CHARACTER.exec(raw);
  if (odd) stop(odd.index, 'character', `it holds the character ${codeOf(odd[0])}`);

  const lineOf = (i) => raw.slice(0, i).split('\n').length;
  // The whole character a code unit belongs to, so half of a pair is never judged alone.
  const char = (i) => (/[\udc00-\udfff]/.test(text[i] ?? '') ? text.slice(i - 1, i + 1) : String.fromCodePoint(text.codePointAt(i) ?? 0));
  const inName = (i) => i >= 0 && i < text.length && NAME.test(char(i));
  const passed = (i) => i >= 0 && i < text.length && (text[i] === '`' || !(PUNCTUATION.test(text[i]) || inName(i)));
  const isWord = (i, word) => text.startsWith(word, i) && !inName(i - 1) && !inName(i + word.length);
  const words = (word) => [...text.matchAll(new RegExp(word, 'g'))].map((m) => m.index).filter((i) => isWord(i, word));
  const isComment = (i) => text.startsWith('//', i) || text.startsWith('/*', i);
  const onward = (i) => {
    while (passed(i)) i += 1;
    return i;
  };

  // Back from `i` to the first character the search does not pass, or to a comment that may stand there. `tick` stops at
  // a backtick, which may close a name.
  const back = (i, tick = false) => {
    for (; passed(i) && !(tick && text[i] === '`'); i -= 1) {
      if (text[i] === '\n' && text.slice(text.lastIndexOf('\n', i - 1) + 1, i).includes('//')) return { comment: i };
    }
    return text[i] === '/' && text[i - 1] === '*' ? { comment: i } : { at: i };
  };
  // Before the name in front of a mark. A name here is a run of any characters but spaces, tabs, line ends and ASCII
  // punctuation, or any text on one line between two backticks.
  const beforeName = (from) => {
    let here = back(from, true);
    while (text[here.at] === '`') {
      const open = here.at > 0 ? text.lastIndexOf('`', here.at - 1) : -1;
      if (open >= 0 && !text.slice(open, here.at).includes('\n')) return back(open - 1);
      here = back(here.at - 1, true);
    }
    if (here.comment !== undefined || text[here.at] === '@') return here;
    let i = here.at;
    if (!inName(i)) return {};
    while (i >= 0 && !/[ \t\r\n]/.test(text[i]) && !PUNCTUATION.test(text[i])) i -= 1;
    return back(i);
  };
  const markAt = (i) => (text[i] === '.' ? i : text[i] === ':' && text[i - 1] === ':' ? i - 1 : -1);
  // Where the names and marks before a word start: `{ at }` at an `@`, `{ comment }`, or neither. Each mark is walked once.
  const seen = new Map();
  const origin = (here, marks) => {
    const path = [];
    while (here.at !== undefined && text[here.at] !== '@') {
      const mark = marks ? markAt(here.at) : -1;
      if (mark < 0) here = {};
      else if (seen.has(mark)) here = seen.get(mark);
      else {
        path.push(mark);
        here = beforeName(mark - 1);
      }
    }
    for (const mark of path) seen.set(mark, here);
    return here;
  };
  // Each attribute a word belongs to, with where it starts; a comment that may stand between the parts stops the file.
  const attributes = (word, marks) => words(word).flatMap((w) => {
    const { at, comment } = origin(back(w - 1), marks);
    if (comment !== undefined) stop(comment, 'comment', `a comment stands just before the word \`${word}\``);
    return at === undefined ? [] : [{ at, end: w + word.length }];
  });

  const found = new Map();
  const tests = attributes('Test', true);
  const starts = new Set(tests.map((a) => a.at));
  // The end of the line last looked for, and from where, so many mentions on one long line cost its length once.
  let line = { from: 0, to: -1 };
  // Each line end a search below went over, with the brackets open there and the function that search `got` to with none
  // open. A later search goes on from it the same way; one with other brackets open meets that function inside them.
  const walked = new Map();
  // The function an `@Test` that ends at `i` is on, past what may stand between them.
  const functionAfter = (i) => {
    const from = i;
    let open = 0;
    const got = { at: null };
    const no = (at, reason) => stop(at, 'between', reason);
    const inside = (at) => no(at, 'the word `func` after an `@Test` is inside brackets or after a `.`');
    for (; i < text.length; i += 1) {
      const c = text[i];
      if (c === '\n') {
        const before = walked.get(i);
        if (!before) walked.set(i, { open, got });
        else {
          if (before.open === open) got.at = before.got.at;
          else if (before.got.at !== null) inside(before.got.at);
          return undefined;
        }
      } else if (c === '"') {
        for (i += 1; text[i] !== '"'; i += 1) {
          if (i >= text.length || text[i] === '\n') return no(Math.min(i, text.length - 1), 'a string after an `@Test` does not close on its line');
          if (text[i] !== '\\') continue;
          if (!/["\\'0nrtu]/.test(text[i + 1] ?? '')) return no(i, 'a string after an `@Test` has code or an unknown escape in it');
          i += 1;
        }
      } else if (text.startsWith('//', i)) {
        if (i < line.from || i > line.to) line = { from: i, to: text.indexOf('\n', i) < 0 ? text.length : text.indexOf('\n', i) };
        i = line.to - 1;
      } else if (text.startsWith('/*', i)) {
        const close = text.indexOf('*/', i + 2);
        if (close < 0 || raw.slice(i + 2, close + 1).includes('/*')) return no(i, 'a comment after an `@Test` holds another, or does not close');
        i = close + 1;
      } else if (starts.has(i)) {
        return no(i, `the \`@Test\` on line ${lineOf(from)} meets another before its function`);
      } else if (isWord(i, 'func')) {
        if (open || text[i - 1] === '.') return inside(i);
        got.at = i;
        const next = onward(i + 4);
        if (isComment(next)) return stop(next, 'comment', 'a comment stands between `func` and the name of a test');
        TEST_NAME.lastIndex = i;
        const m = TEST_NAME.exec(text);
        if (!m) return stop(i, 'function', 'the name of a test is not written plainly');
        return found.set(i, m[1] ?? m[2]);
      } else if ('(['.includes(c)) open += 1;
      else if (')]'.includes(c)) open -= 1;
      else if (!/[ \t\r\n]/.test(c) && !BETWEEN.includes(c) && !inName(i)) {
        return no(i, `${c === '`' ? 'a backtick' : /[!-~]/.test(c) ? `"${c}"` : `the character ${codeOf(char(i))}`} stands between an \`@Test\` and its function`);
      }
    }
    return no(from - 1, 'no function comes after an `@Test`');
  };
  for (const { at, end } of tests) {
    // Past the first place that cannot be read, nothing changes the answer.
    if (first && at > first.at) continue;
    if (FORMS.includes(text.slice(at, end))) functionAfter(end);
    else stop(at, 'attribute', 'an `@Test` is written another way than the ones it reads');
  }
  for (const { at, end } of attributes('objc', false)) {
    const next = onward(end);
    if (text[next] === '(') stop(at, 'objc', 'an `@objc` has a name in brackets');
    else if (text.slice(at, end) !== '@objc') stop(at, 'attribute', 'an `@objc` has something between its parts');
    else if (isComment(next)) stop(next, 'comment', 'a comment stands just after an `@objc`');
  }
  for (const at of words('func')) {
    if (found.has(at) || (first && at > first.at)) continue;
    const next = onward(at + 4);
    if (isComment(next)) stop(next, 'comment', 'a comment stands just after the word `func`');
    else if (text.startsWith('test', next) && !inName(next - 1)) {
      XCTEST_NAME.lastIndex = at;
      const m = XCTEST_NAME.exec(text);
      if (m) found.set(at, m[1]);
      else stop(at, 'function', 'the name of a `func test…` is not written plainly');
    }
  }
  if (first) return { unreadable: { line: lineOf(first.at), reason: first.reason, kind: first.kind } };
  return { names: [...found].sort(([a], [b]) => a - b).map(([, name]) => name) };
}
