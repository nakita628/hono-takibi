import { basename, dirname, relative } from 'node:path'

import { Effect } from 'effect'

import { COMPONENT_NAMES } from '../constants/index.js'
import { mkdir, readdir, readFile, writeFile } from '../file/index.js'
import { fmt } from '../format/index.js'
// Test code generation is deprecated: hono-takibi no longer generates test files.
// import { makeHandlerTestCode, makeHandlerTestContext } from '../generator/test/index.js'
import { defineEntries } from '../generator/zod-openapi-hono/openapi/define/index.js'
import { isHttpMethod, isOperation, isPresent } from '../guard/index.js'
import {
  collectExportedNames,
  collectInlineRouteNames,
  mergeBarrelFile,
  mergeDefineFile,
  mergeHandlerFile,
  // mergeTestFile,
} from '../merge/index.js'
import type { OpenAPI, Operation } from '../openapi/index.js'
// import { makeImports, makeModuleSpec } from './code.js'
import { makeImports, makeModuleSpec } from './code.js'
import { groupNameOf } from './group.js'
import type { Grouping } from './group.js'
import { routeName } from './identifier.js'
import { appEntryDirectory } from './path.js'

/**
 * How the files of a run are written: the `format` of the config, and the import style its
 * `pathAlias` asks for. Left out, a file is formatted with the defaults and written as it is.
 */
type WriteOptions = {
  // The config `fmt` takes, named through it: this module is at its limit of imports.
  readonly format?: Parameters<typeof fmt>[1]
  readonly importStyle?: {
    readonly fullySpecified: boolean
    readonly alias?: { readonly prefix: string; readonly directory: string }
    readonly written?: Set<string>
  }
}

function sanitizeHandlerSegment(segment: string) {
  return segment
    .replaceAll(/\{([^}]+)\}/gu, '$1')
    .replaceAll(/[^0-9A-Za-z._-]/gu, '_')
    .replaceAll(/^[._-]+|[._-]+$/gu, '')
    .replaceAll(/__+/gu, '_')
    .replaceAll(/[-._](\w)/gu, (_, char: string) => char.toUpperCase())
}

/**
 * A tag or a path segment in kebab case: every run of what is no letter or digit is a word
 * break, and so is a change of case, an acronym being one word. `Real-Time Events` as
 * `real-time-events`, `userAPIKeys` as `user-api-keys`, `{org_id}` as `org-id`.
 */
function kebabHandlerSegment(segment: string) {
  return segment
    .replaceAll(/\{([^}]+)\}/gu, '$1')
    .replaceAll(/[^0-9A-Za-z]+/gu, '-')
    .replaceAll(/([a-z0-9])([A-Z])/gu, '$1-$2')
    .replaceAll(/([A-Z])([A-Z][a-z])/gu, '$1-$2')
    .replaceAll(/^-+|-+$/gu, '')
    .toLowerCase()
}

/**
 * The name a handler file goes by in code, whatever the case of the file: the base name with
 * its hyphens read as word breaks, `real-time-events.ts` as `realTimeEvents`. A file named in
 * camel case goes by its base name as it is. The export of an inline handler file
 * (`realTimeEventsHandler`) and its group are made of this name.
 */
export function handlerNameOf(fileName: string) {
  return basename(fileName, '.ts').replaceAll(/-+([0-9A-Za-z_]?)/gu, (_, char: string) =>
    char.toUpperCase(),
  )
}

/**
 * The export of an inline handler file: the name the file goes by in code, followed by
 * `Handler`, `real-time-events.ts` as `realTimeEventsHandler`. A name that starts with a
 * digit is no identifier, so it is prefixed the way its group is: `2020-05-31.ts` as
 * `__20200531Handler` (#506).
 */
export function handlerExportOf(fileName: string) {
  const name = handlerNameOf(fileName)
  return /^[0-9]/u.test(name) ? (`__${name}Handler` as const) : (`${name}Handler` as const)
}

