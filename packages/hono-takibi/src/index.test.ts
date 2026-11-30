import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

// The help text both --help and -h print.
const HELP = `DESCRIPTION
  Hono Takibi is a code generator from OpenAPI to @hono/zod-openapi

USAGE
  hono-takibi [flags] [<input>]

ARGUMENTS
  input input.{yaml,yml,json,tsp} OpenAPI (.yaml, .yml, .json) or TypeSpec (.tsp) document to generate from (optional)

FLAGS
  --output, -o output.ts    TypeScript file the generated routes are written to
  --config, -c file         Config file to run (default: ./hono-takibi.config.ts)
  --watch, -w               Rerun the config on every change to its documents or itself

GLOBAL FLAGS
  --help, -h                                                          Show help information
  --version, -v                                                       Show version information
  --wizard                                                            Start wizard mode for a command
  --completions <bash|zsh|fish|powershell|sh|pwsh>                    Print shell completion script (choices: bash, zsh, fish, powershell, sh, pwsh)
  --log-level <all|trace|debug|info|warn|warning|error|fatal|none>    Sets the minimum log level (choices: all, trace, debug, info, warn, warning, error, fatal, none)

EXAMPLES
  # Generate a single routes file
  hono-takibi openapi.yaml -o src/routes.ts

  # Run every generator declared in ./hono-takibi.config.ts
  hono-takibi

  # Run a config file from another location
  hono-takibi --config config/api.config.ts

  # Rerun on every change to the input documents or the config
  hono-takibi --watch
`

