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
// This file holds the requests that are rejected. Each answers 422, and the test asserts the
// path, the code and the message of every issue.
// このファイルには、拒否されるリクエストをまとめている。いずれも 422 を返し、
// テストでは各 issue のパス、コード、メッセージを検証する。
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
  it('a boolean has the message', async () => {
    const res = await app.request('/value', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"value":true}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'value', code: 'invalid_union', message: 'value must be text or a number' }],
    })
  })

  it('null has the message', async () => {
    const res = await app.request('/value', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"value":null}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'value', code: 'invalid_union', message: 'value must be text or a number' }],
    })
  })

  it('an array has the message', async () => {
    const res = await app.request('/value', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"value":[]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'value', code: 'invalid_union', message: 'value must be text or a number' }],
    })
  })

  it('an object has the message', async () => {
    const res = await app.request('/value', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"value":{}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'value', code: 'invalid_union', message: 'value must be text or a number' }],
    })
  })
})

// `short` and `plain` are a string of three characters or more, or a number. `short` has
// `x-minLength-message`, `plain` has none. `count` is an integer of 1 or more, or a string,
// and has `x-minimum-message`.
// `short` と `plain` は、3 文字以上の文字列、または数値である。`short` は
// `x-minLength-message` を持ち、`plain` は持たない。`count` は 1 以上の整数、または文字列で、
// `x-minimum-message` を持つ。
describe('keywords: a keyword of one of the types', () => {
  it('a value of no type has x-error-message', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":true}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'short', code: 'invalid_union', message: 'short must be text or a number' }],
    })
  })

  // The value is a string, so the string branch reads it. What fails is its keyword.
  // 値は文字列なので、文字列の枝が読む。失敗するのは、その枝のキーワードである。
  it('a string that is too short has x-minLength-message', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":"a"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'short', code: 'too_small', message: 'short is too short' }],
    })
  })

  it('a string that is too short has x-error-message where the keyword has no message', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"plain":"a"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'plain',
          code: 'too_small',
          message: 'plain must be text of three characters or a number',
        },
      ],
    })
  })

  it('a value of no type has x-error-message beside a keyword without a message', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"plain":true}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'plain',
          code: 'invalid_union',
          message: 'plain must be text of three characters or a number',
        },
      ],
    })
  })

  it('an integer below the minimum has x-minimum-message', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":0}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'count', code: 'too_small', message: 'count is too small' }],
    })
  })

  // A fraction is neither an integer nor a string.
  // 小数は、整数でも文字列でもない。
  it('a fraction has x-error-message', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":1.5}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'count', code: 'invalid_union', message: 'count must be an integer or text' },
      ],
    })
  })

  it('a boolean has x-error-message', async () => {
    const res = await app.request('/keywords', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":true}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'count', code: 'invalid_union', message: 'count must be an integer or text' },
      ],
    })
  })
})

// Three required keys, each a string or a number. `both` has `x-error-message` and
// `x-required-message`, `absent` has `x-required-message` alone, `type` has `x-error-message`
// alone.
// 必須のキーが 3 つあり、いずれも文字列または数値である。`both` は `x-error-message` と
// `x-required-message` を、`absent` は `x-required-message` だけを、`type` は `x-error-message`
// だけを持つ。
describe('required: a key that is absent', () => {
  // Where there is no `x-required-message`, `x-error-message` answers for a key that is
  // absent, as it does on a schema of one type.
  // `x-required-message` がない場合は、型が 1 つのスキーマと同じく、存在しないキーにも
  // `x-error-message` が答える。
  it('each key that is absent has its message', async () => {
    const res = await app.request('/required', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'both', code: 'invalid_union', message: 'both is required' },
        { path: 'absent', code: 'invalid_union', message: 'absent is required' },
        { path: 'type', code: 'invalid_union', message: 'type must be text or a number' },
      ],
    })
  })

  // `absent` has no `x-error-message`, so a value of no type has the message of Zod.
  // `absent` は `x-error-message` を持たないので、どの型でもない値には Zod のメッセージが出る。
  it('each value of no type has its message', async () => {
    const res = await app.request('/required', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"both":true,"absent":true,"type":true}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'both', code: 'invalid_union', message: 'both must be text or a number' },
        { path: 'absent', code: 'invalid_union', message: 'Invalid input' },
        { path: 'type', code: 'invalid_union', message: 'type must be text or a number' },
      ],
    })
  })

  it('a key that is absent has x-required-message beside x-error-message', async () => {
    const res = await app.request('/required', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"absent":1,"type":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'both', code: 'invalid_union', message: 'both is required' }],
    })
  })

  it('a key that is absent has x-required-message alone', async () => {
    const res = await app.request('/required', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"both":"a","type":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'absent', code: 'invalid_union', message: 'absent is required' }],
    })
  })

  it('a key that is absent has x-error-message where there is no other', async () => {
    const res = await app.request('/required', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"both":"a","absent":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'type', code: 'invalid_union', message: 'type must be text or a number' }],
    })
  })
})

// `maybe` is a string or `null`: one type, so no union. `either` is a string, a number or
// `null`: `null` is taken around the union of the other two.
// `maybe` は文字列または `null` である。型が 1 つなので union にならない。`either` は文字列、
// 数値、または `null` である。`null` は、他の 2 つの union の外側で受理される。
describe('nullable: null among the types', () => {
  // No union: the string is asked, as it was before the change.
  // union ではない。変更前と同じく、文字列のスキーマが答える。
  it('a string or null refuses a number with the message', async () => {
    const res = await app.request('/nullable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'maybe', code: 'invalid_type', message: 'maybe must be text' }],
    })
  })

  it('a string, a number or null refuses a boolean with the message', async () => {
    const res = await app.request('/nullable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"either":true}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'either', code: 'invalid_union', message: 'either must be text or a number' },
      ],
    })
  })
})

// `shape` is an object or a string, `list` an array of numbers or a string, `flag` a boolean
// or a number. A value a branch reads and refuses is of none of the types either: the union
// cannot tell which branch was meant.
// `shape` はオブジェクトまたは文字列、`list` は数値の配列または文字列、`flag` は真偽値または
// 数値である。枝が読んだうえで拒否した値も、どの型でもない値である。どの枝が意図されたかを
// union は判別できない。
describe('kinds: an object, an array and a boolean among the types', () => {
  it('an object or a string refuses a number with the message', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"shape":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'shape', code: 'invalid_union', message: 'shape must be an object or text' },
      ],
    })
  })

  it('an object or a string refuses an object with a property that fails, with the message', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"shape":{"id":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'shape', code: 'invalid_union', message: 'shape must be an object or text' },
      ],
    })
  })

  it('an array or a string refuses a number with the message', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'list',
          code: 'invalid_union',
          message: 'list must be an array of numbers or text',
        },
      ],
    })
  })

  it('an array or a string refuses an array with an item that fails, with the message', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":["a"]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'list',
          code: 'invalid_union',
          message: 'list must be an array of numbers or text',
        },
      ],
    })
  })

  it('a boolean or a number refuses a string with the message', async () => {
    const res = await app.request('/kinds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"flag":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'flag', code: 'invalid_union', message: 'flag must be a boolean or a number' },
      ],
    })
  })
})

// The message is an arrow function. It is handed the issue of the union, and answers with
// its code.
// メッセージがアロー関数である。union の issue を受け取り、そのコードを使って答える。
describe('function: the message as a function', () => {
  it('a boolean has what the function answers', async () => {
    const res = await app.request('/function', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"value":true}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'value', code: 'invalid_union', message: 'value: invalid_union' }],
    })
  })
})
