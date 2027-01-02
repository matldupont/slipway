#!/usr/bin/env node
// The list reader behind the exception registry, the ownership map and the sync manifest
// (ci/checks/lib/yaml-list.mjs): linear on a hostile line, and strict about a line that is not an item.
// Internal: `pnpm meta` runs it in slipway, never in a project.

import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { loadRegistry } from '../ci/checks/lib/exceptions.mjs';
import { readBaseList, readList, scalar } from '../ci/checks/lib/yaml-list.mjs';

const KEYS = ['id', 'expires', 'reason', 'owner'];
const ENTRY = '  - id: a\n    reason: why\n    owner: me\n    expires: 2099-01-01\n';

test('a value followed by 400,000 spaces and a character is read in under 3 seconds', () => {
  const run = ' '.repeat(400000);
  for (const src of [`exceptions:\n  - id: a\n    expires: 2099-01-01${run}x\n`, `exceptions:\n  - id: a${run}x\n`, `  - id: a\n    reason: b # c${run}x\n`]) {
    for (const strict of [false, true]) {
      const t = Date.now();
      try {
        readList(src, KEYS, { strict });
      } catch {
        // an unreadable line may throw; it must still be quick
      }
      assert.ok(Date.now() - t < 3000, `strict ${strict} took ${Date.now() - t} ms`);
    }
  }
  for (const raw of [`value${run}x`, `"a"${run}x`, `"${'" '.repeat(200000)}x`]) {
    const t = Date.now();
    scalar(raw);
    assert.ok(Date.now() - t < 3000, 'scalar');
  }
});

test('a trailing comment, quotes and a lone trailing carriage return read as before', () => {
  assert.equal(scalar('a # note'), 'a');
  assert.equal(scalar('a#b'), 'a#b');
  assert.equal(scalar('"a b" # c'), 'a b');
  assert.equal(scalar('#x'), '#x');
  const [e] = readList(`exceptions:\n  - id: a # c\r\n    expires: 2099-01-01\r`, KEYS, { strict: true });
  assert.deepEqual([e.id, e.expires, e.line], ['a', '2099-01-01', 2]);
});

test('a quoted value keeps a " #" inside it, and loses only the comment after its closing quote', () => {
  for (const [raw, want] of [
    ['"a # b"', 'a # b'],
    ["'a # b' # c", 'a # b'],
    ['"see PR #12 for it"', 'see PR #12 for it'],
    ['"see the "PR #3" now" # "c"', 'see the "PR #3" now'],
    ["'it's # 1'", "it's # 1"],
    ['""', ''],
    ['"a" b', '"a" b'],
    [`"'tis ours"`, "'tis ours"],
    [`"'tis # c"`, "'tis # c"],
    [`'"a'`, '"a'],
    [`"'"`, "'"],
  ]) {
    assert.equal(scalar(raw), want, raw);
    const [e] = readList(`exceptions:\n  - id: ${raw}\n    reason: ${raw}\n`, KEYS, { strict: true });
    assert.deepEqual([e.id, e.reason], [want, want], raw);
  }
});

test('strict throws and names the line for an opening quote not closed at the value\'s end', () => {
  for (const raw of ['"a', "'a # b", '"a # b" c', '"', "'tis # c"]) {
    assert.throws(() => readList(`exceptions:\n  - id: ${raw}\n`, KEYS, { strict: true }), /line 2: cannot read a value that opens with a quote/, raw);
    assert.throws(() => readList(`exceptions:\n  - id: a\n    reason: ${raw}\n`, KEYS, { strict: true }), /line 3: cannot read a value that opens with a quote/, raw);
    assert.equal(readList(`exceptions:\n  - id: ${raw}\n`, KEYS).length, 1, raw);
  }
  assert.throws(() => readList("exceptions:\n  - id: 'tis\n", KEYS, { strict: true }), /quotes of the other kind/);
  assert.equal(readList('exceptions:\n  - id: a "b\n    reason: don\'t # c\n', KEYS, { strict: true })[0].reason, "don't");
});

