import path from 'node:path'

import SwaggerParser from '@apidevtools/swagger-parser'
import type { PlatformError } from 'effect'
import { Effect, FileSystem, Schema } from 'effect'

// Test code generation is deprecated: hono-takibi no longer generates test files.
// import type { Config, TestConfig } from '../config/index.js'
import type { Config } from '../config/index.js'
import { COMPONENT_NAMES, HOOK_LIBRARIES } from '../constants/index.js'
import { WriteOptions } from '../context/index.js'
import {
  callbacks,
  client,
  components,
  defineTemplate,
  docs,
  examples,
  headers,
  hooks,
  links,
  mediaTypes,
  mock,
  parameters,
  pathItems,
  requestBodies,
  responses,
  route,
  rpc,
  schemas,
  securitySchemes,
  takibi,
  template,
  // test,
  type,
  webhooks,
} from '../core/index.js'
import { GenerateError } from '../error/index.js'
import type { FormatError } from '../error/index.js'
import { readdir, unlink } from '../file/index.js'
import {
  appEntryDirectory,
  makeAppEntryFile,
  makeAppEntryImport,
  appEntryOutput,
  handlerGroupOf,
  resolveInlineHandlerGrouping,
  pathGroupOf,
  makeGeneratedImport,
  isInsideDirectory,
} from '../helper/index.js'
import type { Grouping } from '../helper/index.js'
import { isImportsAlias, respecifyWritten } from '../helper/specifier.js'
import type { OpenAPI } from '../openapi/index.js'

type Job = {
  readonly name: string
  readonly output: string
  readonly split: boolean
  readonly run: (
    output: string,
  ) => Effect.Effect<
    string,
    FormatError | GenerateError | PlatformError.PlatformError,
    FileSystem.FileSystem
  >
}

const decodeTypeScriptPath = Schema.decodeUnknownEffect(
  Schema.String.pipe(
    Schema.refine(Schema.is(Schema.TemplateLiteral([Schema.String, '.ts']))),
  ).annotate({
    title: 'Generator output file',
    description: 'The `.ts` path a TypeScript generator writes to.',
    examples: ['./src/routes.ts', './src/schemas/index.ts'],
  }),
)

function typeScriptPath(output: string) {
  return decodeTypeScriptPath(output).pipe(
    Effect.mapError(() => new GenerateError({ message: `Invalid output format: ${output}` })),
  )
}

function runTakibi(
  openAPI: OpenAPI,
  output: string,
  componentsOptions: Parameters<typeof takibi>[2],
) {
  return Effect.gen(function* () {
    return yield* takibi(openAPI, yield* typeScriptPath(output), componentsOptions)
  })
}

function runType(openAPI: OpenAPI, output: string, readonly?: boolean) {
  return Effect.gen(function* () {
    return yield* type(openAPI, yield* typeScriptPath(output), readonly)
  })
}

function cleanSplitDirectory(directory: string) {
  return Effect.gen(function* () {
    const names = yield* readdir(directory)
    yield* Effect.all(
      names
        .filter((name) => name.endsWith('.ts'))
        .map((name) => unlink(path.join(directory, name))),
      { concurrency: 'unbounded' },
    )
  })
}

export function cleanSplitOutputs(directories: readonly string[]) {
  return Effect.all(
    [...new Set(directories)].map((directory) => cleanSplitDirectory(directory)),
    { concurrency: 'unbounded' },
  )
}

const TYPESPEC_IMPORT = /^\s*import\s+"(?<specifier>\.{1,2}\/[^"]*)"/gmu

/**
 * The `.tsp` files reachable from `file` through relative imports, `file` included.
 *
 * Read off the source text rather than asked of the compiler: a compile is the expensive
 * part of a pass, and the only thing wanted here is which files an edit could come from.
 * An import of a directory is its `main.tsp`, as it is to the compiler. A file that
 * cannot be read is still named — it is where the fix will be written.
 */
