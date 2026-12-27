// `x-normalize` is written for `NFC`, `NFD`, `NFKC` and `NFKD` alone (#754). Any other value
// was written as it was: `x-normalize: nfkc` became `.normalize('nfkc')`.
// `String.prototype.normalize` throws a `RangeError` for a form it does not know, so the
// route answered 500 for every request that held the field. Such a value is left out now,
// and the string is taken as it is sent.
//
// `x-normalize` は、`NFC`、`NFD`、`NFKC`、`NFKD` の場合にだけ書かれる(#754)。以前は、それ以外の
// 値もそのまま書かれていた。`x-normalize: nfkc` は `.normalize('nfkc')` になっていた。
// `String.prototype.normalize` は、知らない形式に `RangeError` を投げる。そのため、この
// フィールドを含むすべてのリクエストに、ルートは 500 を返していた。現在は、そのような値は
// 書かれず、文字列は送られたまま受理される。
//
// The strings / 文字列:
//   `é` is one code point (U+00E9) or two (`e` and U+0301). NFC composes, NFD decomposes.
//   `ｱ` (U+FF71) is the half-width form of `ア` (U+30A2), `ﬁ` (U+FB01) a ligature of `f` and
//   `i`, `１` (U+FF11) the full-width form of `1`, `²` (U+00B2) a superscript `2`. NFKC and
//   NFKD replace each with the characters it stands for.
//   `é` は 1 つのコードポイント(U+00E9)、または 2 つ(`e` と U+0301)で表せる。NFC は合成し、
//   NFD は分解する。`ｱ`(U+FF71)は `ア`(U+30A2)の半角形、`ﬁ`(U+FB01)は `f` と `i` の
//   合字、`１`(U+FF11)は `1` の全角形、`²`(U+00B2)は上付きの `2` である。NFKC と NFKD は、
//   それぞれを元の文字に置き換える。
//
// How to read a test / テストの読み方:
//   Every route answers 200 and what came out of validation when the generated schema
//   accepted the request, and 422 with `{ issues: [...] }`, the path, the code and the
//   message of every issue, when it did not.
//   すべてのルートは、生成されたスキーマがリクエストを受理した場合は 200 と検証を通過した後の
//   値を、受理しなかった場合は 422 と `{ issues: [...] }`(各 issue のパス、コード、メッセージ)
//   を返す。
//
// Routes / ルート:
//   /forms    the four forms / 4 つの形式
//   /unknown  values that are none of the four / 4 つの形式のどれでもない値
//   /beside   what stands beside a value that is none of the four
//             4 つの形式のどれでもない値の横にあるもの
//   /search   a query and a header / クエリとヘッダー
//
// This file holds the requests that are rejected. Each answers 422, and the test asserts the
// path, the code and the message of every issue.
// このファイルには、拒否されるリクエストをまとめている。いずれも 422 を返し、
// テストでは各 issue のパス、コード、メッセージを検証する。
//
// Contents / 目次:
//   - forms: the four forms
//   - unknown: values that are none of the four
//   - beside: what stands beside a value that is none of the four
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// Each property has one of the four forms.
// 各プロパティは、4 つの形式のいずれかを持つ。
describe('forms: the four forms', () => {
  it('a number is rejected', async () => {
    const res = await app.request('/forms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nfc":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'nfc',
          code: 'invalid_type',
          message: 'Invalid input: expected string, received number',
        },
      ],
    })
  })
})

// `lower` has `nfkc`, `misspelt` has `NFKX`, `flag` has `true`, `number` has `1` and `empty`
// has an empty string. None is a form, so each string is taken as it is sent.
// `lower` は `nfkc`、`misspelt` は `NFKX`、`flag` は `true`、`number` は `1`、`empty` は空文字列を
// 持つ。いずれも形式ではないので、文字列は送られたまま受理される。
describe('unknown: values that are none of the four', () => {
  it('a number is rejected', async () => {
    const res = await app.request('/unknown', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"lower":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'lower',
          code: 'invalid_type',
          message: 'Invalid input: expected string, received number',
        },
      ],
    })
  })
})

// `short`, `trimmed` and `email` have `nfkc` beside `minLength: 2`, `x-trim` and
// `format: email`. `code` has `NFKC` beside `format: uuid`: the form is read before the format.
// `short`、`trimmed`、`email` は、`minLength: 2`、`x-trim`、`format: email` の横に `nfkc` を持つ。
// `code` は `format: uuid` の横に `NFKC` を持つ。形式は、フォーマットより先に適用される。
describe('beside: what stands beside a value that is none of the four', () => {
  it('a string below the minimum length is rejected', async () => {
    const res = await app.request('/beside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":"a"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [
        {
          path: 'short',
          code: 'too_small',
          message: 'Too small: expected string to have >=2 characters',
        },
      ],
    })
  })

  it('a string that is no email address is rejected', async () => {
    const res = await app.request('/beside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"email":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'email', code: 'invalid_format', message: 'Invalid email address' }],
    })
  })

  it('a string that is no UUID is rejected', async () => {
    const res = await app.request('/beside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({
      issues: [{ path: 'code', code: 'invalid_format', message: 'Invalid UUID' }],
    })
  })
})
