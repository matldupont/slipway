// The files the instruction files import (F-19, D-061): `@path` words in each AGENT.md, CLAUDE.md and CLAUDE.local.md at
// any depth, followed to any depth. process/slipway-rules.md makes those files owner-only. Two callers hold them: the pull
// request check (gate-files.mjs `changes()`) counts each as a gate file, and the Stop hook's docs-only path
// (process/harness/hooks/stop-verify.mjs) takes the full gate when one changes.
//
// A pure walker. The caller hands it a tree: `paths` (every path it knows), `kindOf(path)` and `textOf(path)`. It reads
// each `@` word as Claude Code reads it, and counts more paths than Claude Code imports, never fewer (dev/features/
// instruction-imports.md → The grammar). A word it cannot read plainly throws an ImportError, and each caller reads that
// as "cannot tell": P1 goes red, the Stop hook takes the full path. No word reaches a command: paths are only compared,
// and looked up in the tree the caller gives.

import { posix } from 'node:path';

export const ROOT_NAMES = ['agent.md', 'claude.md', 'claude.local.md'];
export const MAX_FILES = 500;

// The same fold as gate-files.mjs `canonical` (a case-insensitive disk). Not imported from it: gate-files.mjs imports
// this file.
const fold = (s) => s.normalize('NFKC').toLowerCase();

// One error the walk found. `files` are the files a repair changes, the first named in the message: the file that holds
// the word; a root that is not a file; for a file that cannot be read, it and every file that imports it; past the cap,
// every file read. The walk goes on after an error and throws at the end, so `partial` is all it counted and `errors` is
// every error it found; only the cap stops it early. `files` is the first error's. P1 forgives a throw away from the head
// only for a pull request that changes a file of each error.
export class ImportError extends Error {
  constructor(files, message) {
    super(`${files[0].replace(UNSHOWN, '?')}: ${message}`);
    this.files = files;
    this.partial = [];
    this.errors = [this];
  }
}

