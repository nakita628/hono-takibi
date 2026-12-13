import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

import type { OpenAPI } from '../openapi/index.js'
import {
  appGroups,
  defineOpenAPIRouteHandler,
  handlerExportOf,
  handlerGroupOf,
  handlerNameOf,
  makeHandlerFileName,
  zodOpenAPIHonoHandler,
} from './handler.js'

/* ─────────────────────────────── makeHandlerFileName ─────────────────────────────── */

describe('makeHandlerFileName', () => {
  it('should convert simple path to filename', () => {
    expect(makeHandlerFileName('/users')).toBe('users.ts')
  })

  it('should use first segment only', () => {
    expect(makeHandlerFileName('/api/tasks')).toBe('api.ts')
    expect(makeHandlerFileName('/api/v1/posts')).toBe('api.ts')
  })

  it('should handle path parameters with colon syntax', () => {
    expect(makeHandlerFileName('/users/:id')).toBe('users.ts')
  })

  it('should handle path parameters with brace syntax', () => {
    expect(makeHandlerFileName('/users/{userId}')).toBe('users.ts')
  })

  it('should return __root.ts for root path', () => {
    expect(makeHandlerFileName('/')).toBe('__root.ts')
  })

  it('should handle health check path', () => {
    expect(makeHandlerFileName('/health')).toBe('health.ts')
  })

  it('should strip leading dots from path segment', () => {
    expect(makeHandlerFileName('/.hidden')).toBe('hidden.ts')
  })

  it('should handle numeric path segments', () => {
    expect(makeHandlerFileName('/123numeric')).toBe('123numeric.ts')
  })

  it('should convert special characters to kebab-case', () => {
    expect(makeHandlerFileName('/special-chars_test.route')).toBe('special-chars-test-route.ts')
  })

  // Edge case: first segment is a brace parameter
  it.concurrent('should strip braces when first segment is a brace parameter like /{orgId}/users', () => {
    expect(makeHandlerFileName('/{orgId}/users')).toBe('org-id.ts')
  })

  it.concurrent('should strip braces for a lone parameter path /{id}', () => {
    expect(makeHandlerFileName('/{id}')).toBe('id.ts')
  })

  it.concurrent('should strip braces and kebab-case hyphenated parameter /{org-name}/repos', () => {
    expect(makeHandlerFileName('/{org-name}/repos')).toBe('org-name.ts')
  })

  // Edge case: multiple hyphens/dots in sequence
  it.concurrent('should handle consecutive hyphens between words', () => {
    expect(makeHandlerFileName('/a--b')).toBe('a-b.ts')
  })

  it.concurrent('should handle consecutive dots between words', () => {
    expect(makeHandlerFileName('/a..b')).toBe('a-b.ts')
  })

  it.concurrent('should kebab-case each hyphen-letter pair in /a-b-c', () => {
    expect(makeHandlerFileName('/a-b-c')).toBe('a-b-c.ts')
  })

  // Edge case: path with only special characters (underscores are in [._-], all stripped)
  it.concurrent('should return __root.ts when first segment is only underscores /___/foo', () => {
    expect(makeHandlerFileName('/___/foo')).toBe('__root.ts')
  })

  // Edge case: empty string path
  it.concurrent('should return __root.ts for empty string path', () => {
    expect(makeHandlerFileName('')).toBe('__root.ts')
  })

  // Edge case: path with URL-encoded characters (% replaced with _, leading _ stripped, then camelCased)
  it.concurrent('should sanitize URL-encoded path segment to kebab-case', () => {
    expect(makeHandlerFileName('/%E4%B8%AD%E6%96%87/path')).toBe('e4-b8-ad-e6-96-87.ts')
  })

  // Edge case: mixed case first segment
  it.concurrent('should lower-case and split /MyEndpoint/action', () => {
    expect(makeHandlerFileName('/MyEndpoint/action')).toBe('my-endpoint.ts')
  })

  it.concurrent('should lower-case and split /UserProfile', () => {
    expect(makeHandlerFileName('/UserProfile')).toBe('user-profile.ts')
  })

  // Edge case: path starting with double slashes
  it.concurrent('should strip leading double slashes in //users', () => {
    expect(makeHandlerFileName('//users')).toBe('users.ts')
  })

  it.concurrent('should strip multiple leading slashes in ///api/v1', () => {
    expect(makeHandlerFileName('///api/v1')).toBe('api.ts')
  })

  // Edge case: path that is just a parameter
  it.concurrent('should handle path with only brace parameter /{userId}', () => {
    expect(makeHandlerFileName('/{userId}')).toBe('user-id.ts')
  })

  it.concurrent('should handle brace parameter with underscores /{user_id} and kebab-case it', () => {
    expect(makeHandlerFileName('/{user_id}')).toBe('user-id.ts')
  })

  // Additional edge cases
  it.concurrent('should strip trailing dots from first segment', () => {
    expect(makeHandlerFileName('/trailing.../rest')).toBe('trailing.ts')
  })

  it.concurrent('should strip trailing hyphens from first segment', () => {
    expect(makeHandlerFileName('/trailing---/rest')).toBe('trailing.ts')
  })

  it.concurrent('should return __root.ts when first segment is only dots and hyphens', () => {
    expect(makeHandlerFileName('/.-.-./rest')).toBe('__root.ts')
  })

  it.concurrent('should handle single character path /a', () => {
    expect(makeHandlerFileName('/a')).toBe('a.ts')
  })

  it.concurrent('should handle deeply nested path using only first segment', () => {
    expect(makeHandlerFileName('/v1/a/b/c/d/e/f')).toBe('v1.ts')
  })

  // Edge case: numeric-only first segment
  it.concurrent('should handle purely numeric first segment /42', () => {
    expect(makeHandlerFileName('/42')).toBe('42.ts')
  })

  it.concurrent('should handle numeric first segment with nested path /404/error', () => {
    expect(makeHandlerFileName('/404/error')).toBe('404.ts')
  })

  // Edge case: special characters replaced with underscore then collapsed
  it.concurrent('should sanitize @ symbol in path /user@domain', () => {
    expect(makeHandlerFileName('/user@domain')).toBe('user-domain.ts')
  })

  it.concurrent('should sanitize + symbol in path /a+b', () => {
    expect(makeHandlerFileName('/a+b')).toBe('a-b.ts')
  })

  it.concurrent('should sanitize ~ symbol in path /home~user', () => {
    expect(makeHandlerFileName('/home~user')).toBe('home-user.ts')
  })

  it.concurrent('should sanitize ! symbol in path /alert!', () => {
    expect(makeHandlerFileName('/alert!')).toBe('alert.ts')
  })

  // Edge case: brace parameter mixed with text in first segment
  it.concurrent('should handle brace parameter mixed with text /v{version}', () => {
    expect(makeHandlerFileName('/v{version}')).toBe('vversion.ts')
  })

  it.concurrent('should handle text before and after brace /pre{mid}post', () => {
    expect(makeHandlerFileName('/pre{mid}post')).toBe('premidpost.ts')
  })

  // Edge case: multiple brace parameters in first segment
  it.concurrent('should handle multiple brace params /{a}{b}', () => {
    expect(makeHandlerFileName('/{a}{b}')).toBe('ab.ts')
  })

  // Edge case: trailing slash with no other content
  it.concurrent('should return __root.ts for trailing slash only //', () => {
    expect(makeHandlerFileName('//')).toBe('__root.ts')
  })

  // Edge case: first segment has only special chars that all get stripped
  it.concurrent('should return __root.ts when first segment is all special chars /!@#$/foo', () => {
    expect(makeHandlerFileName('/!@#$/foo')).toBe('__root.ts')
  })

  // Edge case: underscore between words should camelCase
  it.concurrent('should kebab-case underscore-separated words /get_all_users', () => {
    expect(makeHandlerFileName('/get_all_users')).toBe('get-all-users.ts')
  })

  // Edge case: mixed separators in first segment
  it.concurrent('should kebab-case mixed separators /get-all_users.list', () => {
    expect(makeHandlerFileName('/get-all_users.list')).toBe('get-all-users-list.ts')
  })

  // Edge case: single special char paths
  it.concurrent('should return __root.ts for single dot path /.', () => {
    expect(makeHandlerFileName('/.')).toBe('__root.ts')
  })

  it.concurrent('should return __root.ts for single hyphen path /-', () => {
    expect(makeHandlerFileName('/-')).toBe('__root.ts')
  })

  // Edge case: whitespace in path (replaced with _)
  it.concurrent('should sanitize space in path /my path', () => {
    expect(makeHandlerFileName('/my path')).toBe('my-path.ts')
  })

  // Edge case: very long first segment still works
  it.concurrent('should handle long first segment', () => {
    expect(makeHandlerFileName('/abcdefghijklmnopqrstuvwxyz')).toBe('abcdefghijklmnopqrstuvwxyz.ts')
  })

  // Edge case: first segment starting with number then hyphen
  it.concurrent('should handle segment starting with number then hyphen /1-test', () => {
    expect(makeHandlerFileName('/1-test')).toBe('1-test.ts')
  })

  // Edge case: multiple consecutive underscores collapsed
  it.concurrent('should collapse multiple special chars into single kebab-case /a@@b', () => {
    expect(makeHandlerFileName('/a@@b')).toBe('a-b.ts')
  })
})

