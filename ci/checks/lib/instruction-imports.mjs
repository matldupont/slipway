// The files the instruction files import (F-19, D-061): `@path` words in each AGENT.md, CLAUDE.md and CLAUDE.local.md at
// any depth, followed to any depth. process/slipway-rules.md makes those files owner-only. Two callers hold them: the pull
// request check (gate-files.mjs `changes()`) counts each as a gate file, and the Stop hook's docs-only path
// (process/harness/hooks/stop-verify.mjs) takes the full gate when one changes.
//
// A pure walker. The caller hands it a tree: `paths` (every path it knows), `kindOf(path)` and `textOf(path)`. It reads
// each `@` word by the grammar dev/features/instruction-imports.md writes down, and counts every reading that grammar
// gives: for its Acceptance's examples, checked against Claude Code 2.1.322, more paths than Claude Code imports, never
// fewer. A word it cannot read plainly throws an ImportError, and each caller reads that
// as "cannot tell": P1 goes red, the Stop hook takes the full path. No word reaches a command: paths are only compared,
// and looked up in the tree the caller gives.

export const ROOT_NAMES = ['agent.md', 'claude.md', 'claude.local.md'];
export const MAX_FILES = 500;
// The longest word the reader reads, in characters: a longer one fails closed.
export const MAX_WORD = 4096;
// The work the reader does before it fails closed: characters of text it scans and of paths it builds and looks up,
// summed. A few thousand ordinary imports use a small part of it; text made to slow the reader down reaches it in
// seconds.
export const MAX_WORK = 4_000_000;

// The same fold as gate-files.mjs `canonical` (a case-insensitive disk), one folder name at a time. Not imported from it:
// gate-files.mjs imports this file.
const fold = (s) => s.normalize('NFKC').toLowerCase();

// One error the walk found. `files` are the files a repair changes, the first named in the message: the file that holds
// the word; a root that is not a file; for a file that cannot be read, it and every file that imports it; past the cap,
// every file read and the first file past it; past the work limit, every file read or queued. The walk goes on after an error and throws at the end, so `partial` is all it
// counted and `errors` is every error it found; only the cap and the work limit stop it early. `files` is the first
// error's. P1 forgives a throw away from the head only for a pull request that changes a file of each error.
export class ImportError extends Error {
  constructor(files, message) {
    super(`${files[0].replace(UNSHOWN, '?')}: ${message}`);
    this.files = files;
    this.partial = [];
    this.errors = [this];
  }
}
class OverWork extends Error {}

