import path from 'node:path'

import { Effect } from 'effect'
import type { FormatConfig } from 'oxfmt'

import { emit } from '../../emit/index.js'
import { makeMock } from '../../generator/mock/index.js'
import type { MockOptions } from '../../generator/mock/index.js'
import type { OpenAPI } from '../../openapi/index.js'

export function mock(
  openAPI: OpenAPI,
  output: string,
  basePath: string,
  options: MockOptions = {},
  write: {
    readonly format?: FormatConfig
    readonly importStyle?: {
      readonly fullySpecified: boolean
      readonly alias?: { readonly prefix: string; readonly directory: string }
      readonly written?: Set<string>
    }
  } = {},
) {
  return Effect.gen(function* () {
    const mockCode = makeMock(openAPI, basePath, options)
    yield* emit(mockCode, path.dirname(output), output, write)
    return `Generated mock server written to ${output}`
  })
}
