import { Effect } from 'effect'

import { WriteOptions } from '../../context/index.js'
import { readFile } from '../../file/index.js'
import { fmt } from '../../format/index.js'
import { app } from '../../generator/zod-openapi-hono/app/index.js'
import {
  appGroups,
  makeAppEntryFile,
  entryNames,
  resolveInlineHandlerFileNames,
  zodOpenAPIHonoHandler,
} from '../../helper/index.js'
import { writeModule } from '../../helper/specifier.js'
import { mergeAppFile } from '../../merge/index.js'
import type { OpenAPI } from '../../openapi/index.js'

export function template(
  openAPI: OpenAPI,
  output: string,
  // Test code generation is deprecated: hono-takibi no longer generates test files.
  // test: boolean,
  basePath: string,
  pathAlias: string | undefined,
  routeImport: string | undefined,
  routeHandler: boolean,
  // testFramework: 'vitest' | 'vite-plus' | 'bun' = 'vitest',
  split = false,
) {
  return Effect.gen(function* () {
    const write = yield* WriteOptions
    const target = makeAppEntryFile(output, false)
    yield* zodOpenAPIHonoHandler(
      openAPI,
      output,
      // test,
      pathAlias,
      routeImport,
      routeHandler,
      // basePath,
      // testFramework,
      write,
    )
    // Inline sub-routers are mounted by file name, so the app entry must follow the files the
    // handlers actually landed in (hand-written splits included), read back after writing.
    const inlineFiles = routeHandler
      ? undefined
      : yield* resolveInlineHandlerFileNames(openAPI, output, pathAlias, routeImport)
    const appCode = yield* fmt(
      app(
        openAPI,
        output,
        basePath,
        pathAlias,
        routeImport,
        routeHandler,
        false,
        undefined,
        inlineFiles,
        split,
      ),
      write.format,
    )
    const existing = yield* readFile(target)
    const merged =
      existing !== null
        ? mergeAppFile(
            existing,
            appCode,
            entryNames(appGroups(openAPI, !routeHandler, inlineFiles, split)),
          )
        : appCode
    // A merge can produce source oxfmt rejects; the unformatted merge is still the
    // right file to write.
    const appContent = yield* fmt(merged, write.format).pipe(Effect.orElseSucceed(() => merged))
    yield* writeModule(target, appContent, write.importStyle)
    return '🔥 Generated code and template files written'
  })
}
