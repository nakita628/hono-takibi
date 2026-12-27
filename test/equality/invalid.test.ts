// JSON Schema compares two values by their content (Core 2020-12 §4.2.2). An object has no
// order: `{"x":0,"y":0}` and `{"y":0,"x":0}` are one value. An array has one: `[1,2]` and
// `[2,1]` are two. `const`, `enum` and `uniqueItems` compare that way wherever the schema
// puts them.
//
// The comparison used to be `JSON.stringify(a) === JSON.stringify(b)`, which writes the keys
// in the order they were sent (#750): `const: { x: 0, y: 0 }` refused `{"y":0,"x":0}`, an
// `enum` did the same, and `uniqueItems` took `[{"x":0,"y":0},{"y":0,"x":0}]` for two
// items. On an array of `int64` the same call threw, so no request was answered at all.
//
// JSON Schema は、2 つの値を内容で比較する(Core 2020-12 §4.2.2)。オブジェクトに順序はなく、
// `{"x":0,"y":0}` と `{"y":0,"x":0}` は 1 つの値である。配列には順序があり、`[1,2]` と
// `[2,1]` は別の値である。`const`、`enum`、`uniqueItems` は、スキーマのどこに書かれていても、
// この方法で比較する。
//
// 以前の比較は `JSON.stringify(a) === JSON.stringify(b)` であり、キーを送られた順に書き出して
// いた(#750)。`const: { x: 0, y: 0 }` は `{"y":0,"x":0}` を拒否し、`enum` も同様であった。
// `uniqueItems` は `[{"x":0,"y":0},{"y":0,"x":0}]` を 2 つの要素とみなしていた。`int64` の
// 配列では同じ呼び出しが例外を投げ、どのリクエストにも応答できなかった。
//
// How to read a test / テストの読み方:
//   Every route answers 200 with `{ ok: true }` when the generated schema accepted the body,
//   and 422 with `{ issues: [...] }`, the path of every issue, when it did not. The host
//   catches no error, so a comparison that throws answers 500 and fails the test.
//   すべてのルートは、生成されたスキーマがボディを受理した場合は 200 と `{ ok: true }` を、
//   受理しなかった場合は 422 と `{ issues: [...] }`(各 issue のパス)を返す。ホストは
//   エラーを捕捉しないので、例外を投げる比較は 500 を返し、テストは失敗する。
//
// Routes / ルート:
//   /const   a value that has to equal one value / 1 つの値に等しくなければならない値
//   /enum    a value that has to equal one of a list / リストのいずれかに等しくなければならない値
//   /unique  items that must not equal one another / 互いに等しくてはならない要素
//   /inside  the same comparisons inside another keyword / 別のキーワードの内側にある、同じ比較
//
// This file holds the requests that are rejected. Each answers 422, and the test asserts the
// path of every issue.
// このファイルには、拒否されるリクエストをまとめている。いずれも 422 を返し、
// テストでは各 issue のパスを検証する。
//
// Contents / 目次:
//   - const: a value that has to equal one value
//   - enum: a value that has to equal one of a list
//   - unique: items that must not equal one another
//   - inside: the same comparisons inside another keyword
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// A `const` holds for the value the document writes, whatever the order its keys are sent
// in. The same holds at every depth, where the schema names a type and where it names
// none.
// `const` は、ドキュメントに書かれた値に対して成り立ち、キーが送られる順序には左右され
// ない。どの深さでも同じであり、スキーマが型を指定する場合も、指定しない場合も変わらない。
describe('const: a value that has to equal one value', () => {
  it('untyped rejects an object that differs in a value', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":{"x":0,"y":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  it('untyped rejects an object that lacks a key', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":{"x":0}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  it('untyped rejects an object that has one key more', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":{"x":0,"y":0,"z":0}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  it('untyped rejects a string', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  it('typed rejects an object that differs in a value', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":{"y":1,"x":0}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['typed'] })
  })

  it('typed rejects an array', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":[]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['typed'] })
  })

  it('nested rejects an object that differs in a value at depth', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nested":{"list":[{"a":2,"b":2}],"a":{"x":2,"y":1}}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['nested'] })
  })

  it('nested rejects an object whose array lacks an item', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nested":{"list":[],"a":{"x":2,"y":1}}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['nested'] })
  })

  // The order of an array is part of its content.
  // 配列の順序は、内容の一部である。
  it('list rejects the items in another order', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[1,{"x":0,"y":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['list'] })
  })

  it('list rejects an array that lacks an item', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[{"y":0,"x":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['list'] })
  })
})

