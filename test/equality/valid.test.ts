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
// This file holds the requests that are accepted. Each answers 200 with `{ ok: true }`.
// このファイルには、受理されるリクエストをまとめている。いずれも 200 と `{ ok: true }` を返す。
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
  it('untyped accepts the object as the document writes it', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":{"x":0,"y":0}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('untyped accepts the object with its keys in another order', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":{"y":0,"x":0}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('typed accepts the object as the document writes it', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":{"x":0,"y":0}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('typed accepts the object with its keys in another order', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":{"y":0,"x":0}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('nested accepts the object as the document writes it', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nested":{"a":{"y":1,"x":2},"list":[{"b":1,"a":2}]}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('nested accepts another order of the keys at every depth', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nested":{"list":[{"a":2,"b":1}],"a":{"x":2,"y":1}}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('list accepts the array as the document writes it', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[{"x":0,"y":0},1]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('list accepts an item with its keys in another order', async () => {
    const res = await app.request('/const', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[{"y":0,"x":0},1]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A member of an `enum` that is an object is compared the same way. A member that is a
// string, a number or `null` is that value alone.
// `enum` のメンバーがオブジェクトであれば、同じ方法で比較する。文字列、数値、`null` の
// メンバーは、その値だけに等しい。
describe('enum: a value that has to equal one of a list', () => {
  it('untyped accepts the object as the document writes it', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":{"x":0,"y":0}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('untyped accepts the object with its keys in another order', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":{"y":0,"x":0}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('untyped accepts the member that is a string', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":"none"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // A schema that names the type compared an object this way already (#604).
  // 型を指定するスキーマは、以前からオブジェクトをこの方法で比較していた(#604)。
  it('typed accepts the object with its keys in another order', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":{"y":0,"x":0}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('mixed accepts the member that is a number', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mixed":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('mixed accepts the member that is a string', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mixed":"a"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('mixed accepts the member that is null', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mixed":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('mixed accepts the member that is an array', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mixed":[1,2]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('mixed accepts the member that is an object as the document writes it', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mixed":{"k":[{"b":1,"a":2}]}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('mixed accepts that object with its keys in another order', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mixed":{"k":[{"a":2,"b":1}]}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('list accepts an item with its keys in another order', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[{"y":0,"x":0}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('beside accepts the object with its keys in another order', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":{"y":0,"x":0}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('beside accepts the member that is null', async () => {
    const res = await app.request('/enum', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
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
  it('typed accepts two objects that differ in a value', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":[{"x":0,"y":0},{"x":0,"y":1}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('typed accepts an empty array', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":[]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('untyped accepts two objects that differ in a value', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":[{"x":0,"y":0},{"y":1,"x":0}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('untyped accepts a number and the string of its digits', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":[1,"1"]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('untyped accepts one value of each type', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":[0,false,null,"",[],{}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // A string is not an array, so the keyword says nothing about it.
  // 文字列は配列ではないので、このキーワードは文字列について何も規定しない。
  it('untyped accepts a string', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":"aa"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('beside accepts two objects that differ in a value', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":[{"x":0,"y":0},{"y":1,"x":0}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('beside accepts null', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('branches accepts two objects that differ in a value', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"branches":[{"x":0,"y":0},{"y":1,"x":0}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('branches accepts a string', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"branches":"text"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('rows accepts two rows that differ in a value', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"rows":[[{"x":0,"y":0}],[{"x":0,"y":1}]]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // The order of an array is part of its content.
  // 配列の順序は、内容の一部である。
  it('rows accepts two rows with the same items in another order', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"rows":[[1,2],[2,1]]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('numbers accepts two numbers that differ', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"numbers":[1,1.5]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Answered 500 before the fix (#750), as every request that sent an item of `ids` or
  // `records` did: an `int64` was handed out as a bigint, which `JSON.stringify` throws on.
  // 修正前(#750)は 500 を返していた。`ids` や `records` の要素を送るリクエストは、すべて
  // 同様であった。`int64` は bigint として渡され、`JSON.stringify` は bigint に対して例外を
  // 投げるためである。
  it('ids accepts ids that differ', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ids":[1,2,3]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // 9007199254740991 is 2^53 - 1, the largest id a number holds.
  // 9007199254740991 は 2^53 - 1 であり、number で保持できる最大の ID である。
  it('ids accepts the two largest ids a number holds', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ids":[9007199254740990,"9007199254740991"]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // As numbers both ids are 1234567890123456800. They are sent as digits, and compared so.
  // 数値にすると、どちらの ID も 1234567890123456800 になる。ID は数字の並びとして送られ、
  // そのまま比較する。
  it('exactIds accepts two ids that differ beyond 2^53', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"exactIds":["1234567890123456789","1234567890123456790"]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('exactIds accepts the largest id a number holds and the next one', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"exactIds":[9007199254740991,"9007199254740992"]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('exactIds accepts two negative ids that differ beyond 2^53', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"exactIds":["-9007199254740993","-9007199254740992"]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('records accepts objects whose ids differ', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"records":[{"id":1},{"id":2}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('exactRecords accepts objects whose ids differ beyond 2^53', async () => {
    const res = await app.request('/unique', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"exactRecords":[{"id":"1234567890123456789"},{"id":"1234567890123456790"}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A keyword that holds a schema compares the same way inside it: `not`, `if`, `prefixItems`
// and `contains`.
// スキーマを持つキーワード(`not`、`if`、`prefixItems`、`contains`)の内側でも、同じ方法で
// 比較する。
describe('inside: the same comparisons inside another keyword', () => {
  it('excluded accepts an object that differs in a value', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"excluded":{"y":1,"x":0}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('conditional accepts the label the matching object requires', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"conditional":{"at":{"y":0,"x":0},"label":"a"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('conditional accepts an object the condition does not match', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"conditional":{"at":{"y":1,"x":0}}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('first accepts the first item with its keys in another order', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"first":[{"y":0,"x":0}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('first accepts more items after that one', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"first":[{"y":0,"x":0},"more"]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Refused before the fix: the keys are not in the order the document writes them.
  // 修正前は拒否されていた。キーの順序が、ドキュメントに書かれた順序と異なるためである。
  it('some accepts an item with its keys in another order', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"some":[1,{"y":0,"x":0}]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})
