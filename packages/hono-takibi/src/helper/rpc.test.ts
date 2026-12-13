import { describe, expect, it } from 'vite-plus/test'

import type { OpenAPI } from '../openapi/index.js'
import {
  formatPath,
  makeInferRequestType,
  makeOperationDeps,
  operationHasArgs,
  parsePathItem,
} from './rpc.js'

/* ═══════════════════════════════════ formatPath ═══════════════════════════════════ */

describe('formatPath', () => {
  it.concurrent('handles root path without basePath', () => {
    expect(formatPath('/')).toStrictEqual({
      runtimePath: '.index',
      typeofPrefix: '.index',
      bracketSuffix: '',
      hasBracket: false,
    })
  })

  it.concurrent('handles root path with basePath', () => {
    expect(formatPath('/', true)).toStrictEqual({
      runtimePath: '',
      typeofPrefix: '',
      bracketSuffix: '',
      hasBracket: false,
    })
  })

  it.concurrent('handles simple path', () => {
    expect(formatPath('/users')).toStrictEqual({
      runtimePath: '.users',
      typeofPrefix: '.users',
      bracketSuffix: '',
      hasBracket: false,
    })
  })

  it.concurrent('handles nested path', () => {
    expect(formatPath('/api/users')).toStrictEqual({
      runtimePath: '.api.users',
      typeofPrefix: '.api.users',
      bracketSuffix: '',
      hasBracket: false,
    })
  })

  it.concurrent('handles path with parameter', () => {
    expect(formatPath('/users/{id}')).toStrictEqual({
      runtimePath: ".users[':id']",
      typeofPrefix: '.users',
      bracketSuffix: "[':id']",
      hasBracket: true,
    })
  })

  it.concurrent('handles path with multiple parameters', () => {
    expect(formatPath('/users/{userId}/posts/{postId}')).toStrictEqual({
      runtimePath: ".users[':userId'].posts[':postId']",
      typeofPrefix: '.users',
      bracketSuffix: "[':userId']['posts'][':postId']",
      hasBracket: true,
    })
  })

  it.concurrent('handles trailing slash', () => {
    expect(formatPath('/users/')).toStrictEqual({
      runtimePath: '.users.index',
      typeofPrefix: '.users.index',
      bracketSuffix: '',
      hasBracket: false,
    })
  })

  it.concurrent('handles deeply nested path', () => {
    expect(formatPath('/api/v1/users')).toStrictEqual({
      runtimePath: '.api.v1.users',
      typeofPrefix: '.api.v1.users',
      bracketSuffix: '',
      hasBracket: false,
    })
  })

  // #520: @hono/zod-openapi converts only a parameter that opens a segment, and the client type
  // is keyed by what it registers, so a parameter inside a segment stays as written.
  it.concurrent.each([
    ['/api/v{version}/items/{id}', ".api['v{version}'].items[':id']"],
    ['/{section}.{format}', "[':section.{format}']"],
    [
      '/async-function/{functionName}.{namespace}',
      "['async-function'][':functionName.{namespace}']",
    ],
    ['/worker/{architecture_name}:{worker_id}', ".worker[':architecture_name:{worker_id}']"],
  ])('keeps a parameter inside a segment as written: %s', (input, runtimePath) => {
    expect(formatPath(input).runtimePath).toBe(runtimePath)
  })
})

/* ═══════════════════════════════════ parsePathItem ═══════════════════════════════════ */

describe('parsePathItem', () => {
  it.concurrent('parses path item with get operation', () => {
    const result = parsePathItem({
      get: { responses: { '200': {} } },
    })
    expect(result).toStrictEqual({
      parameters: undefined,
      get: { responses: { '200': {} } },
      put: undefined,
      post: undefined,
      delete: undefined,
      options: undefined,
      head: undefined,
      patch: undefined,
      trace: undefined,
      query: undefined,
    })
  })

  it.concurrent('parses path item with multiple operations', () => {
    const result = parsePathItem({
      get: { responses: { '200': {} } },
      post: { responses: { '201': {} } },
      delete: { responses: { '204': {} } },
    })
    expect(result.get).toStrictEqual({ responses: { '200': {} } })
    expect(result.post).toStrictEqual({ responses: { '201': {} } })
    expect(result.delete).toStrictEqual({ responses: { '204': {} } })
    expect(result.put).toBeUndefined()
  })

  it.concurrent('includes path-level parameters', () => {
    const params = [{ name: 'id', in: 'path', schema: { type: 'string' } }]
    const result = parsePathItem({
      parameters: params,
      get: { responses: {} },
    })
    expect(result.parameters).toStrictEqual(params)
  })

  it.concurrent('filters out non-operation properties', () => {
    const result = parsePathItem({
      summary: 'Not an operation',
      description: 'Also not an operation',
    })
    expect(result.get).toBeUndefined()
    expect(result.post).toBeUndefined()
  })
})

