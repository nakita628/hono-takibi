import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { describe, expect, it } from 'vite-plus/test'

import { routeCode } from '../../generator/zod-openapi-hono/openapi/routes/index.js'
import type { OpenAPI } from '../../openapi/index.js'
import { route } from './index.js'

const openapi = {
  openapi: '3.0.0',
  info: { title: '(title)', version: '0.0.0' },
  tags: [{ name: 'Hono' }],
  paths: {
    '/hono': {
      get: {
        operationId: 'HonoService_hono',
        parameters: [],
        responses: {
          '200': {
            description: 'The request has succeeded.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Hono' } } },
          },
        },
        tags: ['Hono'],
      },
    },
    '/honox': {
      get: {
        operationId: 'HonoXService_honox',
        parameters: [],
        responses: {
          '200': {
            description: 'The request has succeeded.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/HonoX' } } },
          },
        },
        tags: ['Hono'],
      },
    },
    '/zod-openapi-hono': {
      get: {
        operationId: 'ZodOpenAPIHonoService_zod_openapi_hono',
        parameters: [],
        responses: {
          '200': {
            description: 'The request has succeeded.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ZodOpenAPIHono' } },
            },
          },
        },
        tags: ['Hono'],
      },
    },
  },
  components: {
    schemas: {
      Hono: {
        type: 'object',
        required: ['hono'],
        properties: { hono: { type: 'string', enum: ['Hono'] } },
      },
      HonoX: {
        type: 'object',
        required: ['honoX'],
        properties: { honoX: { type: 'string', enum: ['HonoX'] } },
      },
      ZodOpenAPIHono: {
        type: 'object',
        required: ['zod-openapi-hono'],
        properties: { 'zod-openapi-hono': { type: 'string', enum: ['ZodOpenAPIHono'] } },
      },
      HonoUnion: {
        type: 'object',
        required: ['hono-union'],
        properties: {
          'hono-union': {
            anyOf: [
              { $ref: '#/components/schemas/Hono' },
              { $ref: '#/components/schemas/HonoX' },
              { $ref: '#/components/schemas/ZodOpenAPIHono' },
            ],
          },
        },
      },
    },
  },
} as OpenAPI

