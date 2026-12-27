// `x-properties-message` is the message of every issue a declared property raises (#752):
// whatever the check that failed, at whatever depth below the property, with the path and
// the code the issue has. It was written as the `error` of the object, which Zod asks about
// the issues the object raises itself. So a value that was no object had the message, and a
// property that failed did not.
//
// What keeps the message it has: the object itself (`x-error-message`, or the message of
// Zod), a key that is absent (`x-required-message`, or the message of Zod), a key the object
// does not declare, and a keyword that is checked after the properties.
//
// `x-properties-message` は、宣言されたプロパティが出すすべての issue のメッセージである(#752)。
// 失敗した検証の種類や、プロパティの下の深さを問わず、issue のパスとコードはそのまま残る。
// 以前は、オブジェクトの `error` として書かれていた。Zod がその関数に尋ねるのは、オブジェクト
// 自身が出す issue だけである。そのため、オブジェクトでない値にメッセージが出て、失敗した
// プロパティには出なかった。
//
// 元のメッセージが残るのは、オブジェクト自身(`x-error-message`、または Zod のメッセージ)、
// 存在しないキー(`x-required-message`、または Zod のメッセージ)、オブジェクトが宣言して
// いないキー、プロパティの後に検証されるキーワードである。
//
// How to read a test / テストの読み方:
//   Every route answers 200 and the body as it came out of validation when the generated
//   schema accepted the request, and 422 with `{ issues: [...] }`, the path, the code and
//   the message of every issue, when it did not.
//   すべてのルートは、生成されたスキーマがリクエストを受理した場合は 200 と検証を通過した後の
//   ボディを、受理しなかった場合は 422 と `{ issues: [...] }`(各 issue のパス、コード、
//   メッセージ)を返す。
//
// Routes / ルート:
//   /meta      the document of the issue / イシューのドキュメント
//   /profile   a required key, an integer, a string with a message of its own, an array, an
//              object and a schema for every other key
//              必須のキー、整数、自身のメッセージを持つ文字列、配列、オブジェクト、
//              その他のすべてのキーのスキーマ
//   /strict    no other key, with a message for one / 他のキーを許さず、そのメッセージを持つ
//   /later     keywords checked after the properties / プロパティの後に検証されるキーワード
//   /point     the message as a function of the issue / issue を受け取る関数としてのメッセージ
//   /typeless  `properties` and no `type` / `type` のない `properties`
//   /nested    an object that has the message, inside one that has it too
//              メッセージを持つオブジェクトが、同じくメッセージを持つオブジェクトの内側にある
//   /shape     a branch of a discriminated union / 判別共用体の枝
//
// This file holds the requests that are accepted. Each answers 200 and the body it was sent:
// the message changes no value.
// このファイルには、受理されるリクエストをまとめている。いずれも 200 と、送ったボディを返す。
// メッセージは値を変えない。
//
// Contents / 目次:
//   - meta: the document of the issue
//   - profile: a property of every kind
//   - strict: no other key
//   - later: keywords checked after the properties
//   - point: the message as a function
//   - typeless: properties and no type
//   - nested: an object that has the message inside another
//   - shape: a branch of a discriminated union
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// The document of the issue: `meta` has `properties` and `x-properties-message`.
// イシューのドキュメント。`meta` は `properties` と `x-properties-message` を持つ。
describe('meta: the document of the issue', () => {
  it('an id that is a string is accepted', async () => {
    const res = await app.request('/meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"meta":{"id":"a"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ meta: { id: 'a' } })
  })

  it('a meta without an id is accepted', async () => {
    const res = await app.request('/meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"meta":{}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ meta: {} })
  })

  it('a body without a meta is accepted', async () => {
    const res = await app.request('/meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({})
  })
})

// `name` is required and has `x-required-message`. `age` is an integer of 0 or more, `email`
// an email address with `x-error-message` of its own, `tags` an array of strings of two
// characters or more, `address` an object that requires a `zip` of five digits. Every other
// key holds a number. The object has `x-error-message` too.
// `name` は必須で、`x-required-message` を持つ。`age` は 0 以上の整数、`email` は自身の
// `x-error-message` を持つメールアドレス、`tags` は 2 文字以上の文字列の配列、`address` は 5 桁の
// `zip` を必須とするオブジェクトである。その他のキーは数値を持つ。オブジェクトは
// `x-error-message` も持つ。
describe('profile: a property of every kind', () => {
  it('the required key alone is accepted', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ name: 'ab' })
  })

  it('every property and another key that holds a number are accepted', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","age":0,"email":"a@b.co","tags":["ok"],"address":{"zip":"12345"},"score":1.5}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({
      name: 'ab',
      age: 0,
      email: 'a@b.co',
      tags: ['ok'],
      address: { zip: '12345' },
      score: 1.5,
    })
  })
})