function typeSpecSources(
  file: string,
  seen: ReadonlySet<string>,
): Effect.Effect<ReadonlySet<string>, never, FileSystem.FileSystem> {
  return Effect.gen(function* () {
    if (seen.has(file)) return seen
    const fs = yield* FileSystem.FileSystem
    const info = yield* fs.stat(file).pipe(Effect.orElseSucceed(() => null))
    if (info?.type === 'Directory') return yield* typeSpecSources(path.join(file, 'main.tsp'), seen)
    const source = file.endsWith('.tsp')
      ? yield* fs.readFileString(file).pipe(Effect.orElseSucceed(() => ''))
      : ''
    const imports = [...source.matchAll(TYPESPEC_IMPORT)]
      .map((match) => match.groups?.specifier)
      .filter((specifier) => specifier !== undefined)
      .map((specifier) => path.resolve(path.dirname(file), specifier))
    return yield* Effect.reduce(
      imports,
      (): ReadonlySet<string> => new Set([...seen, file]),
      (found, imported) => typeSpecSources(imported, found),
    )
  })
}

/**
 * The files the document at `input` reads from that sit outside its own directory.
 *
 * For a watcher, and only for a watcher. A `$ref` or a TypeSpec `import` can reach a file
 * anywhere on disk, so watching the directory `input` sits in misses some of the edits
 * that change the output; these are the files it misses.
 *
 * Nothing here feeds generation. `parseOpenAPI` still reads the document with `bundle`,
 * which is what folds a split document into one; this asks `resolve`, which stops after
 * reading the files `bundle` would go on to fold. The two read the same files, so the
 * list is the one `bundle` works from, without paying for a document nobody uses — and
 * an edit to one of them reruns the pass, where `bundle` picks the new contents up.
 *
 * Nothing under `node_modules` is named: a library the document imports is not
 * something the user edits. Fails when the document cannot be read, so the caller can
 * keep the list it already has rather than trust a partial one.
 */
export function outsideSources(input: string) {
  return Effect.gen(function* () {
    const files = input.endsWith('.tsp')
      ? [...(yield* typeSpecSources(path.resolve(input), new Set()))]
      : yield* Effect.tryPromise({
          try: async () => {
            const references = await SwaggerParser.resolve(input)
            return references.paths('file')
          },
          catch: (error) =>
            new GenerateError({ message: error instanceof Error ? error.message : String(error) }),
        })
    const inputDirectory = path.dirname(path.resolve(input))
    return [...new Set(files.map((file) => path.resolve(file)))]
      .filter(
        (file) =>
          file !== path.resolve(input) &&
          !isInsideDirectory(inputDirectory, file) &&
          !file.split(path.sep).includes('node_modules'),
      )
      .toSorted()
  })
}

// Test code generation is deprecated: hono-takibi no longer generates test files.
// export function testJob(openAPI: OpenAPI, config: TestConfig, basePath: string) {
//   return {
//     name: 'test',
//     output: config.output,
//     split: false,
//     run: (output: string) => test(openAPI, output, config.import, basePath, config.testFramework),
//   }
// }

/** The component kinds the `$ref`s under `node` point at: `#/components/<kind>/...`. */
function refKinds(node: unknown, found = new Set<string>()): ReadonlySet<string> {
  if (Array.isArray(node)) {
    for (const item of node) refKinds(item, found)
  } else if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      const kind =
        key === '$ref' && typeof value === 'string'
          ? /^#\/components\/(\w+)\//u.exec(value)?.[1]
          : undefined
      if (kind !== undefined) found.add(kind)
      else refKinds(value, found)
    }
  }
  return found
}

/**
 * Which component kinds the generated files of each output import, read from the document:
 * a file imports a kind exactly where what it is generated from holds a `$ref` to it. Routes
 * are generated from `paths`, webhooks from `webhooks`, and each component kind from its
 * own section.
 */
export function referencedKinds(openAPI: OpenAPI) {
  return new Map([
    ['routes', refKinds(openAPI.paths)],
    ['webhooks', refKinds(openAPI.webhooks)],
    ...COMPONENT_NAMES.map(
      (kind) => [`components.${kind}`, refKinds(openAPI.components?.[kind])] as const,
    ),
  ])
}

/**
 * Fails when the routes or the webhooks refer to a component kind no output holds. A routes
 * or webhooks file imports every component kind its operations refer to, from the output
 * that holds it, and a kind no output holds would be imported from a file that is never
 * written: the single `output` inlines what it refers to, `routes` does not.
 */
