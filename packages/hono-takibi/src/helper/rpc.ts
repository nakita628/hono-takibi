import { JSON_MEDIA_TYPE } from '../constants/index.js'
import type { HTTP_METHODS } from '../constants/index.js'
import {
  isFormMediaType,
  isOperationLike,
  isParameterObject,
  isRecord,
  isRefObject,
  isSchemaProperty,
  isValidIdent,
} from '../guard/index.js'
import type { OpenAPI } from '../openapi/index.js'
import { toHonoPath } from '../utils/index.js'
import { resolvePointer } from './pointer.js'

function makeEscaped(s: string) {
  return s.replaceAll('\\', '\\\\').replaceAll("'", "\\'")
}

/**
 * Resolves a parameter of the document: one written in place is itself, and a `$ref` is what
 * its pointer names. A bundler keeps a parameter two operations load from one external file
 * on the first and points the other at it (`#/paths/~1items/get/parameters/0`, #697), so the
 * pointer is read wherever it leads, not in `components.parameters` alone.
 */
function makeResolveParameter(document: OpenAPI) {
  return (
    p: unknown,
  ):
    | { name: string; in: 'path' | 'query' | 'header' | 'cookie'; required?: boolean }
    | undefined => {
    if (isParameterObject(p)) return p
    const cand = isRefObject(p) ? resolvePointer(document, p.$ref) : undefined
    return isParameterObject(cand) ? cand : undefined
  }
}

function makeToParameterLikes(
  resolveParam: (p: unknown) =>
    | {
        readonly name: string
        readonly in: 'path' | 'query' | 'header' | 'cookie'
        readonly required?: boolean
      }
    | undefined,
) {
  return (
    parameters?: unknown,
  ): readonly {
    readonly name: string
    readonly in: 'path' | 'query' | 'header' | 'cookie'
    readonly required?: boolean
  }[] =>
    Array.isArray(parameters)
      ? parameters
          .map((parameter) => resolveParam(parameter))
          .filter((param) => param !== undefined)
      : []
}

export function formatPath(p: string, hasBasePath?: boolean) {
  if (p === '/') {
    if (hasBasePath === true) {
      return {
        runtimePath: '',
        typeofPrefix: '',
        bracketSuffix: '',
        hasBracket: false,
      } as const
    }
    return {
      runtimePath: '.index',
      typeofPrefix: '.index',
      bracketSuffix: '',
      hasBracket: false,
    } as const
  }
  // The client type is keyed by the path @hono/zod-openapi registers, which converts only a
  // parameter that opens a segment: `v{version}` stays `v{version}`.
  const honoSegs = toHonoPath(p).replace(/^\/+/u, '').split('/').filter(Boolean)
  if (p !== '/' && p.endsWith('/')) honoSegs.push('index')
  const firstBracketIdx = honoSegs.findIndex((seg) => !isValidIdent(seg))
  const hasBracket = firstBracketIdx !== -1
  const runtimeParts = honoSegs.map((seg) =>
    isValidIdent(seg) ? `.${seg}` : `['${makeEscaped(seg)}']`,
  )
  const runtimePath = runtimeParts.join('')
  const typeofPrefix = hasBracket
    ? honoSegs
        .slice(0, firstBracketIdx)
        .map((seg) => `.${seg}`)
        .join('')
    : runtimePath
  const bracketSuffix = hasBracket
    ? honoSegs
        .slice(firstBracketIdx)
        .map((seg) => `['${makeEscaped(seg)}']`)
        .join('')
    : ''
  return { runtimePath, typeofPrefix, bracketSuffix, hasBracket } as const
}