describe('CLI and config options test with string matching', { timeout: 30_000 }, () => {
  beforeEach(() => {
    fs.rmSync('tmp-cli-test', { recursive: true, force: true })
    fs.mkdirSync('tmp-cli-test', { recursive: true })
  })

  afterEach(() => {
    fs.rmSync('tmp-cli-test', { recursive: true, force: true })
  })

  it('--help returns help text', () => {
    const result = execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')} --help`, {
      encoding: 'utf8',
    })
    expect(result).toBe(HELP)
  })

  it('-h returns help text', () => {
    const result = execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')} -h`, {
      encoding: 'utf8',
    })
    expect(result).toBe(HELP)
  })

  it('config exportSchemas exports schema with export keyword', () => {
    const schemaOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Schema API', version: '1.0.0' },
      paths: {
        '/items': {
          get: {
            operationId: 'getItems',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/Item' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Item: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
            },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/schema.json', JSON.stringify(schemaOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'schema.json', output: 'output.ts', exportSchemas: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const ItemSchema = z
  .object({ id: z.int().exactOptional() })
  .openapi({ required: [] })
  .openapi('Item')

export const getItemsRoute = createRoute({
  method: 'get',
  path: '/items',
  operationId: 'getItems',
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: ItemSchema } } },
  },
})
`)
  })

  it('config exportSchemasTypes exports schema type', () => {
    const schemaOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Schema API', version: '1.0.0' },
      paths: {
        '/items': {
          get: {
            operationId: 'getItems',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/Item' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Item: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
            },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/schema.json', JSON.stringify(schemaOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'schema.json', output: 'output.ts', exportSchemasTypes: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

const ItemSchema = z
  .object({ id: z.int().exactOptional() })
  .openapi({ required: [] })
  .openapi('Item')

export type Item = z.infer<typeof ItemSchema>

export const getItemsRoute = createRoute({
  method: 'get',
  path: '/items',
  operationId: 'getItems',
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: ItemSchema } } },
  },
})
`)
  })

  it('config exportParameters exports parameters with export keyword', () => {
    const paramOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Param API', version: '1.0.0' },
      paths: {
        '/items/{id}': {
          get: {
            operationId: 'getItem',
            parameters: [{ $ref: '#/components/parameters/ItemId' }],
            responses: { 200: { description: 'Success' } },
          },
        },
      },
      components: {
        parameters: {
          ItemId: {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/param.json', JSON.stringify(paramOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'param.json', output: 'output.ts', exportParameters: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const ItemIdParamsSchema = z
  .string()
  .openapi({ param: { name: 'id', in: 'path', required: true, schema: { type: 'string' } } })

export const getItemsIdRoute = createRoute({
  method: 'get',
  path: '/items/{id}',
  operationId: 'getItem',
  request: { params: z.object({ id: ItemIdParamsSchema }) },
  responses: { 200: { description: 'Success' } },
})
`)
  })

  it('config exportParametersTypes exports parameter types', () => {
    const paramOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Param API', version: '1.0.0' },
      paths: {
        '/items/{id}': {
          get: {
            operationId: 'getItem',
            parameters: [{ $ref: '#/components/parameters/ItemId' }],
            responses: { 200: { description: 'Success' } },
          },
        },
      },
      components: {
        parameters: {
          ItemId: {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/param.json', JSON.stringify(paramOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'param.json', output: 'output.ts', exportParametersTypes: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

const ItemIdParamsSchema = z
  .string()
  .openapi({ param: { name: 'id', in: 'path', required: true, schema: { type: 'string' } } })

export type ItemIdParams = z.infer<typeof ItemIdParamsSchema>

export const getItemsIdRoute = createRoute({
  method: 'get',
  path: '/items/{id}',
  operationId: 'getItem',
  request: { params: z.object({ id: ItemIdParamsSchema }) },
  responses: { 200: { description: 'Success' } },
})
`)
  })

  it('config exportSecuritySchemes exports security schemes with export keyword', () => {
    const securityOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Security API', version: '1.0.0' },
      paths: {
        '/secure': {
          get: {
            operationId: 'getSecure',
            security: [{ BearerAuth: [] }],
            responses: { 200: { description: 'Success' } },
          },
        },
      },
      components: {
        securitySchemes: {
          BearerAuth: {
            type: 'http',
            scheme: 'bearer',
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/security.json', JSON.stringify(securityOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'security.json', output: 'output.ts', exportSecuritySchemes: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const BearerAuthSecurityScheme = { type: 'http', scheme: 'bearer' }

export const getSecureRoute = createRoute({
  method: 'get',
  path: '/secure',
  operationId: 'getSecure',
  responses: { 200: { description: 'Success' } },
  security: [{ BearerAuth: [] }],
})
`)
  })

  it('config exportRequestBodies exports request bodies with export keyword', () => {
    const requestBodyOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'RequestBody API', version: '1.0.0' },
      paths: {
        '/users': {
          post: {
            operationId: 'createUser',
            requestBody: { $ref: '#/components/requestBodies/UserBody' },
            responses: { 201: { description: 'Created' } },
          },
        },
      },
      components: {
        requestBodies: {
          UserBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object', properties: { name: { type: 'string' } } },
              },
            },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/requestbody.json', JSON.stringify(requestBodyOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'requestbody.json', output: 'output.ts', exportRequestBodies: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const UserBodyRequestBody = {
  content: {
    'application/json': {
      schema: z.object({ name: z.string().exactOptional() }).openapi({ required: [] }),
    },
  },
  required: true,
}

export const postUsersRoute = createRoute({
  method: 'post',
  path: '/users',
  operationId: 'createUser',
  request: { body: UserBodyRequestBody },
  responses: { 201: { description: 'Created' } },
})
`)
  })

  it('config exportResponses exports responses with export keyword', () => {
    const responseOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Response API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: { 200: { $ref: '#/components/responses/UserListResponse' } },
          },
        },
      },
      components: {
        responses: {
          UserListResponse: {
            description: 'List of users',
            content: {
              'application/json': {
                schema: { type: 'array', items: { type: 'object' } },
              },
            },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/response.json', JSON.stringify(responseOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'response.json', output: 'output.ts', exportResponses: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const UserListResponseResponse = {
  description: 'List of users',
  content: { 'application/json': { schema: z.array(z.looseObject({})) } },
}

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: { 200: UserListResponseResponse },
})
`)
  })

  it('config exportHeaders exports headers with export keyword', () => {
    const headerOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Header API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: {
              200: {
                description: 'Success',
                headers: { 'X-Rate-Limit': { $ref: '#/components/headers/RateLimit' } },
              },
            },
          },
        },
      },
      components: {
        headers: {
          RateLimit: {
            description: 'Rate limit',
            schema: { type: 'integer' },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/header.json', JSON.stringify(headerOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'header.json', output: 'output.ts', exportHeaders: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const RateLimitHeaderSchema = z
  .int()
  .exactOptional()
  .openapi({ description: 'Rate limit', param: { required: false } })

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: {
    200: { description: 'Success', headers: z.object({ 'X-Rate-Limit': RateLimitHeaderSchema }) },
  },
})
`)
  })

  it('config exportHeadersTypes exports header types', () => {
    const headerOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Header API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: {
              200: {
                description: 'Success',
                headers: { 'X-Rate-Limit': { $ref: '#/components/headers/RateLimit' } },
              },
            },
          },
        },
      },
      components: {
        headers: {
          RateLimit: {
            description: 'Rate limit',
            schema: { type: 'integer' },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/header.json', JSON.stringify(headerOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'header.json', output: 'output.ts', exportHeadersTypes: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

const RateLimitHeaderSchema = z
  .int()
  .exactOptional()
  .openapi({ description: 'Rate limit', param: { required: false } })

export type RateLimitHeader = z.infer<typeof RateLimitHeaderSchema>

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: {
    200: { description: 'Success', headers: z.object({ 'X-Rate-Limit': RateLimitHeaderSchema }) },
  },
})
`)
  })

  it('config exportExamples exports examples with export keyword', () => {
    const exampleOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Example API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': {
                    schema: { type: 'object' },
                    examples: { UserExample: { $ref: '#/components/examples/UserExample' } },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        examples: {
          UserExample: {
            summary: 'User example',
            value: { id: 1, name: 'John' },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/example.json', JSON.stringify(exampleOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'example.json', output: 'output.ts', exportExamples: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const UserExampleExample = { summary: 'User example', value: { id: 1, name: 'John' } }

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: {
    200: {
      description: 'Success',
      content: {
        'application/json': {
          schema: z.looseObject({}),
          examples: { UserExample: UserExampleExample },
        },
      },
    },
  },
})
`)
  })

  it('config exportLinks exports links with export keyword', () => {
    const linkOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Link API', version: '1.0.0' },
      paths: {
        '/users/{id}': {
          get: {
            operationId: 'getUser',
            parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
            responses: {
              200: {
                description: 'Success',
                links: { GetUserPosts: { $ref: '#/components/links/GetUserPosts' } },
              },
            },
          },
        },
      },
      components: {
        links: {
          GetUserPosts: {
            operationId: 'getUserPosts',
            parameters: { userId: '$response.body#/id' },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/link.json', JSON.stringify(linkOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'link.json', output: 'output.ts', exportLinks: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const GetUserPostsLink = {
  operationId: 'getUserPosts',
  parameters: { userId: '$response.body#/id' },
}

export const getUsersIdRoute = createRoute({
  method: 'get',
  path: '/users/{id}',
  operationId: 'getUser',
  request: {
    params: z.object({
      id: z
        .string()
        .openapi({ param: { name: 'id', in: 'path', required: true, schema: { type: 'string' } } }),
    }),
  },
  responses: { 200: { description: 'Success', links: { GetUserPosts: GetUserPostsLink } } },
})
`)
  })

  it('config exportCallbacks exports callbacks with export keyword', () => {
    const callbackOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Callback API', version: '1.0.0' },
      paths: {
        '/subscribe': {
          post: {
            operationId: 'subscribe',
            requestBody: {
              content: {
                'application/json': {
                  schema: { type: 'object', properties: { callbackUrl: { type: 'string' } } },
                },
              },
            },
            responses: { 201: { description: 'Subscribed' } },
            callbacks: { onEvent: { $ref: '#/components/callbacks/OnEvent' } },
          },
        },
      },
      components: {
        callbacks: {
          OnEvent: {
            '{$request.body#/callbackUrl}': {
              post: {
                requestBody: {
                  content: { 'application/json': { schema: { type: 'object' } } },
                },
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/callback.json', JSON.stringify(callbackOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'callback.json', output: 'output.ts', exportCallbacks: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const OnEventCallback = {
  '{$request.body#/callbackUrl}': {
    post: {
      requestBody: { content: { 'application/json': { schema: z.looseObject({}) } } },
      responses: { 200: { description: 'OK' } },
    },
  },
}

export const postSubscribeRoute = createRoute({
  method: 'post',
  path: '/subscribe',
  operationId: 'subscribe',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({ callbackUrl: z.string().exactOptional() }).openapi({ required: [] }),
        },
      },
    },
  },
  responses: { 201: { description: 'Subscribed' } },
  callbacks: { onEvent: OnEventCallback },
})
`)
  })

  it('config all export options enabled', () => {
    const allOptionsOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'All Options API', version: '1.0.0' },
      paths: {
        '/items/{id}': {
          get: {
            operationId: 'getItem',
            security: [{ BearerAuth: [] }],
            parameters: [{ $ref: '#/components/parameters/ItemId' }],
            responses: { 200: { $ref: '#/components/responses/ItemResponse' } },
          },
          post: {
            operationId: 'createItem',
            requestBody: { $ref: '#/components/requestBodies/ItemBody' },
            responses: { 201: { description: 'Created' } },
            callbacks: { onCreated: { $ref: '#/components/callbacks/OnCreated' } },
          },
        },
      },
      components: {
        schemas: {
          Item: {
            type: 'object',
            properties: { id: { type: 'integer' }, name: { type: 'string' } },
          },
        },
        parameters: {
          ItemId: { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        },
        securitySchemes: {
          BearerAuth: { type: 'http', scheme: 'bearer' },
        },
        requestBodies: {
          ItemBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Item' } } },
          },
        },
        responses: {
          ItemResponse: {
            description: 'Item response',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Item' } } },
            headers: { 'X-Rate-Limit': { $ref: '#/components/headers/RateLimit' } },
            links: { GetRelated: { $ref: '#/components/links/GetRelated' } },
          },
        },
        headers: {
          RateLimit: { description: 'Rate limit', schema: { type: 'integer' } },
        },
        examples: {
          ItemExample: { summary: 'Item example', value: { id: 1, name: 'Test' } },
        },
        links: {
          GetRelated: { operationId: 'getRelated', parameters: { id: '$response.body#/id' } },
        },
        callbacks: {
          OnCreated: {
            '{$request.body#/callbackUrl}': {
              post: { responses: { 200: { description: 'OK' } } },
            },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/all-options.json', JSON.stringify(allOptionsOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'all-options.json', output: 'output.ts', exportSchemas: true, exportSchemasTypes: true, exportParameters: true, exportParametersTypes: true, exportSecuritySchemes: true, exportRequestBodies: true, exportResponses: true, exportHeaders: true, exportHeadersTypes: true, exportExamples: true, exportLinks: true, exportCallbacks: true }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    const result = fs.readFileSync('tmp-cli-test/output.ts', { encoding: 'utf8' })
    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const ItemSchema = z
  .object({ id: z.int().exactOptional(), name: z.string().exactOptional() })
  .openapi({ required: [] })
  .openapi('Item')

export type Item = z.infer<typeof ItemSchema>

export const RateLimitHeaderSchema = z
  .int()
  .exactOptional()
  .openapi({ description: 'Rate limit', param: { required: false } })

export const GetRelatedLink = {
  operationId: 'getRelated',
  parameters: { id: '$response.body#/id' },
}

export const ItemResponseResponse = {
  description: 'Item response',
  content: { 'application/json': { schema: ItemSchema } },
  headers: z.object({ 'X-Rate-Limit': RateLimitHeaderSchema }),
  links: { GetRelated: GetRelatedLink },
}

export const ItemIdParamsSchema = z
  .string()
  .openapi({ param: { name: 'id', in: 'path', required: true, schema: { type: 'string' } } })

export type ItemIdParams = z.infer<typeof ItemIdParamsSchema>

export const ItemExampleExample = { summary: 'Item example', value: { id: 1, name: 'Test' } }

export const ItemBodyRequestBody = {
  content: { 'application/json': { schema: ItemSchema } },
  required: true,
}

export type RateLimitHeader = z.infer<typeof RateLimitHeaderSchema>

export const BearerAuthSecurityScheme = { type: 'http', scheme: 'bearer' }

export const OnCreatedCallback = {
  '{$request.body#/callbackUrl}': { post: { responses: { 200: { description: 'OK' } } } },
}

export const getItemsIdRoute = createRoute({
  method: 'get',
  path: '/items/{id}',
  operationId: 'getItem',
  request: { params: z.object({ id: ItemIdParamsSchema }) },
  responses: { 200: ItemResponseResponse },
  security: [{ BearerAuth: [] }],
})

export const postItemsIdRoute = createRoute({
  method: 'post',
  path: '/items/{id}',
  operationId: 'createItem',
  request: {
    params: z.object({
      id: z
        .string()
        .openapi({ param: { name: 'id', in: 'path', required: true, schema: { type: 'string' } } }),
    }),
    body: ItemBodyRequestBody,
  },
  responses: { 201: { description: 'Created' } },
  callbacks: { onCreated: OnCreatedCallback },
})
`)
  })

  // #508, #683: a path template parameter the document does not declare is declared where
  // the document is read, so the routes declare it and the rpc client passes it.
  it('declares the path parameters a template names in the routes and the rpc client', () => {
    const undeclaredOpenAPI = {
      openapi: '3.1.0',
      info: { title: 'undeclared-path-param-repro', version: '1.0.0' },
      paths: {
        '/users/{id}': { get: { responses: { 200: { description: 'ok' } } } },
        '/users/{user_id}/messages/{message_id}': {
          get: {
            parameters: [
              { name: 'user_id', in: 'path', required: true, schema: { type: 'string' } },
            ],
            responses: { 200: { description: 'ok' } },
          },
        },
      },
    }
    fs.writeFileSync('tmp-cli-test/undeclared.json', JSON.stringify(undeclaredOpenAPI))
    fs.writeFileSync(
      'tmp-cli-test/hono-takibi.config.ts',
      `export default { input: 'undeclared.json', output: 'src/routes.ts', template: {}, client: { output: 'src/client.ts', baseUrl: '/' }, rpc: { output: 'src/rpc.ts', parseResponse: true } }`,
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve('tmp-cli-test'),
    })
    expect(fs.readFileSync('tmp-cli-test/src/routes.ts', { encoding: 'utf8' }))
      .toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const getUsersIdRoute = createRoute({
  method: 'get',
  path: '/users/{id}',
  request: {
    params: z.object({
      id: z
        .string()
        .openapi({ param: { name: 'id', in: 'path', required: true, schema: { type: 'string' } } }),
    }),
  },
  responses: { 200: { description: 'ok' } },
})

export const getUsersUserIdMessagesMessageIdRoute = createRoute({
  method: 'get',
  path: '/users/{user_id}/messages/{message_id}',
  request: {
    params: z.object({
      user_id: z
        .string()
        .openapi({
          param: { name: 'user_id', in: 'path', required: true, schema: { type: 'string' } },
        }),
      message_id: z
        .string()
        .openapi({
          param: { name: 'message_id', in: 'path', required: true, schema: { type: 'string' } },
        }),
    }),
  },
  responses: { 200: { description: 'ok' } },
})
`)
    expect(fs.readFileSync('tmp-cli-test/src/rpc.ts', { encoding: 'utf8' }))
      .toBe(`import type { InferRequestType, ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from './client'

export async function getUsersId(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  options?: ClientRequestOptions,
) {
  return await parseResponse(client.users[':id'].$get(args, options))
}

export async function getUsersUserIdMessagesMessageId(
  args: InferRequestType<(typeof client.users)[':user_id']['messages'][':message_id']['$get']>,
  options?: ClientRequestOptions,
) {
  return await parseResponse(client.users[':user_id'].messages[':message_id'].$get(args, options))
}
`)
  })

  it('error on missing input file', () => {
    expect(() => {
      execSync(
        `node ${path.resolve(import.meta.dirname, '../dist/cli.js')} tmp-cli-test/nonexistent.json -o tmp-cli-test/output.ts`,
        { encoding: 'utf8' },
      )
      // `<input>` may be a URL, so it is not checked on disk up front: a missing
      // document is reported when it is opened, as it is for a config's input.
    }).toThrow(/Error opening file .*nonexistent\.json: ENOENT/u)
  })

  it('error on missing output option', () => {
    const simpleOpenAPI = {
      openapi: '3.0.3',
      info: { title: 'Simple API', version: '1.0.0' },
      paths: {},
    }
    fs.writeFileSync('tmp-cli-test/simple.json', JSON.stringify(simpleOpenAPI))
    expect(() => {
      execSync(
        `node ${path.resolve(import.meta.dirname, '../dist/cli.js')} tmp-cli-test/simple.json`,
        {
          encoding: 'utf8',
        },
      )
    }).toThrow(/<input> requires -o <output\.ts>/u)
  })
})

