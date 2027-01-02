// The names a test file gives Vitest's `it` and `test` (dev/features/tests-can-fail.md §2): which calls declare a test
// under another name, and where `it` or `test` is used in a way the step cannot follow. It starts from a closed list of
// roots, follows a closed list of forms, and names the uses it meets that are none of them. It works on the nodes
// mutants.mjs's parser gives, imports no parser itself, and runs nothing.

import { CALL_FORMS, callChain, isCall, isMember, SUITES, TEST_MODIFIERS, TESTS, unwrap, WRAPPERS } from './test-calls.mjs';

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression', 'ObjectMethod', 'ClassMethod', 'ClassPrivateMethod']);
const LOOPS = new Set(['ForInStatement', 'ForOfStatement']);
const BLOCKS = new Set(['BlockStatement', 'SwitchStatement', 'StaticBlock', 'TSModuleBlock', 'ForStatement', ...LOOPS]);
// The calls that give a test function: it.extend({…}), and the two that set a fixture's value.
const MAKERS = new Set(['extend', 'override', 'scoped']);
const HOOKS = new Set(['beforeEach', 'afterEach', 'beforeAll', 'afterAll', 'aroundEach', 'aroundAll']);
// The global object's own names, `global` being Node's and `window` and `self` a page's: Vitest sets each to the one object.
const GLOBALS = new Set(['globalThis', 'global', 'window', 'self']);
const PROMISE = new Set(['then', 'catch', 'finally']);
const IMPORTERS = new Set(['importActual', 'importMock']);
// Nodes whose `key` is a name and not a value read, unless it is computed.
const KEYED = new Set(['ObjectProperty', 'ObjectMethod', 'ClassMethod', 'ClassProperty', 'ClassAccessorProperty']);
const LABELS = new Set(['LabeledStatement', 'BreakStatement', 'ContinueStatement', 'MetaProperty', 'PrivateName']);
// Where a value is asked about and goes no further: `if (it)`, `typeof it`, `it;`.
const ASKED = new Set(['UnaryExpression', 'BinaryExpression', 'IfStatement', 'ExpressionStatement', 'ExportSpecifier', 'ExportDefaultDeclaration']);
const SKIP_KEYS = new Set(['loc', 'extra', 'comments', 'typeAnnotation', 'typeParameters', 'typeArguments', 'superTypeArguments', 'returnType', 'implements']);
// The TypeScript nodes that hold code. Any other is a type, and leaves nothing when the file runs.
const TS_CODE = new Set([...WRAPPERS, 'TSInstantiationExpression', 'TSParameterProperty', 'TSModuleDeclaration', 'TSModuleBlock', 'TSImportEqualsDeclaration', 'TSQualifiedName', 'TSEnumDeclaration', 'TSEnumBody', 'TSEnumMember', 'TSExportAssignment']);

const isNode = (v) => v !== null && typeof v === 'object' && typeof v.type === 'string';
// What a text or a number is when the file's own text says so, or null: 'a', 1, and `a` with nothing worked out in it.
function literal(node) {
  const at = node ? unwrap(node) : null;
  if (at?.type === 'StringLiteral' || at?.type === 'NumericLiteral') return String(at.value);
  return at?.type === 'TemplateLiteral' && at.expressions.length === 0 ? at.quasis[0].value.cooked ?? null : null;
}
const isVitest = (source) => literal(source) === 'vitest';
// The name of a property's key, `a.b`, `a['b']`, `{ b: … }`, or null when it is worked out as the file runs.
const keyName = (key, computed) => (computed ? literal(key) : key.type === 'PrivateName' ? `#${key.id.name}` : key.name ?? literal(key));
const memberName = (node) => (node.type === 'TSQualifiedName' ? node.right.name : keyName(node.property, node.computed));

// Each name a pattern binds.
function boundIn(pattern) {
  const out = [];
  const todo = [pattern];
  while (todo.length) {
    const node = todo.pop();
    if (node?.type === 'Identifier') out.push(node);
    else if (node?.type === 'AssignmentPattern') todo.push(node.left);
    else if (node?.type === 'TSParameterProperty') todo.push(node.parameter);
    else if (node?.type === 'RestElement') todo.push(node.argument);
    else if (node?.type === 'ArrayPattern') todo.push(...node.elements);
    else if (node?.type === 'ObjectPattern') todo.push(...node.properties.map((p) => (p.type === 'RestElement' ? p : p.value)));
  }
  return out;
}

