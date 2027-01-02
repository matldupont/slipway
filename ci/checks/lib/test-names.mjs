// The names a test file gives Vitest's `it` and `test` (dev/features/tests-can-fail.md §2): which calls declare a test
// under another name, which local functions make tests, and where `it` or `test` is used in a way the step cannot
// follow. The forms it follows are a closed list. Any other use is named, never guessed at. It works on the nodes
// mutants.mjs's parser gives, imports no parser itself, and runs nothing.

import { CALL_FORMS, callChain, isCall, isMember, nameOf, TEST_MODIFIERS, TESTS, WRAPPERS } from './test-calls.mjs';

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression', 'ObjectMethod', 'ClassMethod', 'ClassPrivateMethod']);
const LOOPS = new Set(['ForInStatement', 'ForOfStatement']);
const BLOCKS = new Set(['BlockStatement', 'SwitchStatement', 'StaticBlock', 'TSModuleBlock', 'ForStatement', ...LOOPS]);
// The calls that give a test function: it.extend({…}), and the two that set a fixture's value.
const MAKERS = new Set(['extend', 'override', 'scoped']);
// What `it` and `test` hold that declares no test: a suite, whose tests have calls of their own, and the hooks.
const NO_TEST = new Set(['describe', 'suite', 'beforeEach', 'afterEach', 'beforeAll', 'afterAll', 'aroundEach', 'aroundAll']);
// Nodes whose `key` is a name and not a value read, unless it is computed.
const KEYED = new Set(['ObjectProperty', 'ObjectMethod', 'ClassMethod', 'ClassProperty', 'ClassAccessorProperty']);
const LABELS = new Set(['LabeledStatement', 'BreakStatement', 'ContinueStatement', 'MetaProperty', 'PrivateName']);
// Where a value is asked about and goes no further: `if (it)`, `typeof it`, `it;`.
const ASKED = new Set(['UnaryExpression', 'BinaryExpression', 'IfStatement', 'ExpressionStatement', 'ExportSpecifier', 'ExportDefaultDeclaration']);
const SKIP_KEYS = new Set(['loc', 'extra', 'comments', 'typeAnnotation', 'typeParameters', 'typeArguments', 'superTypeArguments', 'returnType', 'implements']);
// The TypeScript nodes that hold code. Any other is a type.
const TS_CODE = new Set([...WRAPPERS, 'TSInstantiationExpression', 'TSParameterProperty', 'TSModuleDeclaration', 'TSModuleBlock']);

const isNode = (v) => v !== null && typeof v === 'object' && typeof v.type === 'string';
const isVitest = (source) => source?.type === 'StringLiteral' && source.value === 'vitest';
const named = (key) => (key.type === 'StringLiteral' ? key.value : key.name ?? null);

// Each name a pattern binds: `key` is the property it takes when that is one of the pattern's own, and `rest` is true
// for what takes all the others.
function boundIn(pattern) {
  const out = [];
  const todo = [{ node: pattern, key: null, rest: false, own: true }];
  while (todo.length) {
    const { node, key, rest, own } = todo.pop();
    if (node?.type === 'Identifier') out.push({ id: node, key, rest });
    else if (node?.type === 'AssignmentPattern') todo.push({ node: node.left, key, rest, own });
    else if (node?.type === 'TSParameterProperty') todo.push({ node: node.parameter, key, rest, own });
    else if (node?.type === 'RestElement') todo.push({ node: node.argument, key: null, rest: own, own: false });
    else if (node?.type === 'ArrayPattern') for (const e of node.elements) todo.push({ node: e, key: null, rest: false, own: false });
    else if (node?.type === 'ObjectPattern') {
      for (const p of node.properties) {
        if (p.type === 'RestElement') todo.push({ node: p, key: null, rest: false, own });
        // A computed key could be any property, so it takes what `rest` takes.
        else todo.push({ node: p.value, key: own && !p.computed ? named(p.key) : null, rest: own && p.computed, own: false });
      }
    }
  }
  return out;
}

