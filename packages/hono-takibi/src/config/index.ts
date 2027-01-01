import path, { posix, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { Effect, FileSystem, Schema, SchemaIssue, SchemaTransformation } from 'effect'
import type { FormatConfig } from 'oxfmt'

import { COMPONENT_NAMES, HOOK_LIBRARIES, IDENTIFIER_PATTERN } from '../constants/index.js'
import { isInputPath, isRecord } from '../guard/index.js'

// Test code generation is deprecated: hono-takibi no longer generates test files.
// export const TestSchema = Schema.Struct({
//   output: Schema.String.annotate({
//     title: 'Output file',
//     description:
//       'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
//     examples: ['./src/test.ts', './src/test'],
//   }),
//   import: Schema.String.check(
//     Schema.isPattern(/^[^\s'"`\\]+$/u, {
//       message: 'must be a module specifier, with no whitespace or quotes',
//     }),
//   ).annotate({
//     title: 'Import specifier',
//     description: 'Module specifier the generated files use to import from `output`.',
//     examples: ['@packages/routes', '../lib', '.'],
//   }),
//   testFramework: Schema.Literals(['vitest', 'vite-plus', 'bun'])
//     .pipe(Schema.withDecodingDefault(Effect.succeed('vitest')))
//     .annotate({
//       title: 'Test framework',
//       description: 'Framework whose import specifier the generated test files use.',
//       examples: ['vitest', 'vite-plus', 'bun'],
//     }),
// }).annotate({
//   title: 'Route tests output',
//   description: 'Generates a request-level test per operation against the generated app.',
// examples: [{ output: './src/test.ts', import: '.', testFramework: 'vitest' }],
// })

const ConfigSchema = Schema.Struct({
  input: Schema.declare(isInputPath, {
    message: 'must be .yaml | .yml | .json | .tsp, or an http(s) URL',
  }).annotate({
    title: 'Input document',
    description:
      'OpenAPI or TypeSpec entry document that every generator reads: a file by its extension, or an http(s) URL.',
    examples: [
      'openapi.yaml',
      './spec/openapi.json',
      './spec/main.tsp',
      'https://example.com/openapi',
    ],
  }),
  output: Schema.optionalKey(
    Schema.declare<`${string}.ts`>(Schema.is(Schema.TemplateLiteral([Schema.String, '.ts'])), {
      message: 'must be .ts file',
    }).annotate({
      title: 'Single-file output',
      description:
        'Routes and schemas in one file. Mutually exclusive with `routes`. With `template.define` this is the app entry instead and must be an `index.ts` path.',
      examples: ['./src/routes.ts', './src/index.ts'],
    }),
  ),
  basePath: Schema.String.check(
    Schema.isPattern(/^\/[^\s'"`\\]*$/u, {
      message: "must start with '/' and contain no whitespace or quotes",
    }),
  )
    .pipe(Schema.withDecodingDefault(Effect.succeed('/')))
    .annotate({
      title: 'Base path',
      description:
        'Base path the generated Hono app is mounted on, emitted as `new OpenAPIHono().basePath(...)`. Hono wants the leading slash — without one nothing is mounted.',
      examples: ['/', '/api', '/api/v1'],
    }),
  readonly: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Emit `readonly` modifiers on the generated TypeScript types.',
    }),
  ),
  pathAlias: Schema.optionalKey(
    Schema.String.check(
      Schema.isPattern(/^[^\s'"`\\]+$/u, {
        message: 'must be an import prefix, with no whitespace or quotes',
      }),
    ).annotate({
      title: 'Path alias',
      description:
        'Import prefix the generated files use for one another instead of relative paths: `@/` where the tsconfig maps `@/*` to the directory of the app entry. It is the alias of the package this config belongs to, so only files written into that package use it; a file written into another package imports the client by `client.package`.',
      examples: ['@/', '~/'],
    }),
  ),
  format: Schema.optionalKey(
    Schema.declare<FormatConfig>(
      (value): value is FormatConfig => typeof value === 'object' && value !== null,
    ).annotate({
      title: 'Formatter options',
      description:
        'oxfmt `FormatConfig` applied to every generated file. Defaults to printWidth 100, single quotes, no semicolons.',
      examples: [{ printWidth: 80, semi: true }],
    }),
  ),
  template: Schema.optionalKey(
    Schema.Union([
      Schema.Struct({
        define: Schema.Literal(true).annotate({
          description:
            'Emit `defineOpenAPIRoute({ route, handler })` entries. Derives `routes/` next to the app entry, so it cannot be combined with `routes` or per-type component outputs.',
        }),
        split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
          description:
            'Divide the routes into groups, each exported under its name, and the rest as `api`. Every group is registered on the one app; what is divided is the type, so that a client of one group resolves the routes of that group and not of the whole application. A group is the first segment of the path, `/books` and `/books/{id}` as `books` and `/v2-public/ping` as `v2Public`. The tags of an operation do not divide the routes. The root belongs to no group.',
        }),
        // Test code generation is deprecated: hono-takibi no longer generates test files.
        // test: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
        //   description: 'Also scaffold a test file per handler.',
        // }),
        test: Schema.optionalKey(
          Schema.Never.annotate({
            message:
              'test was removed: hono-takibi no longer generates test files. The `.test.ts` files a previous run wrote are yours to keep or delete.',
          }),
        ),
        pathAlias: Schema.optionalKey(
          Schema.Never.annotate({
            message:
              'pathAlias was moved to the top level: it applies to every generated file of this package, not only to the scaffold.',
          }),
        ),
        // testFramework: Schema.Literals(['vitest', 'vite-plus', 'bun'])
        //   .pipe(Schema.withDecodingDefault(Effect.succeed('vitest')))
        //   .annotate({
        //     title: 'Test framework',
        //     description: 'Framework whose import specifier the generated test files use.',
        //     examples: ['vitest', 'vite-plus', 'bun'],
        //   }),
        testFramework: Schema.optionalKey(
          Schema.Never.annotate({
            message: 'testFramework was removed: hono-takibi no longer generates test files.',
          }),
        ),
      }),
      Schema.Struct({
        define: Schema.Literal(false)
          .pipe(Schema.withDecodingDefault(Effect.succeed(false)))
          .annotate({ description: 'Scaffold app and handler files (default).' }),
        routeHandler: Schema.Boolean.pipe(
          Schema.withDecodingDefault(Effect.succeed(false)),
        ).annotate({
          description:
            'Emit the `app.openapi()` pattern with `RouteHandler` type exports. When false, handlers import the app and register routes inline.',
        }),
        split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
          description:
            'Divide the routes into groups, each exported under its name, and the rest as `api`. Every group is registered on the one app; what is divided is the type, so that a client of one group resolves the routes of that group and not of the whole application. A group is the first segment of the path, `/books` and `/books/{id}` as `books` and `/v2-public/ping` as `v2Public`. The tags of an operation do not divide the routes. The root belongs to no group.',
        }),
        // Test code generation is deprecated: hono-takibi no longer generates test files.
        // test: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
        //   description: 'Also scaffold a test file per handler.',
        // }),
        test: Schema.optionalKey(
          Schema.Never.annotate({
            message:
              'test was removed: hono-takibi no longer generates test files. The `.test.ts` files a previous run wrote are yours to keep or delete.',
          }),
        ),
        pathAlias: Schema.optionalKey(
          Schema.Never.annotate({
            message:
              'pathAlias was moved to the top level: it applies to every generated file of this package, not only to the scaffold.',
          }),
        ),
        // testFramework: Schema.Literals(['vitest', 'vite-plus', 'bun'])
        //   .pipe(Schema.withDecodingDefault(Effect.succeed('vitest')))
        //   .annotate({
        //     title: 'Test framework',
        //     description: 'Framework whose import specifier the generated test files use.',
        //     examples: ['vitest', 'vite-plus', 'bun'],
        //   }),
        testFramework: Schema.optionalKey(
          Schema.Never.annotate({
            message: 'testFramework was removed: hono-takibi no longer generates test files.',
          }),
        ),
      }),
    ]).annotate({
      title: 'App scaffold',
      description:
        'Scaffolds the Hono app and handler stubs around the routes. Discriminated on `define`: the scaffold options are common, only `define` and `routeHandler` differ.',
      examples: [
        {
          define: false,
          routeHandler: true,
          split: false,
          // test: true,
          // testFramework: 'vitest',
        },
        // { define: true, split: false, test: true, testFramework: 'vitest' },
        { define: true, split: false },
      ],
    }),
  ),
  exportSchemas: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
    description: 'Re-export `components.schemas` from the generated code.',
  }),
  exportSchemasTypes: Schema.Boolean.pipe(
    Schema.withDecodingDefault(Effect.succeed(false)),
  ).annotate({
    description: 'Also export the TypeScript type inferred from each `components.schemas` entry.',
  }),
  exportResponses: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
    description: 'Re-export `components.responses` from the generated code.',
  }),
  exportParameters: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate(
    {
      description: 'Re-export `components.parameters` from the generated code.',
    },
  ),
  exportParametersTypes: Schema.Boolean.pipe(
    Schema.withDecodingDefault(Effect.succeed(false)),
  ).annotate({
    description:
      'Also export the TypeScript type inferred from each `components.parameters` entry.',
  }),
  exportExamples: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
    description: 'Re-export `components.examples` from the generated code.',
  }),
  exportRequestBodies: Schema.Boolean.pipe(
    Schema.withDecodingDefault(Effect.succeed(false)),
  ).annotate({
    description: 'Re-export `components.requestBodies` from the generated code.',
  }),
  exportHeaders: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
    description: 'Re-export `components.headers` from the generated code.',
  }),
  exportHeadersTypes: Schema.Boolean.pipe(
    Schema.withDecodingDefault(Effect.succeed(false)),
  ).annotate({
    description: 'Also export the TypeScript type inferred from each `components.headers` entry.',
  }),
  exportSecuritySchemes: Schema.Boolean.pipe(
    Schema.withDecodingDefault(Effect.succeed(false)),
  ).annotate({
    description: 'Re-export `components.securitySchemes` from the generated code.',
  }),
  exportLinks: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
    description: 'Re-export `components.links` from the generated code.',
  }),
  exportCallbacks: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
    description: 'Re-export `components.callbacks` from the generated code.',
  }),
  exportPathItems: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
    description: 'Re-export `components.pathItems` from the generated code.',
  }),
  exportMediaTypes: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate(
    {
      description: 'Re-export `components.mediaTypes` from the generated code.',
    },
  ),
  exportMediaTypesTypes: Schema.Boolean.pipe(
    Schema.withDecodingDefault(Effect.succeed(false)),
  ).annotate({
    description:
      'Also export the TypeScript type inferred from each `components.mediaTypes` entry.',
  }),
  routes: Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output target',
        description:
          'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
        examples: ['./src/routes.ts', './src/routes'],
      }),
      split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
        description: 'Write one file per entry into `output` rather than a single file.',
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
          examples: ['@packages/routes'],
        }),
      ),
    })
      .check(
        Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
          message: 'split mode requires directory, not .ts file',
        }),
      )
      .annotate({
        title: 'Routes output',
        description:
          'Destination for the `createRoute(...)` definitions built from `paths`. Mutually exclusive with `output` and with `template.define`.',
      }),
  ),
  webhooks: Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output target',
        description:
          'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
        examples: ['./src/webhooks.ts', './src/webhooks'],
      }),
      split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
        description: 'Write one file per entry into `output` rather than a single file.',
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
          examples: ['@packages/routes'],
        }),
      ),
    })
      .check(
        Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
          message: 'split mode requires directory, not .ts file',
        }),
      )
      .annotate({
        title: 'Webhooks output',
        description: 'Destination for the route definitions built from `webhooks`.',
      }),
  ),
  components: Schema.optionalKey(
    Schema.Struct({
      output: Schema.optionalKey(
        Schema.declare<`${string}.ts`>(Schema.is(Schema.TemplateLiteral([Schema.String, '.ts'])), {
          message: 'must be .ts file',
        }).annotate({
          title: 'Single-file components output',
          description:
            'Every component section in one file. Mutually exclusive with the per-type fields below.',
          examples: ['./src/components/index.ts'],
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'Module the generated files of other packages import `output` from: the name of the package it is written into. Goes with `output`; a per-type output names its own.',
          examples: ['@packages/components'],
        }),
      ),
      schemas: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/schemas.ts', './src/schemas'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          exportTypes: Schema.Boolean.pipe(
            Schema.withDecodingDefault(Effect.succeed(false)),
          ).annotate({
            description: 'Also export the TypeScript type inferred from each generated schema.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Schemas output',
            description: 'Destination for `components.schemas`.',
          }),
      ),
      responses: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/responses.ts', './src/responses'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Responses output',
            description: 'Destination for `components.responses`.',
          }),
      ),
      parameters: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/parameters.ts', './src/parameters'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          exportTypes: Schema.Boolean.pipe(
            Schema.withDecodingDefault(Effect.succeed(false)),
          ).annotate({
            description: 'Also export the TypeScript type inferred from each generated schema.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Parameters output',
            description: 'Destination for `components.parameters`.',
          }),
      ),
      examples: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/examples.ts', './src/examples'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Examples output',
            description: 'Destination for `components.examples`.',
          }),
      ),
      requestBodies: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/requestBodies.ts', './src/requestBodies'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Request bodies output',
            description: 'Destination for `components.requestBodies`.',
          }),
      ),
      headers: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/headers.ts', './src/headers'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          exportTypes: Schema.Boolean.pipe(
            Schema.withDecodingDefault(Effect.succeed(false)),
          ).annotate({
            description: 'Also export the TypeScript type inferred from each generated schema.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Headers output',
            description: 'Destination for `components.headers`.',
          }),
      ),
      securitySchemes: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/securitySchemes.ts', './src/securitySchemes'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Security schemes output',
            description: 'Destination for `components.securitySchemes`.',
          }),
      ),
      links: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/links.ts', './src/links'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Links output',
            description: 'Destination for `components.links`.',
          }),
      ),
      callbacks: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/callbacks.ts', './src/callbacks'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Callbacks output',
            description: 'Destination for `components.callbacks`.',
          }),
      ),
      pathItems: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/pathItems.ts', './src/pathItems'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Path items output',
            description: 'Destination for `components.pathItems`.',
          }),
      ),
      mediaTypes: Schema.optionalKey(
        Schema.Struct({
          output: Schema.String.annotate({
            title: 'Output target',
            description:
              'A `.ts` file, or a directory — which takes one file per entry when `split` is true, and its `index.ts` when not.',
            examples: ['./src/mediaTypes.ts', './src/mediaTypes'],
          }),
          split: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
            description: 'Write one file per entry into `output` rather than a single file.',
          }),
          exportTypes: Schema.Boolean.pipe(
            Schema.withDecodingDefault(Effect.succeed(false)),
          ).annotate({
            description: 'Also export the TypeScript type inferred from each generated schema.',
          }),
          import: Schema.optionalKey(
            Schema.Never.annotate({
              message:
                'import was removed: a generated file imports another one relatively, under pathAlias inside the directory of the app entry, or by package from another package.',
            }),
          ),
          package: Schema.optionalKey(
            Schema.String.check(
              Schema.isPattern(/^[^\s'"`\\]+$/u, {
                message: 'must be a module specifier, with no whitespace or quotes',
              }),
            ).annotate({
              title: 'Package name',
              description:
                'Module the generated files of other packages import `output` from: the name of the package it is written into. An output that names the same `package` imports it relatively, or under `pathAlias`; every other output imports it by this name.',
              examples: ['@packages/routes'],
            }),
          ),
        })
          .check(
            Schema.makeFilter((v) => !(v.split && v.output.endsWith('.ts')), {
              message: 'split mode requires directory, not .ts file',
            }),
          )
          .annotate({
            title: 'Media types output',
            description: 'Destination for `components.mediaTypes`.',
          }),
      ),
    })
      .check(
        Schema.makeFilter(
          (v) => v.output === undefined || !COMPONENT_NAMES.some((k) => v[k] !== undefined),
          {
            message:
              'components.output is mutually exclusive with per-type component outputs (schemas, responses, ...). Use output for single-file mode, or per-type fields for split mode.',
          },
        ),
        Schema.makeFilter((v) => v.package === undefined || v.output !== undefined, {
          message:
            'components.package goes with components.output: a per-type output names its package in its own block.',
        }),
      )
      .annotate({
        title: 'Components output',
        description:
          'Destination for `components`. Either `output` for one file, or per-type fields that each get their own target.',
      }),
  ),
  type: Schema.optionalKey(
    Schema.Struct({
      readonly: Schema.optionalKey(
        Schema.Boolean.annotate({
          description: 'Emit `readonly` modifiers on the declared types.',
        }),
      ),
      output: Schema.declare<`${string}.ts`>(
        Schema.is(Schema.TemplateLiteral([Schema.String, '.ts'])),
        { message: 'must be .ts file' },
      ).annotate({ title: 'Types output file', examples: ['./src/types.ts'] }),
    }).annotate({
      title: 'Standalone types output',
      description:
        'Plain TypeScript declarations for every operation and component, independent of the Zod schemas.',
      examples: [{ output: './src/types.ts', readonly: true }],
    }),
  ),
  client: Schema.optionalKey(
    Schema.Struct({
      output: Schema.declare<`${string}.ts`>(
        Schema.is(Schema.TemplateLiteral([Schema.String, '.ts'])),
        { message: 'must be .ts file' },
      ).annotate({ title: 'Client output file', examples: ['./src/client.ts'] }),
      baseUrl: Schema.Union([
        // A same-origin path (`/`, the default, or `/api`) is the only URL written into the
        // file: it resolves against the page's origin in every environment. A fixed URL (and
        // `//host`, which names another origin) differs between environments, so it is read
        // from the environment instead.
        Schema.String.check(
          Schema.isPattern(/^\/(?![/\\])[^\s'"`\\]*$/u, {
            message:
              "a fixed URL was removed: leave baseUrl out (or set a path such as '/' or '/api') for the same origin, or read it from the environment with { env } or { env, import }",
          }),
        ),
        // An object that names a module is read as one: the member that takes `import` stands
        // first, since the other would take the object as well and leave `import` out.
        Schema.Struct({
          env: Schema.String.check(
            Schema.isPattern(/^[A-Za-z_][A-Za-z0-9_]*$/u, {
              message: 'must be the name of an environment variable',
            }),
          ).annotate({
            title: 'Environment variable',
            description:
              'The property of the imported environment object that holds the base URL: `API_URL` for `env.API_URL`.',
            examples: ['API_URL'],
          }),
          import: Schema.String.check(
            Schema.isPattern(/^[^\s'"`\\]+$/u, {
              message: 'must be a module specifier, with no whitespace or quotes',
            }),
          ).annotate({
            title: 'Import specifier',
            description:
              'The module of yours that exports the environment object, written into the client file as it stands: `@/env`, `../env`. Such a module validates its exports (t3-env, valibot, zod), so the property is there and no `/` fallback is written.',
            examples: ['@/env', '../env'],
          }),
          name: Schema.String.check(
            Schema.isPattern(IDENTIFIER_PATTERN, {
              message: 'must be a JavaScript identifier',
            }),
          )
            .pipe(Schema.withDecodingDefault(Effect.succeed('env')))
            .annotate({
              title: 'Environment export name',
              description:
                'The named export of `import` that is the environment object, `env` when left out.',
              examples: ['env'],
            }),
        }),
        Schema.Struct({
          env: Schema.String.check(
            Schema.isPattern(/^[A-Za-z_][A-Za-z0-9_]*$/u, {
              message: 'must be the name of an environment variable',
            }),
          ).annotate({
            title: 'Environment variable',
            description:
              'The environment variable the base URL is read from when the client is created, asserted present with `!`: `VITE_API_URL` for a Vite build (only `VITE_`-prefixed variables reach the browser), `API_URL` for Node.js. Set it in every environment; nothing stands in for it.',
            examples: ['VITE_API_URL', 'API_URL'],
          }),
          source: Schema.Literals(['import.meta.env', 'process.env'])
            .pipe(Schema.withDecodingDefault(Effect.succeed('import.meta.env')))
            .annotate({
              title: 'Where the variable is read from',
              description:
                '`import.meta.env` (the default) for code a bundler such as Vite builds, `process.env` for code Node.js runs.',
              examples: ['import.meta.env', 'process.env'],
            }),
        }),
      ])
        .pipe(Schema.withDecodingDefault(Effect.succeed('/')))
        .annotate({
          title: 'Base URL',
          description:
            'What the client is created with, `hc(baseUrl)`. `/` (the default) or another path such as `/api` is written into the file for same-origin requests, for an API the framework mounts on a sub-path (HonoX); a fixed URL, or `//host`, is not taken, since it differs between environments. `{ env }` reads an environment variable when the client is created, `import.meta.env.VITE_API_URL!` for a Vite build or `process.env.API_URL!` with `source: "process.env"`; it is asserted present, with no fallback. `{ env, import }` reads a property of an environment object a module of yours exports, `env.API_URL` from `@/env`, with no fallback: the module answers for the value.',
          examples: [
            '/',
            '/api',
            { env: 'VITE_API_URL', source: 'import.meta.env' },
            { env: 'API_URL', import: '@/env', name: 'env' },
          ],
        }),
      import: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'App import specifier',
          description:
            'Module the client imports the type of the app from. Left out, the app entry is imported relatively, or under `pathAlias`. Name the package of the app when the client is written into another package: `@packages/server`, whose `exports` (or `main`) point at the app entry.',
          examples: ['@packages/server', '../server'],
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'Module the generated files of other packages import the client from: the name of the package the client is written into. `rpc` and the hooks that name the same `package` import it relatively, as they do without this; the others import it by this name.',
          examples: ['@packages/client'],
        }),
      ),
      credentials: Schema.optionalKey(
        Schema.Literals(['include', 'same-origin', 'omit']).annotate({
          title: 'Credentials',
          description:
            'The `credentials` of every request the client sends, written as `hc(baseUrl, { init: { credentials } })`: the `RequestCredentials` of `fetch`. `include` sends the cookies to any origin, which a client of an API on another origin needs for a session cookie (the server answers with `Access-Control-Allow-Credentials: true`); `same-origin`, the default of the browser, sends them to the origin of the page alone; `omit` sends none. Left out, nothing is written and the browser decides.',
          examples: ['include'],
        }),
      ),
    }).annotate({
      title: 'Typed client',
      description:
        'The Hono client of the scaffolded app, with its type declared once so that it is worked out when the file is compiled. With `template.split`, one client for each group, `booksClient` for `books`, and `client` for the routes that belong to none. `rpc` and the hooks import from it: relatively, or by `package` from another package. Needs `template`.',
      examples: [
        { output: './src/client.ts', baseUrl: '/' },
        { output: './src/client.ts', baseUrl: '/', credentials: 'include' },
        {
          output: '../client/src/client.ts',
          baseUrl: '/',
          import: '@packages/server',
          package: '@packages/client',
        },
      ],
    }),
  ),
  rpc: Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output file',
        description:
          'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
        examples: ['./src/rpc.ts', './src/rpc'],
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: rpc and the hooks import the client the client block generates. A file written into another package imports it by client.package.',
        }),
      ),
      client: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'client was removed: the generated client is exported as `client`, and a group of a split app as `<group>Client`.',
        }),
      ),
      parseResponse: Schema.Boolean.pipe(
        Schema.withDecodingDefault(Effect.succeed(false)),
      ).annotate({
        description: 'Wrap each call in `parseResponse` so it resolves to the parsed body.',
      }),
      docs: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))).annotate({
        description: 'Emit the operation summary and description as JSDoc.',
      }),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'The name of the package `output` is written into, when that is not the package of the config. With the `client.package` of the client it imports the client relatively; with any other name, or none, it imports a client that names a `package` by that name.',
          examples: ['@packages/client'],
        }),
      ),
      split: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'split was removed: rpc and hooks are always generated into a single file. Set output to a .ts file path and delete the directory the previous run wrote.',
        }),
      ),
    }).annotate({
      title: 'RPC wrappers target',
      description: 'Typed function wrappers around the Hono RPC client, one per operation.',
      examples: [
        {
          output: './src/rpc.ts',
          parseResponse: false,
          docs: false,
        },
      ],
    }),
  ),
  swr: Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output file',
        description:
          'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
        examples: ['./src/swr.ts', './src/swr'],
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: rpc and the hooks import the client the client block generates. A file written into another package imports it by client.package.',
        }),
      ),
      client: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'client was removed: the generated client is exported as `client`, and a group of a split app as `<group>Client`.',
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'The name of the package `output` is written into, when that is not the package of the config. With the `client.package` of the client it imports the client relatively; with any other name, or none, it imports a client that names a `package` by that name.',
          examples: ['@packages/client'],
        }),
      ),
      split: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'split was removed: rpc and hooks are always generated into a single file. Set output to a .ts file path and delete the directory the previous run wrote.',
        }),
      ),
    }).annotate({
      title: 'SWR hooks output',
      description: 'Generates `useSWR` / `useSWRMutation` hooks per operation.',
      examples: [{ output: './src/swr.ts' }],
    }),
  ),
  'tanstack-query': Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output file',
        description:
          'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
        examples: ['./src/tanstack-query.ts', './src/tanstack-query'],
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: rpc and the hooks import the client the client block generates. A file written into another package imports it by client.package.',
        }),
      ),
      client: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'client was removed: the generated client is exported as `client`, and a group of a split app as `<group>Client`.',
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'The name of the package `output` is written into, when that is not the package of the config. With the `client.package` of the client it imports the client relatively; with any other name, or none, it imports a client that names a `package` by that name.',
          examples: ['@packages/client'],
        }),
      ),
      split: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'split was removed: rpc and hooks are always generated into a single file. Set output to a .ts file path and delete the directory the previous run wrote.',
        }),
      ),
    }).annotate({
      title: 'TanStack Query hooks output',
      description: 'Generates `@tanstack/react-query` hooks per operation.',
      examples: [{ output: './src/tanstack-query.ts' }],
    }),
  ),
  'preact-query': Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output file',
        description:
          'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
        examples: ['./src/preact-query.ts', './src/preact-query'],
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: rpc and the hooks import the client the client block generates. A file written into another package imports it by client.package.',
        }),
      ),
      client: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'client was removed: the generated client is exported as `client`, and a group of a split app as `<group>Client`.',
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'The name of the package `output` is written into, when that is not the package of the config. With the `client.package` of the client it imports the client relatively; with any other name, or none, it imports a client that names a `package` by that name.',
          examples: ['@packages/client'],
        }),
      ),
      split: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'split was removed: rpc and hooks are always generated into a single file. Set output to a .ts file path and delete the directory the previous run wrote.',
        }),
      ),
    }).annotate({
      title: 'Preact Query hooks output',
      description: 'Generates `@tanstack/preact-query` hooks per operation.',
      examples: [{ output: './src/preact-query.ts' }],
    }),
  ),
  'solid-query': Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output file',
        description:
          'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
        examples: ['./src/solid-query.ts', './src/solid-query'],
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: rpc and the hooks import the client the client block generates. A file written into another package imports it by client.package.',
        }),
      ),
      client: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'client was removed: the generated client is exported as `client`, and a group of a split app as `<group>Client`.',
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'The name of the package `output` is written into, when that is not the package of the config. With the `client.package` of the client it imports the client relatively; with any other name, or none, it imports a client that names a `package` by that name.',
          examples: ['@packages/client'],
        }),
      ),
      split: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'split was removed: rpc and hooks are always generated into a single file. Set output to a .ts file path and delete the directory the previous run wrote.',
        }),
      ),
    }).annotate({
      title: 'Solid Query hooks output',
      description: 'Generates `@tanstack/solid-query` hooks per operation.',
      examples: [{ output: './src/solid-query.ts' }],
    }),
  ),
  'vue-query': Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output file',
        description:
          'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
        examples: ['./src/vue-query.ts', './src/vue-query'],
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: rpc and the hooks import the client the client block generates. A file written into another package imports it by client.package.',
        }),
      ),
      client: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'client was removed: the generated client is exported as `client`, and a group of a split app as `<group>Client`.',
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'The name of the package `output` is written into, when that is not the package of the config. With the `client.package` of the client it imports the client relatively; with any other name, or none, it imports a client that names a `package` by that name.',
          examples: ['@packages/client'],
        }),
      ),
      split: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'split was removed: rpc and hooks are always generated into a single file. Set output to a .ts file path and delete the directory the previous run wrote.',
        }),
      ),
    }).annotate({
      title: 'Vue Query hooks output',
      description: 'Generates `@tanstack/vue-query` hooks per operation.',
      examples: [{ output: './src/vue-query.ts' }],
    }),
  ),
  'svelte-query': Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output file',
        description:
          'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
        examples: ['./src/svelte-query.ts', './src/svelte-query'],
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: rpc and the hooks import the client the client block generates. A file written into another package imports it by client.package.',
        }),
      ),
      client: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'client was removed: the generated client is exported as `client`, and a group of a split app as `<group>Client`.',
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'The name of the package `output` is written into, when that is not the package of the config. With the `client.package` of the client it imports the client relatively; with any other name, or none, it imports a client that names a `package` by that name.',
          examples: ['@packages/client'],
        }),
      ),
      split: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'split was removed: rpc and hooks are always generated into a single file. Set output to a .ts file path and delete the directory the previous run wrote.',
        }),
      ),
    }).annotate({
      title: 'Svelte Query hooks output',
      description: 'Generates `@tanstack/svelte-query` hooks per operation.',
      examples: [{ output: './src/svelte-query.ts' }],
    }),
  ),
  'angular-query': Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output file',
        description:
          'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
        examples: ['./src/angular-query.ts', './src/angular-query'],
      }),
      import: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'import was removed: rpc and the hooks import the client the client block generates. A file written into another package imports it by client.package.',
        }),
      ),
      client: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'client was removed: the generated client is exported as `client`, and a group of a split app as `<group>Client`.',
        }),
      ),
      package: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a module specifier, with no whitespace or quotes',
          }),
        ).annotate({
          title: 'Package name',
          description:
            'The name of the package `output` is written into, when that is not the package of the config. With the `client.package` of the client it imports the client relatively; with any other name, or none, it imports a client that names a `package` by that name.',
          examples: ['@packages/client'],
        }),
      ),
      split: Schema.optionalKey(
        Schema.Never.annotate({
          message:
            'split was removed: rpc and hooks are always generated into a single file. Set output to a .ts file path and delete the directory the previous run wrote.',
        }),
      ),
    }).annotate({
      title: 'Angular Query hooks output',
      description: 'Generates `@tanstack/angular-query` hooks per operation.',
      examples: [{ output: './src/angular-query.ts' }],
    }),
  ),
  test: Schema.optionalKey(
    Schema.Never.annotate({
      // message:
      //   'test is not an option for now: the tests of the routes are written by template.test.',
      message: 'test was removed: hono-takibi no longer generates test files.',
    }),
  ),
  mock: Schema.optionalKey(
    Schema.Struct({
      output: Schema.String.annotate({
        title: 'Output file',
        description:
          'Single file that receives every generated entry. A directory path is normalized to `<dir>/index.ts`.',
        examples: ['./src/mock.ts', './src/mock'],
      }),
      useExamples: Schema.optionalKey(
        Schema.Union([Schema.Boolean, Schema.Literal('all')]).annotate({
          description:
            "Prefer the `example` / `examples` declared in the document over faker-generated values. `true` (default) uses a response's media-level example; `'all'` also uses the scalar example of every schema and property; `false` always generates.",
          examples: [true, 'all', false],
        }),
      ),
      seed: Schema.optionalKey(
        Schema.Union([
          Schema.Number.check(
            Schema.isInt(),
            Schema.isGreaterThanOrEqualTo(0),
            Schema.isLessThanOrEqualTo(4_294_967_295),
          ),
          Schema.NonEmptyArray(
            Schema.Number.check(
              Schema.isInt(),
              Schema.isGreaterThanOrEqualTo(0),
              Schema.isLessThanOrEqualTo(4_294_967_295),
            ),
          ),
        ]).annotate({
          title: 'Faker seed',
          description:
            'Seeds faker at the start of every handler, so each route answers the same body on every request — stable enough for snapshot tests. Dates are generated relative to a fixed 2025-01-01T00:00:00Z, and the locale-specific faker instance is the one seeded. Bounded to a 32-bit unsigned integer, which is what faker hashes with Mersenne Twister.',
          examples: [42, [1, 2, 3]],
        }),
      ),
      locale: Schema.optionalKey(
        Schema.String.check(
          Schema.isPattern(/^[A-Za-z_]{1,40}$/u, {
            message: "Invalid faker locale. Use a code like 'ja', 'en', or 'zh_CN'.",
          }),
        ).annotate({
          title: 'Faker locale',
          description: 'faker.js locale used for the generated values.',
          examples: ['en', 'ja', 'zh_CN'],
        }),
      ),
      delay: Schema.optionalKey(
        Schema.Union([
          Schema.Number.check(
            Schema.isInt(),
            Schema.isGreaterThanOrEqualTo(0),
            Schema.isLessThanOrEqualTo(60_000),
          ),
          Schema.Literal(false),
          Schema.Struct({
            min: Schema.Number.check(
              Schema.isInt(),
              Schema.isGreaterThanOrEqualTo(0),
              Schema.isLessThanOrEqualTo(60_000),
            ),
            max: Schema.Number.check(
              Schema.isInt(),
              Schema.isGreaterThanOrEqualTo(0),
              Schema.isLessThanOrEqualTo(60_000),
            ),
          }).check(
            Schema.makeFilter((v) => v.min <= v.max, {
              message: 'delay.min must be <= delay.max. Swap the values or remove one.',
            }),
          ),
        ]).annotate({
          title: 'Response delay',
          description:
            'Artificial latency in milliseconds: a fixed number, a `{ min, max }` range sampled per request, or `false` for none. Capped at 60000, so a mock cannot be configured to hang a request.',
          examples: [false, 300, { min: 100, max: 800 }],
        }),
      ),
      arrayMin: Schema.optionalKey(
        Schema.Number.check(
          Schema.isInt(),
          Schema.isGreaterThanOrEqualTo(0),
          Schema.isLessThanOrEqualTo(1000),
        ).annotate({
          description: 'Lower bound on the length of generated arrays. Must be <= `arrayMax`.',
          examples: [1],
        }),
      ),
      arrayMax: Schema.optionalKey(
        Schema.Number.check(
          Schema.isInt(),
          Schema.isGreaterThanOrEqualTo(0),
          Schema.isLessThanOrEqualTo(1000),
        ).annotate({
          description: 'Upper bound on the length of generated arrays.',
          examples: [10],
        }),
      ),
    })
      .check(
        Schema.makeFilter(
          (v) => v.arrayMin === undefined || v.arrayMax === undefined || v.arrayMin <= v.arrayMax,
          { message: 'arrayMin must be <= arrayMax. Swap the values or remove one.' },
        ),
      )
      .annotate({
        title: 'Mock server output',
        description:
          'Generates handlers that answer with faker.js data shaped by each response schema.',
        examples: [
          { output: './src/mock.ts' },
          {
            output: './src/mock.ts',
            useExamples: true,
            locale: 'ja',
            seed: 42,
            delay: { min: 100, max: 800 },
            arrayMin: 1,
            arrayMax: 10,
          },
        ],
      }),
  ),
  docs: Schema.optionalKey(
    Schema.Union([
      Schema.Struct({
        output: Schema.declare<`${string}.md`>(
          Schema.is(Schema.TemplateLiteral([Schema.String, '.md'])),
          { message: 'must be .md file' },
        ).annotate({ title: 'Docs output file', examples: ['./docs/api.md'] }),
        curl: Schema.Literal(true).annotate({
          description: 'Write `curl` commands against `baseUrl`, which then becomes required.',
        }),
        baseUrl: Schema.String.check(
          Schema.isPattern(/^[^\s'"`\\]+$/u, {
            message: 'must be a URL, with no whitespace or quotes',
          }),
        )
          .annotate({
            description: 'Server the generated `curl` commands target.',
            examples: ['http://localhost:3000'],
          })
          .pipe(Schema.annotateKey({ messageMissingKey: 'baseUrl is required when curl is true' })),
        entry: Schema.optionalKey(
          Schema.Never.annotate({ message: 'entry cannot be specified when curl is true' }),
        ),
      }),
      Schema.Struct({
        output: Schema.declare<`${string}.md`>(
          Schema.is(Schema.TemplateLiteral([Schema.String, '.md'])),
          { message: 'must be .md file' },
        ).annotate({ title: 'Docs output file', examples: ['./docs/api.md'] }),
        curl: Schema.Literal(false)
          .pipe(Schema.withDecodingDefault(Effect.succeed(false)))
          .annotate({
            description: 'Write Hono request examples instead of `curl` (default).',
          }),
        entry: Schema.optionalKey(
          Schema.String.annotate({
            description: 'App entry the Hono request examples import.',
            examples: ['src/index.ts'],
          }),
        ),
        baseUrl: Schema.optionalKey(
          Schema.String.check(
            Schema.isPattern(/^[^\s'"`\\]+$/u, {
              message: 'must be a URL, with no whitespace or quotes',
            }),
          ).annotate({
            description: 'Server shown in the examples.',
            examples: ['http://localhost:3000'],
          }),
        ),
      }),
    ]).annotate({
      title: 'Markdown docs output',
      description:
        'Generates a Markdown reference with one request example per operation. Discriminated on `curl`: with it `baseUrl` is required and `entry` is refused.',
      examples: [
        { output: './docs/api.md', curl: false, entry: 'src/index.ts' },
        { output: './docs/api.md', curl: true, baseUrl: 'http://localhost:3000' },
      ],
    }),
  ),
})
  .pipe(
    Schema.decode(
      SchemaTransformation.transform({
        decode: (config) => {
          // oxlint-disable-next-line unicorn/consistent-function-scoping -- reads with the transform it serves
          const target = <T extends { readonly output: string; readonly split?: boolean }>(v: T) =>
            v.split === true || v.output.endsWith('.ts')
              ? v
              : { ...v, output: `${v.output}/index.ts` }
          const components = config.components
          return {
            ...config,
            ...(config.routes !== undefined ? { routes: target(config.routes) } : {}),
            ...(config.webhooks !== undefined ? { webhooks: target(config.webhooks) } : {}),
            ...(components !== undefined
              ? {
                  components: {
                    ...components,
                    ...(components.schemas !== undefined
                      ? { schemas: target(components.schemas) }
                      : {}),
                    ...(components.responses !== undefined
                      ? { responses: target(components.responses) }
                      : {}),
                    ...(components.parameters !== undefined
                      ? { parameters: target(components.parameters) }
                      : {}),
                    ...(components.examples !== undefined
                      ? { examples: target(components.examples) }
                      : {}),
                    ...(components.requestBodies !== undefined
                      ? { requestBodies: target(components.requestBodies) }
                      : {}),
                    ...(components.headers !== undefined
                      ? { headers: target(components.headers) }
                      : {}),
                    ...(components.securitySchemes !== undefined
                      ? { securitySchemes: target(components.securitySchemes) }
                      : {}),
                    ...(components.links !== undefined ? { links: target(components.links) } : {}),
                    ...(components.callbacks !== undefined
                      ? { callbacks: target(components.callbacks) }
                      : {}),
                    ...(components.pathItems !== undefined
                      ? { pathItems: target(components.pathItems) }
                      : {}),
                    ...(components.mediaTypes !== undefined
                      ? { mediaTypes: target(components.mediaTypes) }
                      : {}),
                  },
                }
              : {}),
            ...(config.rpc !== undefined ? { rpc: target(config.rpc) } : {}),
            ...(config.swr !== undefined ? { swr: target(config.swr) } : {}),
            ...(config['tanstack-query'] !== undefined
              ? {
                  'tanstack-query': target(config['tanstack-query']),
                }
              : {}),
            ...(config['preact-query'] !== undefined
              ? {
                  'preact-query': target(config['preact-query']),
                }
              : {}),
            ...(config['solid-query'] !== undefined
              ? {
                  'solid-query': target(config['solid-query']),
                }
              : {}),
            ...(config['vue-query'] !== undefined
              ? { 'vue-query': target(config['vue-query']) }
              : {}),
            ...(config['svelte-query'] !== undefined
              ? {
                  'svelte-query': target(config['svelte-query']),
                }
              : {}),
            ...(config['angular-query'] !== undefined
              ? {
                  'angular-query': target(config['angular-query']),
                }
              : {}),
            ...(config.mock !== undefined ? { mock: target(config.mock) } : {}),
          }
        },
        encode: (config) => config,
      }),
    ),
  )
  .check(
    Schema.makeFilter((v) => !(v.client !== undefined && v.template === undefined), {
      message: 'client needs template: the client is typed by the app the template scaffolds.',
    }),
    Schema.makeFilter((v) => {
      if (v.client !== undefined) return true
      const missing = (['rpc', ...HOOK_LIBRARIES] as const).find((kind) => v[kind] !== undefined)
      return missing === undefined
        ? true
        : `${missing} needs client: rpc and the hooks call the client the client block generates, with template.`
    }),
    Schema.makeFilter((v) => !(v.output !== undefined && v.routes !== undefined), {
      message:
        'output and routes are mutually exclusive. Use output for single-file mode, or routes for separate route output.',
    }),
    Schema.makeFilter((v) => !(v.template?.define === true && v.routes !== undefined), {
      message:
        'template.define and routes are mutually exclusive. define derives routes/ next to the app entry (output, default src/index.ts).',
    }),
    Schema.makeFilter(
      (v) =>
        !(
          v.template?.define === true &&
          v.output !== undefined &&
          !(v.output === 'index.ts' || v.output.endsWith('/index.ts'))
        ),
      {
        message:
          'with template.define, output is the app entry and must be an index.ts file (e.g. ./src/index.ts), or omitted to default to src/index.ts. Other names collide with the derived routes/ directory.',
      },
    ),
    Schema.makeFilter(
      (v) =>
        !(
          v.template?.define === true &&
          v.components !== undefined &&
          COMPONENT_NAMES.some((k) => v.components?.[k] !== undefined)
        ),
      {
        message:
          'with template.define, per-type component outputs (components.schemas, components.responses, ...) are not supported. Use components.output for a single components file.',
      },
    ),
    Schema.makeFilter(
      (v) => {
        if (v.template?.define !== true || v.components?.output === undefined) return true
        const componentsOutput = v.components.output.replace(/^\.\//u, '')
        const container = componentsOutput.endsWith('/index.ts')
          ? componentsOutput.slice(0, -'/index.ts'.length)
          : componentsOutput
        const anchor = container.includes('/') ? container.slice(0, container.lastIndexOf('/')) : ''
        const appEntry = (
          v.output ?? (anchor === '' || anchor === '.' ? 'index.ts' : `${anchor}/index.ts`)
        ).replace(/^\.\//u, '')
        if (!appEntry.endsWith('index.ts')) return true
        const baseDir = appEntry === 'index.ts' ? '' : appEntry.slice(0, -'/index.ts'.length)
        const routesDir = baseDir === '' ? 'routes' : `${baseDir}/routes`
        return componentsOutput !== appEntry && !componentsOutput.startsWith(`${routesDir}/`)
      },
      {
        message:
          'with template.define, components.output must not point at the app entry or inside the derived routes/ directory (it would be overwritten). Choose another path, e.g. src/components/index.ts.',
      },
    ),
    Schema.makeFilter((v) => {
      const declared: readonly (readonly [string, string | undefined])[] = [
        ['output', v.output],
        ['routes.output', v.routes?.output],
        ['webhooks.output', v.webhooks?.output],
        ['components.output', v.components?.output],
        ...COMPONENT_NAMES.map(
          (kind) => [`components.${kind}.output`, v.components?.[kind]?.output] as const,
        ),
        ['type.output', v.type?.output],
        ['client.output', v.client?.output],
        ['rpc.output', v.rpc?.output],
        ...HOOK_LIBRARIES.map((kind) => [`${kind}.output`, v[kind]?.output] as const),
        ['mock.output', v.mock?.output],
        ['docs.output', v.docs?.output],
      ]
      const seen = new Map<string, string>()
      for (const [field, output] of declared) {
        if (output === undefined) continue
        const key = posix.normalize(output).replace(/\/+$/u, '')
        const first = seen.get(key)
        if (first !== undefined) {
          return `${field} and ${first} both write to ${output}. Give each generator its own output path.`
        }
        seen.set(key, field)
      }
      return true
    }),
  )
  .annotate({
    title: 'hono-takibi config',
    description:
      'Everything `hono-takibi` generates from one OpenAPI or TypeSpec document. Only `input` is required; each remaining field opts one generator in.',
  })

export type Config = typeof ConfigSchema.Type

// Test code generation is deprecated: hono-takibi no longer generates test files.
// export type TestConfig = typeof TestSchema.Type

// oxlint-disable-next-line unicorn/throw-new-error -- `Schema.TaggedError()` is the class factory, not a throw
export class ConfigError extends Schema.TaggedError<ConfigError>()('ConfigError', {
  message: Schema.String.annotate({
    description: 'The sentence printed to the caller, naming the field that is wrong.',
    examples: ['Invalid config: rpc.import: must be a module specifier'],
  }),
  notFound: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'There is no config file at all, as opposed to one that does not validate.',
    }),
  ),
}) {}

