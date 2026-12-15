import {
  COMPONENT_NAMES,
  COMPONENT_REF_PREFIX,
  COMPONENT_SUFFIXES,
  HTTP_METHODS,
} from '../constants/index.js'
// oxlint-disable-next-line import/no-cycle -- zodToOpenAPI and the openapi code helpers compose in both directions
import { zodToOpenAPI } from '../generator/zod-to-openapi/index.js'
import {
  isFormMediaType,
  isInheritedName,
  isMedia,
  isOperation,
  isParameter,
  isParameterRef,
  isPathItemEntry,
  isPathItemRef,
  isPresent,
  isRecord,
  isRefObject,
  isResponses,
} from '../guard/index.js'
import type {
  Callbacks,
  Content,
  Encoding,
  Header,
  Link,
  Media,
  OpenAPI,
  Operation,
  Parameter,
  PathItem,
  Reference,
  RequestBody,
  Responses,
  Schema,
} from '../openapi/index.js'
import { decodePercent, ensureSuffix, requestParamsArray } from '../utils/index.js'
import { makeSafeKey, routeName, toIdentifierPascalCase } from './identifier.js'
import { inlineWireRefs, isEmptyAbsent, WIRE_FORM, makeWireGather, wireObject } from './wire.js'

export function makeRef($ref: string) {
  const rawRef = $ref.split('/').at(-1)
  if (rawRef === undefined || rawRef === '') return 'Schema'
  const decodedRef = decodePercent(rawRef)
  const section = COMPONENT_NAMES.find((name) => $ref.startsWith(COMPONENT_REF_PREFIX[name]))
  const suffix = section === undefined ? 'Schema' : COMPONENT_SUFFIXES[section]
  return toIdentifierPascalCase(ensureSuffix(decodedRef, suffix))
}

export function makeExamples(examples: {
  readonly [k: string]:
    | {
        readonly summary?: string
        readonly description?: string
        readonly defaultValue?: unknown
        readonly serializedValue?: string
        readonly externalValue?: string
        readonly value?: unknown
      }
    | {
        readonly $ref?:
          | `#/components/schemas/${string}`
          | `#/components/parameters/${string}`
          | `#/components/securitySchemes/${string}`
          | `#/components/requestBodies/${string}`
          | `#/components/responses/${string}`
          | `#/components/headers/${string}`
          | `#/components/examples/${string}`
          | `#/components/links/${string}`
          | `#/components/callbacks/${string}`
          | `#/components/pathItems/${string}`
          | `#/components/mediaTypes/${string}`
        readonly summary?: string
        readonly description?: string
      }
}) {
  const result = Object.entries(examples)
    .map(([k, example]) => {
      if ('$ref' in example && example.$ref) {
        return `${JSON.stringify(k)}:${makeRef(example.$ref)}`
      }
      // oxlint-disable-next-line no-shadow -- the inner name is the natural one here
      const result = [
        example.summary !== undefined ? `summary:${JSON.stringify(example.summary)}` : undefined,
        example.description !== undefined
          ? `description:${JSON.stringify(example.description)}`
          : undefined,
        'defaultValue' in example && example.defaultValue !== undefined
          ? `defaultValue:${JSON.stringify(example.defaultValue)}`
          : undefined,
        'serializedValue' in example
          ? `serializedValue:${JSON.stringify(example.serializedValue)}`
          : undefined,
        'externalValue' in example
          ? `externalValue:${JSON.stringify(example.externalValue)}`
          : undefined,
        'value' in example && example.value !== undefined
          ? `value:${JSON.stringify(example.value)}`
          : undefined,
      ]
        .filter((v) => v !== undefined)
        .join(',')
      return `${JSON.stringify(k)}:{${result}}`
    })
    .join(',')
  return `{${result}}`
}

export function makeOperationResponses(
  responses: Operation['responses'] | { readonly [k: string]: unknown },
  readonly?: boolean,
  schemas?: { readonly [k: string]: Schema },
) {
  const result = Object.entries(responses ?? {})
    .map(([statusCode, response]) => {
      if (!isResponses(response)) return undefined
      return `${/^\d+$/u.test(statusCode) ? statusCode : `'${statusCode}'`}:${makeResponses(response, readonly, schemas)}`
    })
    .filter((v) => v !== undefined)
    .join(',')
  return `{${result}}`
}

