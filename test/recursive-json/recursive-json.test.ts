// A response schema that refers to itself: any JSON value (`Json`), and a tree (`Tree`).
// Hono's `JSONParsed` types what `c.json()` takes and what the client reads back, and before
// hono 4.13.19 it followed a recursive JSON type without end: the handler of `/metadata` and
// the client of the app failed to compile with TS2589 (honojs/hono#5543).
//
// 自身を参照するレスポンススキーマ、すなわち任意の JSON 値(`Json`)とツリー(`Tree`)を扱う。
// `c.json()` が受け取る型とクライアントが読み戻す型は Hono の `JSONParsed` が決めており、
// hono 4.13.19 より前は再帰する JSON 型を終わりなくたどっていた。そのため `/metadata` の
// ハンドラとアプリのクライアントが TS2589 でコンパイルに失敗していた(honojs/hono#5543)。
//
// That this file and `app.ts` compile is the first thing checked: `tsc -p recursive-json`
// runs over both. The tests below then check the types the client reads, and the values.
// まず、このファイルと `app.ts` がコンパイルできること自体が検証対象である
// (`tsc -p recursive-json` が両方を対象にする)。そのうえで、以下のテストはクライアントが
// 読み取る型と値を検証する。
import { hc } from 'hono/client'
import type { JSONValue } from 'hono/utils/types'
import { describe, expect, it } from 'vite-plus/test'

import { fetchOf } from '../hosts/fetch'
import type { Equal, IsAssignable, NotAny } from '../types/assert'
import { assertType } from '../types/assert'
import { app } from './app'

// The client sends its requests to the app in this process.
// クライアントは、リクエストをこのプロセス内のアプリへ送る。
const client = hc<typeof app>('http://localhost', { fetch: fetchOf(app) })

describe('recursive JSON: any JSON value', () => {
  it('reads the value the handler answered', async () => {
    const res = await client.metadata.$get()
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({
      metadata: { tags: ['a', 1, true, null], nested: { deeper: { deepest: 'x' } } },
    })
  })

  // The value is a JSON value at every depth, and not `any`: where the type comes back to
  // itself, it is `JSONValue`.
  // 値はどの深さでも JSON 値であり、`any` ではない。型が自身に戻る箇所は `JSONValue` になる。
  it('types the value as any JSON value', async () => {
    const res = await client.metadata.$get()
    const body = await res.json()
    assertType<NotAny<typeof body.metadata>>(true)
    assertType<IsAssignable<typeof body.metadata, JSONValue>>(true)
    expect.assertions(0)
  })
})

describe('recursive JSON: a tree', () => {
  it('reads the nodes the handler answered', async () => {
    const res = await client.tree.$get()
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({
      name: 'root',
      children: [{ name: 'leaf', children: [] }],
    })
  })

  // A node keeps its shape at every depth, so a property is read by name however deep.
  // ノードはどの深さでも自身の形を保つので、どれだけ深くてもプロパティを名前で読み取れる。
  it('types a node below a node as a node', async () => {
    const res = await client.tree.$get()
    const body = await res.json()
    type Node = typeof body
    type Below = Node['children'][number]['children'][number]
    assertType<Equal<Node['name'], string>>(true)
    assertType<NotAny<Below>>(true)
    assertType<Equal<Below['name'], string>>(true)
    expect.assertions(0)
  })
})
