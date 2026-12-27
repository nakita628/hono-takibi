// Repo-specific convention plugin (an oxlint JS plugin using the alpha ESLint-compatible API).
// It reads the meaning of an initializer from the AST, which a glob cannot express. The rules
// are the structural half of nakita628/hekireki's plugin, kept to the ones this package can
// actually hold:
//   custom/effect-gen-return   every `Effect.gen` is written as
//                              `function name(...) { return Effect.gen(function* () { ... }) }`
//                              (a trailing `.pipe(...)` is allowed for scoping / recovery)
//   custom/no-effect-fn        `Effect.fn` / `Effect.fnUntraced` never appear — the shape above is
//                              the one way to write an Effect-returning function
//   custom/no-effect-flatmap   `Effect.flatMap` / `Effect.andThen` never appear — control flow is
//                              written as straight-line `Effect.gen`
//   custom/function-declaration a module-level function is a `function` declaration, not an
//                              anonymous function bound to a const (an annotated const keeps its
//                              contextual type and is allowed)
//   custom/no-single-use-wrapper a private module-level function that returns one short
//                              expression and is named in one place is written where it is
//                              used, with or without a comment above it. A type guard and an
//                              Effect program each stay a function
//   custom/predicate-is-name   a pure boolean predicate reads as a question: `is*`,
//                              `has*` or `can*`
//   custom/no-effect-run       `Effect.runPromise` and friends appear only where the program
//                              meets a world that is not an Effect — the Vite plugin's hooks and
//                              the tests. Everywhere else an Effect is a value that is
//                              returned, so it stays composable and its requirements stay visible
//   custom/effect-promise-import `Effect.promise` only wraps a dynamic `import()`. Anywhere else
//                              it turns a rejection into a defect, which walks past `catch`,
//                              `orElse` and `mapError` alike; `Effect.tryPromise` is the one that
//                              puts the failure in the error channel
//   custom/type-pascal-case    a `type` alias is PascalCase
//   custom/identifier-case     a variable, a parameter and a function are camelCase, PascalCase
//                              or UPPER_SNAKE_CASE: no snake_case and no stray underscores
//   custom/no-undeclared-dependency a bare specifier in `src` names a `dependency` or a
//                              `peerDependency` of package.json. oxlint has no
//                              `import/no-extraneous-dependencies`; without this a
//                              `devDependency` reaching shipped code passes every check here
//                              and fails at the consumer's first import
//   custom/no-partial-assertion a test compares the whole value. The asymmetric matchers
//                              (`expect.stringContaining`, `expect.objectContaining`, ...) bring
//                              a partial comparison back inside `toStrictEqual`, and
//                              `expect(code.includes('x')).toBe(true)` is `toContain` spelled as
//                              a boolean; `jest/no-restricted-matchers` sees neither
//   custom/no-dangling-doc-reference a comment that names a Markdown file (`README.md`,
//                              `website/docs/guides/vendor.md`) names one that exists, beside the
//                              file or in a directory above it up to the repository root. A
//                              reason that points at a document nobody can open is no reason
//   custom/openapi-as-read     `src/openapi/index.ts` returns the document as
//                              `SwaggerParser.bundle()` read it: the call is returned as it is,
//                              and `parseOpenAPI` is the only function the module declares, so
//                              no step that rewrites the document can be added there
//   custom/canonical-json      the schema emitter compares values as canonical JSON:
//                              `JSON.stringify` in the emitted code is handed
//                              `CANONICAL_JSON_REPLACER`, or `EXACT_JSON_REPLACER` for two
//                              values of a request. JSON Schema equality does not see the order
//                              of an object's keys, and `JSON.stringify(val)` alone does
//   custom/single-function-module a module of the schema emitter (`zodToOpenAPI` and each
//                              emitter of `z/`) declares one function, the one it exports. A
//                              table or a step the function needs is written inside it, so the
//                              module is read from its signature down and nothing beside the
//                              function is left to grow into a second one
//   custom/pattern-as-literal  the generated code never holds `new RegExp(`: a `pattern` is
//                              written as the literal `regexLiteral` returns, wherever the
//                              schema puts it. The constructor reads no inline flag, adds no
//                              `u`, and throws while a request is validated
//
// Tests are exempt from the structural rules: a test arranges and asserts imperatively when that
// is the clearest way to spell the fixture out. `no-partial-assertion` is the one rule that
// reads only tests.
import { existsSync } from 'node:fs'
import { builtinModules } from 'node:module'
import path from 'node:path'

import MANIFEST from '../package.json' with { type: 'json' }

const TEST_FILE = /\.test\.tsx?$/u
const SHIPPED_FILE = /(^|\/)src\//u
// camelCase, PascalCase or UPPER_SNAKE_CASE. A leading `_` marks a binding that is taken out
// of a rest pattern and not read, and a leading `$` is how OpenAPI spells `$ref`.
const IDENTIFIER_CASE =
  /^[_$]?(?:[a-z][A-Za-z0-9]*|[A-Z][A-Za-z0-9]*|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)?$/u
