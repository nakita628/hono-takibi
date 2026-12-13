import path from 'node:path'

import { Effect } from 'effect'
import type { FormatConfig } from 'oxfmt'

import { emit } from '../../emit/index.js'
import { GenerateError } from '../../error/index.js'
import { zodToOpenAPI } from '../../generator/zod-to-openapi/index.js'
import { isRecord } from '../../guard/index.js'
import { toIdentifierPascalCase } from '../../helper/identifier.js'
import { ast, makeImports } from '../../helper/index.js'
import type { Components } from '../../openapi/index.js'
import { ensureSuffix, makeBarrel, uncapitalize, zodToOpenAPISchema } from '../../utils/index.js'

export function mediaTypes(
  // oxlint-disable-next-line no-shadow -- the parameter is the section this function emits
  mediaTypes: Components['mediaTypes'],
  output: string,
  split: boolean,
  readonly?: boolean,
  components?: {
    readonly [k: string]: {
      readonly output: string
      readonly split?: boolean
      readonly specifier?: (fromFile: string) => string
    }
  },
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
    if (!mediaTypes) return yield* new GenerateError({ message: 'No mediaTypes found' })
    const keys = Object.keys(mediaTypes)
    if (keys.length === 0) return 'No mediaTypes found'
    // `readonly` reaches the schema, where it is put on the objects and arrays alone.
    const options = readonly === true ? { readonly: true } : undefined
    if (split) {
      const outDir = path.join(path.dirname(output), path.basename(output, '.ts'))
      yield* Effect.all(
        [
          ...keys.map((k) => {
            const v = mediaTypes[k]
            const name = toIdentifierPascalCase(ensureSuffix(k, 'MediaTypeSchema'))
            const filePath = path.join(outDir, `${uncapitalize(k)}.ts`)
            if (isRecord(v) && '$ref' in v && v.$ref) {
              const refKey = v.$ref.split('/').at(-1) ?? ''
              const refName = toIdentifierPascalCase(ensureSuffix(refKey, 'MediaTypeSchema'))
              const body = `export const ${name} = ${refName}\n`
              return emit(
                makeImports(body, filePath, components, split),
                path.dirname(filePath),
                filePath,
                write,
              )
            }
            if (isRecord(v) && 'schema' in v) {
              const zodCode = zodToOpenAPI(v.schema, undefined, options)
              const schemaCode = zodToOpenAPISchema(name, zodCode, true, false, true)
              return emit(
                makeImports(schemaCode, filePath, components, split),
                path.dirname(filePath),
                filePath,
                write,
              )
            }
            const body = `export const ${name} = z.unknown()\n`
            return emit(
              makeImports(body, filePath, components, split),
              path.dirname(filePath),
              filePath,
              write,
            )
          }),
          emit(
            makeBarrel(mediaTypes),
            path.dirname(path.join(outDir, 'index.ts')),
            path.join(outDir, 'index.ts'),
            write,
          ),
        ],
        { concurrency: 'unbounded' },
      )
      return `Generated MediaType code written to ${outDir}/*.ts (index.ts included)`
    }
    const definitions = keys
      .map((k) => {
        const v = mediaTypes[k]
        const name = toIdentifierPascalCase(ensureSuffix(k, 'MediaTypeSchema'))
        if (isRecord(v) && '$ref' in v && v.$ref) {
          const refKey = v.$ref.split('/').at(-1) ?? ''
          const refName = toIdentifierPascalCase(ensureSuffix(refKey, 'MediaTypeSchema'))
          return `export const ${name} = ${refName}`
        }
        if (isRecord(v) && 'schema' in v) {
          const zodCode = zodToOpenAPI(v.schema, undefined, options)
          return zodToOpenAPISchema(name, zodCode, true, false, true)
        }
        return `export const ${name} = z.unknown()`
      })
      .join('\n\n')
    // Sorted, so that an alias comes after its target, and with the imports of what the
    // schemas name, as each file of the split output has them (#607).
    const code = makeImports(ast(definitions), output, components, split)
    yield* emit(code, path.dirname(output), output, write)
    return `Generated mediaTypes code written to ${output}`
  })
}