export function makeHeaderResponses(
  headers: { readonly [k: string]: Header | Reference },
  readonly?: boolean,
) {
  const result = Object.entries(headers)
    .map(([k, header]) => `${JSON.stringify(k)}:${makeHeaderSchema(header, readonly)}`)
    .join(',')
  return `z.object({${result}})`
}

/**
 * The Zod schema of a response header, as a member of the `z.object()` the response's
 * `headers` is: what the Header Object says about itself (`description`, `required`,
 * `example`) is written into the schema's `.openapi()`, since a `z.object()` takes schemas
 * alone. A header may carry its schema under a single media type in `content` instead of
 * `schema` (#410): that schema is the header's, and the media type's example its example. A
 * reference names the component.
 */
export function makeHeaderSchema(header: Header | Reference, readonly?: boolean) {
  if ('$ref' in header && header.$ref) {
    return makeRef(header.$ref)
  }
  const options = readonly === true ? { readonly: true } : undefined
  if ('schema' in header && isPresent(header.schema)) {
    return zodToOpenAPI(header.schema, { headers: header }, options)
  }
  const [media] = 'content' in header ? Object.values(header.content ?? {}) : []
  if ('content' in header && media !== undefined && isMedia(media)) {
    const { content: _content, ...own } = header
    const meta: Header = {
      ...own,
      ...(media.example === undefined ? {} : { example: media.example }),
      ...(media.examples === undefined ? {} : { examples: media.examples }),
    }
    return zodToOpenAPI(media.schema, { headers: meta }, options)
  }
  // A header that declares no schema takes any value.
  return zodToOpenAPI({}, { headers: header }, options)
}

/**
 * `schemas` are the document's component schemas: a default beside a reference in a body
 * is read against the component it names (#394), as it is in a component.
 */