// An `@` that follows no ASCII letter or digit (so an email address is no word), then the word: up to white space, `\ `
// a space inside it. Markup before the `@` (`**@x**`, `>@x`, `[@x](y)`) still starts one (D2 of the F-19 review).
const WORD = /^(?:\\ |\S)+/;
// Every word, overlapping ones too: an `@` inside an earlier word (`**@a.md**@b.md`, `[@a](@b)`) starts its own.
function* words(text) {
  for (let i = text.indexOf('@'); i !== -1; i = text.indexOf('@', i + 1)) {
    if (i > 0 && /[A-Za-z0-9]/.test(text[i - 1])) continue;
    const m = text.slice(i + 1, i + 1 + 4096).match(WORD);
    if (m) yield m[0];
  }
}
// The first character that ends a path in prose: a word cut here is a candidate too.
const CUT = /[`'"()<>[\]{},;:!?*\\]/;
// A word in a message is data: no control, line-separator or direction marks reach the log.
const UNSHOWN = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const shown = (s) => JSON.stringify(s.slice(0, 80).replace(UNSHOWN, '?'));

// The candidates one word gives, each `{ c, strict }`: the word (its `\ ` a space, and as written) and the word cut at its
// first `#` (an anchor) are strict; the word cut at its first prose mark, and any with trailing dots and commas taken off,
// are not. Empty ones are dropped, and so is a reading with `*`: P1 compiles each path as a glob, where `*` would hold
// every file. Its cut reading counts.
export function candidates(word) {
  const unesc = word.replace(/\\ /g, ' ');
  const out = new Map();
  const add = (c, strict) => {
    if (c && !c.includes('*')) out.set(c, out.get(c) || strict);
  };
  for (const c of [unesc, word, unesc.split('#')[0]]) add(c, true);
  add(unesc.split(CUT)[0], false);
  for (const c of [...out.keys()]) add(c.replace(/[.,]+$/, ''), false);
  return [...out].map(([c, strict]) => ({ c, strict }));
}

export const isRoot = (path) => ROOT_NAMES.includes(fold(posix.basename(path))) && !fold(path).startsWith('ci/fixtures/');

// The imported paths, sorted. Throws ImportError on what it cannot read plainly.
export function importsOf({ paths, kindOf, textOf }) {
  // A case-insensitive disk opens `Docs/A.md` as `docs/a.md`: a name the tree holds in another case is looked up as the
  // tree spells it, as is a name in another Unicode form. Every path and every folder above one is indexed.
  const spelled = new Map();
  for (const p of paths) {
    const segs = p.split('/');
    for (let i = 1; i <= segs.length; i++) {
      const pre = segs.slice(0, i).join('/');
      if (!spelled.has(fold(pre))) spelled.set(fold(pre), new Set());
      spelled.get(fold(pre)).add(pre);
    }
  }
  // One path walked exactly, folder by folder: the kind of what it names, and where a link or a non-folder stops it.
  const walk = (path) => {
    const segs = path.split('/');
    for (let i = 0; i < segs.length; i++) {
      const at = segs.slice(0, i + 1).join('/');
      const k = kindOf(at);
      const last = i === segs.length - 1;
      if (k === 'link' || k === 'other') return { k, at, last };
      if (k === 'missing' || (k === 'file' && !last)) return { k: 'missing' }; // a file nobody has, or a path under a file
      if (last) return { k, at };
    }
    return { k: 'dir', at: '' }; // the root itself
  };

  // Every way the tree spells `path`, folder by folder: the path as written, and each spelling the tree holds in another
  // case or form, each followed apart.
  const spellings = (path) => {
    let at = [''];
    for (const seg of path.split('/')) {
      at = at.flatMap((base) => {
        const p = base ? `${base}/${seg}` : seg;
        const alts = [...(spelled.get(fold(p)) ?? [])].filter((s) => (base ? s.startsWith(`${base}/`) : !s.includes('/')));
        return [...new Set([p, ...alts])];
      });
    }
    return at;
  };

  const counted = new Set();
  const importers = new Map(); // a file read, and the files that import it
  const queue = paths.filter(isRoot);
  const roots = queue.length;
  const queued = new Set(queue);

  // One resolved path. It counts whatever it names. A file is queued to be read; the path as the tree spells it is tried
  // when the path as written names nothing (a case-insensitive disk, another Unicode form), every such spelling counting.
  // A folder, a link or anything else fails closed only for a `strict` reading (the whole word, or its anchor cut, read
  // from its file's folder); any other reading of one is counted and not read (D3 of the F-19 review).
  const errors = [];
  const unreadable = [];
  const take = (path, from, word, strict) => {
    const fail = (why) => errors.push(new ImportError([from], `the import @${shown(word)} ${why}. Write it as a plain path inside the repository, or take it out`));
    counted.add(path);
    const exact = walk(path);
    const tries = [exact, ...spellings(path).filter((p) => p !== path).map(walk)];
    for (const r of tries) {
      if (r.k === 'missing') continue;
      counted.add(r.at);
      if (r.k === 'file') {
        if (!queued.has(r.at)) {
          queued.add(r.at);
          queue.push(r.at);
        }
        importers.set(r.at, [...(importers.get(r.at) ?? []), from]);
      } else if (strict) {
        if (r.k === 'link') fail(r.last ? 'is a symlink' : `goes through a symlink (${shown(r.at)})`);
        else if (r.k === 'other') fail(r.last ? 'is not a regular file' : `goes through something that is not a folder (${shown(r.at)})`);
        else fail('is a folder');
      }
    }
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
      const dir = posix.dirname(file);
      for (const word of words(text)) {
        for (const { c, strict } of candidates(word)) {
          if (c.startsWith('~/') || c.startsWith('/')) continue; // a home or absolute path: not followed (D-061)
          const own = posix.normalize(posix.join(dir, c));
          if (own === '..' || own.startsWith('../')) {
            errors.push(new ImportError([file], `the import @${shown(word)} leaves the repository. Write it as a plain path inside the repository, or take it out`));
            continue;
          }
          const fromRoot = posix.normalize(c);
          const clean = (p) => (p === '.' ? '' : p.replace(/\/+$/, ''));
          take(clean(own), file, word, strict);
          // The root reading is an over-count: never strict, and dropped when it leaves the root.
          if (fromRoot !== own && fromRoot !== '..' && !fromRoot.startsWith('../')) take(clean(fromRoot), file, word, false);
        }
      }
    }
  } catch (err) {
    if (err instanceof ImportError) err.partial = [...counted].sort();
    throw err;
  }
  for (const file of unreadable) errors.push(new ImportError([file, ...new Set(importers.get(file) ?? [])], 'this file is imported, but it could not be read'));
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