describe('makeHandlerFileName (several words)', () => {
  it('writes a segment of several words in kebab case', () => {
    expect(makeHandlerFileName('/real-time-events/{id}')).toBe('real-time-events.ts')
    expect(makeHandlerFileName('/real_time_events')).toBe('real-time-events.ts')
    expect(makeHandlerFileName('/v2-public/ping')).toBe('v2-public.ts')
    expect(makeHandlerFileName('/userProfile')).toBe('user-profile.ts')
    expect(makeHandlerFileName('/Users')).toBe('users.ts')
  })

  it('keeps an acronym as one word', () => {
    expect(makeHandlerFileName('/APIKeys')).toBe('api-keys.ts')
    expect(makeHandlerFileName('/userAPIKeys')).toBe('user-api-keys.ts')
    expect(makeHandlerFileName('/ZodOpenAPIHono')).toBe('zod-open-api-hono.ts')
  })

  it('leaves a name of one word, and the root, as they are', () => {
    expect(makeHandlerFileName('/users')).toBe('users.ts')
    expect(makeHandlerFileName('/')).toBe('__root.ts')
  })

  // index.ts is the barrel of the handler files, so the segment index is written to __index.ts (#546).
  // index.ts はハンドラーファイルのバレルなので、セグメント index は __index.ts に書かれる (#546)。
  it('never names a segment after the barrel index.ts (#546)', () => {
    expect(makeHandlerFileName('/index/docs')).toBe('__index.ts')
    expect(makeHandlerFileName('/{index}/docs')).toBe('__index.ts')
    expect(makeHandlerFileName('/Index')).toBe('__index.ts')
    expect(makeHandlerFileName('/_index')).toBe('__index.ts')
    expect(makeHandlerFileName('/indexes')).toBe('indexes.ts')
    expect(makeHandlerFileName('/index-pattern')).toBe('index-pattern.ts')
  })
})

