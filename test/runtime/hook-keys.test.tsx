// @vitest-environment happy-dom
import { QueryClient } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { Hono } from 'hono'
import { SWRConfig, useSWRConfig } from 'swr'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import * as query from '../__generated__/hook-keys/query'
import * as swr from '../__generated__/hook-keys/swr'
import { fetchOf } from '../hosts/fetch'

const acme = { param: { tenant: 'acme' } }
const beta = { param: { tenant: 'beta' } }

// The cache groups both reports under {tenant}. The client must still send each
// request to the concrete tenant, and a refresh must leave the mounted /users alone.
function serveReports() {
  const requests: string[] = []
  const host = new Hono()
    .get('/:tenant/reports', (c) => {
      requests.push(c.req.path)
      return c.json(c.req.param('tenant'))
    })
    .get('/users', (c) => {
      requests.push(c.req.path)
      return c.json(['Alice'])
    })
  vi.stubGlobal('fetch', fetchOf(host))
  return requests
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('TanStack Query invalidates both mounted reports through the OpenAPI prefix', async () => {
  const requests = serveReports()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { result } = renderHook(() => [
    query.useGetTenantReports(acme, undefined, client).data,
    query.useGetTenantReports(beta, undefined, client).data,
    query.useGetUsers(undefined, client).data,
  ])
  await waitFor(() => {
    expect(result.current).toStrictEqual(['acme', 'beta', ['Alice']])
  })
  expect(query.getGetTenantReportsQueryKey(acme)).toStrictEqual([
    '{tenant}',
    '/{tenant}/reports',
    acme,
  ])
  requests.length = 0
  await act(() => client.invalidateQueries({ queryKey: query.getTenantKeyPrefix() }))
  expect(requests.sort()).toStrictEqual(['/acme/reports', '/beta/reports'])
  expect(result.current).toStrictEqual(['acme', 'beta', ['Alice']])
})

it('SWR revalidates both mounted reports through the OpenAPI prefix', async () => {
  const requests = serveReports()
  const { result } = renderHook(
    () => ({
      mutate: useSWRConfig().mutate,
      data: [
        swr.useGetTenantReports(acme).data,
        swr.useGetTenantReports(beta).data,
        swr.useGetUsers().data,
      ],
    }),
    {
      wrapper: ({ children }) => (
        <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>
      ),
    },
  )
  await waitFor(() => {
    expect(result.current.data).toStrictEqual(['acme', 'beta', ['Alice']])
  })
  expect(swr.getGetTenantReportsKey(acme)).toStrictEqual(['{tenant}', '/{tenant}/reports', acme])
  requests.length = 0
  const [prefix] = swr.getTenantKeyPrefix()
  await act(() => result.current.mutate((key) => Array.isArray(key) && key[0] === prefix))
  expect(requests.sort()).toStrictEqual(['/acme/reports', '/beta/reports'])
  expect(result.current.data).toStrictEqual(['acme', 'beta', ['Alice']])
})
