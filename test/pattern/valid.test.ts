// A `pattern` is written into the generated code as a regex literal, wherever the document
// puts it: on a string, beside a combinator, on a schema that names no type, in
// `propertyNames`, or as a key of `patternProperties`. The literal reads what `new RegExp()`
// does not: a leading inline flag `(?i)` becomes the flag `i`, and `\p{L}` gets the flag `u`
// that gives it its meaning.
//
// Only a pattern on `type: string` used to be read this way (#748). Everywhere else the
// pattern was handed to `new RegExp()` as the document spells it: `(?i)` threw while the body
// was validated, so the route answered 500 for every body, and `\p{L}` matched the text
// `p{L}`, not a letter.
//
// `pattern` は、ドキュメントのどこに書かれていても、正規表現リテラルとして生成コードに
// 書き出される。文字列、コンビネータの横、型を指定しないスキーマ、`propertyNames`、
// `patternProperties` のキーのいずれでも同じである。リテラルは、`new RegExp()` が読めない
// ものを読む。先頭のインラインフラグ `(?i)` はフラグ `i` になり、`\p{L}` には、その意味を
// 与えるフラグ `u` が付く。
//
// 以前は、`type: string` のパターンだけがこのように読まれていた(#748)。それ以外の場所では、
// パターンはドキュメントに書かれたまま `new RegExp()` に渡されていた。`(?i)` はボディの
// 検証中に例外を投げ、ルートはどのボディにも 500 を返していた。`\p{L}` は文字ではなく、
// `p{L}` という文字の並びに一致していた。
//
// How to read a test / テストの読み方:
//   Every route answers 200 with `{ ok: true }` when the generated schema accepted the body,
//   and 422 with `{ issues: [...] }`, the path of every issue, when it did not. The host
//   catches no error, so a pattern that throws answers 500 and fails the test.
//   すべてのルートは、生成されたスキーマがボディを受理した場合は 200 と `{ ok: true }` を、
//   受理しなかった場合は 422 と `{ issues: [...] }`(各 issue のパス)を返す。ホストは
//   エラーを捕捉しないので、例外を投げるパターンは 500 を返し、テストは失敗する。
//
// Routes / ルート:
//   /typed                       a pattern on `type: string` / `type: string` のパターン
//   /beside-union                a pattern beside `anyOf` / `anyOf` の横のパターン
//   /untyped                     a pattern on a schema that names no type / 型を指定しないスキーマのパターン
//   /property-names              `propertyNames` on `type: object` / `type: object` の `propertyNames`
//   /property-names-untyped      the same, on a schema that names no type / 同じものを、型を指定しないスキーマで
//   /pattern-properties          `patternProperties` on `type: object` / `type: object` の `patternProperties`
//   /pattern-properties-untyped  the same, on a schema that names no type / 同じものを、型を指定しないスキーマで
//   /closed                      beside `additionalProperties: false` / `additionalProperties: false` の横
//   /rest                        beside a schema-valued `additionalProperties` / スキーマを値に持つ `additionalProperties` の横
//   /closed-untyped              `/closed` on a schema that names no type / `/closed` を、型を指定しないスキーマで
//   /closed-beside-union         `/closed` beside `anyOf` / `/closed` を、`anyOf` の横で
//   /rest-beside-union           `/rest` beside `anyOf` / `/rest` を、`anyOf` の横で
//   /unevaluated                 beside `unevaluatedProperties: false` / `unevaluatedProperties: false` の横
//   /unevaluated-rest            the same, with `additionalProperties: true` in an `allOf` member / 同じものを、`allOf` のメンバーの `additionalProperties: true` と
//   /unreadable                  a pattern JavaScript cannot read / JavaScript が読めないパターン
//
// This file holds the requests that are accepted. Each answers 200 with `{ ok: true }`.
// このファイルには、受理されるリクエストをまとめている。いずれも 200 と `{ ok: true }` を返す。
//
// Contents / 目次:
//   - typed: a pattern on type: string
//   - beside-union: a pattern beside anyOf
//   - untyped: a pattern on a schema that names no type
//   - property-names: propertyNames on type: object
//   - property-names-untyped: propertyNames on a schema that names no type
//   - pattern-properties: patternProperties on type: object
//   - pattern-properties-untyped: patternProperties on a schema that names no type
//   - closed: patternProperties beside additionalProperties: false
//   - rest: patternProperties beside a schema-valued additionalProperties
//   - closed-untyped: the same as /closed, on a schema that names no type
//   - closed-beside-union: the same as /closed, beside anyOf
//   - rest-beside-union: the same as /rest, beside anyOf
//   - unevaluated: patternProperties beside unevaluatedProperties: false
//   - unevaluated-rest: additionalProperties: true in an allOf member
//   - unreadable: a pattern JavaScript cannot read
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// The pattern of a typed string is the control: it was read as a literal before #748.
// `type: string` のパターンは対照である。#748 より前から、リテラルとして読まれていた。
describe('typed: a pattern on type: string', () => {
  it('code accepts upper case, which the inline flag allows', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"ABC"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('code accepts lower case', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"abc"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('name accepts letters of any script', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"名前"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('name accepts ASCII letters', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"name"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // An empty pattern matches every string. As a literal it is `/(?:)/`: `//` would start a
  // comment, and the file would not parse.
  // 空のパターンは、すべての文字列に一致する。リテラルでは `/(?:)/` と書く。`//` と書くと
  // コメントの開始になり、ファイルがパースできなくなる。
  it('any accepts an empty string', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"any":""}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('any accepts any string', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"any":"anything"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// Beside `anyOf` the pattern is checked on the raw value, and only when it is a string.
// `anyOf` の横では、パターンは生の値に対して、文字列の場合にだけ検証される。
describe('beside-union: a pattern beside anyOf', () => {
  it('code accepts upper case, which the inline flag allows', async () => {
    const res = await app.request('/beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"ABC"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // null is not a string: the pattern does not apply, and the union takes it.
  // null は文字列ではない。パターンは適用されず、ユニオンが受理する。
  it('code accepts null', async () => {
    const res = await app.request('/beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('name accepts letters of any script', async () => {
    const res = await app.request('/beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"名前"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('name accepts null', async () => {
    const res = await app.request('/beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A schema that names no type takes any value. A pattern constrains the strings among them.
// 型を指定しないスキーマは、どの値も受理する。パターンが制約するのは、そのうちの文字列である。
describe('untyped: a pattern on a schema that names no type', () => {
  it('code accepts upper case, which the inline flag allows', async () => {
    const res = await app.request('/untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"ABC"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('code accepts a number, which a pattern does not constrain', async () => {
    const res = await app.request('/untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('name accepts letters of any script', async () => {
    const res = await app.request('/untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"名前"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// Every key of the object has to match the pattern.
// オブジェクトのすべてのキーが、パターンに一致しなければならない。
describe('property-names: propertyNames on type: object', () => {
  it('headers accepts a key in upper case, which the inline flag allows', async () => {
    const res = await app.request('/property-names', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"X-Trace":"1"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('headers accepts a key in lower case', async () => {
    const res = await app.request('/property-names', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"x-trace":"1"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('headers accepts an object with no key', async () => {
    const res = await app.request('/property-names', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('words accepts keys of letters of any script', async () => {
    const res = await app.request('/property-names', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"words":{"name":1,"名前":1}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// The same keyword on a schema that names no type: it constrains the objects among the values.
// 型を指定しないスキーマに同じキーワードを書いた場合。値のうち、オブジェクトだけを制約する。
describe('property-names-untyped: propertyNames on a schema that names no type', () => {
  it('headers accepts a key in upper case, which the inline flag allows', async () => {
    const res = await app.request('/property-names-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"X-Trace":"1"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('headers accepts a string, which propertyNames does not constrain', async () => {
    const res = await app.request('/property-names-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":"text"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('words accepts keys of letters of any script', async () => {
    const res = await app.request('/property-names-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"words":{"name":1,"名前":1}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A key the pattern matches holds a value of the schema beside the pattern. Any other key is free.
// パターンに一致するキーの値は、そのパターンのスキーマに従う。それ以外のキーは自由である。
describe('pattern-properties: patternProperties on type: object', () => {
  it('headers accepts a string under a key in upper case, and any value under another key', async () => {
    const res = await app.request('/pattern-properties', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"X-Trace":"1","other":1}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('words accepts integers under keys of letters, and any value under another key', async () => {
    const res = await app.request('/pattern-properties', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"words":{"name":1,"名前":2,"a1":"free"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Without the flag `u` the pattern would match the key `p{L}` itself and ask for an integer.
  // フラグ `u` がなければ、パターンは `p{L}` というキーそのものに一致し、整数を要求する。
  it('words accepts any value under a key that is not letters alone', async () => {
    const res = await app.request('/pattern-properties', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"words":{"p{L}":"x"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// The same keyword on a schema that names no type.
// 型を指定しないスキーマに同じキーワードを書いた場合。
describe('pattern-properties-untyped: patternProperties on a schema that names no type', () => {
  it('headers accepts a string under a key in upper case, and any value under another key', async () => {
    const res = await app.request('/pattern-properties-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"X-Trace":"1","other":1}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('headers accepts a string, which patternProperties does not constrain', async () => {
    const res = await app.request('/pattern-properties-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":"text"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('words accepts integers under keys of letters, and any value under another key', async () => {
    const res = await app.request('/pattern-properties-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"words":{"name":1,"名前":2,"a1":"free"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A key is allowed when the schema declares it or a pattern matches it.
// キーは、スキーマが宣言しているか、パターンに一致する場合に許可される。
describe('closed: patternProperties beside additionalProperties: false', () => {
  it('accepts the declared key and a key each pattern matches', async () => {
    const res = await app.request('/closed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"X-Trace":"t","名前":2}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts a key in lower case', async () => {
    const res = await app.request('/closed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"x-trace":"t"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts an object with no key', async () => {
    const res = await app.request('/closed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// `additionalProperties` holds the keys that are neither declared nor matched by a pattern.
// `additionalProperties` は、宣言されておらず、パターンにも一致しないキーに適用される。
describe('rest: patternProperties beside a schema-valued additionalProperties', () => {
  it('accepts a boolean under a key nothing else declares', async () => {
    const res = await app.request('/rest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"X-Trace":"t","flag":true}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // `x-flag` matches the pattern, so it is a string, and `additionalProperties` does not see it.
  // `x-flag` はパターンに一致するので文字列であり、`additionalProperties` の対象にならない。
  it('accepts a string under a key the pattern matches', async () => {
    const res = await app.request('/rest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"x-flag":"text"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// The checks are written by hand on the raw value, and apply when it is an object.
// 検証は生の値に対して手書きされ、値がオブジェクトの場合に適用される。
describe('closed-untyped: the same as /closed, on a schema that names no type', () => {
  it('extra accepts a key in upper case, which the inline flag allows', async () => {
    const res = await app.request('/closed-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"extra":{"X-Trace":"t"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('extra accepts a key in lower case', async () => {
    const res = await app.request('/closed-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"extra":{"x-trace":"t"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('extra accepts an object with no key', async () => {
    const res = await app.request('/closed-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"extra":{}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('extra accepts a string, which the object keywords do not constrain', async () => {
    const res = await app.request('/closed-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"extra":"text"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// Beside `anyOf` the keys are checked on the raw value, before a branch strips any of them.
// `anyOf` の横では、分岐がキーを取り除く前に、生の値に対してキーが検証される。
describe('closed-beside-union: the same as /closed, beside anyOf', () => {
  it('accepts the declared key', async () => {
    const res = await app.request('/closed-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts a key the pattern matches', async () => {
    const res = await app.request('/closed-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"x-trace":"t"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts the declared key beside a key in upper case', async () => {
    const res = await app.request('/closed-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"X-Trace":"t"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// The keys the pattern matches are skipped where `additionalProperties` is applied.
// パターンに一致するキーは、`additionalProperties` を適用する際に対象から外れる。
describe('rest-beside-union: the same as /rest, beside anyOf', () => {
  it('accepts a boolean under a key nothing else declares', async () => {
    const res = await app.request('/rest-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"X-Trace":"t","flag":true}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts a key the pattern matches', async () => {
    const res = await app.request('/rest-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"x-trace":"t"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts a string under a key in upper case that the pattern matches', async () => {
    const res = await app.request('/rest-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"X-Flag":"text"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A key a pattern matches is evaluated, so `unevaluatedProperties` does not reject it.
// パターンに一致するキーは評価済みであり、`unevaluatedProperties` に拒否されない。
describe('unevaluated: patternProperties beside unevaluatedProperties: false', () => {
  it('accepts the declared key and a key in upper case', async () => {
    const res = await app.request('/unevaluated', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"X-Trace":"t"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts a key in lower case', async () => {
    const res = await app.request('/unevaluated', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"x-trace":"t"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts an object with no key', async () => {
    const res = await app.request('/unevaluated', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// The member evaluates every key: the ones its pattern matches, and the rest by
// `additionalProperties: true`.
// このメンバーはすべてのキーを評価する。パターンに一致するキーはパターンが、
// 残りは `additionalProperties: true` が評価する。
describe('unevaluated-rest: additionalProperties: true in an allOf member', () => {
  it('accepts a key the pattern matches and a key it does not', async () => {
    const res = await app.request('/unevaluated-rest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"X-Trace":"t","other":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts a key the pattern does not match', async () => {
    const res = await app.request('/unevaluated-rest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"other":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts an object with no key', async () => {
    const res = await app.request('/unevaluated-rest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// `(?x)` asks for a mode JavaScript does not have, so no literal says what the pattern says.
// Such a pattern is not written into the code: nothing is checked, in every place, and the
// request is answered. Written as it is, it would throw on every request.
// `(?x)` は JavaScript にないモードを要求するので、同じ意味のリテラルを書けない。
// このようなパターンは、コードに書き出されない。どの場所でも何も検証されず、リクエストには
// 応答が返る。そのまま書き出すと、すべてのリクエストで例外を投げることになる。
describe('unreadable: a pattern JavaScript cannot read', () => {
  it('accepts any string where the pattern is on a string', async () => {
    const res = await app.request('/unreadable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"typed":"anything","besideUnion":"anything","untyped":"anything"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts what is not a string', async () => {
    const res = await app.request('/unreadable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"besideUnion":null,"untyped":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts any key where the pattern is in propertyNames', async () => {
    const res = await app.request('/unreadable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"names":{"anything":1},"namesUntyped":{"anything":1}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('accepts any value where the pattern is a key of patternProperties', async () => {
    const res = await app.request('/unreadable', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"values":{"a b":1,"ab":1},"valuesUntyped":{"a b":1,"ab":1}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})
