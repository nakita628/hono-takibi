import { isPresent } from '../../../guard/index.js'
import { normalizeOpenAPI } from '../../../helper/document.js'
import type { OpenAPI } from '../../../openapi/index.js'
import { componentsCode } from './components/index.js'
import { routeCode } from './routes/index.js'
import { webhookCode } from './webhooks/index.js'

export function zodOpenAPIHono(
  document: OpenAPI,
  options: {
    readonly readonly?: boolean
    readonly exportSchemas?: boolean
    readonly exportSchemasTypes?: boolean
    readonly exportResponses?: boolean
    readonly exportParameters?: boolean
    readonly exportParametersTypes?: boolean
    readonly exportExamples?: boolean
    readonly exportRequestBodies?: boolean
    readonly exportHeaders?: boolean
    readonly exportHeadersTypes?: boolean
    readonly exportSecuritySchemes?: boolean
    readonly exportLinks?: boolean
    readonly exportCallbacks?: boolean
    readonly exportPathItems?: boolean
    readonly exportMediaTypes?: boolean
    readonly exportMediaTypesTypes?: boolean
  } = {},
) {
  // A `$ref` into `paths` (or anywhere but a component) names no declaration: it is written
  // out where it stands, or declared as a component when it is recursive. Two components whose
  // names would make one identifier are told apart, and an `x-` key of `paths` is no path.
  const openapi = normalizeOpenAPI(document)
  const components = isPresent(openapi.components)
    ? componentsCode(openapi.components, { ...options, document: openapi })
    : ''
  const routes = routeCode(openapi, options.readonly)
  const webhooks = webhookCode(openapi, options.readonly)
  const output = [components, routes, webhooks].filter((v) => v.length > 0).join('\n\n')
  // `createRoute` is only referenced when routes/webhooks are emitted; a
  // components-only generation pass would otherwise emit an unused import
  // that trips lint rules in the user's project.
  const needsCreateRoute = routes.length > 0 || webhooks.length > 0
  const imports = needsCreateRoute ? 'createRoute,z' : 'z'
  return `import{${imports}}from'@hono/zod-openapi'\n\n${output}`
}
