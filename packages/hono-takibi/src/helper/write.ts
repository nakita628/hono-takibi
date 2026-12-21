import { basename } from 'node:path'

import { Effect } from 'effect'
import type { FormatConfig } from 'oxfmt'

import { readFile } from '../file/index.js'
import { fmt } from '../format/index.js'
// Test code generation is deprecated: hono-takibi no longer generates test files.
// import { mergeBarrelFile, mergeTestFile } from '../merge/index.js'
import { mergeBarrelFile } from '../merge/index.js'
import { writeModule } from './specifier.js'

/**
 * How the files of a run are written: the `format` of the config, and the import style its
 * `pathAlias` asks for. Left out, a file is formatted with the defaults and written as it is.
 */
type WriteOptions = {
  readonly format?: FormatConfig
  readonly importStyle?: {
    readonly fullySpecified: boolean
    readonly alias?: { readonly prefix: string; readonly directory: string }
    readonly written?: Set<string>
  }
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
export function writeMerged(
  filePath: string,
  source: string,
  merge: (existing: string, incoming: string) => string,
  write: WriteOptions,
) {
  return Effect.gen(function* () {
    const generated = yield* fmt(source, write.format)
    const existing = yield* readFile(filePath)
    const merged = existing !== null ? merge(existing, generated) : generated
    yield* writeModule(filePath, yield* fmtOrKeep(merged, write), write.importStyle)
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
export function writeBarrel(
  handlerPath: string,
  fileNames: readonly string[],
  write: WriteOptions,
) {
  return Effect.gen(function* () {
    const generated = yield* fmt(
      fileNames.map((fileName) => `export * from './${basename(fileName, '.ts')}'`).join('\n'),
      write.format,
    )
    const barrelPath = `${handlerPath}/index.ts`
    const existing = yield* readFile(barrelPath)
    yield* writeModule(
      barrelPath,
      existing !== null ? mergeBarrelFile(existing, generated) : generated,
      write.importStyle,
    )
  })
}
