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
// This file holds the requests that are rejected. Each answers 422, and the test asserts the
// path, the code and the message of every issue.
// このファイルには、拒否されるリクエストをまとめている。いずれも 422 を返し、
// テストでは各 issue のパス、コード、メッセージを検証する。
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
  it('an id that is no string has the message', async () => {
    const res = await app.request('/meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"meta":{"id":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'meta.id', code: 'invalid_type', message: 'meta.id must be a string' }],
    })
  })

  // A value that is no object is not a property that fails: the object answers for it.
  // オブジェクトでない値は、失敗したプロパティではない。オブジェクト自身が答える。
  it('a meta that is a string has the message of Zod', async () => {
    const res = await app.request('/meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"meta":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'meta',
          code: 'invalid_type',
          message: 'Invalid input: expected object, received string',
        },
      ],
    })
  })

  it('a meta that is null has the message of Zod', async () => {
    const res = await app.request('/meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"meta":null}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'meta',
          code: 'invalid_type',
          message: 'Invalid input: expected object, received null',
        },
      ],
    })
  })

  it('a meta that is an array has the message of Zod', async () => {
    const res = await app.request('/meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"meta":[]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'meta',
          code: 'invalid_type',
          message: 'Invalid input: expected object, received array',
        },
      ],
    })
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
  it('a body that is no object has x-error-message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '"x"',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: '', code: 'invalid_type', message: 'profile must be an object' }],
    })
  })

  // A key that is absent fails `required`, not `properties`.
  // 存在しないキーは `properties` ではなく `required` に違反する。
  it('a body without the required key has x-required-message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'name', code: 'invalid_type', message: 'name is required' }],
    })
  })

  it('a name that is too short has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"a"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'name', code: 'too_small', message: 'profile has an invalid property' }],
    })
  })

  it('a name that is no string has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'name', code: 'invalid_type', message: 'profile has an invalid property' }],
    })
  })

  it('an age that is no number has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","age":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'age', code: 'invalid_type', message: 'profile has an invalid property' }],
    })
  })

  it('an age below the minimum has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","age":-1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'age', code: 'too_small', message: 'profile has an invalid property' }],
    })
  })

  // The message stands for every failure of a property, so it replaces the message
  // `email` has of its own.
  // このメッセージは、プロパティのすべての失敗を表す。そのため、`email` 自身のメッセージを
  // 置き換える。
  it('an email that is no email address has the message, not its own', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","email":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'email', code: 'invalid_format', message: 'profile has an invalid property' },
      ],
    })
  })

  it('tags that are no array have the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","tags":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'tags', code: 'invalid_type', message: 'profile has an invalid property' }],
    })
  })

  // An issue below a property is an issue of the property, at whatever depth.
  // プロパティの下の issue は、深さを問わず、そのプロパティの issue である。
  it('a tag that is too short has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","tags":["ok","x"]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'tags.1', code: 'too_small', message: 'profile has an invalid property' }],
    })
  })

  it('a tag that is no string has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","tags":["ok",1]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'tags.1', code: 'invalid_type', message: 'profile has an invalid property' },
      ],
    })
  })

  it('an address that is no object has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","address":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'address', code: 'invalid_type', message: 'profile has an invalid property' },
      ],
    })
  })

  // A key that is absent inside a property makes the value of the property invalid.
  // プロパティの内側でキーが存在しない場合は、そのプロパティの値が不正である。
  it('an address without a zip has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","address":{}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'address.zip', code: 'invalid_type', message: 'profile has an invalid property' },
      ],
    })
  })

  it('a zip that does not match the pattern has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","address":{"zip":"1234"}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'address.zip', code: 'invalid_format', message: 'profile has an invalid property' },
      ],
    })
  })

  it('every property that fails has the message', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"a","age":"x","tags":["x"]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'name', code: 'too_small', message: 'profile has an invalid property' },
        { path: 'age', code: 'invalid_type', message: 'profile has an invalid property' },
        { path: 'tags.0', code: 'too_small', message: 'profile has an invalid property' },
      ],
    })
  })

  // `score` is read by `additionalProperties`, not by `properties`.
  // `score` を読むのは `properties` ではなく `additionalProperties` である。
  it('a key the object does not declare keeps the message of Zod', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"ab","score":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'score',
          code: 'invalid_type',
          message: 'Invalid input: expected number, received string',
        },
      ],
    })
  })

  it('a property that fails has the message beside a key the object does not declare', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"a","score":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'name', code: 'too_small', message: 'profile has an invalid property' },
        {
          path: 'score',
          code: 'invalid_type',
          message: 'Invalid input: expected number, received string',
        },
      ],
    })
  })

  it('a property that fails has the message beside a key that is absent', async () => {
    const res = await app.request('/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"age":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'name', code: 'invalid_type', message: 'name is required' },
        { path: 'age', code: 'invalid_type', message: 'profile has an invalid property' },
      ],
    })
  })
})

// `additionalProperties: false` beside `x-additionalProperties-message`: a key the object
// does not declare is not a property that fails.
// `additionalProperties: false` と `x-additionalProperties-message` を併記している。オブジェクトが
// 宣言していないキーは、失敗したプロパティではない。
describe('strict: no other key', () => {
  it('an id that is no string has the message', async () => {
    const res = await app.request('/strict', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'id', code: 'invalid_type', message: 'id must be a string' }],
    })
  })

  it('another key has x-additionalProperties-message', async () => {
    const res = await app.request('/strict', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":"a","other":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: '', code: 'unrecognized_keys', message: 'no other key is allowed' }],
    })
  })

  it('each of the two has its own message', async () => {
    const res = await app.request('/strict', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"other":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'id', code: 'invalid_type', message: 'id must be a string' },
        { path: '', code: 'unrecognized_keys', message: 'no other key is allowed' },
      ],
    })
  })

  it('a body that is no object has the message of Zod', async () => {
    const res = await app.request('/strict', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '"x"',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: '',
          code: 'invalid_type',
          message: 'Invalid input: expected object, received string',
        },
      ],
    })
  })
})