/**
 * Derives the handler file name for an operation, in kebab case: the first segment of its
 * path (`/` → `__root`), `/real-time-events/{id}` as `real-time-events.ts`. The tags of the
 * operation say nothing of the file.
 *
 * `index.ts` is the barrel that re-exports every handler file, so the segment `index`
 * (`/index/docs`, `/{index}/docs`) is written to `__index.ts` instead (#546): a segment in
 * kebab case never starts with `__`, so that name is no other segment's.
 */
export function makeHandlerFileName(path: string): `${string}.ts` {
  const name = kebabHandlerSegment(path.replace(/^\/+/u, '').split('/')[0] ?? '')
  if (name === '') return '__root.ts'
  if (name === 'index') return '__index.ts'
  return `${name}.ts` as const
}

/**
 * The group of the handler file an operation is written to: the name that file goes by in
 * code, `real-time-events.ts` as `realTimeEvents`, the root `/` as `__root` and the segment
 * `index` as `__index`. A name that is a word of the language is prefixed the same way,
 * `/delete` as `__delete`.
 */
export function handlerGroupOf(path: string) {
  return groupNameOf(handlerNameOf(makeHandlerFileName(path)))
}

/**
 * The group of a path where the app registers the routes itself and no handler file stands
 * for the group: the first segment in camel case as it is written, `/v2-public/ping` as
 * `v2Public`, with the same prefix for the root and for a word of the language.
 */
export function pathGroupOf(path: string) {
  const name = sanitizeHandlerSegment(path.replace(/^\/+/u, '').split('/')[0] ?? '')
  return groupNameOf(name !== '' ? name : '__root')
}

/**
 * The groups of a split app, in the order their first route stands in the document: the
 * handler files where the handlers register their routes themselves, and the group of each
 * path otherwise, `__root` among them when the root has a route. Empty when the app is not
 * split.
 *
 * `app` and the merge of its file name the bindings of the entry from these, through
 * `entryNames`, so that no group is shadowed by one.
 */
export function appGroups(
  openapi: OpenAPI,
  inline: boolean,
  inlineHandlerFileNames: readonly string[] | undefined,
  split: boolean,
): readonly string[] {
  if (!split) return []
  const names = inline
    ? (
        inlineHandlerFileNames ??
        // The handler files the operations are written to, in document order.
        Object.entries(openapi.paths).flatMap(([path, pathItem]) =>
          Object.entries(pathItem ?? {}).flatMap(([method, operation]) =>
            isHttpMethod(method) && isOperation(operation) ? [makeHandlerFileName(path)] : [],
          ),
        )
      ).map((file) => groupNameOf(handlerNameOf(file)))
    : Object.entries(openapi.paths).flatMap(([path, pathItem]) =>
        Object.entries(pathItem ?? {}).flatMap(([method, operation]) =>
          isHttpMethod(method) && isOperation(operation) ? [pathGroupOf(path)] : [],
        ),
      )
  return [...new Set(names)]
}

function isTsFileName(file: string): file is `${string}.ts` {
  return file.endsWith('.ts')
}

/** The names `collect` finds in one handler file, paired with the file they came from. */
function collectFrom(
  handlerPath: string,
  fileName: `${string}.ts`,
  collect: (code: string) => readonly string[],
) {
  return Effect.gen(function* () {
    const code = yield* readFile(`${handlerPath}/${fileName}`)
    return collect(code ?? '').map((name) => [name, fileName] as const)
  })
}

/**
 * Scans the handler directory (non-recursively) for hand-written files. Returns the file
 * names and, for every codegen key `collect` finds in a file (exported handler / route names,
 * or routes registered on an inline sub-router), the file that already holds it — an existing
 * implementation is regenerated in place rather than re-stubbed under the expected file name.
 */