describe('config template mode tests', { timeout: 30_000 }, () => {
  const testDir = 'tmp-template-test'

  beforeEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
    fs.mkdirSync(testDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  it('generates app file and handler stubs with config template', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Template API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/User' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          User: {
            type: 'object',
            properties: { id: { type: 'string' } },
            required: ['id'],
          },
        },
      },
    }

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(
      path.join(testDir, 'hono-takibi.config.ts'),
      `export default { input: 'openapi.json', output: 'src/routes.ts', template: {} }`,
    )

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    // Verify routes file
    const routesFile = fs.readFileSync(path.join(testDir, 'src/routes.ts'), 'utf8')
    expect(routesFile).toBe(`import { createRoute, z } from '@hono/zod-openapi'

const UserSchema = z
  .object({ id: z.string() })
  .openapi({ required: ['id'] })
  .openapi('User')

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: UserSchema } } },
  },
})
`)

    // Verify app file (index.ts)
    const appFile = fs.readFileSync(path.join(testDir, 'src/index.ts'), 'utf8')
    expect(appFile).toBe(`import { OpenAPIHono } from '@hono/zod-openapi'
import { usersHandler } from './handlers'

const app = new OpenAPIHono()

export const api = app.route('/', usersHandler)

export default app
`)

    // Verify handler file
    const handlerFile = fs.readFileSync(path.join(testDir, 'src/handlers/users.ts'), 'utf8')
    expect(handlerFile).toBe(`import { OpenAPIHono } from '@hono/zod-openapi'
import { getUsersRoute } from '../routes'

const app = new OpenAPIHono()

export const usersHandler = app.openapi(getUsersRoute, (c) => {})
`)

    // Verify handler index file
    const handlerIndexFile = fs.readFileSync(path.join(testDir, 'src/handlers/index.ts'), 'utf8')
    expect(handlerIndexFile).toBe(`export * from './users'
`)
  })

  it('generates handlers for multiple routes on same path', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Multi API', version: '1.0.0' },
      paths: {
        '/products': {
          get: {
            operationId: 'getProducts',
            responses: { 200: { description: 'Success' } },
          },
          post: {
            operationId: 'createProduct',
            responses: { 201: { description: 'Created' } },
          },
        },
      },
    }

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(
      path.join(testDir, 'hono-takibi.config.ts'),
      `export default { input: 'openapi.json', output: 'src/routes.ts', template: {} }`,
    )

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const handlerFile = fs.readFileSync(path.join(testDir, 'src/handlers/products.ts'), 'utf8')
    expect(handlerFile).toBe(`import { OpenAPIHono } from '@hono/zod-openapi'
import { getProductsRoute, postProductsRoute } from '../routes'

const app = new OpenAPIHono()

export const productsHandler = app
  .openapi(getProductsRoute, (c) => {})
  .openapi(postProductsRoute, (c) => {})
`)
  })
})

describe('hono-takibi.config.ts split generation tests', { timeout: 30_000 }, () => {
  const testDir = 'tmp-config-test'

  beforeEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
    fs.mkdirSync(testDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  it('generates split schemas with correct import paths', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/User' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          User: {
            type: 'object',
            properties: { id: { type: 'string' }, name: { type: 'string' } },
            required: ['id'],
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '@/',
  routes: { output: 'src/routes', split: true },
  components: {
    schemas: { output: 'src/schemas', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    // Verify schemas split output
    const schemasIndex = fs.readFileSync(path.join(testDir, 'src/schemas/index.ts'), 'utf8')
    expect(schemasIndex).toBe(`export * from './user'\n`)

    const userSchema = fs.readFileSync(path.join(testDir, 'src/schemas/user.ts'), 'utf8')
    expect(userSchema).toBe(`import { z } from '@hono/zod-openapi'

export const UserSchema = z
  .object({ id: z.string(), name: z.string().exactOptional() })
  .openapi({ required: ['id'] })
  .openapi('User')
`)

    // Verify routes split output with correct import path
    const routesIndex = fs.readFileSync(path.join(testDir, 'src/routes/index.ts'), 'utf8')
    expect(routesIndex).toBe(`export * from './getUsers'\n`)

    const getUsersRoute = fs.readFileSync(path.join(testDir, 'src/routes/getUsers.ts'), 'utf8')
    expect(getUsersRoute).toBe(`import { createRoute } from '@hono/zod-openapi'
import { UserSchema } from '@/schemas'

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: UserSchema } } },
  },
})
`)
  })

  it('generates split routes and schemas with exportTypes', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/items': {
          get: {
            operationId: 'getItems',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/Item' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Item: {
            type: 'object',
            properties: { id: { type: 'integer' } },
            required: ['id'],
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  components: {
    schemas: { output: 'src/schemas', split: true, exportTypes: true },
  },
  routes: { output: 'src/routes', split: true },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    // Verify schemas with exportTypes
    const itemSchema = fs.readFileSync(path.join(testDir, 'src/schemas/item.ts'), 'utf8')
    expect(itemSchema).toBe(`import { z } from '@hono/zod-openapi'

export const ItemSchema = z
  .object({ id: z.int() })
  .openapi({ required: ['id'] })
  .openapi('Item')

export type Item = z.infer<typeof ItemSchema>
`)
  })

  it('generates single file output (non-split mode)', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/test': {
          get: {
            operationId: 'getTest',
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  output: 'src/routes.ts',
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const routesFile = fs.readFileSync(path.join(testDir, 'src/routes.ts'), 'utf8')
    expect(routesFile).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const getTestRoute = createRoute({
  method: 'get',
  path: '/test',
  operationId: 'getTest',
  responses: { 200: { description: 'OK' } },
})
`)
  })

  it('generates split schemas with relative import path', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/posts': {
          get: {
            operationId: 'getPosts',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/Post' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Post: {
            type: 'object',
            properties: { id: { type: 'string' }, title: { type: 'string' } },
            required: ['id', 'title'],
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  routes: { output: 'src/routes', split: true },
  components: {
    schemas: { output: 'src/schemas', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const getPostsRoute = fs.readFileSync(path.join(testDir, 'src/routes/getPosts.ts'), 'utf8')
    expect(getPostsRoute).toBe(`import { createRoute } from '@hono/zod-openapi'
import { PostSchema } from '../schemas'

export const getPostsRoute = createRoute({
  method: 'get',
  path: '/posts',
  operationId: 'getPosts',
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: PostSchema } } },
  },
})
`)
  })

  it('generates split schemas with tilde path alias', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/comments': {
          get: {
            operationId: 'getComments',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/Comment' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Comment: {
            type: 'object',
            properties: { id: { type: 'integer' }, text: { type: 'string' } },
            required: ['id'],
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '~/',
  routes: { output: 'src/routes', split: true },
  components: {
    schemas: { output: 'src/schemas', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const getCommentsRoute = fs.readFileSync(
      path.join(testDir, 'src/routes/getComments.ts'),
      'utf8',
    )
    expect(getCommentsRoute).toBe(`import { createRoute } from '@hono/zod-openapi'
import { CommentSchema } from '~/schemas'

export const getCommentsRoute = createRoute({
  method: 'get',
  path: '/comments',
  operationId: 'getComments',
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: CommentSchema } } },
  },
})
`)
  })

  it('generates split schemas with monorepo scoped package import', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/products': {
          get: {
            operationId: 'getProducts',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/Product' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Product: {
            type: 'object',
            properties: { id: { type: 'string' }, price: { type: 'number' } },
            required: ['id', 'price'],
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  routes: { output: 'src/routes', split: true },
  components: {
    schemas: { output: 'src/schemas', split: true, package: '@myorg/schemas' },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    // `src/schemas` is a package of its own, so the routes import it by name.
    fs.mkdirSync(path.join(testDir, 'src/schemas'), { recursive: true })
    fs.writeFileSync(path.join(testDir, 'src/schemas/package.json'), '{ "name": "@myorg/schemas" }')
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const getProductsRoute = fs.readFileSync(
      path.join(testDir, 'src/routes/getProducts.ts'),
      'utf8',
    )
    expect(getProductsRoute).toBe(`import { createRoute } from '@hono/zod-openapi'
