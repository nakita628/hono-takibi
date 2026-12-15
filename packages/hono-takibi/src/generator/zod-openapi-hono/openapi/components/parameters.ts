import { isPresent } from '../../../../guard/index.js'
import { toIdentifierPascalCase } from '../../../../helper/identifier.js'
import { makeParameterSchema } from '../../../../helper/index.js'
import type { Components } from '../../../../openapi/index.js'
import { ensureSuffix, zodToOpenAPISchema } from '../../../../utils/index.js'

/**
 * Generates TypeScript code for OpenAPI component parameters.
 *
 * `readonly` reaches the schema of the parameter, where it is put on the objects and arrays
 * alone, as a parameter written into a route gets it: a scalar is not wrapped, so a branded
 * one keeps its brand on its primitive.
 */
export function parametersCode(
  components: Components,
  exportParameters: boolean,
  exportParametersTypes: boolean,
  readonly?: boolean,
) {
  const { parameters } = components
  if (!isPresent(parameters)) return ''
  return Object.entries(parameters)
    .map(([k, parameter]) =>
      zodToOpenAPISchema(
        toIdentifierPascalCase(ensureSuffix(k, 'ParamsSchema')),
        makeParameterSchema(parameter, readonly, components.schemas),
        exportParameters,
        exportParametersTypes,
        true,
      ),
    )
    .join('\n\n')
}
