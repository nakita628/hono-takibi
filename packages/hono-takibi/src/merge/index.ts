import type {
  BindingPattern,
  CallExpression,
  ImportDeclaration,
  Program,
  VariableDeclaration,
} from 'oxc-parser'

import { canonicalSpecifier } from '../helper/specifier.js'
// Imported from the module itself, not the helper index, which `helper/handler.ts` would
// close into a cycle with this one.
import {
  declarationOf,
  descendantsWhere,
  identifierNames,
  parseModule,
  parseSource,
  textOf,
} from '../helper/syntax.js'
import { escapeRegexLiteral } from '../utils/index.js'

/**
 * A parsed file. The tree is read for positions and names only; every piece of text that
 * is kept or moved is sliced from `code`, so comments and formatting survive a merge.
 *
 * `errors` is what stopped the parser, for a file that does not parse. Such a file has an
 * empty tree, in which every handler, route and import looks missing: a merge would write
 * the generated file over the edit that broke it. So the existing file is left exactly as
 * it is until it parses again, and the merge of the routes is taken up on the run after.
 */
type Source = {
  readonly code: string
  readonly program: Program
  readonly errors: readonly string[]
}

/**
 * A top-level `const`/`let`/`var` statement, exported or not, as TypeScript has it: the
 * `export` keyword belongs to the statement, so `start`, `end` and `text` cover it.
 * `fullStart` is where the trivia before it begins — the end of the statement before, or
 * the start of the file — so that removing the statement takes its comments with it.
 */
type VariableStatement = {
  readonly declaration: VariableDeclaration
  readonly exported: boolean
  readonly start: number
  readonly end: number
  readonly fullStart: number
  readonly text: string
}

function isInlineHandlerName(name: string) {
  return name.endsWith('Handler') && !name.endsWith('RouteHandler')
}

/**
 * Parses a code snippet for AST analysis.
 */
function parseSnippet(code: string): Source {
  return { code, ...parseSource(code) }
}

function variableStatements(source: Source): readonly VariableStatement[] {
  const { body } = source.program
  return body.flatMap((statement, index) => {
    const { node, exported } = declarationOf(statement)
    if (node.type !== 'VariableDeclaration') return []
    return [
      {
        declaration: node,
        exported,
        start: statement.start,
        end: statement.end,
        fullStart: index === 0 ? 0 : (body[index - 1]?.end ?? 0),
        text: textOf(source.code, statement),
      },
    ]
  })
}

/**
 * The name a declaration binds, as its source spells it: the identifier, or the whole
 * pattern of a destructuring, without the type annotation.
 */
function bindingName(source: Source, id: BindingPattern) {
  if (id.type === 'Identifier') return id.name
  return textOf(source.code, { start: id.start, end: id.typeAnnotation?.start ?? id.end }).trimEnd()
}

/**
 * Returns the source position just after the last import declaration.
 * Returns 0 if there are no import declarations.
 */
function getBodyStart(source: Source) {
  const decls = source.program.body.filter((statement) => statement.type === 'ImportDeclaration')
  return decls.at(-1)?.end ?? 0
}

/**
 * Applies range operations (replacements/deletions) to source code.
 *
 * Each op is [start, end, replacement]. Ops must be sorted by start position.
 * Returns the code with all operations applied.
 */
function applyRangeOps(
  code: string,
  startPos: number,
  ops: readonly (readonly [number, number, string])[],
) {
  const cursors = [startPos, ...ops.map(([, end]) => end)]
  const segments = ops.flatMap(([start, , repl], i) => [code.slice(cursors[i], start), repl])
  return [...segments, code.slice(cursors.at(-1) ?? startPos)].join('')
}

/**
 * The two files a merge reads: the one on disk and the one just generated.
 */
function makeSourcePair(existingCode: string, generatedCode: string) {
  return {
    existingFile: parseSnippet(existingCode),
    generatedFile: parseSnippet(generatedCode),
  }
}

/**
 * Collects exported handler declarations from a source file in a single pass.
 *
 * Returns a Map from handler name to its VariableStatement AST node.
 * A "handler" is any exported variable whose name ends with `Handler`.
 */
function collectExportedConsts(source: Source, suffix: string) {
  const map = new Map<string, VariableStatement>()
  for (const stmt of variableStatements(source)) {
    if (!stmt.exported) continue
    for (const decl of stmt.declaration.declarations) {
      const name = bindingName(source, decl.id)
      if (name.endsWith(suffix)) {
        map.set(name, stmt)
      }
    }
  }
  return map
}

/**
 * Lists the names of exported `const` declarations whose name ends with `suffix`.
 */
export function collectExportedNames(code: string, suffix: string) {
  return [...collectExportedConsts(parseSnippet(code), suffix).keys()]
}

/**
 * Lists the route names registered through `.openapi(xxxRoute, …)` calls in an inline
 * handler file.
 */
export function collectInlineRouteNames(code: string) {
  return [...extractOpenApiCalls(code).keys()]
}

/**
 * Collects the non-exported top-level declarations of a generated handler file by name:
 * `const app = new OpenAPIHono()` and the `function mockXxx() {…}` helpers the exported
 * handler statements depend on.
 */
function collectSupportStatements(source: Source) {
  const map = new Map<string, string>()
  for (const stmt of source.program.body) {
    const { node, exported } = declarationOf(stmt)
    if (exported) continue
    if (node.type === 'VariableDeclaration') {
      for (const decl of node.declarations) {
        map.set(bindingName(source, decl.id), textOf(source.code, stmt))
      }
    } else if (
      (node.type === 'FunctionDeclaration' || node.type === 'TSDeclareFunction') &&
      node.id !== null
    ) {
      map.set(node.id.name, textOf(source.code, stmt))
    }
  }
  return map
}

/**
 * Lists every name a file declares at the top level, including imported bindings.
 */