const decodeConfig = Schema.decodeUnknownEffect(ConfigSchema)
const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1()

// Every `output`, at any depth, written with `/`. On Windows a path from `path.resolve` or
// `path.join` is separated by `\`, and the generators read an output as text
// (`endsWith('/index.ts')`): `src\routes\index.ts` was not seen as a module directory.
function withPosixOutputs(config: unknown, separator: string): unknown {
  if (!isRecord(config)) return config
  return Object.fromEntries(
    Object.entries(config).map(([key, value]) => [
      key,
      key === 'output' && typeof value === 'string'
        ? value.replaceAll(separator, '/')
        : withPosixOutputs(value, separator),
    ]),
  )
}

// The app entry goes beside the routes module, so routes at the root's `index.ts` share its file, and an absolute output put the app one level above the root.
// A split directory counts too: its barrel is an `index.ts`.
function findSharedAppEntry(config: Config, root: string, platform: typeof path) {
  if (config.template === undefined || config.template.define) return undefined
  const routes = [
    ['output', config.output],
    ['routes.output', config.routes?.output],
  ] as const
  return routes.find(
    ([, output]) =>
      output !== undefined &&
      ['', 'index.ts'].includes(platform.relative(root, platform.resolve(root, output))),
  )?.[0]
}

/**
 * `root` is the directory relative outputs are taken from: the working directory, or Vite's root.
 * `platform` is how the paths of the config are written: the platform's own.
 */
