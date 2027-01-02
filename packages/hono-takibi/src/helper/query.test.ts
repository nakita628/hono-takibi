import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

import { hooks } from '../core/hooks/index.js'
import { generate } from '../generate/index.js'
import type { OpenAPI } from '../openapi/index.js'
import { makeQueryHooks } from './query.js'

const hookLibraries = [
  'swr',
  'tanstack-query',
  'preact-query',
  'solid-query',
  'vue-query',
  'svelte-query',
  'angular-query',
] as const

const defaultConfig = {
  packageName: '@tanstack/react-query',
  frameworkName: 'TanStack Query',
  hookPrefix: 'use',
  queryFn: 'useQuery',
  mutationFn: 'useMutation',
  useQueryOptionsType: 'UseQueryOptions',
  useMutationOptionsType: 'UseMutationOptions',
}

const minimalGetOpenAPI = {
  openapi: '3.0.0' as const,
  info: { title: 'Test', version: '1.0.0' },
  paths: {
    '/users': {
      get: {
        operationId: 'getUsers',
        responses: { '200': { description: 'Success' } },
      },
    },
  },
} as OpenAPI

const minimalPostOpenAPI = {
  openapi: '3.0.0' as const,
  info: { title: 'Test', version: '1.0.0' },
  paths: {
    '/users': {
      post: {
        operationId: 'createUser',
        responses: { '201': { description: 'Created' } },
      },
    },
  },
} as OpenAPI

// The key getters that take no args, as `name → [key]`: every prefix getter and the
// getters of the operations without parameters.
function keyGetters(code: string) {
  return [...code.matchAll(/export function (get\w*Key\d*)\(\)\s*\{\s*return \[([^\]]*)\]/gu)].map(
    (match) => `${match[1]} → [${match[2]}]`,
  )
}