function collectDeclaredNames(source: Source) {
  const names = new Set<string>()
  for (const stmt of source.program.body) {
    const { node } = declarationOf(stmt)
    if (node.type === 'VariableDeclaration') {
      for (const decl of node.declarations) names.add(bindingName(source, decl.id))
    } else if (
      (node.type === 'FunctionDeclaration' ||
        node.type === 'TSDeclareFunction' ||
        node.type === 'ClassDeclaration') &&
      node.id !== null
    ) {
      names.add(node.id.name)
    } else if (node.type === 'TSEnumDeclaration') {
      names.add(node.id.name)
    } else if (node.type === 'ImportDeclaration') {
      for (const specifier of node.specifiers) names.add(specifier.local.name)
    }
  }
  return names
}

function collectIdentifiers(code: string) {
  return new Set(identifierNames(parseModule(code)))
}

/**
 * Picks the generated support declarations the merged handler body needs but the existing
 * file lacks, in generated order.
 *
 * Why: when the merge adds a handler statement (e.g. switching from `*RouteHandler` stubs to an
 * inline sub-router, or a fresh mock route), only the exported statement used to be copied, so
 * `export const usersHandler = app.openapi(…)` landed in a file with no `app`. A user who chained
 * off their own `router` must not get an unused `app` injected, so a declaration is copied only
 * when the merged body actually references it (transitively, as mocks call nested mocks).
 */
function missingSupportStatements(existingFile: Source, generatedFile: Source, mergedBody: string) {
  const declared = collectDeclaredNames(existingFile)
  const missing = [...collectSupportStatements(generatedFile)].filter(
    ([name]) => !declared.has(name),
  )
  if (missing.length === 0) return []
  const referenced = collectIdentifiers(mergedBody)
  const picked = new Set<string>()
  let changed = true
  while (changed) {
    changed = false
    for (const [name, text] of missing) {
      if (picked.has(name) || !referenced.has(name)) continue
      picked.add(name)
      changed = true
      for (const id of collectIdentifiers(text)) referenced.add(id)
    }
  }
  return missing.filter(([name]) => picked.has(name)).map(([, text]) => text)
}

/**
 * Merges generated handler code with existing handler code.
 *
 * Merge rules:
 * - Handlers in both: keep existing (user implementation wins, comments preserved)
 * - Handlers only in generated: add (new endpoints)
 * - `*RouteHandler` exports only in existing: delete (route removed from OpenAPI). Inline
 *   sub-router exports (`xxxHandler`) are deleted the same way only when the generated file is
 *   itself an inline handler file; any other `*Handler` export is the user's and is kept
 * - Non-handler code (helpers, constants, comments): keep existing
 * - Generated support declarations (`const app = new OpenAPIHono()`, `mockXxx` functions) that the
 *   merged handlers reference but the existing file lacks: add, right after the imports
 * - Imports: sync with generated (remove deleted route imports, add new ones, keep user imports)
 *
 * Uses AST for analysis only. The existing file's original text (including comments)
 * is preserved by slicing the source string, not by reconstructing from AST nodes.
 */
export function mergeHandlerFile(existingCode: string, generatedCode: string) {
  const { existingFile, generatedFile } = makeSourcePair(existingCode, generatedCode)
  if (existingFile.errors.length > 0) return existingCode

  // Single pass over each file to collect handler name → statement maps
  const existingHandlers = collectExportedConsts(existingFile, 'Handler')
  const generatedHandlers = collectExportedConsts(generatedFile, 'Handler')

  // Delete operations: codegen-owned handlers in existing but not in generated
  const generatedHasInline = [...generatedHandlers.keys()].some(isInlineHandlerName)
  const deleteOps = [...existingHandlers.entries()]
    .filter(
      ([name]) =>
        !generatedHandlers.has(name) &&
        (name.endsWith('RouteHandler') || (generatedHasInline && isInlineHandlerName(name))),
    )
    .map(([, stmt]): readonly [number, number, string] => [stmt.fullStart, stmt.end, ''])

  // Chain-merge operations: inline handlers in both — merge .openapi() calls
  const mergeOps: readonly [number, number, string][] = [...existingHandlers.entries()]
    .filter(([name]) => isInlineHandlerName(name) && generatedHandlers.has(name))
    .flatMap(([name, stmt]) => {
      const genStmt = generatedHandlers.get(name)
      if (genStmt === undefined) return []
      const merged = mergeInlineHandler(stmt.text, genStmt.text)
      if (merged === stmt.text) return []
      return [[stmt.start, stmt.end, merged]] as const
    })

  const bodyStart = getBodyStart(existingFile)

  const allOps = [...deleteOps, ...mergeOps]
    .filter(([start]) => start >= bodyStart)
    .toSorted(([a], [b]) => a - b)

  const body = applyRangeOps(existingCode, bodyStart, allOps).replaceAll(/\n{3,}/gu, '\n\n')

  // A handler the file declares in another form, `export async function xRouteHandler`, is
  // there already (#610).
  const declared = collectDeclaredNames(existingFile)
  const newHandlerStatements = [...generatedHandlers.entries()]
    .filter(([name]) => !existingHandlers.has(name) && !declared.has(name))
    .map(([, stmt]) => stmt.text)

  const mergedBody = `${body}\n${newHandlerStatements.join('\n')}`
  const mergedImports = mergeImports(existingFile, generatedFile, mergedBody)

  const supportStatements = missingSupportStatements(existingFile, generatedFile, mergedBody)

  return joinSections([
    mergedImports,
    supportStatements.join('\n\n'),
    body.trim(),
    newHandlerStatements.join('\n\n'),
  ])
}

/**
 * Merges generated `defineOpenAPIRoute` files with existing user-modified versions.
 *
 * Merge rules:
 * - Route exports (`export const xxxRoute = defineOpenAPIRoute(...)`) in both: keep existing
 *   (user handler implementation wins, comments preserved)
 * - Route exports only in generated: add (new endpoints, stub handlers)
 * - Route exports only in existing: delete (route removed from OpenAPI)
 * - Non-route code (helpers, constants, comments): keep existing
 * - Imports: sync with generated (remove deleted route imports, add new ones, keep user imports)
 *
 * Uses AST for analysis only; existing text (including comments) is preserved by slicing.
 */