/* ═══════════════════════════════════ makeOperationDeps ═══════════════════════════════════ */

describe('makeOperationDeps', () => {
  it.concurrent('creates deps with client name', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    expect(deps.client).toBe('client')
    expect(typeof deps.toParameterLikes).toBe('function')
    expect(typeof deps.pickAllBodyInfo).toBe('function')
  })

  it.concurrent('toParameterLikes returns empty array for undefined', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    expect(deps.toParameterLikes(undefined)).toStrictEqual([])
  })

  it.concurrent('toParameterLikes resolves inline parameters', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const result = deps.toParameterLikes([
      { name: 'id', in: 'path', required: true },
      { name: 'page', in: 'query' },
    ])
    expect(result).toStrictEqual([
      { name: 'id', in: 'path', required: true },
      { name: 'page', in: 'query' },
    ])
  })

  it.concurrent('toParameterLikes resolves $ref parameters', () => {
    const deps = makeOperationDeps('client', {
      paths: {},
      components: {
        parameters: {
          userId: { name: 'userId', in: 'path', required: true, schema: { type: 'string' } },
        },
      },
    })
    const result = deps.toParameterLikes([{ $ref: '#/components/parameters/userId' }])
    expect(result).toStrictEqual([
      { name: 'userId', in: 'path', required: true, schema: { type: 'string' } },
    ])
  })

  // #697: `SwaggerParser.bundle()` keeps a parameter two operations load from one external
  // file on the first operation, and points the second at it.
  it.concurrent('toParameterLikes resolves a $ref to the parameter of another operation', () => {
    const deps = makeOperationDeps('client', {
      paths: {
        '/items': {
          get: {
            parameters: [
              { name: 'offset', in: 'query', required: false, schema: { type: 'number' } },
            ],
            responses: { 200: { description: 'ok' } },
          },
        },
        '/tasks': {
          get: {
            parameters: [{ $ref: '#/paths/~1items/get/parameters/0' }],
            responses: { 200: { description: 'ok' } },
          },
        },
      },
    } as OpenAPI)
    const result = deps.toParameterLikes([{ $ref: '#/paths/~1items/get/parameters/0' }])
    expect(result).toStrictEqual([
      { name: 'offset', in: 'query', required: false, schema: { type: 'number' } },
    ])
  })

  it.concurrent('toParameterLikes drops a $ref that names nothing', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const result = deps.toParameterLikes([{ $ref: '#/paths/~1items/get/parameters/0' }])
    expect(result).toStrictEqual([])
  })

  it.concurrent('pickAllBodyInfo returns undefined for no requestBody', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const result = deps.pickAllBodyInfo({ responses: {} })
    expect(result).toBeUndefined()
  })

  it.concurrent('pickAllBodyInfo detects JSON body', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const result = deps.pickAllBodyInfo({
      requestBody: {
        content: {
          'application/json': { schema: { type: 'object' } },
        },
      },
      responses: {},
    })
    expect(result).toStrictEqual({
      form: [],
      json: [{ contentType: 'application/json' }],
    })
  })

  it.concurrent('pickAllBodyInfo detects form body', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const result = deps.pickAllBodyInfo({
      requestBody: {
        content: {
          'multipart/form-data': { schema: { type: 'object' } },
        },
      },
      responses: {},
    })
    expect(result).toStrictEqual({
      form: [{ contentType: 'multipart/form-data' }],
      json: [],
    })
  })

  it.concurrent('pickAllBodyInfo resolves $ref requestBody', () => {
    const deps = makeOperationDeps('client', {
      paths: {},
      components: {
        requestBodies: {
          UserBody: {
            content: {
              'application/json': { schema: { type: 'object' } },
            },
          },
        },
      },
    })
    const result = deps.pickAllBodyInfo({
      requestBody: { $ref: '#/components/requestBodies/UserBody' },
      responses: {},
    })
    expect(result).toStrictEqual({
      form: [],
      json: [{ contentType: 'application/json' }],
    })
  })
})

/* ═══════════════════════════════════ operationHasArgs ═══════════════════════════════════ */