// The first two elements shared by an operation's keys, in document order.
function operationKeyHeads(code: string) {
  return [...code.matchAll(/return \['([^']*)', '([^']*)'/gu)].map(([, prefix, route]) => [
    prefix,
    route,
  ])
}

// Every function the file declares at its top level, in the order it declares them.
function declaredFunctions(code: string) {
  return [...code.matchAll(/^export function (\w+)/gmu)].map((match) => match[1])
}

describe('Query Hook Generation Shared Module', () => {
  describe('makeQueryHooks - error cases', () => {
    it.concurrent('should return error when paths property is missing', async () => {
      const result = await Effect.runPromise(
        Effect.flip(
          Effect.provide(
            makeQueryHooks(
              { openapi: '3.0.0', info: { title: 'Test', version: '1.0.0' } } as unknown as OpenAPI,
              '/tmp/test.ts',
              './client',
              defaultConfig,
            ),
            NodeFileSystem.layer,
          ),
        ),
      )
      expect(result.message).toBe('Invalid OpenAPI paths')
    })

    it.concurrent('should return error when paths is null', async () => {
      const result = await Effect.runPromise(
        Effect.flip(
          Effect.provide(
            makeQueryHooks(
              {
                openapi: '3.0.0',
                info: { title: 'Test', version: '1.0.0' },
                paths: null as unknown as OpenAPI['paths'],
              },
              '/tmp/test.ts',
              './client',
              defaultConfig,
            ),
            NodeFileSystem.layer,
          ),
        ),
      )
      expect(result.message).toBe('Invalid OpenAPI paths')
    })

    it.concurrent('should return error when paths is a string', async () => {
      const result = await Effect.runPromise(
        Effect.flip(
          Effect.provide(
            makeQueryHooks(
              {
                openapi: '3.0.0',
                info: { title: 'Test', version: '1.0.0' },
                paths: 'invalid' as unknown as OpenAPI['paths'],
              },
              '/tmp/test.ts',
              './client',
              defaultConfig,
            ),
            NodeFileSystem.layer,
          ),
        ),
      )
      expect(result.message).toBe('Invalid OpenAPI paths')
    })

    it.concurrent('should return error when paths is an array', async () => {
      const result = await Effect.runPromise(
        Effect.flip(
          Effect.provide(
            makeQueryHooks(
              {
                openapi: '3.0.0',
                info: { title: 'Test', version: '1.0.0' },
                paths: [] as unknown as OpenAPI['paths'],
              },
              '/tmp/test.ts',
              './client',
              defaultConfig,
            ),
            NodeFileSystem.layer,
          ),
        ),
      )
      expect(result.message).toBe('Invalid OpenAPI paths')
    })
  })

  describe('makeQueryHooks - success cases', () => {
    const testDir = 'test-query-hooks'

    beforeEach(() => {
      fs.mkdirSync(testDir, { recursive: true })
    })

    afterEach(() => {
      fs.rmSync(testDir, { recursive: true, force: true })
    })

    it('should generate ok: true with correct value message for GET endpoint', async () => {
      const output = `${testDir}/hooks.ts`
      const result = await Effect.runPromise(
        Effect.provide(
          makeQueryHooks(minimalGetOpenAPI, output, './client', defaultConfig),
          NodeFileSystem.layer,
        ),
      )
      expect(result).toBe(`Generated tanstack-query hooks written to ${output}`)
    })

    it('should generate ok: true with correct value message for POST endpoint (mutation)', async () => {
      const output = `${testDir}/hooks.ts`
      const result = await Effect.runPromise(
        Effect.provide(
          makeQueryHooks(minimalPostOpenAPI, output, './client', defaultConfig),
          NodeFileSystem.layer,
        ),
      )
      expect(result).toBe(`Generated tanstack-query hooks written to ${output}`)
    })

    it('should use custom frameworkName in value message', async () => {
      const output = `${testDir}/hooks.ts`
      const customConfig = {
        ...defaultConfig,
        frameworkName: 'SWR',
      }
      const result = await Effect.runPromise(
        Effect.provide(
          makeQueryHooks(minimalGetOpenAPI, output, './client', customConfig),
          NodeFileSystem.layer,
        ),
      )
      expect(result).toBe(`Generated swr hooks written to ${output}`)
    })
  })

  // #536: the prefix getters (`get<Prefix>Key`) and the operations' key getters share the
  // `get…Key` names. The operations keep theirs; a prefix getter whose name is taken is
  // numbered, so the hooks file declares each name once.
  describe('makeQueryHooks - key getter names', () => {
    const testDir = 'test-query-hooks-key-names'
    const collidingOpenAPI = {
      openapi: '3.1.0' as const,
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/': { get: { responses: { '200': { description: 'ok' } } } },
        '/get/ast': { get: { responses: { '200': { description: 'ok' } } } },
        '/get-query/ast': { get: { responses: { '200': { description: 'ok' } } } },
        '/query/ast': { get: { responses: { '200': { description: 'ok' } } } },
        '/_alias': { get: { responses: { '200': { description: 'ok' } } } },
        '/{alias}/settings': {
          get: {
            parameters: [{ name: 'alias', in: 'path', required: true, schema: { type: 'string' } }],
            responses: { '200': { description: 'ok' } },
          },
        },
      },
    } as OpenAPI

    beforeEach(() => {
      fs.mkdirSync(testDir, { recursive: true })
    })

    afterEach(() => {
      fs.rmSync(testDir, { recursive: true, force: true })
    })

    it.each(hookLibraries)(
      '%s numbers prefixes that collide with operations or other prefixes',
      async (library) => {
        const output = `${testDir}/hooks.ts`
        await Effect.runPromise(
          Effect.provide(
            hooks(collidingOpenAPI, output, './client', library),
            NodeFileSystem.layer,
          ),
        )
        const suffix = library === 'swr' ? 'Key' : 'QueryKey'
        expect(keyGetters(fs.readFileSync(output, 'utf8'))).toStrictEqual([
          "getAliasKey → ['_alias']",
          library === 'swr' ? "getGetKey2 → ['get']" : "getGetKey → ['get']",
          library === 'swr' ? "getGetQueryKey → ['get-query']" : "getGetQueryKey2 → ['get-query']",
          "getQueryKey → ['query']",
          "getAliasKey2 → ['{alias}']",
          `getGet${suffix} → ['', '/']`,
          `getGetGetAst${suffix} → ['get', '/get/ast']`,
          `getGetGetQueryAst${suffix} → ['get-query', '/get-query/ast']`,
          `getGetQueryAst${suffix} → ['query', '/query/ast']`,
          `getGetAlias${suffix} → ['_alias', '/_alias']`,
        ])
      },
    )
  })

  // #771, #828: a prefix getter and the operations under it share the first segment
  // of the original OpenAPI path, including every template expression.
  describe('makeQueryHooks - prefix key values', () => {
    const testDir = 'test-query-hooks-prefix-values'
    const openAPI = {
      openapi: '3.1.0' as const,
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/{tenant}/reports': {
          get: {
            parameters: [
              { name: 'tenant', in: 'path', required: true, schema: { type: 'string' } },
            ],
            responses: { '200': { description: 'ok' } },
          },
        },
        '/{section}.{format}': {
          get: {
            parameters: [
              { name: 'section', in: 'path', required: true, schema: { type: 'string' } },
              { name: 'format', in: 'path', required: true, schema: { type: 'string' } },
            ],
            responses: { '200': { description: 'ok' } },
          },
        },
        '/v{version}/items': {
          get: {
            parameters: [
              { name: 'version', in: 'path', required: true, schema: { type: 'string' } },
            ],
            responses: { '200': { description: 'ok' } },
          },
        },
        '/users/{id}': {
          get: {
            parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
            responses: { '200': { description: 'ok' } },
          },
        },
      },
    } as OpenAPI

    beforeEach(() => {
      fs.mkdirSync(testDir, { recursive: true })
    })

    afterEach(() => {
      fs.rmSync(testDir, { recursive: true, force: true })
    })

    it.each(hookLibraries)(
      '%s keeps OpenAPI templates in prefix and operation keys',
      async (library) => {
        const output = `${testDir}/hooks.ts`
        await Effect.runPromise(
          Effect.provide(hooks(openAPI, output, './client', library), NodeFileSystem.layer),
        )
        const code = fs.readFileSync(output, 'utf8')
        expect(keyGetters(code)).toStrictEqual([
          "getUsersKey → ['users']",
          "getVVersionKey → ['v{version}']",
          "getSectionFormatKey → ['{section}.{format}']",
          "getTenantKey → ['{tenant}']",
        ])
        expect(operationKeyHeads(code)).toStrictEqual([
          ['{tenant}', '/{tenant}/reports'],
          ['{section}.{format}', '/{section}.{format}'],
          ['v{version}', '/v{version}/items'],
          ['users', '/users/{id}'],
        ])
      },
    )

    it('keeps distinct prefixes when a parameter holds a slash', async () => {
      const output = `${testDir}/hooks.ts`
      const slashOpenAPI = {
        openapi: '3.1.0' as const,
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/{a/b}/c': {
            get: {
              parameters: [{ name: 'a/b', in: 'path', required: true, schema: { type: 'string' } }],
              responses: { '200': { description: 'ok' } },
            },
          },
          '/{a/d}/e': {
            get: {
              parameters: [{ name: 'a/d', in: 'path', required: true, schema: { type: 'string' } }],
              responses: { '200': { description: 'ok' } },
            },
          },
          '/{a': { get: { responses: { '200': { description: 'ok' } } } },
        },
      } as OpenAPI
      await Effect.runPromise(
        Effect.provide(
          makeQueryHooks(slashOpenAPI, output, './client', defaultConfig),
          NodeFileSystem.layer,
        ),
      )
      const code = fs.readFileSync(output, 'utf8')
      expect(keyGetters(code)).toStrictEqual([
        "getAKey → ['{a']",
        "getABKey → ['{a/b}']",
        "getADKey → ['{a/d}']",
        "getGetAQueryKey → ['{a', '/{a']",
      ])
      expect(operationKeyHeads(code)).toStrictEqual([
        ['{a/b}', '/{a/b}/c'],
        ['{a/d}', '/{a/d}/e'],
        ['{a', '/{a'],
      ])
    })
  })

  // #596, #829: keeping the method distinguishes POST /users from GET /post/users.
  // A path ending in /infinite or /suspense can still match a hook variant.
  describe('makeQueryHooks - names shared between operations', () => {
    const testDir = 'test-query-hooks-operation-names'
    const ok = { responses: { '200': { description: 'ok' } } }
    const collidingOpenAPI = {
      openapi: '3.1.0' as const,
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/users': { get: { 'x-pagination': true, ...ok }, post: ok },
        '/post/users': { get: ok },
        '/suspense/users': { get: ok },
        '/users/suspense': { get: ok },
        '/users/infinite': { get: { 'x-pagination': true, ...ok } },
      },
    } as OpenAPI

    beforeEach(() => {
      fs.mkdirSync(testDir, { recursive: true })
    })

    afterEach(() => {
      fs.rmSync(testDir, { recursive: true, force: true })
    })

    it.each(hookLibraries)(
      '%s keeps the HTTP method and key suffix even when hook names collide',
      async (library) => {
        const output = `${testDir}/hooks.ts`
        await Effect.runPromise(
          Effect.provide(
            hooks(collidingOpenAPI, output, './client', library),
            NodeFileSystem.layer,
          ),
        )
        const query = library === 'swr' ? 'Key' : 'QueryKey'
        const mutation = library === 'swr' ? 'Key' : 'MutationKey'
        expect(keyGetters(fs.readFileSync(output, 'utf8'))).toStrictEqual([
          "getPostKey → ['post']",
          "getSuspenseKey → ['suspense']",
          "getUsersKey → ['users']",
          `getGetUsers${query} → ['users', '/users']`,
          `getGetUsersInfinite${query} → ['users', '/users', 'infinite']`,
          `getPostUsers${mutation} → ['users', '/users', 'POST']`,
          `getGetPostUsers${query} → ['post', '/post/users']`,
          `getGetSuspenseUsers${query} → ['suspense', '/suspense/users']`,
          `getGetUsersSuspense${query} → ['users', '/users/suspense']`,
          `getGetUsersInfinite2${query} → ['users', '/users/infinite']`,
          `getGetUsersInfinite2Infinite${query} → ['users', '/users/infinite', 'infinite']`,
        ])
      },
    )

    it.each(hookLibraries)(
      '%s numbers the paginated hooks and getters when /users/infinite comes first',
      async (library) => {
        const output = `${testDir}/hooks.ts`
        const spec = {
          ...collidingOpenAPI,
          paths: {
            '/users/infinite': { get: ok },
            '/post/users': { get: ok },
            '/users': { get: { 'x-pagination': true, ...ok }, post: ok },
          },
        } as OpenAPI
        await Effect.runPromise(
          Effect.provide(hooks(spec, output, './client', library), NodeFileSystem.layer),
        )
        const query = library === 'swr' ? 'Key' : 'QueryKey'
        const mutation = library === 'swr' ? 'Key' : 'MutationKey'
        const code = fs.readFileSync(output, 'utf8')
        const prefix =
          library === 'angular-query'
            ? 'inject'
            : library === 'solid-query' || library === 'svelte-query'
              ? 'create'
              : 'use'
        const suspense = library === 'tanstack-query' || library === 'preact-query'
        const swr = library === 'swr'
        expect(
          declaredFunctions(code).filter((name) => name?.startsWith(prefix) === true),
        ).toStrictEqual([
          `${prefix}GetUsersInfinite`,
          ...(suspense ? ['useGetUsersInfiniteSuspense'] : []),
          ...(swr ? ['useImmutableGetUsersInfinite'] : []),
          `${prefix}GetPostUsers`,
          ...(suspense ? ['useGetPostUsersSuspense'] : []),
          ...(swr ? ['useImmutableGetPostUsers'] : []),
          `${prefix}GetUsers2`,
          ...(suspense ? ['useGetUsers2Suspense'] : []),
          ...(swr ? ['useImmutableGetUsers2'] : []),
          `${prefix}GetUsers2Infinite`,
          ...(suspense ? ['useGetUsers2SuspenseInfinite'] : []),
          `${prefix}PostUsers`,
        ])
        expect(keyGetters(code)).toStrictEqual([
          "getPostKey → ['post']",
          "getUsersKey → ['users']",
          `getGetUsersInfinite${query} → ['users', '/users/infinite']`,
          `getGetPostUsers${query} → ['post', '/post/users']`,
          `getGetUsers2${query} → ['users', '/users']`,
          `getGetUsers2Infinite${query} → ['users', '/users', 'infinite']`,
          `getPostUsers${mutation} → ['users', '/users', 'POST']`,
        ])
      },
    )

    it('keeps the imported useQuery available for QUERY /', async () => {
      const output = `${testDir}/hooks.ts`
      const spec = {
        openapi: '3.2.0',
        info: { title: 'Root', version: '1.0.0' },
        paths: { '/': { query: ok } },
      } as OpenAPI
      await Effect.runPromise(
        Effect.provide(hooks(spec, output, './client', 'tanstack-query'), NodeFileSystem.layer),
      )
      expect(declaredFunctions(fs.readFileSync(output, 'utf8'))).toStrictEqual([
        'getQueryQueryKey',
        'getQuery2QueryOptions',
        'useQuery2',
        'useQuery2Suspense',
      ])
    })

    it('numbers TanStack hooks and options independently of the key getters', async () => {
      const output = `${testDir}/hooks.ts`
      await Effect.runPromise(
        Effect.provide(
          makeQueryHooks(collidingOpenAPI, output, './client', {
            ...defaultConfig,
            suspenseQueryFn: 'useSuspenseQuery',
            useSuspenseQueryOptionsType: 'UseSuspenseQueryOptions',
            infiniteQueryFn: 'useInfiniteQuery',
            useInfiniteQueryOptionsType: 'UseInfiniteQueryOptions',
          }),
          NodeFileSystem.layer,
        ),
      )
      expect(declaredFunctions(fs.readFileSync(output, 'utf8'))).toStrictEqual([
        'getPostKey',
        'getSuspenseKey',
        'getUsersKey',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'useGetUsers',
        'useGetUsersSuspense',
        'getGetUsersInfiniteQueryKey',
        'getGetUsersInfiniteQueryOptions',
        'useGetUsersInfinite',
        'getPostUsersMutationKey',
        'getPostUsersMutationOptions',
        'usePostUsers',
        'getGetPostUsersQueryKey',
        'getGetPostUsersQueryOptions',
        'useGetPostUsers',
        'useGetPostUsersSuspense',
        'getGetSuspenseUsersQueryKey',
        'getGetSuspenseUsersQueryOptions',
        'useGetSuspenseUsers',
        'useGetSuspenseUsersSuspense',
        'getGetUsersSuspenseQueryKey',
        'getGetUsersSuspense2QueryOptions',
        'useGetUsersSuspense2',
        'useGetUsersSuspense2Suspense',
        'getGetUsersInfinite2QueryKey',
        'getGetUsersInfinite2QueryOptions',
        'useGetUsersInfinite2',
        'useGetUsersInfinite2Suspense',
        'getGetUsersInfinite2InfiniteQueryKey',
        'getGetUsersInfinite2InfiniteQueryOptions',
        'useGetUsersInfinite2Infinite',
      ])
    })

    it('numbers only the path matching the SWR infinite hook and key', async () => {
      const output = `${testDir}/hooks.ts`
      await Effect.runPromise(
        Effect.provide(
          makeQueryHooks(collidingOpenAPI, output, './client', {
            ...defaultConfig,
            packageName: 'swr',
            frameworkName: 'SWR',
            queryFn: 'useSWR',
            mutationFn: 'useSWRMutation',
            isSWR: true,
          }),
          NodeFileSystem.layer,
        ),
      )
      expect(declaredFunctions(fs.readFileSync(output, 'utf8'))).toStrictEqual([
        'getPostKey',
        'getSuspenseKey',
        'getUsersKey',
        'getGetUsersKey',
        'useGetUsers',
        'getGetUsersInfiniteKey',
        'useGetUsersInfinite',
        'getPostUsersKey',
        'usePostUsers',
        'getGetPostUsersKey',
        'useGetPostUsers',
        'getGetSuspenseUsersKey',
        'useGetSuspenseUsers',
        'getGetUsersSuspenseKey',
        'useGetUsersSuspense',
        'getGetUsersInfinite2Key',
        'useGetUsersInfinite2',
        'getGetUsersInfinite2InfiniteKey',
        'useGetUsersInfinite2Infinite',
      ])
    })
  })
})