export function mergeDefineFile(existingCode: string, generatedCode: string) {
  const { existingFile, generatedFile } = makeSourcePair(existingCode, generatedCode)
  if (existingFile.errors.length > 0) return existingCode
  const existingRoutes = collectExportedConsts(existingFile, 'Route')
  const generatedRoutes = collectExportedConsts(generatedFile, 'Route')
  const bodyStart = getBodyStart(existingFile)
  const deleteOps = [...existingRoutes.entries()]
    // Only a route the generator wrote is its to remove: `export const legacyRoute = '/legacy'`
    // is the user's, as a `*Handler` export of theirs is in a handler file (#610).
    .filter(([name, stmt]) => !generatedRoutes.has(name) && isDefinedRoute(stmt))
    .map(([, stmt]): readonly [number, number, string] => [stmt.fullStart, stmt.end, ''])
    .filter(([start]) => start >= bodyStart)
    .toSorted(([a], [b]) => a - b)
  const body = applyRangeOps(existingCode, bodyStart, deleteOps).replaceAll(/\n{3,}/gu, '\n\n')
  const newRouteStatements = [...generatedRoutes.entries()]
    .filter(([name]) => !existingRoutes.has(name))
    .map(([, stmt]) => stmt.text)
  // Define files import no codegen route symbols (routes are local exports), so user
  // imports named `*Route`/`*Handler` must never be dropped.
  const mergedImports = mergeImports(existingFile, generatedFile, body, false)
  return joinSections([mergedImports, body.trim(), newRouteStatements.join('\n\n')])
}

/** Whether a statement is `const xRoute = defineOpenAPIRoute(…)`, as the generator writes it. */
function isDefinedRoute(stmt: VariableStatement) {
  const init = stmt.declaration.declarations[0]?.init
  return (
    init?.type === 'CallExpression' &&
    init.callee.type === 'Identifier' &&
    init.callee.name === 'defineOpenAPIRoute'
  )
}

/** The binding of the app entry a merge tells the generator's statements by. */
type EntryNames = { readonly app: string }

// The name of an entry no group has taken it from.
const DEFAULT_ENTRY: EntryNames = { app: 'app' }

/**
 * Merges generated app file (index.ts) with existing user-modified version.
 *
 * Merge rules:
 * - What the generator owns, `export const api = app.openapi(...)` of an app that is not
 *   split and `export const books = app.openapi(...)` of each group of one that is: replaced
 *   with the generated version where it stands, placed after the statement the generator
 *   wrote before it when new, removed when no longer generated. A chain the user put between
 *   `app` and the routes, `.basePath('/api')`, is kept.
 * - Imports: sync with generated (remove deleted route/handler imports, add new ones, keep user imports)
 * - Everything else (middleware, comments, helpers): keep existing
 *
 * Uses AST for analysis only. The existing file's original text is preserved by slicing.
 */
export function mergeAppFile(
  existingCode: string,
  generatedCode: string,
  // What the entry binds for itself: the app the routes are registered on, `app2` when a
  // group took the name.
  names: EntryNames = DEFAULT_ENTRY,
) {
  const { existingFile, generatedFile } = makeSourcePair(existingCode, generatedCode)
  if (existingFile.errors.length > 0) return existingCode
  // What the generator owns, in the order it wrote it, each with the chain the user put
  // into its counterpart.
  const generatedStatements = [
    ...findOwnedStatements(generatedFile, names.app, new Set<string>()),
  ].toSorted(([, a], [, b]) => a.start - b.start)
  const existingOwned = findOwnedStatements(
    existingFile,
    names.app,
    new Set(generatedStatements.map(([name]) => name)),
  )
  const generatedOwned = generatedStatements.map(
    ([name, stmt]) =>
      [
        name,
        stmt.start,
        injectChainPrefix(
          stmt.text,
          extractChainPrefix(existingOwned.get(name)?.text ?? '', names.app),
          names.app,
        ),
      ] as const,
  )
  const placed = placeOwned(generatedOwned, existingOwned)
  const bodyStart = getBodyStart(existingFile)
  const ops = [...existingOwned]
    .flatMap(([name, stmt]): readonly (readonly [number, number, string])[] => {
      const text = placed.get(name)
      if (text !== undefined) return [[stmt.start, stmt.end, text]]
      // A statement the generator no longer writes is removed.
      return [[stmt.fullStart, stmt.end, '']]
    })
    .filter(([start]) => start >= bodyStart)
    .toSorted(([a], [b]) => a - b)
  // The generated file from its first owned statement on, chains kept, for a file that has
  // none of them yet.
  const [firstStatement] = generatedStatements
  const generatedOwnedText =
    firstStatement === undefined
      ? undefined
      : generatedStatements
          .map(([, stmt], index) => {
            const next = generatedStatements[index + 1]?.[1]
            const between = generatedCode.slice(stmt.end, next?.start)
            return `${generatedOwned[index]?.[2] ?? ''}${between}`
          })
          .join('')
  const existingBody = makeAppBody({
    existingCode,
    bodyStart,
    hasOwned: existingOwned.size > 0,
    ops,
    generatedOwnedText,
  })
  const body = existingBody.trim() || generatedCode.slice(getBodyStart(generatedFile)).trim()
  const mergedImports = mergeImports(existingFile, generatedFile, body)
  return joinSections([mergedImports, body])
}

/**
 * The text each statement of the file is replaced by, by name. A statement the file already
 * has is replaced where it stands. A new one is placed after the statement the generator
 * wrote before it, so that the order of the document is kept; the ones written before any
 * the file has go in front of the first. When the file has none of them, they stand where
 * its first owned statement did, which is replaced, not removed.
 */