import { ProductSchema } from '@myorg/schemas'

export const getProductsRoute = createRoute({
  method: 'get',
  path: '/products',
  operationId: 'getProducts',
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: ProductSchema } } },
  },
})
`)
  })

  it('generates split parameters with path alias', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/items/{itemId}': {
          get: {
            operationId: 'getItem',
            parameters: [{ $ref: '#/components/parameters/ItemId' }],
            responses: { 200: { description: 'Success' } },
          },
        },
      },
      components: {
        parameters: {
          ItemId: {
            name: 'itemId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '@/',
  routes: { output: 'src/routes', split: true },
  components: {
    parameters: { output: 'src/parameters', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const parametersIndex = fs.readFileSync(path.join(testDir, 'src/parameters/index.ts'), 'utf8')
    expect(parametersIndex).toBe(`export * from './itemId'\n`)

    const getItemRoute = fs.readFileSync(path.join(testDir, 'src/routes/getItemsItemId.ts'), 'utf8')
    expect(getItemRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { ItemIdParamsSchema } from '@/parameters'

export const getItemsItemIdRoute = createRoute({
  method: 'get',
  path: '/items/{itemId}',
  operationId: 'getItem',
  request: { params: z.object({ itemId: ItemIdParamsSchema }) },
  responses: { 200: { description: 'Success' } },
})
`)
  })

  it('generates split responses with relative path', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/orders': {
          get: {
            operationId: 'getOrders',
            responses: { 200: { $ref: '#/components/responses/OrderList' } },
          },
        },
      },
      components: {
        responses: {
          OrderList: {
            description: 'List of orders',
            content: {
              'application/json': {
                schema: { type: 'array', items: { type: 'object' } },
              },
            },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  routes: { output: 'src/api/routes', split: true },
  components: {
    responses: { output: 'src/api/responses', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const responsesIndex = fs.readFileSync(path.join(testDir, 'src/api/responses/index.ts'), 'utf8')
    expect(responsesIndex).toBe(`export * from './orderList'\n`)

    const getOrdersRoute = fs.readFileSync(
      path.join(testDir, 'src/api/routes/getOrders.ts'),
      'utf8',
    )
    expect(getOrdersRoute).toBe(`import { createRoute } from '@hono/zod-openapi'
import { OrderListResponse } from '../responses'

export const getOrdersRoute = createRoute({
  method: 'get',
  path: '/orders',
  operationId: 'getOrders',
  responses: { 200: OrderListResponse },
})
`)
  })

  it('generates split headers with path alias', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: {
              200: {
                description: 'Success',
                headers: { 'X-Rate-Limit': { $ref: '#/components/headers/RateLimit' } },
              },
            },
          },
        },
      },
      components: {
        headers: {
          RateLimit: {
            description: 'Rate limit',
            schema: { type: 'integer' },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '@/',
  routes: { output: 'src/routes', split: true },
  components: {
    headers: { output: 'src/headers', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const headersIndex = fs.readFileSync(path.join(testDir, 'src/headers/index.ts'), 'utf8')
    expect(headersIndex).toBe(`export * from './rateLimit'\n`)

    const rateLimitHeader = fs.readFileSync(path.join(testDir, 'src/headers/rateLimit.ts'), 'utf8')
    expect(rateLimitHeader).toBe(`import { z } from '@hono/zod-openapi'

export const RateLimitHeaderSchema = z
  .int()
  .exactOptional()
  .openapi({ description: 'Rate limit', param: { required: false } })
`)

    const getUsersRoute = fs.readFileSync(path.join(testDir, 'src/routes/getUsers.ts'), 'utf8')
    expect(getUsersRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { RateLimitHeaderSchema } from '@/headers'

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: {
    200: { description: 'Success', headers: z.object({ 'X-Rate-Limit': RateLimitHeaderSchema }) },
  },
})
`)
  })

  it('generates split securitySchemes with relative path', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/secure': {
          get: {
            operationId: 'getSecure',
            security: [{ BearerAuth: [] }],
            responses: { 200: { description: 'Success' } },
          },
        },
      },
      components: {
        securitySchemes: {
          BearerAuth: {
            type: 'http',
            scheme: 'bearer',
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  routes: { output: 'src/routes', split: true },
  components: {
    securitySchemes: { output: 'src/security', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const securityIndex = fs.readFileSync(path.join(testDir, 'src/security/index.ts'), 'utf8')
    expect(securityIndex).toBe(`export * from './bearerAuth'\n`)

    const bearerAuthFile = fs.readFileSync(path.join(testDir, 'src/security/bearerAuth.ts'), 'utf8')
    expect(bearerAuthFile)
      .toBe(`export const BearerAuthSecurityScheme = { type: 'http', scheme: 'bearer' }
`)

    const getSecureRoute = fs.readFileSync(path.join(testDir, 'src/routes/getSecure.ts'), 'utf8')
    expect(getSecureRoute).toBe(`import { createRoute } from '@hono/zod-openapi'

export const getSecureRoute = createRoute({
  method: 'get',
  path: '/secure',
  operationId: 'getSecure',
  responses: { 200: { description: 'Success' } },
  security: [{ BearerAuth: [] }],
})
`)
  })

  it('generates split requestBodies with monorepo import', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/users': {
          post: {
            operationId: 'createUser',
            requestBody: { $ref: '#/components/requestBodies/UserBody' },
            responses: { 201: { description: 'Created' } },
          },
        },
      },
      components: {
        requestBodies: {
          UserBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object', properties: { name: { type: 'string' } } },
              },
            },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  routes: { output: 'src/routes', split: true },
  components: {
    requestBodies: { output: 'src/bodies', split: true, package: '@myorg/request-bodies' },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    // `src/bodies` is a package of its own, so the routes import it by name.
    fs.mkdirSync(path.join(testDir, 'src/bodies'), { recursive: true })
    fs.writeFileSync(
      path.join(testDir, 'src/bodies/package.json'),
      '{ "name": "@myorg/request-bodies" }',
    )
    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const bodiesIndex = fs.readFileSync(path.join(testDir, 'src/bodies/index.ts'), 'utf8')
    expect(bodiesIndex).toBe(`export * from './userBody'\n`)

    const userBodyFile = fs.readFileSync(path.join(testDir, 'src/bodies/userBody.ts'), 'utf8')
    expect(userBodyFile).toBe(`import { z } from '@hono/zod-openapi'

export const UserBodyRequestBody = {
  content: {
    'application/json': {
      schema: z.object({ name: z.string().exactOptional() }).openapi({ required: [] }),
    },
  },
  required: true,
}
`)

    const postUsersRoute = fs.readFileSync(path.join(testDir, 'src/routes/postUsers.ts'), 'utf8')
    expect(postUsersRoute).toBe(`import { createRoute } from '@hono/zod-openapi'
import { UserBodyRequestBody } from '@myorg/request-bodies'

export const postUsersRoute = createRoute({
  method: 'post',
  path: '/users',
  operationId: 'createUser',
  request: { body: UserBodyRequestBody },
  responses: { 201: { description: 'Created' } },
})
`)
  })

  it('generates split examples with tilde path alias', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': {
                    schema: { type: 'object' },
                    examples: { UserExample: { $ref: '#/components/examples/UserExample' } },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        examples: {
          UserExample: {
            summary: 'User example',
            value: { id: 1, name: 'John' },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '~/',
  routes: { output: 'src/routes', split: true },
  components: {
    examples: { output: 'src/examples', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const examplesIndex = fs.readFileSync(path.join(testDir, 'src/examples/index.ts'), 'utf8')
    expect(examplesIndex).toBe(`export * from './userExample'\n`)

    const userExampleFile = fs.readFileSync(
      path.join(testDir, 'src/examples/userExample.ts'),
      'utf8',
    )
    expect(userExampleFile)
      .toBe(`export const UserExampleExample = { summary: 'User example', value: { id: 1, name: 'John' } }
`)

    const getUsersRoute = fs.readFileSync(path.join(testDir, 'src/routes/getUsers.ts'), 'utf8')
    // Only `UserExampleExample` is a real identifier; the `UserExample` token
    // appearing as an object key originates from the quoted JSON-stringified
    // map key and must NOT be treated as an importable identifier.
    expect(getUsersRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { UserExampleExample } from '~/examples'

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: {
    200: {
      description: 'Success',
      content: {
        'application/json': {
          schema: z.looseObject({}),
          examples: { UserExample: UserExampleExample },
        },
      },
    },
  },
})
`)
  })

  it('generates split examples with cross-references', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': {
                    schema: { type: 'object' },
                    examples: {
                      ChainedUser: { $ref: '#/components/examples/ChainedUser' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        examples: {
          BaseUser: {
            summary: 'Base user',
            value: { id: 1, name: 'Base' },
          },
          AliasUser: {
            $ref: '#/components/examples/BaseUser',
          },
          ChainedUser: {
            $ref: '#/components/examples/AliasUser',
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '@/',
  routes: { output: 'src/routes', split: true },
  components: {
    examples: { output: 'src/examples', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    // Check index.ts exports all examples
    const examplesIndex = fs.readFileSync(path.join(testDir, 'src/examples/index.ts'), 'utf8')
    expect(examplesIndex).toBe(`export * from './aliasUser'
export * from './baseUser'
export * from './chainedUser'
`)

    // Check BaseUser is exported as object (no import)
    const baseUserFile = fs.readFileSync(path.join(testDir, 'src/examples/baseUser.ts'), 'utf8')
    expect(baseUserFile)
      .toBe(`export const BaseUserExample = { summary: 'Base user', value: { id: 1, name: 'Base' } }
`)
    // Check AliasUser imports and references BaseUser
    const aliasUserFile = fs.readFileSync(path.join(testDir, 'src/examples/aliasUser.ts'), 'utf8')
    expect(aliasUserFile).toBe(`import { BaseUserExample } from './baseUser'

export const AliasUserExample = BaseUserExample
`)

    // Check ChainedUser imports and references BaseUser
    // (SwaggerParser.bundle resolves $ref chains to final target)
    const chainedUserFile = fs.readFileSync(
      path.join(testDir, 'src/examples/chainedUser.ts'),
      'utf8',
    )
    expect(chainedUserFile).toBe(`import { BaseUserExample } from './baseUser'

export const ChainedUserExample = BaseUserExample
`)

    // Check route imports the resolved BaseUser from examples
    // (SwaggerParser.bundle resolves all $ref chains to final target)
    const getUsersRoute = fs.readFileSync(path.join(testDir, 'src/routes/getUsers.ts'), 'utf8')
    expect(getUsersRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { BaseUserExample } from '@/examples'

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: {
    200: {
      description: 'Success',
      content: {
        'application/json': {
          schema: z.looseObject({}),
          examples: { ChainedUser: BaseUserExample },
        },
      },
    },
  },
})
`)
  })

  it('generates split examples with $ref and sibling properties (OpenAPI 3.1+)', () => {
    // Note: SwaggerParser.bundle() resolves $ref, so sibling properties are lost
    // in the bundled output. The sibling properties feature is tested in exports.ts unit tests.
    // This test verifies that $ref resolution works correctly in split mode.
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': {
                    schema: { type: 'object' },
                    examples: {
                      ExtendedUser: { $ref: '#/components/examples/ExtendedUser' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        examples: {
          BaseUser: {
            summary: 'Base user example',
            value: { id: 1, name: 'Base' },
          },
          ExtendedUser: {
            $ref: '#/components/examples/BaseUser',
            summary: 'Extended user with custom summary',
            description: 'This example extends BaseUser with additional metadata',
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '@/',
  routes: { output: 'src/routes', split: true },
  components: {
    examples: { output: 'src/examples', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    // Check index.ts exports all examples
    const examplesIndex = fs.readFileSync(path.join(testDir, 'src/examples/index.ts'), 'utf8')
    expect(examplesIndex).toBe(`export * from './baseUser'
export * from './extendedUser'
`)

    // Check BaseUser is exported with its own properties
    const baseUserFile = fs.readFileSync(path.join(testDir, 'src/examples/baseUser.ts'), 'utf8')
    expect(baseUserFile).toBe(
      `export const BaseUserExample = { summary: 'Base user example', value: { id: 1, name: 'Base' } }
`,
    )

    // SwaggerParser.bundle() resolves $ref, so ExtendedUser becomes a simple reference
    // (sibling properties are lost in bundle process)
    const extendedUserFile = fs.readFileSync(
      path.join(testDir, 'src/examples/extendedUser.ts'),
      'utf8',
    )
    expect(extendedUserFile).toBe(`import { BaseUserExample } from './baseUser'

export const ExtendedUserExample = BaseUserExample
`)

    // Check route imports the resolved example
    // SwaggerParser.bundle() resolves $ref chains, so route uses ExtendedUserExample
    const getUsersRoute = fs.readFileSync(path.join(testDir, 'src/routes/getUsers.ts'), 'utf8')
    expect(getUsersRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { ExtendedUserExample } from '@/examples'

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  operationId: 'getUsers',
  responses: {
    200: {
      description: 'Success',
      content: {
        'application/json': {
          schema: z.looseObject({}),
          examples: { ExtendedUser: ExtendedUserExample },
        },
      },
    },
  },
})
`)
  })

  it('generates split examples with Unicode characters', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/messages': {
          get: {
            operationId: 'getMessages',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': {
                    schema: { type: 'object' },
                    examples: {
                      JapaneseMessage: { $ref: '#/components/examples/JapaneseMessage' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        examples: {
          JapaneseMessage: {
            summary: 'Japanese message',
            value: {
              text: 'こんにちは世界 🌍',
              emoji: '🔥💯✨',
            },
          },
          AliasJapanese: {
            $ref: '#/components/examples/JapaneseMessage',
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '@/',
  routes: { output: 'src/routes', split: true },
  components: {
    examples: { output: 'src/examples', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    // Check index.ts exports all examples
    const examplesIndex = fs.readFileSync(path.join(testDir, 'src/examples/index.ts'), 'utf8')
    expect(examplesIndex).toBe(`export * from './aliasJapanese'
export * from './japaneseMessage'
`)

    // Check JapaneseMessage is exported with Unicode content
    const japaneseFile = fs.readFileSync(
      path.join(testDir, 'src/examples/japaneseMessage.ts'),
      'utf8',
    )
    expect(japaneseFile).toBe(`export const JapaneseMessageExample = {
  summary: 'Japanese message',
  value: { text: 'こんにちは世界 🌍', emoji: '🔥💯✨' },
}
`)

    // Check AliasJapanese imports and references JapaneseMessage
    const aliasFile = fs.readFileSync(path.join(testDir, 'src/examples/aliasJapanese.ts'), 'utf8')
    expect(aliasFile).toBe(`import { JapaneseMessageExample } from './japaneseMessage'

export const AliasJapaneseExample = JapaneseMessageExample
`)

    // Check route imports the resolved JapaneseMessage
    const getMessagesRoute = fs.readFileSync(
      path.join(testDir, 'src/routes/getMessages.ts'),
      'utf8',
    )
    expect(getMessagesRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { JapaneseMessageExample } from '@/examples'

export const getMessagesRoute = createRoute({
  method: 'get',
  path: '/messages',
  operationId: 'getMessages',
  responses: {
    200: {
      description: 'Success',
      content: {
        'application/json': {
          schema: z.looseObject({}),
          examples: { JapaneseMessage: JapaneseMessageExample },
        },
      },
    },
  },
})
`)
  })

  it('generates split links with path alias', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/users/{id}': {
          get: {
            operationId: 'getUser',
            parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
            responses: {
              200: {
                description: 'Success',
                links: { GetUserPosts: { $ref: '#/components/links/GetUserPosts' } },
              },
            },
          },
        },
      },
      components: {
        links: {
          GetUserPosts: {
            operationId: 'getUserPosts',
            parameters: { userId: '$response.body#/id' },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '@/',
  routes: { output: 'src/routes', split: true },
  components: {
    links: { output: 'src/links', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const linksIndex = fs.readFileSync(path.join(testDir, 'src/links/index.ts'), 'utf8')
    expect(linksIndex).toBe(`export * from './getUserPosts'\n`)

    const getUserPostsFile = fs.readFileSync(
      path.join(testDir, 'src/links/getUserPosts.ts'),
      'utf8',
    )
    expect(getUserPostsFile).toBe(`export const GetUserPostsLink = {
  operationId: 'getUserPosts',
  parameters: { userId: '$response.body#/id' },
}
`)

    const getUserRoute = fs.readFileSync(path.join(testDir, 'src/routes/getUsersId.ts'), 'utf8')
    expect(getUserRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { GetUserPostsLink } from '@/links'

export const getUsersIdRoute = createRoute({
  method: 'get',
  path: '/users/{id}',
  operationId: 'getUser',
  request: {
    params: z.object({
      id: z
        .string()
        .openapi({ param: { name: 'id', in: 'path', required: true, schema: { type: 'string' } } }),
    }),
  },
  responses: { 200: { description: 'Success', links: { GetUserPosts: GetUserPostsLink } } },
})
`)
  })

  it('generates split callbacks with relative path', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/subscribe': {
          post: {
            operationId: 'subscribe',
            requestBody: {
              content: {
                'application/json': {
                  schema: { type: 'object', properties: { callbackUrl: { type: 'string' } } },
                },
              },
            },
            responses: { 201: { description: 'Subscribed' } },
            callbacks: { onEvent: { $ref: '#/components/callbacks/OnEvent' } },
          },
        },
      },
      components: {
        callbacks: {
          OnEvent: {
            '{$request.body#/callbackUrl}': {
              post: {
                requestBody: {
                  content: { 'application/json': { schema: { type: 'object' } } },
                },
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  routes: { output: 'src/routes', split: true },
  components: {
    callbacks: { output: 'src/callbacks', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const callbacksIndex = fs.readFileSync(path.join(testDir, 'src/callbacks/index.ts'), 'utf8')
    expect(callbacksIndex).toBe(`export * from './onEvent'\n`)

    const onEventFile = fs.readFileSync(path.join(testDir, 'src/callbacks/onEvent.ts'), 'utf8')
    expect(onEventFile).toBe(`import { z } from '@hono/zod-openapi'

export const OnEventCallback = {
  '{$request.body#/callbackUrl}': {
    post: {
      requestBody: { content: { 'application/json': { schema: z.looseObject({}) } } },
      responses: { 200: { description: 'OK' } },
    },
  },
}
`)

    const postSubscribeRoute = fs.readFileSync(
      path.join(testDir, 'src/routes/postSubscribe.ts'),
      'utf8',
    )
    expect(postSubscribeRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { OnEventCallback } from '../callbacks'

export const postSubscribeRoute = createRoute({
  method: 'post',
  path: '/subscribe',
  operationId: 'subscribe',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({ callbackUrl: z.string().exactOptional() }).openapi({ required: [] }),
        },
      },
    },
  },
  responses: { 201: { description: 'Subscribed' } },
  callbacks: { onEvent: OnEventCallback },
})
`)
  })

  it('generates split callbacks with $ref schemas resolved to Zod', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/subscribe': {
          post: {
            operationId: 'subscribe',
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { callbackUrl: { type: 'string' } },
                    required: ['callbackUrl'],
                  },
                },
              },
            },
            responses: {
              201: {
                description: 'Subscribed',
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/Subscription' },
                  },
                },
              },
            },
            callbacks: { onEvent: { $ref: '#/components/callbacks/OnEvent' } },
          },
        },
      },
      components: {
        schemas: {
          EventPayload: {
            type: 'object',
            properties: {
              eventType: { type: 'string' },
              timestamp: { type: 'string' },
            },
            required: ['eventType', 'timestamp'],
          },
          Subscription: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              callbackUrl: { type: 'string' },
            },
            required: ['id', 'callbackUrl'],
          },
        },
        callbacks: {
          OnEvent: {
            '{$request.body#/callbackUrl}': {
              post: {
                requestBody: {
                  content: {
                    'application/json': {
                      schema: { $ref: '#/components/schemas/EventPayload' },
                    },
                  },
                },
                responses: {
                  200: {
                    description: 'OK',
                    content: {
                      'application/json': {
                        schema: { $ref: '#/components/schemas/EventPayload' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  routes: { output: 'src/routes', split: true },
  components: {
    schemas: { output: 'src/schemas', split: true },
    callbacks: { output: 'src/callbacks', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const onEventFile = fs.readFileSync(path.join(testDir, 'src/callbacks/onEvent.ts'), 'utf8')
    expect(onEventFile).toBe(`import { EventPayloadSchema } from '../schemas'

export const OnEventCallback = {
  '{$request.body#/callbackUrl}': {
    post: {
      requestBody: { content: { 'application/json': { schema: EventPayloadSchema } } },
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: EventPayloadSchema } } },
      },
    },
  },
}
`)

    const postSubscribeRoute = fs.readFileSync(
      path.join(testDir, 'src/routes/postSubscribe.ts'),
      'utf8',
    )
    expect(postSubscribeRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { SubscriptionSchema } from '../schemas'
import { OnEventCallback } from '../callbacks'

export const postSubscribeRoute = createRoute({
  method: 'post',
  path: '/subscribe',
  operationId: 'subscribe',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({ callbackUrl: z.string() }).openapi({ required: ['callbackUrl'] }),
        },
      },
    },
  },
  responses: {
    201: {
      description: 'Subscribed',
      content: { 'application/json': { schema: SubscriptionSchema } },
    },
  },
  callbacks: { onEvent: OnEventCallback },
})
`)
  })

  it('verifies no unnecessary imports in generated files', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/simple': {
          get: {
            operationId: 'getSimple',
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  routes: { output: 'src/routes', split: true },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const getSimpleRoute = fs.readFileSync(path.join(testDir, 'src/routes/getSimple.ts'), 'utf8')
    expect(getSimpleRoute).toBe(`import { createRoute } from '@hono/zod-openapi'

export const getSimpleRoute = createRoute({
  method: 'get',
  path: '/simple',
  operationId: 'getSimple',
  responses: { 200: { description: 'OK' } },
})
`)
  })

  it('verifies import order in generated files', () => {
    const openAPI = {
      openapi: '3.0.3',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/mixed': {
          post: {
            operationId: 'createMixed',
            parameters: [{ $ref: '#/components/parameters/MixedParam' }],
            requestBody: {
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/MixedSchema' } },
              },
            },
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/MixedSchema' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          MixedSchema: {
            type: 'object',
            properties: { id: { type: 'string' } },
            required: ['id'],
          },
        },
        parameters: {
          MixedParam: {
            name: 'mixedParam',
            in: 'query',
            schema: { type: 'string' },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '@/',
  routes: { output: 'src/routes', split: true },
  components: {
    schemas: { output: 'src/schemas', split: true },
    parameters: { output: 'src/parameters', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const postMixedRoute = fs.readFileSync(path.join(testDir, 'src/routes/postMixed.ts'), 'utf8')

    expect(postMixedRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { MixedSchemaSchema } from '@/schemas'
import { MixedParamParamsSchema } from '@/parameters'

export const postMixedRoute = createRoute({
  method: 'post',
  path: '/mixed',
  operationId: 'createMixed',
  request: {
    query: z.object({ mixedParam: MixedParamParamsSchema }),
    body: { content: { 'application/json': { schema: MixedSchemaSchema } } },
  },
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: MixedSchemaSchema } } },
  },
})
`)

    const lines = postMixedRoute.split('\n')
    const importLines = lines.filter((line) => line.startsWith('import'))

    expect(importLines[0]).toBe("import { createRoute, z } from '@hono/zod-openapi'")
    expect(importLines[1]).toBe("import { MixedSchemaSchema } from '@/schemas'")
    expect(importLines[2]).toBe("import { MixedParamParamsSchema } from '@/parameters'")
  })

  it('handles external file references ($ref to yaml files)', () => {
    // Create main OpenAPI file with external $ref
    const mainYaml = `openapi: 3.1.0
info:
  title: External Ref Example
  version: 1.0.0
paths:
  /users:
    $ref: './users.path.yaml'
`
    // Create external path file
    const usersPathYaml = `get:
  operationId: listUsers
  summary: List users
  responses:
    '200':
      description: OK
      content:
        application/json:
          schema:
            type: array
            items:
              type: object
              required:
                - id
                - name
              properties:
                id:
                  type: string
                  format: uuid
                name:
                  type: string
post:
  operationId: createUser
  summary: Create user
  requestBody:
    content:
      application/json:
        schema:
          type: object
          required:
            - name
          properties:
            name:
              type: string
  responses:
    '201':
      description: Created
`
    fs.writeFileSync(path.join(testDir, 'openapi.yaml'), mainYaml)
    fs.writeFileSync(path.join(testDir, 'users.path.yaml'), usersPathYaml)

    const config = `export default {
  input: 'openapi.yaml',
  routes: { output: 'src/routes', split: true },
}
`
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const getUsersRoute = fs.readFileSync(path.join(testDir, 'src/routes/getUsers.ts'), 'utf8')
    const postUsersRoute = fs.readFileSync(path.join(testDir, 'src/routes/postUsers.ts'), 'utf8')

    expect(getUsersRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  summary: 'List users',
  operationId: 'listUsers',
  responses: {
    200: {
      description: 'OK',
      content: {
        'application/json': {
          schema: z.array(
            z.object({ id: z.uuid(), name: z.string() }).openapi({ required: ['id', 'name'] }),
          ),
        },
      },
    },
  },
})
`)

    expect(postUsersRoute).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const postUsersRoute = createRoute({
  method: 'post',
  path: '/users',
  summary: 'Create user',
  operationId: 'createUser',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({ name: z.string() }).openapi({ required: ['name'] }),
        },
      },
    },
  },
  responses: { 201: { description: 'Created' } },
})
`)
  })

  it('generates webhooks from OpenAPI 3.1 webhooks section', () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Webhook API', version: '1.0.0' },
      paths: {
        '/orders': {
          get: {
            operationId: 'getOrders',
            responses: {
              200: { description: 'OK' },
            },
          },
        },
      },
      webhooks: {
        orderStatusChanged: {
          post: {
            operationId: 'onOrderStatusChanged',
            summary: 'Order status changed',
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      orderId: { type: 'string' },
                      status: { type: 'string' },
                    },
                    required: ['orderId', 'status'],
                  },
                },
              },
            },
            responses: {
              200: { description: 'Webhook received' },
            },
          },
        },
        paymentReceived: {
          post: {
            operationId: 'onPaymentReceived',
            responses: {
              200: { description: 'OK' },
            },
          },
        },
      },
    }

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI, null, 2))

    execSync(
      `node ${path.resolve(import.meta.dirname, '../dist/cli.js')} openapi.json -o routes.ts`,
      {
        cwd: path.resolve(testDir),
      },
    )

    const result = fs.readFileSync(path.join(testDir, 'routes.ts'), 'utf8')

    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const getOrdersRoute = createRoute({
  method: 'get',
  path: '/orders',
  operationId: 'getOrders',
  responses: { 200: { description: 'OK' } },
})

export const orderStatusChangedPostWebhook = {
  method: 'post',
  path: '/orderStatusChanged',
  summary: 'Order status changed',
  operationId: 'onOrderStatusChanged',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z
            .object({ orderId: z.string(), status: z.string() })
            .openapi({ required: ['orderId', 'status'] }),
        },
      },
      required: true,
    },
  },
  responses: { 200: { description: 'Webhook received' } },
}

export const paymentReceivedPostWebhook = {
  method: 'post',
  path: '/paymentReceived',
  operationId: 'onPaymentReceived',
  responses: { 200: { description: 'OK' } },
}
`)
  })

  it('generates split mediaTypes with path alias', () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'MediaTypes API', version: '1.0.0' },
      paths: {
        '/upload': {
          post: {
            operationId: 'uploadFile',
            responses: {
              200: { description: 'OK' },
            },
          },
        },
      },
      components: {
        mediaTypes: {
          JsonContent: {
            schema: {
              type: 'object',
              properties: {
                data: { type: 'string' },
                timestamp: { type: 'string', format: 'date-time' },
              },
              required: ['data'],
            },
          },
          XmlContent: {
            schema: {
              type: 'object',
              properties: {
                root: { type: 'string' },
              },
            },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  pathAlias: '@/',
  routes: { output: 'src/routes', split: true },
  components: {
    mediaTypes: { output: 'src/mediaTypes', split: true },
  },
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    // Verify mediaTypes split output
    const mediaTypesIndex = fs.readFileSync(path.join(testDir, 'src/mediaTypes/index.ts'), 'utf8')
    expect(mediaTypesIndex).toBe(`export * from './jsonContent'
export * from './xmlContent'
`)

    const jsonContent = fs.readFileSync(path.join(testDir, 'src/mediaTypes/jsonContent.ts'), 'utf8')
    expect(jsonContent).toBe(`import { z } from '@hono/zod-openapi'

export const JsonContentMediaTypeSchema = z
  .object({ data: z.string(), timestamp: z.iso.datetime({ offset: true }).exactOptional() })
  .openapi({ required: ['data'] })
`)

    const xmlContent = fs.readFileSync(path.join(testDir, 'src/mediaTypes/xmlContent.ts'), 'utf8')
    expect(xmlContent).toBe(`import { z } from '@hono/zod-openapi'

export const XmlContentMediaTypeSchema = z
  .object({ root: z.string().exactOptional() })
  .openapi({ required: [] })
`)
  })

  it('generates single file mediaTypes output', () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'MediaTypes API', version: '1.0.0' },
      paths: {
        '/data': {
          get: {
            operationId: 'getData',
            responses: {
              200: { description: 'OK' },
            },
          },
        },
      },
      components: {
        mediaTypes: {
          BinaryContent: {
            schema: {
              type: 'string',
              format: 'binary',
            },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  output: 'src/routes.ts',
  exportMediaTypes: true,
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const result = fs.readFileSync(path.join(testDir, 'src/routes.ts'), 'utf8')

    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const BinaryContentMediaTypeSchema = z.file().openapi({ type: 'string', format: 'binary' })

export const getDataRoute = createRoute({
  method: 'get',
  path: '/data',
  operationId: 'getData',
  responses: { 200: { description: 'OK' } },
})
`)
  })

  it('generates mediaTypes with type exports using exportMediaTypesTypes', () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'MediaTypes API', version: '1.0.0' },
      paths: {
        '/data': {
          get: {
            operationId: 'getData',
            responses: {
              200: { description: 'OK' },
            },
          },
        },
      },
      components: {
        mediaTypes: {
          JsonPayload: {
            schema: {
              type: 'object',
              properties: {
                id: { type: 'integer' },
                name: { type: 'string' },
              },
              required: ['id', 'name'],
            },
          },
        },
      },
    }

    const config = `export default {
  input: 'openapi.json',
  output: 'src/routes.ts',
  exportMediaTypes: true,
  exportMediaTypesTypes: true,
}`

    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const result = fs.readFileSync(path.join(testDir, 'src/routes.ts'), 'utf8')

    expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const JsonPayloadMediaTypeSchema = z
  .object({ id: z.int(), name: z.string() })
  .openapi({ required: ['id', 'name'] })

export type JsonPayloadMediaType = z.infer<typeof JsonPayloadMediaTypeSchema>

export const getDataRoute = createRoute({
  method: 'get',
  path: '/data',
  operationId: 'getData',
  responses: { 200: { description: 'OK' } },
})
`)
  })

  // -------------------------------------------------------------------
  // Regression test: split callbacks where the operationId value looks
  // like a Callback identifier MUST NOT trigger a bogus self-import.
  // -------------------------------------------------------------------
  it('split callbacks: operationId in string does not produce self-import', () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Callback Regression', version: '1.0.0' },
      paths: {
        '/subscribe': {
          post: {
            operationId: 'subscribe',
            requestBody: {
              content: {
                'application/json': {
                  schema: { type: 'object', properties: { url: { type: 'string' } } },
                },
              },
            },
            responses: { 201: { description: 'Subscribed' } },
            callbacks: { onUserCreated: { $ref: '#/components/callbacks/UserCreated' } },
          },
        },
      },
      components: {
        schemas: {
          User: {
            type: 'object',
            properties: { id: { type: 'integer' } },
            required: ['id'],
          },
        },
        callbacks: {
          UserCreated: {
            '{$request.body#/url}': {
              post: {
                operationId: 'userCreatedCallback',
                requestBody: {
                  content: {
                    'application/json': { schema: { $ref: '#/components/schemas/User' } },
                  },
                },
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        },
      },
    }
    const config = `export default {
  input: 'openapi.json',
  pathAlias: '~/',
  routes: { output: 'src/routes', split: true },
  components: {
    schemas: { output: 'src/schemas', split: true },
    callbacks: { output: 'src/callbacks', split: true },
  },
}`
    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const userCreated = fs.readFileSync(path.join(testDir, 'src/callbacks/userCreated.ts'), 'utf8')
    expect(userCreated).toBe(`import { UserSchema } from '~/schemas'

export const UserCreatedCallback = {
  '{$request.body#/url}': {
    post: {
      operationId: 'userCreatedCallback',
      requestBody: { content: { 'application/json': { schema: UserSchema } } },
      responses: { 200: { description: 'OK' } },
    },
  },
}
`)
  })

  // -------------------------------------------------------------------
  // Regression test: split mediaTypes with $ref to a schema must emit a
  // proper import line. Previously the split branch in mediaTypes.ts
  // bypassed makeImports entirely so the body had `= UserSchema` with no
  // backing import.
  // -------------------------------------------------------------------
  it('split mediaTypes with $ref schema emits cross-component import', () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'MediaTypes Regression', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'listUsers',
            responses: { 200: { description: 'OK' } },
          },
        },
      },
      components: {
        schemas: {
          User: {
            type: 'object',
            properties: { id: { type: 'integer' } },
            required: ['id'],
          },
        },
        mediaTypes: {
          JsonUser: { schema: { $ref: '#/components/schemas/User' } },
        },
      },
    }
    const config = `export default {
  input: 'openapi.json',
  pathAlias: '~/',
  routes: { output: 'src/routes', split: true },
  components: {
    schemas: { output: 'src/schemas', split: true },
    mediaTypes: { output: 'src/mediaTypes', split: true },
  },
}`
    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(openAPI))
    fs.writeFileSync(path.join(testDir, 'hono-takibi.config.ts'), config)

    execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
      cwd: path.resolve(testDir),
    })

    const jsonUser = fs.readFileSync(path.join(testDir, 'src/mediaTypes/jsonUser.ts'), 'utf8')
    expect(jsonUser).toBe(`import { UserSchema } from '~/schemas'

export const JsonUserMediaTypeSchema = UserSchema
`)
  })

  describe('format option in config', () => {
    const formatTestSchema = {
      openapi: '3.0.3',
      info: { title: 'Format API', version: '1.0.0' },
      paths: {
        '/items': {
          get: {
            operationId: 'getItems',
            responses: {
              200: {
                description: 'Success',
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/Item' } },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Item: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
            },
          },
        },
      },
    }

    it('default format: singleQuote true, semi false', () => {
      fs.writeFileSync(`${testDir}/schema.json`, JSON.stringify(formatTestSchema))
      fs.writeFileSync(
        `${testDir}/hono-takibi.config.ts`,
        `export default { input: 'schema.json', output: 'output.ts', exportSchemas: true }`,
      )
      execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
        cwd: path.resolve(testDir),
      })
      const result = fs.readFileSync(`${testDir}/output.ts`, { encoding: 'utf8' })
      expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const ItemSchema = z
  .object({ id: z.int().exactOptional() })
  .openapi({ required: [] })
  .openapi('Item')

export const getItemsRoute = createRoute({
  method: 'get',
  path: '/items',
  operationId: 'getItems',
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: ItemSchema } } },
  },
})
`)
    })

    it('format: semi true, singleQuote false', () => {
      fs.writeFileSync(`${testDir}/schema.json`, JSON.stringify(formatTestSchema))
      fs.writeFileSync(
        `${testDir}/hono-takibi.config.ts`,
        `export default { input: 'schema.json', format: { semi: true, singleQuote: false }, output: 'output.ts', exportSchemas: true }`,
      )
      execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
        cwd: path.resolve(testDir),
      })
      const result = fs.readFileSync(`${testDir}/output.ts`, { encoding: 'utf8' })
      expect(result).toBe(`import { createRoute, z } from "@hono/zod-openapi";

