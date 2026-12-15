import { isPresent } from '../../../../guard/index.js'
import { makeConst } from '../../../../helper/index.js'
import type { Components } from '../../../../openapi/index.js'

/**
 * Generates TypeScript code for OpenAPI component security schemes.
 *
 * Converts security scheme definitions to JavaScript object constants
 * containing the raw security scheme configuration.
 *
 *
 * @example
 * ```ts
 * securitySchemesCode(components, true)
 * // → 'export const BearerAuthSecurityScheme = {"type":"http","scheme":"bearer"}'
 *
 * securitySchemesCode(components, true, true)
 * // → 'export const BearerAuthSecurityScheme = {"type":"http","scheme":"bearer"} as const'
 * ```
 */
export function securitySchemesCode(
  components: Components,
  exportSecuritySchemes: boolean,
  readonly?: boolean,
) {
  const { securitySchemes } = components
  if (!isPresent(securitySchemes)) return ''
  const asConst = readonly === true ? ' as const' : ''
  return Object.keys(securitySchemes)
    .map(
      (k) =>
        `${makeConst(exportSecuritySchemes, k, 'SecurityScheme')}${JSON.stringify(securitySchemes[k])}${asConst}`,
    )
    .join('\n\n')
}