function scanExistingHandlerFiles(
  handlerPath: string,
  collect: (code: string) => readonly string[],
) {
  return Effect.gen(function* () {
    const fileNames = (yield* readdir(handlerPath))
      .filter(isTsFileName)
      .filter(
        (file) => !file.endsWith('.test.ts') && !file.endsWith('.d.ts') && file !== 'index.ts',
      )
      .toSorted()
    const reads = yield* Effect.all(
      fileNames.map((fileName) => collectFrom(handlerPath, fileName, collect)),
      { concurrency: 'unbounded' },
    )
    const locations = new Map<string, `${string}.ts`>()
    for (const found of reads) {
      for (const [name, fileName] of found) {
        if (!locations.has(name)) locations.set(name, fileName)
      }
    }
    return { fileNames, locations }
  })
}

/**
 * Picks the file a generated export goes to: the file that already holds it, else the
 * expected name when that file exists, else an existing file that goes by the same name in
 * code whatever its case (`realTimeEvents.ts` for `real-time-events.ts`, and a file that
 * differs by case alone, as on a case-insensitive filesystem), else the expected name. A
 * project whose files were written in camel case keeps them.
 */
function resolveHandlerFileName(
  expected: `${string}.ts`,
  key: string,
  existing: {
    readonly fileNames: readonly `${string}.ts`[]
    readonly locations: ReadonlyMap<string, `${string}.ts`>
  },
) {
  const located = existing.locations.get(key)
  if (located !== undefined) return located
  if (existing.fileNames.includes(expected)) return expected
  const name = handlerNameOf(expected).toLowerCase()
  return existing.fileNames.find((file) => handlerNameOf(file).toLowerCase() === name) ?? expected
}

/**
 * Files the scan found codegen keys in but that hold no route of the current spec. They are
 * merged against empty generated content so stale declarations and their route imports go
 * away while the file itself — and anything hand-written in it — stays.
 */
function makeOrphanHandlers(
  existing: { readonly locations: ReadonlyMap<string, `${string}.ts`> },
  assignedFileNames: readonly string[],
) {
  return [...new Set(existing.locations.values())]
    .filter((fileName) => !assignedFileNames.includes(fileName))
    .map((fileName) => ({
      fileName,
      // testFileName: makeTestFileName(fileName),
      contents: [],
      routeNames: [],
    }))
}

// Test code generation is deprecated: hono-takibi no longer generates test files.
// function makeTestFileName(fileName: `${string}.ts`): `${string}.ts` {
//   return `${basename(fileName, '.ts')}.test.ts`
// }

// The handlers go beside the app entry, which `appEntryDirectory` derives from the routes
// output, and import the routes by the module's name: `routes` for `src/routes.ts`,
// `src/routes/index.ts` and the split directory `src/routes` alike.
function makePaths(output: string, pathAlias: string | undefined, routeImport?: string) {
  const baseDir = appEntryDirectory(output, false)
  const handlerPath = baseDir === '.' ? 'handlers' : `${baseDir}/handlers`
  const moduleName = basename(output.endsWith('/index.ts') ? dirname(output) : output, '.ts')
  const routeModuleName = moduleName === '.' || moduleName === '' ? 'index' : moduleName
  const aliasPrefix = pathAlias?.endsWith('/') === true ? pathAlias.slice(0, -1) : pathAlias
  const importFrom =
    routeImport ??
    (aliasPrefix !== undefined && aliasPrefix !== ''
      ? `${aliasPrefix}/${routeModuleName}`
      : `../${routeModuleName}`)
  // const testImportFrom = aliasPrefix ?? '..'
  // return { handlerPath, importFrom, testImportFrom } as const
  return { handlerPath, importFrom } as const
}