test('strict reads the registry every project ships: an empty list, and the entries its header describes', () => {
  assert.deepEqual(readList('# none yet\nexceptions: []\n', KEYS, { strict: true }), []);
  assert.deepEqual(readList('exceptions:\n', KEYS, { strict: true }), []);
  const [e] = readList(`# header\n#   - id: x\nexceptions:\n${ENTRY}`, KEYS, { strict: true });
  assert.deepEqual([e.id, e.reason, e.owner, e.expires, e.line], ['a', 'why', 'me', '2099-01-01', 4]);
});

test('strict throws and names the line for a mistyped first key', () => {
  assert.throws(() => readList(`exceptions:\n  - idd: a\n    expires: 2099-01-01\n`, KEYS, { strict: true }), /line 2: cannot read "- idd: a"/);
});

test('strict throws and names the line for a mistyped key after the first', () => {
  assert.throws(() => readList(`exceptions:\n${ENTRY}    expirse: 2099-01-01\n`, KEYS, { strict: true }), /line 6: cannot read "expirse: 2099-01-01"/);
});

test('strict throws and names the line for a carriage return or a line separator inside a line', () => {
  assert.throws(() => readList('exceptions:\n  - id: a\r  - id: b\n', KEYS, { strict: true }), /line 2: cannot read a line with a line break/);
  assert.throws(() => readList('exceptions:\n  - id: a     expires: 2099-01-01\n', KEYS, { strict: true }), /line 2:/);
});

test('without strict, a line it cannot read is still dropped, as it always was', () => {
  const got = readList(`exceptions:\n  - idd: a\n  - id: b\n    expirse: 1\n    expires: 2099-01-01\n`, KEYS);
  assert.deepEqual(got.map((e) => [e.id, e.expires]), [['b', '2099-01-01']]);
});

