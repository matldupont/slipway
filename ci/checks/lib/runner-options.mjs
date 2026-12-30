// The files a runner config names in its options (dev/features/tests-can-fail.md §3.5, #847): what a `setupFiles`, a
// `globalSetup` and the like hold. Pure: it reads the nodes mutants.mjs's parser gives, and imports no parser itself.

// Options of Vitest 4 and 5 whose value is a file the runner loads, another config, or the folder paths start from.
const LOADS = new Set(['setupFiles', 'globalSetup', 'runner', 'environment', 'snapshotEnvironment', 'snapshotSerializers']);
const CONFIGS = new Set(['extends', 'projects', 'workspace']);
// Arguments for the Node process each test file runs in: a flag among them can load a file.
const NODE_ARGS = 'execArgv';
const isOption = (name) => LOADS.has(name) || CONFIGS.has(name) || name === 'root' || name === NODE_ARGS;
// `sequence.setupFiles` says how the setup files run, and holds one of these.
const ORDERS = new Set(['list', 'parallel']);

const nameOf = (key, computed) => (key.type === 'StringLiteral' ? key.value : !computed && key.type === 'Identifier' ? key.name : null);
const isMeta = (node, name) => node?.type === 'MemberExpression' && node.object.type === 'MetaProperty' && nameOf(node.property, node.computed) === name;
const isDirname = (node) => (node?.type === 'Identifier' && node.name === '__dirname') || isMeta(node, 'dirname');
const text = (node) => (node?.type === 'StringLiteral' ? node.value : node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : null);
const callee = (node) => (node.type === 'Identifier' ? node.name : node.type === 'MemberExpression' ? nameOf(node.property, node.computed) : null);

/**
 * The paths a value holds: `{ path, here }` each, `here` when it starts from the config file's own folder and not from the
 * folder the runner starts in. Null when any part of the value is in a form this step does not read.
 */
function pathsIn(node) {
  const plain = text(node);
  if (plain !== null) return [{ path: plain, here: false }];
  switch (node?.type) {
    case 'BooleanLiteral':
    case 'NullLiteral':
      return [];
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'ParenthesizedExpression':
      return pathsIn(node.expression);
    case 'ArrayExpression': {
      const all = node.elements.map(pathsIn);
      return all.includes(null) ? null : all.flat();
    }
    case 'NewExpression':
      return node.callee.name === 'URL' && text(node.arguments[0]) !== null && isMeta(node.arguments[1], 'url') ? [{ path: text(node.arguments[0]), here: true }] : null;
    case 'CallExpression': {
      const name = callee(node.callee);
      if (name === 'fileURLToPath' && node.arguments.length === 1) return pathsIn(node.arguments[0]);
      if ((name !== 'resolve' && name !== 'join') || !isDirname(node.arguments[0])) return null;
      const parts = node.arguments.slice(1).map(text);
      return parts.includes(null) || parts.some((p) => p.startsWith('/')) ? null : [{ path: parts.join('/') || '.', here: true }];
    }
    case 'MemberExpression':
      if (isDirname(node)) return [{ path: '.', here: true }];
      return nameOf(node.property, node.computed) === 'pathname' && node.object.type === 'NewExpression' ? pathsIn(node.object) : null;
    case 'Identifier':
      return isDirname(node) ? [{ path: '.', here: true }] : null;
    default:
      return null;
  }
}

// A list of projects: each string in it is a config, a folder or a pattern (`project`), and an object's own options are
// read where the walk meets them, also in a call that only types it. Any other call can give anything.
const inline = (n) => n?.type === 'ObjectExpression' || (n?.type === 'CallExpression' && ['defineProject', 'defineConfig'].includes(callee(n.callee)) && n.arguments[0]?.type === 'ObjectExpression');
const projectsIn = (node) => pathsIn(node.type === 'ArrayExpression' ? { ...node, elements: node.elements.filter((n) => !inline(n)) } : node)?.map((p) => ({ ...p, project: true })) ?? null;

// The files an `alias` points a name at: an import by that name is handed the file, and the step takes it for a
// dependency. A value in another form is left out: the step reads no alias to follow an import.
function aliased(node) {
  if (node.type === 'ArrayExpression') return node.elements.flatMap((n) => (n?.type === 'ObjectExpression' ? aliased({ ...n, properties: n.properties.filter((p) => p.key && nameOf(p.key, p.computed) === 'replacement') }) : []));
  return node.type === 'ObjectExpression' ? node.properties.flatMap((p) => (p.type === 'ObjectProperty' ? pathsIn(p.value) ?? [] : [])) : [];
}