function placeOwned(
  generatedOwned: readonly (readonly [string, number, string])[],
  existingOwned: ReadonlyMap<string, VariableStatement>,
) {
  const placed = new Map<string, string>()
  const head: string[] = []
  const anchors: string[] = []
  for (const [name, , text] of generatedOwned) {
    const anchor = anchors.at(-1)
    if (existingOwned.has(name)) {
      placed.set(name, [...head.splice(0), text].join('\n\n'))
      anchors.push(name)
    } else if (anchor === undefined) {
      head.push(text)
    } else {
      placed.set(anchor, `${placed.get(anchor) ?? ''}\n\n${text}`)
    }
  }
  const [first] = existingOwned.keys()
  if (head.length > 0 && first !== undefined) placed.set(first, head.join('\n\n'))
  return placed
}

// What the generator writes an export of the entry as: the app registering routes,
// `app.openapi(...)` or `app.openapiRoutes([...])`, mounting a handler file at its root,
// `app.route('/', booksHandler)`, or the app as it stands, `app`, when there is no route.
// The user may put a chain between the app and the routes, `app.basePath('/api').openapi(...)`.
function ownedShape(app: string) {
  const routes = String.raw`\.(?:openapi\(|openapiRoutes\(|route\(\s*'\/'\s*,\s*[\w$]+Handler\s*\))`
  const name = escapeRegexLiteral(app)
  return {
    written: new RegExp(String.raw`^${name}\s*(?:$|${routes})`, 'u'),
    chained: new RegExp(String.raw`^${name}\b(?:\s*$|[\s\S]*?${routes})`, 'u'),
  }
}

/**
 * The statements of the file the generator owns, by name: `export const api = app.openapi(...)`
 * of an app that is not split, `export const books = app.openapi(...)` of a group. What
 * tells one from an export the user wrote is what it is made of, as the generator writes
 * it; one of a name the generator writes this time is the generator's also with a chain the
 * user put into it.
 */
function findOwnedStatements(source: Source, app: string, written: ReadonlySet<string>) {
  const shape = ownedShape(app)
  return new Map(
    variableStatements(source)
      .filter((stmt) => stmt.exported && stmt.declaration.declarations.length === 1)
      .flatMap((stmt) => {
        const [decl] = stmt.declaration.declarations
        if (decl === undefined) return []
        const made = decl.init === null ? '' : textOf(source.code, decl.init)
        const name = bindingName(source, decl.id)
        const owned = written.has(name) ? shape.chained : shape.written
        return owned.test(made) ? [[name, stmt] as const] : []
      }),
  )
}

function injectChainPrefix(generatedText: string, chainPrefix: string, app: string) {
  if (!chainPrefix) return generatedText
  return generatedText.replace(
    new RegExp(
      String.raw`\b${escapeRegexLiteral(app)}(\s*)\.(?=\s*(?:openapiRoutes|openapi|route)\s*\()`,
      'u',
    ),
    (_, ws) => `${app}${chainPrefix}${ws}.`,
  )
}

/**
 * Builds the merged app body by replacing the owned statements where they stand, or — when
 * the file has none of them but is incomplete (lacks `export default`) — appending the
 * generated ones plus what follows them. When the file keeps `export default` but none of
 * them, treats the omission as intentional and leaves the body untouched.
 */
function makeAppBody(args: {
  readonly existingCode: string
  readonly bodyStart: number
  readonly hasOwned: boolean
  readonly ops: readonly (readonly [number, number, string])[]
  readonly generatedOwnedText: string | undefined
}) {
  const { existingCode, bodyStart } = args
  if (args.hasOwned) return applyRangeOps(existingCode, bodyStart, args.ops)
  const slice = existingCode.slice(bodyStart)
  if (slice.trim().length === 0 || args.generatedOwnedText === undefined) return slice
  if (/\bexport\s+default\b/u.test(slice)) return slice
  return `${slice.trimEnd()}\n\n${args.generatedOwnedText}`
}

/**
 * Joins non-empty sections with double newlines and ensures a trailing newline.
 */
function joinSections(sections: readonly string[]) {
  return `${sections.filter((s) => s.length > 0).join('\n\n')}\n`
}

/** A name auto-generated by the codegen (route or handler symbol). */
function isAutoName(name: string) {
  return name.endsWith('Route') || name.endsWith('Handler')
}

/**
 * Merges import declarations from two source files, into the import block of the existing
 * one: everything from the start of the file to its last import.
 *
 * For each module specifier, named imports are unioned with the following exception:
 * named imports ending in `Route` or `Handler` from the existing file are only kept
 * if they also appear in the generated file (to remove imports for deleted routes), or if
 * they are the user's own: from a module the generator imports no such name from, and still
 * used in the merged body (#610).
 *
 * Type-only imports are preserved as type-only when they appear as type-only in both sources,
 * or when they only appear in one source as type-only.
 *
 * The block is edited where it stands (#610). An import the merge changes nothing of is
 * left as it is written, and one it does change is written again in its place, with the
 * attributes it had (`with { type: 'json' }`). What is between the imports and above them
 * — comments, a licence header, a `'use client'` directive — is not touched. Imports of
 * modules the file did not import are added after the last one.
 */
function mergeImports(
  existingFile: Source,
  generatedFile: Source,
  mergedBody: string,
  dropStaleAutoNames = true,
) {
  const existingImports = parseImportDeclarations(existingFile)
  const generatedImports = parseImportDeclarations(generatedFile)
  const generatedIndex = makeGeneratedImportIndex(generatedImports)
  const filteredExisting = filterExistingImports(
    existingImports,
    generatedIndex,
    collectIdentifiers(mergedBody),
    dropStaleAutoNames,
  )
  const written = mergeImportEntries(existingImports)
  const added: string[] = []
  const ops: (readonly [number, number, string])[] = []
  const head = existingFile.code.slice(0, getBodyStart(existingFile))
  for (const [key, info] of mergeImportEntries([...filteredExisting, ...generatedImports])) {
    const lines = formatImportLine(info.spelling, info)
    const declarations = existingImports.filter(
      (entry) => canonicalSpecifier(entry.moduleSpecifier) === key,
    )
    const [first, ...rest] = declarations
    if (first === undefined) {
      added.push(...lines)
      continue
    }
    const before = written.get(key)
    if (
      before !== undefined &&
      formatImportLine(before.spelling, before).join('\n') === lines.join('\n')
    ) {
      continue
    }
    const attributes = declarations.find((entry) => entry.attributes !== '')?.attributes ?? ''
    // A declaration that is taken out goes with the line break after it.
    const removed = (entry: { readonly start: number; readonly end: number }) =>
      [entry.start, head[entry.end] === '\n' ? entry.end + 1 : entry.end, ''] as const
    ops.push(
      lines.length === 0
        ? removed(first)
        : [first.start, first.end, lines.map((line) => `${line}${attributes}`).join('\n')],
      ...rest.map(removed),
    )
  }
  const kept = applyRangeOps(
    head,
    0,
    ops.toSorted(([a], [b]) => a - b),
  )
  return [kept.replaceAll(/\n{3,}/gu, '\n\n').trim(), ...added].filter(Boolean).join('\n')
}

