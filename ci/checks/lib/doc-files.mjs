// The planning documents status and K1 read questions from: every `*.md` under `docs/` but a TEMPLATE.md, in the order the
// folder lists them. Status lists their open and parked questions; K1 holds the parked ones (#612). One reader, so the
// two never disagree on which files a question can sit in. Zero dependencies, no process.exit.
//
// A link is never followed, as DS1 refuses a linked registry: a link to a folder above it loops, and one out of the
// tree would bring another folder's markers in. Only a regular file is read: a pipe would never return.

import { existsSync, lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function docFiles(root) {
  return walk(join(root, 'docs'));
}

function walk(dir, out = []) {
  if (!existsSync(dir) || !lstatSync(dir).isDirectory()) return out;
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    let s;
    try { s = lstatSync(p); } catch { continue; } // a name the file system cannot give back as read, as notPlainFile skips it
    if (s.isDirectory()) walk(p, out);
    else if (s.isFile() && f.endsWith('.md') && f !== 'TEMPLATE.md') out.push(p);
  }
  return out;
}