function refRequestBodyName(refLike: unknown) {
  const ref =
    typeof refLike === 'string' ? refLike : isRefObject(refLike) ? refLike.$ref : undefined
  const m = ref?.match(/^#\/components\/requestBodies\/(.+)$/u)
  return m !== undefined && m !== null ? m[1] : undefined
}

function pickAllBodyInfoFromContent(content: unknown) {
  if (!isRecord(content)) return undefined
  const validEntries = Object.entries(content).filter(
    ([, mediaObj]) => isRecord(mediaObj) && isSchemaProperty(mediaObj) && isRecord(mediaObj.schema),
  )
  const formInfos = validEntries
    .filter(([contentType]) => isFormMediaType(contentType))
    .map(([contentType]) => ({ contentType }))
  const jsonInfos = validEntries
    .filter(([contentType]) => !isFormMediaType(contentType))
    .map(([contentType]) => ({ contentType }))
  if (formInfos.length === 0 && jsonInfos.length === 0) return undefined
  return { form: formInfos, json: jsonInfos } as const
}

function makePickAllBodyInfo(componentsRequestBodies: { readonly [k: string]: unknown }) {
  return (operation: {
    summary?: string
    description?: string
    parameters?: unknown
    requestBody?: unknown
    responses?: unknown
  }) => {
    const requestBody = operation.requestBody
    if (!isRecord(requestBody)) return undefined
    const refName = refRequestBodyName(requestBody)
    if (refName !== undefined && refName !== '') {
      const resolved = componentsRequestBodies[refName]
      if (isRecord(resolved) && isRecord(resolved.content)) {
        return pickAllBodyInfoFromContent(resolved.content)
      }
      if (resolved !== undefined) {
        return { form: [], json: [{ contentType: JSON_MEDIA_TYPE }] } as const
      }
      return undefined
    }
    return pickAllBodyInfoFromContent(requestBody.content)
  }
}

export function parsePathItem(rawItem: { readonly [k: string]: unknown }): {
  parameters?: unknown
} & {
  readonly [M in (typeof HTTP_METHODS)[number]]?:
    | {
        readonly summary?: string
        readonly description?: string
        readonly parameters?: unknown
        readonly requestBody?: unknown
        readonly responses?: unknown
      }
    | undefined
} {
  return {
    parameters: rawItem.parameters,
    get: isOperationLike(rawItem.get) ? rawItem.get : undefined,
    put: isOperationLike(rawItem.put) ? rawItem.put : undefined,
    post: isOperationLike(rawItem.post) ? rawItem.post : undefined,
    delete: isOperationLike(rawItem.delete) ? rawItem.delete : undefined,
    options: isOperationLike(rawItem.options) ? rawItem.options : undefined,
    head: isOperationLike(rawItem.head) ? rawItem.head : undefined,
    patch: isOperationLike(rawItem.patch) ? rawItem.patch : undefined,
    trace: isOperationLike(rawItem.trace) ? rawItem.trace : undefined,
    query: isOperationLike(rawItem.query) ? rawItem.query : undefined,
  } as const
}

export function makeOperationDeps(clientName: string, document: OpenAPI) {
  const toParameterLikes = makeToParameterLikes(makeResolveParameter(document))
  const pickAllBodyInfo = makePickAllBodyInfo(document.components?.requestBodies ?? {})
  return { client: clientName, toParameterLikes, pickAllBodyInfo } as const
}

export function operationHasArgs(
  item: {
    parameters?: unknown
  } & {
    [M in (typeof HTTP_METHODS)[number]]?:
      | {
          readonly summary?: string
          readonly description?: string
          readonly parameters?: unknown
          readonly requestBody?: unknown
          readonly responses?: unknown
        }
      | undefined
  },
  operation: {
    readonly summary?: string
    readonly description?: string
    readonly parameters?: unknown
    readonly requestBody?: unknown
    readonly responses?: unknown
  },
  deps: {
    readonly client: string
    readonly toParameterLikes: (
      parameters?: unknown,
    ) => readonly { name: string; in: 'path' | 'query' | 'header' | 'cookie'; required?: boolean }[]
    pickAllBodyInfo: (operation: {
      readonly summary?: string
      readonly description?: string
      readonly parameters?: unknown
      readonly requestBody?: unknown
      readonly responses?: unknown
    }) =>
      | {
          readonly form: readonly { readonly contentType: string }[]
          readonly json: readonly { readonly contentType: string }[]
        }
      | undefined
  },
) {
  const allParams = [
    ...deps.toParameterLikes(item.parameters),
    ...deps.toParameterLikes(operation.parameters),
  ]
  const hasParams =
    allParams.some((p) => p.in === 'path') ||
    allParams.some((p) => p.in === 'query') ||
    allParams.some((p) => p.in === 'header') ||
    allParams.some((p) => p.in === 'cookie')
  const allBodyInfo = deps.pickAllBodyInfo(operation)
  const hasBody =
    allBodyInfo !== undefined && (allBodyInfo.form.length > 0 || allBodyInfo.json.length > 0)
  return hasParams || hasBody
}

export function makeInferRequestType(
  clientName: string,
  pathResult: {
    runtimePath: string
    typeofPrefix: string
    bracketSuffix: string
    hasBracket: boolean
  },
  method: (typeof HTTP_METHODS)[number],
) {
  const { runtimePath, typeofPrefix, bracketSuffix, hasBracket } = pathResult
  return hasBracket
    ? (`InferRequestType<typeof ${clientName}${typeofPrefix}${bracketSuffix}['$${method}']>` as const)
    : (`InferRequestType<typeof ${clientName}${runtimePath}.$${method}>` as const)
}
