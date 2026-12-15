import { basename } from 'node:path'

import { isHttpMethod, isOperation } from '../../../guard/index.js'
import { routeName as makeRouteName } from '../../../helper/identifier.js'
import {
  appGroups,
  entryNames,
  groupNameOf,
  handlerExportOf,
  handlerNameOf,
  makeHandlerFileName,
  pathGroupOf,
} from '../../../helper/index.js'
import type { OpenAPI } from '../../../openapi/index.js'

/**
 * Generates a Hono app with OpenAPI integration.
 *
 *
 * @example
 * ```ts
 * const code = app(openapiSpec, 'routes.ts', '/api')
 * // Returns generated Hono app code with route handlers
 * ```
 */
export function app(
  openapi: OpenAPI,
  output: string,
  basePath: string,
  pathAlias: string | undefined,
  routeImport?: string,
  routeHandler = false,
  define = false,
  handlerModuleOverride?: string,
  inlineHandlerFileNames?: readonly string[],
  split = false,
) {
  const getRouteMaps = () => {
    const paths = openapi.paths
    return Object.entries(paths).flatMap(([path, pathItem]) =>
      Object.entries(pathItem ?? {}).flatMap(([method, operation]) => {
        // routes.ts declares no route for an operation without `responses`, nor `handlers/` a
        // handler for it, so the app registers none either (#545).
        if (!(isHttpMethod(method) && isOperation(operation))) return [] as const
        return {
          routeName: `${makeRouteName(method, path, paths)}Route`,
          handlerName: `${makeRouteName(method, path, paths)}RouteHandler`,
          path,
        } as const
      }),
    )
  }
  const routeMappings = getRouteMaps()
  const isIndexFile = output.endsWith('/index.ts')
  const routeBasename = isIndexFile
    ? basename(output.replace(/\/index\.ts$/u, ''))
    : basename(output, '.ts')
  const aliasPrefix = pathAlias?.endsWith('/') === true ? pathAlias.slice(0, -1) : pathAlias
  const inline = !define && !routeHandler
  // The entry binds `app` and `OpenAPIHono` for itself, under names no group has.
  const groups = appGroups(openapi, inline, inlineHandlerFileNames, split)
  const { app: appVar, hono } = entryNames(groups)
  const honoImport = `import{${hono === 'OpenAPIHono' ? hono : `OpenAPIHono as ${hono}`}}from'@hono/zod-openapi'`
  const appInit =
    basePath !== '/'
      ? `const ${appVar}=new ${hono}().basePath('${basePath}')`
      : `const ${appVar}=new ${hono}()`
  const appExport = `export default ${appVar}`
  if (define) {
    const routeNames = [...new Set(routeMappings.map((m) => m.routeName))]
    const handlerModule =
      handlerModuleOverride ??
      (aliasPrefix !== undefined && aliasPrefix !== '' ? `${aliasPrefix}/handlers` : './handlers')
    const routesImport =
      routeNames.length > 0 ? `import{${routeNames.join(',')}}from'${handlerModule}'` : ''
    const importSection = [honoImport, routesImport].filter(Boolean).join('\n')
    if (split) {
      // Every group is the app registering its routes, in the order their first route
      // stands in the document.
      const inits = groups.map((name) => {
        const routes = [
          ...new Set(
            routeMappings
              .filter(({ path }) => pathGroupOf(path) === name)
              .map(({ routeName }) => routeName),
          ),
        ]
        return `export const ${name}=${appVar}.openapiRoutes([${routes.join(',')}] as const)`
      })
      return [importSection, appInit, ...inits, appExport].join('\n\n')
    }
    // `api` is exported even when there is nothing to route: the client imports it (#518).
    const apiInit =
      routeNames.length > 0
        ? `export const api=${appVar}.openapiRoutes([${routeNames.join(',')}] as const)`
        : `export const api=${appVar}`
    return [importSection, appInit, apiInit, appExport].join('\n\n')
  }
  if (!routeHandler) {
    // The handler files the operations are written to, in document order, unless the
    // files they landed in were read back.
    const handlerFileNames = inlineHandlerFileNames ?? [
      ...new Set(
        Object.entries(openapi.paths).flatMap(([path, pathItem]) =>
          Object.entries(pathItem ?? {}).flatMap(([method, operation]) =>
            isHttpMethod(method) && isOperation(operation) ? [makeHandlerFileName(path)] : [],
          ),
        ),
      ),
    ]
    // A handler file exports its sub-app under the name it goes by in code, which is its
    // base name in camel case whatever the case of the file.
    const files = [...new Set(handlerFileNames.map(handlerNameOf))]
    const handlerExportNames = files.map(handlerExportOf)
    const handlerModule =
      handlerModuleOverride ??
      (aliasPrefix !== undefined && aliasPrefix !== '' ? `${aliasPrefix}/handlers` : './handlers')
    const handlerImport =
      handlerExportNames.length > 0
        ? `import{${handlerExportNames.join(',')}}from'${handlerModule}'`
        : ''
    const importSection = [honoImport, handlerImport].filter(Boolean).join('\n')
    if (split) {
      // A handler file is a sub-app, and mounting it on the app is what types the group:
      // the app is declared without routes, so what it returns is typed by that file alone.
      // A handler file is a group under its own name, `__root` included.
      const inits = groups.map(
        (name) =>
          `export const ${name}=${appVar}${files
            .filter((file) => groupNameOf(file) === name)
            .map((file) => `.route('/',${handlerExportOf(file)})`)
            .join('')}`,
      )
      return [importSection, appInit, ...inits, appExport].join('\n\n')
    }
    const apiInit =
      handlerExportNames.length > 0
        ? `export const api=${appVar}${handlerExportNames.map((name) => `.route('/',${name})`).join('')}`
        : `export const api=${appVar}`
    return [importSection, appInit, apiInit, appExport].join('\n\n')
  }
  const routeNames = [...new Set(routeMappings.map((m) => m.routeName))]
  const routeModule =
    routeImport ??
    (aliasPrefix !== undefined && aliasPrefix !== ''
      ? `${aliasPrefix}/${routeBasename}`
      : `./${routeBasename}`)
  const routesImport =
    routeNames.length > 0 ? `import{${routeNames.join(',')}}from'${routeModule}'` : ''
  const handlerNames = [...new Set(routeMappings.map((m) => m.handlerName))]
  const handlerModule =
    handlerModuleOverride ??
    (aliasPrefix !== undefined && aliasPrefix !== '' ? `${aliasPrefix}/handlers` : './handlers')
  const handlerImport =
    handlerNames.length > 0 ? `import{${handlerNames.join(',')}}from'${handlerModule}'` : ''
  const importSection = [honoImport, routesImport, handlerImport].filter(Boolean).join('\n')
  if (!split) {
    const apiInit = `export const api=${appVar}${routeMappings
      .map(({ routeName, handlerName }) => `.openapi(${routeName},${handlerName})`)
      .join('\n')}`
    return [importSection, appInit, apiInit, appExport].join('\n\n')
  }
  // Every group registers its routes on the one app. What divides them is the type: the
  // app is declared without routes, so each group is typed by the routes it registers and
  // a client of it resolves those alone.
  const inits = groups.map(
    (name) =>
      `export const ${name}=${appVar}${routeMappings
        .filter(({ path }) => pathGroupOf(path) === name)
        .map(({ routeName, handlerName }) => `.openapi(${routeName},${handlerName})`)
        .join('\n')}`,
  )
  return [importSection, appInit, ...inits, appExport].join('\n\n')
}
