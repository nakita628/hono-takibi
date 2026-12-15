import { isPresent } from '../../../../guard/index.js'
import { makeConst, makeRequestBody } from '../../../../helper/index.js'
import type { Components } from '../../../../openapi/index.js'

/**
 * Generates TypeScript code for OpenAPI component request bodies.
 *
 * Converts request body definitions to JavaScript object constants
 * with content type mappings and schema references.
 *
 *
 * @example
 * ```ts
 * requestBodiesCode(components, true)
 * // → 'export const UserRequestBody = { content: { "application/json": { schema: UserSchema } } }'
 *
 * requestBodiesCode(components, true, true)
 * // → 'export const UserRequestBody = { content: { "application/json": { schema: UserSchema } } } as const'
 * ```
 */
export function requestBodiesCode(
  components: Components,
  exportRequestBodies: boolean,
  readonly?: boolean,
) {
  const requestBodies = components.requestBodies
  if (!isPresent(requestBodies)) return ''
  const asConst = readonly === true ? ' as const' : ''
  return Object.entries(requestBodies)
    .map(([k, body]) => {
      const isRef = '$ref' in body && body.$ref !== undefined
      return `${makeConst(exportRequestBodies, k, 'RequestBody')}${makeRequestBody(body, undefined, components.schemas)}${isRef ? '' : asConst}`
    })
    .join('\n\n')
}
