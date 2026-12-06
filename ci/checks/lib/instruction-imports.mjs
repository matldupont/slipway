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

// `file` is the file that holds the word (or, past the cap, the file the walk stopped at): P1 forgives a base that throws
// only for a pull request that changes it.
export class ImportError extends Error {
  constructor(file, message) {
    super(`${file.replace(UNSHOWN, '?')}: ${message}`);
    this.file = file;
  }
}

// An `@` that follows no ASCII letter or digit (so an email address is no word), then the word: up to white space, `\ `
// a space inside it. Markup before the `@` (`**@x**`, `>@x`, `[@x](y)`) still starts one (D2 of the F-19 review).
const WORD = /(?<![A-Za-z0-9])@((?:\\ |\S)+)/g;
// The first character that ends a path in prose: a word cut here is a candidate too.
const CUT = /[`'"()<>[\]{},;:!?*\\]/;
const PRINTABLE = /^[\x20-\x7e]+$/;
// A word in a message is data: no control, line-separator or direction marks reach the log.
const UNSHOWN = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const shown = (s) => JSON.stringify(s.slice(0, 80).replace(UNSHOWN, '?'));

// The candidates one word gives: the word (its `\ ` a space, and as written), the word cut at its first `#`, cut at
// its first prose mark, and with trailing dots and commas taken off. Empty ones are dropped.
export function candidates(word) {
  const unesc = word.replace(/\\ /g, ' ');
  const out = [unesc, word, unesc.split('#')[0], unesc.split(CUT)[0]];
  for (const c of [...out]) out.push(c.replace(/[.,]+$/, ''));
  // A `*` reading is dropped: P1 compiles each path as a glob, where `*` would hold every file. Its cut reading counts.
  return [...new Set(out.filter((c) => c && !c.includes('*')))];
}

// A root: an instruction file by name, outside ci/fixtures/, which holds test data (gate-files.mjs skips its specs too).
export const isRoot = (path) => ROOT_NAMES.includes(fold(posix.basename(path))) && !fold(path).startsWith('ci/fixtures/');

// The imported paths, sorted. Throws ImportError on what it cannot read plainly.
export function importsOf({ paths, kindOf, textOf }) {
  // A case-insensitive disk opens `Docs/A.md` as `docs/a.md`: a name the tree holds in another case is looked up as the
  // tree spells it. Every path and every folder above one is indexed. Two spellings of one name cannot be told apart.
  const spelled = new Map();
  for (const p of paths) {
    const segs = p.split('/');
    for (let i = 1; i <= segs.length; i++) {
      const pre = segs.slice(0, i).join('/');
      if (!spelled.has(fold(pre))) spelled.set(fold(pre), new Set());
      spelled.get(fold(pre)).add(pre);
    }
  }
  const look = (p) => {
    const k = kindOf(p);
    if (k !== 'missing') return [k, p];
    const others = [...(spelled.get(fold(p)) ?? [])];
    if (others.length > 1) return ['ambiguous', p];
    return others.length === 1 ? [kindOf(others[0]), others[0]] : ['missing', p];
  };

  const counted = new Set();
  const queue = paths.filter(isRoot);
  const roots = queue.length;
  const queued = new Set(queue);

  // One resolved path: checked folder by folder, then counted, and queued when it is a file.
  const take = (path, from, word) => {
    const fail = (why) => new ImportError(from, `the import @${shown(word)} ${why}. Write it as a plain path inside the repository, or take it out`);
    const segs = path.split('/');
    let at = '';
    for (let i = 0; i < segs.length; i++) {
      const [k, p] = look(at ? `${at}/${segs[i]}` : segs[i]);
      at = p;
      const last = i === segs.length - 1;
      if (k === 'ambiguous') throw fail(`names ${shown(p)}, which the repository holds in more than one case`);
      if (k === 'link') throw fail(last ? 'is a symlink' : `goes through a symlink (${shown(p)})`);
      if (k === 'other') throw fail(last ? 'is not a regular file' : `goes through something that is not a folder (${shown(p)})`);
      if (last && k === 'dir') throw fail('is a folder');
      if (k === 'missing' || (k === 'file' && !last)) {
        counted.add(path); // a file nobody has, or a path under a file: counted, nothing to read
        return;
      }
    }
    counted.add(at);
    if (at !== path) counted.add(path);
    if (!queued.has(at)) {
      queued.add(at);
      queue.push(at);
    }
  };

  for (let i = 0; i < queue.length; i++) {
    const file = queue[i];
    // The cap counts distinct imported files, each read once; the roots are not counted.
    if (i - roots >= MAX_FILES) throw new ImportError(file, `the instruction files import more than ${MAX_FILES} files, more than the reader follows. Import fewer`);
    if (i < roots && kindOf(file) !== 'file') throw new ImportError(file, 'this instruction file is a symlink or not a regular file, so what it imports cannot be read. Make it a plain file');
    let text;
    try {
      text = textOf(file);
    } catch {
      throw new ImportError(file, 'this file is imported, but it could not be read');
    }
    const dir = posix.dirname(file);
    for (const [, word] of text.matchAll(WORD)) {
      for (const c of candidates(word)) {
        if (c.startsWith('~/') || c.startsWith('/')) continue; // a home or absolute path: not followed (D-061)
        if (!PRINTABLE.test(c)) {
          throw new ImportError(file, `the import @${shown(word)} has a character outside ASCII, so it cannot be compared with the paths git lists. Write it in ASCII, or take it out`);
        }
        const own = posix.normalize(posix.join(dir, c));
        if (own === '..' || own.startsWith('../')) {
          throw new ImportError(file, `the import @${shown(word)} leaves the repository. Write it as a plain path inside the repository, or take it out`);
        }
        const fromRoot = posix.normalize(c);
        for (const p of new Set([own, fromRoot])) {
          if (p === '..' || p.startsWith('../')) continue; // the root reading is an over-count: dropped when it leaves
          take(p === '.' ? '' : p.replace(/\/+$/, ''), file, word);
        }
      }
    }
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