describe('handlerNameOf', () => {
  it('reads the hyphens of a kebab-case file as word breaks', () => {
    expect(handlerNameOf('real-time-events.ts')).toBe('realTimeEvents')
    expect(handlerNameOf('v2-public.ts')).toBe('v2Public')
  })

  it('is the base name of a file that has no hyphen', () => {
    expect(handlerNameOf('realTimeEvents.ts')).toBe('realTimeEvents')
    expect(handlerNameOf('users.ts')).toBe('users')
    expect(handlerNameOf('__root.ts')).toBe('__root')
  })

  it('is the name of the file a kebab-case name was made from', () => {
    for (const segment of ['real-time-events', 'APIKeys', 'userAPIKeys', 'users', 'v2_public']) {
      const file = makeHandlerFileName(`/${segment}`)
      expect(makeHandlerFileName(`/${handlerNameOf(file)}`)).toBe(file)
    }
  })
})

describe('handlerExportOf', () => {
  it('is the name of the file followed by Handler', () => {
    expect(handlerExportOf('real-time-events.ts')).toBe('realTimeEventsHandler')
    expect(handlerExportOf('__root.ts')).toBe('__rootHandler')
    expect(handlerExportOf('delete.ts')).toBe('deleteHandler')
  })

  it('prefixes a name that starts with a digit, which is no identifier (#506)', () => {
    expect(handlerExportOf('2020-05-31.ts')).toBe('__20200531Handler')
    expect(handlerExportOf('3ds.ts')).toBe('__3dsHandler')
  })
})