export function parseConfig(
  config: unknown,
  root: string = process.cwd(),
  platform: typeof path = path,
) {
  return Effect.gen(function* () {
    const parsed = yield* decodeConfig(withPosixOutputs(config, platform.sep)).pipe(
      Effect.mapError((error) => {
        const issue = formatIssue(error.issue).issues[0]
        const issuePath = (issue?.path ?? [])
          .map((segment) => String(typeof segment === 'object' ? segment.key : segment))
          .join('.')
        const prefix = issuePath === '' ? '' : `${issuePath}: `
        return new ConfigError({ message: `Invalid config: ${prefix}${issue?.message ?? ''}` })
      }),
    )
    const field = findSharedAppEntry(parsed, root, platform)
    if (field !== undefined) {
      return yield* new ConfigError({
        message: `Invalid config: with template, ${field} must not be the index.ts at the project root: the routes and the app entry would share that file. Choose another path, e.g. src/routes/index.ts, or set template.define to make output the app entry.`,
      })
    }
    return parsed
  })
}

let reloadCount = 0

export function readConfig(configPath?: string, reload = false) {
  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const abs = resolve(process.cwd(), configPath ?? 'hono-takibi.config.ts')
    const found = yield* fs
      .exists(abs)
      .pipe(Effect.catchTag('PlatformError', () => Effect.succeed(false)))
    if (!found) {
      return yield* new ConfigError({ message: `Config not found: ${abs}`, notFound: true })
    }
    const href = pathToFileURL(abs).href
    const specifier = reload ? `${href}?reload=${String((reloadCount += 1))}` : href
    const mod: unknown = yield* Effect.tryPromise({
      try: () => import(specifier),
      catch: (error) =>
        new ConfigError({ message: error instanceof Error ? error.message : String(error) }),
    })
    if (
      typeof mod !== 'object' ||
      mod === null ||
      !('default' in mod) ||
      mod.default === undefined
    ) {
      return yield* new ConfigError({ message: 'Config must export default object' })
    }
    return yield* parseConfig(mod.default)
  })
}