export function makeResponses(
  responses: Responses,
  readonly?: boolean,
  schemas?: { readonly [k: string]: Schema },
) {
  if (isPresent(responses.$ref)) {
    return makeRef(responses.$ref)
  }
  // A media type without a schema is not written. When none is left, `content` is left
  // out too: with `content: {}` @hono/zod-openapi types the response as `never`, and the
  // operation is missing from the app's type (#507).
  const content = isPresent(responses.content)
    ? makeContent(responses.content, readonly, undefined, schemas)
    : []
  const result = [
    isPresent(responses.summary) && responses.summary !== ''
      ? `summary:${JSON.stringify(responses.summary)}`
      : undefined,
    // OpenAPI 3.0 §Response Object: description is REQUIRED
    `description:${JSON.stringify(responses.description ?? '')}`,
    // Keys follow `openapi/index.ts` `Responses` declaration order: content before headers.
    content.length > 0 ? `content:{${content.join(',')}}` : undefined,
    isPresent(responses.headers)
      ? `headers:${makeHeaderResponses(responses.headers, readonly)}`
      : undefined,
    isPresent(responses.links)
      ? `links:{${Object.entries(responses.links)
          .map(([key, link]) =>
            '$ref' in link && link.$ref
              ? `${JSON.stringify(key)}:${makeRef(link.$ref)}`
              : `${JSON.stringify(key)}:${makeLinkOrReference(link)}`,
          )
          .join(',')}}`
      : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
  return `{${result}}`
}

export function makeHeadersAndReferences(headers: Header | Reference, readonly?: boolean) {
  if ('$ref' in headers && headers.$ref) {
    return makeRef(headers.$ref)
  }
  const result = [
    headers.description !== undefined
      ? `description:${JSON.stringify(headers.description)}`
      : undefined,
    'required' in headers && headers.required
      ? `required:${JSON.stringify(headers.required)}`
      : undefined,
    'deprecated' in headers && headers.deprecated
      ? `deprecated:${JSON.stringify(headers.deprecated)}`
      : undefined,
    // OpenAPI 3.2 §4.8.10.1: `example` may be any JSON value (incl. 0/false/"")
    'example' in headers && headers.example !== undefined
      ? `example:${JSON.stringify(headers.example)}`
      : undefined,
    'examples' in headers && isPresent(headers.examples)
      ? `examples:${makeExamples(headers.examples)}`
      : undefined,
    'style' in headers && headers.style ? `style:${JSON.stringify(headers.style)}` : undefined,
    'explode' in headers && headers.explode
      ? `explode:${JSON.stringify(headers.explode)}`
      : undefined,
    'schema' in headers && isPresent(headers.schema)
      ? `schema:${zodToOpenAPI(headers.schema, { headers }, readonly === true ? { readonly: true } : undefined)}`
      : undefined,
    'content' in headers && isPresent(headers.content)
      ? `content:{${makeContent(headers.content, readonly).join(',')}}`
      : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
  return `{${result}}`
}

export function makeLinkOrReference(linkOrReference: Link | Reference) {
  const result = [
    'operationRef' in linkOrReference
      ? `operationRef:${JSON.stringify(linkOrReference.operationRef)}`
      : undefined,
    'operationId' in linkOrReference
      ? `operationId:${JSON.stringify(linkOrReference.operationId)}`
      : undefined,
    'parameters' in linkOrReference
      ? `parameters:${JSON.stringify(linkOrReference.parameters)}`
      : undefined,
    'requestBody' in linkOrReference
      ? `requestBody:${JSON.stringify(linkOrReference.requestBody)}`
      : undefined,
    'description' in linkOrReference
      ? `description:${JSON.stringify(linkOrReference.description)}`
      : undefined,
    'server' in linkOrReference ? `server:${JSON.stringify(linkOrReference.server)}` : undefined,
    '$ref' in linkOrReference && linkOrReference.$ref
      ? `$ref:${makeRef(linkOrReference.$ref)}`
      : undefined,
    'summary' in linkOrReference ? `summary:${JSON.stringify(linkOrReference.summary)}` : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
  return `{${result}}`
}

export function makeCallback(callback: Callbacks) {
  return Object.entries(callback)
    .map(([callbackKey, pathItem]) => {
      if (isRefObject(pathItem)) {
        return `${JSON.stringify(callbackKey)}:${makeRef(pathItem.$ref)}`
      }
      const pathItemCode = makePathItem(pathItem)
      return `${JSON.stringify(callbackKey)}:${pathItemCode}`
    })
    .join(',')
}

export function makeCallbacks(
  callbacks:
    | Callbacks
    | {
        readonly [k: string]: {
          readonly $ref?: string
          readonly summary?: string
          readonly description?: string
        }
      },
  readonly?: boolean,
) {
  const methods = HTTP_METHODS
  const makeMethodsCode = (record: { readonly [k: string]: unknown }): string =>
    methods
      .map((method) => {
        const operation = record[method]
        if (!isOperation(operation)) return undefined
        const result = makeOperation(operation, readonly)
        return `${method}:${result}`
      })
      .filter((v) => v !== undefined)
      .join(',')
  return Object.entries(callbacks)
    .map(([callbackKey, pathItem]) => {
      if (isRefObject(pathItem)) {
        return `${JSON.stringify(callbackKey)}:${makeRef(pathItem.$ref)}`
      }
      if (!isRecord(pathItem)) return undefined
      const pathItemCode = makeMethodsCode(pathItem)
      if (pathItemCode) {
        return `${JSON.stringify(callbackKey)}:{${pathItemCode}}`
      }
      const nestedCode = Object.entries(pathItem)
        .map(([pathExpr, inner]) => {
          if (!isRecord(inner)) return undefined
          const code = makeMethodsCode(inner)
          return code ? `${JSON.stringify(pathExpr)}:{${code}}` : undefined
        })
        .filter((v) => v !== undefined)
        .join(',')
      return nestedCode ? `${JSON.stringify(callbackKey)}:{${nestedCode}}` : undefined
    })
    .filter((v) => v !== undefined)
    .join(',')
}

export function makeContent(
  content: Content | { readonly [k: string]: Media | Reference },
  readonly?: boolean,
  // Set for the content of a request body, whose form media types arrive as text.
  request?: { readonly schemas?: { readonly [k: string]: Schema } },
  // The component schemas, for the content of a response.
  schemas?: { readonly [k: string]: Schema },
) {
  return Object.freeze(
    Object.entries(content)
      .map(([contentType, mediaOrRef]) => {
        // RFC 6838 + RFC 7231 §3.1.1.1; fall back to JSON.stringify otherwise.
        const key = /^[A-Za-z0-9!#$&^_+\-./*;= ]+$/u.test(contentType)
          ? `'${contentType}'`
          : JSON.stringify(contentType)
        if (isRefObject(mediaOrRef)) {
          // A `components.mediaTypes` constant is the body schema, not a Media Type Object.
          return mediaOrRef.$ref.startsWith(COMPONENT_REF_PREFIX.mediaTypes)
            ? `${key}:{schema:${makeRef(mediaOrRef.$ref)}}`
            : `${key}:${makeRef(mediaOrRef.$ref)}`
        }
        if (isMedia(mediaOrRef)) {
          const isForm = request !== undefined && isFormMediaType(contentType)
          return `${key}:${makeMedia(mediaOrRef, readonly, isForm ? request : undefined, schemas ?? request?.schemas)}`
        }
        return undefined
      })
      .filter((v) => v !== undefined),
  )
}

export function makeRequestBody(
  body: RequestBody | Reference,
  readonly?: boolean,
  schemas?: { readonly [k: string]: Schema },
) {
  if ('$ref' in body && body.$ref) {
    return makeRef(body.$ref)
  }
  const result = [
    body.description !== undefined ? `description:${JSON.stringify(body.description)}` : undefined,
    'content' in body && isPresent(body.content)
      ? `content:{${makeContent(body.content, readonly, schemas === undefined ? {} : { schemas }).join(',')}}`
      : undefined,
    'required' in body && body.required ? `required:${JSON.stringify(body.required)}` : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
  return `{${result}}`
}

/**
 * `form` is set for a form media type of a request body (`application/x-www-form-urlencoded`,
 * `multipart/form-data`). Every field of a form arrives as text — or as a file — so its
 * schema reads text where a JSON body is already typed.
 */
export function makeMedia(
  media: Media,
  readonly?: boolean,
  form?: { readonly schemas?: { readonly [k: string]: Schema } },
  schemas?: { readonly [k: string]: Schema },
) {
  const components = schemas ?? form?.schemas
  const schemaOptions = {
    ...(readonly === true ? { readonly: true } : {}),
    ...(form === undefined ? {} : { coerce: true, form: true }),
    ...(components === undefined ? {} : { schemas: components }),
  }
  const encodingCode = isPresent(media.encoding)
    ? Object.entries(media.encoding)
        .map(([name, encoding]) => `${JSON.stringify(name)}:{${makeEncoding(encoding, readonly)}}`)
        .join(',')
    : undefined
  const result = [
    isPresent(media.schema)
      ? `schema:${zodToOpenAPI(media.schema, undefined, Object.keys(schemaOptions).length > 0 ? schemaOptions : undefined)}`
      : undefined,
    isPresent(media.itemSchema)
      ? `itemSchema:${zodToOpenAPI(media.itemSchema, undefined, readonly === true ? { readonly: true } : undefined)}`
      : undefined,
    media.example !== undefined ? `example:${JSON.stringify(media.example)}` : undefined,
    isPresent(media.examples) ? `examples:${makeExamples(media.examples)}` : undefined,
    encodingCode !== undefined && encodingCode !== '' ? `encoding:{${encodingCode}}` : undefined,
    isPresent(media.prefixEncoding)
      ? `prefixEncoding:{${makeEncoding(media.prefixEncoding, readonly)}}`
      : undefined,
    isPresent(media.itemEncoding)
      ? `itemEncoding:{${makeEncoding(media.itemEncoding, readonly)}}`
      : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
  return `{${result}}`
}

export function makeEncoding(encoding: Encoding, readonly?: boolean): string {
  const nestedEncoding = isPresent(encoding.encoding)
    ? Object.entries(encoding.encoding)
        // oxlint-disable-next-line no-shadow -- the inner name is the natural one here
        .map(([name, encoding]) => `${JSON.stringify(name)}:{${makeEncoding(encoding, readonly)}}`)
        .join(',')
    : undefined
  const headersCode = isPresent(encoding.headers)
    ? Object.entries(encoding.headers)
        .map(
          ([name, header]) =>
            `${JSON.stringify(name)}:${makeHeadersAndReferences(header, readonly)}`,
        )
        .join(',')
    : undefined
  return [
    isPresent(encoding.contentType) && encoding.contentType !== ''
      ? `contentType:${JSON.stringify(encoding.contentType)}`
      : undefined,
    headersCode !== undefined && headersCode !== '' ? `headers:{${headersCode}}` : undefined,
    nestedEncoding !== undefined && nestedEncoding !== ''
      ? `encoding:{${nestedEncoding}}`
      : undefined,
    isPresent(encoding.prefixEncoding)
      ? `prefixEncoding:{${makeEncoding(encoding.prefixEncoding, readonly)}}`
      : undefined,
    isPresent(encoding.itemEncoding)
      ? `itemEncoding:{${makeEncoding(encoding.itemEncoding, readonly)}}`
      : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
}

export function makeRequest(
  parameters: readonly (Parameter | Reference)[] | undefined,
  requestBody: RequestBody | Reference | undefined,
  readonly?: boolean,
  schemas?: { readonly [k: string]: Schema },
) {
  const result = [
    parameters !== undefined && parameters.length > 0
      ? makeRequestParams(parameters, readonly, schemas)
      : undefined,
    (isPresent(requestBody) && '$ref' in requestBody && requestBody.$ref) ||
    (isPresent(requestBody) && 'content' in requestBody && isPresent(requestBody.content))
      ? `body:${makeRequestBody(requestBody, readonly, schemas)}`
      : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
  return result.length > 0 ? `{${result}}` : undefined
}

/**
 * The Zod schema for one parameter's value. A path, query, header or cookie value reaches
 * the handler as text, so whatever is not a string is read from text before it validates
 * (the emitter's `coerce` option); only a request body arrives already typed.
 *
 * `schemas` are the document's component schemas. A parameter that names one by `$ref`
 * needs them: the component was emitted for a typed value, and what it has to be read as
 * is only known from its definition.
 */
export function makeParameterSchema(
  param: Parameter,
  readonly?: boolean,
  schemas?: { readonly [k: string]: Schema },
): string {
  if (param.schema === undefined) {
    // A parameter without a schema carries it under its first `content` media type, and
    // its value is one encoded document. JSON is decoded and then validated as typed.
    const [mediaType, media] = Object.entries(param.content ?? {})[0] ?? []
    if (mediaType === undefined || media?.schema === undefined) return 'z.any()'
    const isJson = mediaType.toLowerCase().includes('json')
    // A form-encoded document comes apart into fields of text, read like those of a form
    // body.
    const isForm = mediaType.toLowerCase().includes('x-www-form-urlencoded')
    return zodToOpenAPI(
      media.schema,
      { parameters: param },
      {
        ...(isJson ? { json: true } : { coerce: true }),
        ...(isForm ? { form: true, readers: [WIRE_FORM] } : {}),
        ...(readonly === true ? { readonly: true } : {}),
        ...(schemas === undefined ? {} : { schemas }),
      },
    )
  }
  // An object is spread over the request in a way that depends on where it is sent, and
  // the generated schema gathers it. One that declares no properties cannot be gathered,
  // since its keys cannot be told from those of other parameters: the document is taken as
  // it is, and the schema reads what it declares.
  const object = wireObject(param, schemas)
  const readers = object?.reader === undefined ? [] : [object.reader]
  return zodToOpenAPI(
    param.schema,
    { parameters: { ...param, schema: inlineWireRefs(param.schema, schemas) } },
    {
      coerce: true,
      // The properties of an object arrive like the fields of a form: one sent once is a
      // bare string, and nothing but the schema describes them.
      ...(object === undefined ? {} : { form: true }),
      ...(readers.length === 0 ? {} : { readers }),
      ...(isEmptyAbsent(param, schemas) ? { emptyAbsent: true } : {}),
      ...(isInheritedName(param) ? { inheritedAbsent: true } : {}),
      ...(readonly === true ? { readonly: true } : {}),
      ...(schemas === undefined ? {} : { schemas }),
    },
  )
}

/* oxlint-disable no-param-reassign -- the reduce accumulator is a fresh object owned by this call */
export function makeParameters(
  parameters: readonly (Parameter | Reference)[],
  readonly?: boolean,
  schemas?: { readonly [k: string]: Schema },
): {
  readonly [section: string]: { readonly [k: string]: string }
} {
  return parameters.reduce((acc: { [section: string]: { [k: string]: string } }, param) => {
    if (!('in' in param)) return acc
    acc[param.in] = {
      ...acc[param.in],
      [makeSafeKey(param.name)]: isPresent(param.$ref)
        ? makeRef(param.$ref)
        : makeParameterSchema(param, readonly, schemas),
    }
    return acc
  }, {})
}
/* oxlint-enable no-param-reassign */

export function makeRequestParams(
  parameters: readonly (Parameter | Reference)[],
  readonly?: boolean,
  schemas?: { readonly [k: string]: Schema },
) {
  const paramsObject = makeParameters(parameters, readonly, schemas)
  // `filter[name]=bob` and an exploded `name=bob` are keys of the query, or of the cookies,
  // not of the parameter they belong to, so they are gathered before the section is
  // validated.
  const gatherIn = (section: 'query' | 'cookie') => {
    const declared = parameters.filter((param) => 'in' in param && param.in === section)
    const objects = declared
      .map((param) => ('in' in param ? wireObject(param, schemas) : undefined))
      .filter((object) => object !== undefined)
    return makeWireGather(
      objects,
      declared.flatMap((param) =>
        'name' in param && !objects.some((object) => object.name === param.name)
          ? [param.name]
          : [],
      ),
    )
  }
  const query = gatherIn('query')
  const cookie = gatherIn('cookie')
  const paramsArray = requestParamsArray(paramsObject, {
    ...(query === undefined ? {} : { query }),
    ...(cookie === undefined ? {} : { cookie }),
  })
  return paramsArray.length > 0 ? paramsArray.join(',') : undefined
}

function makeSerializedValue(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) return `[${value.map(makeSerializedValue).join(',')}]`
  if (isRefObject(value)) return makeRef(value.$ref)
  if (isRecord(value)) {
    const entries = Object.entries(value)
      .map(([k, v]) => `${JSON.stringify(k)}:${makeSerializedValue(v)}`)
      .join(',')
    return `{${entries}}`
  }
  return JSON.stringify(value)
}

export function makePathParameters(parameters: readonly (Parameter | Reference)[]) {
  const items = parameters.map((param) => {
    if (isRefObject(param)) {
      return makeRef(param.$ref)
    }
    return makeSerializedValue(param)
  })
  return `[${items.join(',')}]`
}

function makeOperationParameters(
  parameters: readonly (Parameter | Reference)[],
  readonly?: boolean,
): string {
  const items = parameters.map((param) => {
    if (isRefObject(param)) {
      return makeRef(param.$ref)
    }
    if (isParameter(param) && isPresent(param.schema)) {
      return zodToOpenAPI(
        param.schema,
        { parameters: param },
        readonly === true ? { readonly: true } : undefined,
      )
    }
    return JSON.stringify(param)
  })
  return `[${items.join(',')}]`
}

export function makeOperation(operation: Operation, readonly?: boolean) {
  const result = [
    isPresent(operation.tags) ? `tags:${JSON.stringify(operation.tags)}` : undefined,
    operation.summary !== undefined ? `summary:${JSON.stringify(operation.summary)}` : undefined,
    operation.description !== undefined
      ? `description:${JSON.stringify(operation.description)}`
      : undefined,
    isPresent(operation.externalDocs)
      ? `externalDocs:${JSON.stringify(operation.externalDocs)}`
      : undefined,
    operation.operationId !== undefined
      ? `operationId:${JSON.stringify(operation.operationId)}`
      : undefined,
    isPresent(operation.parameters)
      ? `parameters:${makeOperationParameters(operation.parameters, readonly)}`
      : undefined,
    isPresent(operation.requestBody)
      ? `requestBody:${makeRequestBody(operation.requestBody, readonly)}`
      : undefined,
    isPresent(operation.responses)
      ? `responses:${makeOperationResponses(operation.responses, readonly)}`
      : undefined,
    isPresent(operation.callbacks)
      ? `callbacks:{${makeCallbacks(operation.callbacks, readonly)}}`
      : undefined,
    operation.deprecated === true
      ? `deprecated:${JSON.stringify(operation.deprecated)}`
      : undefined,
    isPresent(operation.security) ? `security:${JSON.stringify(operation.security)}` : undefined,
    isPresent(operation.servers) ? `servers:${JSON.stringify(operation.servers)}` : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
  return `{${result}}`
}

export function makePathItem(pathItem: PathItem) {
  const additionalOperationsCode = isPresent(pathItem.additionalOperations)
    ? Object.entries(pathItem.additionalOperations)
        .map(
          ([operationName, operation]) =>
            `${JSON.stringify(operationName)}:${makeOperation(operation)}`,
        )
        .join(',')
    : undefined
  const results = [
    isPresent(pathItem.$ref) ? `$ref:${makeRef(pathItem.$ref)}` : undefined,
    pathItem.summary !== undefined ? `summary:${JSON.stringify(pathItem.summary)}` : undefined,
    pathItem.description !== undefined
      ? `description:${JSON.stringify(pathItem.description)}`
      : undefined,
    isPresent(pathItem.get) ? `get:${makeOperation(pathItem.get)}` : undefined,
    isPresent(pathItem.put) ? `put:${makeOperation(pathItem.put)}` : undefined,
    isPresent(pathItem.post) ? `post:${makeOperation(pathItem.post)}` : undefined,
    isPresent(pathItem.delete) ? `delete:${makeOperation(pathItem.delete)}` : undefined,
    isPresent(pathItem.options) ? `options:${makeOperation(pathItem.options)}` : undefined,
    isPresent(pathItem.head) ? `head:${makeOperation(pathItem.head)}` : undefined,
    isPresent(pathItem.patch) ? `patch:${makeOperation(pathItem.patch)}` : undefined,
    isPresent(pathItem.trace) ? `trace:${makeOperation(pathItem.trace)}` : undefined,
    isPresent(pathItem.query) ? `query:${makeOperation(pathItem.query)}` : undefined,
    additionalOperationsCode !== undefined && additionalOperationsCode !== ''
      ? `additionalOperations:{${additionalOperationsCode}}`
      : undefined,
    isPresent(pathItem.servers) ? `servers:${JSON.stringify(pathItem.servers)}` : undefined,
    isPresent(pathItem.parameters)
      ? `parameters:${makePathParameters(pathItem.parameters)}`
      : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
  return `{${results}}`
}

/**
 * The properties of a `createRoute({...})` call, `key:value` pairs joined by commas, in the
 * order the `Operation` declares them: `method` and `path` lead, and `request` merges the
 * parameters with the request body. The route, webhook and define generators share it.
 */
export function makeRouteProperties(
  path: string,
  method: string,
  operation: Operation,
  readonly: boolean | undefined,
  schemas: Parameters<typeof makeRequest>[3],
) {
  const request = makeRequest(operation.parameters, operation.requestBody, readonly, schemas)
  return [
    `method:${JSON.stringify(method)}`,
    `path:${JSON.stringify(path)}`,
    isPresent(operation.tags) ? `tags:${JSON.stringify(operation.tags)}` : undefined,
    isPresent(operation.summary) && operation.summary !== ''
      ? `summary:${JSON.stringify(operation.summary)}`
      : undefined,
    isPresent(operation.description) && operation.description !== ''
      ? `description:${JSON.stringify(operation.description)}`
      : undefined,
    isPresent(operation.externalDocs)
      ? `externalDocs:${JSON.stringify(operation.externalDocs)}`
      : undefined,
    isPresent(operation.operationId) && operation.operationId !== ''
      ? `operationId:${JSON.stringify(operation.operationId)}`
      : undefined,
    request !== undefined && request !== '' ? `request:${request}` : undefined,
    isPresent(operation.responses)
      ? `responses:${makeOperationResponses(operation.responses, readonly, schemas)}`
      : undefined,
    isPresent(operation.callbacks)
      ? `callbacks:{${makeCallbacks(operation.callbacks, readonly)}}`
      : undefined,
    operation.deprecated === true
      ? `deprecated:${JSON.stringify(operation.deprecated)}`
      : undefined,
    isPresent(operation.security) ? `security:${JSON.stringify(operation.security)}` : undefined,
    isPresent(operation.servers) ? `servers:${JSON.stringify(operation.servers)}` : undefined,
  ]
    .filter((v) => v !== undefined)
    .join(',')
}

/**
 * Resolves a parameter of the document: one written in place is itself, and a `$ref` into
 * `components.parameters` is the component it names, with the `$ref` kept beside it. A `$ref`
 * that names nothing is dropped.
 */
export function resolveParameter(openapi: OpenAPI) {
  return (parameter: Parameter | { readonly $ref?: string }): Parameter | undefined => {
    if ('name' in parameter && 'in' in parameter) return parameter
    const ref = '$ref' in parameter ? parameter.$ref : undefined
    if (ref === undefined || ref === '' || !isParameterRef(ref)) return undefined
    const resolved = openapi.components?.parameters?.[ref.slice(ref.lastIndexOf('/') + 1)]
    if (!isPresent(resolved)) return undefined
    return { ...resolved, $ref: ref }
  }
}

/**
 * Resolves a path item that is a `$ref` into `components.pathItems`: the component it names,
 * under what the item says beside the `$ref`. Any other item is itself.
 */
export function resolvePathItem(openapi: OpenAPI) {
  return (pathItem: PathItem): PathItem => {
    if (isPresent(pathItem.$ref) && isPathItemRef(pathItem.$ref)) {
      const name = pathItem.$ref.slice(pathItem.$ref.lastIndexOf('/') + 1)
      const resolved = openapi.components?.pathItems?.[name]
      if (isPresent(resolved)) {
        const { $ref: _, ...siblings } = pathItem
        return { ...resolved, ...siblings }
      }
    }
    return pathItem
  }
}

/**
 * One `createRoute` entry per operation of the document, `getUsersRoute` for `GET /users`,
 * in the order the paths and then the methods stand. The parameters of the path item are
 * merged into those of the operation, `$ref`s resolved; an operation declares `responses`
 * or is skipped.
 */
export function makeRouteEntries(
  openapi: OpenAPI,
  readonly?: boolean,
): readonly { readonly name: string; readonly code: string }[] {
  const resolve = resolveParameter(openapi)
  const resolveItem = resolvePathItem(openapi)
  return Object.entries(openapi.paths).flatMap(([path, pathItem]) => {
    if (!isPathItemEntry(pathItem)) return []
    const resolved = resolveItem(pathItem)
    return HTTP_METHODS.flatMap((method) => {
      const operation = resolved[method]
      if (!isPresent(operation?.responses)) return []
      const parameters = [...(resolved.parameters ?? []), ...(operation.parameters ?? [])]
        .map(resolve)
        .filter((p) => p !== undefined)
      const effective = parameters.length > 0 ? { ...operation, parameters } : operation
      const properties = makeRouteProperties(
        path,
        method,
        effective,
        readonly,
        openapi.components?.schemas,
      )
      const asConst = readonly === true ? ' as const' : ''
      const entryName = routeName(method, path, openapi.paths)
      return [
        {
          name: entryName,
          code: `export const ${entryName}Route=createRoute({${properties}}${asConst})`,
        },
      ]
    })
  })
}

/**
 * One route object per operation of the webhooks, `orderCreatedPost` for the `post` of
 * `orderCreated`, at the path `/orderCreated`. The parameters of the webhook are merged into
 * those of the operation, `$ref`s resolved; an operation declares `responses` or is skipped.
 */
export function makeWebhookEntries(
  openapi: OpenAPI,
  readonly?: boolean,
): readonly { readonly name: string; readonly code: string }[] {
  if (!isPresent(openapi.webhooks)) return []
  const resolve = resolveParameter(openapi)
  return Object.entries(openapi.webhooks).flatMap(([name, pathItem]) =>
    isPresent(pathItem)
      ? HTTP_METHODS.filter((m) => isPresent(pathItem[m]?.responses)).flatMap((method) => {
          const operation = pathItem[method]
          if (!isPresent(operation)) return []
          const sourceParams = [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])]
          const params = sourceParams.map(resolve).filter((p) => p !== undefined)
          const effective =
            sourceParams.length > 0 ? { ...operation, parameters: params } : operation
          const properties = makeRouteProperties(
            `/${name}`,
            method,
            effective,
            readonly,
            openapi.components?.schemas,
          )
          const asConst = readonly === true ? ' as const' : ''
          const pascalName = toIdentifierPascalCase(name)
          const entryName = `${pascalName.charAt(0).toLowerCase() + pascalName.slice(1)}${method.charAt(0).toUpperCase()}${method.slice(1)}`
          return [
            {
              name: entryName,
              code: `export const ${entryName}Webhook={${properties}}${asConst}`,
            },
          ]
        })
      : [],
  )
}