test('loadRegistry names the file and the line, and reads a missing or empty registry as no entries', () => {
  const dir = mkdtempSync(join(tmpdir(), 'yl-'));
  try {
    assert.deepEqual(loadRegistry(join(dir, 'none.yaml')), []);
    writeFileSync(join(dir, 'ok.yaml'), `exceptions:\n${ENTRY}`);
    assert.equal(loadRegistry(join(dir, 'ok.yaml'))[0].id, 'a');
    writeFileSync(join(dir, 'bad.yaml'), `exceptions:\n${ENTRY}    expirse: 2099-01-01\n`);
    assert.throws(() => loadRegistry(join(dir, 'bad.yaml')), /^Error: ci\/exceptions\.yaml: line 6: cannot read/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('openers: a named key opens an item of its own in that call only, and is refused in any other', () => {
  const src = 'exceptions:\n  - limit: 5\n  - id: a\n    expires: 2099-01-01\n';
  const got = readList(src, KEYS, { strict: true, openers: ['limit'] });
  assert.deepEqual(got.map((e) => [e.limit, e.id, e.line]), [['5', undefined, 2], [undefined, 'a', 3]]);
  assert.throws(() => readList(src, KEYS, { strict: true }), /cannot read/);
});

// #695. Written as escapes: none of these shows in an editor.
const BLANKS = ['\u00a0', '\u1680', '\u2000', '\u2009', '\u200a', '\u202f', '\u205f', '\u3000'];
const strict = (src) => readList(src, KEYS, { strict: true });
const code = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const named = (line, c) => (e) => {
  assert.ok(e.message.startsWith(`line ${line}: cannot read`) && e.message.includes(code(c)) && !e.message.includes(c), JSON.stringify(e.message));
  assert.match(e.message, /delete it/);
  return true;
};

test('strict names the line and the code of a blank that is no space or tab, wherever it would be read as one', () => {
  for (const c of BLANKS) {
    for (const [line, src] of [
      [2, `exceptions:\n  - id: a${c}#b\n`],
      [2, `exceptions:\n  - id: a${c}\n`],
      [2, `exceptions:\n  - id: a${c}  # note\n`],
      [2, `exceptions:\n  - id: a ${c} # note\n`],
      [2, `exceptions:\n  - id:${c}a\n`],
      [2, `exceptions:\n  - id: ${c}"a"\n`],
      [2, `exceptions:\n  - id: "a"${c}# note\n`],
      [2, `exceptions:\n  -${c}id: a\n`],
      [2, `exceptions:\n ${c}- id: a\n`],
      [3, `exceptions:\n  - id: a\n${c}   reason: why\n`],
      [1, `exceptions:${c}[]\n`],
      [1, `exceptions: [${c}]\n`],
      [1, `exceptions:${c}\n`],
      [1, `${c}# note\nexceptions: []\n`],
    ]) assert.throws(() => strict(src), named(line, c), `${code(c)} ${JSON.stringify(src)}`);
  }
});

test('strict still throws for an opening quote with no closing one, after any blank', () => {
  for (const c of BLANKS) for (const raw of [`${c}"a`, `${c}"a # b`, `"a${c}# b`]) assert.throws(() => strict(`exceptions:\n  - id: ${raw}\n`), /^Error: line 2: cannot read/, `${code(c)} ${JSON.stringify(raw)}`);
});

test('a blank between the words of a value, in quotes or in a comment is text', () => {
  for (const c of BLANKS) {
    const [e] = strict(`# \u00e0 faire${c}: voir${c}\nexceptions:\n  - id: a # une note${c}!\n    reason: \u00e0 faire${c}: voir la suite # fin\n    owner: "${c}moi${c}"\n`);
    assert.deepEqual([e.id, e.reason, e.owner], ['a', `\u00e0 faire${c}: voir la suite`, `${c}moi${c}`], code(c));
  }
});

test('strict names the line and the code of a control character, in a comment too, and of a byte-order mark', () => {
  for (const c of ['\0', '\x07', '\v', '\f', '\x1b', '\x7f', '\x85', '\ufeff']) {
    assert.throws(() => strict(`# note${c}\nexceptions: []\n`), named(1, c), code(c));
    assert.throws(() => strict(`exceptions:\n  - id: a${c}\n`), named(2, c), code(c));
  }
  assert.throws(() => strict('\ufeffexceptions: []\n'), named(1, '\ufeff'));
  assert.throws(() => strict('\ufeff# note\nexceptions: []\n'), named(1, '\ufeff'));
});

test('a line break inside a line is refused on the base too, with text after it or in a comment line; at the end of another line only the head refuses it', () => {
  const windows = '# note\r\nexceptions:\r\n\r\n \r \r\n  - id: a\r\n    reason: why\r\n';
  const base = (src) => readBaseList(src, KEYS);
  const ids = (read, line) => read(`exceptions:\n${line}\n`).map((e) => e.id);
  for (const read of [strict, base]) {
    assert.deepEqual(read(windows).map((e) => [e.id, e.reason, e.line]), [['a', 'why', 5]]);
    assert.deepEqual(ids(read, '  - id: a\r\r'), ['a'], 'a carriage return that is the last character of its line');
    for (const c of ['\r', '\u2028', '\u2029']) {
      for (const line of [`# no${c}te`, `  - id: a${c}b`, `  - id: a ${c} b`, `  - id: a${c}# note`, `${c}  - id: a`]) assert.throws(() => read(`exceptions:\n${line}\n`), /^Error: line 2: cannot read a line with a line break inside it/, JSON.stringify(line));
      for (const line of [`# note${c} `, `# note${c}${c}`]) assert.throws(() => read(`exceptions:\n${line}\n`), /^Error: line 2: cannot read/, JSON.stringify(line));
      for (const line of [` ${c} `, ` ${c}# note`]) assert.deepEqual(ids(read, line), [], JSON.stringify(line));
    }
  }
  for (const c of ['\r', '\u2028', '\u2029']) {
    assert.throws(() => strict(`exceptions:\n  - id: a${c} \n`), named(2, c), code(c));
    assert.deepEqual(ids(base, `  - id: a${c} `), ['a'], code(c));
  }
});

test('strict names the line and the code of a hidden character on a line it reads; a comment and an emoji may hold theirs', () => {
  for (const c of ['\u200b', '\u202e', '\u2066', '\u00ad', '\u2060', '\u2800']) {
    assert.throws(() => strict(`exceptions:\n  - id: a${c}b\n`), named(2, c), code(c));
    assert.throws(() => strict(`exceptions:\n  - id: a # note${c}\n`), named(2, c), code(c));
    assert.deepEqual(strict(`# note${c}\nexceptions: []\n`), [], code(c));
  }
  const emoji = '\u{1f469}\u200d\u{1f4bb} \u2764\ufe0f';
  assert.equal(strict(`exceptions:\n  - id: a\n    reason: ${emoji}\n`)[0].reason, emoji);
});

test('a line or paragraph separator at the end of a line strict reads is refused like one inside it', () => {
  for (const c of ['\u2028', '\u2029']) {
    for (const end of ['', ' ', '\r']) assert.throws(() => strict(`exceptions:\n  - id: a${c}${end}\n`), named(2, c), code(c));
    assert.throws(() => strict(`exceptions:\n  - id: a${c}b\n`), /line 2: cannot read a line with a line break/);
  }
});

test('the blank named is one that is read as a blank, however many others stand in the words before it', () => {
  const words = 'mot\u00a0'.repeat(80);
  assert.throws(() => strict(`exceptions:\n  - id: a\n    reason: ${words}fin\u3000\n`), named(3, '\u3000'));
  assert.throws(() => strict(`exceptions:\n  - id: a\n    reason: ${words}fin\u2009# ${words}\n`), named(3, '\u2009'));
  assert.equal(strict(`exceptions:\n  - id: a\n    reason: ${words}fin\n`)[0].reason, `${words}fin`);
});

test('a line with 200,000 blanks that are no space is answered in under 3 seconds', () => {
  for (const src of [`exceptions:\n  - id: a${'\u00a0'.repeat(200000)}x\n`, `exceptions:\n  - id: a${'\u00a0'.repeat(200000)}\n`]) {
    const t = Date.now();
    try {
      strict(src);
    } catch {
      // the second one throws
    }
    assert.ok(Date.now() - t < 3000, `took ${Date.now() - t} ms`);
  }
});

test('readBaseList reads what strict read before it refused a character, and is strict about the rest', () => {
  for (const c of [...BLANKS, '\ufeff']) assert.deepEqual(readBaseList(`# note\0\nexceptions:\n  - id: a${c}\n    reason: b${c}# c\n`, KEYS).map((e) => [e.id, e.reason]), [['a', 'b']], code(c));
  assert.throws(() => readBaseList('exceptions:\n  - idd: a\n', KEYS), /line 2: cannot read/);
  assert.throws(() => readBaseList('exceptions:\n  - id: "a\n', KEYS), /line 2: cannot read a value that opens with a quote/);
});

test('only the two reads of the base branch\'s copy use readBaseList', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const files = ['ci', 'scripts', 'process', '.claude/skills'].flatMap((d) => readdirSync(join(root, d), { recursive: true }).map((f) => join(d, f)).filter((f) => /\.[mc]?[jt]s$/.test(f) && !/\.test\.mjs$|node_modules/.test(f)));
  const calls = files.flatMap((f) => readFileSync(join(root, f), 'utf8').split('\n').filter((l) => l.includes('readBaseList') && !l.startsWith('import ') && !l.startsWith('//')).map((l) => `${f}: ${l.trim()}`));
  assert.deepEqual(calls.sort(), [
    'ci/checks/lib/tests-by-hand.mjs: entries = base ? readBaseList(text, KEYS) : readList(text, KEYS, { strict: true });',
    'ci/checks/lib/yaml-list.mjs: export const readBaseList = (src, keys) => read(src, keys, { strict: true, openers: [], seen: false });',
    'ci/mutation.mjs: return readBaseList(fromFirstLine(text), ENTRY_KEYS);',
  ]);
  const byHand = files.flatMap((f) => readFileSync(join(root, f), 'utf8').split('\n').filter((l) => /baseRegistryOf\(|readByHand\(.*base: true/.test(l)).map((l) => l.trim()));
  assert.deepEqual(byHand.sort(), ['before = baseRegistryOf(registryText(top, record.base, { base: true }));', 'before = readByHand(baseText, { base: true }).map(wholeEntry);']);
});