describe('zodOpenAPIHonoHandler', () => {
  // Outside the (bind-mounted, eventually-consistent) workspace: see template tests.
  const testDir = path.join(os.tmpdir(), 'hono-takibi-tmp-handler-test')

  beforeEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
    fs.mkdirSync(testDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  const simpleOpenAPI = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/users': {
        get: {
          operationId: 'getUsers',
          responses: { 200: { description: 'OK' } },
        },
        post: {
          operationId: 'createUser',
          responses: { 201: { description: 'Created' } },
        },
      },
    },
  } as OpenAPI

  it('generates inline stub handler files', async () => {
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(simpleOpenAPI, `${testDir}/routes.ts`),
        NodeFileSystem.layer,
      ),
    )

    expect(fs.readFileSync(`${testDir}/handlers/users.ts`, 'utf8')).toBe(
      `import { OpenAPIHono } from '@hono/zod-openapi'\nimport { getUsersRoute, postUsersRoute } from '../routes'\n\nconst app = new OpenAPIHono()\n\nexport const usersHandler = app.openapi(getUsersRoute, (c) => {}).openapi(postUsersRoute, (c) => {})\n`,
    )

    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './users'\n`,
    )
  })

  it('exports an identifier from a file whose name starts with a digit (#506)', async () => {
    const openapi = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/2020-05-31/distribution': { get: { responses: { 200: { description: 'OK' } } } },
      },
    } as OpenAPI
    await Effect.runPromise(
      Effect.provide(zodOpenAPIHonoHandler(openapi, `${testDir}/routes.ts`), NodeFileSystem.layer),
    )
    expect(fs.readFileSync(`${testDir}/handlers/2020-05-31.ts`, 'utf8')).toBe(
      `import { OpenAPIHono } from '@hono/zod-openapi'\nimport { get20200531DistributionRoute } from '../routes'\n\nconst app = new OpenAPIHono()\n\nexport const __20200531Handler = app.openapi(get20200531DistributionRoute, (c) => {})\n`,
    )
  })

  // A handler file is one chain, a level deeper with each operation: the file is read
  // back whatever its depth.
  it('reads back a handler file of 3,000 operations (#521)', { timeout: 60_000 }, async () => {
    const openapi = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: Object.fromEntries(
        Array.from({ length: 3000 }, (_, index) => [
          `/v1/items${index}`,
          { get: { responses: { 200: { description: 'OK' } } } },
        ]),
      ),
    } as OpenAPI
    await Effect.runPromise(
      Effect.provide(zodOpenAPIHonoHandler(openapi, `${testDir}/routes.ts`), NodeFileSystem.layer),
    )
    // The second run merges the generated file with the one already there.
    await Effect.runPromise(
      Effect.provide(zodOpenAPIHonoHandler(openapi, `${testDir}/routes.ts`), NodeFileSystem.layer),
    )
    const written = fs.readFileSync(`${testDir}/handlers/v1.ts`, 'utf8')
    expect(written.match(/\.openapi\(/gu)?.length).toBe(3000)
  })

  it('generates routeHandler stub files with RouteHandler type', async () => {
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(simpleOpenAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/handlers/users.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getUsersRoute, postUsersRoute } from '../routes'\n\nexport const getUsersRouteHandler: RouteHandler<typeof getUsersRoute> = async (c) => {}\n\nexport const postUsersRouteHandler: RouteHandler<typeof postUsersRoute> = async (c) => {}\n`,
    )
  })

  it('generates handler files with path alias', async () => {
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(simpleOpenAPI, `${testDir}/routes.ts`, '@/routes'),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/handlers/users.ts`, 'utf8')).toBe(
      `import { OpenAPIHono } from '@hono/zod-openapi'\nimport { getUsersRoute, postUsersRoute } from '@/routes/routes'\n\nconst app = new OpenAPIHono()\n\nexport const usersHandler = app.openapi(getUsersRoute, (c) => {}).openapi(postUsersRoute, (c) => {})\n`,
    )
  })

  it('generates handler files with routeImport override', async () => {
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(simpleOpenAPI, `${testDir}/routes.ts`, undefined, '@/custom-routes'),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/handlers/users.ts`, 'utf8')).toBe(
      `import { OpenAPIHono } from '@hono/zod-openapi'\nimport { getUsersRoute, postUsersRoute } from '@/custom-routes'\n\nconst app = new OpenAPIHono()\n\nexport const usersHandler = app.openapi(getUsersRoute, (c) => {}).openapi(postUsersRoute, (c) => {})\n`,
    )
  })

  it('merges handlers for routes with the same first path segment', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            responses: { 200: { description: 'OK' } },
          },
        },
        '/users/{id}': {
          get: {
            operationId: 'getUserById',
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    } as OpenAPI

    await Effect.runPromise(
      Effect.provide(zodOpenAPIHonoHandler(openAPI, `${testDir}/routes.ts`), NodeFileSystem.layer),
    )
    expect(fs.readFileSync(`${testDir}/handlers/users.ts`, 'utf8')).toBe(
      `import { OpenAPIHono } from '@hono/zod-openapi'\nimport { getUsersRoute, getUsersIdRoute } from '../routes'\n\nconst app = new OpenAPIHono()\n\nexport const usersHandler = app\n  .openapi(getUsersRoute, (c) => {})\n  .openapi(getUsersIdRoute, (c) => {})\n`,
    )
  })

  it('handles output path with dot prefix', async () => {
    await Effect.runPromise(
      Effect.provide(zodOpenAPIHonoHandler(simpleOpenAPI, './'), NodeFileSystem.layer),
    )

    expect(fs.existsSync('handlers/users.ts')).toBe(true)
    expect(fs.existsSync('handlers/index.ts')).toBe(true)

    // Cleanup
    fs.rmSync('handlers', { recursive: true, force: true })
  })

  it('handles output path with index.ts suffix', async () => {
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(simpleOpenAPI, `${testDir}/src/routes/index.ts`),
        NodeFileSystem.layer,
      ),
    )

    expect(fs.existsSync(`${testDir}/src/handlers/users.ts`)).toBe(true)
  })

  // A bare `./index.ts` output is the module `index` in the working directory: the handlers
  // import it as `../index`, not as `../.`.
  it('handles a bare index.ts output', async () => {
    const cwd = process.cwd()
    process.chdir(testDir)
    try {
      await Effect.runPromise(
        Effect.provide(zodOpenAPIHonoHandler(simpleOpenAPI, './index.ts'), NodeFileSystem.layer),
      )
    } finally {
      process.chdir(cwd)
    }
    expect(fs.readFileSync(`${testDir}/handlers/users.ts`, 'utf8'))
      .toBe(`import { OpenAPIHono } from '@hono/zod-openapi'
import { getUsersRoute, postUsersRoute } from '../index'

const app = new OpenAPIHono()

export const usersHandler = app.openapi(getUsersRoute, (c) => {}).openapi(postUsersRoute, (c) => {})
`)
  })

  // A split routes directory (`routes: { output: 'src/routes', split: true }`) is a module
  // like `src/routes/index.ts`: the handlers go beside it and import it by its barrel.
  it('handles a split routes directory as the routes module', async () => {
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(simpleOpenAPI, `${testDir}/src/routes`),
        NodeFileSystem.layer,
      ),
    )

    expect(fs.existsSync(`${testDir}/src/handlers/users.ts`)).toBe(true)
    expect(fs.readFileSync(`${testDir}/src/handlers/users.ts`, 'utf8'))
      .toBe(`import { OpenAPIHono } from '@hono/zod-openapi'
import { getUsersRoute, postUsersRoute } from '../routes'

const app = new OpenAPIHono()

export const usersHandler = app.openapi(getUsersRoute, (c) => {}).openapi(postUsersRoute, (c) => {})
`)
  })

  it('never deletes handler files when a route leaves the spec', async () => {
    const firstOpenAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': {
          get: { operationId: 'getUsers', responses: { 200: { description: 'OK' } } },
        },
        '/posts': {
          get: { operationId: 'getPosts', responses: { 200: { description: 'OK' } } },
        },
      },
    } as OpenAPI

    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(firstOpenAPI, `${testDir}/routes.ts`),
        NodeFileSystem.layer,
      ),
    )
    const postsContent = fs.readFileSync(`${testDir}/handlers/posts.ts`, 'utf8')

    const secondOpenAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': {
          get: { operationId: 'getUsers', responses: { 200: { description: 'OK' } } },
        },
      },
    } as OpenAPI

    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(secondOpenAPI, `${testDir}/routes.ts`),
        NodeFileSystem.layer,
      ),
    )
    // The sub-router loses its registration and its route import; the file stays.
    expect(postsContent).toBe(
      `import { OpenAPIHono } from '@hono/zod-openapi'\nimport { getPostsRoute } from '../routes'\n\nconst app = new OpenAPIHono()\n\nexport const postsHandler = app.openapi(getPostsRoute, (c) => {})\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/posts.ts`, 'utf8')).toBe(
      `import { OpenAPIHono } from '@hono/zod-openapi'\n\nconst app = new OpenAPIHono()\n\nexport const postsHandler = app\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './users'\nexport * from './posts'\n`,
    )
  })

  it('removes a dropped route from a routeHandler file but keeps the file and its other routes', async () => {
    const firstOpenAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/posts': {
          get: { operationId: 'getPosts', responses: { 200: { description: 'OK' } } },
          post: { operationId: 'createPost', responses: { 201: { description: 'Created' } } },
        },
      },
    } as OpenAPI
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(firstOpenAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    fs.writeFileSync(
      `${testDir}/handlers/posts.ts`,
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getPostsRoute, postPostsRoute } from '../routes'\n\nexport const getPostsRouteHandler: RouteHandler<typeof getPostsRoute> = async (c) => {\n  return c.json([], 200)\n}\n\nexport const postPostsRouteHandler: RouteHandler<typeof postPostsRoute> = async (c) => {}\n`,
    )

    const secondOpenAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/posts': {
          get: { operationId: 'getPosts', responses: { 200: { description: 'OK' } } },
        },
      },
    } as OpenAPI
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(secondOpenAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/handlers/posts.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getPostsRoute } from '../routes'\n\nexport const getPostsRouteHandler: RouteHandler<typeof getPostsRoute> = async (c) => {\n  return c.json([], 200)\n}\n`,
    )
  })

  it('strips the last route from a routeHandler file but never deletes the file', async () => {
    const firstOpenAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': {
          get: { operationId: 'getUsers', responses: { 200: { description: 'OK' } } },
        },
        '/posts': {
          get: { operationId: 'getPosts', responses: { 200: { description: 'OK' } } },
        },
      },
    } as OpenAPI
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(firstOpenAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    fs.writeFileSync(
      `${testDir}/handlers/posts.ts`,
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getPostsRoute } from '../routes'\n\nconst PAGE_SIZE = 20\n\nexport const getPostsRouteHandler: RouteHandler<typeof getPostsRoute> = async (c) => {\n  return c.json({ pageSize: PAGE_SIZE }, 200)\n}\n`,
    )

    const secondOpenAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': {
          get: { operationId: 'getUsers', responses: { 200: { description: 'OK' } } },
        },
      },
    } as OpenAPI
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(secondOpenAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    // Hand-written code outside the handler survives; the stale route import is dropped so
    // the file keeps type-checking once `getPostsRoute` disappears from the routes module.
    expect(fs.readFileSync(`${testDir}/handlers/posts.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\n\nconst PAGE_SIZE = 20\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './users'\nexport * from './posts'\n`,
    )
  })

  it('keeps hand-written non-route handlers in a file it regenerates', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/documents/{documentId}/shares': {
          get: {
            operationId: 'listDocumentShares',
            tags: ['documents'],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    } as OpenAPI
    fs.mkdirSync(`${testDir}/handlers`, { recursive: true })
    const shares = `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getDocumentsDocumentIdSharesRoute } from '../routes'\n\nexport const authHandler = 'HAND WRITTEN'\n\nexport const getDocumentsDocumentIdSharesRouteHandler: RouteHandler<\n  typeof getDocumentsDocumentIdSharesRoute\n> = async (c) => {\n  return c.json([], 200)\n}\n`
    fs.writeFileSync(`${testDir}/handlers/shares.ts`, shares)

    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(openAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/handlers/shares.ts`, 'utf8')).toBe(shares)
    expect(fs.existsSync(`${testDir}/handlers/documents.ts`)).toBe(false)
  })

  it('inline mode keeps an implemented sub-router in place when a tag would rename its file', async () => {
    const untagged = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': {
          get: { operationId: 'getUsers', responses: { 200: { description: 'OK' } } },
        },
      },
    } as OpenAPI
    await Effect.runPromise(
      Effect.provide(zodOpenAPIHonoHandler(untagged, `${testDir}/routes.ts`), NodeFileSystem.layer),
    )
    const implemented = `import { OpenAPIHono } from '@hono/zod-openapi'\nimport { getUsersRoute } from '../routes'\n\nconst app = new OpenAPIHono()\n\nexport const usersHandler = app.openapi(getUsersRoute, async (c) => {\n  return c.json([{ id: '1', name: 'Jane' }], 200)\n})\n`
    fs.writeFileSync(`${testDir}/handlers/users.ts`, implemented)

    const tagged = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            tags: ['User Management'],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    } as OpenAPI
    await Effect.runPromise(
      Effect.provide(zodOpenAPIHonoHandler(tagged, `${testDir}/routes.ts`), NodeFileSystem.layer),
    )
    expect(fs.existsSync(`${testDir}/handlers/user-management.ts`)).toBe(false)
    expect(fs.readFileSync(`${testDir}/handlers/users.ts`, 'utf8')).toBe(implemented)
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './users'\n`,
    )
  })

  const probeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hono-takibi-case-probe-'))
  fs.writeFileSync(`${probeDir}/A.ts`, '')
  const caseInsensitiveFs = fs.existsSync(`${probeDir}/a.ts`)
  fs.rmSync(probeDir, { recursive: true, force: true })

  it.skipIf(caseInsensitiveFs)(
    'prefers the exact file name over a case-insensitive match',
    async () => {
      const openAPI = {
        openapi: '3.1.0',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              operationId: 'getUsers',
              tags: ['users'],
              responses: { 200: { description: 'OK' } },
            },
          },
        },
      } as OpenAPI
      fs.mkdirSync(`${testDir}/handlers`, { recursive: true })
      fs.writeFileSync(`${testDir}/handlers/Users.ts`, `export const legacy = 1\n`)
      fs.writeFileSync(`${testDir}/handlers/users.ts`, `export const current = 1\n`)

      await Effect.runPromise(
        Effect.provide(
          zodOpenAPIHonoHandler(openAPI, `${testDir}/routes.ts`, undefined, undefined, true),
          NodeFileSystem.layer,
        ),
      )
      expect(fs.readFileSync(`${testDir}/handlers/Users.ts`, 'utf8')).toBe(
        `export const legacy = 1\n`,
      )
      expect(fs.readFileSync(`${testDir}/handlers/users.ts`, 'utf8')).toBe(
        `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getUsersRoute } from '../routes'\n\nexport const current = 1\n\nexport const getUsersRouteHandler: RouteHandler<typeof getUsersRoute> = async (c) => {}\n`,
      )
    },
  )

  it('uses the first file (sorted) when a handler is exported from two files', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': {
          get: { operationId: 'getUsers', responses: { 200: { description: 'OK' } } },
        },
      },
    } as OpenAPI
    fs.mkdirSync(`${testDir}/handlers`, { recursive: true })
    fs.writeFileSync(`${testDir}/handlers/a.ts`, `export const getUsersRouteHandler = 'A'\n`)
    fs.writeFileSync(`${testDir}/handlers/b.ts`, `export const getUsersRouteHandler = 'B'\n`)

    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(openAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/handlers/a.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getUsersRoute } from '../routes'\n\nexport const getUsersRouteHandler = 'A'\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/b.ts`, 'utf8')).toBe(
      `export const getUsersRouteHandler = 'B'\n`,
    )
    expect(fs.existsSync(`${testDir}/handlers/users.ts`)).toBe(false)
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(`export * from './a'\n`)
  })

  it('keeps hand-written handlers split by concern in place instead of re-stubbing them', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/documents/{documentId}': {
          get: {
            operationId: 'readDocument',
            tags: ['documents'],
            responses: { 200: { description: 'OK' } },
          },
        },
        '/documents/{documentId}/shares': {
          get: {
            operationId: 'listDocumentShares',
            tags: ['documents'],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    } as OpenAPI
    fs.mkdirSync(`${testDir}/handlers`, { recursive: true })
    fs.writeFileSync(
      `${testDir}/handlers/documents.ts`,
      `export const getDocumentsDocumentIdRouteHandler = 'REAL IMPLEMENTATION'\n`,
    )
    fs.writeFileSync(
      `${testDir}/handlers/shares.ts`,
      `export const getDocumentsDocumentIdSharesRouteHandler = 'REAL IMPLEMENTATION'\n`,
    )
    fs.writeFileSync(
      `${testDir}/handlers/index.ts`,
      `export * from './documents'\nexport * from './shares'\n`,
    )

    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(openAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/handlers/documents.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getDocumentsDocumentIdRoute } from '../routes'\n\nexport const getDocumentsDocumentIdRouteHandler = 'REAL IMPLEMENTATION'\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/shares.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getDocumentsDocumentIdSharesRoute } from '../routes'\n\nexport const getDocumentsDocumentIdSharesRouteHandler = 'REAL IMPLEMENTATION'\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './documents'\nexport * from './shares'\n`,
    )
  })

  it('leaves files with no route handlers untouched and keeps their barrel export', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/books': {
          get: {
            operationId: 'readBooks',
            tags: ['books'],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    } as OpenAPI
    const legacy = `// Hand-written handler for a route that is intentionally not in the spec.\nexport const legacyRedirectHandler = 'REAL IMPLEMENTATION'\n`
    fs.mkdirSync(`${testDir}/handlers`, { recursive: true })
    fs.writeFileSync(`${testDir}/handlers/legacy.ts`, legacy)
    fs.writeFileSync(`${testDir}/handlers/index.ts`, `export * from './legacy'\n`)

    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(openAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/handlers/legacy.ts`, 'utf8')).toBe(legacy)
    expect(fs.readFileSync(`${testDir}/handlers/books.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getBooksRoute } from '../routes'\n\nexport const getBooksRouteHandler: RouteHandler<typeof getBooksRoute> = async (c) => {}\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './legacy'\nexport * from './books'\n`,
    )
  })

  it('groups routeHandler files by the first path segment, whatever the tags', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/books': {
          get: {
            operationId: 'readBooks',
            tags: ['books'],
            responses: { 200: { description: 'OK' } },
          },
        },
        '/books/{bookId}/reviews': {
          get: {
            operationId: 'readReviews',
            tags: ['reviews'],
            responses: { 200: { description: 'OK' } },
          },
        },
        '/health': {
          get: { operationId: 'health', responses: { 200: { description: 'OK' } } },
        },
      },
    } as OpenAPI

    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(openAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readdirSync(`${testDir}/handlers`).sort()).toStrictEqual([
      'books.ts',
      'health.ts',
      'index.ts',
    ])
    expect(fs.readFileSync(`${testDir}/handlers/books.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getBooksRoute, getBooksBookIdReviewsRoute } from '../routes'\n\nexport const getBooksRouteHandler: RouteHandler<typeof getBooksRoute> = async (c) => {}\n\nexport const getBooksBookIdReviewsRouteHandler: RouteHandler<\n  typeof getBooksBookIdReviewsRoute\n> = async (c) => {}\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/health.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getHealthRoute } from '../routes'\n\nexport const getHealthRouteHandler: RouteHandler<typeof getHealthRoute> = async (c) => {}\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './books'\nexport * from './health'\n`,
    )
  })

  it('reuses an existing file whose name differs only by case', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            operationId: 'getUsers',
            tags: ['users'],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    } as OpenAPI
    fs.mkdirSync(`${testDir}/handlers`, { recursive: true })
    fs.writeFileSync(`${testDir}/handlers/Users.ts`, `export const helper = 1\n`)

    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(openAPI, `${testDir}/routes.ts`, undefined, undefined, true),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readdirSync(`${testDir}/handlers`).sort()).toStrictEqual(['Users.ts', 'index.ts'])
    expect(fs.readFileSync(`${testDir}/handlers/Users.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getUsersRoute } from '../routes'\n\nexport const helper = 1\n\nexport const getUsersRouteHandler: RouteHandler<typeof getUsersRoute> = async (c) => {}\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './Users'\n`,
    )
  })

  it('generates handler for root path', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/': {
          get: { operationId: 'getRoot', responses: { 200: { description: 'OK' } } },
        },
      },
    } as OpenAPI

    await Effect.runPromise(
      Effect.provide(zodOpenAPIHonoHandler(openAPI, `${testDir}/routes.ts`), NodeFileSystem.layer),
    )
    expect(fs.existsSync(`${testDir}/handlers/__root.ts`)).toBe(true)
  })

  // A path whose first segment is {index} used to be written to handlers/index.ts, the path of the barrel itself (#546).
  // 最初のセグメントが {index} のパスは、バレル自身のパスである handlers/index.ts に書かれていた (#546)。
  const indexSegmentOpenAPI = {
    openapi: '3.0.3',
    info: { title: 'Index segment', version: '1' },
    paths: {
      '/pets': {
        get: { responses: { 200: { description: 'OK' } } },
      },
      '/{index}/docs': {
        get: {
          parameters: [{ name: 'index', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'OK' } },
        },
      },
    },
  } as OpenAPI

  it('writes the routeHandler file of the segment index beside the barrel, not over it (#546)', async () => {
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(
          indexSegmentOpenAPI,
          `${testDir}/routes.ts`,
          undefined,
          undefined,
          true,
        ),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readdirSync(`${testDir}/handlers`).sort()).toStrictEqual([
      '__index.ts',
      'index.ts',
      'pets.ts',
    ])
    expect(fs.readFileSync(`${testDir}/handlers/__index.ts`, 'utf8')).toBe(
      `import type { RouteHandler } from '@hono/zod-openapi'\nimport type { getIndexDocsRoute } from '../routes'\n\nexport const getIndexDocsRouteHandler: RouteHandler<typeof getIndexDocsRoute> = async (c) => {}\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './pets'\nexport * from './__index'\n`,
    )
  })

  it('writes the inline file of the segment index beside the barrel, not over it (#546)', async () => {
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(indexSegmentOpenAPI, `${testDir}/routes.ts`),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readdirSync(`${testDir}/handlers`).sort()).toStrictEqual([
      '__index.ts',
      'index.ts',
      'pets.ts',
    ])
    expect(fs.readFileSync(`${testDir}/handlers/__index.ts`, 'utf8')).toBe(
      `import { OpenAPIHono } from '@hono/zod-openapi'\nimport { getIndexDocsRoute } from '../routes'\n\nconst app = new OpenAPIHono()\n\nexport const __indexHandler = app.openapi(getIndexDocsRoute, (c) => {})\n`,
    )
    expect(fs.readFileSync(`${testDir}/handlers/index.ts`, 'utf8')).toBe(
      `export * from './pets'\nexport * from './__index'\n`,
    )
  })

  it('writes the same files on a second run (#546)', async () => {
    const files = ['__index.ts', 'index.ts', 'pets.ts']
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(
          indexSegmentOpenAPI,
          `${testDir}/routes.ts`,
          undefined,
          undefined,
          true,
        ),
        NodeFileSystem.layer,
      ),
    )
    const first = files.map((file) => fs.readFileSync(`${testDir}/handlers/${file}`, 'utf8'))
    await Effect.runPromise(
      Effect.provide(
        zodOpenAPIHonoHandler(
          indexSegmentOpenAPI,
          `${testDir}/routes.ts`,
          undefined,
          undefined,
          true,
        ),
        NodeFileSystem.layer,
      ),
    )
    expect(
      files.map((file) => fs.readFileSync(`${testDir}/handlers/${file}`, 'utf8')),
    ).toStrictEqual(first)
  })
})

/* ─────────────────────────────── defineOpenAPIRouteHandler ───────────────────────────── */

describe('defineOpenAPIRouteHandler', () => {
  // Outside the (bind-mounted, eventually-consistent) workspace: see template tests.
  const testDir = path.join(os.tmpdir(), 'hono-takibi-tmp-define-handler-test')

  beforeEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
    fs.mkdirSync(testDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  it('keeps a hand-written route file in place and groups new routes by tag', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/books': {
          get: {
            operationId: 'readBooks',
            tags: ['books'],
            responses: { 200: { description: 'OK' } },
          },
        },
        '/books/{bookId}/reviews': {
          get: {
            operationId: 'readReviews',
            tags: ['reviews'],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    } as OpenAPI
    fs.mkdirSync(`${testDir}/routes`, { recursive: true })
    fs.writeFileSync(
      `${testDir}/routes/reviews.ts`,
      `export const getBooksBookIdReviewsRoute = 'REAL IMPLEMENTATION'\n`,
    )
    fs.writeFileSync(`${testDir}/routes/index.ts`, `export * from './reviews'\n`)

    await Effect.runPromise(
      Effect.provide(
        defineOpenAPIRouteHandler(openAPI, `${testDir}/index.ts`, `${testDir}/components/index.ts`),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/routes/reviews.ts`, 'utf8')).toBe(
      `import { createRoute, defineOpenAPIRoute } from '@hono/zod-openapi'\n\nexport const getBooksBookIdReviewsRoute = 'REAL IMPLEMENTATION'\n`,
    )
    expect(fs.readFileSync(`${testDir}/routes/books.ts`, 'utf8')).toBe(
      `import { createRoute, defineOpenAPIRoute } from '@hono/zod-openapi'\n\nexport const getBooksRoute = defineOpenAPIRoute({\n  route: createRoute({\n    method: 'get',\n    path: '/books',\n    tags: ['books'],\n    operationId: 'readBooks',\n    responses: { 200: { description: 'OK' } },\n  }),\n  handler: async (c) => {},\n  addRoute: true,\n})\n`,
    )
    expect(fs.readFileSync(`${testDir}/routes/index.ts`, 'utf8')).toBe(
      `export * from './reviews'\nexport * from './books'\n`,
    )
  })

  // routes/index.ts is the barrel of the route files, so the segment index is written to routes/__index.ts (#546).
  // routes/index.ts はルートファイルのバレルなので、セグメント index は routes/__index.ts に書かれる (#546)。
  it('writes the route file of the segment index beside the barrel, not over it (#546)', async () => {
    const openAPI = {
      openapi: '3.1.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/pets': { get: { responses: { 200: { description: 'OK' } } } },
        '/index/docs': { get: { responses: { 200: { description: 'OK' } } } },
      },
    } as OpenAPI

    await Effect.runPromise(
      Effect.provide(
        defineOpenAPIRouteHandler(openAPI, `${testDir}/index.ts`, `${testDir}/components/index.ts`),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readdirSync(`${testDir}/routes`).sort()).toStrictEqual([
      '__index.ts',
      'index.ts',
      'pets.ts',
    ])
    expect(fs.readFileSync(`${testDir}/routes/__index.ts`, 'utf8')).toBe(
      `import { createRoute, defineOpenAPIRoute } from '@hono/zod-openapi'\n\nexport const getIndexDocsRoute = defineOpenAPIRoute({\n  route: createRoute({\n    method: 'get',\n    path: '/index/docs',\n    responses: { 200: { description: 'OK' } },\n  }),\n  handler: async (c) => {},\n  addRoute: true,\n})\n`,
    )
    expect(fs.readFileSync(`${testDir}/routes/index.ts`, 'utf8')).toBe(
      `export * from './pets'\nexport * from './__index'\n`,
    )
  })
})