// What the handler of one operation is: the file it goes to, resolved against the existing
// files by the member that file exports for the route (`getUsersRoute` inline,
// `getUsersRouteHandler` in a file of its own), and the code of that member.
function makeHandlerInfo(
  paths: { readonly [k: string]: unknown },
  path: string,
  method: string,
  existing: {
    readonly fileNames: readonly `${string}.ts`[]
    readonly locations: ReadonlyMap<string, `${string}.ts`>
  },
  member: 'Route' | 'RouteHandler',
  body: (routeId: string) => string,
) {
  const routeId = routeName(method, path, paths)
  const fileName = resolveHandlerFileName(
    makeHandlerFileName(path),
    `${routeId}${member}`,
    existing,
  )
  return {
    fileName,
    contents: [body(routeId)],
    routeNames: [`${routeId}Route`],
  } as const
}

function makeInlineStubHandlerInfo(
  paths: { readonly [k: string]: unknown },
  path: string,
  method: string,
  existing: {
    readonly fileNames: readonly `${string}.ts`[]
    readonly locations: ReadonlyMap<string, `${string}.ts`>
  },
) {
  return makeHandlerInfo(
    paths,
    path,
    method,
    existing,
    'Route',
    (routeId) => `.openapi(${routeId}Route,(c)=>{})`,
  )
}

function makeInlineStubFileContent(
  handler: {
    readonly fileName: `${string}.ts`
    readonly contents: readonly string[]
    readonly routeNames: readonly string[]
  },
  importFrom: string,
) {
  const exportName = handlerExportOf(handler.fileName)
  const routeImports = [...new Set(handler.routeNames)].join(', ')
  const importRoutes = routeImports ? `import { ${routeImports} } from '${importFrom}';` : ''
  const importStatements = `import { OpenAPIHono } from '@hono/zod-openapi'\n${importRoutes}`
  const chain = handler.contents.join('\n')
  return `${importStatements}\n\nconst app = new OpenAPIHono()\n\nexport const ${exportName} = app\n${chain}`
}

function makeStubHandlerInfo(
  paths: { readonly [k: string]: unknown },
  path: string,
  method: string,
  existing: {
    readonly fileNames: readonly `${string}.ts`[]
    readonly locations: ReadonlyMap<string, `${string}.ts`>
  },
) {
  return makeHandlerInfo(
    paths,
    path,
    method,
    existing,
    'RouteHandler',
    (routeId) =>
      `export const ${routeId}RouteHandler:RouteHandler<typeof ${routeId}Route>=async(c)=>{}`,
  )
}

function makeMergedHandlers<
  T extends {
    readonly fileName: `${string}.ts`
    // readonly testFileName: `${string}.ts`
    readonly contents: readonly string[]
    readonly routeNames: readonly string[]
  },
>(handlers: readonly T[]): readonly T[] {
  const handlerMap = new Map<string, T>()

  for (const handler of handlers) {
    const existing = handlerMap.get(handler.fileName)
    if (isPresent(existing)) {
      handlerMap.set(handler.fileName, {
        ...handler,
        contents: [...existing.contents, ...handler.contents],
        routeNames: [...new Set([...existing.routeNames, ...handler.routeNames])],
      })
    } else {
      handlerMap.set(handler.fileName, handler)
    }
  }

  return [...handlerMap.values()]
}

function makeStubFileContent(
  handler: {
    readonly contents: readonly string[]
    readonly routeNames: readonly string[]
  },
  importFrom: string,
) {
  const routeTypes = [...new Set(handler.routeNames)].join(', ')
  const importRouteTypes = routeTypes ? `import type { ${routeTypes} } from '${importFrom}';` : ''
  const importStatements = `import type { RouteHandler } from '@hono/zod-openapi'\n${importRouteTypes}`
  return `${importStatements}\n\n${handler.contents.join('\n\n')}`
}

/** oxfmt, keeping the source as-is when it will not parse what we just built. */
function fmtOrKeep(source: string, write: WriteOptions) {
  return fmt(source, write.format).pipe(Effect.orElseSucceed(() => source))
}

/**
 * Writes one generated file: format it, merge it into whatever is already on disk,
 * format the merge, write. `merge` is what decides how hand-written code survives, and
 * a merge that oxfmt then rejects is still written — losing the edit would be worse.
 */