// `patternProperties` and `minProperties` are checked after the properties, and have messages
// of their own. Every key that starts with `co` holds three characters or more, and `code` is
// such a key.
// `patternProperties` と `minProperties` は、プロパティの後に検証され、それぞれのメッセージを
// 持つ。`co` で始まるキーは 3 文字以上の値を持ち、`code` はそのキーにあたる。
describe('later: keywords checked after the properties', () => {
  it('a code that is no string has the message', async () => {
    const res = await app.request('/later', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":1,"note":"n"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'code', code: 'invalid_type', message: 'code and note are strings' }],
    })
  })

  // `code` is a string, so `properties` holds. What fails is `patternProperties`, whose
  // issue is at the same key.
  // `code` は文字列なので、`properties` は成り立つ。失敗するのは `patternProperties` であり、
  // その issue は同じキーに付く。
  it('a code that patternProperties refuses has x-patternProperties-message', async () => {
    const res = await app.request('/later', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"ab","note":"n"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'code',
          code: 'custom',
          message: 'a key that starts with co holds three characters or more',
        },
      ],
    })
  })

  it('another key that patternProperties refuses has x-patternProperties-message', async () => {
    const res = await app.request('/later', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"note":"n","cost":"ab"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'cost',
          code: 'custom',
          message: 'a key that starts with co holds three characters or more',
        },
      ],
    })
  })

  it('a single key has x-minProperties-message', async () => {
    const res = await app.request('/later', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"abc"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: '', code: 'custom', message: 'two keys or more' }],
    })
  })
})

// The message is an arrow function. It is handed the issue, and answers with its code.
// メッセージがアロー関数である。issue を受け取り、そのコードを使って答える。
describe('point: the message as a function', () => {
  it('an x that is no number has what the function answers', async () => {
    const res = await app.request('/point', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"x":"a","y":2}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'x', code: 'invalid_type', message: 'point: invalid_type' }],
    })
  })

  it('the function is asked about every issue', async () => {
    const res = await app.request('/point', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"x":"a","y":"b"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'x', code: 'invalid_type', message: 'point: invalid_type' },
        { path: 'y', code: 'invalid_type', message: 'point: invalid_type' },
      ],
    })
  })

  // Neither key has `x-required-message`, so a key that is absent has the message of Zod.
  // どちらのキーも `x-required-message` を持たないので、存在しないキーには Zod のメッセージが出る。
  it('a key that is absent has the message of Zod', async () => {
    const res = await app.request('/point', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"x":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'y',
          code: 'invalid_type',
          message: 'Invalid input: expected number, received undefined',
        },
      ],
    })
  })
})

// `properties` beside no `type` is generated as the same object.
// `type` のない `properties` は、同じオブジェクトとして生成される。
describe('typeless: properties and no type', () => {
  it('an id that is no string has the message', async () => {
    const res = await app.request('/typeless', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'id', code: 'invalid_type', message: 'id must be a string' }],
    })
  })
})

// `inner` has the message, and so has the object around it. An issue below `inner` is an
// issue of a property of the outer object, whose message is the one reported.
// `inner` はメッセージを持ち、それを囲むオブジェクトもメッセージを持つ。`inner` の下の issue は、
// 外側のオブジェクトのプロパティの issue であり、外側のメッセージが報告される。
describe('nested: an object that has the message inside another', () => {
  it('an issue below inner has the outer message', async () => {
    const res = await app.request('/nested', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"inner":{"id":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        { path: 'inner.id', code: 'invalid_type', message: 'outer has an invalid property' },
      ],
    })
  })

  it('an inner that is no object has the outer message', async () => {
    const res = await app.request('/nested', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"inner":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'inner', code: 'invalid_type', message: 'outer has an invalid property' }],
    })
  })

  it('a count that is no number has the outer message', async () => {
    const res = await app.request('/nested', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'count', code: 'invalid_type', message: 'outer has an invalid property' }],
    })
  })
})

// A `oneOf` with a `discriminator`. The circle has the message and the square has none. The
// branch is still an object the union tells by its `kind`.
// `discriminator` を持つ `oneOf` である。円はメッセージを持ち、正方形は持たない。枝は、共用体が
// `kind` で見分けるオブジェクトのままである。
describe('shape: a branch of a discriminated union', () => {
  it('a radius that is not positive has the message', async () => {
    const res = await app.request('/shape', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kind":"circle","radius":0}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'radius', code: 'too_small', message: 'a circle has a positive radius' }],
    })
  })

  it('a radius that is no number has the message', async () => {
    const res = await app.request('/shape', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kind":"circle","radius":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'radius', code: 'invalid_type', message: 'a circle has a positive radius' }],
    })
  })

  it('a circle without a radius has the message of Zod', async () => {
    const res = await app.request('/shape', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kind":"circle"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'radius',
          code: 'invalid_type',
          message: 'Invalid input: expected number, received undefined',
        },
      ],
    })
  })

  it('a side that is no number has the message of Zod', async () => {
    const res = await app.request('/shape', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kind":"square","side":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'side',
          code: 'invalid_type',
          message: 'Invalid input: expected number, received string',
        },
      ],
    })
  })
})