export function checkComponentOutputs(openAPI: OpenAPI, config: Config) {
  const referenced = referencedKinds(openAPI)
  const held: ReadonlySet<string> = new Set(
    COMPONENT_NAMES.filter((kind) => config.components?.[kind] !== undefined),
  )
  const unheld =
    config.components?.output === undefined
      ? (['routes', 'webhooks'] as const).flatMap((from) => {
          if (config[from] === undefined) return []
          const kinds = [...(referenced.get(from) ?? [])]
            .filter((kind) => !held.has(kind))
            .map((kind) => `components.${kind}`)
          return kinds.length === 0 ? [] : [[from, kinds] as const]
        })[0]
      : undefined
  if (unheld === undefined) return Effect.void
  const [from, kinds] = unheld
  return Effect.fail(
    new GenerateError({
      message: `${from} imports ${kinds.join(' and ')}, which no output holds: set components.output, or ${kinds.join(' and ')}, so that the files it imports are written.`,
    }),
  )
}

/**
 * The package a generated file is written into, as the config names it: the `package` of
 * the output the file is, or is under. A file of no output that names one is in the package
 * of the config. No `package.json` is looked for: which outputs are a package of their own
 * is what the config says.
 */
function makePackageOf(config: Config) {
  const named = [
    config.routes,
    config.webhooks,
    config.components?.output === undefined
      ? undefined
      : { output: config.components.output, package: config.components.package },
    ...COMPONENT_NAMES.map((kind) => config.components?.[kind]),
    config.client,
    config.rpc,
    ...HOOK_LIBRARIES.map((library) => config[library]),
  ].flatMap((target) =>
    target?.package === undefined ? [] : [[path.resolve(target.output), target.package] as const],
  )
  return (file: string) => {
    const resolved = path.resolve(file)
    // The longest output the file is under: a split directory inside another one names
    // its own package.
    return named
      .filter(([output]) => output === resolved || isInsideDirectory(output, resolved))
      .toSorted((a, b) => b[0].length - a[0].length)[0]?.[1]
  }
}

/**
 * Runs the jobs of a config with the `WriteOptions` it asks for: its `format`, and the import
 * style of its `pathAlias`. A `#` alias is package.json `imports`, which Node resolves without
 * searching for extensions or resolving a directory, so every specifier of a generated file
 * is completed to its file (`#/handlers/index.ts`, `./users.ts`), and once every file exists
 * the ones written before their target are completed too. Any other config is written as it is.
 */
export function withWriteOptions<Value, Failure, Requirements>(
  config: Config,
  run: Effect.Effect<Value, Failure, Requirements>,
) {
  const format = config.format ?? {}
  if (!isImportsAlias(config.pathAlias)) {
    return run.pipe(Effect.provideService(WriteOptions, { format }))
  }
  const pathAlias = config.pathAlias ?? ''
  const appOutput = appEntryOutput(config)
  const alias =
    appOutput === undefined
      ? undefined
      : {
          prefix: pathAlias.endsWith('/') ? pathAlias : `${pathAlias}/`,
          directory: path.resolve(appEntryDirectory(appOutput, config.template?.define === true)),
        }
  const importStyle = {
    fullySpecified: true,
    written: new Set<string>(),
    ...(alias === undefined ? {} : { alias }),
  }
  return Effect.gen(function* () {
    const result = yield* run
    yield* respecifyWritten(importStyle)
    return result
  }).pipe(Effect.provideService(WriteOptions, { format, importStyle }))
}

/**
 * Runs a generator that calls the app through its clients (`client`, `rpc`, the hooks) under
 * the grouping of the app, read when the job runs: the grouping of a split app whose
 * handlers register their routes themselves is read from the handler files.
 */
function withGrouping<Value, Failure, Requirements>(
  grouping: Effect.Effect<Grouping | undefined, PlatformError.PlatformError, FileSystem.FileSystem>,
  run: (grouping: Grouping | undefined) => Effect.Effect<Value, Failure, Requirements>,
) {
  return Effect.gen(function* () {
    return yield* run(yield* grouping)
  })
}