const DECLARED = new Set([
  ...Object.keys(MANIFEST.dependencies),
  ...Object.keys(MANIFEST.peerDependencies ?? {}),
  ...Object.keys(MANIFEST.optionalDependencies ?? {}),
])
const BUILTINS = new Set(builtinModules)
const PREDICATE_PREFIX = /^(is|has|can)[A-Z]/u
const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/u
const EFFECT_RUNNERS = new Set([
  'runPromise',
  'runPromiseExit',
  'runSync',
  'runSyncExit',
  'runFork',
  'runCallback',
])
// The lines a returned expression may span and still be a step to write where it is used.
// A longer one is a function of its own, even when it is one `return`.
const WRAPPER_MAX_LINES = 3
const FUNCTION_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
])

// `expect.<name>(...)`: each matches a value it has only partly seen.
const ASYMMETRIC_MATCHERS = new Set([
  'stringContaining',
  'stringMatching',
  'objectContaining',
  'arrayContaining',
  'any',
  'anything',
])
// `expect(value.<name>(...))`: each asks a question about part of the value.
const PARTIAL_QUESTIONS = new Set([
  'includes',
  'some',
  'every',
  'find',
  'findIndex',
  'findLast',
  'findLastIndex',
  'indexOf',
  'lastIndexOf',
  'startsWith',
  'endsWith',
  'match',
  'matchAll',
  'search',
  'test',
  'has',
])

function filenameOf(context) {
  return context.filename ?? context.getFilename?.() ?? ''
}

function isTestPath(filename) {
  return TEST_FILE.test(filename)
}

// A Markdown file named in prose: `README.md`, `../../README.md`, `website/docs/guides/vendor.md`.
// URLs are taken out first: the page a link names is not a file of this repository.
const URL_IN_TEXT = /\bhttps?:\/\/\S+/gu
const MARKDOWN_REFERENCE = /(?<![\w./-])((?:\.{1,2}\/)?[\w-]+(?:\/[\w.-]+)*\.md)(?![\w-])/gu

// The directories a reference may be read against: the file's own and every one above it,
// up to the repository root (the first directory holding `.git`).
function searchDirectoriesOf(filename) {
  const directories = []
  let directory = path.dirname(path.resolve(filename))
  for (;;) {
    directories.push(directory)
    const parent = path.dirname(directory)
    // oxlint-disable-next-line node/no-sync -- a rule visitor is synchronous; oxlint cannot await it
    if (existsSync(path.join(directory, '.git')) || parent === directory) return directories
    directory = parent
  }
}

function effectMember(node) {
  return node.type === 'MemberExpression' &&
    node.object.type === 'Identifier' &&
    node.object.name === 'Effect' &&
    node.property.type === 'Identifier'
    ? node.property.name
    : null
}

/**
 * Whether an expression is a dynamic `import()`, or a `Promise.all([...])` of them.
 *
 * Those are the promises that cannot reject for a reason the program could answer: the
 * module is a sibling in the same bundle, so a failure is a broken install, not a case.
 */
function isDynamicImport(node) {
  if (!node) return false
  if (node.type === 'ImportExpression') return true
  if (node.type !== 'CallExpression') return false
  const isPromiseAll =
    node.callee.type === 'MemberExpression' &&
    node.callee.object.type === 'Identifier' &&
    node.callee.object.name === 'Promise' &&
    node.callee.property.type === 'Identifier' &&
    node.callee.property.name === 'all'
  if (!isPromiseAll) return false
  const [list] = node.arguments
  return (
    list?.type === 'ArrayExpression' &&
    list.elements.length > 0 &&
    list.elements.every(isDynamicImport)
  )
}

/** The package a bare specifier names: `@scope/name/sub` is `@scope/name`, `name/sub` is `name`. */
function packageOf(specifier) {
  const segments = specifier.split('/')
  return specifier.startsWith('@') ? segments.slice(0, 2).join('/') : segments[0]
}

/** Every identifier a binding pattern declares. */
function bindingsOf(pattern) {
  if (!pattern) return []
  if (pattern.type === 'Identifier') return [pattern]
  if (pattern.type === 'AssignmentPattern') return bindingsOf(pattern.left)
  if (pattern.type === 'RestElement') return bindingsOf(pattern.argument)
  if (pattern.type === 'TSParameterProperty') return bindingsOf(pattern.parameter)
  if (pattern.type === 'ArrayPattern') return pattern.elements.flatMap(bindingsOf)
  if (pattern.type === 'ObjectPattern') {
    return pattern.properties.flatMap((property) =>
      bindingsOf(property.type === 'RestElement' ? property : property.value),
    )
  }
  return []
}

function enclosingFunction(node) {
  if (!node) return null
  return FUNCTION_TYPES.has(node.type) ? node : enclosingFunction(node.parent)
}