// A member of an `enum` that is an object is compared the same way. A member that is a
// string, a number or `null` is that value alone.
// `enum` のメンバーがオブジェクトであれば、同じ方法で比較する。文字列、数値、`null` の
// メンバーは、その値だけに等しい。
describe('enum: a value that has to equal one of a list', () => {
  it('untyped rejects an object that differs in a value', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":{"x":1,"y":0}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  it('untyped rejects a string that is no member', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":"other"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  it('typed rejects an object that differs in a value', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":{"y":0,"x":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['typed'] })
  })

  it('mixed rejects the array member in another order', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mixed":[2,1]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['mixed'] })
  })

  it('mixed rejects the string of the number member', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mixed":"1"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['mixed'] })
  })

  it('mixed rejects an object that differs in a value', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mixed":{"k":[{"a":1,"b":2}]}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['mixed'] })
  })

  it('list rejects an item that differs in a value', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[{"y":1,"x":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['list.0'] })
  })

  it('list rejects an empty array', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['list'] })
  })

  it('beside rejects an object that differs in a value', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":{"y":1,"x":0}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['beside'] })
  })
})

// Two items are one when their content is the same. An `int64` item of a JSON body is the
// number it is handed out as (#511), and an id a number does not hold is rejected. One that
// reads its own input (`x-coerce`) is a bigint, compared with every digit it has: two ids
// beyond 2^53 that a number would round to one value stay two.
// 2 つの要素は、内容が同じであれば 1 つである。JSON ボディの `int64` の要素は、渡される
// number として比較し(#511)、number で保持できない ID は拒否する。自分で入力を読む
// (`x-coerce`)ものは bigint であり、すべての桁で比較する。2^53 を超える 2 つの ID は、
// 数値に丸めると同じ値になる場合でも、別の値のままである。
describe('unique: items that must not equal one another', () => {
  it('typed rejects the same object twice', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":[{"x":0,"y":0},{"x":0,"y":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['typed.1'] })
  })

  // Accepted before the fix: the two items were written with their keys in two orders.
  // 修正前は受理されていた。2 つの要素のキーが、異なる順序で書かれているためである。
  it('typed rejects the same object with its keys in another order', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":[{"x":0,"y":0},{"y":0,"x":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['typed.1'] })
  })

  // Accepted before the fix: the two items were written with their keys in two orders.
  // 修正前は受理されていた。2 つの要素のキーが、異なる順序で書かれているためである。
  it('typed rejects another order of the keys at depth', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":[{"a":{"x":1,"y":2}},{"a":{"y":2,"x":1}}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['typed.1'] })
  })

  it('typed rejects a third item that equals the first', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":[{"x":0},{"y":0},{"x":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['typed.2'] })
  })

  // Accepted before the fix: the two items were written with their keys in two orders.
  // 修正前は受理されていた。2 つの要素のキーが、異なる順序で書かれているためである。
  it('untyped rejects the same object with its keys in another order', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":[{"x":0,"y":0},{"y":0,"x":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  it('untyped rejects null twice', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":[null,null]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  it('untyped rejects an empty array twice', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":[[],[]]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  // Accepted before the fix: the two items were written with their keys in two orders.
  // 修正前は受理されていた。2 つの要素のキーが、異なる順序で書かれているためである。
  it('beside rejects the same object with its keys in another order', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":[{"x":0,"y":0},{"y":0,"x":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['beside'] })
  })

  // Accepted before the fix: the two items were written with their keys in two orders.
  // 修正前は受理されていた。2 つの要素のキーが、異なる順序で書かれているためである。
  it('branches rejects the same object with its keys in another order', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"branches":[{"x":0,"y":0},{"y":0,"x":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['branches'] })
  })

  // Accepted before the fix: the two items were written with their keys in two orders.
  // 修正前は受理されていた。2 つの要素のキーが、異なる順序で書かれているためである。
  it('rows rejects two rows whose items differ only in the order of their keys', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"rows":[[{"x":0,"y":0}],[{"y":0,"x":0}]]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['rows.1'] })
  })

  it('rows rejects the same row twice', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"rows":[[1,2],[1,2]]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['rows.1'] })
  })

  // `1` and `1.0` are one number.
  // `1` と `1.0` は、同じ数値である。
  it('numbers rejects a number written in two ways', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"numbers":[1,1.0]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['numbers.1'] })
  })

  it('numbers rejects zero and negative zero', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"numbers":[0,-0]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['numbers.1'] })
  })

  // Answered 500 before the fix (#750), as every request that sent an item of `ids` or
  // `records` did: an `int64` was handed out as a bigint, which `JSON.stringify` throws on.
  // 修正前(#750)は 500 を返していた。`ids` や `records` の要素を送るリクエストは、すべて
  // 同様であった。`int64` は bigint として渡され、`JSON.stringify` は bigint に対して例外を
  // 投げるためである。
  it('ids rejects an id that is there twice', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ids":[1,2,1]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['ids.2'] })
  })

  // An `int64` is sent as a number, or as its digits where a number does not hold it. Both
  // are read as the same id.
  // `int64` は数値として送られ、数値で表せない場合は数字の並びとして送られる。どちらも
  // 同じ ID として読まれる。
  it('ids rejects an id sent as a number and as its digits', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ids":[5,"5"]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['ids.1'] })
  })

  // A number does not hold an id beyond 2^53: each is rejected where it stands. Rounded,
  // the two are one number, so the second is reported as a duplicate as well.
  // number は 2^53 を超える ID を保持できない。それぞれが、その位置で拒否される。丸めると
  // 2 つは同じ数値になるので、2 つ目は重複としても報告される。
  it('ids rejects ids beyond 2^53', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ids":["1234567890123456789","1234567890123456790"]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['ids.0', 'ids.1', 'ids.1'] })
  })

  it('records rejects an id beyond 2^53', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"records":[{"id":"1234567890123456789"}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['records.0.id'] })
  })

  it('exactIds rejects an id beyond 2^53 that is there twice', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"exactIds":["1234567890123456789","1234567890123456789"]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['exactIds.1'] })
  })

  it('exactIds rejects an id sent as a number and as its digits', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"exactIds":[5,"5"]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['exactIds.1'] })
  })

  it('exactRecords rejects two objects with the same id beyond 2^53', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"exactRecords":[{"id":"1234567890123456789"},{"id":"1234567890123456789"}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['exactRecords.1'] })
  })

  it('records rejects an id sent as a number and as its digits', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"records":[{"id":7},{"id":"7"}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['records.1'] })
  })
})