/** What the loading flags in a list of Node's own arguments name, or null when one names nothing. */
export function nodeLoads(words) {
  const out = [];
  for (let i = 0; i < words.length; i += 1) {
    const flag = typeof words[i] === 'string' ? /^(?:--import|--require|-r|--loader|--experimental-loader)(?:=(.*))?$/.exec(words[i]) : null;
    if (flag) out.push(flag[1] ?? words[(i += 1)]);
  }
  return out.some((p) => !p) ? null : out;
}
function argsIn(node) {
  if (node.type !== 'ArrayExpression') return null;
  const words = node.elements.map((n) => text(n) ?? pathsIn(n)?.[0] ?? null);
  return words.includes(null) ? null : nodeLoads(words)?.map((p) => (typeof p === 'string' ? { path: p, here: false } : p)) ?? null;
}

// Whether options come from a file this step does not read as code: a value a data file or `JSON.parse` gives, spread into
// an object or standing for a config or its `test`. What such a value names is not known.
const DATA = /\.(?:json[5c]?|ya?ml|toml)$/;
const rootOf = (node) => (['MemberExpression', 'OptionalMemberExpression'].includes(node?.type) ? rootOf(node.object) : ['TSAsExpression', 'TSSatisfiesExpression', 'ParenthesizedExpression', 'AwaitExpression', 'TSNonNullExpression'].includes(node?.type) ? rootOf(node.expression ?? node.argument) : node);
function fromData(program, walk) {
  const names = new Set();
  const uses = [];
  const given = [];
  const isData = (node) => {
    const root = rootOf(node);
    return (root?.type === 'Identifier' && names.has(root.name)) || (root?.type === 'CallExpression' && isParse(root.callee));
  };
  const isParse = (c) => c.type === 'MemberExpression' && c.object.name === 'JSON' && nameOf(c.property, c.computed) === 'parse';
  walk(program, (node) => {
    if (node.type === 'ImportDeclaration' && DATA.test(node.source.value)) for (const s of node.specifiers) names.add(s.local.name);
    if (node.type === 'VariableDeclarator' && node.init) given.push(node);
    if (node.type === 'SpreadElement') uses.push(node.argument);
    if (node.type === 'ObjectProperty' && nameOf(node.key, node.computed) === 'test') uses.push(node.value);
    if (node.type === 'ExportDefaultDeclaration') uses.push(node.declaration);
    if (node.type === 'CallExpression' && ['defineConfig', 'defineProject', 'mergeConfig'].includes(callee(node.callee))) uses.push(...node.arguments);
  });
  // A name given such a value, whole or in part, holds one too. A constant is declared before the ones that use it.
  for (const { id, init } of given) if (isData(init)) for (const n of id.type === 'ObjectPattern' ? id.properties.map((p) => p.value ?? p.argument) : [id]) if (n.type === 'Identifier') names.add(n.name);
  return uses.some(isData);
}

/**
 * What one config file names, met by `walk` over its nodes.
 * @returns {{ loads: Array<{ option: string, path: string, here: boolean }>, configs: Array<{ path: string, here: boolean, project?: boolean }>, roots: Array<{ path: string, here: boolean }>, aliases: Array<{ path: string, here: boolean }>, unread: boolean }}
 *   `unread` when an option's value, or a use of one outside an object, is in a form this step does not read.
 */
export function optionsIn(program, walk) {
  const out = { loads: [], configs: [], roots: [], aliases: [], unread: fromData(program, walk) };
  walk(program, (node) => {
    if (node.type === 'ObjectMethod' && isOption(nameOf(node.key, node.computed))) out.unread = true;
    // `config.test.setupFiles = …`, and a value read from another object's option.
    if ((node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') && isOption(nameOf(node.property, node.computed))) out.unread = true;
    if (node.type !== 'ObjectProperty') return;
    const option = nameOf(node.key, node.computed);
    if (option === 'alias') out.aliases.push(...aliased(node.value));
    if (!isOption(option)) return;
    const found = option === 'projects' || option === 'workspace' ? projectsIn(node.value) : option === NODE_ARGS ? argsIn(node.value) : pathsIn(node.value);
    if (!found) out.unread = true;
    else if (option === 'root') out.roots.push(...found);
    else if (CONFIGS.has(option)) out.configs.push(...found);
    else out.loads.push(...found.filter((f) => !(option === 'setupFiles' && ORDERS.has(f.path))).map((f) => ({ option, ...f })));
  });
  return out;
}