// `additionalProperties: false` beside `x-additionalProperties-message`: a key the object
// does not declare is not a property that fails.
// `additionalProperties: false` と `x-additionalProperties-message` を併記している。オブジェクトが
// 宣言していないキーは、失敗したプロパティではない。
describe('strict: no other key', () => {
  it('the declared key is accepted', async () => {
    const res = await app.request('/strict', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":"a"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ id: 'a' })
  })

  it('an empty object is accepted', async () => {
    const res = await app.request('/strict', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({})
  })
})

// `patternProperties` and `minProperties` are checked after the properties, and have messages
// of their own. Every key that starts with `co` holds three characters or more, and `code` is
// such a key.
// `patternProperties` と `minProperties` は、プロパティの後に検証され、それぞれのメッセージを
// 持つ。`co` で始まるキーは 3 文字以上の値を持ち、`code` はそのキーにあたる。
describe('later: keywords checked after the properties', () => {
  it('two declared keys are accepted', async () => {
    const res = await app.request('/later', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"abc","note":"n"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ code: 'abc', note: 'n' })
  })

  it('a declared key and another key are accepted', async () => {
    const res = await app.request('/later', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"abc","extra":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ code: 'abc', extra: 1 })
  })
})

// The message is an arrow function. It is handed the issue, and answers with its code.
// メッセージがアロー関数である。issue を受け取り、そのコードを使って答える。
describe('point: the message as a function', () => {
  it('two numbers are accepted', async () => {
    const res = await app.request('/point', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"x":1,"y":2}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ x: 1, y: 2 })
  })
})

// `properties` beside no `type` is generated as the same object.
// `type` のない `properties` は、同じオブジェクトとして生成される。
describe('typeless: properties and no type', () => {
  it('an id that is a string is accepted', async () => {
    const res = await app.request('/typeless', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":"a"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ id: 'a' })
  })

  it('an empty object is accepted', async () => {
    const res = await app.request('/typeless', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({})
  })
})

// `inner` has the message, and so has the object around it. An issue below `inner` is an
// issue of a property of the outer object, whose message is the one reported.
// `inner` はメッセージを持ち、それを囲むオブジェクトもメッセージを持つ。`inner` の下の issue は、
// 外側のオブジェクトのプロパティの issue であり、外側のメッセージが報告される。
describe('nested: an object that has the message inside another', () => {
  it('an inner object and a count are accepted', async () => {
    const res = await app.request('/nested', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"inner":{"id":"a"},"count":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ inner: { id: 'a' }, count: 1 })
  })

  it('an empty object is accepted', async () => {
    const res = await app.request('/nested', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({})
  })
})

// A `oneOf` with a `discriminator`. The circle has the message and the square has none. The
// branch is still an object the union tells by its `kind`.
// `discriminator` を持つ `oneOf` である。円はメッセージを持ち、正方形は持たない。枝は、共用体が
// `kind` で見分けるオブジェクトのままである。
describe('shape: a branch of a discriminated union', () => {
  it('a circle with a positive radius is accepted', async () => {
    const res = await app.request('/shape', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kind":"circle","radius":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ kind: 'circle', radius: 1 })
  })

  it('a square is accepted', async () => {
    const res = await app.request('/shape', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kind":"square","side":2}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ kind: 'square', side: 2 })
  })
})
