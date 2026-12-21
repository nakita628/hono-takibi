import { Effect } from 'effect'

import { WriteOptions } from '../context/index.js'
import { mkdir } from '../file/index.js'
import { fmt } from '../format/index.js'
import { writeModule } from '../helper/specifier.js'

/**
 * Formats generated source and writes it to `output`, creating `dir` on the way, as the
 * `WriteOptions` of the run ask. The source is TypeScript unless `language` says it is
 * Markdown.
 */
export function emit(code: string, dir: string, output: string, language: 'ts' | 'md' = 'ts') {
  return Effect.gen(function* () {
    const write = yield* WriteOptions
    const [formatted] = yield* Effect.all([fmt(code, write.format, language), mkdir(dir)], {
      concurrency: 'unbounded',
    })
    yield* writeModule(output, formatted, write.importStyle)
  })
}