describe('operationHasArgs', () => {
  it.concurrent('returns true when path parameters exist', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = { parameters: [{ name: 'id', in: 'path', required: true }] }
    const op = { responses: {} }
    expect(operationHasArgs(item, op, deps)).toBe(true)
  })

  it.concurrent('returns true when query parameters exist', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = {}
    const op = { parameters: [{ name: 'page', in: 'query' }], responses: {} }
    expect(operationHasArgs(item, op, deps)).toBe(true)
  })

  it.concurrent('returns true when requestBody exists', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = {}
    const op = {
      requestBody: {
        content: { 'application/json': { schema: { type: 'object' } } },
      },
      responses: {},
    }
    expect(operationHasArgs(item, op, deps)).toBe(true)
  })

  it.concurrent('returns false when no parameters and no body', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = {}
    const op = { responses: {} }
    expect(operationHasArgs(item, op, deps)).toBe(false)
  })

  it.concurrent('returns true when header parameters exist', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = {}
    const op = { parameters: [{ name: 'X-API-Key', in: 'header' }], responses: {} }
    expect(operationHasArgs(item, op, deps)).toBe(true)
  })

  it.concurrent('returns true when cookie parameters exist', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = {}
    const op = { parameters: [{ name: 'session', in: 'cookie' }], responses: {} }
    expect(operationHasArgs(item, op, deps)).toBe(true)
  })

  it.concurrent('returns true when both path and op params exist', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = { parameters: [{ name: 'id', in: 'path', required: true }] }
    const op = { parameters: [{ name: 'page', in: 'query' }], responses: {} }
    expect(operationHasArgs(item, op, deps)).toBe(true)
  })

  it.concurrent('returns true for form body', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = {}
    const op = {
      requestBody: {
        content: { 'multipart/form-data': { schema: { type: 'object' } } },
      },
      responses: {},
    }
    expect(operationHasArgs(item, op, deps)).toBe(true)
  })

  it.concurrent('returns false for $ref requestBody with missing component', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = {}
    const op = {
      requestBody: { $ref: '#/components/requestBodies/NonExistent' },
      responses: {},
    }
    expect(operationHasArgs(item, op, deps)).toBe(false)
  })

  it.concurrent('returns true for $ref parameters resolved from components', () => {
    const deps = makeOperationDeps('client', {
      paths: {},
      components: {
        parameters: { pageParam: { name: 'page', in: 'query', schema: { type: 'integer' } } },
      },
    })
    const item = {}
    const op = {
      parameters: [{ $ref: '#/components/parameters/pageParam' }],
      responses: {},
    }
    expect(operationHasArgs(item, op, deps)).toBe(true)
  })

  it.concurrent('returns false when parameters array is empty', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const item = { parameters: [] }
    const op = { parameters: [], responses: {} }
    expect(operationHasArgs(item, op, deps)).toBe(false)
  })
})

/* ═══════════════════════════════════ Use Case: REST API CRUD ═══════════════════════════════════ */

describe('Use Case: REST API CRUD patterns', () => {
  it.concurrent('formats typical CRUD paths correctly', () => {
    // List endpoint
    expect(formatPath('/api/v1/users')).toStrictEqual({
      runtimePath: '.api.v1.users',
      typeofPrefix: '.api.v1.users',
      bracketSuffix: '',
      hasBracket: false,
    })

    // Single resource endpoint
    expect(formatPath('/api/v1/users/{id}')).toStrictEqual({
      runtimePath: ".api.v1.users[':id']",
      typeofPrefix: '.api.v1.users',
      bracketSuffix: "[':id']",
      hasBracket: true,
    })

    // Nested resource
    expect(formatPath('/api/v1/users/{userId}/posts/{postId}/comments')).toStrictEqual({
      runtimePath: ".api.v1.users[':userId'].posts[':postId'].comments",
      typeofPrefix: '.api.v1.users',
      bracketSuffix: "[':userId']['posts'][':postId']['comments']",
      hasBracket: true,
    })
  })

  it.concurrent('detects CRUD operations with bodies vs without', () => {
    const deps = makeOperationDeps('client', { paths: {} })

    // GET (no body) with path param → has args
    const getOp = { parameters: [{ name: 'id', in: 'path', required: true }], responses: {} }
    expect(operationHasArgs({ parameters: [] }, getOp, deps)).toBe(true)

    // POST with JSON body → has args
    const postOp = {
      requestBody: {
        content: { 'application/json': { schema: { type: 'object' } } },
      },
      responses: {},
    }
    expect(operationHasArgs({}, postOp, deps)).toBe(true)

    // DELETE with no params or body → no args
    const deleteOp = { responses: {} }
    expect(operationHasArgs({}, deleteOp, deps)).toBe(false)
  })
})

/* ═══════════════════════════════════ Use Case: File Upload API ═══════════════════════════════════ */