/**
 * What binds each name the file reads, by JavaScript's scopes: functions, blocks, loops, classes and imports. Each
 * binding has its `reads`; a name nothing in the file binds is in `free`; `roots` is where Vitest's own names come in,
 * and `maybe` each name `it` or `test` that a variable or an import of another file gives; `bindingOf` gives a binding
 * for the identifier that declares, assigns or reads it; `functions` gives a local function's, `functionOf` the
 * function of a binding, and `around` the function a `return` is in. It keeps its own stack, as mutants.mjs's walk
 * does: a deep chain would overflow a recursion.
 */
function scopesOf(program) {
  const parents = new Map();
  const bindingOf = new Map();
  const functions = new Map();
  const functionOf = new Map();
  const around = new Map();
  const reads = [];
  const assigned = [];
  const roots = [];
  const maybe = new Set();
  const scope = (up, isFunction) => {
    const s = { names: new Map(), up };
    s.fn = isFunction ? s : up.fn;
    return s;
  };
  const bind = (s, id) => {
    if (!s.names.has(id.name)) s.names.set(id.name, { name: id.name, reads: [] });
    bindingOf.set(id, s.names.get(id.name));
    return s.names.get(id.name);
  };
  const own = (fn, binding) => {
    functions.set(fn, binding);
    functionOf.set(binding, fn);
  };
  const top = scope(null, true);
  const stack = [{ node: program, parent: null, key: null, s: top, fn: null }];
  while (stack.length) {
    const { node, parent, key, s, fn } = stack.pop();
    const { type } = node;
    // A type, a `declare` and a type-only import are gone when the file runs, so they bind nothing.
    if ((type.startsWith('TS') && !TS_CODE.has(type)) || node.declare) continue;
    parents.set(node, { parent, key });
    if (type === 'Identifier') {
      const label = (((KEYED.has(parent.type) && key === 'key') || (isMember(parent) && key === 'property')) && !parent.computed)
        || (parent.type === 'TSQualifiedName' && key === 'right') || (parent.type === 'TSEnumMember' && key === 'id');
      if (!label && !LABELS.has(parent.type) && key !== 'exported' && !bindingOf.has(node)) reads.push({ node, s });
      continue;
    }
    if (type === 'ImportDeclaration') {
      if (node.importKind === 'type' || node.importKind === 'typeof') continue;
      for (const spec of node.specifiers) {
        if (spec.importKind === 'type' || spec.importKind === 'typeof') continue;
        const binding = bind(top, spec.local);
        const imported = spec.type === 'ImportSpecifier' ? keyName(spec.imported, false) : null;
        if (isVitest(node.source)) {
          if (imported === null || imported === 'default') roots.push({ binding, kind: 'module' });
          else if (TESTS.has(imported)) roots.push({ binding, kind: 'test' });
          else if (SUITES.has(imported)) roots.push({ binding, kind: 'suite' });
        // Another library's, or a file of fixtures: one that extends `test` for others exports it by that name.
        } else if (TESTS.has(imported)) roots.push({ binding, kind: 'loose' });
        else if (TESTS.has(binding.name) && spec.type !== 'ImportNamespaceSpecifier') maybe.add(binding);
      }
      continue;
    }
    if (type === 'TSImportEqualsDeclaration') {
      if (node.importKind === 'type') continue;
      const binding = bind(s, node.id);
      if (node.moduleReference.type === 'TSExternalModuleReference') {
        if (isVitest(node.moduleReference.expression)) roots.push({ binding, kind: 'module' });
        continue;
      }
    }
    let inner = s;
    if (FUNCTIONS.has(type)) {
      inner = scope(s, true);
      if (type === 'FunctionDeclaration' && node.id) own(node, bind(s, node.id));
      if (type === 'FunctionExpression' && node.id) bind(inner, node.id);
      for (const p of node.params) for (const id of boundIn(p)) bind(inner, id);
    } else if (BLOCKS.has(type)) inner = scope(s, type === 'StaticBlock');
    else if (type === 'CatchClause') {
      inner = scope(s, false);
      for (const id of boundIn(node.param)) bind(inner, id);
    } else if (type === 'ClassDeclaration' && node.id) bind(s, node.id);
    else if (type === 'ClassExpression' && node.id) bind((inner = scope(s, false)), node.id);
    else if ((type === 'TSModuleDeclaration' && node.id.type === 'Identifier') || type === 'TSEnumDeclaration') bind(s, node.id);
    else if (type === 'VariableDeclaration') {
      for (const d of node.declarations) {
        for (const id of boundIn(d.id)) {
          const binding = bind(node.kind === 'var' ? s.fn : s, id);
          if (TESTS.has(id.name)) maybe.add(binding);
        }
        const value = d.init && unwrap(d.init);
        if (d.id.type === 'Identifier' && value && FUNCTIONS.has(value.type)) own(value, bindingOf.get(d.id));
      }
    }
    if (type === 'AssignmentExpression' || (LOOPS.has(type) && node.left.type !== 'VariableDeclaration')) {
      for (const id of boundIn(node.left)) {
        bindingOf.set(id, null);
        assigned.push({ id, s });
      }
    }
    if (type === 'ReturnStatement') around.set(node, fn);
    const within = FUNCTIONS.has(type) ? node : fn;
    const { callee } = node;
    const importer = isCall(node) && ((callee.type === 'Identifier' && callee.name === 'require') || callee.type === 'Import' || (isMember(callee) && IMPORTERS.has(memberName(callee))));
    if ((importer && isVitest(node.arguments[0])) || (type === 'ImportExpression' && isVitest(node.source))) roots.push({ node, kind: 'module' });
    if (type === 'MetaProperty' && node.meta.name === 'import') roots.push({ node, kind: 'meta' });
    for (const [k, value] of Object.entries(node)) {
      // `export { a } from` names another file's exports, and reads none of this file's names.
      if (SKIP_KEYS.has(k) || k.endsWith('Comments') || (k === 'specifiers' && node.source)) continue;
      if (Array.isArray(value)) {
        for (const item of value) if (isNode(item)) stack.push({ node: item, parent: node, key: k, s: inner, fn: within });
      } else if (isNode(value)) stack.push({ node: value, parent: node, key: k, s: inner, fn: within });
    }
  }
  const lookup = (name, from) => {
    for (let s = from; s; s = s.up) if (s.names.has(name)) return s.names.get(name);
    return null;
  };
  for (const { id, s } of assigned) bindingOf.set(id, lookup(id.name, s));
  const free = [];
  for (const { node, s } of reads) {
    const binding = lookup(node.name, s);
    if (binding) {
      binding.reads.push(node);
      bindingOf.set(node, binding);
    } else free.push(node);
  }
  return { parents, bindingOf, functions, functionOf, around, free, roots, maybe };
}