function parseImportDeclarations(source: Source) {
  return source.program.body
    .filter((statement): statement is ImportDeclaration => statement.type === 'ImportDeclaration')
    .map((declaration) => {
      const defaultImport = declaration.specifiers.find(
        (specifier) => specifier.type === 'ImportDefaultSpecifier',
      )
      const namespaceImport = declaration.specifiers.find(
        (specifier) => specifier.type === 'ImportNamespaceSpecifier',
      )
      const namedImports = declaration.specifiers.flatMap((specifier) => {
        if (specifier.type !== 'ImportSpecifier') return []
        return [
          {
            // The name as the source spells it, quotes included for a string name.
            name: textOf(source.code, specifier.imported),
            // `{ a as b }` has a local binding of its own; `{ a }` spells the name once.
            alias:
              specifier.local.start === specifier.imported.start ? undefined : specifier.local.name,
            isTypeOnly: specifier.importKind === 'type',
          },
        ]
      })
      return {
        start: declaration.start,
        end: declaration.end,
        // What follows the specifier, as it is written: ` with { type: 'json' }`.
        attributes: source.code.slice(declaration.source.end, declaration.end).replace(/;$/u, ''),
        moduleSpecifier: declaration.source.value,
        isTypeOnlyImport: declaration.importKind === 'type',
        defaultImport: defaultImport?.local.name,
        namespaceImport: namespaceImport?.local.name,
        namedImports,
        isSideEffectOnly: declaration.specifiers.length === 0,
      }
    })
}

/**
 * Builds canonical-path lookup tables for generated imports. Used to detect when an
 * existing import refers to a stale path (e.g., path-alias re-config) so it can be
 * dropped in favor of the generated path.
 */
function makeGeneratedImportIndex(
  generatedImports: readonly {
    readonly moduleSpecifier: string
    readonly defaultImport: string | undefined
    readonly namedImports: readonly { readonly name: string }[]
  }[],
) {
  const autoNameModules = new Map<string, string>()
  const defaultImportModules = new Map<string, string>()
  for (const entry of generatedImports) {
    if (entry.defaultImport !== undefined && entry.defaultImport !== '') {
      defaultImportModules.set(entry.defaultImport, entry.moduleSpecifier)
    }
    for (const named of entry.namedImports) {
      if (isAutoName(named.name)) {
        autoNameModules.set(named.name, entry.moduleSpecifier)
      }
    }
  }
  // The modules the generator imports a route or a handler from.
  const autoModules = new Set([...autoNameModules.values()].map(canonicalSpecifier))
  return { autoNameModules, defaultImportModules, autoModules }
}

/**
 * Filters existing imports against the generated index:
 * - Removes auto-names not present in generated (route/handler deleted), unless the name is
 *   the user's: its module is not one the generator imports routes or handlers from, and
 *   the merged body still uses it (`import { errorHandler } from '../lib/errors'`, #610)
 * - Removes auto-names whose canonical module differs (path-alias changed)
 * - Clears default imports whose canonical module differs (default re-pathed)
 */
function filterExistingImports(
  existingImports: readonly {
    readonly moduleSpecifier: string
    readonly isTypeOnlyImport: boolean
    readonly defaultImport: string | undefined
    readonly namespaceImport: string | undefined
    readonly namedImports: readonly {
      readonly name: string
      readonly alias: string | undefined
      readonly isTypeOnly: boolean
    }[]
    readonly isSideEffectOnly: boolean
  }[],
  index: {
    readonly autoNameModules: ReadonlyMap<string, string>
    readonly defaultImportModules: ReadonlyMap<string, string>
    readonly autoModules: ReadonlySet<string>
  },
  // The identifiers of the merged body.
  used: ReadonlySet<string>,
  // When false, auto-named imports (`*Route`/`*Handler`) are never dropped. Used by
  // define mode, whose files import no codegen route symbols (routes are local exports),
  // so every `*Route`-named import there is the user's own and must be preserved.
  dropStaleAutoNames = true,
) {
  return existingImports.map((entry) => {
    const defaultIsStale =
      entry.defaultImport !== undefined &&
      index.defaultImportModules.has(entry.defaultImport) &&
      !isSameModule(index.defaultImportModules.get(entry.defaultImport), entry.moduleSpecifier)
    return {
      ...entry,
      defaultImport: defaultIsStale ? undefined : entry.defaultImport,
      namedImports: entry.namedImports.filter((named) => {
        if (!isAutoName(named.name) || !dropStaleAutoNames) return true
        const canonical = index.autoNameModules.get(named.name)
        if (canonical !== undefined) return isSameModule(canonical, entry.moduleSpecifier)
        return (
          !index.autoModules.has(canonicalSpecifier(entry.moduleSpecifier)) &&
          used.has(named.alias ?? named.name)
        )
      }),
    }
  })
}

/**
 * Whether two specifiers name one module, however each spells it: `./users` and
 * `./users.ts`, `#/routes` and `#/routes/index.ts`.
 */
function isSameModule(a: string | undefined, b: string) {
  return a !== undefined && canonicalSpecifier(a) === canonicalSpecifier(b)
}