export const ItemSchema = z
  .object({ id: z.int().exactOptional() })
  .openapi({ required: [] })
  .openapi("Item");

export const getItemsRoute = createRoute({
  method: "get",
  path: "/items",
  operationId: "getItems",
  responses: {
    200: { description: "Success", content: { "application/json": { schema: ItemSchema } } },
  },
});
`)
    })

    it('format: semi true, singleQuote true', () => {
      fs.writeFileSync(`${testDir}/schema.json`, JSON.stringify(formatTestSchema))
      fs.writeFileSync(
        `${testDir}/hono-takibi.config.ts`,
        `export default { input: 'schema.json', format: { semi: true, singleQuote: true }, output: 'output.ts', exportSchemas: true }`,
      )
      execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
        cwd: path.resolve(testDir),
      })
      const result = fs.readFileSync(`${testDir}/output.ts`, { encoding: 'utf8' })
      expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi';

export const ItemSchema = z
  .object({ id: z.int().exactOptional() })
  .openapi({ required: [] })
  .openapi('Item');

export const getItemsRoute = createRoute({
  method: 'get',
  path: '/items',
  operationId: 'getItems',
  responses: {
    200: { description: 'Success', content: { 'application/json': { schema: ItemSchema } } },
  },
});
`)
    })

    it('format: tabWidth 4', () => {
      fs.writeFileSync(`${testDir}/schema.json`, JSON.stringify(formatTestSchema))
      fs.writeFileSync(
        `${testDir}/hono-takibi.config.ts`,
        `export default { input: 'schema.json', format: { tabWidth: 4, singleQuote: true, semi: false }, output: 'output.ts', exportSchemas: true }`,
      )
      execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
        cwd: path.resolve(testDir),
      })
      const result = fs.readFileSync(`${testDir}/output.ts`, { encoding: 'utf8' })
      expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const ItemSchema = z
    .object({ id: z.int().exactOptional() })
    .openapi({ required: [] })
    .openapi('Item')

