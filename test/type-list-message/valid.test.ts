// A list of types is a union, and a value that is of none of the types is refused by the
// union (#753). The messages of the schema were written on the branches alone, so that
// value was answered with `Invalid input`. The union has them now: `x-error-message`, and
// `x-required-message` for a key that is absent. A branch keeps them for the keywords of its
// type.
//
// 型のリストは union であり、どの型でもない値を拒否するのは union である(#753)。スキーマの
// メッセージは枝にしか書かれていなかったため、その値には `Invalid input` が返っていた。現在は
// union もメッセージを持つ。`x-error-message` と、存在しないキーに対する `x-required-message`
// である。枝は、自身の型のキーワードのために、同じメッセージを持ち続ける。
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
//   /value     the document of the issue / イシューのドキュメント
//   /keywords  a keyword of one of the types, with a message of its own and without one
//              いずれかの型のキーワード。自身のメッセージを持つものと持たないもの
//   /required  a key that is absent, with a message for it and without one
//              存在しないキー。そのためのメッセージを持つものと持たないもの
//   /nullable  `null` among the types / 型の中に `null` がある
//   /kinds     an object, an array and a boolean among the types
//              型の中にオブジェクト、配列、真偽値がある
//   /function  the message as a function of the issue / issue を受け取る関数としてのメッセージ
//
// This file holds the requests that are accepted. Each answers 200 and the body it was sent:
// a message changes no value.
// このファイルには、受理されるリクエストをまとめている。いずれも 200 と、送ったボディを返す。
// メッセージは値を変えない。
//
// Contents / 目次:
//   - value: the document of the issue
//   - keywords: a keyword of one of the types
//   - required: a key that is absent
//   - nullable: null among the types
//   - kinds: an object, an array and a boolean among the types
//   - function: the message as a function
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// The document of the issue: `value` is a string or a number, and has `x-error-message`.
// イシューのドキュメント。`value` は文字列または数値で、`x-error-message` を持つ。
describe('value: the document of the issue', () => {
  it('a string is accepted', async () => {
    const res = await app.request('/value', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"value":"a"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ value: 'a' })
  })

  it('a number is accepted', async () => {
    const res = await app.request('/value', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"value":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ value: 1 })
  })

  it('a body without the key is accepted', async () => {
    const res = await app.request('/value', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({})
  })
})

// `short` and `plain` are a string of three characters or more, or a number. `short` has
// `x-minLength-message`, `plain` has none. `count` is an integer of 1 or more, or a string,
// and has `x-minimum-message`.
// `short` と `plain` は、3 文字以上の文字列、または数値である。`short` は
// `x-minLength-message` を持ち、`plain` は持たない。`count` は 1 以上の整数、または文字列で、
// `x-minimum-message` を持つ。
describe('keywords: a keyword of one of the types', () => {
  it('a string of three characters is accepted', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":"abc"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ short: 'abc' })
  })

  // `minLength` is a keyword of strings, and a number has no length.
  // `minLength` は文字列のキーワードであり、数値に長さはない。
  it('a number is accepted whatever minLength is', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ short: 1 })
  })

  it('a string and an integer of 1 are accepted', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"plain":"abc","count":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ plain: 'abc', count: 1 })
  })

  // `minimum` is a keyword of numbers.
  // `minimum` は数値のキーワードである。
  it('a string is accepted whatever minimum is', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":"x"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ count: 'x' })
  })
})

// Three required keys, each a string or a number. `both` has `x-error-message` and
// `x-required-message`, `absent` has `x-required-message` alone, `type` has `x-error-message`
// alone.
// 必須のキーが 3 つあり、いずれも文字列または数値である。`both` は `x-error-message` と
// `x-required-message` を、`absent` は `x-required-message` だけを、`type` は `x-error-message`
// だけを持つ。
describe('required: a key that is absent', () => {
  it('the three keys are accepted', async () => {
    const res = await app.request('/required', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"both":"a","absent":1,"type":"x"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ both: 'a', absent: 1, type: 'x' })
  })
})

// `maybe` is a string or `null`: one type, so no union. `either` is a string, a number or
// `null`: `null` is taken around the union of the other two.
// `maybe` は文字列または `null` である。型が 1 つなので union にならない。`either` は文字列、
// 数値、または `null` である。`null` は、他の 2 つの union の外側で受理される。
describe('nullable: null among the types', () => {
  it('a string or null takes null', async () => {
    const res = await app.request('/nullable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ maybe: null })
  })

  it('a string or null takes a string', async () => {
    const res = await app.request('/nullable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":"a"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ maybe: 'a' })
  })

  it('a string, a number or null takes null', async () => {
    const res = await app.request('/nullable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"either":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ either: null })
  })

  it('a string, a number or null takes a number', async () => {
    const res = await app.request('/nullable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"either":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ either: 1 })
  })
})

// `shape` is an object or a string, `list` an array of numbers or a string, `flag` a boolean
// or a number. A value a branch reads and refuses is of none of the types either: the union
// cannot tell which branch was meant.
// `shape` はオブジェクトまたは文字列、`list` は数値の配列または文字列、`flag` は真偽値または
// 数値である。枝が読んだうえで拒否した値も、どの型でもない値である。どの枝が意図されたかを
// union は判別できない。
describe('kinds: an object, an array and a boolean among the types', () => {
  it('an object or a string takes an object', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"shape":{"id":"a"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ shape: { id: 'a' } })
  })

  it('an object or a string takes a string', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"shape":"x"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ shape: 'x' })
  })

  it('an array or a string takes an array', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[1,2]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ list: [1, 2] })
  })

  it('an array or a string takes a string', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":"x"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ list: 'x' })
  })

  it('a boolean or a number takes a boolean', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"flag":true}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ flag: true })
  })

  it('a boolean or a number takes a number', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"flag":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ flag: 1 })
  })
})

// The message is an arrow function. It is handed the issue of the union, and answers with
// its code.
// メッセージがアロー関数である。union の issue を受け取り、そのコードを使って答える。
describe('function: the message as a function', () => {
  it('a string is accepted', async () => {
    const res = await app.request('/function', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"value":"a"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ value: 'a' })
  })
})