/**
 * What binds each name the file reads, by JavaScript's scopes: functions, blocks, loops, classes and imports. Each
 * binding has its `reads`; a name nothing in the file binds is in `free`; `roots` is where Vitest's own names come in;
 * `bindingOf` gives a binding for the identifier that declares or assigns it; `named` gives a local function's. It keeps
 * its own stack, as mutants.mjs's walk does: a deep chain would overflow a recursion.
 */
function scopesOf(program) {
  const parents = new Map();
  const bindingOf = new Map();
  const functions = new Map();
  const reads = [];
  const assigned = [];
  const roots = [];
  const calls = [];
  const scope = (up, isFunction) => {
    const s = { names: new Map(), up };
    s.fn = isFunction ? s : up.fn;
    return s;
  };
  const bind = (s, id) => {
    if (!s.names.has(id.name)) s.names.set(id.name, { name: id.name, reads: [], kinds: new Set() });
    bindingOf.set(id, s.names.get(id.name));
    return s.names.get(id.name);
  };
  const top = scope(null, true);
  const stack = [{ node: program, parent: null, key: null, s: top }];
  while (stack.length) {
    const { node, parent, key, s } = stack.pop();
    const { type } = node;
    if (type.startsWith('TS') && !TS_CODE.has(type)) continue;
    parents.set(node, { parent, key });
    if (type === 'Identifier') {
      const label = ((KEYED.has(parent.type) && key === 'key') || (isMember(parent) && key === 'property')) && !parent.computed;
      if (!label && !LABELS.has(parent.type) && key !== 'exported' && !bindingOf.has(node)) reads.push({ node, s });
      continue;
    }
    if (type === 'ImportDeclaration') {
      for (const spec of node.specifiers) {
        const binding = bind(top, spec.local);
        if (node.importKind === 'type' || spec.importKind === 'type') continue;
        // `it` or `test` from any file: one that extends `test` for others exports it by that name.
        if (spec.type === 'ImportSpecifier' && TESTS.has(named(spec.imported))) roots.push({ binding, kind: 'test' });
        if (spec.type === 'ImportNamespaceSpecifier' && isVitest(node.source)) roots.push({ binding, kind: 'module' });
      }
      continue;
    }
    let inner = s;
    if (FUNCTIONS.has(type)) {
      inner = scope(s, true);
      if (type === 'FunctionDeclaration' && node.id) functions.set(node, bind(s, node.id));
      if (type === 'FunctionExpression' && node.id) bind(inner, node.id);
      for (const p of node.params) for (const { id } of boundIn(p)) bind(inner, id);
    } else if (BLOCKS.has(type)) inner = scope(s, type === 'StaticBlock');
    else if (type === 'CatchClause') {
      inner = scope(s, false);
      for (const { id } of boundIn(node.param)) bind(inner, id);
    } else if (type === 'ClassDeclaration' && node.id) bind(s, node.id);
    else if (type === 'ClassExpression' && node.id) bind((inner = scope(s, false)), node.id);
    else if (type === 'TSModuleDeclaration' && node.id.type === 'Identifier') bind(s, node.id);
    else if (type === 'VariableDeclaration') {
      for (const d of node.declarations) {
        for (const { id } of boundIn(d.id)) bind(node.kind === 'var' ? s.fn : s, id);
        let value = d.init;
        while (value && WRAPPERS.has(value.type)) value = value.expression;
        if (d.id.type === 'Identifier' && value && FUNCTIONS.has(value.type)) functions.set(value, bindingOf.get(d.id));
      }
    }
    if (type === 'AssignmentExpression' || (LOOPS.has(type) && node.left.type !== 'VariableDeclaration')) {
      for (const { id } of boundIn(node.left)) {
        bindingOf.set(id, null);
        assigned.push({ id, s });
      }
    }
    if (isCall(node)) calls.push(node);
    const required = isCall(node) && node.callee.type === 'Identifier' && node.callee.name === 'require' && isVitest(node.arguments[0]);
    const inSource = isMember(node) && node.object.type === 'MetaProperty' && nameOf(node) === 'vitest';
    if (required || inSource || (type === 'ImportExpression' && isVitest(node.source))) roots.push({ node, kind: 'module' });
    for (const [k, value] of Object.entries(node)) {
      // `export { a } from` names another file's exports, and reads none of this file's names.
      if (SKIP_KEYS.has(k) || k.endsWith('Comments') || (k === 'specifiers' && node.source)) continue;
      if (Array.isArray(value)) {
        for (const item of value) if (isNode(item)) stack.push({ node: item, parent: node, key: k, s: inner });
      } else if (isNode(value)) stack.push({ node: value, parent: node, key: k, s: inner });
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
    if (binding) binding.reads.push(node);
    else free.push(node);
  }
  return { parents, bindingOf, functions, free, roots, calls };
}

/**
 * Follows each of Vitest's names from where it comes in to where it is used. `calls` holds each call that declares a
 * test; `unfollowed` each use that is none of the forms. What a value is, on its way: `test`, a test function; `form`,
 * a property of one that takes a call before the test's (it.each, it.extend); `factory`, a local function that returns
 * a test function; `module`, all of Vitest; `global`, the global object.
 */
function follow({ parents, bindingOf, functions, free, roots }) {
  const calls = new Set();
  const unfollowed = [];
  const queue = [];
  const give = (binding, kind) => {
    if (binding.kinds.has(kind)) return;
    binding.kinds.add(kind);
    for (const node of binding.reads) queue.push({ node, kind });
  };
  // A name or a pattern that takes the value: false when it cannot be followed there.
  const bindTo = (target, kind) => {
    if (target.type === 'Identifier') {
      const binding = bindingOf.get(target);
      if (binding) give(binding, kind);
      return Boolean(binding);
    }
    if (target.type !== 'ObjectPattern') return false;
    if (kind === 'factory' || kind === 'form') return false;
    let followed = true;
    for (const { id, key, rest } of boundIn(target)) {
      if (kind === 'test') followed &&= NO_TEST.has(key);
      else if (TESTS.has(key) && bindingOf.get(id)) give(bindingOf.get(id), 'test');
      else if (TESTS.has(key) || (rest && kind === 'module')) followed = false;
    }
    return followed;
  };
  // A local function that gives back a test function is a factory; of any other function, nothing is known.
  const returned = (at, kind) => {
    let fn = at;
    while (fn && !FUNCTIONS.has(fn.type)) fn = parents.get(fn).parent;
    const binding = fn && !fn.async && !fn.generator ? functions.get(fn) : null;
    if (binding && kind === 'test') give(binding, 'factory');
    return Boolean(binding) && kind === 'test';
  };
  const climb = (from, start) => {
    let at = from;
    let kind = start;
    for (;;) {
      const { parent, key } = parents.get(at);
      const { type } = parent;
      if (WRAPPERS.has(type) || type === 'TSInstantiationExpression') at = parent;
      else if (type === 'SequenceExpression') {
        if (parent.expressions.at(-1) !== at) return true;
        at = parent;
      } else if (isMember(parent) && key === 'object') {
        const name = nameOf(parent);
        if (kind === 'module' || kind === 'global') {
          if (!TESTS.has(name)) return kind === 'global' || (name !== null && name !== 'then');
          kind = 'test';
        } else if (kind !== 'test') return false;
        else if (CALL_FORMS.has(name) || MAKERS.has(name)) kind = 'form';
        else if (!TEST_MODIFIERS.has(name)) return NO_TEST.has(name);
        at = parent;
      } else if (isCall(parent) && key === 'callee') {
        if (kind === 'test') {
          calls.add(parent);
          return true;
        }
        if (kind !== 'form' && kind !== 'factory') return true;
        kind = 'test';
        at = parent;
      } else if (type === 'TaggedTemplateExpression' && key === 'tag') {
        if (kind !== 'form') return false;
        kind = 'test';
        at = parent;
      } else if (type === 'ConditionalExpression') {
        if (key === 'test') return true;
        at = parent;
      } else if (type === 'LogicalExpression') {
        if (key === 'left' && parent.operator === '&&') return true;
        at = parent;
      } else if (type === 'AwaitExpression') at = parent;
      else if (type === 'VariableDeclarator') return bindTo(parent.id, kind) || kind === 'global';
      else if (type === 'AssignmentPattern') return bindTo(parent.left, kind) || kind === 'global';
      else if (type === 'AssignmentExpression' && key === 'right') {
        if (!bindTo(parent.left, kind)) return kind === 'global';
        at = parent;
      } else if (type === 'ReturnStatement' || (type === 'ArrowFunctionExpression' && key === 'body')) return returned(parent, kind) || kind === 'global';
      else return ASKED.has(type) || kind === 'global';
    }
  };
  for (const { binding, node, kind } of roots) {
    if (binding) give(binding, kind);
    else queue.push({ node, kind });
  }
  for (const node of free) {
    if (TESTS.has(node.name)) queue.push({ node, kind: 'test' });
    else if (node.name === 'globalThis' || node.name === 'global') queue.push({ node, kind: 'global' });
  }
  for (let i = 0; i < queue.length; i += 1) if (!climb(queue[i].node, queue[i].kind)) unfollowed.push(queue[i].node);
  return { calls, unfollowed };
}

/**
 * What the file's own names for `it` and `test` are (§2).
 * `calls`: each call that declares a test through a name or a form callChain() does not read, by its node.
 * `helpers`: each named local function that makes tests, as `{ name, node, uses, calls }`: the places outside itself
 * that call it or pass it on, and the test calls it makes, those of a helper it uses included.
 * `unfollowed`: each place `it` or `test` is used in none of the forms, as its node.
 */
export function testNames(program) {
  const scopes = scopesOf(program);
  const { parents, functions } = scopes;
  const { calls, unfollowed } = follow(scopes);
  const isPlain = (node) => TESTS.has(callChain(node)?.base);
  const around = (node) => {
    for (let at = parents.get(node)?.parent; at; at = parents.get(at).parent) if (functions.has(at)) return functions.get(at);
    return null;
  };
  // Each local function with the test calls in it, then what each uses, until none is added.
  const makes = new Map();
  const through = new Map();
  const add = (map, binding, item) => (map.has(binding) ? map.get(binding).push(item) : map.set(binding, [item]));
  for (const call of scopes.calls) {
    const binding = calls.has(call) || isPlain(call) ? around(call) : null;
    if (binding) add(makes, binding, call);
  }
  const nodeOf = new Map([...functions].map(([node, binding]) => [binding, node]));
  const within = (node, binding) => {
    for (let at = node; at; at = parents.get(at).parent) if (functions.get(at) === binding) return true;
    return false;
  };
  const used = new Map();
  const todo = [...makes.keys()];
  const helpers = new Set(todo);
  for (let i = 0; i < todo.length; i += 1) {
    const uses = todo[i].reads.filter((n) => !ASKED.has(parents.get(n).parent.type) && !within(n, todo[i]));
    used.set(todo[i], uses);
    for (const user of new Set(uses.map(around))) {
      if (!user) continue;
      add(through, user, todo[i]);
      if (!helpers.has(user)) {
        helpers.add(user);
        todo.push(user);
      }
    }
  }
  const reached = (binding) => {
    const seen = new Set([binding]);
    for (const b of seen) for (const next of through.get(b) ?? []) seen.add(next);
    return [...seen].flatMap((b) => makes.get(b) ?? []);
  };
  return {
    calls: new Set([...calls].filter((c) => !isPlain(c))),
    helpers: todo.map((b) => ({ name: b.name, node: nodeOf.get(b), uses: used.get(b), calls: reached(b) })).filter((h) => h.uses.length),
    unfollowed,
  };
}
