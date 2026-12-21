import path from 'node:path'

import { Effect } from 'effect'

import { WriteOptions } from '../../context/index.js'
import { readFile } from '../../file/index.js'
import { fmt } from '../../format/index.js'
import { app } from '../../generator/zod-openapi-hono/app/index.js'
import {
  appGroups,
  entryNames,
  defineOpenAPIRouteHandler,
  makeModuleSpec,
} from '../../helper/index.js'
import { writeModule } from '../../helper/specifier.js'
import { mergeAppFile } from '../../merge/index.js'
import type { OpenAPI } from '../../openapi/index.js'

export function defineTemplate(
  openAPI: OpenAPI,
  output: string,
  componentsOutput: string,
  // Test code generation is deprecated: hono-takibi no longer generates test files.
  // test: boolean,
  basePath: string,
  pathAlias: string | undefined,
  routeImport: string | undefined,
  // testFramework: 'vitest' | 'vite-plus' | 'bun' = 'vitest',
  readonly?: boolean,
  split = false,
  componentsPackage?: (fromFile: string) => string | undefined,
) {
  const target = output.endsWith('.ts') ? output : path.join(output, 'index.ts')
  // The generated route/handler directory always sits next to the app entry
  // (`dirname(target)/routes`). Everything else (app import specifier, handler
  // write path) derives from it.
  const baseDir = path.dirname(target)
  const handlerDir = baseDir === '.' ? 'routes' : `${baseDir}/routes`
  const aliasPrefix = pathAlias?.endsWith('/') === true ? pathAlias.slice(0, -1) : pathAlias
  const handlerImport =
    aliasPrefix !== undefined && aliasPrefix !== ''
      ? `${aliasPrefix}/routes`
      : makeModuleSpec(target, { output: handlerDir })
  return Effect.gen(function* () {
    const write = yield* WriteOptions
    const [appCode] = yield* Effect.all(
      [
        fmt(
          app(
            openAPI,
            output,
            basePath,
            pathAlias,
            routeImport,
            false,
            true,
            handlerImport,
            undefined,
            split,
          ),
          write.format,
        ),
        defineOpenAPIRouteHandler(
          openAPI,
          target,
          componentsOutput,
          // test,
          pathAlias,
          // basePath,
          // testFramework,
          readonly,
          componentsPackage,
          write,
        ),
      ],
      { concurrency: 'unbounded' },
    )
    const existing = yield* readFile(target)
    const merged =
      existing !== null
        ? mergeAppFile(existing, appCode, entryNames(appGroups(openAPI, false, undefined, split)))
        : appCode
    // A merge can produce source oxfmt rejects; the unformatted merge is still the
    // right file to write.
    const appContent = yield* fmt(merged, write.format).pipe(Effect.orElseSucceed(() => merged))
    yield* writeModule(target, appContent, write.importStyle)
    return '🔥 Generated code and template files written'
  })
}