describe('handlerGroupOf', () => {
  // The file is named in kebab case; the group stays an identifier in camel case.
  // ファイル名は kebab-case でも、グループは camelCase の識別子のままになる。
  it.concurrent('is in camel case, though the file is named in kebab case', () => {
    expect(handlerGroupOf('/real-time-events/{id}')).toBe('realTimeEvents')
    expect(handlerGroupOf('/v2-public/ping')).toBe('v2Public')
    expect(handlerGroupOf('/')).toBe('__root')
    expect(handlerGroupOf('/delete')).toBe('__delete')
  })

  // /books names books.
  // /books は books を指す。
  it.concurrent('is the first segment of the path', () => {
    expect(handlerGroupOf('/books')).toBe('books')
  })

  // A share of an item is an item.
  // item の share は、item に属する。
  it.concurrent('is the first segment, however deep the path', () => {
    expect(handlerGroupOf('/items/{id}/shares')).toBe('items')
  })

  // The name a handler file of the segment takes.
  // そのセグメントのハンドラーファイルが取る名前になる。
  it.concurrent('is the camel-case name of a segment that is no identifier', () => {
    expect(handlerGroupOf('/v2-public/ping')).toBe('v2Public')
    expect(handlerGroupOf('/user.profile/me')).toBe('userProfile')
  })

  // The root goes by its handler file, __root, which no resource can be named.
  // ルートはハンドラーファイルと同じ __root になる。資源にはこの名前を付けられない。
  it.concurrent('is __root for the root', () => {
    expect(handlerGroupOf('/')).toBe('__root')
  })

  // The segment index goes by its handler file, __index: index.ts is the barrel (#546).
  // セグメント index はハンドラーファイルと同じ __index になる。index.ts はバレルである (#546)。
  it.concurrent('is __index for the segment index', () => {
    expect(handlerGroupOf('/index/docs')).toBe('__index')
    expect(handlerGroupOf('/{index}/docs')).toBe('__index')
  })

  // /api/status is the group api: the entry then names the routes of no group api_.
  // /api/status は api グループになる。その場合、どのグループにも属さないルートは api_ になる。
  it.concurrent('is api for /api', () => {
    expect(handlerGroupOf('/api/status')).toBe('api')
  })

  // /client is a group of its own: its typed client is clientClient.
  // /client は独立したグループである。その型付きクライアントは clientClient になる。
  it.concurrent('is client for /client', () => {
    expect(handlerGroupOf('/client/me')).toBe('client')
  })

  // /delete cannot be declared, and is prefixed like the root.
  // /delete は変数として宣言できないため、ルートと同じ接頭辞が付く。
  it.concurrent('is __delete for a segment that is a word of the language', () => {
    expect(handlerGroupOf('/delete')).toBe('__delete')
  })

  // A segment written in capitals goes by its words, as its handler file does.
  // 大文字で書かれたセグメントは、ハンドラーファイルと同じく単語ごとの名前になる。
  it.concurrent('is api for /API', () => {
    expect(handlerGroupOf('/API/status')).toBe('api')
  })
})

