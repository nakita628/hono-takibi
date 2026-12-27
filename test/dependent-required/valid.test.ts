// `dependentRequired` reports a key that another key requires and that is absent as Zod
// reports a required key that is absent: `invalid_type` at the path of the key (#755). The
// issue has no message of its own, so the locale words it, as it words every other keyword.
// The generator wrote an English sentence itself before, `requires "billing" when "card"
// present`, with the code `custom`, and no locale changed it.
//
// `dependentRequired` は、ほかのキーが必要とするキーが存在しないとき、Zod が存在しない必須キーを
// 報告するのと同じ issue を出す。キーのパスに対する `invalid_type` である(#755)。issue は自身の
// メッセージを持たないので、ほかのキーワードと同じく、ロケールが文を決める。以前は、
// ジェネレーターが `requires "billing" when "card" present` という英語の文を自分で書き、コードは
// `custom` だった。ロケールを変えても、この文は変わらなかった。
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
//   /payment     the schema of the issue: `card` requires `billing`, with no message
//                イシューのスキーマ。`card` が `billing` を必要とする。メッセージはない
//   /message     with `x-dependentRequired-message` / `x-dependentRequired-message` を持つ
//   /fallback    with `x-error-message` alone / `x-error-message` だけを持つ
//   /function    the message as a function of the issue / issue を受け取る関数としてのメッセージ
//   /several     two keys that require others / ほかのキーを必要とするキーが 2 つある
//   /nested      the object inside another one / ほかのオブジェクトの中にあるオブジェクト
//   /required    a key that is required as well / 必須でもあるキー
//   /undeclared  keys that no property declares / プロパティとして宣言されていないキー
//
// This file holds the requests that are accepted. Each answers 200.
// このファイルには、受理されるリクエストをまとめている。いずれも 200 を返す。
//
// Contents / 目次:
//   - payment: the schema of the issue
//   - message: with x-dependentRequired-message
//   - fallback: with x-error-message alone
//   - function: the message as a function
//   - several: two keys that require others
//   - nested: the object inside another one
//   - required: a key that is required as well
//   - undeclared: keys that no property declares
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// `card` requires `billing`. The document has no message.
// `card` が `billing` を必要とする。ドキュメントにメッセージはない。
describe('payment: the schema of the issue', () => {
  it('an empty object is accepted', async () => {
    const res = await app.request('/payment', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({})
  })

  it('billing alone is accepted', async () => {
    const res = await app.request('/payment', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"billing":"1 Main St"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ billing: '1 Main St' })
  })

  it('card with billing is accepted', async () => {
    const res = await app.request('/payment', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"card":"4111","billing":"1 Main St"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ card: '4111', billing: '1 Main St' })
  })
})

// The schema has `x-dependentRequired-message: billing goes with card`.
// スキーマは `x-dependentRequired-message: billing goes with card` を持つ。
describe('message: with x-dependentRequired-message', () => {
  it('card with billing is accepted', async () => {
    const res = await app.request('/message', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"card":"4111","billing":"1 Main St"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ card: '4111', billing: '1 Main St' })
  })
})

// The schema has `x-error-message: payment is invalid`, and no message for the keyword.
// スキーマは `x-error-message: payment is invalid` を持ち、このキーワードのメッセージは持たない。
describe('fallback: with x-error-message alone', () => {
  it('card with billing is accepted', async () => {
    const res = await app.request('/fallback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"card":"4111","billing":"1 Main St"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ card: '4111', billing: '1 Main St' })
  })
})

// The message is a function: it is called with the issue, and answers with its path and code.
// メッセージは関数である。issue を受け取り、そのパスとコードを使って文を返す。
describe('function: the message as a function', () => {
  it('card with billing is accepted', async () => {
    const res = await app.request('/function', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"card":"4111","billing":"1 Main St"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ card: '4111', billing: '1 Main St' })
  })
})

// `card` requires `billing` and `cvv`, and `coupon` requires `campaign`.
// `card` は `billing` と `cvv` を、`coupon` は `campaign` を必要とする。
describe('several: two keys that require others', () => {
  it('an empty object is accepted', async () => {
    const res = await app.request('/several', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({})
  })

  it('card with billing and cvv is accepted', async () => {
    const res = await app.request('/several', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"card":"4111","billing":"1 Main St","cvv":"123"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ card: '4111', billing: '1 Main St', cvv: '123' })
  })

  it('coupon with campaign is accepted', async () => {
    const res = await app.request('/several', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"coupon":"SPRING","campaign":"2026"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ coupon: 'SPRING', campaign: '2026' })
  })

  it('the keys that are required by others are accepted without them', async () => {
    const res = await app.request('/several', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"billing":"1 Main St","cvv":"123","campaign":"2026"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ billing: '1 Main St', cvv: '123', campaign: '2026' })
  })
})

// `payment` is the object of /payment. The path of an issue starts at `payment`.
// `payment` は /payment のオブジェクトである。issue のパスは `payment` から始まる。
describe('nested: the object inside another one', () => {
  it('an empty payment is accepted', async () => {
    const res = await app.request('/nested', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"payment":{}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ payment: {} })
  })

  it('a payment that has card with billing is accepted', async () => {
    const res = await app.request('/nested', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"payment":{"card":"4111","billing":"1 Main St"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ payment: { card: '4111', billing: '1 Main St' } })
  })
})

// `billing` is required whatever the other keys are, and required by `card` as well.
// `billing` は、ほかのキーに関係なく必須であり、`card` からも必要とされる。
describe('required: a key that is required as well', () => {
  it('billing alone is accepted', async () => {
    const res = await app.request('/required', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"billing":"1 Main St"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ billing: '1 Main St' })
  })

  it('card with billing is accepted', async () => {
    const res = await app.request('/required', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"card":"4111","billing":"1 Main St"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ card: '4111', billing: '1 Main St' })
  })
})

// `a` requires `b`. Neither is declared as a property, so both take any value.
// `a` が `b` を必要とする。どちらもプロパティとして宣言されていないので、任意の値を取る。
describe('undeclared: keys that no property declares', () => {
  it('an empty object is accepted', async () => {
    const res = await app.request('/undeclared', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({})
  })

  it('b alone is accepted', async () => {
    const res = await app.request('/undeclared', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"b":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ b: 1 })
  })

  // The key is there, whatever its value is.
  // キーは、値が何であっても、存在している。
  it('a with a b that is null is accepted', async () => {
    const res = await app.request('/undeclared', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"a":1,"b":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ a: 1, b: null })
  })
})
