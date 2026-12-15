import { isPathItem } from '../../../../guard/index.js'
import { toIdentifierPascalCase } from '../../../../helper/identifier.js'
import { makeConst, makePathItem } from '../../../../helper/index.js'
import type { Components } from '../../../../openapi/index.js'
import { ensureSuffix } from '../../../../utils/index.js'

export function pathItemsCode(
  components: Components,
  exportPathItems: boolean,
  readonly?: boolean,
) {
  const pathItemsEntries = (): readonly { readonly name: string; readonly code: string }[] => {
    const { pathItems } = components
    if (pathItems === undefined || pathItems === null) return []
    const asConst = readonly === true ? ' as const' : ''
    return Object.entries(pathItems).flatMap(([k, pathItemOrRef]) =>
      isPathItem(pathItemOrRef)
        ? [
            {
              name: toIdentifierPascalCase(ensureSuffix(k, 'PathItem')),
              code: `${makeConst(exportPathItems, k, 'PathItem')}${makePathItem(pathItemOrRef)}${asConst}`,
            },
          ]
        : [],
    )
  }
  return pathItemsEntries()
    .map((entry) => entry.code)
    .join('\n\n')
}
