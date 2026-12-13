import type { FormatConfig } from 'oxfmt'

import { makeQueryHooks } from '../../helper/index.js'
import type { Grouping } from '../../helper/index.js'
import type { OpenAPI } from '../../openapi/index.js'

// TanStack hooks default TError to the library's `DefaultError`, so a global `Register`
// augmentation applies and `error` is an `Error` rather than `unknown` out of the box.
const DEFAULT_ERROR = 'DefaultError'
// The trailing hook argument each adapter accepts after its options object.
const QUERY_CLIENT_TAIL = {
  name: 'queryClient',
  query: 'QueryClient',
  infinite: 'QueryClient',
  mutation: 'QueryClient',
  imports: ['QueryClient'],
} as const
// Solid and Svelte take the client as an accessor (thunk).
const QUERY_CLIENT_ACCESSOR_TAIL = {
  name: 'queryClient',
  query: '()=>QueryClient',
  infinite: '()=>QueryClient',
  mutation: '()=>QueryClient',
  imports: ['QueryClient'],
} as const
const HOOK_CONFIGS = {
  swr: {
    packageName: 'swr',
    frameworkName: 'SWR',
    hookPrefix: 'use',
    queryFn: 'useSWR',
    mutationFn: 'useSWRMutation',
    useQueryOptionsType: 'SWRConfiguration',
    useMutationOptionsType: 'SWRMutationConfiguration',
    isSWR: true,
    immutableQueryFn: 'useSWRImmutable',
    infiniteQueryFn: 'useSWRInfinite',
    useInfiniteQueryOptionsType: 'SWRInfiniteConfiguration',
  },
  'tanstack-query': {
    errorType: DEFAULT_ERROR,
    hookTail: QUERY_CLIENT_TAIL,
    packageName: '@tanstack/react-query',
    frameworkName: 'TanStack Query',
    hookPrefix: 'use',
    queryFn: 'useQuery',
    mutationFn: 'useMutation',
    useQueryOptionsType: 'UseQueryOptions',
    useMutationOptionsType: 'UseMutationOptions',
    hasQueryOptionsHelper: true,
    hasMutationOptionsHelper: true,
    suspenseQueryFn: 'useSuspenseQuery',
    infiniteQueryFn: 'useInfiniteQuery',
    suspenseInfiniteQueryFn: 'useSuspenseInfiniteQuery',
    useInfiniteQueryOptionsType: 'UseInfiniteQueryOptions',
    useSuspenseInfiniteQueryOptionsType: 'UseSuspenseInfiniteQueryOptions',
    hasInfiniteQueryOptionsHelper: true,
    useSuspenseQueryOptionsType: 'UseSuspenseQueryOptions',
  },
  'preact-query': {
    errorType: DEFAULT_ERROR,
    hookTail: QUERY_CLIENT_TAIL,
    packageName: '@tanstack/preact-query',
    frameworkName: 'Preact Query',
    hookPrefix: 'use',
    queryFn: 'useQuery',
    mutationFn: 'useMutation',
    useQueryOptionsType: 'UseQueryOptions',
    useMutationOptionsType: 'UseMutationOptions',
    hasQueryOptionsHelper: true,
    hasMutationOptionsHelper: true,
    suspenseQueryFn: 'useSuspenseQuery',
    infiniteQueryFn: 'useInfiniteQuery',
    suspenseInfiniteQueryFn: 'useSuspenseInfiniteQuery',
    useInfiniteQueryOptionsType: 'UseInfiniteQueryOptions',
    useSuspenseInfiniteQueryOptionsType: 'UseSuspenseInfiniteQueryOptions',
    hasInfiniteQueryOptionsHelper: true,
    useSuspenseQueryOptionsType: 'UseSuspenseQueryOptions',
  },
  'solid-query': {
    errorType: DEFAULT_ERROR,
    hookTail: QUERY_CLIENT_ACCESSOR_TAIL,
    // Solid Query v5: `createQuery` takes the whole options object as an Accessor (= () => T),
    // and every `Create*Options` alias is itself `Accessor<...>` — see `unwrapOptionsAccessor`.
    packageName: '@tanstack/solid-query',
    frameworkName: 'Solid Query',
    hookPrefix: 'create',
    queryFn: 'createQuery',
    mutationFn: 'createMutation',
    useThunk: true,
    // `Create*Options` is `Accessor<...>` in Solid, and `createQuery` has no catch-all
    // overload — only the Undefined/Defined initialData pair. Naming the Undefined variant
    // (whose `initialData` is pinned to `undefined`) is what makes the spread resolve.
    useQueryOptionsType: 'UndefinedInitialDataOptions',
    useMutationOptionsType: 'CreateMutationOptions',
    hasQueryOptionsHelper: true,
    hasMutationOptionsHelper: true,
    infiniteQueryFn: 'createInfiniteQuery',
    useInfiniteQueryOptionsType: 'UndefinedInitialDataInfiniteOptions',
    hasInfiniteQueryOptionsHelper: true,
    // Solid aliases every options type to `Accessor<...>`, so the user-facing
    // `options.query` / `options.mutation` slot must be the unwrapped object type.
    unwrapOptionsAccessor: true,
  },
  'vue-query': {
    errorType: DEFAULT_ERROR,
    hookTail: QUERY_CLIENT_TAIL,
    packageName: '@tanstack/vue-query',
    frameworkName: 'Vue Query',
    hookPrefix: 'use',
    queryFn: 'useQuery',
    mutationFn: 'useMutation',
    useQueryOptionsType: 'UseQueryOptions',
    useMutationOptionsType: 'UseMutationOptions',
    hasMutationOptionsHelper: true,
    isVueQuery: true,
    infiniteQueryFn: 'useInfiniteQuery',
    useInfiniteQueryOptionsType: 'UseInfiniteQueryOptions',
    // Vue Query's `infiniteQueryOptions()` types `initialPageParam` as `MaybeRefDeep<TPageParam>`
    // which TS cannot narrow from a generic `TPageParam` parameter — generation fails to typecheck.
    // Falling back to a plain `{queryKey, queryFn}` factory: users supply pagination via
    // `options.query.initialPageParam` / `getNextPageParam` at the hook site instead.
    // hasQueryOptionsHelper / hasInfiniteQueryOptionsHelper omitted (default false); re-checked
    // against 5.102.8 and both still fail with TS2769, so this is not stale.
    //
    // Vue Query (5.102.x) also does not export `useSuspenseQuery` / `useSuspenseInfiniteQuery` —
    // suspense in Vue is handled at the component level via <Suspense>, not separate hooks.
  },
  'svelte-query': {
    errorType: DEFAULT_ERROR,
    hookTail: QUERY_CLIENT_ACCESSOR_TAIL,
    // Svelte Query v5+ requires thunk pattern: createQuery(() => options)
    // @see https://tanstack.com/query/v5/docs/framework/svelte/reactivity
    packageName: '@tanstack/svelte-query',
    frameworkName: 'Svelte Query',
    hookPrefix: 'create',
    queryFn: 'createQuery',
    mutationFn: 'createMutation',
    useThunk: true,
    useQueryOptionsType: 'CreateQueryOptions',
    useMutationOptionsType: 'CreateMutationOptions',
    hasQueryOptionsHelper: true,
    hasMutationOptionsHelper: true,
    infiniteQueryFn: 'createInfiniteQuery',
    useInfiniteQueryOptionsType: 'CreateInfiniteQueryOptions',
    hasInfiniteQueryOptionsHelper: true,
  },
  'angular-query': {
    errorType: DEFAULT_ERROR,
    // No hookTail: the stable package dropped the `{ injector }` argument. Its helpers run in the
    // caller's injection context, so a caller wraps the hook in `runInInjectionContext` instead.
    packageName: '@tanstack/angular-query',
    frameworkName: 'Angular Query',
    hookPrefix: 'inject',
    queryFn: 'injectQuery',
    mutationFn: 'injectMutation',
    useQueryOptionsType: 'CreateQueryOptions',
    useMutationOptionsType: 'CreateMutationOptions',
    hasQueryOptionsHelper: true,
    hasMutationOptionsHelper: true,
    hasInfiniteQueryOptionsHelper: true,
    // Angular replaces suspense with Signal-based reactivity, no suspense hooks.
    infiniteQueryFn: 'injectInfiniteQuery',
    useInfiniteQueryOptionsType: 'CreateInfiniteQueryOptions',
    useThunk: true,
  },
} as const

/** The client libraries `hooks` can generate for, named so a caller can hold one. */
export type HookLibrary = keyof typeof HOOK_CONFIGS

export function hooks(
  openAPI: OpenAPI,
  output: string,
  importPath: string,
  library: HookLibrary,
  options?: {
    readonly clientName?: string
    readonly grouping?: Grouping
    readonly basePath?: string
  },
  write: {
    readonly format?: FormatConfig
    readonly importStyle?: {
      readonly fullySpecified: boolean
      readonly alias?: { readonly prefix: string; readonly directory: string }
      readonly written?: Set<string>
    }
  } = {},
) {
  return makeQueryHooks(
    openAPI,
    output,
    importPath,
    HOOK_CONFIGS[library],
    options?.clientName,
    options?.grouping,
    options?.basePath,
    write,
  )
}