// What a value is on its way from a root:
//   test    Vitest's `it` or `test`, or one made from it
//   loose   an `it` or `test` of another library or file, which can hold more than Vitest's does
//   suite   `describe` or `suite`
//   module  all of Vitest, `awaited` where its import is awaited; global  the global object; meta  `import.meta`
// and, before a call gives it, `form …` (it.each, it.extend) and `make …` (a local function that returns one).
const QUIET = 'quiet';
const RED = 'red';
// What the property `name` of a value is: its kind, QUIET when it has nothing to do with a test, or RED when the step
// cannot tell. `name` is null for a key worked out as the file runs.
function held(kind, name) {
  if (kind === 'suite') return TEST_MODIFIERS.has(name) ? 'suite' : name === 'skipIf' || name === 'runIf' ? 'form suite' : QUIET;
  if (name === null) return RED;
  if (kind === 'meta') return name === 'vitest' ? 'module' : QUIET;
  if (kind === 'module' || kind === 'awaited' || kind === 'global') {
    // Vite moves the place of a call written on the same line as the import it awaits, so no test is read there.
    if (TESTS.has(name)) return kind === 'awaited' ? RED : 'test';
    if (SUITES.has(name)) return 'suite';
    if (kind === 'global') return GLOBALS.has(name) ? 'global' : QUIET;
    return PROMISE.has(name) ? RED : QUIET;
  }
  if (kind !== 'test' && kind !== 'loose') return RED;
  if (TEST_MODIFIERS.has(name)) return kind;
  if (CALL_FORMS.has(name) || MAKERS.has(name)) return `form ${kind}`;
  if (SUITES.has(name)) return 'suite';
  return HOOKS.has(name) || kind === 'loose' ? QUIET : RED;
}

/**
 * Follows each start, a binding or a node with its kind, to where its value is used. `calls` holds each call that
 * declares a test; `unfollowed` each use that is none of the forms; `isTest` says whether a node's value is a test
 * function the step followed there; `makes` whether a test is called through a start. Nothing is kept from one trace to
 * the next, and no answer depends on the order of the starts.
 */