// `Effect.gen(...)` may be followed by `.pipe(...)` calls; return the outermost call of that chain.
function outermostPipe(node) {
  const parent = node.parent
  if (
    parent?.type === 'MemberExpression' &&
    parent.object === node &&
    parent.property.type === 'Identifier' &&
    parent.property.name === 'pipe' &&
    parent.parent?.type === 'CallExpression' &&
    parent.parent.callee === parent
  ) {
    return outermostPipe(parent.parent)
  }
  return node
}

/** The partial question an `expect(...)` argument asks, if it asks one: `includes`, `some`, ... */
function partialQuestionOf(node) {
  if (!node) return null
  if (node.type === 'ChainExpression') return partialQuestionOf(node.expression)
  if (node.type === 'UnaryExpression') return partialQuestionOf(node.argument)
  if (node.type === 'LogicalExpression') {
    return partialQuestionOf(node.left) ?? partialQuestionOf(node.right)
  }
  if (
    node.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    node.callee.property.type === 'Identifier' &&
    PARTIAL_QUESTIONS.has(node.callee.property.name)
  ) {
    return node.callee.property.name
  }
  return null
}

// A function whose every `return` yields a boolean literal or a comparison — the shape a
// predicate has before anyone gives it a name.
function returnsBoolean(node) {
  if (node.type === 'ArrowFunctionExpression' && node.body.type !== 'BlockStatement') {
    return isBooleanExpression(node.body)
  }
  const body = node.body
  if (body?.type !== 'BlockStatement') return false
  const returns = body.body.filter((statement) => statement.type === 'ReturnStatement')
  return returns.length > 0 && returns.every((statement) => isBooleanExpression(statement.argument))
}

function isBooleanExpression(node) {
  if (!node) return false
  if (node.type === 'Literal') return typeof node.value === 'boolean'
  if (node.type === 'UnaryExpression') return node.operator === '!'
  if (node.type === 'BinaryExpression') {
    return ['===', '!==', '==', '!=', '<', '<=', '>', '>=', 'instanceof', 'in'].includes(
      node.operator,
    )
  }
  if (node.type === 'LogicalExpression') {
    return isBooleanExpression(node.left) && isBooleanExpression(node.right)
  }
  return false
}

// Whether the value of `node` is what the enclosing `return` returns: awaited and given a type,
// and nothing else.
function returnedAsIs(node) {
  const parent = node.parent
  if (parent === null || parent === undefined) return false
  if (parent.type === 'ReturnStatement') return true
  return (
    (parent.type === 'AwaitExpression' ||
      parent.type === 'TSAsExpression' ||
      parent.type === 'ParenthesizedExpression') &&
    returnedAsIs(parent)
  )
}

// The call a `.pipe(...)` chain starts from: `Effect.gen(...).pipe(a).pipe(b)` is `Effect.gen(...)`.
function pipeSource(node) {
  return node.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.property.name === 'pipe'
    ? pipeSource(node.callee.object)
    : node
}

// Whether an identifier names a binding, not a member or a key that happens to be spelled alike.
function isBindingReference(node) {
  const { parent } = node
  if (parent.type === 'FunctionDeclaration' && parent.id === node) return false
  if (parent.type === 'MemberExpression' && parent.property === node && !parent.computed) {
    return false
  }
  return !(parent.type === 'Property' && parent.key === node && !parent.shorthand)
}