/**
 * Combines parsed import entries by module specifier. Named imports are keyed by their local
 * binding (alias when present) so `{ env as workerEnv }` and `{ env as appEnv }` coexist, and
 * every namespace import of the same module is kept. Type-only flags are AND-merged
 * (type-only only when type-only in every occurrence).
 */
function mergeImportEntries(
  entries: readonly {
    readonly moduleSpecifier: string
    readonly isTypeOnlyImport: boolean
    readonly defaultImport: string | undefined
    readonly namespaceImport: string | undefined
    readonly namedImports: readonly {
      readonly name: string
      readonly alias: string | undefined
      readonly isTypeOnly: boolean
    }[]
    readonly isSideEffectOnly: boolean
  }[],
) {
  // Keyed by the module, spelled as its first entry spells it: the existing file comes first,
  // so `./users.ts` written there is kept over the generated `./users`.
  const map = new Map<
    string,
    {
      spelling: string
      namedImports: Map<string, { readonly name: string; readonly isTypeOnly: boolean }>
      namespaceImports: readonly { readonly name: string; readonly isTypeOnly: boolean }[]
      // Type-only flag of the default/named line; undefined until an entry contributes to it.
      isTypeOnlyImport: boolean | undefined
      hasSideEffectOnly: boolean
      defaultImport?: string
    }
  >()
  for (const entry of entries) {
    const key = canonicalSpecifier(entry.moduleSpecifier)
    const prev = map.get(key)
    const namedImports = new Map(prev?.namedImports)
    for (const named of entry.namedImports) {
      const local = named.alias ?? named.name
      const prevNamed = namedImports.get(local)
      namedImports.set(local, {
        name: named.name,
        isTypeOnly:
          prevNamed === undefined ? named.isTypeOnly : prevNamed.isTypeOnly && named.isTypeOnly,
      })
    }
    const prevNamespaces = prev?.namespaceImports ?? []
    const namespaceImports =
      entry.namespaceImport === undefined
        ? prevNamespaces
        : prevNamespaces.some((ns) => ns.name === entry.namespaceImport)
          ? prevNamespaces.map((ns) =>
              ns.name === entry.namespaceImport
                ? { name: ns.name, isTypeOnly: ns.isTypeOnly && entry.isTypeOnlyImport }
                : ns,
            )
          : [...prevNamespaces, { name: entry.namespaceImport, isTypeOnly: entry.isTypeOnlyImport }]
    const contributesToNamedLine =
      entry.namedImports.length > 0 || entry.defaultImport !== undefined
    map.set(key, {
      spelling: prev?.spelling ?? entry.moduleSpecifier,
      namedImports,
      namespaceImports,
      isTypeOnlyImport: contributesToNamedLine
        ? prev?.isTypeOnlyImport === undefined
          ? entry.isTypeOnlyImport
          : prev.isTypeOnlyImport && entry.isTypeOnlyImport
        : prev?.isTypeOnlyImport,
      hasSideEffectOnly: (prev?.hasSideEffectOnly ?? false) || entry.isSideEffectOnly,
      ...(entry.defaultImport !== undefined && { defaultImport: entry.defaultImport }),
      ...(prev?.defaultImport !== undefined &&
        entry.defaultImport === undefined && { defaultImport: prev.defaultImport }),
    })
  }
  return map
}

function formatImportLine(
  moduleSpecifier: string,
  info: {
    namedImports: Map<string, { readonly name: string; readonly isTypeOnly: boolean }>
    namespaceImports: readonly { readonly name: string; readonly isTypeOnly: boolean }[]
    isTypeOnlyImport: boolean | undefined
    hasSideEffectOnly: boolean
    defaultImport?: string
  },
) {
  const lineTypeOnly = info.isTypeOnlyImport ?? false
  const prefix = lineTypeOnly ? 'import type' : 'import'
  const from = `from '${moduleSpecifier}'`
  const namedPart =
    info.namedImports.size > 0
      ? `{ ${[...info.namedImports.entries()]
          .toSorted(([a], [b]) => a.localeCompare(b))
          .map(([local, { name, isTypeOnly }]) => {
            const binding = local === name ? name : `${name} as ${local}`
            return isTypeOnly && !lineTypeOnly ? `type ${binding}` : binding
          })
          .join(', ')} }`
      : undefined
  const namespaceLines = info.namespaceImports.map(
    (ns) => `${ns.isTypeOnly ? 'import type' : 'import'} * as ${ns.name} ${from}`,
  )
  if (namedPart !== undefined) {
    const bindings = [info.defaultImport, namedPart].filter((p): p is string => p !== undefined)
    return [`${prefix} ${bindings.join(', ')} ${from}`, ...namespaceLines]
  }
  if (info.namespaceImports.length > 0) {
    return info.namespaceImports.map((ns, i) =>
      i === 0 && info.defaultImport !== undefined
        ? `${prefix} ${info.defaultImport}, * as ${ns.name} ${from}`
        : `${ns.isTypeOnly ? 'import type' : 'import'} * as ${ns.name} ${from}`,
    )
  }
  if (info.defaultImport !== undefined) return [`${prefix} ${info.defaultImport} ${from}`]
  return info.hasSideEffectOnly ? [`import '${moduleSpecifier}'`] : []
}

/**
 * Extracts the method chain between `app` and the first `.openapi(`/`.route(` call.
 *
 * For example, from `export const api=app.basePath('/api').openapi(...)`,
 * this returns `.basePath('/api')`.
 * Returns empty string if there is no prefix chain.
 */