function trace({ parents, bindingOf, functions, functionOf, around }, starts) {
  const calls = new Set();
  const unfollowed = [];
  const queue = [];
  // A mark is one value at one place, a name or a node, and `from` holds each mark it came from. `marks` has those of
  // the names, `here` is the one that is followed now, and `made` holds each one a test call was reached from.
  const marks = new Map();
  const made = [];
  let here = null;
  const give = (binding, kind) => {
    if (!marks.has(binding)) marks.set(binding, new Map());
    const kinds = marks.get(binding);
    if (!kinds.has(kind)) {
      const mark = { from: [] };
      kinds.set(kind, mark);
      for (const node of binding.reads) queue.push({ node, kind, from: mark });
    }
    if (here) kinds.get(kind).from.push(here);
  };
  // A name or a pattern that takes the value: false when it cannot be followed there.
  const take = (target, kind) => {
    if (target?.type === 'AssignmentPattern') return take(target.left, kind);
    if (target?.type === 'TSParameterProperty') return take(target.parameter, kind);
    const quiet = kind === 'suite' || kind === 'global' || kind === 'meta';
    if (target?.type === 'Identifier') {
      const binding = bindingOf.get(target);
      if (binding) give(binding, kind);
      return Boolean(binding) || quiet;
    }
    if (target?.type !== 'ObjectPattern') return quiet;
    let followed = true;
    for (const p of target.properties) {
      const next = p.type === 'RestElement' ? (kind === 'suite' ? QUIET : RED) : held(kind, keyName(p.key, p.computed));
      // A part taken off a test function is no form, and a pattern on `it` or `test` is taken apart no further.
      const part = next !== QUIET && next !== 'suite' && (kind === 'test' || kind === 'loose');
      if (next === RED || next.startsWith('form ') || part) followed = false;
      else if (next !== QUIET && !take(p.value, next)) followed = false;
    }
    return followed;
  };
  // A name a namespace exports is read through the namespace, where the step does not look.
  const exported = (node) => {
    const { parent } = parents.get(node);
    return parent?.type === 'ExportNamedDeclaration' && parents.get(parent).parent.type === 'TSModuleBlock';
  };
  // A local function that gives back a test function makes one at each call; of any other function, nothing is known.
  const returned = (fn, kind) => {
    const binding = fn && !fn.async && !fn.generator ? functions.get(fn) : null;
    if (!binding || (kind !== 'test' && kind !== 'loose')) return false;
    let at = fn;
    while (at !== null && at.type !== 'VariableDeclaration' && at.type !== 'FunctionDeclaration') at = parents.get(at).parent;
    if (at === null || exported(at)) return false;
    give(binding, `make ${kind}`);
    return true;
  };
  // Vitest hands a suite's function the test function as its first argument. A table's suite gets a row instead. The
  // suite's own first argument is its name, which can be a function or a class too.
  const suiteCalled = (call) => {
    for (const arg of call.arguments.slice(1)) {
      const at = unwrap(arg);
      const fn = at.type === 'Identifier' ? functionOf.get(bindingOf.get(at)) : FUNCTIONS.has(at.type) ? at : null;
      const first = fn?.params[0];
      if (first && first.type !== 'RestElement' && !take(first, 'test')) unfollowed.push(first);
      else if (first?.type === 'RestElement') unfollowed.push(first);
    }
  };
  // What the value is at each node it reaches, and what came of it: two ways to one node end the same, so a chain of
  // thousands is climbed once.
  const reached = new Map();
  const step = (at, was) => {
    const { parent, key } = parents.get(at);
    const { type } = parent;
    // A name given the awaited module holds the module.
    const kind = was === 'awaited' && (type === 'VariableDeclarator' || type === 'AssignmentExpression') ? 'module' : was;
    const quiet = kind === 'global' || kind === 'suite' || kind === 'meta';
    const same = { at: parent, kind };
    if (kind.startsWith('form ')) {
      // A form holds nothing by itself: Vitest's own code breaks on `const each = it.each`.
      if (WRAPPERS.has(type)) return same;
      const called = (isCall(parent) && key === 'callee') || (type === 'TaggedTemplateExpression' && key === 'tag');
      return called ? { at: parent, kind: kind.slice(5) } : false;
    }
    if (WRAPPERS.has(type) || type === 'TSInstantiationExpression') return same;
    if (type === 'AwaitExpression') return kind === 'module' ? { at: parent, kind: 'awaited' } : quiet;
    if (type === 'SequenceExpression') return parent.expressions.at(-1) === at ? same : true;
    if (type === 'ConditionalExpression') return key === 'test' ? true : same;
    if (type === 'LogicalExpression') return key === 'left' && parent.operator === '&&' ? true : same;
    if ((isMember(parent) && key === 'object') || (type === 'TSQualifiedName' && key === 'left')) {
      const { parent: up, key: side } = parents.get(parent);
      // Written or deleted, not read: `globalThis[name] = value`, `delete globalThis[name]`.
      if (quiet && ((up.type === 'AssignmentExpression' && side === 'left' && up.operator === '=') || (up.type === 'UnaryExpression' && up.operator === 'delete'))) return true;
      const next = held(kind, memberName(parent));
      if (next === RED) return false;
      if (next === QUIET) return true;
      if (next === 'form loose' && memberName(parent) !== 'extend' && MAKERS.has(memberName(parent))) {
        // Read as a form only when what it is given is no text, as a fixture's value is.
        const given = isCall(up) && side === 'callee' ? up.arguments[0] : null;
        if (!given || ['StringLiteral', 'TemplateLiteral'].includes(unwrap(given).type)) return true;
      }
      return { at: parent, kind: next };
    }
    if (isCall(parent) && key === 'callee') {
      if (kind === 'test' || kind === 'loose') {
        calls.add(parent);
        made.push(here);
      } else if (kind === 'suite') suiteCalled(parent);
      else if (kind.startsWith('make ')) return { at: parent, kind: kind.slice(5) };
      return true;
    }
    if (type === 'VariableDeclarator') return take(parent.id, kind) && (quiet || !exported(parents.get(parent).parent));
    if (type === 'AssignmentPattern') return take(parent.left, kind);
    if (type === 'AssignmentExpression' && key === 'right') return take(parent.left, kind) ? same : false;
    if (type === 'ReturnStatement') return returned(around.get(parent), kind) || quiet;
    if (type === 'ArrowFunctionExpression' && key === 'body') return returned(parent, kind) || quiet;
    return ASKED.has(type) || quiet;
  };
  const climb = (node, start, from) => {
    const path = [];
    let at = { at: node, kind: start };
    let last = from;
    let end = null;
    while (end === null) {
      if (!reached.has(at.at)) reached.set(at.at, new Map());
      const before = reached.get(at.at).get(at.kind);
      const mark = before ?? { end: null, from: [] };
      if (last) mark.from.push(last);
      if (before) end = before.end;
      else {
        reached.get(at.at).set(at.kind, mark);
        path.push(mark);
        here = mark;
        const next = step(at.at, at.kind);
        here = null;
        if (typeof next === 'boolean') end = next;
        else at = next;
      }
      last = mark;
    }
    for (const mark of path) mark.end = end;
    return end;
  };
  for (const { binding, node, kind } of starts) {
    if (binding) give(binding, kind);
    else queue.push({ node, kind, from: null });
  }
  while (queue.length) {
    const { node, kind, from } = queue.pop();
    if (!climb(node, kind, from)) unfollowed.push(node);
  }
  const isTest = (node) => Boolean(reached.get(node)?.has('test') || reached.get(node)?.has('loose'));
  const makes = () => {
    const seen = new Set(made);
    for (const mark of seen) for (const up of mark.from) seen.add(up);
    return ({ binding, kind }) => seen.has(marks.get(binding).get(kind));
  };
  return { calls, unfollowed, isTest, makes };
}

