// angular-query: the hook's generics must reach the caller, not degrade to `any` or the library default.
// フックのジェネリクスは、`any` やライブラリのデフォルト型に劣化することなく、
// 呼び出し側まで届かなければならない。
import type { injectQuery } from '@tanstack/angular-query'

import {
  injectGetItemsInfinite,
  injectGetUsers,
  injectPostUsers,
} from '../__generated__/angular-query/hooks'
import { assertType } from './assert'
import type { Equal, HasKey, IsAssignable, NotAny } from './assert'

/**
 * The options slot of the plain query hook, as the caller sees it.
 * 呼び出し側から見た、通常のクエリフックのオプション用スロット。
 */
type QuerySlot = NonNullable<ReturnType<NonNullable<Parameters<typeof injectGetUsers>[0]>>['query']>

type ApiError = { readonly code: number }
type Rollback = { readonly prev: readonly string[] }

export function assertions() {
  const query = injectGetUsers<{ id: string; name: string }[], ApiError>()
  assertType<NotAny<typeof query.data>>(true)
  assertType<NotAny<typeof query.error>>(true)

  const mutation = injectPostUsers<ApiError, Rollback>(() => ({
    mutation: {
      onMutate: () => ({ prev: [] as readonly string[] }),
      // TOnMutateResult must survive to onError, otherwise `result` is `unknown`.
      // TOnMutateResult は onError まで引き継がれなければならない。そうでなければ、
      // `result` は `unknown` になる。
      onError: (_error, _variables, result) => result?.prev,
    },
  }))
  assertType<NotAny<typeof mutation.error>>(true)
  // TError must be the caller's type, not the library default (`Error`).
  // TError は、ライブラリのデフォルト(`Error`)ではなく、
  // 呼び出し側が指定した型でなければならない。
  const mutationError: ApiError | null = mutation.error()
  const rows: { id: string; name: string }[] | undefined = query.data()
  return { query, mutation, mutationError, rows }
}

// The hook supplies `queryKey` / `queryFn`, so `options.query` must not demand them: the library
// types `queryKey` as required, which forced callers to pass a key the hook then overwrote.
// `queryKey` と `queryFn` はフックが用意するため、
// `options.query` がこれらを要求してはならない。ライブラリの型では `queryKey` が必須であり、
// そのままでは、フックに上書きされるだけのキーを呼び出し側が渡す必要があった。
export function queryOptionsAssertions() {
  const disabled = injectGetUsers(() => ({ query: { enabled: false } }))

  // `select` binds TData through the slot — the usage documented in helper/query.ts.
  // `select` は、スロットを通じて TData を決定する。
  // helper/query.ts に記載されている使い方である。
  const names = injectGetUsers<string[]>(() => ({
    query: { select: (data) => data.map((u) => u.name) },
  }))
  const selected = injectGetUsers(() => ({ query: { select: (users) => users.length } }))
  assertType<Equal<ReturnType<typeof selected.data>, number | undefined>>(true)

  // The options stay typed: a right-typed value is accepted, a wrong-typed one is not.
  // オプションの型は保たれる。型の正しい値は受理され、型の誤った値は受理されない。
  assertType<IsAssignable<{ staleTime: 1000 }, QuerySlot>>(true)
  assertType<Equal<IsAssignable<{ staleTime: 'soon' }, QuerySlot>, false>>(true)
  // The key is the hook's own — a caller's would be silently overwritten — so the slot has none.
  // キーはフック自身のものである。呼び出し側が指定しても黙って上書きされるため、
  // スロットにはキーの項目がない。
  assertType<Equal<HasKey<QuerySlot, 'queryKey'>, false>>(true)
  assertType<Equal<HasKey<QuerySlot, 'queryFn'>, false>>(true)

  // The infinite hook also supplies both page-param functions, from `pagination`.
  // 無限クエリフックは、ページパラメータ用の2つの関数も `pagination` から用意する。
  const infinite = injectGetItemsInfinite(
    () => ({ query: { page: '0' } }),
    {
      initialPageParam: 0,
      getNextPageParam: (lastPage) => lastPage.nextPage,
      getRequestArgs: (args, pageParam) => ({
        ...args,
        query: { ...args.query, page: String(pageParam) },
      }),
    },
    () => ({ query: { staleTime: 1000 } }),
  )
  return { disabled, names, selected, infinite }
}

/**
 * The options slot of the mutation hook, as the caller sees it.
 * 呼び出し側から見た、ミューテーションフックのオプション用スロット。
 */
type MutationSlot = NonNullable<
  ReturnType<NonNullable<Parameters<typeof injectPostUsers>[0]>>['mutation']
>

// The hook supplies `mutationFn` — the contract that types `data` — so the slot leaves it out: a
// caller's would type-check and then be silently overwritten by the factory spread. `mutationKey`
// stays, and the hook honours it: mutations are not cached, so the key only filters and registers.
// `mutationFn` はフックが用意する。これは `data` の型を決める契約であるため、
// スロットには含めない。呼び出し側が指定した場合、型チェックは通るものの、
// ファクトリのスプレッドによって黙って上書きされてしまう。
// `mutationKey` はスロットに残しており、フックはこれを尊重する。
// ミューテーションはキャッシュされないため、キーの役割は絞り込みと登録だけである。
export function mutationOptionsAssertions() {
  assertType<Equal<HasKey<MutationSlot, 'mutationFn'>, false>>(true)
  assertType<Equal<HasKey<MutationSlot, 'mutationKey'>, true>>(true)
  // The options stay typed: a right-typed value is accepted, a wrong-typed one is not.
  // オプションの型は保たれる。型の正しい値は受理され、型の誤った値は受理されない。
  assertType<IsAssignable<{ retry: 2 }, MutationSlot>>(true)
  assertType<Equal<IsAssignable<{ retry: 'never' }, MutationSlot>, false>>(true)

  const keyed = injectPostUsers(() => ({ mutation: { mutationKey: ['custom', 'users'] } }))
  return { keyed }
}

// The hooks default TError to the library's `DefaultError` (an `Error`, and whatever a global
// `Register` augmentation says), so `error` is usable without a type argument. They take no
// trailing argument: `@tanstack/angular-query` dropped `{ injector }`, and a caller reaches
// another injection context with `runInInjectionContext(injector, () => injectGetUsers())`.
// フックの TError のデフォルトは、ライブラリの `DefaultError`(`Error`、
// またはグローバルな `Register` 拡張で指定された型)である。そのため、
// 型引数を指定しなくても `error` を利用できる。末尾の引数は取らない。
// `@tanstack/angular-query` は `{ injector }` を廃止しており、別のインジェクション
// コンテキストは `runInInjectionContext(injector, () => injectGetUsers())` で指定する。
export function tailAssertions() {
  const query = injectGetUsers()
  assertType<Equal<ReturnType<typeof query.error>, Error | null>>(true)
  // The library takes the options alone, so the hook has nothing to forward after its own.
  // ライブラリはオプションのみを受け取るため、フックがその後ろに渡す引数はない。
  assertType<Equal<Parameters<typeof injectQuery>['length'], 1>>(true)
  assertType<Equal<Parameters<typeof injectGetUsers>['length'], 0 | 1>>(true)
  return { query }
}