describe('appGroups', () => {
  const ok = { '200': { description: 'OK' } }
  // `/` is the group `__root`, and `/api/status` the group `api`.
  // `/` は `__root` グループ、`/api/status` は `api` グループになる。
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

  // The groups, as the merge of the entry asks for them: by path, or by handler file.
  // エントリのマージが求める形のグループ。パスによるものと、ハンドラーファイルによるもの。
  it('lists the groups of a split app', () => {
    expect(appGroups(spec, false, undefined, true)).toStrictEqual([
      '__root',
      'books',
      'v2Public',
      'api',
    ])
    expect(appGroups(spec, true, undefined, true)).toStrictEqual([
      '__root',
      'books',
      'v2Public',
      'api',
    ])
    expect(appGroups(spec, true, ['books.ts', '__root.ts'], true)).toStrictEqual([
      'books',
      '__root',
    ])
    expect(appGroups(spec, false, undefined, false)).toStrictEqual([])
  })

  // routes.ts declares no route for `POST /pets` nor for `/owners` (#545).
  // routes.ts は `POST /pets` と `/owners` のルートを宣言しない(#545)。
  it.concurrent('lists no group of an operation without responses', () => {
    const noResponses = {
      openapi: '3.1.0',
      info: { title: 'No responses', version: '1' },
      paths: {
        '/pets': {
          get: { operationId: 'listPets', responses: { '200': { description: 'OK' } } },
          post: { operationId: 'createPet' },
        },
        '/owners': { post: { operationId: 'createOwner' } },
      },
    } as OpenAPI
    expect(appGroups(noResponses, false, undefined, true)).toStrictEqual(['pets'])
  })
})