export const getItemsRoute = createRoute({
    method: 'get',
    path: '/items',
    operationId: 'getItems',
    responses: {
        200: { description: 'Success', content: { 'application/json': { schema: ItemSchema } } },
    },
})
`)
    })

    it('format: useTabs true', () => {
      fs.writeFileSync(`${testDir}/schema.json`, JSON.stringify(formatTestSchema))
      fs.writeFileSync(
        `${testDir}/hono-takibi.config.ts`,
        `export default { input: 'schema.json', format: { useTabs: true, singleQuote: true, semi: false }, output: 'output.ts', exportSchemas: true }`,
      )
      execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
        cwd: path.resolve(testDir),
      })
      const result = fs.readFileSync(`${testDir}/output.ts`, { encoding: 'utf8' })
      expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const ItemSchema = z
	.object({ id: z.int().exactOptional() })
	.openapi({ required: [] })
	.openapi('Item')

export const getItemsRoute = createRoute({
\tmethod: 'get',
\tpath: '/items',
\toperationId: 'getItems',
\tresponses: {
\t\t200: { description: 'Success', content: { 'application/json': { schema: ItemSchema } } },
\t},
})
`)
    })
  })

  describe('x-brand', () => {
    it('generates .brand<"X">() for schemas with x-brand', () => {
      const brandSchema = {
        openapi: '3.1.0',
        info: { title: 'Brand API', version: '1.0.0' },
        paths: {
          '/users': {
            post: {
              operationId: 'createUser',
              requestBody: {
                required: true,
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/CreateUser' },
                  },
                },
              },
              responses: {
                201: {
                  description: 'Created',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/components/schemas/User' },
                    },
                  },
                },
              },
            },
          },
        },
        components: {
          schemas: {
            UserId: { type: 'string', format: 'uuid', 'x-brand': 'UserId' },
            Email: { type: 'string', format: 'email', 'x-brand': 'Email' },
            Price: { type: 'number', minimum: 0, 'x-brand': 'Price' },
            Quantity: { type: 'integer', minimum: 0, 'x-brand': 'Quantity' },
            Username: {
              type: 'string',
              minLength: 3,
              maxLength: 20,
              'x-brand': 'Username',
            },
            Tags: {
              type: 'array',
              items: { type: 'string' },
              minItems: 1,
              maxItems: 10,
              'x-brand': 'Tags',
            },
            CreateUser: {
              type: 'object',
              required: ['email', 'username', 'price'],
              properties: {
                email: { $ref: '#/components/schemas/Email' },
                username: { $ref: '#/components/schemas/Username' },
                price: { $ref: '#/components/schemas/Price' },
                tags: { $ref: '#/components/schemas/Tags' },
              },
            },
            User: {
              type: 'object',
              required: ['id', 'email', 'username'],
              properties: {
                id: { $ref: '#/components/schemas/UserId' },
                email: { $ref: '#/components/schemas/Email' },
                username: { $ref: '#/components/schemas/Username' },
              },
            },
          },
        },
      }
      fs.writeFileSync(`${testDir}/brand.json`, JSON.stringify(brandSchema))
      execSync(
        `node ${path.resolve(import.meta.dirname, '../dist/cli.js')} brand.json -o brand-output.ts`,
        { cwd: path.resolve(testDir) },
      )
      const result = fs.readFileSync(`${testDir}/brand-output.ts`, { encoding: 'utf8' })
      // Verify branded schemas are generated with .brand<"X">()
      expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

