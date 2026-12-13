import { Effect } from 'effect'

import { WriteOptions } from '../context/index.js'
import { mkdir, writeFile } from '../file/index.js'
import { fmt } from '../format/index.js'

/**
 * Formats generated source and writes it to `output`, creating `dir` on the way, as the
 * `WriteOptions` of the run ask.
 */
export function emit(code: string, dir: string, output: string) {
  return Effect.gen(function* () {
    const write = yield* WriteOptions
    const [formatted] = yield* Effect.all([fmt(code, write.format), mkdir(dir)], {
      concurrency: 'unbounded',
    })
    yield* writeFile(output, formatted, write.importStyle)
  })
}