describe('Use Case: File upload with multipart form', () => {
  it.concurrent('detects form-data and url-encoded body types', () => {
    const deps = makeOperationDeps('client', { paths: {} })

    // multipart/form-data
    const multipartOp = {
      requestBody: {
        content: { 'multipart/form-data': { schema: { type: 'object' } } },
      },
      responses: {},
    }
    const multipartResult = deps.pickAllBodyInfo(multipartOp)
    expect(multipartResult).toStrictEqual({
      form: [{ contentType: 'multipart/form-data' }],
      json: [],
    })

    // application/x-www-form-urlencoded
    const urlencodedOp = {
      requestBody: {
        content: { 'application/x-www-form-urlencoded': { schema: { type: 'object' } } },
      },
      responses: {},
    }
    const urlencodedResult = deps.pickAllBodyInfo(urlencodedOp)
    expect(urlencodedResult).toStrictEqual({
      form: [{ contentType: 'application/x-www-form-urlencoded' }],
      json: [],
    })
  })

  it.concurrent('handles mixed content types', () => {
    const deps = makeOperationDeps('client', { paths: {} })
    const mixedOp = {
      requestBody: {
        content: {
          'application/json': { schema: { type: 'object' } },
          'multipart/form-data': { schema: { type: 'object' } },
        },
      },
      responses: {},
    }
    const result = deps.pickAllBodyInfo(mixedOp)
    expect(result).toStrictEqual({
      form: [{ contentType: 'multipart/form-data' }],
      json: [{ contentType: 'application/json' }],
    })
  })
})

/* ═══════════════════════════════════ Use Case: parsePathItem for OpenAPI spec ═══════════════════════════════════ */

describe('Use Case: OpenAPI path item parsing', () => {
  it.concurrent('parses a complete RESTful resource path item', () => {
    const rawItem = {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      get: { summary: 'Get resource', responses: { '200': {} } },
      put: { summary: 'Update resource', responses: { '200': {} } },
      delete: { summary: 'Delete resource', responses: { '204': {} } },
      // non-operation fields should be ignored
      summary: 'Resource operations',
      description: 'CRUD operations',
    }
    const result = parsePathItem(rawItem)

    expect(result.get).toStrictEqual({ summary: 'Get resource', responses: { '200': {} } })
    expect(result.put).toStrictEqual({ summary: 'Update resource', responses: { '200': {} } })
    expect(result.delete).toStrictEqual({ summary: 'Delete resource', responses: { '204': {} } })
    expect(result.post).toBeUndefined()
    expect(result.patch).toBeUndefined()
    expect(result.options).toBeUndefined()
    expect(result.head).toBeUndefined()
    expect(result.trace).toBeUndefined()
    expect(result.parameters).toStrictEqual([
      { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
    ])
  })

  it.concurrent('parses empty path item', () => {
    const result = parsePathItem({})
    expect(result).toStrictEqual({
      parameters: undefined,
      get: undefined,
      put: undefined,
      post: undefined,
      delete: undefined,
      options: undefined,
      head: undefined,
      patch: undefined,
      trace: undefined,
      query: undefined,
    })
  })

  it.concurrent('ignores invalid operation values', () => {
    const result = parsePathItem({
      get: 'not an operation',
      post: 42,
      put: null,
      delete: [],
    })
    expect(result.get).toBeUndefined()
    expect(result.post).toBeUndefined()
    expect(result.put).toBeUndefined()
    expect(result.delete).toBeUndefined()
  })
})

describe('makeOperationDeps pickAllBodyInfo $ref resolution', () => {
  it('falls back to application/json when a referenced requestBody has no content', () => {
    const deps = makeOperationDeps('client', {
      paths: {},
      components: { requestBodies: { Empty: { description: 'no content' } } },
    })
    expect(
      deps.pickAllBodyInfo({ requestBody: { $ref: '#/components/requestBodies/Empty' } }),
    ).toStrictEqual({ form: [], json: [{ contentType: 'application/json' }] })
  })
  it('returns undefined when the referenced requestBody is missing', () => {
    const deps = makeOperationDeps('client', {
      paths: {},
      components: { requestBodies: { Empty: { description: 'no content' } } },
    })
    expect(
      deps.pickAllBodyInfo({ requestBody: { $ref: '#/components/requestBodies/Nope' } }),
    ).toBeUndefined()
  })
})

describe('makeInferRequestType', () => {
  it.concurrent('generates type for simple path', () => {
    const result = makeInferRequestType(
      'api',
      {
        runtimePath: '.users',
        typeofPrefix: '',
        bracketSuffix: '',
        hasBracket: false,
      },
      'get',
    )
    expect(result).toBe('InferRequestType<typeof api.users.$get>')
  })

  it.concurrent('generates type for bracket path', () => {
    const result = makeInferRequestType(
      'api',
      {
        runtimePath: '',
        typeofPrefix: '.users',
        bracketSuffix: "[':id']",
        hasBracket: true,
      },
      'post',
    )
    expect(result).toBe("InferRequestType<typeof api.users[':id']['$post']>")
  })
})