export default {
  meta: { name: 'custom' },
  rules: {
    // Purpose: keep every Effect program in one shape: the return value of a named function.
    // NG:      const load = (path: string) => Effect.gen(function* () { ... })
    // NG:      yield* Effect.all([Effect.gen(function* () { ... })])
    // OK:      function load(path: string) { return Effect.gen(function* () { ... }) }
    // OK:      function load(path: string) { return Effect.gen(function* () { ... }).pipe(Effect.scoped) }
    'effect-gen-return': {
      meta: {
        docs: {
          description:
            'Effect.gen is written as `function name() { return Effect.gen(function* () { ... }) }`',
        },
      },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        return {
          CallExpression(node) {
            if (effectMember(node.callee) !== 'gen') return
            const body = node.arguments[0]
            if (body?.type !== 'FunctionExpression' || !body.generator || body.id) {
              context.report({
                node,
                message:
                  'Write the generator inline and anonymous: `Effect.gen(function* () { ... })`.',
              })
              return
            }
            const outer = outermostPipe(node)
            const owner =
              outer.parent?.type === 'ReturnStatement' ? enclosingFunction(outer.parent) : null
            if (
              owner !== null &&
              (owner.type === 'FunctionDeclaration' || owner.type === 'FunctionExpression')
            ) {
              return
            }
            context.report({
              node,
              message:
                'An Effect program is the return value of a `function`: `export function name(input) { return Effect.gen(function* () { ... }) }`. Neither a const-bound arrow nor an inline argument — the declaration names the program, and the reader finds every step under one `return`.',
            })
          },
        }
      },
    },
    // Purpose: keep one way to write an Effect-returning function, a declaration with a name.
    // NG:      const load = Effect.fn('load')(function* (path: string) { ... })
    // OK:      function load(path: string) { return Effect.gen(function* () { ... }) }
    'no-effect-fn': {
      meta: { docs: { description: 'Effect.fn / Effect.fnUntraced never appear' } },
      create(context) {
        return {
          MemberExpression(node) {
            const name = effectMember(node)
            if (name === 'fn' || name === 'fnUntraced') {
              context.report({
                node,
                message: `\`Effect.${name}\` hides the function behind a factory call. Write \`export function name(input) { return Effect.gen(function* () { ... }) }\` instead.`,
              })
            }
          },
        }
      },
    },
    // Purpose: `src/context` is the one place a `Context` service is declared. Anywhere else a
    //          function is given what it needs as an argument, or reads a service of that layer.
    // NG:      import { Context, Effect } from 'effect'             // outside src/context
    // NG:      import * as Context from 'effect/Context'
    // OK:      function fmt(input: string, config: FormatConfig) { ... }
    // OK:      const write = yield* WriteOptions                    // from '../context/index.js'
    'no-effect-context': {
      meta: { docs: { description: '`Context` of effect is imported only in `src/context`' } },
      create(context) {
        return {
          ImportDeclaration(node) {
            const source = node.source.value
            const named =
              source === 'effect' &&
              node.specifiers.some(
                (specifier) =>
                  specifier.type === 'ImportSpecifier' && specifier.imported.name === 'Context',
              )
            if (named || source === 'effect/Context') {
              context.report({
                node,
                message:
                  'A `Context` service is declared in `src/context` only. Take the value as a parameter, or read a service of that layer.',
              })
            }
          },
        }
      },
    },
    // Purpose: keep control flow straight-line in `Effect.gen`, not one closure deep.
    // NG:      return readFile(path).pipe(Effect.flatMap((text) => parse(text)))
    // OK:      const text = yield* readFile(path)
    //          return yield* parse(text)
    'no-effect-flatmap': {
      meta: {
        docs: {
          description: 'Effect.flatMap/andThen never appear — write straight-line Effect.gen',
        },
      },
      create(context) {
        return {
          MemberExpression(node) {
            const name = effectMember(node)
            if (name === 'flatMap' || name === 'andThen') {
              context.report({
                node,
                message: `\`Effect.${name}\` buries the control flow one closure deep. Write the step as a plain \`yield*\` inside \`Effect.gen\`, with failures as early-return guards.`,
              })
            }
          },
        }
      },
    },
    // Purpose: make a module-level function a named declaration: it hoists and shows up by
    //          name in stack traces. A const with a type annotation keeps its contextual type.
    // NG:      const toKey = (name: string) => name.toLowerCase()
    // OK:      function toKey(name: string) { return name.toLowerCase() }
    // OK:      const handler: RouteHandler<typeof route> = async (c) => c.json({})
    'function-declaration': {
      meta: { docs: { description: 'module-level functions are function declarations' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        return {
          Program(node) {
            for (const statement of node.body) {
              const declaration =
                statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement
              if (declaration?.type !== 'VariableDeclaration') continue
              for (const declarator of declaration.declarations) {
                if (declarator.id.type !== 'Identifier' || declarator.id.typeAnnotation) continue
                const type = declarator.init?.type
                if (type !== 'ArrowFunctionExpression' && type !== 'FunctionExpression') continue
                context.report({
                  node: declarator.id,
                  message: `Declare \`${declarator.id.name}\` as \`function ${declarator.id.name}(...) { ... }\`. A named declaration reads as what it is, hoists, and shows up by name in stack traces; an anonymous function bound to a const is only warranted when the const carries a contextual type annotation.`,
                })
              }
            }
          },
        }
      },
    },
    // Purpose: keep a step that is one short expression where it is used. A private function
    //          that returns three lines or fewer and is named in one place gives the reader a
    //          jump and nothing else. A comment above it does not make it a function: what the
    //          comment says is written above the line that holds the expression.
    //          A type guard narrows only as a function, and an Effect program is a named
    //          function by `effect-gen-return`: each stays.
    // NG:      function makeFullPath(base: string, path: string) { return `${base}${path}` }
    //          const fullPath = makeFullPath(options.basePath, samplePath)
    // NG:      /** A specifier that already names a file by its extension. */
    //          function hasExtension(specifier: string) { return EXTENSION.test(specifier) }
    //          if (hasExtension(specifier)) continue
    // OK:      const fullPath = `${options.basePath}${samplePath}`
    // OK:      // A specifier that already names a file by its extension is left as it is.
    //          if (EXTENSION.test(specifier)) continue
    // OK:      function isParameter(value: unknown): value is Parameter { return isRecord(value) }
    // OK:      function load(path: string) { return Effect.gen(function* () { ... }) }
    'no-single-use-wrapper': {
      meta: {
        docs: {
          description: 'a short one-expression private function used once is written inline',
        },
      },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        const wrappers = new Map()
        const uses = new Map()
        return {
          Program(node) {
            for (const statement of node.body) {
              if (statement.type !== 'FunctionDeclaration' || !statement.id) continue
              const [only] = statement.body.body
              if (statement.body.body.length !== 1 || only.type !== 'ReturnStatement') continue
              if (!only.argument) continue
              const { start, end } = only.argument.loc
              if (end.line - start.line >= WRAPPER_MAX_LINES) continue
              if (statement.returnType?.typeAnnotation?.type === 'TSTypePredicate') continue
              const source = pipeSource(only.argument)
              if (source.type === 'CallExpression' && effectMember(source.callee) === 'gen') {
                continue
              }
              wrappers.set(statement.id.name, statement.id)
            }
          },
          Identifier(node) {
            if (!isBindingReference(node)) return
            uses.set(node.name, (uses.get(node.name) ?? 0) + 1)
          },
          'Program:exit'() {
            for (const [name, id] of wrappers) {
              if (uses.get(name) !== 1) continue
              context.report({
                node: id,
                message: `\`${name}\` is one short expression and is used in one place: write the expression there. What its name or a comment above it says goes in a comment above that line.`,
              })
            }
          },
        }
      },
    },
    // Purpose: keep an Effect a value that is returned; only a boundary (the Vite plugin's
    //          hooks, the tests) runs it.
    // NG:      const text = await Effect.runPromise(readFile(path))
    // OK:      return readFile(path)   // the caller decides when to run it
    'no-effect-run': {
      meta: { docs: { description: 'Effect runners appear only at a boundary' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        return {
          MemberExpression(node) {
            const name = effectMember(node)
            if (name === null || !EFFECT_RUNNERS.has(name)) return
            context.report({
              node,
              message: `\`Effect.${name}\` ends the program here. Return the Effect instead and let the caller run it — the only places that may run one are where an Effect meets something that is not one (the Vite plugin's hooks, the tests), and those are exempted by path.`,
            })
          },
        }
      },
    },
    // Purpose: keep a rejection in the error channel. `Effect.promise` turns it into a defect
    //          that `orElse`, `catch` and `mapError` walk past.
    // NG:      Effect.promise(() => fsp.readFile(path, 'utf-8'))
    // OK:      Effect.tryPromise({ try: () => fsp.readFile(path, 'utf-8'), catch: (cause) => ... })
    // OK:      Effect.promise(() => import('./sibling.js'))   // a bundled sibling cannot reject
    'effect-promise-import': {
      meta: { docs: { description: '`Effect.promise` only wraps a dynamic import' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        return {
          CallExpression(node) {
            if (effectMember(node.callee) !== 'promise') return
            const [thunk] = node.arguments
            const body = FUNCTION_TYPES.has(thunk?.type) ? thunk.body : null
            if (isDynamicImport(body)) return
            context.report({
              node,
              message:
                '`Effect.promise` promises the promise cannot reject: a rejection becomes a defect, which `orElse`, `catch` and `mapError` all walk straight past. Only a dynamic `import()` of a bundled sibling is that safe. Use `Effect.tryPromise` so the failure lands in the error channel.',
            })
          },
        }
      },
    },
    // Purpose: name every type alias the same way, so a type reads as a type.
    // NG:      type openAPIDocument = { ... }
    // OK:      type OpenAPIDocument = { ... }
    'type-pascal-case': {
      meta: { docs: { description: 'a type alias is PascalCase' } },
      create(context) {
        return {
          TSTypeAliasDeclaration(node) {
            if (!node.id || PASCAL_CASE.test(node.id.name)) return
            context.report({
              node: node.id,
              message: `Name the type \`${node.id.name}\` in PascalCase, the way every other type here is written.`,
            })
          },
        }
      },
    },
    // Purpose: keep one casing for bindings: no snake_case and no stray underscores.
    // NG:      const schema_name = toName(ref)
    // NG:      function load(path_: string) { ... }
    // OK:      const schemaName = toName(ref)
    // OK:      const UserSchema = z.object({})   // PascalCase for a schema or a class
    // OK:      const MAX_DEPTH = 10              // UPPER_SNAKE_CASE for a module constant
    'identifier-case': {
      meta: { docs: { description: 'bindings are camelCase, PascalCase or UPPER_SNAKE_CASE' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        function check(identifiers) {
          for (const identifier of identifiers) {
            if (IDENTIFIER_CASE.test(identifier.name)) continue
            context.report({
              node: identifier,
              message: `Name \`${identifier.name}\` in camelCase (PascalCase for a schema or a class, UPPER_SNAKE_CASE for a module constant). An underscore inside a name is the casing of another language, and one at either end promises a privacy JavaScript does not keep.`,
            })
          }
        }
        function checkFunction(node) {
          check([...(node.id ? [node.id] : []), ...node.params.flatMap(bindingsOf)])
        }
        return {
          VariableDeclarator(node) {
            check(bindingsOf(node.id))
          },
          FunctionDeclaration: checkFunction,
          FunctionExpression: checkFunction,
          ArrowFunctionExpression: checkFunction,
          CatchClause(node) {
            check(bindingsOf(node.param))
          },
        }
      },
    },
    // Purpose: make shipped code import only what a consumer has installed.
    // NG:      import { describe } from 'vite-plus/test'   // a devDependency, missing at the consumer
    // NG:      import fs from 'fs'                         // a Node built-in without `node:`
    // OK:      import { Effect } from 'effect'             // a dependency in package.json
    // OK:      import fs from 'node:fs'
    'no-undeclared-dependency': {
      meta: { docs: { description: 'shipped code imports only declared dependencies' } },
      create(context) {
        const filename = filenameOf(context)
        if (isTestPath(filename) || !SHIPPED_FILE.test(filename.replaceAll('\\', '/'))) return {}
        function check(source) {
          if (source?.type !== 'Literal' || typeof source.value !== 'string') return
          if (['.', '/', 'node:'].some((prefix) => source.value.startsWith(prefix))) return
          const name = packageOf(source.value)
          if (DECLARED.has(name)) return
          context.report({
            node: source,
            message: BUILTINS.has(name)
              ? `Import the Node built-in as \`node:${source.value}\`.`
              : `\`${name}\` is not a \`dependency\` or \`peerDependency\` of package.json, so it is not installed where this package is. Declare it, or keep the import out of \`src\`.`,
          })
        }
        return {
          ImportDeclaration(node) {
            check(node.source)
          },
          ExportNamedDeclaration(node) {
            check(node.source)
          },
          ExportAllDeclaration(node) {
            check(node.source)
          },
          ImportExpression(node) {
            check(node.source)
          },
        }
      },
    },
    // Purpose: make a test compare the whole value, so a regression in the rest cannot pass.
    // NG:      expect(code.includes('z.string()')).toBe(true)
    // NG:      expect(result).toStrictEqual(expect.objectContaining({ ok: true }))
    // OK:      expect(code).toBe("export const NameSchema = z.string()")
    'no-partial-assertion': {
      meta: { docs: { description: 'a test compares the whole value' } },
      create(context) {
        if (!isTestPath(filenameOf(context))) return {}
        return {
          CallExpression(node) {
            if (node.callee.type === 'Identifier' && node.callee.name === 'expect') {
              const question = partialQuestionOf(node.arguments[0])
              if (question) {
                context.report({
                  node,
                  message: `\`expect(value.${question}(...))\` checks one part of the value and lets a regression in the rest pass. Compare the whole value with toBe / toStrictEqual.`,
                })
              }
              return
            }
            const name =
              node.callee.type === 'MemberExpression' &&
              node.callee.object.type === 'Identifier' &&
              node.callee.object.name === 'expect' &&
              node.callee.property.type === 'Identifier'
                ? node.callee.property.name
                : null
            if (name && ASYMMETRIC_MATCHERS.has(name)) {
              context.report({
                node,
                message: `\`expect.${name}(...)\` matches a value it has only partly seen. Write the whole expected value out.`,
              })
            }
          },
        }
      },
    },
    // Purpose: keep a comment from pointing at a Markdown file that does not exist.
    // oxlint-disable-next-line custom/no-dangling-doc-reference -- the NG example names a missing file on purpose
    // NG:      // `as OpenAPI` is allowed (CLAUDE.md type safety #1).   <- no CLAUDE.md
    // OK:      // `as OpenAPI` is the single sanctioned cast in `src`.
    'no-dangling-doc-reference': {
      meta: { docs: { description: 'a comment names only Markdown files that exist' } },
      create(context) {
        const filename = filenameOf(context)
        return {
          Program() {
            const directories = searchDirectoriesOf(filename)
            for (const comment of context.sourceCode.getAllComments()) {
              const text = comment.value.replaceAll(URL_IN_TEXT, '')
              for (const [, reference] of text.matchAll(MARKDOWN_REFERENCE)) {
                if (
                  // oxlint-disable-next-line node/no-sync -- a rule visitor is synchronous; oxlint cannot await it
                  directories.some((directory) => existsSync(path.join(directory, reference)))
                ) {
                  continue
                }
                context.report({
                  loc: comment.loc,
                  message: `\`${reference}\` does not exist beside this file or in any directory above it. Write the reason out here, or name the document that holds it.`,
                })
              }
            }
          },
        }
      },
    },
    // Purpose: a function of `utils` stands alone, so it can be read and tested by itself: the
    //          module imports nothing, declares nothing but exported functions, and none of
    //          them calls another. A function that needs a constant or another function is a
    //          `helper`.
    // NG:      import { IDENTIFIER_PATTERN } from '../constants/index.js'
    // NG:      const CACHE = new Map<string, string>()
    // NG:      export function makeSafeKey(key: string) { return makeStringLiteral(key) }
    // OK:      export function capitalize(text: string) { return `${text.charAt(0).toUpperCase()}${text.slice(1)}` }
    'standalone-function': {
      meta: { docs: { description: 'a function of `utils` depends on nothing of the project' } },
      create(context) {
        const names = new Set()
        return {
          Program(node) {
            for (const statement of node.body) {
              if (statement.type === 'ImportDeclaration') {
                context.report({
                  node: statement,
                  message:
                    '`utils` imports nothing: a function that needs a constant or another module belongs in `helper`.',
                })
              } else if (
                statement.type === 'ExportNamedDeclaration' &&
                statement.declaration?.type === 'FunctionDeclaration'
              ) {
                names.add(statement.declaration.id.name)
              } else {
                context.report({
                  node: statement,
                  message:
                    '`utils` declares only exported functions: a function that needs a module-level constant or a private function belongs in `helper`.',
                })
              }
            }
          },
          Identifier(node) {
            if (!names.has(node.name)) return
            const { parent } = node
            if (parent.type === 'FunctionDeclaration' && parent.id === node) return
            if (
              parent.type === 'MemberExpression' &&
              parent.property === node &&
              !parent.computed
            ) {
              return
            }
            if (parent.type === 'Property' && parent.key === node && !parent.shorthand) return
            const owner = context.sourceCode
              .getAncestors(node)
              .find(
                (ancestor) =>
                  ancestor.type === 'FunctionDeclaration' &&
                  ancestor.parent.type !== 'BlockStatement',
              )
            // A function may call itself: that is still one function.
            if (owner?.id.name === node.name) return
            context.report({
              node,
              message: `\`${node.name}\` is another function of \`utils\`: a function that calls one belongs in \`helper\`.`,
            })
          },
        }
      },
    },
    // Purpose: keep the document the generators are given the one `SwaggerParser.bundle()` read.
    //          A step that rewrites it where it is read hides what the document says from every
    //          generator at once, and grows with each document that is met.
    // NG:      return withPathItems((await SwaggerParser.bundle(input)) as OpenAPI)
    // NG:      function withPathItems(document: OpenAPI) { ... }
    // OK:      return (await SwaggerParser.bundle(input)) as OpenAPI
    'openapi-as-read': {
      meta: {
        docs: { description: 'the document is returned as `SwaggerParser.bundle()` read it' },
      },
      create(context) {
        return {
          FunctionDeclaration(node) {
            if (node.id?.name === 'parseOpenAPI') return
            context.report({
              node: node.id ?? node,
              message:
                '`parseOpenAPI` is the only function of this module: the document is returned as it was read. A generator that needs it in another shape reads it that way itself.',
            })
          },
          CallExpression(node) {
            const { callee } = node
            if (
              callee.type !== 'MemberExpression' ||
              callee.object.type !== 'Identifier' ||
              callee.object.name !== 'SwaggerParser' ||
              callee.property.type !== 'Identifier' ||
              callee.property.name !== 'bundle'
            ) {
              return
            }
            if (returnedAsIs(node)) return
            context.report({
              node,
              message:
                'Return what `SwaggerParser.bundle()` read as it is: `return (await SwaggerParser.bundle(input)) as OpenAPI`. Nothing is called on it and it is bound to no name.',
            })
          },
        }
      },
    },
    // Purpose: a module of the schema emitter is one function, the one it exports. What the
    //          function needs, a table or a step, is written inside it: the module is read
    //          from its signature down, and nothing beside the function grows into a second one.
    //          An import and a re-export name another module, so a barrel stays as it is.
    // NG:      const FORMAT_STRING = { email: 'email()' }
    //          export function string(schema: Schema) { ... }
    // NG:      function offsetTimePattern(precision: number) { ... }
    //          export function string(schema: Schema) { ... }
    // NG:      export function string(schema: Schema) { ... }
    //          export function text(schema: Schema) { ... }
    // OK:      export function string(schema: Schema) {
    //            const formatString = { email: 'email()' }
    //            const offsetTimePattern = (precision: number) => `...`
    //            ...
    //          }
    // OK:      export * from './string.js'
    'single-function-module': {
      meta: { docs: { description: 'a module declares one function, the one it exports' } },
      create(context) {
        return {
          Program(node) {
            let hasFunction = false
            for (const statement of node.body) {
              // An import and a re-export declare nothing here.
              if (statement.source) continue
              if (
                !hasFunction &&
                statement.type === 'ExportNamedDeclaration' &&
                statement.declaration?.type === 'FunctionDeclaration'
              ) {
                hasFunction = true
                continue
              }
              context.report({
                node: statement,
                message:
                  'This module declares one function, the one it exports. Write a constant or a helper inside that function and a type in its signature; a second exported function is a module of its own.',
              })
            }
          },
        }
      },
    },
    // Purpose: a `pattern` reaches the generated code as the regex literal `regexLiteral`
    //          returns, wherever the schema puts it. `new RegExp('<pattern>')` in the emitted
    //          code reads no inline flag (`(?i)`), adds no `u` (`\p{L}`), and throws while a
    //          request is validated where a literal would not have been written at all (#748).
    // NG:      `if(!new RegExp(${JSON.stringify(schema.pattern)}).test(val)){${report}}`
    // NG:      `${JSON.stringify(patterns)}.some((p)=>new RegExp(p).test(k))`
    // OK:      `if(!${regexLiteral(schema.pattern)}.test(val)){${report}}`
    // OK:      `[${literals.join(',')}].some((p)=>p.test(k))`
    'pattern-as-literal': {
      meta: {
        docs: {
          description: 'the generated code holds a regex literal, never the `RegExp` constructor',
        },
      },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        // The text looked for, put together here so that no string of this file holds it.
        const constructorCall = ['new', 'RegExp('].join(' ')
        const report = (node) => {
          context.report({
            node,
            message:
              'The generated code does not call the `RegExp` constructor: write the literal `regexLiteral(pattern)` returns, and nothing when it returns `undefined`. The constructor reads no inline flag, adds no `u`, and throws while a request is validated.',
          })
        }
        return {
          TemplateElement(node) {
            if (node.value.raw.includes(constructorCall)) report(node)
          },
          Literal(node) {
            if (typeof node.value === 'string' && node.value.includes(constructorCall)) report(node)
          },
        }
      },
    },
    // Purpose: make a function that answers yes/no read as a question at the call site.
    // NG:      function nullable(schema: Schema) { return schema.nullable === true }
    // OK:      function isNullable(schema: Schema) { return schema.nullable === true }
    'predicate-is-name': {
      meta: { docs: { description: 'a pure boolean predicate reads as a question' } },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        return {
          FunctionDeclaration(node) {
            if (!node.id || PREDICATE_PREFIX.test(node.id.name) || !returnsBoolean(node)) return
            context.report({
              node: node.id,
              message: `\`${node.id.name}\` answers a yes/no question, so name it \`is\`/\`has\`/\`can\` — e.g. \`is${node.id.name[0].toUpperCase()}${node.id.name.slice(1)}\` — and the call site reads as the question it asks.`,
            })
          },
        }
      },
    },
    // Purpose: the generated schema compares two values by content, as JSON Schema does (Core
    //          2020-12 §4.2.2): both sides are canonical JSON, the keys of an object in one
    //          order. `JSON.stringify(val)` alone keeps the order the keys were sent in, so
    //          `const: { x: 0, y: 0 }` refused `{"y":0,"x":0}`, and it throws on a bigint
    //          (#750). `CANONICAL_JSON_REPLACER` compares with a value of the document, and
    //          `EXACT_JSON_REPLACER` two values of a request.
    // NG:      `if(JSON.stringify(${JSON.stringify(schema.const)})!==JSON.stringify(val)){${report}}`
    // NG:      `const key=JSON.stringify(item);if(seen.has(key)){${report}}`
    // OK:      `if(${JSON.stringify(canonicalJson(schema.const))}!==JSON.stringify(val,${CANONICAL_JSON_REPLACER})){${report}}`
    // OK:      `const key=JSON.stringify(item,${EXACT_JSON_REPLACER});if(seen.has(key)){${report}}`
    'canonical-json': {
      meta: {
        docs: {
          description: 'the emitted code writes a value as canonical JSON to compare it',
        },
      },
      create(context) {
        if (isTestPath(filenameOf(context))) return {}
        const call = 'JSON.stringify('
        const replacers = new Set(['CANONICAL_JSON_REPLACER', 'EXACT_JSON_REPLACER'])
        const report = (node) => {
          context.report({
            node,
            message:
              'The emitted code compares values as canonical JSON: hand `JSON.stringify` the value and then `CANONICAL_JSON_REPLACER` to compare with a value of the document, written with `canonicalJson(value)`, or `EXACT_JSON_REPLACER` to compare two values of a request. `JSON.stringify(value)` alone depends on the order of the keys, and throws on a bigint.',
          })
        }
        return {
          TemplateLiteral(node) {
            for (const [index, quasi] of node.quasis.entries()) {
              const text = quasi.value.raw
              const at = text.indexOf(call)
              if (at === -1) continue
              // One call, which ends the text with its value: the replacer is what follows.
              const expression = node.expressions[index]
              const isCanonical =
                at === text.lastIndexOf(call) &&
                /^[\w$.]+,$/u.test(text.slice(at + call.length)) &&
                expression?.type === 'Identifier' &&
                replacers.has(expression.name)
              if (!isCanonical) report(quasi)
            }
          },
          Literal(node) {
            if (typeof node.value === 'string' && node.value.includes(call)) report(node)
          },
        }
      },
    },
  },
}