type Encoded = typeof ConfigSchema.Encoded

type Caller = 'rpc' | (typeof HOOK_LIBRARIES)[number]

type Callers = Pick<Encoded, Caller>

type NoCallers = { readonly [K in Caller]?: undefined }

type Base = Omit<Encoded, 'template' | 'client' | Caller>

type Template = NonNullable<Encoded['template']>

type ClientEncoded = NonNullable<Encoded['client']>

// A path is the only string the schema takes; the type says so, where the schema says `string`.
type Client = Omit<ClientEncoded, 'baseUrl'> & {
  readonly baseUrl?: `/${string}` | Exclude<ClientEncoded['baseUrl'], string>
}

/**
 * What a config file may say. Three shapes, one for each step of the chain `template` →
 * `client` → rpc and the hooks: each needs the one before it, so without `template` there
 * is no `client`, and without `client` nothing that calls it. Everything else the schema
 * checks when the config is read, with a message naming the field.
 */
export type ConfigInput =
  | (Base & { readonly template?: undefined; readonly client?: undefined } & NoCallers)
  | (Base & { readonly template: Template; readonly client?: undefined } & NoCallers)
  | (Base & { readonly template: Template; readonly client: Client } & Callers)

export function defineConfig(config: ConfigInput) {
  return config
}
