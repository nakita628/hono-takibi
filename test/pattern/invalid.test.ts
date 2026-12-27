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
// This file holds the requests that are rejected. Each answers 422, and the test asserts the
// path of every issue.
// このファイルには、拒否されるリクエストをまとめている。いずれも 422 を返し、
// テストでは各 issue のパスを検証する。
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
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// The pattern of a typed string is the control: it was read as a literal before #748.
// `type: string` のパターンは対照である。#748 より前から、リテラルとして読まれていた。
describe('typed: a pattern on type: string', () => {
  it('code rejects another word', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"abd"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['code'] })
  })

  it('code rejects a longer word', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"abcd"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['code'] })
  })

  // Without the flag `u` the pattern matches the text `p{L}` itself, which is not letters alone.
  // フラグ `u` がなければ、パターンは `p{L}` という文字列そのものに一致する。これは文字だけの
  // 並びではない。
  it('name rejects the text of the escape itself', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"p{L}"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['name'] })
  })

  it('name rejects a digit', async () => {
    const res = await app.request('/typed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"a1"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['name'] })
  })
})

// Beside `anyOf` the pattern is checked on the raw value, and only when it is a string.
// `anyOf` の横では、パターンは生の値に対して、文字列の場合にだけ検証される。
describe('beside-union: a pattern beside anyOf', () => {
  it('code rejects another word', async () => {
    const res = await app.request('/beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['code'] })
  })

  // A number is neither a string nor null: the union rejects it, not the pattern.
  // number は文字列でも null でもない。拒否するのはパターンではなく、ユニオンである。
  it('code rejects a number', async () => {
    const res = await app.request('/beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['code'] })
  })

  it('name rejects the text of the escape itself', async () => {
    const res = await app.request('/beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"p{L}"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['name'] })
  })
})

// A schema that names no type takes any value. A pattern constrains the strings among them.
// 型を指定しないスキーマは、どの値も受理する。パターンが制約するのは、そのうちの文字列である。
describe('untyped: a pattern on a schema that names no type', () => {
  it('code rejects another word', async () => {
    const res = await app.request('/untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['code'] })
  })

  it('name rejects the text of the escape itself', async () => {
    const res = await app.request('/untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name":"p{L}"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['name'] })
  })
})

// Every key of the object has to match the pattern. The issue is under the key.
// オブジェクトのすべてのキーが、パターンに一致しなければならない。issue はそのキーの下に付く。
describe('property-names: propertyNames on type: object', () => {
  it('headers rejects a key the pattern does not match', async () => {
    const res = await app.request('/property-names', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"trace":"1"}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['headers.trace'] })
  })

  it('words rejects a key that is the text of the escape itself', async () => {
    const res = await app.request('/property-names', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"words":{"p{L}":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['words.p{L}'] })
  })
})

// The same keyword on a schema that names no type. The issue is on the value.
// 型を指定しないスキーマに同じキーワードを書いた場合。issue は値に付く。
describe('property-names-untyped: propertyNames on a schema that names no type', () => {
  it('headers rejects a key the pattern does not match', async () => {
    const res = await app.request('/property-names-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"trace":"1"}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['headers'] })
  })

  it('words rejects a key that is the text of the escape itself', async () => {
    const res = await app.request('/property-names-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"words":{"p{L}":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['words'] })
  })
})

// A key the pattern matches holds a value of the schema beside the pattern.
// パターンに一致するキーの値は、そのパターンのスキーマに従う。
describe('pattern-properties: patternProperties on type: object', () => {
  it('headers rejects a number under a key in upper case', async () => {
    const res = await app.request('/pattern-properties', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"X-Trace":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['headers.X-Trace'] })
  })

  it('headers rejects a number under a key in lower case', async () => {
    const res = await app.request('/pattern-properties', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"x-trace":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['headers.x-trace'] })
  })

  it('words rejects a string under a key of letters', async () => {
    const res = await app.request('/pattern-properties', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"words":{"名前":"x"}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['words.名前'] })
  })
})

// The same keyword on a schema that names no type. The issue is on the value.
// 型を指定しないスキーマに同じキーワードを書いた場合。issue は値に付く。
describe('pattern-properties-untyped: patternProperties on a schema that names no type', () => {
  it('headers rejects a number under a key in upper case', async () => {
    const res = await app.request('/pattern-properties-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"headers":{"X-Trace":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['headers'] })
  })

  it('words rejects a string under a key of letters', async () => {
    const res = await app.request('/pattern-properties-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"words":{"名前":"x"}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['words'] })
  })
})

// A key is allowed when the schema declares it or a pattern matches it. A key that is not
// is reported on the object, and a value that fails its schema under its key.
// キーは、スキーマが宣言しているか、パターンに一致する場合に許可される。許可されない
// キーはオブジェクトに対して報告され、スキーマに合わない値はそのキーの下に報告される。
describe('closed: patternProperties beside additionalProperties: false', () => {
  it('rejects a key nothing declares', async () => {
    const res = await app.request('/closed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"other":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: [''] })
  })

  it('rejects a number under a key the first pattern matches', async () => {
    const res = await app.request('/closed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"X-Trace":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['X-Trace'] })
  })

  it('rejects a string under a key the second pattern matches', async () => {
    const res = await app.request('/closed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"名前":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['名前'] })
  })

  // Three letters do not match `^\p{L}{2}$`, so nothing declares the key.
  // 3文字は `^\p{L}{2}$` に一致しないので、このキーを宣言するものはない。
  it('rejects a key of three letters', async () => {
    const res = await app.request('/closed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"名前前":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: [''] })
  })
})

// `additionalProperties` holds the keys that are neither declared nor matched by a pattern.
// `additionalProperties` は、宣言されておらず、パターンにも一致しないキーに適用される。
describe('rest: patternProperties beside a schema-valued additionalProperties', () => {
  it('rejects a number under a key the pattern matches', async () => {
    const res = await app.request('/rest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"X-Trace":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['X-Trace'] })
  })

  it('rejects a string under a key nothing else declares', async () => {
    const res = await app.request('/rest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"flag":"no"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['flag'] })
  })
})

// The checks are written by hand on the raw value. The issue is on the value.
// 検証は生の値に対して手書きされる。issue は値に付く。
describe('closed-untyped: the same as /closed, on a schema that names no type', () => {
  it('extra rejects a key nothing declares', async () => {
    const res = await app.request('/closed-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"extra":{"other":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['extra'] })
  })

  it('extra rejects a number under a key the pattern matches', async () => {
    const res = await app.request('/closed-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"extra":{"X-Trace":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['extra'] })
  })

  it('extra rejects an empty string, which minLength does not allow', async () => {
    const res = await app.request('/closed-untyped', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"extra":""}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['extra'] })
  })
})

// Beside `anyOf` the keys are checked on the raw value, before a branch strips any of them.
// `anyOf` の横では、分岐がキーを取り除く前に、生の値に対してキーが検証される。
describe('closed-beside-union: the same as /closed, beside anyOf', () => {
  it('rejects a key nothing declares', async () => {
    const res = await app.request('/closed-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"other":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['other'] })
  })

  it('rejects a number under a key the pattern matches', async () => {
    const res = await app.request('/closed-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"X-Trace":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: [''] })
  })

  // The pattern allows the key, in upper case too. `required` asks for `x-trace` as it is
  // spelled, so no branch of `anyOf` matches.
  // パターンは、大文字のキーも許可する。`required` は `x-trace` という綴りそのものを
  // 要求するので、`anyOf` のどの分岐にも一致しない。
  it('rejects an object that has neither required key', async () => {
    const res = await app.request('/closed-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"X-Trace":"t"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: [''] })
  })
})

// The keys the pattern matches are skipped where `additionalProperties` is applied.
// パターンに一致するキーは、`additionalProperties` を適用する際に対象から外れる。
describe('rest-beside-union: the same as /rest, beside anyOf', () => {
  it('rejects a string under a key nothing else declares', async () => {
    const res = await app.request('/rest-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"flag":"no"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['flag'] })
  })

  it('rejects a number under a key the pattern matches', async () => {
    const res = await app.request('/rest-beside-union', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"X-Trace":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: [''] })
  })
})

// A key a pattern matches is evaluated. A key nothing evaluates is rejected.
// パターンに一致するキーは評価済みである。何にも評価されないキーは拒否される。
describe('unevaluated: patternProperties beside unevaluatedProperties: false', () => {
  it('rejects a key nothing evaluates', async () => {
    const res = await app.request('/unevaluated', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":1,"other":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['other'] })
  })

  it('rejects a number under a key the pattern matches', async () => {
    const res = await app.request('/unevaluated', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"X-Trace":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['X-Trace'] })
  })
})

// The member evaluates every key, and still holds a key its pattern matches to a string.
// このメンバーはすべてのキーを評価するが、パターンに一致するキーの値は文字列でなければならない。
describe('unevaluated-rest: additionalProperties: true in an allOf member', () => {
  it('rejects a number under a key the pattern matches', async () => {
    const res = await app.request('/unevaluated-rest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"X-Trace":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['X-Trace'] })
  })
})
