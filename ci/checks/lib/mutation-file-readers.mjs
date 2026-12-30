// Whether a file can find, read or run another file in a way its imports do not show (dev/features/tests-can-fail.md §3.5,
// #847). Such a file can use a changed one unseen, so the compare is never narrowed past it. A fact it does not know
// counts as "it can": each list of what is harmless is short, and the rest reads files.

import { parsed, walk } from './mutants.mjs';
import { safely } from './mutation-tests.mjs';

// Node's own modules that open no file of the project. Any other one, `fs` and `child_process` first, can.
const HARMLESS = new Set(['assert', 'async_hooks', 'buffer', 'constants', 'crypto', 'diagnostics_channel', 'dgram', 'dns', 'events', 'http', 'http2', 'https', 'net', 'os', 'path', 'perf_hooks', 'punycode', 'querystring', 'stream', 'string_decoder', 'timers', 'tls', 'tty', 'url', 'util', 'zlib']);
// Packages that find or read files, or run a command.
const FINDERS = new Set(['chokidar', 'cosmiconfig', 'cross-spawn', 'execa', 'fast-glob', 'fdir', 'find-up', 'fs-extra', 'glob', 'globby', 'graceful-fs', 'import-fresh', 'klaw', 'lilconfig', 'load-json-file', 'read-pkg', 'readdirp', 'require-all', 'require-directory', 'shelljs', 'tiny-glob', 'tinyexec', 'tinyglobby', 'zx']);
// Packages that load the project's code themselves. A runner config imports these to say how, so only a test counts them.
const LOADERS = new Set(['@babel/core', '@playwright/test', '@swc/core', 'esbuild', 'jiti', 'playwright', 'puppeteer', 'rollup', 'sucrase', 'ts-morph', 'ts-node', 'tsx', 'typescript', 'vite', 'vite-node', 'webpack']);
// Text that finds a file from where the code sits, or loads code past the import statements.
const PLACES = /\bimport\.meta\.(?:url|dirname|filename|resolve)\b|\b__(?:dirname|filename)\b|\bprocess\.cwd\b|\bgetBuiltinModule\b|\bWorker\b|\beval\s*\(|\bFunction\s*\(/;

// Whether a file's code holds `require`, never in a comment, in a string or as an object's key. A file that cannot be
// read may.
function requires(path, text) {
  const program = parsed(path, text);
  let found = Boolean(program.unreadable);
  const keys = new Set();
  if (!found) walk(program, (node) => {
    if (node.type === 'ObjectExpression') for (const p of node.properties) if (!p.computed && p.key) keys.add(p.key);
    found ||= node.type === 'Identifier' && node.name === 'require' && !keys.has(node);
  });
  return found;
}

const packageIn = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);

/**
 * What lets one file reach others unseen, or null: `any` for a test or a setup file, `config` for a runner config, whose
 * own paths are read as options (runner-options.mjs).
 * @param {string} path
 * @param {string} text
 * @param {string[]} specs  the paths the file imports
 * @param {(spec: string) => boolean} isBuiltin
 */
export function readsFiles(path, text, specs, isBuiltin) {
  const finder = specs.find((s) => (isBuiltin(s) ? !HARMLESS.has(s.replace(/^node:/, '').split('/')[0]) : FINDERS.has(packageIn(s)))) ?? null;
  const loader = specs.find((s) => LOADERS.has(packageIn(s)) || s.startsWith('vitest/')) ?? null;
  return { config: finder, any: finder ?? loader ?? text.match(PLACES)?.[0] ?? (text.includes('require') && safely(requires, path, text) !== false ? 'require' : null) };
}
