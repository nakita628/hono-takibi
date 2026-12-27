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
// This file holds the requests that are accepted. Each answers 200.
// このファイルには、受理されるリクエストをまとめている。いずれも 200 を返す。
//
// Contents / 目次:
//   - forms: the four forms
//   - unknown: values that are none of the four
//   - beside: what stands beside a value that is none of the four
//   - search: a query and a header
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// Each property has one of the four forms.
// 各プロパティは、4 つの形式のいずれかを持つ。
describe('forms: the four forms', () => {
  it('NFC composes e and a combining accent', async () => {
    const res = await app.request('/forms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nfc":"e\\u0301"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ nfc: '\u00E9' })
  })

  it('NFD decomposes an accented e', async () => {
    const res = await app.request('/forms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nfd":"\\u00E9"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ nfd: 'e\u0301' })
  })

  it('NFKC reads a half-width katakana as the full-width one', async () => {
    const res = await app.request('/forms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nfkc":"\\uFF71"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ nfkc: '\u30A2' })
  })

  it('NFKD reads a ligature as its letters', async () => {
    const res = await app.request('/forms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nfkd":"\\uFB01"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ nfkd: 'fi' })
  })

  it('a string that is in the form already is taken as it is', async () => {
    const res = await app.request('/forms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nfc":"abc","nfd":"abc","nfkc":"abc","nfkd":"abc"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ nfc: 'abc', nfd: 'abc', nfkc: 'abc', nfkd: 'abc' })
  })
})

// `lower` has `nfkc`, `misspelt` has `NFKX`, `flag` has `true`, `number` has `1` and `empty`
// has an empty string. None is a form, so each string is taken as it is sent.
// `lower` は `nfkc`、`misspelt` は `NFKX`、`flag` は `true`、`number` は `1`、`empty` は空文字列を
// 持つ。いずれも形式ではないので、文字列は送られたまま受理される。
describe('unknown: values that are none of the four', () => {
  it('nfkc in lower case leaves the string as it is sent', async () => {
    const res = await app.request('/unknown', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"lower":"e\\u0301"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ lower: 'e\u0301' })
  })

  it('a form that does not exist leaves the string as it is sent', async () => {
    const res = await app.request('/unknown', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"misspelt":"\\uFF71"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ misspelt: '\uFF71' })
  })

  it('true leaves the string as it is sent', async () => {
    const res = await app.request('/unknown', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"flag":"\\uFB01"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ flag: '\uFB01' })
  })

  it('a number leaves the string as it is sent', async () => {
    const res = await app.request('/unknown', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"number":"\\u00E9"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ number: '\u00E9' })
  })

  it('an empty string leaves the string as it is sent', async () => {
    const res = await app.request('/unknown', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"empty":"e\\u0301"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ empty: 'e\u0301' })
  })
})

// `short`, `trimmed` and `email` have `nfkc` beside `minLength: 2`, `x-trim` and
// `format: email`. `code` has `NFKC` beside `format: uuid`: the form is read before the format.
// `short`、`trimmed`、`email` は、`minLength: 2`、`x-trim`、`format: email` の横に `nfkc` を持つ。
// `code` は `format: uuid` の横に `NFKC` を持つ。形式は、フォーマットより先に適用される。
describe('beside: what stands beside a value that is none of the four', () => {
  it('a string of the minimum length is accepted', async () => {
    const res = await app.request('/beside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":"ab"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ short: 'ab' })
  })

  it('the string is trimmed', async () => {
    const res = await app.request('/beside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"trimmed":"  a  "}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ trimmed: 'a' })
  })

  it('an email address is accepted', async () => {
    const res = await app.request('/beside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"email":"a@b.co"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ email: 'a@b.co' })
  })

  // The first digit is sent in its full-width form, which is no digit of a UUID.
  // 先頭の数字を全角形で送っている。全角の数字は UUID の数字ではない。
  it('a UUID is read in NFKC before it is checked', async () => {
    const res = await app.request('/beside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"\\uFF1123e4567-e89b-42d3-a456-426614174000"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ code: '123e4567-e89b-42d3-a456-426614174000' })
  })
})

// The query `q` has `nfkc`, which is no form. The header `x-label` has `NFKC`.
// クエリ `q` は `nfkc` を持ち、これは形式ではない。ヘッダー `x-label` は `NFKC` を持つ。
describe('search: a query and a header', () => {
  // `%EF%BD%B1` is U+FF71 in UTF-8.
  // `%EF%BD%B1` は、U+FF71 の UTF-8 表現である。
  it('a query with nfkc in lower case is taken as it is sent', async () => {
    const res = await app.request('/search?q=%EF%BD%B1')
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ query: { q: '\uFF71' }, header: {} })
  })

  it('a header is read in NFKC', async () => {
    const res = await app.request('/search', { headers: { 'x-label': 'x\u00B2' } })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ query: {}, header: { 'x-label': 'x2' } })
  })

  it('neither is required', async () => {
    const res = await app.request('/search')
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ query: {}, header: {} })
  })
})