function extractChainPrefix(apiStmtText: string, app: string) {
  const initMatch = new RegExp(String.raw`[=]\s*${escapeRegexLiteral(app)}\b`, 'u').exec(
    apiStmtText,
  )
  if (initMatch?.index === undefined) return ''
  const afterApp = apiStmtText.slice(initMatch.index + initMatch[0].length)
  const routeMatch = /\.(?:openapiRoutes|openapi|route)\s*\(/u.exec(afterApp)
  if (routeMatch === null || routeMatch.index === 0) return ''
  const candidate = afterApp.slice(0, routeMatch.index).trim()
  // Only treat as chain prefix when it actually starts with a method call (e.g. `.basePath('/api')`).
  // Why: comments alone (`// Public routes`) get returned by the trim() above and would be
  // injected directly after `app`, producing invalid `app// Public routes.openapi(...)`.
  return candidate.startsWith('.') ? candidate : ''
}

/**
 * Extracts individual .openapi() call blocks from a handler chain.
 *
 * Returns a map of route name (first argument) to the full `.openapi(...)` text,
 * ordered by appearance in the source (left-to-right within the chain).
 */
function extractOpenApiCalls(code: string) {
  // A chain parses outer-first (right-to-left), so sort by the position of the `openapi`
  // identifier to restore source order before populating the Map.
  const calls = descendantsWhere(
    parseModule(code),
    (node): node is CallExpression => node.type === 'CallExpression',
  )
    .flatMap((call) => {
      const { callee } = call
      if (
        callee.type !== 'MemberExpression' ||
        callee.property.type !== 'Identifier' ||
        callee.property.name !== 'openapi'
      ) {
        return []
      }
      return [{ call, name: callee.property }]
    })
    .toSorted((a, b) => a.name.start - b.name.start)
  const result = new Map<string, string>()
  for (const { call, name } of calls) {
    const [arg] = call.arguments
    if (arg?.type !== 'Identifier') continue
    const dotPos = name.start - 1
    result.set(arg.name, code.slice(dotPos, call.end))
  }
  return result
}

/**
 * Merges .openapi() call chains in an inline handler.
 *
 * Uses generated handler's route list as source of truth:
 * - Routes in both: keep existing implementation
 * - Routes only in generated: add from generated (new route stubs)
 * - Routes only in existing: remove (route deleted from OpenAPI spec)
 */
function mergeInlineHandler(existingText: string, generatedText: string) {
  const generatedCalls = extractOpenApiCalls(generatedText)
  if (generatedCalls.size === 0) return generatedText
  const existingCalls = extractOpenApiCalls(existingText)
  const firstCallMatch = /\.openapi\s*\(/u.exec(generatedText)
  if (firstCallMatch?.index === undefined) return generatedText
  // The part before the chain (`export const xHandler = app`) is the user's when they have a
  // chain: they may hang the routes off their own router (`= router`, `= new OpenAPIHono()`),
  // and swapping in the generated `app` would reference a binding their file never declares.
  const existingFirstCall = /\.openapi\s*\(/u.exec(existingText)
  const prefix =
    existingCalls.size > 0 && existingFirstCall?.index !== undefined
      ? existingText.slice(0, existingFirstCall.index).trimEnd()
      : generatedText.slice(0, firstCallMatch.index).trimEnd()
  const mergedCalls = [...generatedCalls.entries()].map(
    ([routeName, genCall]) => existingCalls.get(routeName) ?? genCall,
  )
  return `${prefix}\n${mergedCalls.join('\n')}`
}

// Test code generation is deprecated: hono-takibi no longer generates test files.
// /**
//  * Extracts top-level `function mockXxx(...) { ... }` definitions from test code.
//  *
//  * Returns a map of function name to block info including text and source positions.
//  */
// function extractMockFunctions(file: SourceFile, code: string) {
//   const result = new Map<string, { text: string; start: number; end: number }>()
//   for (const fn of file.getFunctions()) {
//     const name = fn.getName()
//     if (!name || !/^mock[A-Z]/u.test(name)) continue
//     const [start, end] = [fn.getStart(), fn.getEnd()]
//     result.set(name, { text: code.slice(start, end), start, end })
//   }
//   return result
// }

/**
 * Extracts `describe('METHOD /path', ...)` calls from test code.
 *
 * Also matches `describe.skip(...)` / `describe.only(...)` so user-applied test
 * modifiers are recognized as the same route — preventing duplicate describes
 * after regeneration.
 *
 * Returns a map of route identifier (e.g., "GET /users") to block info
 * including text and source positions for removal.
 */
// const DESCRIBE_MODIFIERS = new Set(['skip', 'only', 'skipIf', 'runIf', 'concurrent', 'sequential'])

// function extractRouteDescribeBlocks(file: SourceFile, code: string) {
//   const result = new Map<string, { text: string; start: number; end: number }>()
//   for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
//     const expr = call.getExpression()
//     const isDescribe =
//       (Node.isIdentifier(expr) && expr.getText() === 'describe') ||
//       (Node.isPropertyAccessExpression(expr) &&
//         Node.isIdentifier(expr.getExpression()) &&
//         expr.getExpression().getText() === 'describe' &&
//         DESCRIBE_MODIFIERS.has(expr.getName()))
//     if (!isDescribe) continue
//     const firstArg = call.getArguments()[0]
//     if (
//       !firstArg ||
//       (!Node.isStringLiteral(firstArg) && !Node.isNoSubstitutionTemplateLiteral(firstArg))
//     ) {
//       continue
//     }
//     const title = firstArg.getLiteralText()
//     if (!/^[A-Z]+\s+\//u.test(title)) continue
//     const [start, end] = [call.getStart(), call.getEnd()]
//     result.set(title, { text: code.slice(start, end), start, end })
//   }
//   return result
// }

// /**
//  * Merges generated test file with existing user-modified test file.
//  *
//  * Merge rules:
//  * - Route describe blocks (`describe('METHOD /path', ...)`) in both: keep existing (user mocks/edits preserved)
//  * - Route describe blocks only in generated: add (new route test stubs)
//  * - Route describe blocks only in existing: delete (route removed from OpenAPI)
//  * - Everything else (user mocks, custom tests, helpers): keep existing
//  * - Imports: merge (add missing, keep user imports)
//  *
//  * A "route describe block" is identified by the pattern `describe('METHOD /path', ...)`.
//  */
// export function mergeTestFile(existingCode: string, generatedCode: string) {
//   const { existingFile, generatedFile } = makeSourcePair(existingCode, generatedCode)
//   const existingBlocks = extractRouteDescribeBlocks(existingFile, existingCode)
//   const generatedBlocks = extractRouteDescribeBlocks(generatedFile, generatedCode)
//   const filteredImports = filterTestFrameworkImports(
//     mergeImports(existingFile, generatedFile),
//     generatedFile,
//   )
//   const bodyStart = getBodyStart(existingFile)
//   const staleRanges = [...existingBlocks.entries()]
//     .filter(([route]) => !generatedBlocks.has(route))
//     .map(([, block]) => [block.start, block.end] as const)
//     .filter(([start]) => start >= bodyStart)
//     .toSorted(([a], [b]) => a - b)
//   const newBlocks = [...generatedBlocks.entries()]
//     .filter(([route]) => !existingBlocks.has(route))
//     .map(([, block]) => block.text)
//   const bodyWithStaleRemoved = applyRangeOps(
//     existingCode,
//     bodyStart,
//     staleRanges.map(([start, end]) => [start, end, ''] as const),
//   ).replaceAll(/\n{3,}/gu, '\n\n')
//   const existingMocks = extractMockFunctions(existingFile, existingCode)
//   const missingMocks = [...extractMockFunctions(generatedFile, generatedCode).entries()]
//     .filter(([name]) => !existingMocks.has(name))
//     .map(([, block]) => block.text)
//   const bodyAfterMocks = insertMissingMocks(bodyWithStaleRemoved, missingMocks)
//   const body = insertNewRouteDescribes(bodyAfterMocks, newBlocks).trim()
//   return joinSections([filteredImports.join('\n'), body])
// }

// /**
//  * Drops test-framework imports from any module other than the one used by the generated
//  * file. Without this, switching frameworks (e.g. existing `vitest` → generated
//  * `vite-plus/test`) would leave duplicate framework imports.
//  */
// function filterTestFrameworkImports(mergedImports: readonly string[], generatedFile: SourceFile) {
//   const TEST_FRAMEWORK_MODULES = new Set(['vitest', 'bun:test', 'vite-plus/test'])
//   const generatedTestModule = generatedFile
//     .getImportDeclarations()
//     .map((d) => d.getModuleSpecifierValue())
//     .find((spec) => TEST_FRAMEWORK_MODULES.has(spec))
//   if (!generatedTestModule) return [...mergedImports]
//   return mergedImports.filter((line) => {
//     const spec = line.match(/from\s+'([^']+)'/u)?.[1] ?? ''
//     return !TEST_FRAMEWORK_MODULES.has(spec) || spec === generatedTestModule
//   })
// }

// /**
//  * Inserts new route describe blocks. When the body has an outer non-route describe wrapper
//  * (e.g. `describe('Users', ...)`), inserts before its closing `})` so new blocks remain
//  * nested. Otherwise appends at end — preventing the last `})` (which belongs to the last
//  * route describe) from being treated as the wrapper close.
//  */
// function insertNewRouteDescribes(body: string, newBlocks: readonly string[]) {
//   if (newBlocks.length === 0) return body
//   const lines = body.split('\n')
//   const hasOuterWrapper = [...body.matchAll(/^describe\s*\(\s*['"]([^'"]+)['"]/gmu)].some(
//     (m) => !/^[A-Z]+\s+\//u.test(m[1] ?? ''),
//   )
//   const insertLineIndex = hasOuterWrapper
//     ? lines.findLastIndex((line) => /^\s*\}\s*\)\s*;?\s*$/u.test(line))
//     : -1
//   if (insertLineIndex === -1) return [...lines, '', ...newBlocks].join('\n')
//   return [
//     ...lines.slice(0, insertLineIndex),
//     '',
//     ...newBlocks.map((block) => `  ${block}`),
//     ...lines.slice(insertLineIndex),
//   ].join('\n')
// }

/** `export * from`, `export { … } from` and `export { … }`: what re-exports, not what declares. */
function exportDeclarations(source: Source) {
  return source.program.body.flatMap((statement) => {
    if (statement.type === 'ExportAllDeclaration') {
      return [{ specifier: statement.source.value, text: textOf(source.code, statement) }]
    }
    if (statement.type === 'ExportNamedDeclaration' && statement.declaration === null) {
      return [{ specifier: statement.source?.value, text: textOf(source.code, statement) }]
    }
    return []
  })
}

/**
 * Merges the barrel file (index.ts) with the generated version.
 *
 * Every existing export is kept — the barrel may re-export hand-written modules the
 * generator knows nothing about — and `export * from` lines for newly generated
 * handler files are appended.
 */
export function mergeBarrelFile(existingCode: string, generatedCode: string) {
  const { existingFile, generatedFile } = makeSourcePair(existingCode, generatedCode)
  if (existingFile.errors.length > 0) return existingCode
  const existingModules = new Set(
    exportDeclarations(existingFile)
      .map((declaration) => declaration.specifier)
      .filter((spec): spec is string => spec !== undefined)
      .map((spec) => canonicalSpecifier(spec)),
  )
  const missingExports = exportDeclarations(generatedFile)
    .filter((declaration) => {
      const spec = declaration.specifier
      return spec !== undefined && !existingModules.has(canonicalSpecifier(spec))
    })
    .map((declaration) => declaration.text)
  if (missingExports.length === 0) return existingCode
  const base = existingCode.trimEnd()
  return `${base ? `${base}\n` : ''}${missingExports.join('\n')}\n`
}

// /**
//  * Inserts missing mock function definitions into the test body.
//  *
//  * Inserts before the first `describe(` block, or at the start of body if none found.
//  * Collapses triple+ newlines after insertion.
//  */
// function insertMissingMocks(body: string, missingMocks: readonly string[]) {
//   if (missingMocks.length === 0) return body
//   const describeMatch = body.match(/\n(?=describe\s*\()/u)
//   const inserted =
//     describeMatch?.index !== undefined
//       ? `${body.slice(0, describeMatch.index)}\n${missingMocks.join('\n\n')}\n${body.slice(describeMatch.index)}`
//       : `\n${missingMocks.join('\n\n')}\n${body}`
//   return inserted.replaceAll(/\n{3,}/gu, '\n\n')
// }