function writeMerged(
  filePath: string,
  source: string,
  merge: (existing: string, incoming: string) => string,
  write: WriteOptions,
) {
  return Effect.gen(function* () {
    const generated = yield* fmt(source, write.format)
    const existing = yield* readFile(filePath)
    const merged = existing !== null ? merge(existing, generated) : generated
    yield* writeFile(filePath, yield* fmtOrKeep(merged, write), write.importStyle)
  })
}

// Test code generation is deprecated: hono-takibi no longer generates test files.
// /** As {@link writeMerged}, but generated test code that will not format is kept too. */
// function writeMergedTest(filePath: string, source: string) {
//   return Effect.gen(function* () {
//     const generated = yield* fmtOrKeep(source)
//     const existing = yield* readFile(filePath)
//     const merged = existing !== null ? mergeTestFile(existing, generated) : generated
//     yield* writeFile(filePath, yield* fmtOrKeep(merged))
//   })
// }

/** Writes the `index.ts` that re-exports every handler file, keeping hand-added lines. */
function writeBarrel(handlerPath: string, fileNames: readonly string[], write: WriteOptions) {
  return Effect.gen(function* () {
    const generated = yield* fmt(
      fileNames.map((fileName) => `export * from './${basename(fileName, '.ts')}'`).join('\n'),
      write.format,
    )
    const barrelPath = `${handlerPath}/index.ts`
    const existing = yield* readFile(barrelPath)
    yield* writeFile(
      barrelPath,
      existing !== null ? mergeBarrelFile(existing, generated) : generated,
      write.importStyle,
    )
  })
}

/**
 * Writes one handler file.
 *
 * The three writers below differ only in how the file's contents are built and which merge
 * keeps hand-written code; from there on they are the same, so they share this.
 */
function writeHandler(options: {
  // Test code generation is deprecated: hono-takibi no longer generates test files.
  // readonly openapi: OpenAPI
  readonly handlerPath: string
  readonly handler: {
    readonly fileName: `${string}.ts`
    // readonly testFileName: `${string}.ts`
    readonly routeNames: readonly string[]
  }
  readonly fileContent: string
  readonly merge: (existing: string, incoming: string) => string
  readonly write: WriteOptions
  // readonly testImportFrom: string
  // readonly basePath: string
  // readonly testFramework: 'vitest' | 'vite-plus' | 'bun'
  // readonly testContext: ReturnType<typeof makeHandlerTestContext> | undefined
}) {
  return Effect.gen(function* () {
    const filePath = `${options.handlerPath}/${options.handler.fileName}`
    yield* writeMerged(filePath, options.fileContent, options.merge, options.write)
    // if (options.testContext === undefined || options.handler.routeNames.length === 0) return
    // const testContent = makeHandlerTestCode(
    //   options.openapi,
    //   filePath,
    //   [...options.handler.routeNames],
    //   options.testImportFrom,
    //   options.basePath,
    //   options.testFramework,
    //   options.testContext,
    // )
    // if (testContent) {
    //   yield* writeMergedTest(`${options.handlerPath}/${options.handler.testFileName}`, testContent)
    // }
  })
}