describe('route', () => {
  it('should generate route code (single file)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route'))
    try {
      const input = path.join(dir, 'openapi.json') as `${string}.yaml | ${string}.json`
      fs.writeFileSync(input, JSON.stringify(openapi))
      const out = path.join(dir, 'test.ts')

      const result = await Effect.runPromise(
        Effect.provide(
          route(
            openapi,
            { output: out },
            {
              schemas: {
                output: path.join(dir, 'schemas'),
                split: true,
                specifier: () => '@packages/schemas',
              },
            },
          ),
          NodeFileSystem.layer,
        ),
      )
      const index = fs.readFileSync(out, 'utf8')
      const expected = `import { createRoute } from '@hono/zod-openapi'
import { HonoSchema, HonoXSchema, ZodOpenAPIHonoSchema } from '@packages/schemas'

export const getHonoRoute = createRoute({
  method: 'get',
  path: '/hono',
  tags: ['Hono'],
  operationId: 'HonoService_hono',
  responses: {
    200: {
      description: 'The request has succeeded.',
      content: { 'application/json': { schema: HonoSchema } },
    },
  },
})

export const getHonoxRoute = createRoute({
  method: 'get',
  path: '/honox',
  tags: ['Hono'],
  operationId: 'HonoXService_honox',
  responses: {
    200: {
      description: 'The request has succeeded.',
      content: { 'application/json': { schema: HonoXSchema } },
    },
  },
})

export const getZodOpenapiHonoRoute = createRoute({
  method: 'get',
  path: '/zod-openapi-hono',
  tags: ['Hono'],
  operationId: 'ZodOpenAPIHonoService_zod_openapi_hono',
  responses: {
    200: {
      description: 'The request has succeeded.',
      content: { 'application/json': { schema: ZodOpenAPIHonoSchema } },
    },
  },
})
`

      expect(index).toBe(expected)
      expect(result).toBe(`Generated route code written to ${out}`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('returns error when routes.output is missing', async () => {
    const result = await Effect.runPromise(
      Effect.flip(Effect.provide(route(openapi), NodeFileSystem.layer)),
    )
    expect(result.message).toBe('routes.output is required')
  })

  it('falls back to single-file write when split is true but paths is empty', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route'))
    try {
      const emptyOpenapi = {
        openapi: '3.0.0',
        info: { title: 'Empty', version: '0.0.0' },
        paths: {},
      } as OpenAPI
      const out = path.join(dir, 'empty.ts')
      const result = await Effect.runPromise(
        Effect.provide(route(emptyOpenapi, { output: out, split: true }), NodeFileSystem.layer),
      )
      expect(result).toBe(`Generated route code written to ${out}`)
      expect(fs.existsSync(out)).toBe(true)
      expect(fs.readFileSync(out, 'utf8')).toBe('')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('propagates emit failure when output parent path is a regular file', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route'))
    try {
      const blockingFile = path.join(dir, 'block')
      fs.writeFileSync(blockingFile, 'x')
      const out = path.join(blockingFile, 'foo.ts')
      const result = await Effect.runPromise(
        Effect.flip(Effect.provide(route(openapi, { output: out }), NodeFileSystem.layer)),
      )
      expect(result.message).toBe(`AlreadyExists: FileSystem.makeDirectory (${blockingFile})`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('should generate route code (split)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route'))
    try {
      const input = path.join(dir, 'openapi.json') as `${string}.yaml | ${string}.json`
      fs.writeFileSync(input, JSON.stringify(openapi))
      const outDir = path.join(dir, 'test')

      const result = await Effect.runPromise(
        Effect.provide(
          route(
            openapi,
            { output: outDir, split: true },
            {
              schemas: {
                output: path.join(dir, 'schemas'),
                split: true,
                specifier: () => '@packages/schemas',
              },
            },
          ),
          NodeFileSystem.layer,
        ),
      )

      const index = fs.readFileSync(path.join(outDir, 'index.ts'), 'utf8')
      const indexExpected = `export * from './getHono'
export * from './getHonox'
export * from './getZodOpenapiHono'
`
      const getHono = fs.readFileSync(path.join(outDir, 'getHono.ts'), 'utf8')
      const getHonox = fs.readFileSync(path.join(outDir, 'getHonox.ts'), 'utf8')
      const getZod = fs.readFileSync(path.join(outDir, 'getZodOpenapiHono.ts'), 'utf8')
      const getHonoExpected = `import { createRoute } from '@hono/zod-openapi'
import { HonoSchema } from '@packages/schemas'

export const getHonoRoute = createRoute({
  method: 'get',
  path: '/hono',
  tags: ['Hono'],
  operationId: 'HonoService_hono',
  responses: {
    200: {
      description: 'The request has succeeded.',
      content: { 'application/json': { schema: HonoSchema } },
    },
  },
})
`

      const getHonoxExpected = `import { createRoute } from '@hono/zod-openapi'
import { HonoXSchema } from '@packages/schemas'

export const getHonoxRoute = createRoute({
  method: 'get',
  path: '/honox',
  tags: ['Hono'],
  operationId: 'HonoXService_honox',
  responses: {
    200: {
      description: 'The request has succeeded.',
      content: { 'application/json': { schema: HonoXSchema } },
    },
  },
})
`

      const getZodExpected = `import { createRoute } from '@hono/zod-openapi'
import { ZodOpenAPIHonoSchema } from '@packages/schemas'

export const getZodOpenapiHonoRoute = createRoute({
  method: 'get',
  path: '/zod-openapi-hono',
  tags: ['Hono'],
  operationId: 'ZodOpenAPIHonoService_zod_openapi_hono',
  responses: {
    200: {
      description: 'The request has succeeded.',
      content: { 'application/json': { schema: ZodOpenAPIHonoSchema } },
    },
  },
})
`

      expect(index).toBe(indexExpected)
      expect(getHono).toBe(getHonoExpected)
      expect(getHonox).toBe(getHonoxExpected)
      expect(getZod).toBe(getZodExpected)
      expect(result).toBe(`Generated route code written to ${outDir}/*.ts (index.ts included)`)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  describe('caller ≡ generator contract', () => {
    it('non-split: caller emit contains same const names as generator output', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route-contract-'))
      try {
        const out = path.join(dir, 'routes.ts')
        await Effect.runPromise(
          Effect.provide(route(openapi, { output: out }), NodeFileSystem.layer),
        )
        const emitted = fs.readFileSync(out, 'utf8')
        const generated = routeCode(openapi)
        const emittedNames = new Set(
          [...emitted.matchAll(/(?:export\s+)?const\s+([A-Za-z_$][A-Za-z0-9_$]*)Route\s*=/gu)].map(
            (m) => m[1],
          ),
        )
        const generatedNames = new Set(
          [
            ...generated.matchAll(/(?:export\s+)?const\s+([A-Za-z_$][A-Za-z0-9_$]*)Route\s*=/gu),
          ].map((m) => m[1]),
        )
        expect(emittedNames).toStrictEqual(generatedNames)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })

    it('split: union of per-file const names equals generator output const names', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route-contract-'))
      try {
        const outDir = path.join(dir, 'routes')
        await Effect.runPromise(
          Effect.provide(route(openapi, { output: outDir, split: true }), NodeFileSystem.layer),
        )
        const files = fs.readdirSync(outDir).filter((f) => f !== 'index.ts')
        const emittedNames = new Set<string>()
        for (const f of files) {
          const src = fs.readFileSync(path.join(outDir, f), 'utf8')
          for (const m of src.matchAll(
            /(?:export\s+)?const\s+([A-Za-z_$][A-Za-z0-9_$]*)Route\s*=/gu,
          )) {
            if (m[1] !== undefined) emittedNames.add(m[1])
          }
        }
        const generated = routeCode(openapi)
        const generatedNames = new Set(
          [
            ...generated.matchAll(/(?:export\s+)?const\s+([A-Za-z_$][A-Za-z0-9_$]*)Route\s*=/gu),
          ].map((m) => m[1]),
        )
        expect(emittedNames).toStrictEqual(generatedNames)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })

    it('split: barrel index lists every per-file module sorted alphabetically', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route-contract-'))
      try {
        const outDir = path.join(dir, 'routes')
        await Effect.runPromise(
          Effect.provide(route(openapi, { output: outDir, split: true }), NodeFileSystem.layer),
        )
        const indexContent = fs.readFileSync(path.join(outDir, 'index.ts'), 'utf8')
        expect(indexContent).toBe(
          [
            "export * from './getHono'",
            "export * from './getHonox'",
            "export * from './getZodOpenapiHono'",
            '',
          ].join('\n'),
        )
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('multi-method per path', () => {
    const multiMethodOpenAPI = {
      openapi: '3.0.0',
      info: { title: 'T', version: '0.0.0' },
      paths: {
        '/r': {
          post: { operationId: 'cp', responses: { '201': { description: 'Created' } } },
          get: { operationId: 'cg', responses: { '200': { description: 'OK' } } },
        },
      },
    } as OpenAPI

    it('split: each method on the same path becomes its own file', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route-multimethod-'))
      try {
        const outDir = path.join(dir, 'routes')
        await Effect.runPromise(
          Effect.provide(
            route(multiMethodOpenAPI, { output: outDir, split: true }),
            NodeFileSystem.layer,
          ),
        )
        const files = fs
          .readdirSync(outDir)
          .filter((f) => f !== 'index.ts')
          .sort()
        expect(files).toStrictEqual(['getR.ts', 'postR.ts'])
        const indexContent = fs.readFileSync(path.join(outDir, 'index.ts'), 'utf8')
        expect(indexContent).toBe("export * from './getR'\nexport * from './postR'\n")
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('query method (OpenAPI 3.2)', () => {
    it("emits createRoute({ method: 'query' }) next to the GET on the same path", async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route-query-method-'))
      try {
        const out = path.join(dir, 'routes.ts')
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
        await Effect.runPromise(
          Effect.provide(route(openAPI, { output: out }), NodeFileSystem.layer),
        )
        expect(fs.readFileSync(out, 'utf8'))
          .toBe(`import { createRoute, z } from '@hono/zod-openapi'

export const getUsersRoute = createRoute({
  method: 'get',
  path: '/users',
  summary: 'List users',
  responses: { 200: { description: 'OK' } },
})

export const queryUsersRoute = createRoute({
  method: 'query',
  path: '/users',
  summary: 'Search users',
  description: 'A safe read whose parameters travel in the body.',
  request: {
    body: { content: { 'application/json': { schema: z.looseObject({}) } }, required: true },
  },
  responses: { 200: { description: 'OK' } },
  'x-pagination': true,
})
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('optional operation fields', () => {
    it('emits summary, description, externalDocs, deprecated, security, servers, callbacks', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route-rich-'))
      try {
        const richOpenapi = {
          openapi: '3.0.0',
          info: { title: 'T', version: '0.0.0' },
          paths: {
            '/rich': {
              post: {
                tags: ['rich'],
                summary: 'Rich operation',
                description: 'An operation with every optional field set',
                externalDocs: { url: 'https://example.com/docs' },
                operationId: 'richOp',
                deprecated: true,
                security: [{ apiKey: [] }],
                servers: [{ url: 'https://api.example.com' }],
                callbacks: {
                  onData: {
                    '{$request.body#/url}': {
                      post: { responses: { '200': { description: 'OK' } } },
                    },
                  },
                },
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI
        const out = path.join(dir, 'routes.ts')
        const result = await Effect.runPromise(
          Effect.provide(route(richOpenapi, { output: out }), NodeFileSystem.layer),
        )
        expect(result).toBe(`Generated route code written to ${out}`)
        expect(fs.readFileSync(out, 'utf8')).toBe(`import { createRoute } from '@hono/zod-openapi'

export const postRichRoute = createRoute({
  method: 'post',
  path: '/rich',
  tags: ['rich'],
  summary: 'Rich operation',
  description: 'An operation with every optional field set',
  externalDocs: { url: 'https://example.com/docs' },
  operationId: 'richOp',
  responses: { 200: { description: 'OK' } },
  callbacks: {
    onData: { '{$request.body#/url}': { post: { responses: { 200: { description: 'OK' } } } } },
  },
  deprecated: true,
  security: [{ apiKey: [] }],
  servers: [{ url: 'https://api.example.com' }],
})
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('$ref resolution', () => {
    it('resolves an operation-level parameter $ref (same output as path-level placement)', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route-ref-'))
      try {
        const refOpenapi = {
          openapi: '3.0.0',
          info: { title: 'T', version: '0.0.0' },
          paths: {
            '/users/{id}': {
              get: {
                operationId: 'getUser',
                parameters: [{ $ref: '#/components/parameters/IdParam' }],
                responses: { '200': { description: 'OK' } },
              },
            },
          },
          components: {
            parameters: {
              IdParam: { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            },
          },
        } as OpenAPI
        const out = path.join(dir, 'routes.ts')
        const result = await Effect.runPromise(
          Effect.provide(route(refOpenapi, { output: out }), NodeFileSystem.layer),
        )
        expect(result).toBe(`Generated route code written to ${out}`)
        expect(fs.readFileSync(out, 'utf8'))
          .toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { IdParamParamsSchema } from './parameters'

export const getUsersIdRoute = createRoute({
  method: 'get',
  path: '/users/{id}',
  operationId: 'getUser',
  request: { params: z.object({ id: IdParamParamsSchema }) },
  responses: { 200: { description: 'OK' } },
})
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })

    it('resolves a path-level parameter $ref to an existing component parameter', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route-ref-'))
      try {
        const refOpenapi = {
          openapi: '3.0.0',
          info: { title: 'T', version: '0.0.0' },
          paths: {
            '/users/{id}': {
              parameters: [{ $ref: '#/components/parameters/IdParam' }],
              get: {
                operationId: 'getUser',
                responses: { '200': { description: 'OK' } },
              },
            },
          },
          components: {
            parameters: {
              IdParam: { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            },
          },
        } as OpenAPI
        const out = path.join(dir, 'routes.ts')
        const result = await Effect.runPromise(
          Effect.provide(route(refOpenapi, { output: out }), NodeFileSystem.layer),
        )
        expect(result).toBe(`Generated route code written to ${out}`)
        expect(fs.readFileSync(out, 'utf8'))
          .toBe(`import { createRoute, z } from '@hono/zod-openapi'
import { IdParamParamsSchema } from './parameters'

export const getUsersIdRoute = createRoute({
  method: 'get',
  path: '/users/{id}',
  operationId: 'getUser',
  request: { params: z.object({ id: IdParamParamsSchema }) },
  responses: { 200: { description: 'OK' } },
})
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })

    it('resolves a path-level $ref to an existing component pathItem', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-route-ref-'))
      try {
        const refOpenapi = {
          openapi: '3.0.0',
          info: { title: 'T', version: '0.0.0' },
          paths: { '/ping': { $ref: '#/components/pathItems/Ping' } },
          components: {
            pathItems: {
              Ping: { get: { operationId: 'ping', responses: { '200': { description: 'OK' } } } },
            },
          },
        } as OpenAPI
        const out = path.join(dir, 'routes.ts')
        const result = await Effect.runPromise(
          Effect.provide(route(refOpenapi, { output: out }), NodeFileSystem.layer),
        )
        expect(result).toBe(`Generated route code written to ${out}`)
        expect(fs.readFileSync(out, 'utf8')).toBe(`import { createRoute } from '@hono/zod-openapi'

export const getPingRoute = createRoute({
  method: 'get',
  path: '/ping',
  operationId: 'ping',
  responses: { 200: { description: 'OK' } },
})
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})
