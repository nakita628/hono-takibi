import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { describe, expect, it } from 'vite-plus/test'

import { handlerGroupOf } from '../../helper/index.js'
import type { Grouping } from '../../helper/index.js'
import type { OpenAPI } from '../../openapi/index.js'
import { hooks } from './index.js'

// A grouping that looks at the tags: the first tag, or else the handler file of the path.
const byTag: Grouping = (route, tags) => tags?.[0]?.toLowerCase() ?? handlerGroupOf(route)

describe('swr hooks', () => {
  /** Simple OpenAPI spec for basic tests */
  const openapiSimple = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/hono': {
        get: {
          summary: 'Hono',
          description: 'Simple ping for Hono',
          'x-pagination': true,
          responses: { '200': { description: 'OK' } },
        },
      },
      '/users': {
        get: {
          summary: 'List users',
          description: 'List users with pagination.',
          'x-pagination': true,
          parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer' } }],
          responses: { '200': { description: 'OK' } },
        },
        post: {
          summary: 'Create user',
          description: 'Create a new user.',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          responses: { '201': { description: 'Created' } },
        },
      },
    },
  } as OpenAPI

  describe('swr', () => {
    it('should generate the correct swr hooks code', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-'))
      try {
        const out = path.join(dir, 'index.ts')
        const result = await Effect.runPromise(
          Effect.provide(hooks(openapiSimple, out, '../client', 'swr'), NodeFileSystem.layer),
        )

        const code = fs.readFileSync(out, 'utf8')

        expect(code).toBe(`import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import useSWRMutation from 'swr/mutation'
import type { SWRMutationConfiguration } from 'swr/mutation'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoKeyPrefix() {
  return ['hono'] as const
}

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetHonoKey() {
  return ['hono', '/hono'] as const
}

export function useGetHono<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetHonoKey() : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.hono.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetHono<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetHonoKey() : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.hono.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function getGetHonoInfiniteKey() {
  return ['hono', '/hono', 'infinite'] as const
}

export function useGetHonoInfinite<TError = unknown>(options: {
  swr?: SWRInfiniteConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError
  > & {
    swrKey?: (
      index: number,
      previousPageData: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      > | null,
    ) => readonly [...ReturnType<typeof getGetHonoInfiniteKey>, number] | null
    enabled?: boolean
  }
  options?: ClientRequestOptions
  pagination: { getRequestArgs: (index: number) => InferRequestType<typeof client.hono.$get> }
}) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ?? ((index: number) => [...getGetHonoInfiniteKey(), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , index]: readonly [...ReturnType<typeof getGetHonoInfiniteKey>, number]) =>
      parseResponse(client.hono.$get(pagination.getRequestArgs(index), clientOptions)),
    restSwrOptions,
  )
}

export function getGetUsersKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', args] as const
}

export function useGetUsers<TError = unknown>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetUsersKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    >(swrKey, async () => parseResponse(client.users.$get(args, clientOptions)), restSwrOptions),
  }
}

export function useImmutableGetUsers<TError = unknown>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetUsersKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    >(swrKey, async () => parseResponse(client.users.$get(args, clientOptions)), restSwrOptions),
  }
}

export function getGetUsersInfiniteKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', 'infinite', args] as const
}

export function useGetUsersInfinite<TError = unknown>(
  args: InferRequestType<typeof client.users.$get>,
  options: {
    swr?: SWRInfiniteConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    > & {
      swrKey?: (
        index: number,
        previousPageData: Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
        > | null,
      ) => readonly [...ReturnType<typeof getGetUsersInfiniteKey>, number] | null
      enabled?: boolean
    }
    options?: ClientRequestOptions
    pagination: {
      getRequestArgs: (
        args: InferRequestType<typeof client.users.$get>,
        index: number,
      ) => InferRequestType<typeof client.users.$get>
    }
  },
) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ?? ((index: number) => [...getGetUsersInfiniteKey(args), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , , index]: readonly [...ReturnType<typeof getGetUsersInfiniteKey>, number]) =>
      parseResponse(client.users.$get(pagination.getRequestArgs(args, index), clientOptions)),
    restSwrOptions,
  )
}

export function getPostUsersKey() {
  return ['users', '/users', 'POST'] as const
}

export function usePostUsers<TError = unknown>(options?: {
  mutation?: SWRMutationConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
    TError,
    Key,
    InferRequestType<typeof client.users.$post>
  > & { swrKey?: Key; throwOnError?: boolean }
  options?: ClientRequestOptions
}) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, ...restMutationOptions } = mutationOptions ?? {}
  const swrKey = customKey ?? getPostUsersKey()
  return {
    swrKey,
    ...useSWRMutation(
      swrKey,
      async (_: Key, { arg }: { arg: InferRequestType<typeof client.users.$post> }) =>
        parseResponse(client.users.$post(arg, clientOptions)),
      restMutationOptions,
    ),
  }
}
`)

        expect(result).toBe(`Generated swr hooks written to ${out}`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('swr (custom client name)', () => {
    it('should generate code with custom client name', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-client-'))
      try {
        const out = path.join(dir, 'index.ts')
        const simpleOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/users': {
              get: {
                summary: 'Get users',
                'x-pagination': true,
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(
            hooks(simpleOpenAPI, out, '../api', 'swr', {
              clientName: 'authClient',
            }),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')

        expect(code).toBe(`import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { authClient } from '../api'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersKey() {
  return ['users', '/users'] as const
}

export function useGetUsers<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetUsersKey() : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(authClient.users.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetUsers<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetUsersKey() : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(authClient.users.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function getGetUsersInfiniteKey() {
  return ['users', '/users', 'infinite'] as const
}

export function useGetUsersInfinite<TError = unknown>(options: {
  swr?: SWRInfiniteConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
    TError
  > & {
    swrKey?: (
      index: number,
      previousPageData: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      > | null,
    ) => readonly [...ReturnType<typeof getGetUsersInfiniteKey>, number] | null
    enabled?: boolean
  }
  options?: ClientRequestOptions
  pagination: { getRequestArgs: (index: number) => InferRequestType<typeof authClient.users.$get> }
}) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ?? ((index: number) => [...getGetUsersInfiniteKey(), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , index]: readonly [...ReturnType<typeof getGetUsersInfiniteKey>, number]) =>
      parseResponse(authClient.users.$get(pagination.getRequestArgs(index), clientOptions)),
    restSwrOptions,
  )
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  /** Test OpenAPI spec for operations without arguments */
  const openapiNoArgs = {
    openapi: '3.1.0',
    info: { title: 'No Args Test', version: '1.0.0' },
    paths: {
      '/ping': {
        get: {
          summary: 'Ping',
          'x-pagination': true,
          responses: { '200': { description: 'OK' } },
        },
        post: {
          summary: 'Post ping',
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  } as OpenAPI

  describe('swr (no args operations)', () => {
    it('should generate hooks without args correctly', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-noargs-'))
      try {
        const out = path.join(dir, 'index.ts')
        await Effect.runPromise(
          Effect.provide(hooks(openapiNoArgs, out, '../client', 'swr'), NodeFileSystem.layer),
        )

        const code = fs.readFileSync(out, 'utf8')

        expect(code).toBe(`import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import useSWRMutation from 'swr/mutation'
import type { SWRMutationConfiguration } from 'swr/mutation'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPingKeyPrefix() {
  return ['ping'] as const
}

export function getGetPingKey() {
  return ['ping', '/ping'] as const
}

export function useGetPing<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetPingKey() : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.ping.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetPing<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetPingKey() : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.ping.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function getGetPingInfiniteKey() {
  return ['ping', '/ping', 'infinite'] as const
}

export function useGetPingInfinite<TError = unknown>(options: {
  swr?: SWRInfiniteConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
    TError
  > & {
    swrKey?: (
      index: number,
      previousPageData: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      > | null,
    ) => readonly [...ReturnType<typeof getGetPingInfiniteKey>, number] | null
    enabled?: boolean
  }
  options?: ClientRequestOptions
  pagination: { getRequestArgs: (index: number) => InferRequestType<typeof client.ping.$get> }
}) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ?? ((index: number) => [...getGetPingInfiniteKey(), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , index]: readonly [...ReturnType<typeof getGetPingInfiniteKey>, number]) =>
      parseResponse(client.ping.$get(pagination.getRequestArgs(index), clientOptions)),
    restSwrOptions,
  )
}

export function getPostPingKey() {
  return ['ping', '/ping', 'POST'] as const
}

export function usePostPing<TError = unknown>(options?: {
  mutation?: SWRMutationConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$post>>>>>,
    TError,
    Key,
    undefined
  > & { swrKey?: Key; throwOnError?: boolean }
  options?: ClientRequestOptions
}) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, ...restMutationOptions } = mutationOptions ?? {}
  const swrKey = customKey ?? getPostPingKey()
  return {
    swrKey,
    ...useSWRMutation(
      swrKey,
      async () => parseResponse(client.ping.$post(undefined, clientOptions)),
      restMutationOptions,
    ),
  }
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('swr (path with special characters)', () => {
    it('should generate hooks for hyphenated paths', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-hyphen-'))
      try {
        const out = path.join(dir, 'index.ts')
        const hyphenOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/hono-x': {
              get: {
                summary: 'HonoX',
                'x-pagination': true,
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(hooks(hyphenOpenAPI, out, '../client', 'swr'), NodeFileSystem.layer),
        )

        const code = fs.readFileSync(out, 'utf8')

        expect(code).toBe(`import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoXKeyPrefix() {
  return ['hono-x'] as const
}

export function getGetHonoXKey() {
  return ['hono-x', '/hono-x'] as const
}

export function useGetHonoX<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetHonoXKey() : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >,
      TError
    >(
      swrKey,
      async () => parseResponse(client['hono-x'].$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetHonoX<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetHonoXKey() : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >,
      TError
    >(
      swrKey,
      async () => parseResponse(client['hono-x'].$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function getGetHonoXInfiniteKey() {
  return ['hono-x', '/hono-x', 'infinite'] as const
}

export function useGetHonoXInfinite<TError = unknown>(options: {
  swr?: SWRInfiniteConfiguration<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >,
    TError
  > & {
    swrKey?: (
      index: number,
      previousPageData: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      > | null,
    ) => readonly [...ReturnType<typeof getGetHonoXInfiniteKey>, number] | null
    enabled?: boolean
  }
  options?: ClientRequestOptions
  pagination: {
    getRequestArgs: (index: number) => InferRequestType<(typeof client)['hono-x']['$get']>
  }
}) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ?? ((index: number) => [...getGetHonoXInfiniteKey(), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , index]: readonly [...ReturnType<typeof getGetHonoXInfiniteKey>, number]) =>
      parseResponse(client['hono-x'].$get(pagination.getRequestArgs(index), clientOptions)),
    restSwrOptions,
  )
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('swr (path parameters)', () => {
    it('should generate hooks for path with parameters', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-params-'))
      try {
        const out = path.join(dir, 'index.ts')
        const paramOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/users/{id}': {
              get: {
                summary: 'Get user',
                'x-pagination': true,
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: { '200': { description: 'OK' } },
              },
              delete: {
                summary: 'Delete user',
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: { '204': { description: 'Deleted' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(hooks(paramOpenAPI, out, '../client', 'swr'), NodeFileSystem.layer),
        )

        const code = fs.readFileSync(out, 'utf8')

        expect(code).toBe(`import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import useSWRMutation from 'swr/mutation'
import type { SWRMutationConfiguration } from 'swr/mutation'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersIdKey(args: InferRequestType<(typeof client.users)[':id']['$get']>) {
  return ['users', '/users/{id}', args] as const
}

export function useGetUsersId<TError = unknown>(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetUsersIdKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      TError
    >(
      swrKey,
      async () => parseResponse(client.users[':id'].$get(args, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetUsersId<TError = unknown>(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetUsersIdKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      TError
    >(
      swrKey,
      async () => parseResponse(client.users[':id'].$get(args, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function getGetUsersIdInfiniteKey(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
) {
  return ['users', '/users/{id}', 'infinite', args] as const
}

export function useGetUsersIdInfinite<TError = unknown>(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  options: {
    swr?: SWRInfiniteConfiguration<
      Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      TError
    > & {
      swrKey?: (
        index: number,
        previousPageData: Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
          >
        > | null,
      ) => readonly [...ReturnType<typeof getGetUsersIdInfiniteKey>, number] | null
      enabled?: boolean
    }
    options?: ClientRequestOptions
    pagination: {
      getRequestArgs: (
        args: InferRequestType<(typeof client.users)[':id']['$get']>,
        index: number,
      ) => InferRequestType<(typeof client.users)[':id']['$get']>
    }
  },
) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ??
        ((index: number) => [...getGetUsersIdInfiniteKey(args), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , , index]: readonly [...ReturnType<typeof getGetUsersIdInfiniteKey>, number]) =>
      parseResponse(
        client.users[':id'].$get(pagination.getRequestArgs(args, index), clientOptions),
      ),
    restSwrOptions,
  )
}

export function getDeleteUsersIdKey() {
  return ['users', '/users/{id}', 'DELETE'] as const
}

export function useDeleteUsersId<TError = unknown>(options?: {
  mutation?: SWRMutationConfiguration<
    | Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$delete']>>>
        >
      >
    | undefined,
    TError,
    Key,
    InferRequestType<(typeof client.users)[':id']['$delete']>
  > & { swrKey?: Key; throwOnError?: boolean }
  options?: ClientRequestOptions
}) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, ...restMutationOptions } = mutationOptions ?? {}
  const swrKey = customKey ?? getDeleteUsersIdKey()
  return {
    swrKey,
    ...useSWRMutation(
      swrKey,
      async (_: Key, { arg }: { arg: InferRequestType<(typeof client.users)[':id']['$delete']> }) =>
        parseResponse(client.users[':id'].$delete(arg, clientOptions)),
      restMutationOptions,
    ),
  }
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('swr (invalid paths)', () => {
    it('should return error for invalid OpenAPI paths', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-invalid-'))
      try {
        const out = path.join(dir, 'index.ts')
        const invalidOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          // paths is undefined
        } as unknown as OpenAPI

        const error = await Effect.runPromise(
          Effect.flip(
            Effect.provide(hooks(invalidOpenAPI, out, '../client', 'swr'), NodeFileSystem.layer),
          ),
        )
        expect(error.message).toBe('Invalid OpenAPI paths')
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  /** Simple OpenAPI spec for immutable tests */
  const openapiImmutable = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/hono': {
        get: {
          summary: 'Hono',
          'x-pagination': true,
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  } as OpenAPI

  describe('swr (immutable mode)', () => {
    it('should generate both useSWR and useSWRImmutable hooks by default', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-immutable-'))
      try {
        const out = path.join(dir, 'index.ts')
        await expect(
          Effect.runPromise(
            Effect.provide(hooks(openapiImmutable, out, '../client', 'swr'), NodeFileSystem.layer),
          ),
        ).resolves.toBe(`Generated swr hooks written to ${out}`)

        const code = fs.readFileSync(out, 'utf8')

        const expected = `import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoKeyPrefix() {
  return ['hono'] as const
}

export function getGetHonoKey() {
  return ['hono', '/hono'] as const
}

export function useGetHono<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetHonoKey() : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.hono.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetHono<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetHonoKey() : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.hono.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function getGetHonoInfiniteKey() {
  return ['hono', '/hono', 'infinite'] as const
}

export function useGetHonoInfinite<TError = unknown>(options: {
  swr?: SWRInfiniteConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError
  > & {
    swrKey?: (
      index: number,
      previousPageData: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      > | null,
    ) => readonly [...ReturnType<typeof getGetHonoInfiniteKey>, number] | null
    enabled?: boolean
  }
  options?: ClientRequestOptions
  pagination: { getRequestArgs: (index: number) => InferRequestType<typeof client.hono.$get> }
}) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ?? ((index: number) => [...getGetHonoInfiniteKey(), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , index]: readonly [...ReturnType<typeof getGetHonoInfiniteKey>, number]) =>
      parseResponse(client.hono.$get(pagination.getRequestArgs(index), clientOptions)),
    restSwrOptions,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('swr (enabled priority)', () => {
    it('should prioritize enabled over swrKey - enabled:false means no fetch even with swrKey', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-enabled-'))
      try {
        const out = path.join(dir, 'index.ts')
        const simpleOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/users': {
              get: {
                summary: 'Get users',
                'x-pagination': true,
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(hooks(simpleOpenAPI, out, '../client', 'swr'), NodeFileSystem.layer),
        )

        const code = fs.readFileSync(out, 'utf8')

        expect(code).toBe(`import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersKey() {
  return ['users', '/users'] as const
}

export function useGetUsers<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetUsersKey() : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.users.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetUsers<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetUsersKey() : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.users.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function getGetUsersInfiniteKey() {
  return ['users', '/users', 'infinite'] as const
}

export function useGetUsersInfinite<TError = unknown>(options: {
  swr?: SWRInfiniteConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError
  > & {
    swrKey?: (
      index: number,
      previousPageData: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      > | null,
    ) => readonly [...ReturnType<typeof getGetUsersInfiniteKey>, number] | null
    enabled?: boolean
  }
  options?: ClientRequestOptions
  pagination: { getRequestArgs: (index: number) => InferRequestType<typeof client.users.$get> }
}) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ?? ((index: number) => [...getGetUsersInfiniteKey(), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , index]: readonly [...ReturnType<typeof getGetUsersInfiniteKey>, number]) =>
      parseResponse(client.users.$get(pagination.getRequestArgs(index), clientOptions)),
    restSwrOptions,
  )
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('swr (no pagination)', () => {
    it('should NOT generate Infinite hooks when x-pagination is absent', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-no-pag-'))
      try {
        const out = path.join(dir, 'index.ts')
        const openAPI = {
          openapi: '3.1.0',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/items': {
              get: {
                summary: 'List',
                // NOTE: deliberately no x-pagination
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI
        await Effect.runPromise(
          Effect.provide(hooks(openAPI, out, '../client', 'swr'), NodeFileSystem.layer),
        )
        const code = fs.readFileSync(out, 'utf8')
        // No Infinite hook, key getter, or swr/infinite import.
        expect(code).toBe(`import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getItemsKeyPrefix() {
  return ['items'] as const
}

export function getGetItemsKey() {
  return ['items', '/items'] as const
}

export function useGetItems<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetItemsKey() : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.items.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetItems<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetItemsKey() : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.items.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('swr (query method)', () => {
    it('treats an OpenAPI 3.2 QUERY operation as a query hook named and keyed by its method', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-swr-query-method-'))
      try {
        const out = path.join(dir, 'index.ts')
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
          Effect.provide(hooks(openAPI, out, '../client', 'swr'), NodeFileSystem.layer),
        )
        const code = fs.readFileSync(out, 'utf8')
        expect(code).toBe(`import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersKey() {
  return ['users', '/users'] as const
}

export function useGetUsers<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetUsersKey() : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.users.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetUsers<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey = enabled !== false ? (customKey === undefined ? getGetUsersKey() : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    >(
      swrKey,
      async () => parseResponse(client.users.$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function getQueryUsersKey(args: InferRequestType<typeof client.users.$query>) {
  return ['users', '/users', 'QUERY', args] as const
}

export function useQueryUsers<TError = unknown>(
  args: InferRequestType<typeof client.users.$query>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getQueryUsersKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
      TError
    >(swrKey, async () => parseResponse(client.users.$query(args, clientOptions)), restSwrOptions),
  }
}

export function useImmutableQueryUsers<TError = unknown>(
  args: InferRequestType<typeof client.users.$query>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getQueryUsersKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
      TError
    >(swrKey, async () => parseResponse(client.users.$query(args, clientOptions)), restSwrOptions),
  }
}

export function getQueryUsersInfiniteKey(args: InferRequestType<typeof client.users.$query>) {
  return ['users', '/users', 'QUERY', 'infinite', args] as const
}

export function useQueryUsersInfinite<TError = unknown>(
  args: InferRequestType<typeof client.users.$query>,
  options: {
    swr?: SWRInfiniteConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
      TError
    > & {
      swrKey?: (
        index: number,
        previousPageData: Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
        > | null,
      ) => readonly [...ReturnType<typeof getQueryUsersInfiniteKey>, number] | null
      enabled?: boolean
    }
    options?: ClientRequestOptions
    pagination: {
      getRequestArgs: (
        args: InferRequestType<typeof client.users.$query>,
        index: number,
      ) => InferRequestType<typeof client.users.$query>
    }
  },
) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ??
        ((index: number) => [...getQueryUsersInfiniteKey(args), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , , , index]: readonly [...ReturnType<typeof getQueryUsersInfiniteKey>, number]) =>
      parseResponse(client.users.$query(pagination.getRequestArgs(args, index), clientOptions)),
    restSwrOptions,
  )
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})

describe('tanstack-query hooks', () => {
  /** Simple OpenAPI spec for basic tests */
  const openapiSimple = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/hono': {
        get: {
          'x-pagination': true,
          summary: 'Hono',
          description: 'Simple ping for Hono',
          responses: { '200': { description: 'OK' } },
        },
      },
      '/users': {
        get: {
          'x-pagination': true,
          summary: 'List users',
          description: 'List users with pagination.',
          parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer' } }],
          responses: { '200': { description: 'OK' } },
        },
        post: {
          summary: 'Create user',
          description: 'Create a new user.',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          responses: { '201': { description: 'Created' } },
        },
      },
    },
  } as OpenAPI

  describe('tanstackQuery', () => {
    it('should generate the correct tanstack-query hooks code', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-tanstack-query-'))
      try {
        const out = path.join(dir, 'index.ts')
        const result = await Effect.runPromise(
          Effect.provide(
            hooks(openapiSimple, out, '../client', 'tanstack-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  useMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoKeyPrefix() {
  return ['hono'] as const
}

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetHonoQueryKey() {
  return ['hono', '/hono'] as const
}

export function getGetHonoQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetHonoQueryKey>
  >({
    queryKey: getGetHonoQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.hono.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetHono<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetHonoQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetHonoSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetHonoQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetHonoInfiniteQueryKey() {
  return ['hono', '/hono', 'infinite'] as const
}

export function getGetHonoInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.hono.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetHonoInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetHonoInfiniteQueryKey(),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetHonoInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.hono.$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetHonoInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.hono.$get>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetHonoInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetHonoSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.hono.$get>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetHonoInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getGetUsersQueryKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', args] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.users.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetUsersSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', 'infinite', args] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetUsersSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getPostUsersMutationKey() {
  return ['users', '/users', 'POST'] as const
}

export function getPostUsersMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
    TError,
    InferRequestType<typeof client.users.$post>,
    TOnMutateResult
  >({
    mutationKey: getPostUsersMutationKey(),
    async mutationFn(args: InferRequestType<typeof client.users.$post>) {
      return parseResponse(client.users.$post(args, options))
    },
  })
}

export function usePostUsers<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
        TError,
        InferRequestType<typeof client.users.$post>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPostUsersMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}
`

        expect(code).toBe(expected)
        expect(result).toBe(`Generated tanstack-query hooks written to ${out}`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('tanstackQuery (custom client name)', () => {
    it('should generate code with custom client name', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-tanstack-query-client-'))
      try {
        const out = path.join(dir, 'index.ts')
        const simpleOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/users': {
              get: {
                'x-pagination': true,
                summary: 'Get users',
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(
            hooks(simpleOpenAPI, out, '../api', 'tanstack-query', {
              clientName: 'authClient',
            }),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  queryOptions,
  infiniteQueryOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { authClient } from '../api'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey() {
  return ['users', '/users'] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        authClient.users.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetUsers<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetUsersQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetUsersSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetUsersQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey() {
  return ['users', '/users', 'infinite'] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof authClient.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        authClient.users.$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof authClient.users.$get>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetUsersSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof authClient.users.$get>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  /** Test OpenAPI spec for operations without arguments */
  const openapiNoArgs = {
    openapi: '3.1.0',
    info: { title: 'No Args Test', version: '1.0.0' },
    paths: {
      '/ping': {
        get: {
          'x-pagination': true,
          summary: 'Ping',
          responses: { '200': { description: 'OK' } },
        },
        post: {
          summary: 'Post ping',
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  } as OpenAPI

  describe('tanstackQuery (no args operations)', () => {
    it('should generate hooks without args correctly', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-tanstack-query-noargs-'))
      try {
        const out = path.join(dir, 'index.ts')
        await Effect.runPromise(
          Effect.provide(
            hooks(openapiNoArgs, out, '../client', 'tanstack-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  useMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPingKeyPrefix() {
  return ['ping'] as const
}

export function getGetPingQueryKey() {
  return ['ping', '/ping'] as const
}

export function getGetPingQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetPingQueryKey>
  >({
    queryKey: getGetPingQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.ping.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetPing<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetPingQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetPingQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetPingSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetPingQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetPingQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetPingInfiniteQueryKey() {
  return ['ping', '/ping', 'infinite'] as const
}

export function getGetPingInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.ping.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetPingInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetPingInfiniteQueryKey(),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetPingInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.ping.$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetPingInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.ping.$get>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetPingInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetPingInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetPingSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.ping.$get>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetPingInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetPingInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getPostPingMutationKey() {
  return ['ping', '/ping', 'POST'] as const
}

export function getPostPingMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$post>>>>>,
    TError,
    void,
    TOnMutateResult
  >({
    mutationKey: getPostPingMutationKey(),
    async mutationFn() {
      return parseResponse(client.ping.$post(undefined, options))
    },
  })
}

export function usePostPing<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$post>>>>>,
        TError,
        void,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPostPingMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('tanstackQuery (path with special characters)', () => {
    it('should generate hooks for hyphenated paths', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-tanstack-query-hyphen-'))
      try {
        const out = path.join(dir, 'index.ts')
        const hyphenOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/hono-x': {
              get: {
                'x-pagination': true,
                summary: 'HonoX',
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(
            hooks(hyphenOpenAPI, out, '../client', 'tanstack-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  queryOptions,
  infiniteQueryOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoXKeyPrefix() {
  return ['hono-x'] as const
}

export function getGetHonoXQueryKey() {
  return ['hono-x', '/hono-x'] as const
}

export function getGetHonoXQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetHonoXQueryKey>
  >({
    queryKey: getGetHonoXQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client['hono-x'].$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetHonoX<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetHonoXQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetHonoXQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetHonoXSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetHonoXQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetHonoXQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetHonoXInfiniteQueryKey() {
  return ['hono-x', '/hono-x', 'infinite'] as const
}

export function getGetHonoXInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<(typeof client)['hono-x']['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetHonoXInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetHonoXInfiniteQueryKey(),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetHonoXInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client['hono-x'].$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetHonoXInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<(typeof client)['hono-x']['$get']>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetHonoXInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetHonoXInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetHonoXSuspenseInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<(typeof client)['hono-x']['$get']>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetHonoXInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetHonoXInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('tanstackQuery (path parameters)', () => {
    it('should generate hooks for path with parameters', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-tanstack-query-params-'))
      try {
        const out = path.join(dir, 'index.ts')
        const paramOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/users/{id}': {
              get: {
                'x-pagination': true,
                summary: 'Get user',
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: { '200': { description: 'OK' } },
              },
              delete: {
                summary: 'Delete user',
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: { '204': { description: 'Deleted' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(
            hooks(paramOpenAPI, out, '../client', 'tanstack-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  useMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersIdQueryKey(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
) {
  return ['users', '/users/{id}', args] as const
}

export function getGetUsersIdQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
  >,
  TError = DefaultError,
>(args: InferRequestType<(typeof client.users)[':id']['$get']>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetUsersIdQueryKey>
  >({
    queryKey: getGetUsersIdQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users[':id'].$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetUsersId<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetUsersIdQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetUsersIdSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetUsersIdQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetUsersIdInfiniteQueryKey(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
) {
  return ['users', '/users/{id}', 'infinite', args] as const
}

export function getGetUsersIdInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.users)[':id']['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.users)[':id']['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetUsersIdInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersIdInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersIdInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users[':id'].$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetUsersIdInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.users)[':id']['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.users)[':id']['$get']>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersIdInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetUsersIdInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetUsersIdSuspenseInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.users)[':id']['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.users)[':id']['$get']>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersIdInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetUsersIdInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getDeleteUsersIdMutationKey() {
  return ['users', '/users/{id}', 'DELETE'] as const
}

export function getDeleteUsersIdMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$delete']>>>
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.users)[':id']['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteUsersIdMutationKey(),
    async mutationFn(args: InferRequestType<(typeof client.users)[':id']['$delete']>) {
      return parseResponse(client.users[':id'].$delete(args, options))
    },
  })
}

export function useDeleteUsersId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        | Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$delete']>>>
            >
          >
        | undefined,
        TError,
        InferRequestType<(typeof client.users)[':id']['$delete']>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getDeleteUsersIdMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('tanstackQuery (invalid paths)', () => {
    it('should return error for invalid OpenAPI paths', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-tanstack-query-invalid-'))
      try {
        const out = path.join(dir, 'index.ts')
        const invalidOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          // paths is undefined
        } as unknown as OpenAPI

        const error = await Effect.runPromise(
          Effect.flip(
            Effect.provide(
              hooks(invalidOpenAPI, out, '../client', 'tanstack-query'),
              NodeFileSystem.layer,
            ),
          ),
        )
        expect(error.message).toBe('Invalid OpenAPI paths')
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('tanstackQuery (header parameters excluded from query key)', () => {
    it('omits header field from queryKey arg across query/suspense/infinite hooks', async () => {
      const spec = {
        openapi: '3.1.0',
        info: { title: 'T', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              'x-pagination': true,
              parameters: [
                { name: 'limit', in: 'query', schema: { type: 'integer' } },
                { name: 'x-tenant', in: 'header', schema: { type: 'string' }, required: true },
              ],
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-tq-header-'))
      try {
        const out = path.join(dir, 'index.ts')
        await expect(
          Effect.runPromise(
            Effect.provide(hooks(spec, out, '../client', 'tanstack-query'), NodeFileSystem.layer),
          ),
        ).resolves.toBe(`Generated tanstack-query hooks written to ${out}`)
        const code = fs.readFileSync(out, 'utf8')
        expect(code).toBe(`import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  queryOptions,
  infiniteQueryOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, ...keyArgs } = args
  return ['users', '/users', keyArgs] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.users.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetUsersSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, ...keyArgs } = args
  return ['users', '/users', 'infinite', keyArgs] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetUsersSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('tanstack-query (query method)', () => {
    it('treats an OpenAPI 3.2 QUERY operation as a query hook named and keyed by its method', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-tanstack-query-method-'))
      try {
        const out = path.join(dir, 'index.ts')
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
          Effect.provide(hooks(openAPI, out, '../client', 'tanstack-query'), NodeFileSystem.layer),
        )
        const code = fs.readFileSync(out, 'utf8')
        expect(code).toBe(`import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  queryOptions,
  infiniteQueryOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey() {
  return ['users', '/users'] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetUsersQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetUsersSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetUsersQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getQueryUsersQueryKey(args: InferRequestType<typeof client.users.$query>) {
  return ['users', '/users', 'QUERY', args] as const
}

export function getQueryUsersQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
  >,
  TError = DefaultError,
>(args: InferRequestType<typeof client.users.$query>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
    TError,
    TData,
    ReturnType<typeof getQueryUsersQueryKey>
  >({
    queryKey: getQueryUsersQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$query(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useQueryUsers<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
  >,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$query>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
        TError,
        TData,
        ReturnType<typeof getQueryUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getQueryUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useQueryUsersSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
  >,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$query>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
        TError,
        TData,
        ReturnType<typeof getQueryUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getQueryUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getQueryUsersInfiniteQueryKey(args: InferRequestType<typeof client.users.$query>) {
  return ['users', '/users', 'QUERY', 'infinite', args] as const
}

export function getQueryUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$query>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$query>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$query>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
    TError,
    TData,
    ReturnType<typeof getQueryUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getQueryUsersInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getQueryUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users.$query(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useQueryUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$query>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$query>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$query>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
        TError,
        TData,
        ReturnType<typeof getQueryUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getQueryUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useQueryUsersSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$query>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$query>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$query>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$query>>>>>,
        TError,
        TData,
        ReturnType<typeof getQueryUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getQueryUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})

describe('preact-query hooks', () => {
  /** Simple OpenAPI spec for basic tests */
  const openapiSimple = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/hono': {
        get: {
          'x-pagination': true,
          summary: 'Hono',
          description: 'Simple ping for Hono',
          responses: { '200': { description: 'OK' } },
        },
      },
      '/users': {
        get: {
          'x-pagination': true,
          summary: 'List users',
          description: 'List users with pagination.',
          parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer' } }],
          responses: { '200': { description: 'OK' } },
        },
        post: {
          summary: 'Create user',
          description: 'Create a new user.',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          responses: { '201': { description: 'Created' } },
        },
      },
    },
  } as OpenAPI

  describe('preactQuery', () => {
    it('should generate the correct preact-query hooks code', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-preact-query-'))
      try {
        const out = path.join(dir, 'index.ts')
        const result = await Effect.runPromise(
          Effect.provide(
            hooks(openapiSimple, out, '../client', 'preact-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  useMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/preact-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/preact-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoKeyPrefix() {
  return ['hono'] as const
}

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetHonoQueryKey() {
  return ['hono', '/hono'] as const
}

export function getGetHonoQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetHonoQueryKey>
  >({
    queryKey: getGetHonoQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.hono.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetHono<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetHonoQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetHonoSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetHonoQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetHonoInfiniteQueryKey() {
  return ['hono', '/hono', 'infinite'] as const
}

export function getGetHonoInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.hono.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetHonoInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetHonoInfiniteQueryKey(),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetHonoInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.hono.$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetHonoInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.hono.$get>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetHonoInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetHonoSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.hono.$get>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetHonoInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getGetUsersQueryKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', args] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.users.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetUsersSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', 'infinite', args] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetUsersSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getPostUsersMutationKey() {
  return ['users', '/users', 'POST'] as const
}

export function getPostUsersMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
    TError,
    InferRequestType<typeof client.users.$post>,
    TOnMutateResult
  >({
    mutationKey: getPostUsersMutationKey(),
    async mutationFn(args: InferRequestType<typeof client.users.$post>) {
      return parseResponse(client.users.$post(args, options))
    },
  })
}

export function usePostUsers<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
        TError,
        InferRequestType<typeof client.users.$post>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPostUsersMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}
`

        expect(code).toBe(expected)
        expect(result).toBe(`Generated preact-query hooks written to ${out}`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('preactQuery (header parameters excluded from query key)', () => {
    it('omits header field from queryKey arg across query/suspense/infinite hooks', async () => {
      const spec = {
        openapi: '3.1.0',
        info: { title: 'T', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              'x-pagination': true,
              parameters: [
                { name: 'limit', in: 'query', schema: { type: 'integer' } },
                { name: 'x-tenant', in: 'header', schema: { type: 'string' }, required: true },
              ],
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-pq-header-'))
      try {
        const out = path.join(dir, 'index.ts')
        await Effect.runPromise(
          Effect.provide(hooks(spec, out, '../client', 'preact-query'), NodeFileSystem.layer),
        )
        const code = fs.readFileSync(out, 'utf8')
        expect(code).toBe(`import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  queryOptions,
  infiniteQueryOptions,
} from '@tanstack/preact-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/preact-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, ...keyArgs } = args
  return ['users', '/users', keyArgs] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.users.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetUsersSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, ...keyArgs } = args
  return ['users', '/users', 'infinite', keyArgs] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetUsersSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})

describe('solid-query hooks', () => {
  const openapiSimple = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/hono': {
        get: { responses: { '200': { description: 'OK' } } },
      },
      '/users': {
        get: {
          'x-pagination': true,
          parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer' } }],
          responses: { '200': { description: 'OK' } },
        },
        post: {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          responses: { '201': { description: 'Created' } },
        },
      },
    },
  } as OpenAPI

  describe('solidQuery', () => {
    it('should generate the correct solid-query hooks code', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-solid-query-'))
      try {
        const out = path.join(dir, 'index.ts')
        const result = await Effect.runPromise(
          Effect.provide(
            hooks(openapiSimple, out, '../client', 'solid-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  createQuery,
  createInfiniteQuery,
  createMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/solid-query'
import type {
  UndefinedInitialDataOptions,
  QueryFunctionContext,
  UndefinedInitialDataInfiniteOptions,
  InfiniteData,
  CreateMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/solid-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoKeyPrefix() {
  return ['hono'] as const
}

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetHonoQueryKey() {
  return ['hono', '/hono'] as const
}

export function getGetHonoQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetHonoQueryKey>
  >({
    queryKey: getGetHonoQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.hono.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function createGetHono<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
          TError,
          TData,
          ReturnType<typeof getGetHonoQueryKey>
        >
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetHonoQueryOptions<TData, TError>(clientOptions), ...query }
  }, queryClient)
}

export function getGetUsersQueryKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', args] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.users.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function createGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: () => InferRequestType<typeof client.users.$get>,
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          TError,
          TData,
          ReturnType<typeof getGetUsersQueryKey>
        >
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetUsersQueryOptions<TData, TError>(args(), clientOptions), ...query }
  }, queryClient)
}

export function getGetUsersInfiniteQueryKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', 'infinite', args] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataInfiniteOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          TError,
          TData,
          ReturnType<typeof getGetUsersInfiniteQueryKey>,
          TPageParam
        >
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        clientOptions,
      ),
      ...query,
    }
  }, queryClient)
}

export function getPostUsersMutationKey() {
  return ['users', '/users', 'POST'] as const
}

export function getPostUsersMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
    TError,
    InferRequestType<typeof client.users.$post>,
    TOnMutateResult
  >({
    mutationKey: getPostUsersMutationKey(),
    async mutationFn(args: InferRequestType<typeof client.users.$post>) {
      return parseResponse(client.users.$post(args, options))
    },
  })
}

export function createPostUsers<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      ReturnType<
        CreateMutationOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
          TError,
          InferRequestType<typeof client.users.$post>,
          TOnMutateResult
        >
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getPostUsersMutationOptions<TError, TOnMutateResult>(clientOptions)
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  }, queryClient)
}
`

        expect(code).toBe(expected)
        expect(result).toBe(`Generated solid-query hooks written to ${out}`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})

describe('vue-query hooks', () => {
  /** Simple OpenAPI spec for basic tests */
  const openapiSimple = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/hono': {
        get: {
          'x-pagination': true,
          summary: 'Hono',
          description: 'Simple ping for Hono',
          responses: { '200': { description: 'OK' } },
        },
      },
      '/users': {
        get: {
          'x-pagination': true,
          summary: 'List users',
          description: 'List users with pagination.',
          parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer' } }],
          responses: { '200': { description: 'OK' } },
        },
        post: {
          summary: 'Create user',
          description: 'Create a new user.',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          responses: { '201': { description: 'Created' } },
        },
      },
    },
  } as OpenAPI

  describe('vueQuery', () => {
    it('should generate the correct vue-query hooks code', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-vue-query-'))
      try {
        const out = path.join(dir, 'index.ts')
        const result = await Effect.runPromise(
          Effect.provide(hooks(openapiSimple, out, '../client', 'vue-query'), NodeFileSystem.layer),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import { useQuery, useInfiniteQuery, useMutation, mutationOptions } from '@tanstack/vue-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/vue-query'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoKeyPrefix() {
  return ['hono'] as const
}

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetHonoQueryKey() {
  return ['hono', '/hono'] as const
}

export function getGetHonoQueryOptions(options?: ClientRequestOptions) {
  return {
    queryKey: getGetHonoQueryKey(),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client.hono.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  }
}

export function useGetHono<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
          TError,
          TData,
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
          ReturnType<typeof getGetHonoQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetHonoQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: getGetHonoQueryKey(),
      queryFn({ signal }) {
        return parseResponse(
          client.hono.$get(undefined, {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetHonoInfiniteQueryKey() {
  return ['hono', '/hono', 'infinite'] as const
}

export function getGetHonoInfiniteQueryOptions<TPageParam = unknown>(
  pagination: { getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.hono.$get> },
  options?: ClientRequestOptions,
) {
  return {
    queryKey: getGetHonoInfiniteQueryKey(),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return parseResponse(
        client.hono.$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetHonoInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: { getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.hono.$get> },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
          TError,
          TData,
          ReturnType<typeof getGetHonoInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options
  return useInfiniteQuery(
    {
      ...queryOptions,
      queryKey: getGetHonoInfiniteQueryKey(),
      queryFn({ pageParam, signal }) {
        return parseResponse(
          client.hono.$get(pagination.getRequestArgs(pageParam), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetUsersQueryKey(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
) {
  return ['users', '/users', toValue(args)] as const
}

export function getGetUsersQueryOptions(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetUsersQueryKey(args)),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client.users.$get(toValue(args), { ...options, init: { ...options?.init, signal } }),
      )
    },
  }
}

export function useGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          TError,
          TData,
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          ReturnType<typeof getGetUsersQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: computed(() => getGetUsersQueryKey(args)),
      queryFn({ signal }) {
        return parseResponse(
          client.users.$get(toValue(args), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
) {
  return ['users', '/users', 'infinite', toValue(args)] as const
}

export function getGetUsersInfiniteQueryOptions<TPageParam = unknown>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetUsersInfiniteQueryKey(args)),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(toValue(args), pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          TError,
          TData,
          ReturnType<typeof getGetUsersInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options
  return useInfiniteQuery(
    {
      ...queryOptions,
      queryKey: computed(() => getGetUsersInfiniteQueryKey(args)),
      queryFn({ pageParam, signal }) {
        return parseResponse(
          client.users.$get(pagination.getRequestArgs(toValue(args), pageParam), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getPostUsersMutationKey() {
  return ['users', '/users', 'POST'] as const
}

export function getPostUsersMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
    TError,
    InferRequestType<typeof client.users.$post>,
    TOnMutateResult
  >({
    mutationKey: getPostUsersMutationKey(),
    async mutationFn(args: InferRequestType<typeof client.users.$post>) {
      return parseResponse(client.users.$post(args, options))
    },
  })
}

export function usePostUsers<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      Extract<
        UseMutationOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
          TError,
          InferRequestType<typeof client.users.$post>,
          TOnMutateResult
        >,
        { mutationFn?: unknown }
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPostUsersMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}
`

        expect(code).toBe(expected)
        expect(result).toBe(`Generated vue-query hooks written to ${out}`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('vueQuery (custom client name)', () => {
    it('should generate code with custom client name', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-vue-query-client-'))
      try {
        const out = path.join(dir, 'index.ts')
        const simpleOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/users': {
              get: {
                'x-pagination': true,
                summary: 'Get users',
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(
            hooks(simpleOpenAPI, out, '../api', 'vue-query', {
              clientName: 'authClient',
            }),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import { useQuery, useInfiniteQuery } from '@tanstack/vue-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/vue-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { authClient } from '../api'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey() {
  return ['users', '/users'] as const
}

export function getGetUsersQueryOptions(options?: ClientRequestOptions) {
  return {
    queryKey: getGetUsersQueryKey(),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        authClient.users.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  }
}

export function useGetUsers<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<
            ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
          >,
          TError,
          TData,
          Awaited<
            ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
          >,
          ReturnType<typeof getGetUsersQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: getGetUsersQueryKey(),
      queryFn({ signal }) {
        return parseResponse(
          authClient.users.$get(undefined, {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey() {
  return ['users', '/users', 'infinite'] as const
}

export function getGetUsersInfiniteQueryOptions<TPageParam = unknown>(
  pagination: {
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof authClient.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return {
    queryKey: getGetUsersInfiniteQueryKey(),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return parseResponse(
        authClient.users.$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof authClient.users.$get>
  },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          Awaited<
            ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
          >,
          TError,
          TData,
          ReturnType<typeof getGetUsersInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options
  return useInfiniteQuery(
    {
      ...queryOptions,
      queryKey: getGetUsersInfiniteQueryKey(),
      queryFn({ pageParam, signal }) {
        return parseResponse(
          authClient.users.$get(pagination.getRequestArgs(pageParam), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  /** Test OpenAPI spec for operations without arguments */
  const openapiNoArgs = {
    openapi: '3.1.0',
    info: { title: 'No Args Test', version: '1.0.0' },
    paths: {
      '/ping': {
        get: {
          'x-pagination': true,
          summary: 'Ping',
          responses: { '200': { description: 'OK' } },
        },
        post: {
          summary: 'Post ping',
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  } as OpenAPI

  describe('vueQuery (no args operations)', () => {
    it('should generate hooks without args correctly', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-vue-query-noargs-'))
      try {
        const out = path.join(dir, 'index.ts')
        await Effect.runPromise(
          Effect.provide(hooks(openapiNoArgs, out, '../client', 'vue-query'), NodeFileSystem.layer),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import { useQuery, useInfiniteQuery, useMutation, mutationOptions } from '@tanstack/vue-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/vue-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPingKeyPrefix() {
  return ['ping'] as const
}

export function getGetPingQueryKey() {
  return ['ping', '/ping'] as const
}

export function getGetPingQueryOptions(options?: ClientRequestOptions) {
  return {
    queryKey: getGetPingQueryKey(),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client.ping.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  }
}

export function useGetPing<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
          TError,
          TData,
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
          ReturnType<typeof getGetPingQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetPingQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: getGetPingQueryKey(),
      queryFn({ signal }) {
        return parseResponse(
          client.ping.$get(undefined, {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetPingInfiniteQueryKey() {
  return ['ping', '/ping', 'infinite'] as const
}

export function getGetPingInfiniteQueryOptions<TPageParam = unknown>(
  pagination: { getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.ping.$get> },
  options?: ClientRequestOptions,
) {
  return {
    queryKey: getGetPingInfiniteQueryKey(),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return parseResponse(
        client.ping.$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetPingInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: { getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.ping.$get> },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
          TError,
          TData,
          ReturnType<typeof getGetPingInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options
  return useInfiniteQuery(
    {
      ...queryOptions,
      queryKey: getGetPingInfiniteQueryKey(),
      queryFn({ pageParam, signal }) {
        return parseResponse(
          client.ping.$get(pagination.getRequestArgs(pageParam), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getPostPingMutationKey() {
  return ['ping', '/ping', 'POST'] as const
}

export function getPostPingMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$post>>>>>,
    TError,
    void,
    TOnMutateResult
  >({
    mutationKey: getPostPingMutationKey(),
    async mutationFn() {
      return parseResponse(client.ping.$post(undefined, options))
    },
  })
}

export function usePostPing<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      Extract<
        UseMutationOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$post>>>>>,
          TError,
          void,
          TOnMutateResult
        >,
        { mutationFn?: unknown }
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPostPingMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('vueQuery (path with special characters)', () => {
    it('should generate hooks for hyphenated paths', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-vue-query-hyphen-'))
      try {
        const out = path.join(dir, 'index.ts')
        const hyphenOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/hono-x': {
              get: {
                'x-pagination': true,
                summary: 'HonoX',
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(hooks(hyphenOpenAPI, out, '../client', 'vue-query'), NodeFileSystem.layer),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import { useQuery, useInfiniteQuery } from '@tanstack/vue-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/vue-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoXKeyPrefix() {
  return ['hono-x'] as const
}

export function getGetHonoXQueryKey() {
  return ['hono-x', '/hono-x'] as const
}

export function getGetHonoXQueryOptions(options?: ClientRequestOptions) {
  return {
    queryKey: getGetHonoXQueryKey(),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client['hono-x'].$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  }
}

export function useGetHonoX<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<
            ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
          >,
          TError,
          TData,
          Awaited<
            ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
          >,
          ReturnType<typeof getGetHonoXQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetHonoXQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: getGetHonoXQueryKey(),
      queryFn({ signal }) {
        return parseResponse(
          client['hono-x'].$get(undefined, {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetHonoXInfiniteQueryKey() {
  return ['hono-x', '/hono-x', 'infinite'] as const
}

export function getGetHonoXInfiniteQueryOptions<TPageParam = unknown>(
  pagination: {
    getRequestArgs: (pageParam: unknown) => InferRequestType<(typeof client)['hono-x']['$get']>
  },
  options?: ClientRequestOptions,
) {
  return {
    queryKey: getGetHonoXInfiniteQueryKey(),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return parseResponse(
        client['hono-x'].$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetHonoXInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    getRequestArgs: (pageParam: unknown) => InferRequestType<(typeof client)['hono-x']['$get']>
  },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          Awaited<
            ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
          >,
          TError,
          TData,
          ReturnType<typeof getGetHonoXInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options
  return useInfiniteQuery(
    {
      ...queryOptions,
      queryKey: getGetHonoXInfiniteQueryKey(),
      queryFn({ pageParam, signal }) {
        return parseResponse(
          client['hono-x'].$get(pagination.getRequestArgs(pageParam), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('vueQuery (path parameters)', () => {
    it('should generate hooks for path with parameters', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-vue-query-params-'))
      try {
        const out = path.join(dir, 'index.ts')
        const paramOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/users/{id}': {
              get: {
                'x-pagination': true,
                summary: 'Get user',
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: { '200': { description: 'OK' } },
              },
              delete: {
                summary: 'Delete user',
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: { '204': { description: 'Deleted' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(hooks(paramOpenAPI, out, '../client', 'vue-query'), NodeFileSystem.layer),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import { useQuery, useInfiniteQuery, useMutation, mutationOptions } from '@tanstack/vue-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/vue-query'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersIdQueryKey(
  args: MaybeRefOrGetter<InferRequestType<(typeof client.users)[':id']['$get']>>,
) {
  return ['users', '/users/{id}', toValue(args)] as const
}

export function getGetUsersIdQueryOptions(
  args: MaybeRefOrGetter<InferRequestType<(typeof client.users)[':id']['$get']>>,
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetUsersIdQueryKey(args)),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client.users[':id'].$get(toValue(args), { ...options, init: { ...options?.init, signal } }),
      )
    },
  }
}

export function useGetUsersId<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
  >,
  TError = DefaultError,
>(
  args: MaybeRefOrGetter<InferRequestType<(typeof client.users)[':id']['$get']>>,
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
            >
          >,
          TError,
          TData,
          Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
            >
          >,
          ReturnType<typeof getGetUsersIdQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetUsersIdQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: computed(() => getGetUsersIdQueryKey(args)),
      queryFn({ signal }) {
        return parseResponse(
          client.users[':id'].$get(toValue(args), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetUsersIdInfiniteQueryKey(
  args: MaybeRefOrGetter<InferRequestType<(typeof client.users)[':id']['$get']>>,
) {
  return ['users', '/users/{id}', 'infinite', toValue(args)] as const
}

export function getGetUsersIdInfiniteQueryOptions<TPageParam = unknown>(
  args: MaybeRefOrGetter<InferRequestType<(typeof client.users)[':id']['$get']>>,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<(typeof client.users)[':id']['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.users)[':id']['$get']>
  },
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetUsersIdInfiniteQueryKey(args)),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return parseResponse(
        client.users[':id'].$get(pagination.getRequestArgs(toValue(args), pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetUsersIdInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: MaybeRefOrGetter<InferRequestType<(typeof client.users)[':id']['$get']>>,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<(typeof client.users)[':id']['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.users)[':id']['$get']>
  },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
            >
          >,
          TError,
          TData,
          ReturnType<typeof getGetUsersIdInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options
  return useInfiniteQuery(
    {
      ...queryOptions,
      queryKey: computed(() => getGetUsersIdInfiniteQueryKey(args)),
      queryFn({ pageParam, signal }) {
        return parseResponse(
          client.users[':id'].$get(pagination.getRequestArgs(toValue(args), pageParam), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getDeleteUsersIdMutationKey() {
  return ['users', '/users/{id}', 'DELETE'] as const
}

export function getDeleteUsersIdMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$delete']>>>
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.users)[':id']['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteUsersIdMutationKey(),
    async mutationFn(args: InferRequestType<(typeof client.users)[':id']['$delete']>) {
      return parseResponse(client.users[':id'].$delete(args, options))
    },
  })
}

export function useDeleteUsersId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      Extract<
        UseMutationOptions<
          | Awaited<
              ReturnType<
                typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$delete']>>>
              >
            >
          | undefined,
          TError,
          InferRequestType<(typeof client.users)[':id']['$delete']>,
          TOnMutateResult
        >,
        { mutationFn?: unknown }
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getDeleteUsersIdMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('vueQuery (invalid paths)', () => {
    it('should return error for invalid OpenAPI paths', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-vue-query-invalid-'))
      try {
        const out = path.join(dir, 'index.ts')
        const invalidOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          // paths is undefined
        } as unknown as OpenAPI

        const error = await Effect.runPromise(
          Effect.flip(
            Effect.provide(
              hooks(invalidOpenAPI, out, '../client', 'vue-query'),
              NodeFileSystem.layer,
            ),
          ),
        )
        expect(error.message).toBe('Invalid OpenAPI paths')
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('vueQuery (PUT/PATCH methods)', () => {
    it('should generate hooks for PUT and PATCH methods', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-vue-query-put-patch-'))
      try {
        const out = path.join(dir, 'index.ts')
        const putPatchOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/users/{id}': {
              put: {
                summary: 'Replace user',
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                requestBody: {
                  required: true,
                  content: { 'application/json': { schema: { type: 'object' } } },
                },
                responses: { '200': { description: 'OK' } },
              },
              patch: {
                summary: 'Update user',
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                requestBody: {
                  required: true,
                  content: { 'application/json': { schema: { type: 'object' } } },
                },
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI

        await expect(
          Effect.runPromise(
            Effect.provide(
              hooks(putPatchOpenAPI, out, '../client', 'vue-query'),
              NodeFileSystem.layer,
            ),
          ),
        ).resolves.toBe(`Generated vue-query hooks written to ${out}`)

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import { useMutation, mutationOptions } from '@tanstack/vue-query'
import type { UseMutationOptions, DefaultError, QueryClient } from '@tanstack/vue-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getPutUsersIdMutationKey() {
  return ['users', '/users/{id}', 'PUT'] as const
}

export function getPutUsersIdMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$put']>>>>
    >,
    TError,
    InferRequestType<(typeof client.users)[':id']['$put']>,
    TOnMutateResult
  >({
    mutationKey: getPutUsersIdMutationKey(),
    async mutationFn(args: InferRequestType<(typeof client.users)[':id']['$put']>) {
      return parseResponse(client.users[':id'].$put(args, options))
    },
  })
}

export function usePutUsersId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      Extract<
        UseMutationOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$put']>>>
            >
          >,
          TError,
          InferRequestType<(typeof client.users)[':id']['$put']>,
          TOnMutateResult
        >,
        { mutationFn?: unknown }
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPutUsersIdMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}

export function getPatchUsersIdMutationKey() {
  return ['users', '/users/{id}', 'PATCH'] as const
}

export function getPatchUsersIdMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$patch']>>>>
    >,
    TError,
    InferRequestType<(typeof client.users)[':id']['$patch']>,
    TOnMutateResult
  >({
    mutationKey: getPatchUsersIdMutationKey(),
    async mutationFn(args: InferRequestType<(typeof client.users)[':id']['$patch']>) {
      return parseResponse(client.users[':id'].$patch(args, options))
    },
  })
}

export function usePatchUsersId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      Extract<
        UseMutationOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$patch']>>>
            >
          >,
          TError,
          InferRequestType<(typeof client.users)[':id']['$patch']>,
          TOnMutateResult
        >,
        { mutationFn?: unknown }
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPatchUsersIdMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('vueQuery (header parameters excluded from query key)', () => {
    it('omits header field from queryKey arg and infinite queryKey arg', async () => {
      const spec = {
        openapi: '3.1.0',
        info: { title: 'T', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              'x-pagination': true,
              parameters: [
                { name: 'limit', in: 'query', schema: { type: 'integer' } },
                { name: 'x-tenant', in: 'header', schema: { type: 'string' }, required: true },
              ],
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-vq-header-'))
      try {
        const out = path.join(dir, 'index.ts')
        await Effect.runPromise(
          Effect.provide(hooks(spec, out, '../client', 'vue-query'), NodeFileSystem.layer),
        )
        const code = fs.readFileSync(out, 'utf8')
        expect(code).toBe(`import { useQuery, useInfiniteQuery } from '@tanstack/vue-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/vue-query'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
) {
  const { header: _, ...keyArgs } = toValue(args)
  return ['users', '/users', keyArgs] as const
}

export function getGetUsersQueryOptions(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetUsersQueryKey(args)),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client.users.$get(toValue(args), { ...options, init: { ...options?.init, signal } }),
      )
    },
  }
}

export function useGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          TError,
          TData,
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          ReturnType<typeof getGetUsersQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: computed(() => getGetUsersQueryKey(args)),
      queryFn({ signal }) {
        return parseResponse(
          client.users.$get(toValue(args), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
) {
  const { header: _, ...keyArgs } = toValue(args)
  return ['users', '/users', 'infinite', keyArgs] as const
}

export function getGetUsersInfiniteQueryOptions<TPageParam = unknown>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetUsersInfiniteQueryKey(args)),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(toValue(args), pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          TError,
          TData,
          ReturnType<typeof getGetUsersInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options
  return useInfiniteQuery(
    {
      ...queryOptions,
      queryKey: computed(() => getGetUsersInfiniteQueryKey(args)),
      queryFn({ pageParam, signal }) {
        return parseResponse(
          client.users.$get(pagination.getRequestArgs(toValue(args), pageParam), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})

describe('svelte-query hooks', () => {
  /** Simple OpenAPI spec for basic tests */
  const openapiSimple = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/pets': {
        get: {
          'x-pagination': true,
          summary: 'List pets',
          parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer' } }],
          responses: { '200': { description: 'OK' } },
        },
        post: {
          summary: 'Create pet',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          responses: { '201': { description: 'Created' } },
        },
      },
      '/pets/{petId}': {
        get: {
          'x-pagination': true,
          summary: 'Get pet',
          parameters: [{ name: 'petId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'OK' } },
        },
        put: {
          summary: 'Update pet',
          parameters: [{ name: 'petId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          responses: { '200': { description: 'OK' } },
        },
        delete: {
          summary: 'Delete pet',
          parameters: [{ name: 'petId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '204': { description: 'Deleted' } },
        },
      },
    },
  } as OpenAPI

  describe('svelteQuery', () => {
    it('should generate the correct svelte-query hooks code', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-svelte-query-'))
      try {
        const out = path.join(dir, 'index.ts')
        const result = await Effect.runPromise(
          Effect.provide(
            hooks(openapiSimple, out, '../client', 'svelte-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  createQuery,
  createInfiniteQuery,
  createMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/svelte-query'
import type {
  CreateQueryOptions,
  QueryFunctionContext,
  CreateInfiniteQueryOptions,
  InfiniteData,
  CreateMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/svelte-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPetsKeyPrefix() {
  return ['pets'] as const
}

export function getGetPetsQueryKey(args: InferRequestType<typeof client.pets.$get>) {
  return ['pets', '/pets', args] as const
}

export function getGetPetsQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.pets.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetPetsQueryKey>
  >({
    queryKey: getGetPetsQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.pets.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function createGetPets<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>>,
  TError = DefaultError,
>(
  args: () => InferRequestType<typeof client.pets.$get>,
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetPetsQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetPetsQueryOptions<TData, TError>(args(), clientOptions), ...query }
  }, queryClient)
}

export function getGetPetsInfiniteQueryKey(args: InferRequestType<typeof client.pets.$get>) {
  return ['pets', '/pets', 'infinite', args] as const
}

export function getGetPetsInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.pets.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.pets.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.pets.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetPetsInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetPetsInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetPetsInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.pets.$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetPetsInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => InferRequestType<typeof client.pets.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.pets.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.pets.$get>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetPetsInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetPetsInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        clientOptions,
      ),
      ...query,
    }
  }, queryClient)
}

export function getPostPetsMutationKey() {
  return ['pets', '/pets', 'POST'] as const
}

export function getPostPetsMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$post>>>>>,
    TError,
    InferRequestType<typeof client.pets.$post>,
    TOnMutateResult
  >({
    mutationKey: getPostPetsMutationKey(),
    async mutationFn(args: InferRequestType<typeof client.pets.$post>) {
      return parseResponse(client.pets.$post(args, options))
    },
  })
}

export function createPostPets<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      CreateMutationOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.pets.$post>>>>>,
        TError,
        InferRequestType<typeof client.pets.$post>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getPostPetsMutationOptions<TError, TOnMutateResult>(clientOptions)
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  }, queryClient)
}

export function getGetPetsPetIdQueryKey(
  args: InferRequestType<(typeof client.pets)[':petId']['$get']>,
) {
  return ['pets', '/pets/{petId}', args] as const
}

export function getGetPetsPetIdQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>>
  >,
  TError = DefaultError,
>(args: InferRequestType<(typeof client.pets)[':petId']['$get']>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetPetsPetIdQueryKey>
  >({
    queryKey: getGetPetsPetIdQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.pets[':petId'].$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function createGetPetsPetId<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>>
  >,
  TError = DefaultError,
>(
  args: () => InferRequestType<(typeof client.pets)[':petId']['$get']>,
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetPetsPetIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetPetsPetIdQueryOptions<TData, TError>(args(), clientOptions), ...query }
  }, queryClient)
}

export function getGetPetsPetIdInfiniteQueryKey(
  args: InferRequestType<(typeof client.pets)[':petId']['$get']>,
) {
  return ['pets', '/pets/{petId}', 'infinite', args] as const
}

export function getGetPetsPetIdInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.pets)[':petId']['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.pets)[':petId']['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.pets)[':petId']['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetPetsPetIdInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetPetsPetIdInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetPetsPetIdInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.pets[':petId'].$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetPetsPetIdInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => InferRequestType<(typeof client.pets)[':petId']['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.pets)[':petId']['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.pets)[':petId']['$get']>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$get']>>>
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetPetsPetIdInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetPetsPetIdInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        clientOptions,
      ),
      ...query,
    }
  }, queryClient)
}

export function getPutPetsPetIdMutationKey() {
  return ['pets', '/pets/{petId}', 'PUT'] as const
}

export function getPutPetsPetIdMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$put']>>>>
    >,
    TError,
    InferRequestType<(typeof client.pets)[':petId']['$put']>,
    TOnMutateResult
  >({
    mutationKey: getPutPetsPetIdMutationKey(),
    async mutationFn(args: InferRequestType<(typeof client.pets)[':petId']['$put']>) {
      return parseResponse(client.pets[':petId'].$put(args, options))
    },
  })
}

export function createPutPetsPetId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      CreateMutationOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$put']>>>
          >
        >,
        TError,
        InferRequestType<(typeof client.pets)[':petId']['$put']>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getPutPetsPetIdMutationOptions<TError, TOnMutateResult>(clientOptions)
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  }, queryClient)
}

export function getDeletePetsPetIdMutationKey() {
  return ['pets', '/pets/{petId}', 'DELETE'] as const
}

export function getDeletePetsPetIdMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$delete']>>>
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.pets)[':petId']['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeletePetsPetIdMutationKey(),
    async mutationFn(args: InferRequestType<(typeof client.pets)[':petId']['$delete']>) {
      return parseResponse(client.pets[':petId'].$delete(args, options))
    },
  })
}

export function createDeletePetsPetId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      CreateMutationOptions<
        | Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.pets)[':petId']['$delete']>>>
            >
          >
        | undefined,
        TError,
        InferRequestType<(typeof client.pets)[':petId']['$delete']>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getDeletePetsPetIdMutationOptions<TError, TOnMutateResult>(
      clientOptions,
    )
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  }, queryClient)
}
`

        expect(code).toBe(expected)
        expect(result).toBe(`Generated svelte-query hooks written to ${out}`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  /** OpenAPI spec for custom client name test */
  const openapiCustomClient = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/users': {
        get: {
          'x-pagination': true,
          summary: 'Get users',
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  } as OpenAPI

  describe('svelteQuery (custom client name)', () => {
    it('should generate code with custom client name', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-svelte-query-client-'))
      try {
        const out = path.join(dir, 'index.ts')

        await Effect.runPromise(
          Effect.provide(
            hooks(openapiCustomClient, out, '../api', 'svelte-query', {
              clientName: 'authClient',
            }),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  createQuery,
  createInfiniteQuery,
  queryOptions,
  infiniteQueryOptions,
} from '@tanstack/svelte-query'
import type {
  CreateQueryOptions,
  QueryFunctionContext,
  CreateInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/svelte-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { authClient } from '../api'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey() {
  return ['users', '/users'] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        authClient.users.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function createGetUsers<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetUsersQueryOptions<TData, TError>(clientOptions), ...query }
  }, queryClient)
}

export function getGetUsersInfiniteQueryKey() {
  return ['users', '/users', 'infinite'] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof authClient.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        authClient.users.$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof authClient.users.$get>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof authClient.users.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...query,
    }
  }, queryClient)
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  /** Test OpenAPI spec for operations without arguments */
  const openapiNoArgs = {
    openapi: '3.1.0',
    info: { title: 'No Args Test', version: '1.0.0' },
    paths: {
      '/ping': {
        get: {
          'x-pagination': true,
          summary: 'Ping',
          responses: { '200': { description: 'OK' } },
        },
        post: {
          summary: 'Post ping',
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  } as OpenAPI

  describe('svelteQuery (no args operations)', () => {
    it('should generate hooks without args correctly', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-svelte-query-noargs-'))
      try {
        const out = path.join(dir, 'index.ts')
        await Effect.runPromise(
          Effect.provide(
            hooks(openapiNoArgs, out, '../client', 'svelte-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  createQuery,
  createInfiniteQuery,
  createMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/svelte-query'
import type {
  CreateQueryOptions,
  QueryFunctionContext,
  CreateInfiniteQueryOptions,
  InfiniteData,
  CreateMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/svelte-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPingKeyPrefix() {
  return ['ping'] as const
}

export function getGetPingQueryKey() {
  return ['ping', '/ping'] as const
}

export function getGetPingQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetPingQueryKey>
  >({
    queryKey: getGetPingQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.ping.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function createGetPing<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetPingQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetPingQueryOptions<TData, TError>(clientOptions), ...query }
  }, queryClient)
}

export function getGetPingInfiniteQueryKey() {
  return ['ping', '/ping', 'infinite'] as const
}

export function getGetPingInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.ping.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetPingInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetPingInfiniteQueryKey(),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetPingInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.ping.$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetPingInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<typeof client.ping.$get>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetPingInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetPingInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...query,
    }
  }, queryClient)
}

export function getPostPingMutationKey() {
  return ['ping', '/ping', 'POST'] as const
}

export function getPostPingMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$post>>>>>,
    TError,
    void,
    TOnMutateResult
  >({
    mutationKey: getPostPingMutationKey(),
    async mutationFn() {
      return parseResponse(client.ping.$post(undefined, options))
    },
  })
}

export function createPostPing<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      CreateMutationOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.ping.$post>>>>>,
        TError,
        void,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getPostPingMutationOptions<TError, TOnMutateResult>(clientOptions)
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  }, queryClient)
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('svelteQuery (path with special characters)', () => {
    it('should generate hooks for hyphenated paths', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-svelte-query-hyphen-'))
      try {
        const out = path.join(dir, 'index.ts')
        const hyphenOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/hono-x': {
              get: {
                'x-pagination': true,
                summary: 'HonoX',
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(
            hooks(hyphenOpenAPI, out, '../client', 'svelte-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  createQuery,
  createInfiniteQuery,
  queryOptions,
  infiniteQueryOptions,
} from '@tanstack/svelte-query'
import type {
  CreateQueryOptions,
  QueryFunctionContext,
  CreateInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/svelte-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoXKeyPrefix() {
  return ['hono-x'] as const
}

export function getGetHonoXQueryKey() {
  return ['hono-x', '/hono-x'] as const
}

export function getGetHonoXQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetHonoXQueryKey>
  >({
    queryKey: getGetHonoXQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client['hono-x'].$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function createGetHonoX<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
  >,
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetHonoXQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetHonoXQueryOptions<TData, TError>(clientOptions), ...query }
  }, queryClient)
}

export function getGetHonoXInfiniteQueryKey() {
  return ['hono-x', '/hono-x', 'infinite'] as const
}

export function getGetHonoXInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<(typeof client)['hono-x']['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetHonoXInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetHonoXInfiniteQueryKey(),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetHonoXInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client['hono-x'].$get(pagination.getRequestArgs(pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetHonoXInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (pageParam: unknown) => InferRequestType<(typeof client)['hono-x']['$get']>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client)['hono-x']['$get']>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetHonoXInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetHonoXInfiniteQueryOptions<TData, TError, TPageParam>(pagination, clientOptions),
      ...query,
    }
  }, queryClient)
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('svelteQuery (path parameters)', () => {
    it('should generate hooks for path with parameters', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-svelte-query-params-'))
      try {
        const out = path.join(dir, 'index.ts')
        const paramOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/users/{id}': {
              get: {
                'x-pagination': true,
                summary: 'Get user',
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: { '200': { description: 'OK' } },
              },
              delete: {
                summary: 'Delete user',
                parameters: [
                  { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
                ],
                responses: { '204': { description: 'Deleted' } },
              },
            },
          },
        } as OpenAPI

        await Effect.runPromise(
          Effect.provide(
            hooks(paramOpenAPI, out, '../client', 'svelte-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  createQuery,
  createInfiniteQuery,
  createMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/svelte-query'
import type {
  CreateQueryOptions,
  QueryFunctionContext,
  CreateInfiniteQueryOptions,
  InfiniteData,
  CreateMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/svelte-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersIdQueryKey(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
) {
  return ['users', '/users/{id}', args] as const
}

export function getGetUsersIdQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
  >,
  TError = DefaultError,
>(args: InferRequestType<(typeof client.users)[':id']['$get']>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetUsersIdQueryKey>
  >({
    queryKey: getGetUsersIdQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users[':id'].$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function createGetUsersId<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
  >,
  TError = DefaultError,
>(
  args: () => InferRequestType<(typeof client.users)[':id']['$get']>,
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetUsersIdQueryOptions<TData, TError>(args(), clientOptions), ...query }
  }, queryClient)
}

export function getGetUsersIdInfiniteQueryKey(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
) {
  return ['users', '/users/{id}', 'infinite', args] as const
}

export function getGetUsersIdInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.users)[':id']['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.users)[':id']['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.users)[':id']['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >,
    TError,
    TData,
    ReturnType<typeof getGetUsersIdInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersIdInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersIdInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users[':id'].$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetUsersIdInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => InferRequestType<(typeof client.users)[':id']['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.users)[':id']['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.users)[':id']['$get']>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$get']>>>
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetUsersIdInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetUsersIdInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        clientOptions,
      ),
      ...query,
    }
  }, queryClient)
}

export function getDeleteUsersIdMutationKey() {
  return ['users', '/users/{id}', 'DELETE'] as const
}

export function getDeleteUsersIdMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$delete']>>>
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.users)[':id']['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteUsersIdMutationKey(),
    async mutationFn(args: InferRequestType<(typeof client.users)[':id']['$delete']>) {
      return parseResponse(client.users[':id'].$delete(args, options))
    },
  })
}

export function createDeleteUsersId<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      CreateMutationOptions<
        | Awaited<
            ReturnType<
              typeof parseResponse<Awaited<ReturnType<(typeof client.users)[':id']['$delete']>>>
            >
          >
        | undefined,
        TError,
        InferRequestType<(typeof client.users)[':id']['$delete']>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getDeleteUsersIdMutationOptions<TError, TOnMutateResult>(clientOptions)
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  }, queryClient)
}
`
        expect(code).toBe(expected)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('svelteQuery (invalid paths)', () => {
    it('should return error for invalid OpenAPI paths', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-svelte-query-invalid-'))
      try {
        const out = path.join(dir, 'index.ts')
        const invalidOpenAPI = {
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          // paths is undefined
        } as unknown as OpenAPI

        const error = await Effect.runPromise(
          Effect.flip(
            Effect.provide(
              hooks(invalidOpenAPI, out, '../client', 'svelte-query'),
              NodeFileSystem.layer,
            ),
          ),
        )
        expect(error.message).toBe('Invalid OpenAPI paths')
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })

  describe('svelteQuery (header parameters excluded from query key)', () => {
    it('omits header field from queryKey arg in createQuery and infinite hook', async () => {
      const spec = {
        openapi: '3.1.0',
        info: { title: 'T', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              'x-pagination': true,
              parameters: [
                { name: 'limit', in: 'query', schema: { type: 'integer' } },
                { name: 'x-tenant', in: 'header', schema: { type: 'string' }, required: true },
              ],
              responses: { '200': { description: 'OK' } },
            },
          },
        },
      } as OpenAPI
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-sv-header-'))
      try {
        const out = path.join(dir, 'index.ts')
        await Effect.runPromise(
          Effect.provide(hooks(spec, out, '../client', 'svelte-query'), NodeFileSystem.layer),
        )
        const code = fs.readFileSync(out, 'utf8')
        expect(code).toBe(`import {
  createQuery,
  createInfiniteQuery,
  queryOptions,
  infiniteQueryOptions,
} from '@tanstack/svelte-query'
import type {
  CreateQueryOptions,
  QueryFunctionContext,
  CreateInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/svelte-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, ...keyArgs } = args
  return ['users', '/users', keyArgs] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.users.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function createGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: () => InferRequestType<typeof client.users.$get>,
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetUsersQueryOptions<TData, TError>(args(), clientOptions), ...query }
  }, queryClient)
}

export function getGetUsersInfiniteQueryKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, ...keyArgs } = args
  return ['users', '/users', 'infinite', keyArgs] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        clientOptions,
      ),
      ...query,
    }
  }, queryClient)
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})

describe('angular-query hooks', () => {
  const openapiSimple = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/hono': {
        get: { responses: { '200': { description: 'OK' } } },
      },
      '/users': {
        get: {
          'x-pagination': true,
          parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer' } }],
          responses: { '200': { description: 'OK' } },
        },
        post: {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
          responses: { '201': { description: 'Created' } },
        },
      },
    },
  } as OpenAPI

  describe('angularQuery', () => {
    it('should generate the correct angular-query hooks code', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-angular-query-'))
      try {
        const out = path.join(dir, 'index.ts')
        const result = await Effect.runPromise(
          Effect.provide(
            hooks(openapiSimple, out, '../client', 'angular-query'),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        const expected = `import {
  injectQuery,
  injectInfiniteQuery,
  injectMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/angular-query'
import type {
  CreateQueryOptions,
  QueryFunctionContext,
  CreateInfiniteQueryOptions,
  InfiniteData,
  CreateMutationOptions,
  DefaultError,
} from '@tanstack/angular-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoKeyPrefix() {
  return ['hono'] as const
}

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetHonoQueryKey() {
  return ['hono', '/hono'] as const
}

export function getGetHonoQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetHonoQueryKey>
  >({
    queryKey: getGetHonoQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.hono.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function injectGetHono<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
) {
  return injectQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetHonoQueryOptions<TData, TError>(clientOptions), ...query }
  })
}

export function getGetUsersQueryKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', args] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.users.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function injectGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: () => InferRequestType<typeof client.users.$get>,
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
) {
  return injectQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetUsersQueryOptions<TData, TError>(args(), clientOptions), ...query }
  })
}

export function getGetUsersInfiniteQueryKey(args: InferRequestType<typeof client.users.$get>) {
  return ['users', '/users', 'infinite', args] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function injectGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
) {
  return injectInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        clientOptions,
      ),
      ...query,
    }
  })
}

export function getPostUsersMutationKey() {
  return ['users', '/users', 'POST'] as const
}

export function getPostUsersMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
    TError,
    InferRequestType<typeof client.users.$post>,
    TOnMutateResult
  >({
    mutationKey: getPostUsersMutationKey(),
    async mutationFn(args: InferRequestType<typeof client.users.$post>) {
      return parseResponse(client.users.$post(args, options))
    },
  })
}

export function injectPostUsers<TError = DefaultError, TOnMutateResult = unknown>(
  options?: () => {
    mutation?: Omit<
      CreateMutationOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$post>>>>>,
        TError,
        InferRequestType<typeof client.users.$post>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
) {
  return injectMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getPostUsersMutationOptions<TError, TOnMutateResult>(clientOptions)
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  })
}
`

        expect(code).toBe(expected)
        expect(result).toBe(`Generated angular-query hooks written to ${out}`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })

    // Angular replaces suspense with Signal-based reactivity, so no suspense hooks are emitted.
    it('does not emit any suspense hook (Signal-based reactivity replaces it)', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-angular-query-suspense-'))
      try {
        const out = path.join(dir, 'index.ts')
        await Effect.runPromise(
          Effect.provide(
            hooks(
              {
                openapi: '3.1.0',
                info: { title: 'Test', version: '1.0.0' },
                paths: { '/hono': { get: { responses: { '200': { description: 'OK' } } } } },
              } as OpenAPI,
              out,
              '../client',
              'angular-query',
            ),
            NodeFileSystem.layer,
          ),
        )

        const code = fs.readFileSync(out, 'utf8')
        expect(code).toBe(`import { injectQuery, queryOptions } from '@tanstack/angular-query'
import type { CreateQueryOptions, DefaultError } from '@tanstack/angular-query'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getHonoKeyPrefix() {
  return ['hono'] as const
}

export function getGetHonoQueryKey() {
  return ['hono', '/hono'] as const
}

export function getGetHonoQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetHonoQueryKey>
  >({
    queryKey: getGetHonoQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.hono.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function injectGetHono<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.hono.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetHonoQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
) {
  return injectQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetHonoQueryOptions<TData, TError>(clientOptions), ...query }
  })
}
`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})

// The hooks of TanStack Query, generated to a file of their own and read back.
// TanStack Query のフックを専用のファイルに生成し、読み戻す。
async function generateGrouped(document: OpenAPI, options: Parameters<typeof hooks>[4]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-groups-'))
  const out = path.join(dir, 'query.ts')
  await Effect.runPromise(
    Effect.provide(
      hooks(document, out, './client', 'tanstack-query', options),
      NodeFileSystem.layer,
    ),
  )
  return fs.readFileSync(out, 'utf8')
}

describe('hooks: the groups of a split application', () => {
  const ok = { '200': { description: 'OK' } }
  // `/` is the group __root.
  // `/` は __root グループである。
  const spec = {
    openapi: '3.1.0',
    info: { title: 'Library', version: '1.0.0' },
    paths: {
      '/': { get: { responses: ok } },
      '/books': { get: { tags: ['Library'], responses: ok }, post: { responses: ok } },
      '/v2-public/ping': { get: { responses: ok } },
    },
  } as OpenAPI
  // Every route belongs to a group.
  // すべてのルートが、いずれかのグループに属する。
  const grouped = {
    openapi: '3.1.0',
    info: { title: 'Library', version: '1.0.0' },
    paths: { '/books': { get: { responses: ok } }, '/items': { get: { responses: ok } } },
  } as OpenAPI

  // Each hook calls the client of its group.
  // 各フックは、自身のグループのクライアントを呼び出す。
  it('imports the client of every group the hooks call', async () => {
    const code = await generateGrouped(spec, {
      grouping: (route) => handlerGroupOf(route),
      basePath: '/api',
    })
    expect(code).toBe(`import {
  useQuery,
  useSuspenseQuery,
  useMutation,
  queryOptions,
  mutationOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  UseSuspenseQueryOptions,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { __rootClient, booksClient, v2PublicClient } from './client'

export function getBooksKeyPrefix() {
  return ['books'] as const
}

export function getV2PublicKeyPrefix() {
  return ['v2-public'] as const
}

export function getGetQueryKey() {
  return ['', '/'] as const
}

export function getGetQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetQueryKey>
  >({
    queryKey: getGetQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        __rootClient.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGet<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetBooksQueryKey() {
  return ['books', '/books'] as const
}

export function getGetBooksQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetBooksQueryKey>
  >({
    queryKey: getGetBooksQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        booksClient.books.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetBooks<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetBooksSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getPostBooksMutationKey() {
  return ['books', '/books', 'POST'] as const
}

export function getPostBooksMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$post>>>>>,
    TError,
    void,
    TOnMutateResult
  >({
    mutationKey: getPostBooksMutationKey(),
    async mutationFn() {
      return parseResponse(booksClient.books.$post(undefined, options))
    },
  })
}

export function usePostBooks<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$post>>>>
        >,
        TError,
        void,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPostBooksMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}

export function getGetV2PublicPingQueryKey() {
  return ['v2-public', '/v2-public/ping'] as const
}

export function getGetV2PublicPingQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetV2PublicPingQueryKey>
  >({
    queryKey: getGetV2PublicPingQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        v2PublicClient['v2-public'].ping.$get(undefined, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function useGetV2PublicPing<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetV2PublicPingQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetV2PublicPingQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetV2PublicPingSuspense<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetV2PublicPingQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetV2PublicPingQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}
`)
  })

  // GET /books is tagged Library, which a grouping by tag goes by.
  // GET /books には Library タグが付いており、タグによるグループ分けではこれに従う。
  it('groups by the first tag where the grouping looks at tags', async () => {
    const code = await generateGrouped(spec, { grouping: byTag, basePath: '/api' })
    expect(code).toBe(`import {
  useQuery,
  useSuspenseQuery,
  useMutation,
  queryOptions,
  mutationOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  UseSuspenseQueryOptions,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { __rootClient, libraryClient, booksClient, v2PublicClient } from './client'

export function getBooksKeyPrefix() {
  return ['books'] as const
}

export function getV2PublicKeyPrefix() {
  return ['v2-public'] as const
}

export function getGetQueryKey() {
  return ['', '/'] as const
}

export function getGetQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetQueryKey>
  >({
    queryKey: getGetQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        __rootClient.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGet<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetBooksQueryKey() {
  return ['books', '/books'] as const
}

export function getGetBooksQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof libraryClient.books.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof libraryClient.books.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetBooksQueryKey>
  >({
    queryKey: getGetBooksQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        libraryClient.books.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetBooks<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof libraryClient.books.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof libraryClient.books.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetBooksSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof libraryClient.books.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof libraryClient.books.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getPostBooksMutationKey() {
  return ['books', '/books', 'POST'] as const
}

export function getPostBooksMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$post>>>>>,
    TError,
    void,
    TOnMutateResult
  >({
    mutationKey: getPostBooksMutationKey(),
    async mutationFn() {
      return parseResponse(booksClient.books.$post(undefined, options))
    },
  })
}

export function usePostBooks<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$post>>>>
        >,
        TError,
        void,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPostBooksMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}

export function getGetV2PublicPingQueryKey() {
  return ['v2-public', '/v2-public/ping'] as const
}

export function getGetV2PublicPingQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetV2PublicPingQueryKey>
  >({
    queryKey: getGetV2PublicPingQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        v2PublicClient['v2-public'].ping.$get(undefined, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function useGetV2PublicPing<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetV2PublicPingQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetV2PublicPingQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetV2PublicPingSuspense<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetV2PublicPingQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetV2PublicPingQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}
`)
  })

  // The shape of a studio API, with a group named client: its hooks call clientClient, the
  // client of the group, and not client, the client of the routes of no group.
  // client という名前のグループを持つスタジオ API の形。そのフックはグループのクライアント
  // clientClient を呼び出す。どのグループにも属さないルート用の client ではない。
  it('calls clientClient from the hooks of the group client', async () => {
    const studio = {
      openapi: '3.1.0',
      info: { title: 'Studio', version: '1.0.0' },
      paths: {
        '/schema': { get: { tags: ['schema'], responses: ok } },
        '/db/counts': { get: { tags: ['db'], responses: ok } },
        '/client': { get: { tags: ['client'], responses: ok } },
        '/client/run': { post: { tags: ['client'], responses: ok } },
      },
    } as OpenAPI
    const code = await generateGrouped(studio, {
      grouping: (route) => handlerGroupOf(route),
      basePath: '/api',
    })
    expect(code).toBe(`import {
  useQuery,
  useSuspenseQuery,
  useMutation,
  queryOptions,
  mutationOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  UseSuspenseQueryOptions,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { schemaClient, dbClient, clientClient } from './client'

export function getClientKeyPrefix() {
  return ['client'] as const
}

export function getDbKeyPrefix() {
  return ['db'] as const
}

export function getSchemaKeyPrefix() {
  return ['schema'] as const
}

export function getGetSchemaQueryKey() {
  return ['schema', '/schema'] as const
}

export function getGetSchemaQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof schemaClient.schema.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof schemaClient.schema.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetSchemaQueryKey>
  >({
    queryKey: getGetSchemaQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        schemaClient.schema.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetSchema<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof schemaClient.schema.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof schemaClient.schema.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetSchemaQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetSchemaQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetSchemaSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof schemaClient.schema.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof schemaClient.schema.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetSchemaQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetSchemaQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetDbCountsQueryKey() {
  return ['db', '/db/counts'] as const
}

export function getGetDbCountsQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof dbClient.db.counts.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof dbClient.db.counts.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetDbCountsQueryKey>
  >({
    queryKey: getGetDbCountsQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        dbClient.db.counts.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetDbCounts<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof dbClient.db.counts.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof dbClient.db.counts.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetDbCountsQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetDbCountsQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetDbCountsSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof dbClient.db.counts.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof dbClient.db.counts.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetDbCountsQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetDbCountsQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetClientQueryKey() {
  return ['client', '/client'] as const
}

export function getGetClientQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof clientClient.client.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof clientClient.client.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetClientQueryKey>
  >({
    queryKey: getGetClientQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        clientClient.client.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetClient<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof clientClient.client.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof clientClient.client.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetClientQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetClientQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetClientSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof clientClient.client.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof clientClient.client.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetClientQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetClientQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getPostClientRunMutationKey() {
  return ['client', '/client/run', 'POST'] as const
}

export function getPostClientRunMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<
      ReturnType<typeof parseResponse<Awaited<ReturnType<typeof clientClient.client.run.$post>>>>
    >,
    TError,
    void,
    TOnMutateResult
  >({
    mutationKey: getPostClientRunMutationKey(),
    async mutationFn() {
      return parseResponse(clientClient.client.run.$post(undefined, options))
    },
  })
}

export function usePostClientRun<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<Awaited<ReturnType<typeof clientClient.client.run.$post>>>
          >
        >,
        TError,
        void,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPostClientRunMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}
`)
  })

  // An import that nothing uses would be an error in a strict project.
  // どこからも使われない import は、厳格な設定のプロジェクトではエラーになる。
  it('does not import __rootClient when no hook belongs to __root', async () => {
    const code = await generateGrouped(grouped, { grouping: (route) => handlerGroupOf(route) })
    expect(code)
      .toBe(`import { useQuery, useSuspenseQuery, queryOptions } from '@tanstack/react-query'
import type {
  UseQueryOptions,
  UseSuspenseQueryOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { booksClient, itemsClient } from './client'

export function getBooksKeyPrefix() {
  return ['books'] as const
}

export function getItemsKeyPrefix() {
  return ['items'] as const
}

export function getGetBooksQueryKey() {
  return ['books', '/books'] as const
}

export function getGetBooksQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetBooksQueryKey>
  >({
    queryKey: getGetBooksQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        booksClient.books.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetBooks<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetBooksSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetItemsQueryKey() {
  return ['items', '/items'] as const
}

export function getGetItemsQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof itemsClient.items.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof itemsClient.items.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetItemsQueryKey>
  >({
    queryKey: getGetItemsQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        itemsClient.items.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetItems<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof itemsClient.items.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof itemsClient.items.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetItemsQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetItemsQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetItemsSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof itemsClient.items.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof itemsClient.items.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetItemsQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetItemsQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}
`)
  })

  // Without a grouping every hook calls client.
  // グループ分けがなければ、すべてのフックが client を呼び出す。
  it('calls client everywhere without a grouping', async () => {
    const code = await generateGrouped(grouped, {})
    expect(code)
      .toBe(`import { useQuery, useSuspenseQuery, queryOptions } from '@tanstack/react-query'
import type {
  UseQueryOptions,
  UseSuspenseQueryOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from './client'

export function getBooksKeyPrefix() {
  return ['books'] as const
}

export function getItemsKeyPrefix() {
  return ['items'] as const
}

export function getGetBooksQueryKey() {
  return ['books', '/books'] as const
}

export function getGetBooksQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.books.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.books.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetBooksQueryKey>
  >({
    queryKey: getGetBooksQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.books.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetBooks<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.books.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.books.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetBooksSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.books.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.books.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetItemsQueryKey() {
  return ['items', '/items'] as const
}

export function getGetItemsQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetItemsQueryKey>
  >({
    queryKey: getGetItemsQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.items.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetItems<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetItemsQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetItemsQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetItemsSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetItemsQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetItemsQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}
`)
  })

  // The name the config gives is that of the client of the whole application; a split one
  // has a client for each group, __root included, and none of that name.
  // 設定で指定された名前はアプリケーション全体のクライアントのものである。分割された
  // アプリケーションには __root を含むグループごとのクライアントがあり、その名前のものはない。
  it('ignores the name the config gives when every hook belongs to a group', async () => {
    const code = await generateGrouped(spec, {
      clientName: 'http',
      grouping: (route) => handlerGroupOf(route),
      basePath: '/api',
    })
    expect(code).toBe(`import {
  useQuery,
  useSuspenseQuery,
  useMutation,
  queryOptions,
  mutationOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  UseSuspenseQueryOptions,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { __rootClient, booksClient, v2PublicClient } from './client'

export function getBooksKeyPrefix() {
  return ['books'] as const
}

export function getV2PublicKeyPrefix() {
  return ['v2-public'] as const
}

export function getGetQueryKey() {
  return ['', '/'] as const
}

export function getGetQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetQueryKey>
  >({
    queryKey: getGetQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        __rootClient.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGet<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof __rootClient.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetBooksQueryKey() {
  return ['books', '/books'] as const
}

export function getGetBooksQueryOptions<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetBooksQueryKey>
  >({
    queryKey: getGetBooksQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        booksClient.books.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetBooks<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetBooksSuspense<
  TData = Awaited<
    ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$get>>>>
        >,
        TError,
        TData,
        ReturnType<typeof getGetBooksQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetBooksQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getPostBooksMutationKey() {
  return ['books', '/books', 'POST'] as const
}

export function getPostBooksMutationOptions<TError = DefaultError, TOnMutateResult = unknown>(
  options?: ClientRequestOptions,
) {
  return mutationOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$post>>>>>,
    TError,
    void,
    TOnMutateResult
  >({
    mutationKey: getPostBooksMutationKey(),
    async mutationFn() {
      return parseResponse(booksClient.books.$post(undefined, options))
    },
  })
}

export function usePostBooks<TError = DefaultError, TOnMutateResult = unknown>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof booksClient.books.$post>>>>
        >,
        TError,
        void,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getPostBooksMutationOptions<TError, TOnMutateResult>(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}

export function getGetV2PublicPingQueryKey() {
  return ['v2-public', '/v2-public/ping'] as const
}

export function getGetV2PublicPingQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetV2PublicPingQueryKey>
  >({
    queryKey: getGetV2PublicPingQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        v2PublicClient['v2-public'].ping.$get(undefined, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function useGetV2PublicPing<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetV2PublicPingQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetV2PublicPingQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetV2PublicPingSuspense<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof v2PublicClient)['v2-public']['ping']['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetV2PublicPingQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetV2PublicPingQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}
`)
  })
})

describe('hooks: the root of an application under a base path', () => {
  const spec = {
    openapi: '3.1.0',
    info: { title: 'Root', version: '1.0.0' },
    paths: { '/': { get: { responses: { '200': { description: 'OK' } } } } },
  } as OpenAPI

  async function generate(basePath: string | undefined) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-root-'))
    const out = path.join(dir, 'query.ts')
    await Effect.runPromise(
      Effect.provide(
        hooks(spec, out, './client', 'tanstack-query', basePath === undefined ? {} : { basePath }),
        NodeFileSystem.layer,
      ),
    )
    return fs.readFileSync(out, 'utf8')
  }
  // The file for the root as the index of the client.
  const indexRoot = `import { useQuery, useSuspenseQuery, queryOptions } from '@tanstack/react-query'
import type {
  UseQueryOptions,
  UseSuspenseQueryOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from './client'

export function getGetQueryKey() {
  return ['', '/'] as const
}

export function getGetQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.index.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.index.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetQueryKey>
  >({
    queryKey: getGetQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.index.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGet<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.index.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.index.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.index.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.index.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}
`

  // Under a base path the client is handed out from below it, where the root of the
  // application is the client itself.
  // ベースパスの下では、クライアントはその下から渡される。そこでは、アプリケーションの
  // ルートパスはクライアントそのものである。
  it('calls the client itself for the root under a base path', async () => {
    const code = await generate('/api')
    expect(code)
      .toBe(`import { useQuery, useSuspenseQuery, queryOptions } from '@tanstack/react-query'
import type {
  UseQueryOptions,
  UseSuspenseQueryOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from './client'

export function getGetQueryKey() {
  return ['', '/'] as const
}

export function getGetQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.$get>>>>>,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetQueryKey>
  >({
    queryKey: getGetQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client.$get(undefined, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGet<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.$get>>>>>,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}
`)
  })

  // Without a base path the root is the index of the client.
  // ベースパスがなければ、ルートパスはクライアントの index である。
  it('calls the index of the client for the root without a base path', async () => {
    const code = await generate('/')
    expect(code).toBe(indexRoot)
  })

  // The same when no base path is given at all.
  // ベースパスがまったく指定されていない場合も同様である。
  it('calls the index of the client for the root when no base path is given', async () => {
    const code = await generate(undefined)
    expect(code).toBe(indexRoot)
  })
})

describe('hooks: a cookie parameter is left out of the key, as a header is', () => {
  // A header and a cookie say who asks, not what is asked for, and a token in the key would
  // be written out by a persisted cache. In the browser a cookie argument is not even sent.
  // ヘッダーとクッキーは「誰が求めるか」であって「何を求めるか」ではなく、キーに入った
  // トークンは永続化されたキャッシュに書き出される。ブラウザではクッキー引数は送信すらされない。
  const spec = {
    openapi: '3.1.0',
    info: { title: 'T', version: '1.0.0' },
    paths: {
      '/users': {
        get: {
          'x-pagination': true,
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
            { name: 'x-tenant', in: 'header', schema: { type: 'string' }, required: true },
            { name: 'session', in: 'cookie', schema: { type: 'string' }, required: true },
          ],
          responses: { '200': { description: 'OK' } },
        },
      },
      '/items': {
        get: {
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
            { name: 'session', in: 'cookie', schema: { type: 'string' }, required: true },
          ],
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  } as OpenAPI

  async function generate(library: Parameters<typeof hooks>[3]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-cookie-key-'))
    try {
      const out = path.join(dir, 'index.ts')
      await Effect.runPromise(
        Effect.provide(hooks(spec, out, '../client', library), NodeFileSystem.layer),
      )
      return fs.readFileSync(out, 'utf8')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }

  // The TanStack Query file, which the two tests below read.
  const tanstackQuery = `import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  queryOptions,
  infiniteQueryOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getItemsKeyPrefix() {
  return ['items'] as const
}

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, cookie: __, ...keyArgs } = args
  return ['users', '/users', keyArgs] as const
}

export function getGetUsersQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.users.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >({
    queryKey: getGetUsersQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.users.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetUsersSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetUsersQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, cookie: __, ...keyArgs } = args
  return ['users', '/users', 'infinite', keyArgs] as const
}

export function getGetUsersInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetUsersInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<ReturnType<typeof getGetUsersInfiniteQueryKey>, TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(args, pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetUsersSuspenseInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<typeof client.users.$get>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >,
      allPages: Awaited<
        ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetUsersInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetUsersInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getGetItemsQueryKey(args: InferRequestType<typeof client.items.$get>) {
  const { cookie: _, ...keyArgs } = args
  return ['items', '/items', keyArgs] as const
}

export function getGetItemsQueryOptions<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
  TError = DefaultError,
>(args: InferRequestType<typeof client.items.$get>, options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetItemsQueryKey>
  >({
    queryKey: getGetItemsQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.items.$get(args, { ...options, init: { ...options?.init, signal } }),
      )
    },
  })
}

export function useGetItems<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.items.$get>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetItemsQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetItemsQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetItemsSuspense<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
  TError = DefaultError,
>(
  args: InferRequestType<typeof client.items.$get>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
        TError,
        TData,
        ReturnType<typeof getGetItemsQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetItemsQueryOptions<TData, TError>(args, clientOptions), ...queryOptions },
    queryClient,
  )
}
`

  // Both are destructured away, in the query key and the infinite key alike.
  // query key と infinite key のどちらでも、両方が分割代入で取り除かれる。
  it('leaves header and cookie out of the TanStack Query keys', async () => {
    const code = await generate('tanstack-query')
    expect(code).toBe(tanstackQuery)
  })

  // A cookie alone is left out the same way.
  // クッキーだけの場合も、同じように取り除かれる。
  it('leaves a cookie alone out of the TanStack Query key', async () => {
    const code = await generate('tanstack-query')
    expect(code).toBe(tanstackQuery)
  })

  // The same for SWR, whose keys are built the same way.
  // キーの作り方が同じ SWR でも同様である。
  it('leaves header and cookie out of the SWR keys', async () => {
    const code = await generate('swr')
    expect(code).toBe(`import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getItemsKeyPrefix() {
  return ['items'] as const
}

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, cookie: __, ...keyArgs } = args
  return ['users', '/users', keyArgs] as const
}

export function useGetUsers<TError = unknown>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetUsersKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    >(swrKey, async () => parseResponse(client.users.$get(args, clientOptions)), restSwrOptions),
  }
}

export function useImmutableGetUsers<TError = unknown>(
  args: InferRequestType<typeof client.users.$get>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetUsersKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    >(swrKey, async () => parseResponse(client.users.$get(args, clientOptions)), restSwrOptions),
  }
}

export function getGetUsersInfiniteKey(args: InferRequestType<typeof client.users.$get>) {
  const { header: _, cookie: __, ...keyArgs } = args
  return ['users', '/users', 'infinite', keyArgs] as const
}

export function useGetUsersInfinite<TError = unknown>(
  args: InferRequestType<typeof client.users.$get>,
  options: {
    swr?: SWRInfiniteConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
      TError
    > & {
      swrKey?: (
        index: number,
        previousPageData: Awaited<
          ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>
        > | null,
      ) => readonly [...ReturnType<typeof getGetUsersInfiniteKey>, number] | null
      enabled?: boolean
    }
    options?: ClientRequestOptions
    pagination: {
      getRequestArgs: (
        args: InferRequestType<typeof client.users.$get>,
        index: number,
      ) => InferRequestType<typeof client.users.$get>
    }
  },
) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ?? ((index: number) => [...getGetUsersInfiniteKey(args), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , , index]: readonly [...ReturnType<typeof getGetUsersInfiniteKey>, number]) =>
      parseResponse(client.users.$get(pagination.getRequestArgs(args, index), clientOptions)),
    restSwrOptions,
  )
}

export function getGetItemsKey(args: InferRequestType<typeof client.items.$get>) {
  const { cookie: _, ...keyArgs } = args
  return ['items', '/items', keyArgs] as const
}

export function useGetItems<TError = unknown>(
  args: InferRequestType<typeof client.items.$get>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetItemsKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
      TError
    >(swrKey, async () => parseResponse(client.items.$get(args, clientOptions)), restSwrOptions),
  }
}

export function useImmutableGetItems<TError = unknown>(
  args: InferRequestType<typeof client.items.$get>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetItemsKey(args) : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
      TError
    >(swrKey, async () => parseResponse(client.items.$get(args, clientOptions)), restSwrOptions),
  }
}
`)
  })

  // Vue reads the arguments through toValue first.
  // Vue は先に toValue で引数を読む。
  it('leaves header and cookie out of the Vue Query keys', async () => {
    const code = await generate('vue-query')
    expect(code).toBe(`import { useQuery, useInfiniteQuery } from '@tanstack/vue-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseInfiniteQueryOptions,
  InfiniteData,
  DefaultError,
  QueryClient,
} from '@tanstack/vue-query'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getItemsKeyPrefix() {
  return ['items'] as const
}

export function getUsersKeyPrefix() {
  return ['users'] as const
}

export function getGetUsersQueryKey(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
) {
  const { header: _, cookie: __, ...keyArgs } = toValue(args)
  return ['users', '/users', keyArgs] as const
}

export function getGetUsersQueryOptions(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetUsersQueryKey(args)),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client.users.$get(toValue(args), { ...options, init: { ...options?.init, signal } }),
      )
    },
  }
}

export function useGetUsers<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
  TError = DefaultError,
>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          TError,
          TData,
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          ReturnType<typeof getGetUsersQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetUsersQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: computed(() => getGetUsersQueryKey(args)),
      queryFn({ signal }) {
        return parseResponse(
          client.users.$get(toValue(args), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetUsersInfiniteQueryKey(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
) {
  const { header: _, cookie: __, ...keyArgs } = toValue(args)
  return ['users', '/users', 'infinite', keyArgs] as const
}

export function getGetUsersInfiniteQueryOptions<TPageParam = unknown>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetUsersInfiniteQueryKey(args)),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return parseResponse(
        client.users.$get(pagination.getRequestArgs(toValue(args), pageParam), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetUsersInfinite<
  TData = InfiniteData<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.users.$get>>,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<typeof client.users.$get>,
      pageParam: unknown,
    ) => InferRequestType<typeof client.users.$get>
  },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.users.$get>>>>>,
          TError,
          TData,
          ReturnType<typeof getGetUsersInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options
  return useInfiniteQuery(
    {
      ...queryOptions,
      queryKey: computed(() => getGetUsersInfiniteQueryKey(args)),
      queryFn({ pageParam, signal }) {
        return parseResponse(
          client.users.$get(pagination.getRequestArgs(toValue(args), pageParam), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetItemsQueryKey(
  args: MaybeRefOrGetter<InferRequestType<typeof client.items.$get>>,
) {
  const { cookie: _, ...keyArgs } = toValue(args)
  return ['items', '/items', keyArgs] as const
}

export function getGetItemsQueryOptions(
  args: MaybeRefOrGetter<InferRequestType<typeof client.items.$get>>,
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetItemsQueryKey(args)),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client.items.$get(toValue(args), { ...options, init: { ...options?.init, signal } }),
      )
    },
  }
}

export function useGetItems<
  TData = Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
  TError = DefaultError,
>(
  args: MaybeRefOrGetter<InferRequestType<typeof client.items.$get>>,
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
          TError,
          TData,
          Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
          ReturnType<typeof getGetItemsQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<ReturnType<typeof parseResponse<Awaited<ReturnType<typeof client.items.$get>>>>>,
    TError,
    TData,
    ReturnType<typeof getGetItemsQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: computed(() => getGetItemsQueryKey(args)),
      queryFn({ signal }) {
        return parseResponse(
          client.items.$get(toValue(args), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}
`)
  })
})

// #519: GET /query and GET /mutation keep the method so neither shadows an import.
// #519: GET /query と GET /mutation はメソッド名を残し、インポート名との衝突を避ける。
const declaredFunctions = (code: string) =>
  [...code.matchAll(/^export function (\w+)/gmu)].map((match) => match[1])

describe('hooks: GET paths that match library imports', () => {
  const spec = {
    openapi: '3.1.0',
    info: { title: 'Search', version: '1.0.0' },
    paths: {
      '/query': { get: { 'x-pagination': true, responses: { '200': { description: 'OK' } } } },
      '/mutation': { get: { responses: { '200': { description: 'OK' } } } },
      '/users': { get: { responses: { '200': { description: 'OK' } } } },
    },
  } as OpenAPI

  const generate = async (library: Parameters<typeof hooks>[3]) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-collision-'))
    const out = path.join(dir, 'hooks.ts')
    await Effect.runPromise(
      Effect.provide(hooks(spec, out, './client', library), NodeFileSystem.layer),
    )
    return fs.readFileSync(out, 'utf8')
  }
  it.concurrent.each([
    [
      'tanstack-query',
      [
        'getMutationKeyPrefix',
        'getQueryKeyPrefix',
        'getUsersKeyPrefix',
        'getGetQueryQueryKey',
        'getGetQueryQueryOptions',
        'useGetQuery',
        'useGetQuerySuspense',
        'getGetQueryInfiniteQueryKey',
        'getGetQueryInfiniteQueryOptions',
        'useGetQueryInfinite',
        'useGetQuerySuspenseInfinite',
        'getGetMutationQueryKey',
        'getGetMutationQueryOptions',
        'useGetMutation',
        'useGetMutationSuspense',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'useGetUsers',
        'useGetUsersSuspense',
      ],
    ],
    [
      'vue-query',
      [
        'getMutationKeyPrefix',
        'getQueryKeyPrefix',
        'getUsersKeyPrefix',
        'getGetQueryQueryKey',
        'getGetQueryQueryOptions',
        'useGetQuery',
        'getGetQueryInfiniteQueryKey',
        'getGetQueryInfiniteQueryOptions',
        'useGetQueryInfinite',
        'getGetMutationQueryKey',
        'getGetMutationQueryOptions',
        'useGetMutation',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'useGetUsers',
      ],
    ],
    [
      'solid-query',
      [
        'getMutationKeyPrefix',
        'getQueryKeyPrefix',
        'getUsersKeyPrefix',
        'getGetQueryQueryKey',
        'getGetQueryQueryOptions',
        'createGetQuery',
        'getGetQueryInfiniteQueryKey',
        'getGetQueryInfiniteQueryOptions',
        'createGetQueryInfinite',
        'getGetMutationQueryKey',
        'getGetMutationQueryOptions',
        'createGetMutation',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'createGetUsers',
      ],
    ],
    [
      'angular-query',
      [
        'getMutationKeyPrefix',
        'getQueryKeyPrefix',
        'getUsersKeyPrefix',
        'getGetQueryQueryKey',
        'getGetQueryQueryOptions',
        'injectGetQuery',
        'getGetQueryInfiniteQueryKey',
        'getGetQueryInfiniteQueryOptions',
        'injectGetQueryInfinite',
        'getGetMutationQueryKey',
        'getGetMutationQueryOptions',
        'injectGetMutation',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'injectGetUsers',
      ],
    ],
  ] as const)('%s', async (library, hookNames) => {
    const code = await generate(library)
    const names = declaredFunctions(code)
    // Every function the file declares, the hooks and their key and option getters.
    expect(names).toStrictEqual(hookNames)
    // No hook takes the name of a value the file imports.
    const imported = new Set(
      [...code.matchAll(/^import ?\{([^}]+)\}/gmu)].flatMap((match) =>
        (match[1] ?? '').split(',').map((name) => name.trim()),
      ),
    )
    expect(names.filter((name) => imported.has(name ?? ''))).toStrictEqual([])
  })
})

// #688: GET / keeps its method even though the path adds no name.
// #688: GET / はパスに名前がなくてもメソッド名を残す。
const generateRootNames = async (paths: object, library: Parameters<typeof hooks>[3]) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-root-'))
  const out = path.join(dir, 'hooks.ts')
  const spec = { openapi: '3.1.0', info: { title: 'Root', version: '1.0.0' }, paths } as OpenAPI
  await Effect.runPromise(
    Effect.provide(hooks(spec, out, './client', library), NodeFileSystem.layer),
  )
  return declaredFunctions(fs.readFileSync(out, 'utf8'))
}

describe('hooks: a GET hook of the root path', () => {
  const ok = { responses: { '200': { description: 'OK' } } }

  it.concurrent.each([
    [
      'tanstack-query',
      [
        'getUsersKeyPrefix',
        'getGetQueryKey',
        'getGetQueryOptions',
        'useGet',
        'useGetSuspense',
        'getGetInfiniteQueryKey',
        'getGetInfiniteQueryOptions',
        'useGetInfinite',
        'useGetSuspenseInfinite',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'useGetUsers',
        'useGetUsersSuspense',
      ],
    ],
    [
      'preact-query',
      [
        'getUsersKeyPrefix',
        'getGetQueryKey',
        'getGetQueryOptions',
        'useGet',
        'useGetSuspense',
        'getGetInfiniteQueryKey',
        'getGetInfiniteQueryOptions',
        'useGetInfinite',
        'useGetSuspenseInfinite',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'useGetUsers',
        'useGetUsersSuspense',
      ],
    ],
    [
      'vue-query',
      [
        'getUsersKeyPrefix',
        'getGetQueryKey',
        'getGetQueryOptions',
        'useGet',
        'getGetInfiniteQueryKey',
        'getGetInfiniteQueryOptions',
        'useGetInfinite',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'useGetUsers',
      ],
    ],
    [
      'solid-query',
      [
        'getUsersKeyPrefix',
        'getGetQueryKey',
        'getGetQueryOptions',
        'createGet',
        'getGetInfiniteQueryKey',
        'getGetInfiniteQueryOptions',
        'createGetInfinite',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'createGetUsers',
      ],
    ],
    [
      'svelte-query',
      [
        'getUsersKeyPrefix',
        'getGetQueryKey',
        'getGetQueryOptions',
        'createGet',
        'getGetInfiniteQueryKey',
        'getGetInfiniteQueryOptions',
        'createGetInfinite',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'createGetUsers',
      ],
    ],
    [
      'angular-query',
      [
        'getUsersKeyPrefix',
        'getGetQueryKey',
        'getGetQueryOptions',
        'injectGet',
        'getGetInfiniteQueryKey',
        'getGetInfiniteQueryOptions',
        'injectGetInfinite',
        'getGetUsersQueryKey',
        'getGetUsersQueryOptions',
        'injectGetUsers',
      ],
    ],
    [
      'swr',
      [
        'getUsersKeyPrefix',
        'getGetKey',
        'useGet',
        'useImmutableGet',
        'getGetInfiniteKey',
        'useGetInfinite',
        'getGetUsersKey',
        'useGetUsers',
        'useImmutableGetUsers',
      ],
    ],
  ] as const)('%s', async (library, hookNames) => {
    const names = await generateRootNames(
      { '/': { get: { 'x-pagination': true, ...ok } }, '/users': { get: ok } },
      library,
    )
    expect(names).toStrictEqual(hookNames)
  })

  // The method makes the names of GET /get and GET / distinct in either order.
  it.concurrent.each([
    [
      'tanstack-query',
      [
        'getGetKeyPrefix',
        'getGetGetQueryKey',
        'getGetGetQueryOptions',
        'useGetGet',
        'useGetGetSuspense',
        'getGetQueryKey',
        'getGetQueryOptions',
        'useGet',
        'useGetSuspense',
      ],
    ],
    [
      'angular-query',
      [
        'getGetKeyPrefix',
        'getGetGetQueryKey',
        'getGetGetQueryOptions',
        'injectGetGet',
        'getGetQueryKey',
        'getGetQueryOptions',
        'injectGet',
      ],
    ],
  ] as const)('%s: keeps the method after `GET /get`', async (library, hookNames) => {
    const names = await generateRootNames({ '/get': { get: ok }, '/': { get: ok } }, library)
    expect(names).toStrictEqual(hookNames)
  })
})

// An OData path carries a `'`: `/messages/getDetails(address='{address}')`. The key getters
// write the first segment and the path as strings, and a bare `'` there ended the literal.
describe("hooks: a path that contains ' in the key", () => {
  const openapi = {
    openapi: '3.1.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      "/messages/getDetails(address='{address}')": {
        get: {
          'x-pagination': true,
          parameters: [{ name: 'address', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': {
              description: 'OK',
              content: { 'application/json': { schema: { type: 'string' } } },
            },
          },
        },
        delete: {
          parameters: [{ name: 'address', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '204': { description: 'No Content' } },
        },
      },
      "/Packages(Id='{id}')": {
        get: { responses: { '200': { description: 'OK' } } },
      },
    },
  } as OpenAPI

  it.each([
    [
      'swr',
      `import useSWR from 'swr'
import useSWRImmutable from 'swr/immutable'
import type { Key, SWRConfiguration } from 'swr'
import useSWRInfinite from 'swr/infinite'
import type { SWRInfiniteConfiguration } from 'swr/infinite'
import useSWRMutation from 'swr/mutation'
import type { SWRMutationConfiguration } from 'swr/mutation'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPackagesIdIdKeyPrefix() {
  return ["Packages(Id='{id}')"] as const
}

export function getMessagesKeyPrefix() {
  return ['messages'] as const
}

export function getGetMessagesGetDetailsAddressAddressKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", args] as const
}

export function useGetMessagesGetDetailsAddressAddress<TError = unknown>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false
      ? customKey === undefined
        ? getGetMessagesGetDetailsAddressAddressKey(args)
        : customKey
      : null
  return {
    swrKey,
    ...useSWR<
      Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      TError
    >(
      swrKey,
      async () =>
        parseResponse(client.messages["getDetails(address='{address}')"].$get(args, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetMessagesGetDetailsAddressAddress<TError = unknown>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: {
    swr?: SWRConfiguration<
      Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      TError
    > & { swrKey?: Key; enabled?: boolean }
    options?: ClientRequestOptions
  },
) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false
      ? customKey === undefined
        ? getGetMessagesGetDetailsAddressAddressKey(args)
        : customKey
      : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      TError
    >(
      swrKey,
      async () =>
        parseResponse(client.messages["getDetails(address='{address}')"].$get(args, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function getGetMessagesGetDetailsAddressAddressInfiniteKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", 'infinite', args] as const
}

export function useGetMessagesGetDetailsAddressAddressInfinite<TError = unknown>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options: {
    swr?: SWRInfiniteConfiguration<
      Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      TError
    > & {
      swrKey?: (
        index: number,
        previousPageData: Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        > | null,
      ) =>
        | readonly [...ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteKey>, number]
        | null
      enabled?: boolean
    }
    options?: ClientRequestOptions
    pagination: {
      getRequestArgs: (
        args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
        index: number,
      ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
    }
  },
) {
  const { swr: swrOptions, options: clientOptions, pagination } = options
  const { swrKey: customKeyLoader, enabled, ...restSwrOptions } = swrOptions ?? {}
  const keyLoader =
    enabled !== false
      ? (customKeyLoader ??
        ((index: number) =>
          [...getGetMessagesGetDetailsAddressAddressInfiniteKey(args), index] as const))
      : () => null
  return useSWRInfinite(
    keyLoader,
    ([, , , , index]: readonly [
      ...ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteKey>,
      number,
    ]) =>
      parseResponse(
        client.messages["getDetails(address='{address}')"].$get(
          pagination.getRequestArgs(args, index),
          clientOptions,
        ),
      ),
    restSwrOptions,
  )
}

export function getDeleteMessagesGetDetailsAddressAddressKey() {
  return ['messages', "/messages/getDetails(address='{address}')", 'DELETE'] as const
}

export function useDeleteMessagesGetDetailsAddressAddress<TError = unknown>(options?: {
  mutation?: SWRMutationConfiguration<
    | Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<
              ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
            >
          >
        >
      >
    | undefined,
    TError,
    Key,
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
  > & { swrKey?: Key; throwOnError?: boolean }
  options?: ClientRequestOptions
}) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, ...restMutationOptions } = mutationOptions ?? {}
  const swrKey = customKey ?? getDeleteMessagesGetDetailsAddressAddressKey()
  return {
    swrKey,
    ...useSWRMutation(
      swrKey,
      async (
        _: Key,
        {
          arg,
        }: {
          arg: InferRequestType<
            (typeof client.messages)["getDetails(address='{address}')"]['$delete']
          >
        },
      ) =>
        parseResponse(
          client.messages["getDetails(address='{address}')"].$delete(arg, clientOptions),
        ),
      restMutationOptions,
    ),
  }
}

export function getGetPackagesIdIdKey() {
  return ["Packages(Id='{id}')", "/Packages(Id='{id}')"] as const
}

export function useGetPackagesIdId<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
      >
    >,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetPackagesIdIdKey() : customKey) : null
  return {
    swrKey,
    ...useSWR<
      Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
        >
      >,
      TError
    >(
      swrKey,
      async () => parseResponse(client["Packages(Id='{id}')"].$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}

export function useImmutableGetPackagesIdId<TError = unknown>(options?: {
  swr?: SWRConfiguration<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
      >
    >,
    TError
  > & { swrKey?: Key; enabled?: boolean }
  options?: ClientRequestOptions
}) {
  const { swr: swrOptions, options: clientOptions } = options ?? {}
  const { swrKey: customKey, enabled, ...restSwrOptions } = swrOptions ?? {}
  const swrKey =
    enabled !== false ? (customKey === undefined ? getGetPackagesIdIdKey() : customKey) : null
  return {
    swrKey,
    ...useSWRImmutable<
      Awaited<
        ReturnType<
          typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
        >
      >,
      TError
    >(
      swrKey,
      async () => parseResponse(client["Packages(Id='{id}')"].$get(undefined, clientOptions)),
      restSwrOptions,
    ),
  }
}
`,
    ],
    [
      'tanstack-query',
      `import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  useMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/react-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/react-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPackagesIdIdKeyPrefix() {
  return ["Packages(Id='{id}')"] as const
}

export function getMessagesKeyPrefix() {
  return ['messages'] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", args] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: ClientRequestOptions,
) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(args, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function useGetMessagesGetDetailsAddressAddress<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    {
      ...getGetMessagesGetDetailsAddressAddressQueryOptions<TData, TError>(args, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetMessagesGetDetailsAddressAddressSuspense<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    {
      ...getGetMessagesGetDetailsAddressAddressQueryOptions<TData, TError>(args, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", 'infinite', args] as const
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<
      ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
      TPageParam
    >) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(
          pagination.getRequestArgs(args, pageParam),
          { ...options, init: { ...options?.init, signal } },
        ),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetMessagesGetDetailsAddressAddressInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetMessagesGetDetailsAddressAddressSuspenseInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getDeleteMessagesGetDetailsAddressAddressMutationKey() {
  return ['messages', "/messages/getDetails(address='{address}')", 'DELETE'] as const
}

export function getDeleteMessagesGetDetailsAddressAddressMutationOptions<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(options?: ClientRequestOptions) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<
              ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
            >
          >
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteMessagesGetDetailsAddressAddressMutationKey(),
    async mutationFn(
      args: InferRequestType<
        (typeof client.messages)["getDetails(address='{address}')"]['$delete']
      >,
    ) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$delete(args, options),
      )
    },
  })
}

export function useDeleteMessagesGetDetailsAddressAddress<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        | Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<
                  ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
                >
              >
            >
          >
        | undefined,
        TError,
        InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getDeleteMessagesGetDetailsAddressAddressMutationOptions<
    TError,
    TOnMutateResult
  >(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}

export function getGetPackagesIdIdQueryKey() {
  return ["Packages(Id='{id}')", "/Packages(Id='{id}')"] as const
}

export function getGetPackagesIdIdQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetPackagesIdIdQueryKey>
  >({
    queryKey: getGetPackagesIdIdQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client["Packages(Id='{id}')"].$get(undefined, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function useGetPackagesIdId<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetPackagesIdIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetPackagesIdIdQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetPackagesIdIdSuspense<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetPackagesIdIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetPackagesIdIdQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}
`,
    ],
    [
      'preact-query',
      `import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  useMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/preact-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseSuspenseQueryOptions,
  UseInfiniteQueryOptions,
  UseSuspenseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/preact-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPackagesIdIdKeyPrefix() {
  return ["Packages(Id='{id}')"] as const
}

export function getMessagesKeyPrefix() {
  return ['messages'] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", args] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: ClientRequestOptions,
) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(args, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function useGetMessagesGetDetailsAddressAddress<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    {
      ...getGetMessagesGetDetailsAddressAddressQueryOptions<TData, TError>(args, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetMessagesGetDetailsAddressAddressSuspense<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    {
      ...getGetMessagesGetDetailsAddressAddressQueryOptions<TData, TError>(args, clientOptions),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", 'infinite', args] as const
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<
      ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
      TPageParam
    >) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(
          pagination.getRequestArgs(args, pageParam),
          { ...options, init: { ...options?.init, signal } },
        ),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function useGetMessagesGetDetailsAddressAddressInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: {
    query?: Omit<
      UseInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useInfiniteQuery(
    {
      ...getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function useGetMessagesGetDetailsAddressAddressSuspenseInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: {
    query?: Omit<
      UseSuspenseInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseInfiniteQuery(
    {
      ...getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<TData, TError, TPageParam>(
        args,
        pagination,
        clientOptions,
      ),
      ...queryOptions,
    },
    queryClient,
  )
}

export function getDeleteMessagesGetDetailsAddressAddressMutationKey() {
  return ['messages', "/messages/getDetails(address='{address}')", 'DELETE'] as const
}

export function getDeleteMessagesGetDetailsAddressAddressMutationOptions<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(options?: ClientRequestOptions) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<
              ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
            >
          >
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteMessagesGetDetailsAddressAddressMutationKey(),
    async mutationFn(
      args: InferRequestType<
        (typeof client.messages)["getDetails(address='{address}')"]['$delete']
      >,
    ) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$delete(args, options),
      )
    },
  })
}

export function useDeleteMessagesGetDetailsAddressAddress<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(
  options?: {
    mutation?: Omit<
      UseMutationOptions<
        | Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<
                  ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
                >
              >
            >
          >
        | undefined,
        TError,
        InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getDeleteMessagesGetDetailsAddressAddressMutationOptions<
    TError,
    TOnMutateResult
  >(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}

export function getGetPackagesIdIdQueryKey() {
  return ["Packages(Id='{id}')", "/Packages(Id='{id}')"] as const
}

export function getGetPackagesIdIdQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetPackagesIdIdQueryKey>
  >({
    queryKey: getGetPackagesIdIdQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client["Packages(Id='{id}')"].$get(undefined, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function useGetPackagesIdId<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetPackagesIdIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery(
    { ...getGetPackagesIdIdQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}

export function useGetPackagesIdIdSuspense<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      UseSuspenseQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetPackagesIdIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useSuspenseQuery(
    { ...getGetPackagesIdIdQueryOptions<TData, TError>(clientOptions), ...queryOptions },
    queryClient,
  )
}
`,
    ],
    [
      'solid-query',
      `import {
  createQuery,
  createInfiniteQuery,
  createMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/solid-query'
import type {
  UndefinedInitialDataOptions,
  QueryFunctionContext,
  UndefinedInitialDataInfiniteOptions,
  InfiniteData,
  CreateMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/solid-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPackagesIdIdKeyPrefix() {
  return ["Packages(Id='{id}')"] as const
}

export function getMessagesKeyPrefix() {
  return ['messages'] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", args] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: ClientRequestOptions,
) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(args, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function createGetMessagesGetDetailsAddressAddress<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: () => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<
                  ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
                >
              >
            >
          >,
          TError,
          TData,
          ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
        >
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetMessagesGetDetailsAddressAddressQueryOptions<TData, TError>(args(), clientOptions),
      ...query,
    }
  }, queryClient)
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", 'infinite', args] as const
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<
      ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
      TPageParam
    >) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(
          pagination.getRequestArgs(args, pageParam),
          { ...options, init: { ...options?.init, signal } },
        ),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetMessagesGetDetailsAddressAddressInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataInfiniteOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<
                  ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
                >
              >
            >
          >,
          TError,
          TData,
          ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
          TPageParam
        >
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        clientOptions,
      ),
      ...query,
    }
  }, queryClient)
}

export function getDeleteMessagesGetDetailsAddressAddressMutationKey() {
  return ['messages', "/messages/getDetails(address='{address}')", 'DELETE'] as const
}

export function getDeleteMessagesGetDetailsAddressAddressMutationOptions<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(options?: ClientRequestOptions) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<
              ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
            >
          >
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteMessagesGetDetailsAddressAddressMutationKey(),
    async mutationFn(
      args: InferRequestType<
        (typeof client.messages)["getDetails(address='{address}')"]['$delete']
      >,
    ) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$delete(args, options),
      )
    },
  })
}

export function createDeleteMessagesGetDetailsAddressAddress<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(
  options?: () => {
    mutation?: Omit<
      ReturnType<
        CreateMutationOptions<
          | Awaited<
              ReturnType<
                typeof parseResponse<
                  Awaited<
                    ReturnType<
                      (typeof client.messages)["getDetails(address='{address}')"]['$delete']
                    >
                  >
                >
              >
            >
          | undefined,
          TError,
          InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
          TOnMutateResult
        >
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getDeleteMessagesGetDetailsAddressAddressMutationOptions<
      TError,
      TOnMutateResult
    >(clientOptions)
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  }, queryClient)
}

export function getGetPackagesIdIdQueryKey() {
  return ["Packages(Id='{id}')", "/Packages(Id='{id}')"] as const
}

export function getGetPackagesIdIdQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetPackagesIdIdQueryKey>
  >({
    queryKey: getGetPackagesIdIdQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client["Packages(Id='{id}')"].$get(undefined, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function createGetPackagesIdId<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      ReturnType<
        UndefinedInitialDataOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>
              >
            >
          >,
          TError,
          TData,
          ReturnType<typeof getGetPackagesIdIdQueryKey>
        >
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetPackagesIdIdQueryOptions<TData, TError>(clientOptions), ...query }
  }, queryClient)
}
`,
    ],
    [
      'vue-query',
      `import { useQuery, useInfiniteQuery, useMutation, mutationOptions } from '@tanstack/vue-query'
import type {
  UseQueryOptions,
  QueryFunctionContext,
  UseInfiniteQueryOptions,
  InfiniteData,
  UseMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/vue-query'
import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPackagesIdIdKeyPrefix() {
  return ["Packages(Id='{id}')"] as const
}

export function getMessagesKeyPrefix() {
  return ['messages'] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryKey(
  args: MaybeRefOrGetter<
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  >,
) {
  return ['messages', "/messages/getDetails(address='{address}')", toValue(args)] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryOptions(
  args: MaybeRefOrGetter<
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  >,
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetMessagesGetDetailsAddressAddressQueryKey(args)),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(toValue(args), {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetMessagesGetDetailsAddressAddress<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: MaybeRefOrGetter<
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  >,
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<
                  ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
                >
              >
            >
          >,
          TError,
          TData,
          Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<
                  ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
                >
              >
            >
          >,
          ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: computed(() => getGetMessagesGetDetailsAddressAddressQueryKey(args)),
      queryFn({ signal }) {
        return parseResponse(
          client.messages["getDetails(address='{address}')"].$get(toValue(args), {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(
  args: MaybeRefOrGetter<
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  >,
) {
  return [
    'messages',
    "/messages/getDetails(address='{address}')",
    'infinite',
    toValue(args),
  ] as const
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<TPageParam = unknown>(
  args: MaybeRefOrGetter<
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  >,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: ClientRequestOptions,
) {
  return {
    queryKey: computed(() => getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(args)),
    queryFn({ pageParam, signal }: QueryFunctionContext<readonly unknown[], TPageParam>) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(
          pagination.getRequestArgs(toValue(args), pageParam),
          { ...options, init: { ...options?.init, signal } },
        ),
      )
    },
  }
}

export function useGetMessagesGetDetailsAddressAddressInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: MaybeRefOrGetter<
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  >,
  pagination: {
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options: {
    query: Omit<
      Extract<
        UseInfiniteQueryOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<
                  ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
                >
              >
            >
          >,
          TError,
          TData,
          ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
          TPageParam
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options
  return useInfiniteQuery(
    {
      ...queryOptions,
      queryKey: computed(() => getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(args)),
      queryFn({ pageParam, signal }) {
        return parseResponse(
          client.messages["getDetails(address='{address}')"].$get(
            pagination.getRequestArgs(toValue(args), pageParam),
            { ...clientOptions, init: { ...clientOptions?.init, signal } },
          ),
        )
      },
    },
    queryClient,
  )
}

export function getDeleteMessagesGetDetailsAddressAddressMutationKey() {
  return ['messages', "/messages/getDetails(address='{address}')", 'DELETE'] as const
}

export function getDeleteMessagesGetDetailsAddressAddressMutationOptions<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(options?: ClientRequestOptions) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<
              ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
            >
          >
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteMessagesGetDetailsAddressAddressMutationKey(),
    async mutationFn(
      args: InferRequestType<
        (typeof client.messages)["getDetails(address='{address}')"]['$delete']
      >,
    ) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$delete(args, options),
      )
    },
  })
}

export function useDeleteMessagesGetDetailsAddressAddress<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(
  options?: {
    mutation?: Omit<
      Extract<
        UseMutationOptions<
          | Awaited<
              ReturnType<
                typeof parseResponse<
                  Awaited<
                    ReturnType<
                      (typeof client.messages)["getDetails(address='{address}')"]['$delete']
                    >
                  >
                >
              >
            >
          | undefined,
          TError,
          InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
          TOnMutateResult
        >,
        { mutationFn?: unknown }
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { mutation: mutationOptions, options: clientOptions } = options ?? {}
  const mutationDefaults = getDeleteMessagesGetDetailsAddressAddressMutationOptions<
    TError,
    TOnMutateResult
  >(clientOptions)
  return useMutation(
    {
      ...mutationOptions,
      ...mutationDefaults,
      mutationKey: mutationOptions?.mutationKey ?? mutationDefaults.mutationKey,
    },
    queryClient,
  )
}

export function getGetPackagesIdIdQueryKey() {
  return ["Packages(Id='{id}')", "/Packages(Id='{id}')"] as const
}

export function getGetPackagesIdIdQueryOptions(options?: ClientRequestOptions) {
  return {
    queryKey: getGetPackagesIdIdQueryKey(),
    queryFn({ signal }: QueryFunctionContext) {
      return parseResponse(
        client["Packages(Id='{id}')"].$get(undefined, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  }
}

export function useGetPackagesIdId<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(
  options?: {
    query?: Omit<
      Extract<
        UseQueryOptions<
          Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>
              >
            >
          >,
          TError,
          TData,
          Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>
              >
            >
          >,
          ReturnType<typeof getGetPackagesIdIdQueryKey>
        >,
        { queryKey: unknown }
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: QueryClient,
) {
  const { query: queryOptions, options: clientOptions } = options ?? {}
  return useQuery<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetPackagesIdIdQueryKey>
  >(
    {
      ...queryOptions,
      queryKey: getGetPackagesIdIdQueryKey(),
      queryFn({ signal }) {
        return parseResponse(
          client["Packages(Id='{id}')"].$get(undefined, {
            ...clientOptions,
            init: { ...clientOptions?.init, signal },
          }),
        )
      },
    },
    queryClient,
  )
}
`,
    ],
    [
      'svelte-query',
      `import {
  createQuery,
  createInfiniteQuery,
  createMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/svelte-query'
import type {
  CreateQueryOptions,
  QueryFunctionContext,
  CreateInfiniteQueryOptions,
  InfiniteData,
  CreateMutationOptions,
  DefaultError,
  QueryClient,
} from '@tanstack/svelte-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPackagesIdIdKeyPrefix() {
  return ["Packages(Id='{id}')"] as const
}

export function getMessagesKeyPrefix() {
  return ['messages'] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", args] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: ClientRequestOptions,
) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(args, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function createGetMessagesGetDetailsAddressAddress<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: () => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetMessagesGetDetailsAddressAddressQueryOptions<TData, TError>(args(), clientOptions),
      ...query,
    }
  }, queryClient)
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", 'infinite', args] as const
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<
      ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
      TPageParam
    >) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(
          pagination.getRequestArgs(args, pageParam),
          { ...options, init: { ...options?.init, signal } },
        ),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function createGetMessagesGetDetailsAddressAddressInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        clientOptions,
      ),
      ...query,
    }
  }, queryClient)
}

export function getDeleteMessagesGetDetailsAddressAddressMutationKey() {
  return ['messages', "/messages/getDetails(address='{address}')", 'DELETE'] as const
}

export function getDeleteMessagesGetDetailsAddressAddressMutationOptions<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(options?: ClientRequestOptions) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<
              ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
            >
          >
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteMessagesGetDetailsAddressAddressMutationKey(),
    async mutationFn(
      args: InferRequestType<
        (typeof client.messages)["getDetails(address='{address}')"]['$delete']
      >,
    ) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$delete(args, options),
      )
    },
  })
}

export function createDeleteMessagesGetDetailsAddressAddress<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(
  options?: () => {
    mutation?: Omit<
      CreateMutationOptions<
        | Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<
                  ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
                >
              >
            >
          >
        | undefined,
        TError,
        InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getDeleteMessagesGetDetailsAddressAddressMutationOptions<
      TError,
      TOnMutateResult
    >(clientOptions)
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  }, queryClient)
}

export function getGetPackagesIdIdQueryKey() {
  return ["Packages(Id='{id}')", "/Packages(Id='{id}')"] as const
}

export function getGetPackagesIdIdQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetPackagesIdIdQueryKey>
  >({
    queryKey: getGetPackagesIdIdQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client["Packages(Id='{id}')"].$get(undefined, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function createGetPackagesIdId<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetPackagesIdIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
  queryClient?: () => QueryClient,
) {
  return createQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetPackagesIdIdQueryOptions<TData, TError>(clientOptions), ...query }
  }, queryClient)
}
`,
    ],
    [
      'angular-query',
      `import {
  injectQuery,
  injectInfiniteQuery,
  injectMutation,
  queryOptions,
  infiniteQueryOptions,
  mutationOptions,
} from '@tanstack/angular-query'
import type {
  CreateQueryOptions,
  QueryFunctionContext,
  CreateInfiniteQueryOptions,
  InfiniteData,
  CreateMutationOptions,
  DefaultError,
} from '@tanstack/angular-query'
import type { ClientRequestOptions, InferRequestType } from 'hono/client'
import { parseResponse } from 'hono/client'
import { client } from '../client'

export function getPackagesIdIdKeyPrefix() {
  return ["Packages(Id='{id}')"] as const
}

export function getMessagesKeyPrefix() {
  return ['messages'] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", args] as const
}

export function getGetMessagesGetDetailsAddressAddressQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: ClientRequestOptions,
) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressQueryKey(args),
    queryFn({ signal }) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(args, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function injectGetMessagesGetDetailsAddressAddress<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<
        Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
      >
    >
  >,
  TError = DefaultError,
>(
  args: () => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
) {
  return injectQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetMessagesGetDetailsAddressAddressQueryOptions<TData, TError>(args(), clientOptions),
      ...query,
    }
  })
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
) {
  return ['messages', "/messages/getDetails(address='{address}')", 'infinite', args] as const
}

export function getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: ClientRequestOptions,
) {
  return infiniteQueryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
    TPageParam
  >({
    queryKey: getGetMessagesGetDetailsAddressAddressInfiniteQueryKey(args),
    queryFn({
      pageParam,
      signal,
    }: QueryFunctionContext<
      ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
      TPageParam
    >) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$get(
          pagination.getRequestArgs(args, pageParam),
          { ...options, init: { ...options?.init, signal } },
        ),
      )
    },
    initialPageParam: pagination.initialPageParam,
    getNextPageParam: pagination.getNextPageParam,
  })
}

export function injectGetMessagesGetDetailsAddressAddressInfinite<
  TData = InfiniteData<
    Awaited<
      ReturnType<
        typeof parseResponse<
          Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
        >
      >
    >
  >,
  TError = DefaultError,
  TPageParam = unknown,
>(
  args: () => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
  pagination: {
    initialPageParam: TPageParam
    getNextPageParam: (
      lastPage: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >,
      allPages: Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>>
          >
        >
      >[],
      lastPageParam: TPageParam,
      allPageParams: TPageParam[],
    ) => TPageParam | undefined | null
    getRequestArgs: (
      args: InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>,
      pageParam: unknown,
    ) => InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
  },
  options?: () => {
    query?: Omit<
      CreateInfiniteQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<
                ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$get']>
              >
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetMessagesGetDetailsAddressAddressInfiniteQueryKey>,
        TPageParam
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
    options?: ClientRequestOptions
  },
) {
  return injectInfiniteQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return {
      ...getGetMessagesGetDetailsAddressAddressInfiniteQueryOptions<TData, TError, TPageParam>(
        args(),
        pagination,
        clientOptions,
      ),
      ...query,
    }
  })
}

export function getDeleteMessagesGetDetailsAddressAddressMutationKey() {
  return ['messages', "/messages/getDetails(address='{address}')", 'DELETE'] as const
}

export function getDeleteMessagesGetDetailsAddressAddressMutationOptions<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(options?: ClientRequestOptions) {
  return mutationOptions<
    | Awaited<
        ReturnType<
          typeof parseResponse<
            Awaited<
              ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
            >
          >
        >
      >
    | undefined,
    TError,
    InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
    TOnMutateResult
  >({
    mutationKey: getDeleteMessagesGetDetailsAddressAddressMutationKey(),
    async mutationFn(
      args: InferRequestType<
        (typeof client.messages)["getDetails(address='{address}')"]['$delete']
      >,
    ) {
      return parseResponse(
        client.messages["getDetails(address='{address}')"].$delete(args, options),
      )
    },
  })
}

export function injectDeleteMessagesGetDetailsAddressAddress<
  TError = DefaultError,
  TOnMutateResult = unknown,
>(
  options?: () => {
    mutation?: Omit<
      CreateMutationOptions<
        | Awaited<
            ReturnType<
              typeof parseResponse<
                Awaited<
                  ReturnType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>
                >
              >
            >
          >
        | undefined,
        TError,
        InferRequestType<(typeof client.messages)["getDetails(address='{address}')"]['$delete']>,
        TOnMutateResult
      >,
      'mutationFn'
    >
    options?: ClientRequestOptions
  },
) {
  return injectMutation(() => {
    const { mutation, options: clientOptions } = options?.() ?? {}
    const mutationDefaults = getDeleteMessagesGetDetailsAddressAddressMutationOptions<
      TError,
      TOnMutateResult
    >(clientOptions)
    return {
      ...mutation,
      ...mutationDefaults,
      mutationKey: mutation?.mutationKey ?? mutationDefaults.mutationKey,
    }
  })
}

export function getGetPackagesIdIdQueryKey() {
  return ["Packages(Id='{id}')", "/Packages(Id='{id}')"] as const
}

export function getGetPackagesIdIdQueryOptions<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(options?: ClientRequestOptions) {
  return queryOptions<
    Awaited<
      ReturnType<
        typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
      >
    >,
    TError,
    TData,
    ReturnType<typeof getGetPackagesIdIdQueryKey>
  >({
    queryKey: getGetPackagesIdIdQueryKey(),
    queryFn({ signal }) {
      return parseResponse(
        client["Packages(Id='{id}')"].$get(undefined, {
          ...options,
          init: { ...options?.init, signal },
        }),
      )
    },
  })
}

export function injectGetPackagesIdId<
  TData = Awaited<
    ReturnType<
      typeof parseResponse<Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>>
    >
  >,
  TError = DefaultError,
>(
  options?: () => {
    query?: Omit<
      CreateQueryOptions<
        Awaited<
          ReturnType<
            typeof parseResponse<
              Awaited<ReturnType<(typeof client)["Packages(Id='{id}')"]['$get']>>
            >
          >
        >,
        TError,
        TData,
        ReturnType<typeof getGetPackagesIdIdQueryKey>
      >,
      'queryKey' | 'queryFn'
    >
    options?: ClientRequestOptions
  },
) {
  return injectQuery(() => {
    const { query, options: clientOptions } = options?.() ?? {}
    return { ...getGetPackagesIdIdQueryOptions<TData, TError>(clientOptions), ...query }
  })
}
`,
    ],
  ] as const)('%s: the prefix and the path are escaped', async (kind, expected) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takibi-hooks-quote-'))
    try {
      const out = path.join(dir, 'index.ts')
      await Effect.runPromise(
        Effect.provide(hooks(openapi, out, '../client', kind), NodeFileSystem.layer),
      )
      const code = fs.readFileSync(out, 'utf8')
      // The key prefix, the query key (no args), the mutation key, and — after the args are
      // destructured or passed — the query and infinite keys write the path as a string.
      expect(code).toBe(expected)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