export function zodOpenAPIHonoHandler(
  openapi: OpenAPI,
  output: string,
  // Test code generation is deprecated: hono-takibi no longer generates test files.
  // test = false,
  pathAlias?: string,
  routeImport?: string,
  routeHandler = false,
  // basePath = '/',
  // testFramework: 'vitest' | 'vite-plus' | 'bun' = 'vitest',
  write: WriteOptions = {},
) {
  return Effect.gen(function* () {
    const paths = openapi.paths
    const { handlerPath, importFrom } = makePaths(output, pathAlias, routeImport)
    const existing = yield* scanExistingHandlerFiles(
      handlerPath,
      routeHandler ? (code) => collectExportedNames(code, 'RouteHandler') : collectInlineRouteNames,
    )
    const specHandlers = makeMergedHandlers(
      Object.entries(paths).flatMap(([path, pathItem]) =>
        Object.entries(pathItem ?? {})
          .filter(
            (entry): entry is [string, Operation] =>
              isHttpMethod(entry[0]) && isOperation(entry[1]),
          )
          .map(([method]) =>
            routeHandler
              ? makeStubHandlerInfo(paths, path, method, existing)
              : makeInlineStubHandlerInfo(paths, path, method, existing),
          ),
      ),
    )
    const handlers = [
      ...specHandlers,
      ...makeOrphanHandlers(
        existing,
        specHandlers.map((handler) => handler.fileName),
      ),
    ]
    // const handlerTestContext = test ? makeHandlerTestContext(openapi) : undefined
    yield* mkdir(handlerPath)
    yield* Effect.all(
      [
        ...handlers.map((handler) =>
          writeHandler({
            // openapi,
            handlerPath,
            handler,
            fileContent: routeHandler
              ? makeStubFileContent(handler, importFrom)
              : makeInlineStubFileContent(handler, importFrom),
            merge: mergeHandlerFile,
            write,
            // testImportFrom,
            // basePath,
            // testFramework,
            // testContext: handlerTestContext,
          }),
        ),
        writeBarrel(
          handlerPath,
          handlers.map((handler) => handler.fileName),
          write,
        ),
      ],
      { concurrency: 'unbounded' },
    )
  })
}

/**
 * Resolves, in spec order, the inline handler file (`handlers/<name>.ts`, one sub-router
 * each) every route of the current spec lives in, by the name of the route (`getUsers`) —
 * existing registrations win over the path derived name. The one source of where a route
 * is: the app entry mounts these files, and the groups of a split app are named after them.
 */
function resolveInlineHandlerFiles(
  openapi: OpenAPI,
  output: string,
  pathAlias?: string,
  routeImport?: string,
) {
  return Effect.gen(function* () {
    const { handlerPath } = makePaths(output, pathAlias, routeImport)
    const existing = yield* scanExistingHandlerFiles(handlerPath, collectInlineRouteNames)
    return new Map(
      Object.entries(openapi.paths).flatMap(([path, pathItem]) =>
        Object.entries(pathItem ?? {})
          .filter(
            (entry): entry is [string, Operation] =>
              isHttpMethod(entry[0]) && isOperation(entry[1]),
          )
          .map(([method]) => {
            const routeId = routeName(method, path, openapi.paths)
            return [
              routeId,
              resolveHandlerFileName(makeHandlerFileName(path), `${routeId}Route`, existing),
            ] as const
          }),
      ),
    )
  })
}

/**
 * Resolves, in spec order, the inline handler files the current spec's routes live in, so
 * the app entry can import and mount exactly those sub-routers.
 */
export function resolveInlineHandlerFileNames(
  openapi: OpenAPI,
  output: string,
  pathAlias?: string,
  routeImport?: string,
) {
  return Effect.gen(function* () {
    const files = yield* resolveInlineHandlerFiles(openapi, output, pathAlias, routeImport)
    return [...new Set(files.values())]
  })
}

/**
 * The grouping of a split app whose handlers register their routes themselves: the group of
 * an operation is the handler file its route lives in, under the name that file goes by in
 * code. The client, the rpc functions and the hooks read it from the files the app entry
 * mounts, so a route moved to another file by hand is called through the group the app
 * exports for it (#609).
 */
export function resolveInlineHandlerGrouping(openapi: OpenAPI, output: string) {
  return Effect.gen(function* () {
    const files = yield* resolveInlineHandlerFiles(openapi, output)
    const grouping: Grouping = (path, _tags, method) => {
      const file = files.get(routeName(method, path, openapi.paths))
      return file === undefined ? handlerGroupOf(path) : groupNameOf(handlerNameOf(file))
    }
    return grouping
  })
}

