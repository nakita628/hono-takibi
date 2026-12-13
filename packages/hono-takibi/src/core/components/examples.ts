import path from 'node:path'

import { Effect } from 'effect'
import type { FormatConfig } from 'oxfmt'

import { emit } from '../../emit/index.js'
import { GenerateError } from '../../error/index.js'
import { examplesCode } from '../../generator/zod-openapi-hono/openapi/components/examples.js'
import { isRecord } from '../../guard/index.js'
import { toIdentifierPascalCase } from '../../helper/identifier.js'
import { makeRef } from '../../helper/index.js'
import type { Components } from '../../openapi/index.js'
import { ensureSuffix, makeBarrel, uncapitalize } from '../../utils/index.js'

export function examples(
  // oxlint-disable-next-line no-shadow -- the parameter is the section this function emits
  examples: Components['examples'],
  output: string,
  split: boolean,
  readonly?: boolean,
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
    if (!examples) return yield* new GenerateError({ message: 'No examples found' })
    const keys = Object.keys(examples)
    if (keys.length === 0) return 'No examples found'
    const asConst = readonly ? ' as const' : ''
    if (split) {
      const outDir = path.join(path.dirname(output), path.basename(output, '.ts'))
      yield* Effect.all(
        [
          ...keys.map((k) => {
            const v = examples[k]
            const name = toIdentifierPascalCase(ensureSuffix(k, 'Example'))
            const filePath = path.join(outDir, `${uncapitalize(k)}.ts`)
            if (isRecord(v) && '$ref' in v && typeof v.$ref === 'string') {
              const refName = makeRef(v.$ref)
              const refKey = v.$ref.split('/').at(-1) ?? ''
              const importPath = `./${uncapitalize(refKey)}`
              const body = `import { ${refName} } from '${importPath}'\n\nexport const ${name} = ${refName}\n`
              return emit(body, path.dirname(filePath), filePath, write)
            }
            const body = `export const ${name} = ${JSON.stringify(v)}${asConst}\n`
            return emit(body, path.dirname(filePath), filePath, write)
          }),
          emit(
            makeBarrel(examples),
            path.dirname(path.join(outDir, 'index.ts')),
            path.join(outDir, 'index.ts'),
            write,
          ),
        ],
        { concurrency: 'unbounded' },
      )
      return `Generated Example code written to ${outDir}/*.ts (index.ts included)`
    }
    // The generator of the single-file output: a `$ref` example is its target's constant (#607).
    const code = examplesCode({ examples }, true, readonly)
    yield* emit(code, path.dirname(output), output, write)
    return `Generated examples code written to ${output}`
  })
}
