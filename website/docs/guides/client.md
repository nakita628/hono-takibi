---
title: Client
prev:
  text: 'Template'
  link: '/docs/guides/template'
next:
  text: 'Mock'
  link: '/docs/guides/mock'
---

# Client

Generates the [Hono RPC client](https://hono.dev/docs/guides/rpc), typed wrappers around it, and hooks for your query library.

## Generated client

With [`template`](/docs/guides/template), a `client` block generates the client. `rpc` and the hooks import it; you never create one.

```ts
export default defineConfig({
  input: 'openapi.yaml',
  basePath: '/api',
  output: './src/routes.ts',
  template: { routeHandler: true },
  client: { output: './src/lib/client.ts' },
  rpc: { output: './src/rpc.ts' },
})
```

```ts
// src/lib/client.ts
import { hc } from 'hono/client'

import type { api } from '../index'

type Client = ReturnType<typeof hc<typeof api>>

const hcWithType = (...args: Parameters<typeof hc>): Client => hc<typeof api>(...args)

export const client = hcWithType('/').api
```

| Option               | Sets                        | Meaning                                                  |
| -------------------- | --------------------------- | -------------------------------------------------------- |
| `client.output`      | the file                    | `rpc` and the hooks import it from there.                |
| `client.baseUrl`     | `hcWithType('/')`           | A path (`'/'` by default) or an environment variable.    |
| `basePath`           | `.api`                      | Calls are `client.users.$get()`, not `client.api.users`. |
| `client.import`      | `from '../index'`           | Where the app's type comes from. Only across packages.   |
| `client.package`     | imports elsewhere           | What other packages import the client by.                |
| `client.credentials` | `{ init: { credentials } }` | Send cookies with every request, see below.              |

Only the type of the app is imported, so no server code reaches the browser. The file is overwritten on every run.

Per-request options (`headers`, `init`, `fetch`) go in the last argument, everywhere:

```ts
await client.users.$get(undefined, { headers: { Authorization: `Bearer ${token}` } })
await getUsers({ headers: { Authorization: `Bearer ${token}` } }) // rpc
useGetUsers({ options: { headers: { Authorization: `Bearer ${token}` } } }) // hooks
```

### Base URL

`'/'` by default: same-origin requests. Another path such as `'/api'` is written in as well, for an API the framework mounts on a sub-path (a HonoX file route `app/routes/api/index.ts`): `hcWithType('/api')`. A URL of another origin (`http://...`, `//host`) comes from the environment at startup; there is no fallback.

| `baseUrl`                                   | Generated                       |
| ------------------------------------------- | ------------------------------- |
| `{ env: 'VITE_API_URL' }`                   | `import.meta.env.VITE_API_URL!` |
| `{ env: 'API_URL', source: 'process.env' }` | `process.env.API_URL!`          |
| `{ env: 'API_URL', import: '@/env' }`       | `env.API_URL` from `@/env`      |

With `import`, the export is `env` unless `name` says otherwise:

```ts
baseUrl: { env: 'API_URL', import: '../config', name: 'config' } // config.API_URL
```

### Cookies

A client of an API on another origin needs `credentials: 'include'` to send its cookies, as the [Hono guide](https://hono.dev/docs/guides/rpc#cookies) shows. `client.credentials` writes it as the `init` of `hc`:

```ts
client: { output: './src/lib/client.ts', credentials: 'include' }
```

```ts
export const client = hcWithType('/', { init: { credentials: 'include' } }).api
```

It is the `credentials` of `fetch`, one of three, and nothing is written when it is left out:

| `credentials`   | Cookies are sent                                                                 |
| --------------- | -------------------------------------------------------------------------------- |
| `'include'`     | to any origin. The server answers with `Access-Control-Allow-Credentials: true`. |
| `'same-origin'` | to the origin of the page alone: what the browser does when nothing is written.  |
| `'omit'`        | never, the same origin included.                                                 |

Per-request options still apply beside it: `fetch`, `headers` and the rest of a call's last argument. Anything else the client is created with is a per-request option, passed to the functions and hooks as above.

### Monorepo

When the client is a package of its own, name where the app's type comes from and what other packages import the client by:

```ts
// apps/hono/hono-takibi.config.ts
client: {
  output: '../client/src/lib/client.ts',
  import: '@packages/server', // → import type { api } from '@packages/server'
  package: '@packages/client', // → import { client } from '@packages/client' (in other packages)
},
swr: { output: '../client/src/hooks/swr.ts', package: '@packages/client' }, // same package → '../lib'
'tanstack-query': { output: '../web/src/api/hooks.ts' }, // other package → '@packages/client'
```

Which outputs are one package is what the config says: `rpc` and the hooks that name the `package` of the client import it relatively, and the others import it by that name. No `package.json` is looked for. `@packages/server` needs an `exports` (or `main`) pointing at the app entry; no build is needed for the types. The hooks' package needs `hono` installed.

## Larger applications

`template.split: true` exports one group per first path segment, and one client per group.

```ts
export default defineConfig({
  input: 'openapi.yaml',
  basePath: '/api',
  output: './src/routes.ts',
  template: { routeHandler: true, split: true },
  client: { output: './src/lib/client.ts' },
  rpc: { output: './src/rpc.ts' },
})
```

```ts
// src/index.ts
const app = new OpenAPIHono().basePath('/api')

export const __root = app.openapi(getRoute, getRouteHandler)

export const vaults = app
  .openapi(getVaultsRoute, getVaultsRouteHandler)
  .openapi(postVaultsRoute, postVaultsRouteHandler)

export default app
```

```ts
// src/lib/client.ts
export const __rootClient = hc__RootWithType('/').api

export const vaultsClient = hcVaultsWithType('/').api
```

| Path                      | Group      | Client           |
| ------------------------- | ---------- | ---------------- |
| `/vaults`, `/vaults/{id}` | `vaults`   | `vaultsClient`   |
| `/v2-public/ping`         | `v2Public` | `v2PublicClient` |
| `/`                       | `__root`   | `__rootClient`   |

Every route belongs to a group, named after its handler file: the first path segment. The root `/` is written to `__root.ts` and is the group `__root`; a segment that cannot be an export, a word of the language like `/delete`, is prefixed the same way, `__delete`. A resource is named with letters and digits alone, so a name that starts with `__` never collides with one, and `/root` is the group `root` beside `__root`. Any other identifier is a group under its own name, `client` and `api` included: the entry and the file of clients bind nothing that can take it. The two names they keep for themselves, the `app` the routes are registered on and the `OpenAPIHono` import, yield to a group of the same name as `app2` and `OpenAPIHono2`.

## RPC

```ts
export default defineConfig({
  input: 'openapi.yaml',
  output: './src/routes.ts',
  template: { routeHandler: true },
  client: { output: './src/lib/client.ts' },
  rpc: {
    output: './src/rpc.ts',
    parseResponse: true, // resolve with the parsed body
    docs: true, // operation summary and description as JSDoc
  },
})
```

Per-request options, headers for example, are passed to each generated function and hook as `ClientRequestOptions`. The `import` and `client` fields of `rpc` and the hooks were removed: the client is always the generated one, exported as `client`.

## Query hooks

Supported: `swr`, `tanstack-query`, `preact-query`, `solid-query`, `vue-query`, `svelte-query`, `angular-query`.

`angular-query` generates for `@tanstack/angular-query`, the stable package that replaces `@tanstack/angular-query-experimental`. Its hooks take no `{ injector }` argument: call them in an injection context, or wrap the call in `runInInjectionContext(injector, () => injectGetUsers())`.

```ts
export default defineConfig({
  input: 'openapi.yaml',
  output: './src/routes.ts',
  template: { routeHandler: true },
  client: { output: './src/lib/client.ts' },
  'tanstack-query': {
    output: './src/tanstack-query.ts',
  },
})
```

```ts
const { data } = useGetUsersId({ param: { id: '1' } })
const { mutate } = usePostUsers()
```

Hooks keep the HTTP method and path from the generated RPC function. React, Preact, Vue and SWR use the `use` prefix. Solid and Svelte use `create`, and Angular uses `inject`.

| Operation                              | TanStack Query (React) | SWR                   |
| -------------------------------------- | ---------------------- | --------------------- |
| `GET /users`                           | `useGetUsers`          | `useGetUsers`         |
| `GET /users/{id}`                      | `useGetUsersId`        | `useGetUsersId`       |
| `POST /users`                          | `usePostUsers`         | `usePostUsers`        |
| `GET /users` with `x-pagination: true` | `useGetUsersInfinite`  | `useGetUsersInfinite` |

React and Preact also generate `useGetUsersSuspense` and, for paginated operations, `useGetUsersSuspenseInfinite`. SWR provides `useImmutableGetUsers` for immutable data.

TanStack Query options follow the same operation name. For example, `useGetUsers` uses `getGetUsersQueryOptions` and `usePostUsers` uses `getPostUsersMutationOptions` in React.

### Query keys

In `getGetUsersQueryKey()`, the first `get` means “return the key” and the second `Get` identifies the HTTP method. All six TanStack Query adapters use `QueryKey` for reads and `MutationKey` for mutations. SWR uses `Key` for both.

In both clients, `getUsersKeyPrefix()` returns `['users']`. The keys for the user list, individual users and infinite lists all start with this prefix.

| Target                                 | TanStack Query                  | SWR                        |
| -------------------------------------- | ------------------------------- | -------------------------- |
| Key prefix for `/users`                | `getUsersKeyPrefix()`           | `getUsersKeyPrefix()`      |
| `GET /users`                           | `getGetUsersQueryKey()`         | `getGetUsersKey()`         |
| `GET /users` with `x-pagination: true` | `getGetUsersInfiniteQueryKey()` | `getGetUsersInfiniteKey()` |
| `QUERY /users` with a request body     | `getQueryUsersQueryKey(args)`   | `getQueryUsersKey(args)`   |
| `POST /users`                          | `getPostUsersMutationKey()`     | `getPostUsersKey()`        |

Each operation key starts with the first path segment and the full path from OpenAPI `paths`. You can copy the path from DevTools to find the operation in your spec. The generated fetcher still calls `client[':tenant'].reports.$get` for `GET /{tenant}/reports`.

```ts
const args = { param: { tenant: 'acme' } }

getTenantKeyPrefix() // ['{tenant}'] in either library

// TanStack Query
getGetTenantReportsQueryKey(args) // ['{tenant}', '/{tenant}/reports', args]

// SWR
getGetTenantReportsKey(args) // ['{tenant}', '/{tenant}/reports', args]
```

The arguments keep the reports for `acme` and `beta` in separate cache entries. The key omits `header` and `cookie` so credentials stay out of DevTools and persisted caches. Mutation keys and HTTP `QUERY` keys include the method after the path. An infinite query adds `'infinite'` before the arguments.

TanStack Query matches keys by prefix. The first call invalidates every query under `/{tenant}`, including the reports for both tenants, and leaves `/users` alone. The second targets only the reports for `acme`.

```ts
await queryClient.invalidateQueries({ queryKey: getTenantKeyPrefix() })

const queryKey = getGetTenantReportsQueryKey(args)
await queryClient.invalidateQueries({ queryKey })
```

### SWR keys

SWR matches an array key exactly. To revalidate mounted queries for all tenants, pass a [filter](https://swr.vercel.app/docs/mutation#mutate-multiple-items) to the cache's `mutate` function. This reaches both `acme` and `beta` and skips `/users`.

```ts
import { useSWRConfig } from 'swr'

function useRefreshTenantQueries() {
  const { mutate } = useSWRConfig()
  const [prefix] = getTenantKeyPrefix()
  return () => mutate((key) => Array.isArray(key) && key[0] === prefix)
}
```

A mutation hook has a key of its own, such as `['posts', '/posts', 'POST']`, which no query has. `useSWRMutation` revalidates that key after `trigger`, and writes `optimisticData` and `populateCache` to it, so with the generated key no query is revalidated. Pass the key of the query the mutation changes:

```ts
const { trigger } = usePostPosts({ mutation: { swrKey: getGetPostsKey() } })
```

The pages of an infinite hook are stored under a special key, which the filter above skips. To reach them with the global `mutate`, serialize the same loader the generated hook uses, which appends the page index to the key ([Global Mutate with `useSWRInfinite`](https://swr.vercel.app/docs/pagination#global-mutate-with-useswrinfinite)):

```ts
import { mutate } from 'swr'
import { unstable_serialize } from 'swr/infinite'

mutate(unstable_serialize((index) => [...getGetUsersInfiniteKey(args), index]))
```

### A header that changes the response

Because headers are left out of the key, two calls that differ only in a header share one cache entry. That is right for a credential, but not for a header such as `Accept-Language` or a tenant id: after its value changes, the hook returns the answer for the old value and sends no request. Put the value in the key yourself:

- SWR: `useGetUsersId(args, { swr: { swrKey: [...getGetUsersIdKey(args), lang] } })`.
- TanStack Query: the hooks take no `queryKey`, so either write the `useQuery` call yourself with the key factory and the `rpc` function, adding the value to the key, or call `queryClient.invalidateQueries({ queryKey: getGetUsersIdQueryKey(args) })` when the value changes.
