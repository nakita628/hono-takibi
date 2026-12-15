import { isRefObject } from '../../../../guard/index.js'
import { ast, makeConst, makeRef } from '../../../../helper/index.js'
import type { Components } from '../../../../openapi/index.js'

/**
 * Generates TypeScript code for OpenAPI example components.
 *
 * Handles both inline examples and `$ref` references. When `$ref` is present,
 * sibling properties are ignored (per OpenAPI 3.0 spec) and a direct variable
 * reference is generated.
 */
export function examplesCode(components: Components, exportExamples: boolean, readonly?: boolean) {
  const { examples } = components
  if (examples === undefined || examples === null) return ''
  const code = Object.keys(examples)
    .map((k) => {
      const example = examples[k]
      const asConst = readonly === true ? ' as const' : ''
      if (isRefObject(example)) {
        return `${makeConst(exportExamples, k, 'Example')}${makeRef(example.$ref)}`
      }
      return `${makeConst(exportExamples, k, 'Example')}${JSON.stringify(example)}${asConst}`
    })
    .join('\n\n')

  return ast(code)
}