/** Follows Vitest's own names, and the file's own `it` and `test` where they are one. */
function follow(scopes) {
  // A variable or an import of another file named `it` or `test` is one when a test is called through it. Any other is
  // the file's own value, such as a row called `test`, and nothing is said of it. They are asked about in a trace of
  // their own, so what is learned of one that is not leaves nothing behind.
  const asked = [...scopes.maybe].map((binding) => ({ binding, kind: 'loose' }));
  const own = asked.length ? asked.filter(trace(scopes, asked).makes()) : [];
  const free = [];
  for (const node of scopes.free) {
    if (TESTS.has(node.name)) free.push({ node, kind: 'test' });
    else if (SUITES.has(node.name)) free.push({ node, kind: 'suite' });
    else if (GLOBALS.has(node.name)) free.push({ node, kind: 'global' });
  }
  return trace(scopes, [...scopes.roots, ...free, ...own]);
}

/**
 * What the file's own names for `it` and `test` are (§2).
 * `calls`: each call that declares a test through a name or a form callChain() does not read, by its node.
 * `unfollowed`: each place `it` or `test` is used in none of the forms, as its node.
 * `isTest`: whether the step followed `it` or `test` to a node, so that node's value is a test function.
 */
export function testNames(program) {
  const { calls, unfollowed, isTest } = follow(scopesOf(program));
  return { calls: new Set([...calls].filter((c) => !TESTS.has(callChain(c)?.base))), unfollowed, isTest };
}