// The word after an `@`: up to white space, `\ ` a space inside it.
const WORD = /^(?:\\ |\S)+/;
// Every word, overlapping ones too: an `@` inside an earlier word (`**@a.md**@b.md`, `[@a](@b)`) starts its own. An `@`
// after an ASCII letter or digit starts none (`me@x.md`), unless the run of text before it already holds an `@`
// (`ops@corp.io@docs/x.md`, where markdown can end the address before the second `@`). Yields `{ word, long }`: `long`
// when the word runs past MAX_WORD. `spend` is charged for every character scanned.
function* words(text, spend) {
  spend(text.length);
  let space = -1; // the last white space before the `@`
  let at = -1; // the last `@` before it
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) space = i;
    if (ch !== '@') continue;
    const glued = i > 0 && /[A-Za-z0-9]/.test(text[i - 1]);
    const prev = at;
    at = i;
    if (glued && prev <= space) continue;
    const m = text.slice(i + 1, i + 2 + MAX_WORD).match(WORD);
    spend(m ? m[0].length + 1 : 1);
    if (m) yield { word: m[0].slice(0, MAX_WORD), long: m[0].length > MAX_WORD };
  }
}
// The characters that end a path in prose or markdown: a word cut at each is a candidate too.
const CUT = /[`'"()<>[\]{},;:!?*_\\]/g;
// A word in a message is data: no control, line-separator or direction marks reach the log.
const UNSHOWN = /[\u0000-\u001f\u007f-\u009f\u061c\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const shown = (s) => JSON.stringify(s.slice(0, 80).replace(UNSHOWN, '?'));

// The candidates one word gives, each `{ c, strict }`: the word (its `\ ` a space, and as written) and the word cut at
// its first `#` (an anchor) are strict; the word cut at each prose or markdown mark, and any with trailing dots and
// commas taken off, are not. Each reading is also read with white space trimmed from both ends, as Claude Code trims a
// path: a `\ ` that runs into markup (`@a.md\ **b**`) ends its cut reading in a space. A cut past the anchor holds it,
// so the anchor cut covers it. Empty ones are dropped.
const trimDots = (c) => {
  let end = c.length;
  while (end > 0 && (c[end - 1] === '.' || c[end - 1] === ',' || /\s/.test(c[end - 1]))) end--; // trimmed too, in one pass
  return c.slice(0, end);
};
export function candidates(word) {
  const unesc = word.replace(/\\ /g, ' ');
  const out = new Map();
  const add = (c, strict) => {
    if (c) out.set(c, out.get(c) || strict);
  };
  const anchor = unesc.split('#')[0];
  for (const c of [unesc, word, anchor]) {
    add(c, true);
    add(c.trim(), true);
  }
  for (const m of unesc.matchAll(CUT)) {
    const c = unesc.slice(0, m.index);
    add(c, false);
    add(c.trim(), false);
  }
  for (const c of [...out.keys()]) add(trimDots(c), false);
  return [...out].map(([c, strict]) => ({ c, strict }));
}
// What candidates() costs to build, charged before it runs: one copy of the word for each reading it can give.
const candidateCost = (word) => word.length * (12 + 4 * (word.match(CUT) ?? []).length);

const lastName = (path) => path.slice(path.lastIndexOf('/') + 1);
// The fixture folder is matched as written: a name that only folds to it is another folder on disk, and its files are roots.
export const isRoot = (path) => ROOT_NAMES.includes(fold(lastName(path))) && !path.startsWith('ci/fixtures/');

// The imported paths, sorted. Throws ImportError on what it cannot read plainly.
export function importsOf({ paths, kindOf, textOf }) {
  let work = 0;
  const spend = (n) => {
    work += n;
    if (work > MAX_WORK) throw new OverWork();
  };
  // A case-insensitive disk opens `Docs/A.md` as `docs/a.md`: a name the tree holds in another case is looked up as the
  // tree spells it, as is a name in another Unicode form. Each folder's names are indexed by their fold.
  const names = new Map(); // a folder as the tree spells it -> (a folded name -> its spellings there)
  for (const p of paths) {
    const segs = p.split('/');
    let base = '';
    for (const seg of segs) {
      if (!names.has(base)) names.set(base, new Map());
      const here = names.get(base);
      const key = fold(seg);
      if (!here.has(key)) here.set(key, new Set());
      here.get(key).add(seg);
      base = base ? `${base}/${seg}` : seg;
    }
  }

  // One path walked exactly, folder by folder: the kind of what it names, and where a link or a non-folder stops it.
  const walked = new Map();
  const walk = (path) => {
    if (walked.has(path)) return walked.get(path);
    let r = { k: 'dir', at: '' }; // the root itself
    const segs = path.split('/');
    for (let i = 0, at = ''; i < segs.length; i++) {
      at = at ? `${at}/${segs[i]}` : segs[i];
      spend(at.length + 1); // each lookup reads the whole path so far
      const k = kindOf(at);
      const last = i === segs.length - 1;
      if (k === 'link' || k === 'other') r = { k, at, last };
      else if (k === 'missing' || (k === 'file' && !last)) r = { k: 'missing' }; // a file nobody has, or a path under a file
      else if (last) r = { k, at };
      else continue;
      break;
    }
    walked.set(path, r);
    return r;
  };

  // Every way the tree spells `path`, folder by folder: the path as written, and each spelling the tree holds in another
  // case or form, each followed apart. Below a folder the tree does not hold, the rest of the path is as written.
  const spelled = new Map();
  const spellings = (path) => {
    if (spelled.has(path)) return spelled.get(path);
    const segs = path.split('/');
    const out = [];
    const go = (base, i) => {
      spend(base.length + 1);
      const here = names.get(base);
      if (i === segs.length || !here) {
        const p = i === segs.length ? base : [base, ...segs.slice(i)].filter(Boolean).join('/');
        spend(p.length + 1);
        out.push(p);
        return;
      }
      for (const s of new Set([segs[i], ...(here.get(fold(segs[i])) ?? [])])) go(base ? `${base}/${s}` : s, i + 1);
    };
    go('', 0);
    spelled.set(path, out);
    return out;
  };

  const counted = new Set();
  const importers = new Map(); // a file read -> the set of files that import it
  const queue = paths.filter(isRoot);
  const roots = queue.length;
  const queued = new Set(queue);
  const errors = [];
  const unreadable = [];

  // One resolved path. It counts whatever it names, as the path is written and as the tree spells it (a case-insensitive
  // disk, another Unicode form). A file is queued to be read. A reading from the file's own folder (`own`) fails closed on
  // a link or anything that is neither a file nor a folder, as Claude Code reads through a link; a folder fails it only
  // for a `strict` reading (the whole word, or its anchor cut), as Claude Code reads no folder (D3 of the F-19 review). A
  // reading from the root is Claude Code's never: what it names is counted, and never fails.
  const take = (path, from, word, { strict, own }) => {
    const fail = (why) => errors.push(new ImportError([from], `the import @${shown(word)} ${why}. Write it as a plain path inside the repository, or take it out`));
    // P1 compiles each path as a glob, where `*` would hold every file: a path with one, as written or as the tree spells
    // it, is not counted, and from the file's own folder it fails closed on anything the tree holds on its way, a link or
    // a non-folder that stops the walk included.
    const star = path.includes('*');
    if (!star) counted.add(path);
    const tries = [path, ...spellings(path).filter((p) => p !== path)];
    spend(tries.length);
    for (const r of tries.map(walk)) {
      if (r.k === 'missing') continue;
      if (star || r.at.includes('*')) {
        if (own) fail('names a path with * in it, which the check cannot hold');
        continue;
      }
      counted.add(r.at);
      if (r.k === 'file') {
        if (!queued.has(r.at)) {
          queued.add(r.at);
          queue.push(r.at);
        }
        if (!importers.has(r.at)) importers.set(r.at, new Set());
        importers.get(r.at).add(from);
      } else if (r.k === 'link' && own) fail(r.last ? 'is a symlink' : `goes through a symlink (${shown(r.at)})`);
      else if (r.k === 'other' && own) fail(r.last ? 'is not a regular file' : `goes through something that is not a folder (${shown(r.at)})`);
      else if (r.k === 'dir' && strict) fail('is a folder');
    }
  };

  // A reading resolved against a folder, `..` by `..`: the path, whether it leaves the repository, and a link or
  // non-folder a `..` steps back out of (`link/../x.md`), which a disk resolves through the link.
  const resolve = (dir, c) => {
    const stack = dir ? dir.split('/') : [];
    let through = null;
    for (const seg of c.split('/')) {
      if (seg === '' || seg === '.') continue;
      if (seg !== '..') {
        stack.push(seg);
        continue;
      }
      if (!stack.length) return { escapes: true };
      const here = stack.join('/');
      const tries = [here, ...spellings(here).filter((p) => p !== here)];
      spend(tries.length);
      for (const r of tries.map(walk)) {
        if (!through && (r.k === 'link' || r.k === 'other')) through = r.at;
      }
      stack.pop();
    }
    return { path: stack.join('/'), through };
  };

  try {
    for (let i = 0; i < queue.length; i++) {
      const file = queue[i];
      // The cap counts distinct imported files, each read once; the roots are not counted.
      if (i - roots >= MAX_FILES) {
        errors.push(new ImportError([file, ...queue.slice(0, i)], `the instruction files import more than ${MAX_FILES} files, more than the reader follows. Import fewer`));
        break;
      }
      if (i < roots && kindOf(file) !== 'file') {
        errors.push(new ImportError([file], 'this instruction file is a symlink or not a regular file, so what it imports cannot be read. Make it a regular file; to share another file, write an @ line in it that imports that file (D-061)'));
        continue;
      }
      let text;
      try {
        text = textOf(file);
      } catch {
        unreadable.push(file); // its error is built at the end, when every file that imports it is known
        continue;
      }
      const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
      const seen = new Set();
      let long = false;
      for (const w of words(text, spend)) {
        const { word } = w;
        if (w.long) {
          // One error for the file, whose other words are still read.
          if (!long) errors.push(new ImportError([file], `the import @${shown(word)} is longer than ${MAX_WORD} characters, more than the reader follows. Shorten it, or take it out`));
          long = true;
          continue;
        }
        if (seen.has(word)) continue;
        seen.add(word);
        spend(candidateCost(word));
        for (const { c, strict } of candidates(word)) {
          spend(c.length);
          if (c.startsWith('~/') || c.startsWith('/')) continue; // a home or absolute path: not followed (D-061)
          const own = resolve(dir, c);
          if (own.escapes) {
            errors.push(new ImportError([file], `the import @${shown(word)} leaves the repository. Write it as a plain path inside the repository, or take it out`));
            continue;
          }
          if (own.through) {
            errors.push(new ImportError([file], `the import @${shown(word)} steps back out of a symlink or something that is not a folder (${shown(own.through)}). Write it as a plain path inside the repository, or take it out`));
            continue;
          }
          take(own.path, file, word, { strict, own: true });
          // The root reading is an over-count: never strict, never failing, and dropped when it leaves the root.
          if (dir) {
            const root = resolve('', c);
            if (!root.escapes && root.path !== own.path) take(root.path, file, word, { strict: false, own: false });
          }
        }
      }
    }
  } catch (err) {
    if (!(err instanceof OverWork)) throw err;
    errors.push(new ImportError([...queue], 'the instruction files hold more import text than the reader follows. Import fewer files, or write shorter @ words'));
  }
  for (const file of unreadable) errors.push(new ImportError([file, ...(importers.get(file) ?? [])], 'this file is imported, but it could not be read'));
  if (errors.length) {
    const first = errors[0];
    first.errors = errors;
    first.partial = [...counted].sort();
    throw first;
  }
  return [...counted].sort();
}

// A tree read from git at `rev`, for importsOf. `run(args)` runs git and returns its stdout, throwing on failure.
// `git ls-tree -r` lists files, symlinks (120000) and submodules (160000); a folder is any prefix of one.
export function gitTree(run, rev) {
  const mode = new Map();
  const dirs = new Set();
  for (const line of run(['ls-tree', '-r', '-z', '--full-tree', rev]).split('\0')) {
    if (!line) continue;
    const tab = line.indexOf('\t');
    const path = line.slice(tab + 1);
    mode.set(path, line.slice(0, 6));
    const segs = path.split('/');
    for (let i = 1; i < segs.length; i++) dirs.add(segs.slice(0, i).join('/'));
  }
  const kindOf = (p) => {
    if (p === '') return 'dir';
    const m = mode.get(p);
    if (m === '100644' || m === '100755') return 'file';
    if (m === '120000') return 'link';
    if (m !== undefined) return 'other';
    return dirs.has(p) ? 'dir' : 'missing';
  };
  return { paths: [...mode.keys()], kindOf, textOf: (p) => run(['show', `${rev}:${p}`]) };
}