/**
 * Generates `defineOpenAPIRoute` files grouped by resource for a Hono app.
 *
 * Each file co-locates `createRoute(...)` with a stub handler inside
 * `defineOpenAPIRoute({ route, handler })`, so routes register via
 * `app.openapiRoutes([...])`. Component schemas are imported from `componentsOutput`.
 */
export function defineOpenAPIRouteHandler(
  openapi: OpenAPI,
  output: string,
  componentsOutput: string,
  // Test code generation is deprecated: hono-takibi no longer generates test files.
  // test = false,
  pathAlias?: string,
  // basePath = '/',
  // testFramework: 'vitest' | 'vite-plus' | 'bun' = 'vitest',
  readonly?: boolean,
  // The name a handler file imports the components by when they are in another package.
  componentsPackage?: (fromFile: string) => string | undefined,
  write: WriteOptions = {},
) {
  return Effect.gen(function* () {
    const baseDir = dirname(output)
    const handlerPath = baseDir === '.' ? 'routes' : `${baseDir}/routes`
    const existing = yield* scanExistingHandlerFiles(handlerPath, (code) =>
      collectExportedNames(code, 'Route'),
    )
    const specHandlers = defineEntries(openapi, readonly).reduce<
      ReadonlyMap<
        string,
        {
          readonly fileName: `${string}.ts`
          // readonly testFileName: `${string}.ts`
          readonly contents: readonly string[]
          readonly routeNames: readonly string[]
        }
      >
    >((acc, entry) => {
      const fileName = resolveHandlerFileName(
        makeHandlerFileName(entry.path),
        `${entry.name}Route`,
        existing,
      )
      const prev = acc.get(fileName)
      return new Map(acc).set(fileName, {
        fileName,
        // testFileName: makeTestFileName(fileName),
        contents: [...(prev?.contents ?? []), entry.code],
        routeNames: [...(prev?.routeNames ?? []), `${entry.name}Route`],
      })
    }, new Map())
    const aliasPrefix = pathAlias?.endsWith('/') === true ? pathAlias.slice(0, -1) : pathAlias
    // const testImportFrom = aliasPrefix ?? makeModuleSpec(`${handlerPath}/handler.ts`, { output })
    // The alias maps to the app entry's directory; resolve the components module relative to it
    // so nested component dirs keep their path (e.g. `src/api/components` → `@/api/components`).
    const componentsModulePath = componentsOutput.endsWith('/index.ts')
      ? dirname(componentsOutput)
      : componentsOutput.replace(/\.ts$/u, '')
    const componentsImport =
      aliasPrefix !== undefined && aliasPrefix !== ''
        ? `${aliasPrefix}/${relative(baseDir, componentsModulePath).replaceAll('\\', '/')}`
        : undefined
    const componentsMap = Object.fromEntries(
      COMPONENT_NAMES.map((kind) => [
        kind,
        {
          output: componentsOutput,
          specifier: (fromFile: string) =>
            componentsPackage?.(fromFile) ??
            componentsImport ??
            makeModuleSpec(fromFile, { output: componentsOutput }),
        },
      ]),
    )
    // const handlerTestContext = test ? makeHandlerTestContext(openapi) : undefined
    yield* mkdir(handlerPath)
    const handlerList = [
      ...specHandlers.values(),
      ...makeOrphanHandlers(existing, [...specHandlers.keys()]),
    ]
    yield* Effect.all(
      [
        ...handlerList.map((handler) =>
          writeHandler({
            // openapi,
            handlerPath,
            handler,
            fileContent: makeImports(
              handler.contents.join('\n\n'),
              `${handlerPath}/${handler.fileName}`,
              componentsMap,
              false,
              ['defineOpenAPIRoute'],
            ),
            merge: mergeDefineFile,
            write,
            // testImportFrom,
            // basePath,
            // testFramework,
            // testContext: handlerTestContext,
          }),
        ),
        writeBarrel(
          handlerPath,
          handlerList.map((handler) => handler.fileName),
          write,
        ),
      ],
      { concurrency: 'unbounded' },
    )
  })
}
