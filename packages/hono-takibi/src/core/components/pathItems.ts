import path from 'node:path'

import { Effect } from 'effect'
import type { FormatConfig } from 'oxfmt'

import { emit } from '../../emit/index.js'
import { GenerateError } from '../../error/index.js'
import { isPathItem } from '../../guard/index.js'
import { toIdentifierPascalCase } from '../../helper/identifier.js'
import { makeConst, makeImports, makePathItem } from '../../helper/index.js'
import type { Components } from '../../openapi/index.js'
import { ensureSuffix, makeBarrel, uncapitalize } from '../../utils/index.js'

export function pathItems(
  components: Components,
  pathItemsConfig?: {
    readonly output: string
    readonly split?: boolean
  },
  componentsConfig?: {
    readonly [k: string]: {
      readonly output: string
      readonly split?: boolean
      readonly specifier?: (fromFile: string) => string
    }
  },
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
    if (!pathItemsConfig?.output) {
      return yield* new GenerateError({ message: 'pathItems.output is required' })
    }
    if (!components.pathItems) return yield* new GenerateError({ message: 'No pathItems found' })
    const keys = Object.keys(components.pathItems)
    if (keys.length === 0) return 'No pathItems found'
    const { output, split = false } = pathItemsConfig
    const pathItemsEntries = (
      exportPathItems: boolean,
    ): readonly { readonly key: string; readonly name: string; readonly code: string }[] => {
      if (!components.pathItems) return []
      const asConst = readonly ? ' as const' : ''
      return Object.entries(components.pathItems).flatMap(([k, pathItemOrRef]) =>
        isPathItem(pathItemOrRef)
          ? [
              {
                key: k,
                name: toIdentifierPascalCase(ensureSuffix(k, 'PathItem')),
                code: `${makeConst(exportPathItems, k, 'PathItem')}${makePathItem(pathItemOrRef)}${asConst}`,
              },
            ]
          : [],
      )
    }
    const entries = pathItemsEntries(true)
    if (entries.length === 0) return 'No pathItems found'
    if (!split) {
      const code = makeImports(
        entries.map((entry) => entry.code).join('\n\n'),
        output,
        componentsConfig,
      )
      yield* emit(code, path.dirname(output), output, write)
      return `Generated pathItems code written to ${output}`
    }
    const outDir = path.join(path.dirname(output), path.basename(output, '.ts'))
    yield* Effect.all(
      [
        ...entries.map(({ key, code }) => {
          const filePath = `${outDir}/${uncapitalize(key)}.ts`
          return emit(
            makeImports(code, filePath, componentsConfig),
            path.dirname(filePath),
            filePath,
            write,
          )
        }),
        emit(
          makeBarrel(Object.fromEntries(entries.map((entry) => [entry.key, null]))),
          outDir,
          `${outDir}/index.ts`,
          write,
        ),
      ],
      { concurrency: 'unbounded' },
    )
    return `Generated PathItem code written to ${outDir}/*.ts (index.ts included)`
  })
}
