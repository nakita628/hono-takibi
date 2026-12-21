import { Effect } from 'effect'
import { format } from 'oxfmt'
import type { FormatConfig } from 'oxfmt'

import { FormatError } from '../error/index.js'

const defaultConfig = {
  printWidth: 100,
  singleQuote: true,
  semi: false,
} as const

/**
 * Formats `input` with oxfmt: the defaults of hono-takibi, then `config` over them. `input`
 * is TypeScript unless `language` says it is Markdown.
 */
export function fmt(input: string, config: FormatConfig = {}, language: 'ts' | 'md' = 'ts') {
  return Effect.gen(function* () {
    const { code, errors } = yield* Effect.tryPromise({
      try: () => format(`<stdin>.${language}`, input, { ...defaultConfig, ...config }),
      catch: (cause) =>
        new FormatError({ message: cause instanceof Error ? cause.message : String(cause) }),
    })
    if (errors.length > 0) {
      return yield* new FormatError({ message: errors.map((error) => error.message).join('\n') })
    }
    return code
  })
}