export function makeJob(openAPI: OpenAPI, config: Config): readonly Job[] {
  const defineOn = config.template?.define === true
  const appOutput = appEntryOutput(config)
  const isSplit = config.template?.split === true
  // What divides a split application. Where the handlers register their routes themselves
  // the group of an operation is the handler file its route lives in, read from the files
  // the app entry mounts (#609); otherwise the first segment of the path as it is written.
  const isInline = config.template?.define === false && !config.template.routeHandler
  const grouping: Effect.Effect<
    Grouping | undefined,
    PlatformError.PlatformError,
    FileSystem.FileSystem
  > = !isSplit
    ? Effect.succeed(undefined)
    : isInline
      ? appOutput === undefined
        ? Effect.succeed((endpoint) => handlerGroupOf(endpoint))
        : resolveInlineHandlerGrouping(openAPI, appOutput)
      : Effect.succeed((endpoint) => pathGroupOf(endpoint))
  // A client that is not an `index.ts` is re-exported by the `index.ts` beside it, and
  // imported through it — unless that file is what another generator writes.
  const generatedClient = config.client
  const clientBarrel = (() => {
    const output = generatedClient?.output
    if (output === undefined || path.basename(output) === 'index.ts') return undefined
    const barrel = path.join(path.dirname(output), 'index.ts')
    const written = [
      appOutput === undefined ? undefined : makeAppEntryFile(appOutput, defineOn),
      config.output,
      config.routes?.output,
      config.webhooks?.output,
      config.components?.output,
      ...Object.values(config.components ?? {}).map((target) =>
        typeof target === 'object' ? target.output : undefined,
      ),
      config.type?.output,
      config.rpc?.output,
      config.swr?.output,
      config['tanstack-query']?.output,
      config['preact-query']?.output,
      config['solid-query']?.output,
      config['vue-query']?.output,
      config['svelte-query']?.output,
      config['angular-query']?.output,
      config.mock?.output,
    ]
    return written.some((file) => file !== undefined && path.normalize(file) === barrel)
      ? undefined
      : barrel
  })()
  // How a generated file imports a target: relatively inside its package, under the path
  // alias when the target is in the directory of the app entry, and by the target's
  // `package` from another package.
  const packageOf = makePackageOf(config)
  const specifierOf =
    (target: { readonly output: string; readonly package?: string }) => (from: string) => {
      const samePackage = packageOf(from) === target.package
      return !samePackage && target.package !== undefined
        ? target.package
        : makeGeneratedImport(
            from,
            target.output,
            appOutput,
            samePackage ? config.pathAlias : undefined,
            defineOn,
          )
    }
  // The path alias is the alias of the package of the app: a file written into another
  // package does not use it.
  const aliasFor = (output: string) =>
    appOutput !== undefined && packageOf(output) === packageOf(appOutput)
      ? config.pathAlias
      : undefined
  // The module a generated file imports the client from: the file `client` generates,
  // through the barrel beside it unless the file is beside it too — the barrel is for the
  // others, and may come to re-export the file that would import it.
  const clientImport = (output: string) => {
    if (generatedClient === undefined) return ''
    // Resolved, so that one directory written two ways (`./src`, `src`, an absolute path)
    // is still the same directory.
    const isBeside =
      path.resolve(path.dirname(output)) === path.resolve(path.dirname(generatedClient.output))
    return specifierOf({
      output: isBeside ? generatedClient.output : (clientBarrel ?? generatedClient.output),
      ...(generatedClient.package === undefined ? {} : { package: generatedClient.package }),
    })(output)
  }
  // The routes the scaffold imports: named only when they are in another package, since a
  // relative or aliased specifier is worked out where each file is written.
  const routeImport =
    config.routes?.package !== undefined &&
    appOutput !== undefined &&
    packageOf(makeAppEntryFile(appOutput, defineOn)) !== config.routes.package
      ? config.routes.package
      : undefined
  const componentsOutput =
    config.components?.output ??
    (defineOn && appOutput ? `${path.dirname(appOutput)}/components/index.ts` : undefined)
  const rawComponents = config.components
  const componentsResolve:
    | {
        readonly [k: string]: {
          readonly output: string
          readonly split?: boolean
          readonly specifier: (fromFile: string) => string
        }
      }
    | undefined = componentsOutput
    ? Object.fromEntries(
        COMPONENT_NAMES.map((kind) => [
          kind,
          {
            output: componentsOutput,
            specifier: specifierOf({
              output: componentsOutput,
              ...(config.components?.package === undefined
                ? {}
                : { package: config.components.package }),
            }),
          },
        ]),
      )
    : rawComponents
      ? Object.fromEntries(
          COMPONENT_NAMES.flatMap((kind) => {
            const value = rawComponents[kind]
            return value
              ? ([
                  [
                    kind,
                    { output: value.output, split: value.split, specifier: specifierOf(value) },
                  ],
                ] as const)
              : []
          }),
        )
      : undefined
  return [
    config.output && !defineOn
      ? {
          name: 'zod-openapi',
          output: config.output,
          split: false,
          run: (output: string) =>
            runTakibi(openAPI, output, {
              ...(config.readonly !== undefined ? { readonly: config.readonly } : {}),
              exportSchemas: config.exportSchemas,
              exportSchemasTypes: config.exportSchemasTypes,
              exportResponses: config.exportResponses,
              exportParameters: config.exportParameters,
              exportParametersTypes: config.exportParametersTypes,
              exportExamples: config.exportExamples,
              exportRequestBodies: config.exportRequestBodies,
              exportHeaders: config.exportHeaders,
              exportHeadersTypes: config.exportHeadersTypes,
              exportSecuritySchemes: config.exportSecuritySchemes,
              exportLinks: config.exportLinks,
              exportCallbacks: config.exportCallbacks,
              exportPathItems: config.exportPathItems,
              exportMediaTypes: config.exportMediaTypes,
              exportMediaTypesTypes: config.exportMediaTypesTypes,
            }),
        }
      : undefined,
    config.webhooks
      ? {
          name: 'webhooks',
          output: config.webhooks.output,
          split: config.webhooks.split,
          run: (output: string) =>
            webhooks(
              openAPI,
              { output, split: config.webhooks?.split === true },
              componentsResolve,
              config.readonly,
            ),
        }
      : undefined,
    componentsOutput
      ? {
          name: 'components',
          output: componentsOutput,
          split: false,
          run: (output: string) => components(openAPI, output, config.readonly),
        }
      : undefined,
    config.components?.schemas
      ? {
          name: 'schemas',
          output: config.components.schemas.output,
          split: config.components.schemas.split,
          run: (output: string) =>
            schemas(
              openAPI.components?.schemas,
              output,
              config.components?.schemas?.split === true,
              config.components?.schemas?.exportTypes === true,
              config.readonly,
            ),
        }
      : undefined,
    config.components?.parameters
      ? {
          name: 'parameters',
          output: config.components.parameters.output,
          split: config.components.parameters.split,
          run: (output: string) =>
            parameters(
              openAPI.components?.parameters,
              output,
              config.components?.parameters?.split === true,
              config.components?.parameters?.exportTypes === true,
              componentsResolve,
              config.readonly,
              openAPI.components?.schemas,
            ),
        }
      : undefined,
    config.components?.headers
      ? {
          name: 'headers',
          output: config.components.headers.output,
          split: config.components.headers.split,
          run: (output: string) =>
            headers(
              openAPI.components?.headers,
              output,
              config.components?.headers?.split === true,
              config.components?.headers?.exportTypes === true,
              componentsResolve,
              config.readonly,
            ),
        }
      : undefined,
    config.components?.examples
      ? {
          name: 'examples',
          output: config.components.examples.output,
          split: config.components.examples.split,
          run: (output: string) =>
            examples(
              openAPI.components?.examples,
              output,
              config.components?.examples?.split === true,
              config.readonly,
            ),
        }
      : undefined,
    config.components?.links
      ? {
          name: 'links',
          output: config.components.links.output,
          split: config.components.links.split,
          run: (output: string) =>
            links(
              openAPI.components?.links,
              output,
              config.components?.links?.split === true,
              config.readonly,
            ),
        }
      : undefined,
    config.components?.callbacks
      ? {
          name: 'callbacks',
          output: config.components.callbacks.output,
          split: config.components.callbacks.split,
          run: (output: string) =>
            callbacks(
              openAPI.components?.callbacks,
              output,
              config.components?.callbacks?.split === true,
              componentsResolve,
              config.readonly,
            ),
        }
      : undefined,
    config.components?.pathItems
      ? {
          name: 'pathItems',
          output: config.components.pathItems.output,
          split: config.components.pathItems.split,
          run: (output: string) =>
            pathItems(
              openAPI.components ?? {},
              { output, split: config.components?.pathItems?.split === true },
              componentsResolve,
              config.readonly,
            ),
        }
      : undefined,
    config.components?.mediaTypes
      ? {
          name: 'mediaTypes',
          output: config.components.mediaTypes.output,
          split: config.components.mediaTypes.split,
          run: (output: string) =>
            mediaTypes(
              openAPI.components?.mediaTypes,
              output,
              config.components?.mediaTypes?.split === true,
              config.readonly,
              componentsResolve,
            ),
        }
      : undefined,
    config.components?.securitySchemes
      ? {
          name: 'securitySchemes',
          output: config.components.securitySchemes.output,
          split: config.components.securitySchemes.split,
          run: (output: string) =>
            securitySchemes(
              openAPI.components?.securitySchemes,
              output,
              config.components?.securitySchemes?.split === true,
              config.readonly,
            ),
        }
      : undefined,
    config.components?.requestBodies
      ? {
          name: 'requestBodies',
          output: config.components.requestBodies.output,
          split: config.components.requestBodies.split,
          run: (output: string) =>
            requestBodies(
              openAPI.components?.requestBodies,
              output,
              config.components?.requestBodies?.split === true,
              componentsResolve,
              config.readonly,
              openAPI.components?.schemas,
            ),
        }
      : undefined,
    config.components?.responses
      ? {
          name: 'responses',
          output: config.components.responses.output,
          split: config.components.responses.split,
          run: (output: string) =>
            responses(
              openAPI.components?.responses,
              output,
              config.components?.responses?.split === true,
              componentsResolve,
              config.readonly,
            ),
        }
      : undefined,
    config.routes
      ? {
          name: 'routes',
          output: config.routes.output,
          split: config.routes.split,
          run: (output: string) =>
            route(
              openAPI,
              { output, split: config.routes?.split === true },
              componentsResolve,
              config.readonly,
            ),
        }
      : undefined,
    config.type
      ? {
          name: 'type',
          output: config.type.output,
          split: false,
          run: (output: string) => runType(openAPI, output, config.type?.readonly),
        }
      : undefined,
    generatedClient && config.template && appOutput
      ? {
          name: 'client',
          output: generatedClient.output,
          split: false,
          run: (output: string) =>
            withGrouping(grouping, (groupOf) =>
              client(
                openAPI,
                output,
                generatedClient.import ??
                  makeAppEntryImport(output, appOutput, aliasFor(output), defineOn),
                generatedClient.baseUrl,
                config.basePath,
                groupOf,
                clientBarrel === undefined
                  ? undefined
                  : path.join(path.dirname(output), 'index.ts'),
                generatedClient.credentials,
              ),
            ),
        }
      : undefined,
    config.rpc
      ? {
          name: 'rpc',
          output: config.rpc.output,
          split: false,
          run: (output: string) =>
            withGrouping(grouping, (groupOf) =>
              rpc(
                openAPI,
                output,
                clientImport(output),
                'client',
                config.rpc?.parseResponse ?? false,
                config.basePath,
                config.rpc?.docs ?? false,
                groupOf,
              ),
            ),
        }
      : undefined,
    ...HOOK_LIBRARIES.map((library) => {
      const cfg = config[library]
      return cfg
        ? {
            name: library,
            output: cfg.output,
            split: false,
            run: (output: string) =>
              withGrouping(grouping, (groupOf) =>
                hooks(openAPI, output, clientImport(output), library, {
                  ...(groupOf === undefined ? {} : { grouping: groupOf }),
                  basePath: config.basePath,
                }),
              ),
          }
        : undefined
    }),
    config.mock
      ? {
          name: 'mock',
          output: config.mock.output,
          split: false,
          run: (output: string) =>
            mock(openAPI, output, config.basePath, {
              ...config.mock,
              ...(config.readonly !== undefined ? { readonly: config.readonly } : {}),
            }),
        }
      : undefined,
    config.docs
      ? {
          name: 'docs',
          output: config.docs.output,
          split: false,
          run: (output: string) =>
            docs(
              openAPI,
              output,
              config.docs?.entry,
              config.basePath,
              config.docs?.curl,
              config.docs?.baseUrl,
            ),
        }
      : undefined,
    config.template && defineOn && appOutput && componentsOutput
      ? {
          name: 'template',
          output: appOutput,
          split: false,
          run: (output: string) =>
            defineTemplate(
              openAPI,
              output,
              componentsOutput,
              // config.template?.test ?? false,
              config.basePath,
              config.pathAlias,
              routeImport,
              // config.template?.testFramework,
              config.readonly,
              isSplit,
              (from: string) =>
                config.components?.package !== undefined &&
                packageOf(from) !== packageOf(componentsOutput)
                  ? config.components.package
                  : undefined,
            ),
        }
      : config.template && !defineOn && appOutput
        ? {
            name: 'template',
            output: appOutput,
            split: false,
            run: (output: string) =>
              template(
                openAPI,
                output,
                // config.template?.test ?? false,
                config.basePath,
                config.pathAlias,
                routeImport,
                config.template?.define === false ? config.template.routeHandler : false,
                // config.template?.testFramework,
                isSplit,
              ),
          }
        : undefined,
  ].filter((job) => job !== undefined)
}