describe('204/205 No Content query responses', () => {
  const testDir = 'tmp-test-no-content-query'
  const noContentOpenAPI = {
    openapi: '3.1.0' as const,
    info: { title: 'Stars', version: '1.0.0' },
    paths: {
      '/starred/{repo}': {
        get: {
          operationId: 'checkStarred',
          parameters: [{ name: 'repo', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '204': { description: 'Starred' },
            '404': { description: 'Not starred' },
          },
        },
        delete: {
          operationId: 'unstar',
          parameters: [{ name: 'repo', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '204': { description: 'Unstarred' } },
        },
      },
      '/reset': {
        get: {
          operationId: 'getReset',
          responses: { '205': { description: 'Reset Content' } },
        },
      },
    },
  } as OpenAPI

  beforeEach(() => {
    fs.mkdirSync(testDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  it('coalesces parseResponse to null and excludes undefined in TanStack Query hooks', async () => {
    const output = `${testDir}/tanstack.ts`
    await Effect.runPromise(
      Effect.provide(
        makeQueryHooks(noContentOpenAPI, output, './client', {
          ...defaultConfig,
          hasQueryOptionsHelper: true,
          hasMutationOptionsHelper: true,
        }),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(output, 'utf8'))
      .toBe(`import { useQuery, useMutation, queryOptions, mutationOptions } from '@tanstack/react-query'
import type { UseQueryOptions, UseMutationOptions } from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from './client'

export function getResetKey() {
  return ['reset'] as const
}

export function getStarredKey() {
  return ['starred'] as const
}

export function getGetStarredRepoQueryKey(
  args: InferRequestType<(typeof client.starred)[':repo']['$get']>,
) {
  return ['starred', '/starred/{repo}', args] as const
}

export function getGetStarredRepoQueryOptions<
  TData = Exclude<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$get']>>>
      >
    >,
    undefined
  > | null,
  TError = unknown,
>(
  args: InferRequestType<(typeof client.starred)[':repo']['$get']>,
  options?: ClientRequestOptions,
) {
  return queryOptions<
    Exclude<
      Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$get']>>>
        >
      >,
      undefined
    > | null,
    TError,
    TData,
    ReturnType<typeof getGetStarredRepoQueryKey>
  >({
    queryKey: getGetStarredRepoQueryKey(args),
    async queryFn({ signal }) {
      return (
        (await parseResponse(
          client.starred[':repo'].$get(args, { ...options, init: { ...options?.init, signal } }),
        )) ?? null
      )
    },
  })
}

export function useGetStarredRepo<
  TData = Exclude<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$get']>>>
      >
    >,
    undefined
  > | null,
  TError = unknown,
>(
  args: InferRequestType<(typeof client.starred)[':repo']['$get']>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Exclude<
          Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$get']>>>
            >
          >,
          undefined
        > | null,
        TError,
        TData,
        ReturnType<typeof getGetStarredRepoQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery({
    ...getGetStarredRepoQueryOptions<TData, TError>(args, clientOptions),
    ...queryOptions,
  })
}

export function getDeleteStarredRepoMutationKey() {
  return ['starred', '/starred/{repo}', 'DELETE'] as const
}

export function getDeleteStarredRepoMutationOptions<TError = unknown, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$delete']>>>
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.starred)[':repo']['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteStarredRepoMutationKey(),
    async mutationFn(args: InferRequestType<(typeof client.starred)[':repo']['$delete']>) {
      return parseResponse(client.starred[':repo'].$delete(args, options))
    },
  })
}

export function useDeleteStarredRepo<TError = unknown, TOnMutateResult = unknown>(options?: {
  mutation?: Omit<
    UseMutationOptions<
      | Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$delete']>>>
          >
        >
      | undefined,
      TError,
      InferRequestType<(typeof client.starred)[':repo']['$delete']>,
      TOnMutateResult
    >,
    'mutationFn'
  >
  options?: ClientRequestOptions
}) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getDeleteStarredRepoMutationOptions<TError, TOnMutateResult>(
    clientOptions,
  )
  return useMutation({
    ...mutationOptions,
    ...mutationDefaults,
    mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
  })
}

export function getGetResetQueryKey() {
  return ['reset', '/reset'] as const
}

export function getGetResetQueryOptions<
  TData = Exclude<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.reset.$get>>>>>,
    undefined
  > | null,
  TError = unknown,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Exclude<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.reset.$get>>>>>,
      undefined
    > | null,
    TError,
    TData,
    ReturnType<typeof getGetResetQueryKey>
  >({
    queryKey: getGetResetQueryKey(),
    async queryFn({ signal }) {
      return (
        (await parseResponse(
          client.reset.$get(undefined, { ...options, init: { ...options?.init, signal } }),
        )) ?? null
      )
    },
  })
}

export function useGetReset<
  TData = Exclude<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.reset.$get>>>>>,
    undefined
  > | null,
  TError = unknown,
>(options?: {
  query?: Omit<
    UseQueryOptions<
      Exclude<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.reset.$get>>>>>,
        undefined
      > | null,
      TError,
      TData,
      ReturnType<typeof getGetResetQueryKey>
    >,
    'queryKey' | 'queryFn'
  >
  options?: ClientRequestOptions
}) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery({ ...getGetResetQueryOptions<TData, TError>(clientOptions), ...queryOptions })
}
`)
  })

  it('coalesces parseResponse to null for Vue Query (reactive args + inline hook)', async () => {
    const output = `${testDir}/vue.ts`
    await Effect.runPromise(
      Effect.provide(
        makeQueryHooks(noContentOpenAPI, output, './client', {
          packageName: '@tanstack/vue-query',
          frameworkName: 'Vue Query',
          hookPrefix: 'use',
          queryFn: 'useQuery',
          mutationFn: 'useMutation',
          useQueryOptionsType: 'UseQueryOptions',
          useMutationOptionsType: 'UseMutationOptions',
          isVueQuery: true,
          hasQueryOptionsHelper: true,
        }),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(output, 'utf8'))
      .toBe(`import { useQuery, useMutation, queryOptions } from '@tanstack/vue-query'
import type { UseQueryOptions, UseMutationOptions } from '@tanstack/vue-query'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from './client'

export function getResetKey() {
  return ['reset'] as const
}

export function getStarredKey() {
  return ['starred'] as const
}

export function getGetStarredRepoQueryKey(
  args: MaybeRefOrGetter<InferRequestType<(typeof client.starred)[':repo']['$get']>>,
) {
  return ['starred', '/starred/{repo}', toValue(args)] as const
}

export function getGetStarredRepoQueryOptions(
  args: MaybeRefOrGetter<InferRequestType<(typeof client.starred)[':repo']['$get']>>,
  options?: ClientRequestOptions,
) {
  return queryOptions({
    queryKey: computed(() => getGetStarredRepoQueryKey(args)),
    async queryFn({ signal }) {
      return (
        (await parseResponse(
          client.starred[':repo'].$get(toValue(args), {
            ...options,
            init: { ...options?.init, signal },
          }),
        )) ?? null
      )
    },
  })
}

export function useGetStarredRepo<
  TData = Exclude<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$get']>>>
      >
    >,
    undefined
  > | null,
  TError = unknown,
>(
  args: MaybeRefOrGetter<InferRequestType<(typeof client.starred)[':repo']['$get']>>,
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Exclude<
            Awaited<
              ReturnType<
                typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$get']>>>
              >
            >,
            undefined
          > | null,
          TError,
          TData,
          Exclude<
            Awaited<
              ReturnType<
                typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$get']>>>
              >
            >,
            undefined
          > | null,
          ReturnType<typeof getGetStarredRepoQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Exclude<
      Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$get']>>>
        >
      >,
      undefined
    > | null,
    TError,
    TData,
    ReturnType<typeof getGetStarredRepoQueryKey>
  >({
    ...queryOptions,
    queryKey: computed(() => getGetStarredRepoQueryKey(args)),
    async queryFn({ signal }) {
      return (
        (await parseResponse(
          client.starred[':repo'].$get(toValue(args), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )) ?? null
      )
    },
  })
}

export function getDeleteStarredRepoMutationKey() {
  return ['starred', '/starred/{repo}', 'DELETE'] as const
}

export function getDeleteStarredRepoMutationOptions(options?: ClientRequestOptions) {
  return {
    mutationKey: getDeleteStarredRepoMutationKey(),
    async mutationFn(args: InferRequestType<(typeof client.starred)[':repo']['$delete']>) {
      return parseResponse(client.starred[':repo'].$delete(args, options))
    },
  }
}

export function useDeleteStarredRepo<TError = unknown, TOnMutateResult = unknown>(options?: {
  mutation?: Omit<
    Extract<
      UseMutationOptions<
        | Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.starred)[':repo']['$delete']>>>
            >
          >
        | undefined,
        TError,
        InferRequestType<(typeof client.starred)[':repo']['$delete']>,
        TOnMutateResult
      >,
      { mutationFn?: unknown }
    >,
    'mutationFn'
  >
  options?: ClientRequestOptions
}) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getDeleteStarredRepoMutationOptions(clientOptions)
  return useMutation({
    ...mutationOptions,
    ...mutationDefaults,
    mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
  })
}

export function getGetResetQueryKey() {
  return ['reset', '/reset'] as const
}

export function getGetResetQueryOptions(options?: ClientRequestOptions) {
  return queryOptions({
    queryKey: getGetResetQueryKey(),
    async queryFn({ signal }) {
      return (
        (await parseResponse(
          client.reset.$get(undefined, { ...options, init: { ...options?.init, signal } }),
        )) ?? null
      )
    },
  })
}

export function useGetReset<
  TData = Exclude<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.reset.$get>>>>>,
    undefined
  > | null,
  TError = unknown,
>(options?: {
  query?: Omit<
    Extract<
      UseQueryOptions<
        Exclude<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.reset.$get>>>>>,
          undefined
        > | null,
        TError,
        TData,
        Exclude<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.reset.$get>>>>>,
          undefined
        > | null,
        ReturnType<typeof getGetResetQueryKey>
      >,
      { queryKey: unknown }
    >,
    'queryKey' | 'queryFn'
  >
  options?: ClientRequestOptions
}) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Exclude<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.reset.$get>>>>>,
      undefined
    > | null,
    TError,
    TData,
    ReturnType<typeof getGetResetQueryKey>
  >({
    ...queryOptions,
    queryKey: getGetResetQueryKey(),
    async queryFn({ signal }) {
      return (
        (await parseResponse(
          client.reset.$get(undefined, {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )) ?? null
      )
    },
  })
}
`)
  })
})

describe('204 alongside a 200 JSON body on a paginated GET', () => {
  const testDir = path.resolve('tmp-test-no-content-pagination')
  // The generated hooks import '@tanstack/react-query', which the integration suite installs.
  const testPackageNodeModules = path.resolve(import.meta.dirname, '../../../../test/node_modules')
  const tsc = path.join(testPackageNodeModules, 'typescript', 'lib', 'tsc.js')

  const paginatedOpenAPI = {
    openapi: '3.1.0',
    info: { title: 'Pages', version: '1.0.0' },
    paths: {
      '/pages': {
        get: {
          operationId: 'listPages',
          'x-pagination': true,
          parameters: [{ name: 'page', in: 'query', required: true, schema: { type: 'integer' } }],
          responses: {
            '200': {
              description: 'OK',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { id: { type: 'string' } },
                    required: ['id'],
                  },
                },
              },
            },
            '204': { description: 'No Content' },
          },
        },
      },
    },
  }

  // Calls both infinite hooks the way a caller does: `allPages` is the array of pages
  // TanStack passes, `({ id: string } | null)[]` once a 204 page resolves to null.
  const consumer = `import { useGetPagesInfinite, useGetPagesSuspenseInfinite } from './query'

export function regular() {
  return useGetPagesInfinite(
    { query: { page: 0 } },
    {
      initialPageParam: 0,
      getNextPageParam: (_lastPage, allPages, lastPageParam) => {
        const pages: ({ id: string } | null)[] = allPages
        return pages.length > 2 ? undefined : lastPageParam + 1
      },
      getRequestArgs: (args, pageParam) => ({ ...args, query: { ...args.query, page: pageParam } }),
    },
  )
}

export function suspense() {
  return useGetPagesSuspenseInfinite(
    { query: { page: 0 } },
    {
      initialPageParam: 0,
      getNextPageParam: (_lastPage, allPages, lastPageParam) => {
        const pages: ({ id: string } | null)[] = allPages
        return pages.length > 2 ? undefined : lastPageParam + 1
      },
      getRequestArgs: (args, pageParam) => ({ ...args, query: { ...args.query, page: pageParam } }),
    },
  )
}
`

  const tsconfig = {
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'bundler',
      strict: true,
      noUncheckedIndexedAccess: true,
      skipLibCheck: true,
      noEmit: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      types: [],
    },
    include: ['**/*.ts'],
  }

  beforeEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
    fs.mkdirSync(testDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })

  it('types allPages as ({ id: string } | null)[] in the regular and suspense infinite hooks', async () => {
    fs.writeFileSync(path.join(testDir, 'openapi.json'), JSON.stringify(paginatedOpenAPI))
    await generate({
      input: path.join(testDir, 'openapi.json'),
      output: path.join(testDir, 'src', 'routes.ts'),
      template: { routeHandler: true },
      client: { output: path.join(testDir, 'src', 'client.ts') },
      'tanstack-query': { output: path.join(testDir, 'query.ts') },
    })

    // The scaffold leaves handler stubs empty, which tsc rejects.
    const handlersDir = path.join(testDir, 'src', 'handlers')
    for (const name of fs.readdirSync(handlersDir)) {
      const file = path.join(handlersDir, name)
      const source = fs.readFileSync(file, 'utf8')
      fs.writeFileSync(
        file,
        source.replaceAll(
          /(async )?\(\s*c,?\s*\) => \{\}/gu,
          (_match, asyncKeyword: string | undefined) =>
            `${asyncKeyword ?? ''}(c) => c.notFound() as never`,
        ),
      )
    }

    fs.symlinkSync(testPackageNodeModules, path.join(testDir, 'node_modules'), 'dir')
    fs.writeFileSync(path.join(testDir, 'consumer.ts'), consumer)
    fs.writeFileSync(path.join(testDir, 'tsconfig.json'), JSON.stringify(tsconfig))

    const result = spawnSync(process.execPath, [tsc, '-p', testDir, '--strict'], {
      encoding: 'utf8',
    })
    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0)
  })
})
