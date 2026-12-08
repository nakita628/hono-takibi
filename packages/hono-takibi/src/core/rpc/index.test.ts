import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { describe, expect, it } from 'vite-plus/test'

import { handlerGroupOf } from '../../helper/index.js'
import type { Grouping } from '../../helper/index.js'
import type { OpenAPI } from '../../openapi/index.js'
import { rpc } from './index.js'

// A grouping that looks at the tags: the first tag, or else the handler file of the path.
const byTag: Grouping = (route, tags) => tags?.[0]?.toLowerCase() ?? handlerGroupOf(route)

const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'HonoTakibi - test-only sample',
    version: 'v1',
    description:
      'A slightly more complex CRUD OpenAPI sample intended for Hono test code. Includes array enum roles.',
  },
  tags: [{ name: 'Hono' }, { name: 'HonoX' }, { name: 'ZodOpenAPIHono' }, { name: 'Users' }],
  paths: {
    '/hono': {
      get: {
        tags: ['Hono'],
        summary: 'Hono',
        description: 'Simple ping for Hono',
        operationId: 'getHono',
        responses: {
          '200': {
            description: 'OK',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { message: { type: 'string', example: 'Hono' } },
                  required: ['message'],
                  additionalProperties: false,
                },
              },
            },
          },
        },
      },
    },
    '/hono-x': {
      get: {
        tags: ['HonoX'],
        summary: 'HonoX',
        description: 'Simple ping for HonoX',
        operationId: 'getHonoX',
        responses: {
          '200': {
            description: 'OK',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { message: { type: 'string', example: 'HonoX' } },
                  required: ['message'],
                  additionalProperties: false,
                },
              },
            },
          },
        },
      },
    },
    '/zod-openapi-hono': {
      get: {
        tags: ['ZodOpenAPIHono'],
        summary: 'ZodOpenAPIHono',
        description: 'Simple ping for ZodOpenAPIHono',
        operationId: 'getZodOpenAPIHono',
        responses: {
          '200': {
            description: 'OK',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { message: { type: 'string', example: 'ZodOpenAPIHono' } },
                  required: ['message'],
                  additionalProperties: false,
                },
              },
            },
          },
        },
      },
    },

    /** -------------------- CRUD: Users -------------------- */
    '/users': {
      get: {
        tags: ['Users'],
        summary: 'List users',
        description: 'List users with pagination and optional role filter.',
        operationId: 'listUsers',
        parameters: [
          {
            name: 'limit',
            in: 'query',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 200, default: 20 },
            description: 'Items per page.',
          },
          {
            name: 'offset',
            in: 'query',
            required: false,
            schema: { type: 'integer', minimum: 0, default: 0 },
            description: 'Number of items to skip.',
          },
          {
            name: 'role',
            in: 'query',
            required: false,
            description: 'Filter by role (repeatable).',
            schema: { type: 'array', items: { $ref: '#/components/schemas/Role' } },
          },
          {
            name: 'q',
            in: 'query',
            required: false,
            schema: { type: 'string', minLength: 1 },
            description: 'Search term for displayName or affiliations.',
          },
        ],
        responses: {
          '200': {
            description: 'List retrieved.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    total: { type: 'integer', minimum: 0 },
                    items: { type: 'array', items: { $ref: '#/components/schemas/User' } },
                  },
                  required: ['total', 'items'],
                  additionalProperties: false,
                },
                examples: {
                  ok: {
                    value: {
                      total: 2,
                      items: [
                        {
                          id: '018f1a2b-3c4d-5e6f-8a90-b1c2d3e4f567',
                          displayName: 'Alice',
                          email: 'alice@example.com',
                          roles: ['speaker', 'attendee'],
                          createdAt: '2025-08-01T12:34:56Z',
                          updatedAt: '2025-08-01T12:34:56Z',
                        },
                        {
                          id: '018f1a2b-3c4d-5e6f-8a90-b1c2d3e4f568',
                          displayName: 'Bob',
                          email: 'bob@example.com',
                          roles: ['staff'],
                          createdAt: '2025-08-01T12:34:56Z',
                          updatedAt: '2025-08-01T12:34:56Z',
                        },
                      ],
                    },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Users'],
        summary: 'Create user',
        description: 'Create a new user.',
        operationId: 'createUser',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateUserInput' },
              examples: {
                create: {
                  value: {
                    displayName: 'Carol',
                    email: 'carol@example.com',
                    roles: ['attendee', 'ghost-wifi-fixer'],
                    isStudent: true,
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Created.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } },
          },
          '400': {
            description: 'Validation error.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          '409': {
            description: 'Conflict (e.g., duplicate email).',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },

    '/users/{id}': {
      get: {
        tags: ['Users'],
        summary: 'Get user',
        description: 'Retrieve a single user by ID.',
        operationId: 'getUser',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            description: 'User ID (UUID).',
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description: 'Retrieved.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } },
          },
          '404': {
            description: 'Not found.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
      put: {
        tags: ['Users'],
        summary: 'Replace user',
        description:
          'Full replace (PUT). All required fields must be present. Unspecified fields are treated as empty.',
        operationId: 'replaceUser',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ReplaceUserInput' },
              examples: {
                replace: {
                  value: {
                    displayName: 'Alice Updated',
                    email: 'alice.updated@example.com',
                    roles: ['speaker', 'mc'],
                    affiliations: ['Honoconf 2025'],
                    isStudent: false,
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Replaced.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } },
          },
          '400': {
            description: 'Validation error.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          '404': {
            description: 'Not found.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update user (partial)',
        description: 'Partial update (PATCH). Only provided fields will be updated.',
        operationId: 'updateUser',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateUserInput' },
              examples: {
                update: {
                  value: {
                    roles: ['speaker', 'attendee'],
                    pronouns: 'they/them',
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Updated.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } },
          },
          '400': {
            description: 'Validation error.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          '404': {
            description: 'Not found.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
      delete: {
        tags: ['Users'],
        summary: 'Delete user',
        description: 'Delete a user by ID.',
        operationId: 'deleteUser',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '204': { description: 'Deleted (No Content).' },
          '404': {
            description: 'Not found.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
  },

  components: {
    schemas: {
      Role: {
        type: 'string',
        enum: ['attendee', 'speaker', 'lt-speaker', 'staff', 'sponsor', 'mc', 'ghost-wifi-fixer'],
        description:
          "Event role. In code this corresponds to: roles?: ('attendee' | 'speaker' | 'lt-speaker' | 'staff' | 'sponsor' | 'mc' | 'ghost-wifi-fixer')[]",
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid', description: 'User ID' },
          displayName: { type: 'string', minLength: 1 },
          email: { type: 'string', format: 'email' },
          roles: { type: 'array', items: { $ref: '#/components/schemas/Role' } },
          isStudent: { type: 'boolean', description: 'Whether the user is a student' },
          pronouns: { type: 'string', description: 'e.g., he/him, she/her, they/them' },
          affiliations: { type: 'array', items: { type: 'string' } },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
        required: ['id', 'displayName', 'email', 'createdAt', 'updatedAt'],
        additionalProperties: false,
        example: {
          id: '018f1a2b-3c4d-5e6f-8a90-b1c2d3e4f567',
          displayName: 'Alice',
          email: 'alice@example.com',
          roles: ['speaker', 'attendee'],
          createdAt: '2025-08-01T12:34:56Z',
          updatedAt: '2025-08-01T12:34:56Z',
        },
      },
      CreateUserInput: {
        type: 'object',
        properties: {
          displayName: { type: 'string', minLength: 1 },
          email: { type: 'string', format: 'email' },
          roles: { type: 'array', items: { $ref: '#/components/schemas/Role' } },
          isStudent: { type: 'boolean' },
          pronouns: { type: 'string' },
          affiliations: { type: 'array', items: { type: 'string' } },
        },
        required: ['displayName', 'email'],
        additionalProperties: false,
      },
      ReplaceUserInput: {
        type: 'object',
        description: 'Full resource replacement (PUT). Required core fields must be present.',
        properties: {
          displayName: { type: 'string', minLength: 1 },
          email: { type: 'string', format: 'email' },
          roles: { type: 'array', items: { $ref: '#/components/schemas/Role' } },
          isStudent: { type: 'boolean' },
          pronouns: { type: 'string' },
          affiliations: { type: 'array', items: { type: 'string' } },
        },
        required: ['displayName', 'email'],
        additionalProperties: false,
      },
      UpdateUserInput: {
        type: 'object',
        description: 'Partial update (PATCH). All properties are optional.',
        properties: {
          displayName: { type: 'string', minLength: 1 },
          email: { type: 'string', format: 'email' },
          roles: { type: 'array', items: { $ref: '#/components/schemas/Role' } },
          isStudent: { type: 'boolean' },
          pronouns: { type: 'string' },
          affiliations: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: false,
      },
      Error: {
        type: 'object',
        properties: {
          message: { type: 'string' },
          code: { type: 'string', example: 'BAD_REQUEST' },
        },
        required: ['message'],
        additionalProperties: false,
      },
    },
  },
} as OpenAPI

describe('rpc', () => {
  it('should generate the correct import code', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-'))
    try {
      const input = path.join(dir, 'openapi.json') as
        | `${string}.yaml`
        | `${string}.json`
        | `${string}.tsp`
      const out = path.join(dir, 'index.ts')
      fs.writeFileSync(input, JSON.stringify(openapi), 'utf8')

      const result = await Effect.runPromise(
        Effect.provide(rpc(openapi, out, '../index.ts'), NodeFileSystem.layer),
      )

      const index = fs.readFileSync(out, 'utf8')
      const expected = `import type { InferRequestType, ClientRequestOptions } from 'hono/client'
import { client } from '../index.ts'

export async function getHono(options?: ClientRequestOptions) {
  return await client.hono.$get(undefined, options)
}

export async function getHonoX(options?: ClientRequestOptions) {
  return await client['hono-x'].$get(undefined, options)
}

export async function getZodOpenapiHono(options?: ClientRequestOptions) {
  return await client['zod-openapi-hono'].$get(undefined, options)
}

export async function getUsers(
  args: InferRequestType<typeof client.users.$get>,
  options?: ClientRequestOptions,
) {
  return await client.users.$get(args, options)
}

export async function postUsers(
  args: InferRequestType<typeof client.users.$post>,
  options?: ClientRequestOptions,
) {
  return await client.users.$post(args, options)
}

export async function getUsersId(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  options?: ClientRequestOptions,
) {
  return await client.users[':id'].$get(args, options)
}

export async function putUsersId(
  args: InferRequestType<(typeof client.users)[':id']['$put']>,
  options?: ClientRequestOptions,
) {
  return await client.users[':id'].$put(args, options)
}

export async function deleteUsersId(
  args: InferRequestType<(typeof client.users)[':id']['$delete']>,
  options?: ClientRequestOptions,
) {
  return await client.users[':id'].$delete(args, options)
}

export async function patchUsersId(
  args: InferRequestType<(typeof client.users)[':id']['$patch']>,
  options?: ClientRequestOptions,
) {
  return await client.users[':id'].$patch(args, options)
}
`

      expect(index).toStrictEqual(expected)
      expect(result).toBe(`Generated rpc code written to ${out}`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

/** Test OpenAPI spec focused on isOptional (required: true/false) */
const openapiIsOptional = {
  openapi: '3.1.0',
  info: {
    title: 'isOptional Test API',
    version: '1.0.0',
  },
  paths: {
    '/items': {
      get: {
        summary: 'List items with mixed required/optional params',
        operationId: 'listItems',
        parameters: [
          {
            name: 'page',
            in: 'query',
            required: true,
            schema: { type: 'integer' },
            description: 'Page number (required)',
          },
          {
            name: 'limit',
            in: 'query',
            required: false,
            schema: { type: 'integer' },
            description: 'Items per page (optional)',
          },
          {
            name: 'filter',
            in: 'query',
            // required not specified - should be treated as optional
            schema: { type: 'string' },
            description: 'Filter string (optional - required not specified)',
          },
          {
            name: 'X-Request-ID',
            in: 'header',
            required: true,
            schema: { type: 'string' },
            description: 'Request ID (required header)',
          },
          {
            name: 'X-Correlation-ID',
            in: 'header',
            required: false,
            schema: { type: 'string' },
            description: 'Correlation ID (optional header)',
          },
        ],
        responses: {
          '200': {
            description: 'OK',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    items: { type: 'array', items: { type: 'string' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/items/{id}': {
      get: {
        summary: 'Get item by ID',
        operationId: 'getItem',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'Item ID (path params are always required)',
          },
          {
            name: 'expand',
            in: 'query',
            required: false,
            schema: { type: 'boolean' },
            description: 'Expand nested resources (optional)',
          },
        ],
        responses: {
          '200': {
            description: 'OK',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/all-required': {
      post: {
        summary: 'All required params',
        operationId: 'allRequiredParams',
        parameters: [
          {
            name: 'tenant',
            in: 'query',
            required: true,
            schema: { type: 'string' },
          },
          {
            name: 'Authorization',
            in: 'header',
            required: true,
            schema: { type: 'string' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  value: { type: 'number' },
                },
                required: ['name', 'value'],
              },
            },
          },
        },
        responses: {
          '201': { description: 'Created' },
        },
      },
    },
    '/all-optional': {
      get: {
        summary: 'All optional params',
        operationId: 'allOptionalParams',
        parameters: [
          {
            name: 'search',
            in: 'query',
            required: false,
            schema: { type: 'string' },
          },
          {
            name: 'sort',
            in: 'query',
            // required not specified
            schema: { type: 'string' },
          },
          {
            name: 'X-Debug',
            in: 'header',
            required: false,
            schema: { type: 'boolean' },
          },
        ],
        responses: {
          '200': { description: 'OK' },
        },
      },
    },
  },
} as OpenAPI

describe('rpc (isOptional tests)', () => {
  it('should correctly handle required: true vs required: false for parameters', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-optional-'))
    try {
      const out = path.join(dir, 'index.ts')
      const result = await Effect.runPromise(
        Effect.provide(rpc(openapiIsOptional, out, '../client'), NodeFileSystem.layer),
      )

      const generated = fs.readFileSync(out, 'utf8')

      const expected = `import type { InferRequestType, ClientRequestOptions } from 'hono/client'
import { client } from '../client'

export async function getItems(
  args: InferRequestType<typeof client.items.$get>,
  options?: ClientRequestOptions,
) {
  return await client.items.$get(args, options)
}

export async function getItemsId(
  args: InferRequestType<(typeof client.items)[':id']['$get']>,
  options?: ClientRequestOptions,
) {
  return await client.items[':id'].$get(args, options)
}

export async function postAllRequired(
  args: InferRequestType<(typeof client)['all-required']['$post']>,
  options?: ClientRequestOptions,
) {
  return await client['all-required'].$post(args, options)
}

export async function getAllOptional(
  args: InferRequestType<(typeof client)['all-optional']['$get']>,
  options?: ClientRequestOptions,
) {
  return await client['all-optional'].$get(args, options)
}
`

      expect(generated).toBe(expected)
      expect(result).toBe(`Generated rpc code written to ${out}`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('should generate code with custom client name', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-client-'))
    try {
      const out = path.join(dir, 'index.ts')
      const simpleOpenAPI = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              summary: 'Get users',
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(rpc(simpleOpenAPI, out, '../api', 'authClient'), NodeFileSystem.layer),
      )

      const code = fs.readFileSync(out, 'utf8')
      expect(code).toBe(`import type { ClientRequestOptions } from 'hono/client'
import { authClient } from '../api'

export async function getUsers(options?: ClientRequestOptions) {
  return await authClient.users.$get(undefined, options)
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('rpc (parseResponse: true)', () => {
  it('should generate code with parseResponse wrapper', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-parseResponse-'))
    try {
      const out = path.join(dir, 'index.ts')
      const simpleOpenAPI = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/health': {
            get: {
              summary: 'Health check',
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(rpc(simpleOpenAPI, out, '../client', 'client', true), NodeFileSystem.layer),
      )

      const code = fs.readFileSync(out, 'utf8')
      expect(code).toBe(`import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export async function getHealth(options?: ClientRequestOptions) {
  return await parseResponse(client.health.$get(undefined, options))
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('should generate code with parseResponse for operations with args', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-parseResponse-args-'))
    try {
      const out = path.join(dir, 'index.ts')
      const openAPIWithArgs = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/users/{id}': {
            get: {
              summary: 'Get user by ID',
              parameters: [
                {
                  name: 'id',
                  in: 'path',
                  required: true,
                  schema: { type: 'string' },
                },
              ],
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(
          rpc(openAPIWithArgs, out, '../client', 'client', true),
          NodeFileSystem.layer,
        ),
      )

      const code = fs.readFileSync(out, 'utf8')
      expect(code).toBe(`import type { InferRequestType, ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export async function getUsersId(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  options?: ClientRequestOptions,
) {
  return await parseResponse(client.users[':id'].$get(args, options))
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('rpc (trailing slash)', () => {
  const trailingSlashOpenAPI = {
    openapi: '3.1.0',
    info: { title: 'Trailing Slash Test', version: '1.0.0' },
    paths: {
      '/api/reverseChiban/': {
        get: {
          summary: 'Reverse Chiban (trailing slash)',
          responses: { '200': { description: 'OK' } },
        },
      },
      '/api/reverseChiban': {
        get: {
          summary: 'Reverse Chiban (no trailing slash)',
          responses: { '200': { description: 'OK' } },
        },
      },
      '/posts/': {
        get: {
          summary: 'List posts (trailing slash)',
          parameters: [
            {
              name: 'limit',
              in: 'query',
              required: false,
              schema: { type: 'integer' },
            },
          ],
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  } as OpenAPI

  it('should generate .index accessor for trailing-slash paths', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-trailing-'))
    try {
      const out = path.join(dir, 'index.ts')
      const result = await Effect.runPromise(
        Effect.provide(rpc(trailingSlashOpenAPI, out, '../client'), NodeFileSystem.layer),
      )

      const code = fs.readFileSync(out, 'utf8')

      const expected = `import type { InferRequestType, ClientRequestOptions } from 'hono/client'
import { client } from '../client'

export async function getApiReverseChibanIndex(options?: ClientRequestOptions) {
  return await client.api.reverseChiban.index.$get(undefined, options)
}

export async function getApiReverseChiban(options?: ClientRequestOptions) {
  return await client.api.reverseChiban.$get(undefined, options)
}

export async function getPostsIndex(
  args: InferRequestType<typeof client.posts.index.$get>,
  options?: ClientRequestOptions,
) {
  return await client.posts.index.$get(args, options)
}
`

      expect(code).toBe(expected)
      expect(result).toBe(`Generated rpc code written to ${out}`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('rpc (docs: true)', () => {
  it('should generate JSDoc with summary and method/path', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-docs-summary-'))
    try {
      const out = path.join(dir, 'index.ts')
      const openAPI = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/health': {
            get: {
              summary: 'Health check',
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(
          rpc(openAPI, out, '../client', 'client', false, undefined, true),
          NodeFileSystem.layer,
        ),
      )

      const code = fs.readFileSync(out, 'utf8')
      expect(code).toBe(`import type { ClientRequestOptions } from 'hono/client'
import { client } from '../client'

/**
 * Health check
 *
 * GET /health
 */
export async function getHealth(options?: ClientRequestOptions) {
  return await client.health.$get(undefined, options)
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('should generate JSDoc with both summary and description', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-docs-both-'))
    try {
      const out = path.join(dir, 'index.ts')
      const openAPI = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              summary: 'List users',
              description: 'Returns paginated list.\nSupports filtering.',
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(
          rpc(openAPI, out, '../client', 'client', false, undefined, true),
          NodeFileSystem.layer,
        ),
      )

      const code = fs.readFileSync(out, 'utf8')
      expect(code).toBe(`import type { ClientRequestOptions } from 'hono/client'
import { client } from '../client'

/**
 * List users
 *
 * Returns paginated list.
 * Supports filtering.
 *
 * GET /users
 */
export async function getUsers(options?: ClientRequestOptions) {
  return await client.users.$get(undefined, options)
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('should generate JSDoc with description only', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-docs-desc-'))
    try {
      const out = path.join(dir, 'index.ts')
      const openAPI = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/ping': {
            get: {
              description: 'Pings the service.',
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(
          rpc(openAPI, out, '../client', 'client', false, undefined, true),
          NodeFileSystem.layer,
        ),
      )

      const code = fs.readFileSync(out, 'utf8')
      expect(code).toBe(`import type { ClientRequestOptions } from 'hono/client'
import { client } from '../client'

/**
 * Pings the service.
 *
 * GET /ping
 */
export async function getPing(options?: ClientRequestOptions) {
  return await client.ping.$get(undefined, options)
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('should not generate JSDoc when neither summary nor description exists', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-docs-none-'))
    try {
      const out = path.join(dir, 'index.ts')
      const openAPI = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/silent': {
            get: {
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(
          rpc(openAPI, out, '../client', 'client', false, undefined, true),
          NodeFileSystem.layer,
        ),
      )

      const code = fs.readFileSync(out, 'utf8')
      expect(code).toBe(`import type { ClientRequestOptions } from 'hono/client'
import { client } from '../client'

export async function getSilent(options?: ClientRequestOptions) {
  return await client.silent.$get(undefined, options)
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('should not generate JSDoc when docs is false (default)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-docs-false-'))
    try {
      const out = path.join(dir, 'index.ts')
      const openAPI = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/health': {
            get: {
              summary: 'Health check',
              description: 'Returns 200 if alive.',
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(rpc(openAPI, out, '../client', 'client'), NodeFileSystem.layer),
      )

      const code = fs.readFileSync(out, 'utf8')
      expect(code).toBe(`import type { ClientRequestOptions } from 'hono/client'
import { client } from '../client'

export async function getHealth(options?: ClientRequestOptions) {
  return await client.health.$get(undefined, options)
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('should generate JSDoc combined with parseResponse', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-docs-parseResponse-'))
    try {
      const out = path.join(dir, 'index.ts')
      const openAPI = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/users/{id}': {
            get: {
              summary: 'Get user by ID',
              description: 'Returns the user matching the given id.',
              parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(
          rpc(openAPI, out, '../client', 'client', true, undefined, true),
          NodeFileSystem.layer,
        ),
      )

      const code = fs.readFileSync(out, 'utf8')
      expect(code).toBe(`import type { InferRequestType, ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

/**
 * Get user by ID
 *
 * Returns the user matching the given id.
 *
 * GET /users/{id}
 */
export async function getUsersId(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  options?: ClientRequestOptions,
) {
  return await parseResponse(client.users[':id'].$get(args, options))
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('rpc (error behavior)', () => {
  it('should return error when paths is invalid', async () => {
    const invalidOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Test', version: '1.0.0' },
      paths: 'not-an-object',
    } as unknown as OpenAPI

    const result = await Effect.runPromise(
      Effect.flip(
        Effect.provide(
          rpc(invalidOpenAPI, '/tmp/should-not-exist.ts', '../client'),
          NodeFileSystem.layer,
        ),
      ),
    )
    expect(result.message).toBe('Invalid OpenAPI paths')
  })

  it('should return error when paths is missing', async () => {
    const noPathsOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Test', version: '1.0.0' },
    } as unknown as OpenAPI

    const result = await Effect.runPromise(
      Effect.flip(
        Effect.provide(
          rpc(noPathsOpenAPI, '/tmp/should-not-exist.ts', '../client'),
          NodeFileSystem.layer,
        ),
      ),
    )
    expect(result.message).toBe('Invalid OpenAPI paths')
  })
})

describe('rpc (the document as the bundler writes it)', () => {
  // #697: a parameter two operations load from one external file is kept on the first, and
  // the second points at it. The second takes `args` like the first.
  it('takes args for a parameter that is a $ref to the parameter of another operation', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-parameter-pointer-'))
    try {
      const out = path.join(dir, 'rpc.ts')
      const openAPI = {
        openapi: '3.0.3',
        info: { title: 'Shared external parameter', version: '1.0.0' },
        paths: {
          '/items': {
            get: {
              operationId: 'listItems',
              parameters: [
                { name: 'offset', in: 'query', required: false, schema: { type: 'number' } },
              ],
              responses: { '200': { description: 'ok' } },
            },
          },
          '/tasks': {
            get: {
              operationId: 'listTasks',
              parameters: [{ $ref: '#/paths/~1items/get/parameters/0' }],
              responses: { '200': { description: 'ok' } },
            },
          },
        },
      } as OpenAPI

      await Effect.runPromise(
        Effect.provide(rpc(openAPI, out, '../client', 'client', true), NodeFileSystem.layer),
      )

      expect(fs.readFileSync(out, 'utf8'))
        .toBe(`import type { InferRequestType, ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export async function getItems(
  args: InferRequestType<typeof client.items.$get>,
  options?: ClientRequestOptions,
) {
  return await parseResponse(client.items.$get(args, options))
}

export async function getTasks(
  args: InferRequestType<typeof client.tasks.$get>,
  options?: ClientRequestOptions,
) {
  return await parseResponse(client.tasks.$get(args, options))
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  // #698: a Specification Extension of the Paths Object is not a path, and may be a string.
  it('skips a string-valued x- extension under paths', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-paths-extension-'))
    try {
      const out = path.join(dir, 'rpc.ts')
      const openAPI = {
        openapi: '3.0.2',
        info: { title: 'Example', version: '1.0.0' },
        paths: {
          'x-codegen-contextRoot': '/apis/registry/v2',
          '/widgets': {
            get: { operationId: 'listWidgets', responses: { '200': { description: 'ok' } } },
          },
        },
      } as unknown as OpenAPI

      await Effect.runPromise(
        Effect.provide(rpc(openAPI, out, '../client', 'client'), NodeFileSystem.layer),
      )

      expect(fs.readFileSync(out, 'utf8'))
        .toBe(`import type { ClientRequestOptions } from 'hono/client'
import { client } from '../client'

export async function getWidgets(options?: ClientRequestOptions) {
  return await client.widgets.$get(undefined, options)
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('rpc (query method)', () => {
  it('wraps an OpenAPI 3.2 QUERY operation as client.x.$query', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-rpc-query-method-'))
    try {
      const out = path.join(dir, 'rpc.ts')
      const openAPI = {
        openapi: '3.2.0',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              summary: 'List users',
              responses: { '200': { description: 'OK' } },
            },
            query: {
              summary: 'Search users',
              description: 'A safe read whose parameters travel in the body.',
              'x-pagination': true,
              requestBody: {
                required: true,
                content: { 'application/json': { schema: { type: 'object' } } },
              },
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI
      await Effect.runPromise(Effect.provide(rpc(openAPI, out, './client'), NodeFileSystem.layer))
      expect(fs.readFileSync(out, 'utf8'))
        .toBe(`import type { InferRequestType, ClientRequestOptions } from 'hono/client'
import { client } from './client'

export async function getUsers(options?: ClientRequestOptions) {
  return await client.users.$get(undefined, options)
}

export async function queryUsers(
  args: InferRequestType<typeof client.users.$query>,
  options?: ClientRequestOptions,
) {
  return await client.users.$query(args, options)
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('rpc (the root path)', () => {
  // DELETE / is named after the bare method, a word of the language; it is written $delete, as the client calls it.
  // DELETE / はメソッド名そのままの名前になり、それは言語の予約語である。クライアントの呼び方と同じ $delete で書かれる。
  it('names DELETE / $delete, not the reserved word delete', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rpc-root-'))
    const out = path.join(dir, 'rpc.ts')
    try {
      const spec = {
        openapi: '3.1.0',
        info: { title: 't', version: '1' },
        paths: {
          '/': {
            get: { responses: { '200': { description: 'OK' } } },
            delete: { responses: { '204': { description: 'ok' } } },
          },
        },
      } as OpenAPI
      await Effect.runPromise(
        Effect.provide(
          rpc(spec, out, './client', 'client', false, '/', false),
          NodeFileSystem.layer,
        ),
      )
      expect(fs.readFileSync(out, 'utf8'))
        .toBe(`import type { ClientRequestOptions } from 'hono/client'
import { client } from './client'

export async function get(options?: ClientRequestOptions) {
  return await client.index.$get(undefined, options)
}

export async function $delete(options?: ClientRequestOptions) {
  return await client.index.$delete(undefined, options)
}
`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('rpc (groups of a split application)', () => {
  const ok = { '200': { description: 'OK' } }
  const spec = {
    openapi: '3.1.0',
    info: { title: 'Library', version: '1.0.0' },
    paths: {
      '/': { get: { responses: ok } },
      '/books': { get: { tags: ['Library'], responses: ok }, post: { responses: ok } },
      '/books/{id}': { get: { responses: ok } },
      '/v2-public/ping': { get: { responses: ok } },
      '/api/status': { get: { responses: ok } },
    },
  } as OpenAPI
  const grouped = {
    openapi: '3.1.0',
    info: { title: 'Library', version: '1.0.0' },
    paths: { '/books': { get: { responses: ok } }, '/items': { get: { responses: ok } } },
  } as OpenAPI

  // The __root is the group __root, called through __rootClient; /api/status is the group api, called through apiClient. Under the base path the __root is the client itself.
  // ルートパスは __root グループで、__rootClient を通して呼び出される。/api/status は api グループで、apiClient を通して呼び出される。ベースパスの下では、ルートパスはクライアントそのものである。
  it('calls each operation through the client of its group', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rpc-groups-'))
    const out = path.join(dir, 'rpc.ts')
    await Effect.runPromise(
      Effect.provide(
        rpc(spec, out, './client', 'client', false, '/api', false, (route) =>
          handlerGroupOf(route),
        ),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(out, 'utf8'))
      .toBe(`import type { ClientRequestOptions } from 'hono/client'
import { __rootClient, booksClient, v2PublicClient, apiClient } from './client'

export async function get(options?: ClientRequestOptions) {
  return await __rootClient.$get(undefined, options)
}

export async function getBooks(options?: ClientRequestOptions) {
  return await booksClient.books.$get(undefined, options)
}

export async function postBooks(options?: ClientRequestOptions) {
  return await booksClient.books.$post(undefined, options)
}

export async function getBooksId(options?: ClientRequestOptions) {
  return await booksClient.books[':id'].$get(undefined, options)
}

export async function getV2PublicPing(options?: ClientRequestOptions) {
  return await v2PublicClient['v2-public'].ping.$get(undefined, options)
}

export async function getApiStatus(options?: ClientRequestOptions) {
  return await apiClient.api.status.$get(undefined, options)
}
`)
  })

  // GET /books is tagged Library and is called through libraryClient.
  // GET /books には Library タグが付いており、libraryClient を通して呼び出される。
  it('groups by the first tag where the grouping looks at tags', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rpc-groups-'))
    const out = path.join(dir, 'rpc.ts')
    await Effect.runPromise(
      Effect.provide(
        rpc(spec, out, './client', 'client', false, '/api', false, byTag),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(out, 'utf8'))
      .toBe(`import type { ClientRequestOptions } from 'hono/client'
import { __rootClient, libraryClient, booksClient, v2PublicClient, apiClient } from './client'

export async function get(options?: ClientRequestOptions) {
  return await __rootClient.$get(undefined, options)
}

export async function getBooks(options?: ClientRequestOptions) {
  return await libraryClient.books.$get(undefined, options)
}

export async function postBooks(options?: ClientRequestOptions) {
  return await booksClient.books.$post(undefined, options)
}

export async function getBooksId(options?: ClientRequestOptions) {
  return await booksClient.books[':id'].$get(undefined, options)
}

export async function getV2PublicPing(options?: ClientRequestOptions) {
  return await v2PublicClient['v2-public'].ping.$get(undefined, options)
}

export async function getApiStatus(options?: ClientRequestOptions) {
  return await apiClient.api.status.$get(undefined, options)
}
`)
  })

  // An import that nothing uses would be an error in a strict project.
  // どこからも使われない import は、厳格な設定のプロジェクトではエラーになる。
  it('does not import client when every operation belongs to a group', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rpc-groups-'))
    const out = path.join(dir, 'rpc.ts')
    await Effect.runPromise(
      Effect.provide(
        rpc(grouped, out, './client', 'client', false, '/', false, (route) =>
          handlerGroupOf(route),
        ),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(out, 'utf8'))
      .toBe(`import type { ClientRequestOptions } from 'hono/client'
import { booksClient, itemsClient } from './client'

export async function getBooks(options?: ClientRequestOptions) {
  return await booksClient.books.$get(undefined, options)
}

export async function getItems(options?: ClientRequestOptions) {
  return await itemsClient.items.$get(undefined, options)
}
`)
  })
})
