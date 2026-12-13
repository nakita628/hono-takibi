import { Effect } from 'effect'

import { mkdir, writeFile } from '../file/index.js'
import type { WriteOptions } from '../file/index.js'
import { fmt } from '../format/index.js'

/** Formats generated source and writes it to `output`, creating `dir` on the way. */
export function emit(code: string, dir: string, output: string, write: WriteOptions = {}) {
  return Effect.gen(function* () {
    const [formatted] = yield* Effect.all([fmt(code, write.format), mkdir(dir)], {
      concurrency: 'unbounded',
    })
    yield* writeFile(output, formatted, write.importStyle)
  })
}