const UserIdSchema = z.uuid().brand<'UserId'>().openapi('UserId')

const EmailSchema = z.email().brand<'Email'>().openapi('Email')

const PriceSchema = z.number().min(0).brand<'Price'>().openapi('Price')

const QuantitySchema = z.int().min(0).brand<'Quantity'>().openapi('Quantity')

const UsernameSchema = z.string().min(3).max(20).brand<'Username'>().openapi('Username')

const TagsSchema = z.array(z.string()).min(1).max(10).brand<'Tags'>().openapi('Tags')

const CreateUserSchema = z
  .object({
    email: EmailSchema,
    username: UsernameSchema,
    price: PriceSchema,
    tags: TagsSchema.exactOptional(),
  })
  .openapi({ required: ['email', 'username', 'price'] })
  .openapi('CreateUser')

const UserSchema = z
  .object({ id: UserIdSchema, email: EmailSchema, username: UsernameSchema })
  .openapi({ required: ['id', 'email', 'username'] })
  .openapi('User')

export const postUsersRoute = createRoute({
  method: 'post',
  path: '/users',
  operationId: 'createUser',
  request: {
    body: { content: { 'application/json': { schema: CreateUserSchema } }, required: true },
  },
  responses: {
    201: { description: 'Created', content: { 'application/json': { schema: UserSchema } } },
  },
})
`)
    })

    it('generates .brand<"X">() with config file', () => {
      const brandConfigSchema = {
        openapi: '3.1.0',
        info: { title: 'Brand Config API', version: '1.0.0' },
        paths: {
          '/items': {
            get: {
              operationId: 'getItems',
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/components/schemas/Item' },
                    },
                  },
                },
              },
            },
          },
        },
        components: {
          schemas: {
            ItemId: { type: 'string', format: 'uuid', 'x-brand': 'ItemId' },
            Item: {
              type: 'object',
              required: ['id', 'name'],
              properties: {
                id: { $ref: '#/components/schemas/ItemId' },
                name: { type: 'string' },
              },
            },
          },
        },
      }
      fs.writeFileSync(`${testDir}/brand-config.json`, JSON.stringify(brandConfigSchema))
      fs.writeFileSync(
        `${testDir}/hono-takibi.config.ts`,
        `export default { input: 'brand-config.json', output: 'brand-config-output.ts', exportSchemas: true }`,
      )
      execSync(`node ${path.resolve(import.meta.dirname, '../dist/cli.js')}`, {
        cwd: path.resolve(testDir),
      })
      const result = fs.readFileSync(`${testDir}/brand-config-output.ts`, { encoding: 'utf8' })
      expect(result).toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const ItemIdSchema = z.uuid().brand<'ItemId'>().openapi('ItemId')

export const ItemSchema = z
  .object({ id: ItemIdSchema, name: z.string() })
  .openapi({ required: ['id', 'name'] })
  .openapi('Item')

export const getItemsRoute = createRoute({
  method: 'get',
  path: '/items',
  operationId: 'getItems',
  responses: {
    200: { description: 'OK', content: { 'application/json': { schema: ItemSchema } } },
  },
})
`)
    })
  })
})