// A keyword that holds a schema compares the same way inside it: `not`, `if`, `prefixItems`
// and `contains`.
// スキーマを持つキーワード(`not`、`if`、`prefixItems`、`contains`)の内側でも、同じ方法で
// 比較する。
describe('inside: the same comparisons inside another keyword', () => {
  it('excluded rejects the object as the document writes it', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"excluded":{"x":0,"y":0}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['excluded'] })
  })

  // A `not` compared an object this way already (#604).
  // `not` は、以前からオブジェクトをこの方法で比較していた(#604)。
  it('excluded rejects the object with its keys in another order', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"excluded":{"y":0,"x":0}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['excluded'] })
  })

  it('conditional rejects the matching object without the label', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"conditional":{"at":{"x":0,"y":0}}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['conditional'] })
  })

  // Accepted before the fix: the condition did not match the keys in another order, so
  // nothing asked for the label.
  // 修正前は受理されていた。条件が、順序の異なるキーに一致せず、ラベルが要求されなかった
  // ためである。
  it('conditional rejects it with the keys in another order too', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"conditional":{"at":{"y":0,"x":0}}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['conditional'] })
  })

  it('first rejects a first item that differs in a value', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"first":[{"y":1,"x":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['first.0'] })
  })

  it('some rejects an array where no item is the object', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"some":[1,{"y":1,"x":0}]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['some'] })
  })

  it('some rejects an empty array', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"some":[]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['some'] })
  })
})
