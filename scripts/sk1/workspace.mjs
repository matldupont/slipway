// A workspace on disk for scripts/sk1.test.mjs and its parts, and SK1 or `verify` run on it.

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const run = (script, root, ...args) => spawnSync(process.execPath, [join(SRC, script), ...args, root], { encoding: 'utf8', env: { ...process.env, CHECK_JSON: '1' } });
export const sk1 = (root) => run('ci/checks/meta/sk1-skipped-tests.mjs', root);

export function workspace(files) {
  const root = mkdtempSync(join(tmpdir(), 'sk1-'));
  const put = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put('package.json', '{"name":"root","private":true}');
  put('pnpm-workspace.yaml', 'packages:\n  - "packages/*"\n');
  for (const [path, text] of Object.entries(files)) put(path, text);
  return root;
}
