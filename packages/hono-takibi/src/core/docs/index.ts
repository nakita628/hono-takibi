import path from 'node:path'

import { Effect } from 'effect'

import { emit } from '../../emit/index.js'
import { makeDocs } from '../../generator/docs/index.js'
import type { OpenAPI } from '../../openapi/index.js'

export function docs(
  openAPI: OpenAPI,
  output: string,
  entry = 'src/index.ts',
  basePath = '/',
  curl = false,
  baseUrl?: string,
) {
  return Effect.gen(function* () {
    const markdown = makeDocs(openAPI, entry, basePath, curl, baseUrl)
    yield* emit(markdown, path.dirname(output), output, 'md')
    return `Generated docs written to ${output}`
  })
}
