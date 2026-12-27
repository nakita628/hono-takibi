// A `pattern` is read with the flag `u`, as JSON Schema asks (Core 2020-12 §6.4), where the
// flag changes what the pattern matches. The flag makes a character above U+FFFF, `𠮷` or
// an emoji, the one character it is. Without it `.`, a negated class and a quantifier on
// them see the two UTF-16 halves of the character, and a class range above U+FFFF does not
// compile.
//
// A pattern used to be written without the flag unless it held `\p{..}` (#749): `^[𠮷吉]田$`
// refused `𠮷田`, `^.{1,3}$` refused two emoji, and `^[一-龠𠀀-𪛟]+$` had no literal, so the
// schema was generated with no check and took every string.
//
// `pattern` は、JSON Schema が求めるとおり(Core 2020-12 §6.4)、フラグ `u` を付けて読まれる。
// フラグが付くのは、それによってパターンの一致する範囲が変わる場合である。このフラグに
// より、U+FFFF を超える文字(`𠮷` や絵文字)が 1 文字として扱われる。フラグがなければ、
// `.`、否定の文字クラス、それらへの量指定子は、その文字を UTF-16 の 2 つの半分として見る。
// また、U+FFFF を超える文字クラスの範囲は、コンパイルできない。
//
// 以前は、パターンに `\p{..}` がない限り、フラグなしで書き出されていた(#749)。`^[𠮷吉]田$` は
// `𠮷田` を拒否し、`^.{1,3}$` は絵文字 2 つを拒否していた。`^[一-龠𠀀-𪛟]+$` にはリテラルが
// なく、スキーマは検証なしで生成され、どの文字列も受理していた。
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
//   /astral     a character above U+FFFF, in the pattern or in the value / パターンまたは値に含まれる、U+FFFF を超える文字
//   /escapes    an escape the flag refuses, `\-` or `\_` / フラグが拒否するエスケープ(`\-` や `\_`)
//   /kept       a pattern the flag refuses, read as it was without it / フラグが拒否するパターン。フラグなしの読み方を保つ
//   /flagged    a pattern that had a flag already, `\p{..}` or `(?i)` / もとからフラグを持つパターン(`\p{..}` や `(?i)`)
//   /elsewhere  a pattern that is not on `type: string` / `type: string` にないパターン
//
// This file holds the requests that are rejected. Each answers 422, and the test asserts the
// path of every issue.
// このファイルには、拒否されるリクエストをまとめている。いずれも 422 を返し、
// テストでは各 issue のパスを検証する。
//
// Contents / 目次:
//   - astral: a character above U+FFFF
//   - escapes: an escape the flag refuses
//   - kept: a pattern the flag refuses
//   - flagged: a pattern that had a flag already
//   - elsewhere: a pattern that is not on type: string
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// Without the flag a character above U+FFFF is its two UTF-16 halves: a class holds each
// half, `.` takes one of them, and a quantifier counts both.
// フラグがなければ、U+FFFF を超える文字は UTF-16 の 2 つの半分になる。文字クラスは半分を
// 1 つずつ持ち、`.` はそのうちの 1 つに一致し、量指定子は両方を数える。
describe('astral: a character above U+FFFF', () => {
  it('family rejects a name the class does not hold', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"family":"田"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['family'] })
  })

  // `\ud842` is the first half of `𠮷`, with no second half after it. Without the flag the
  // class held that half, and this value was accepted.
  // `\ud842` は `𠮷` の前半で、後半が続いていない。フラグがなければ、クラスはこの半分を
  // 持っており、この値は受理されていた。
  it('family rejects half of a character', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"family":"\\ud842田"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['family'] })
  })

  // Without the flag the range did not compile, and the schema was generated with no check
  // at all: every string was accepted.
  // フラグがなければ、この範囲はコンパイルできず、スキーマは検証なしで生成されていた。
  // どの文字列も受理されていた。
  it('kanji rejects a string outside the ranges', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kanji":"abc"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['kanji'] })
  })

  it('kanji rejects a string with one character outside the ranges', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kanji":"漢字a"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['kanji'] })
  })

  it('any rejects two characters where the pattern asks for one', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"any":"吉吉田"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['any'] })
  })

  it('any rejects no character where the pattern asks for one', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"any":"田"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['any'] })
  })

  it('short rejects four characters above U+FFFF', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":"😀😀😀😀"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['short'] })
  })

  it('short rejects an empty string', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":""}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['short'] })
  })

  // Without the flag `\u{1F600}` is the letter `u` and the text `{1F600}`: this text matched.
  // フラグがなければ、`\u{1F600}` は文字 `u` と文字列 `{1F600}` である。この文字列が
  // 一致していた。
  it('face rejects the text of the escape itself', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"face":"u{1F600}"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['face'] })
  })

  it('face rejects another character above U+FFFF', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"face":"😁"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['face'] })
  })

  // The range `\x00-\uFFFF` starts below the UTF-16 halves and ends above them, so without
  // the flag it held both halves of `𠮷`, and this value was accepted. With the flag it holds
  // the characters up to U+FFFF, and `𠮷` is above them.
  // 範囲 `\x00-\uFFFF` は、UTF-16 の半分より下で始まり、上で終わる。そのため、フラグが
  // なければ `𠮷` の両方の半分を含み、この値は受理されていた。フラグがあると、範囲は
  // U+FFFF までの文字を含み、`𠮷` はその上にある。
  it('bmp rejects a character above U+FFFF', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"bmp":"𠮷"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['bmp'] })
  })
})

// The flag refuses an escape on a character that needs none: `\-` outside a class, `\_`,
// `\@`. Without the flag such an escape is the character, so a pattern that gets the flag
// is written with the character in its place.
// フラグは、エスケープの要らない文字へのエスケープを拒否する(クラスの外の `\-`、`\_`、
// `\@`)。フラグがなければ、こうしたエスケープはその文字そのものである。そのため、
// フラグが付くパターンは、エスケープを文字に置き換えて書き出される。
describe('escapes: an escape the flag refuses', () => {
  it('one rejects the hyphen', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"one":"-"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['one'] })
  })

  it('one rejects the underscore', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"one":"_"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['one'] })
  })

  it('one rejects two characters inside the BMP', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"one":"ab"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['one'] })
  })

  it('one rejects two characters above U+FFFF', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"one":"😀😀"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['one'] })
  })

  it('pair rejects two characters with no hyphen', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"pair":"ab"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['pair'] })
  })

  it('pair rejects two characters after the hyphen', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"pair":"a-bc"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['pair'] })
  })

  it('pair rejects two characters above U+FFFF after the hyphen', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"pair":"😀-😀😀"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['pair'] })
  })

  it('mail rejects a value with a space', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mail":"a b@c"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['mail'] })
  })

  it('mail rejects a value without the at sign', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mail":"ab"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['mail'] })
  })

  it('tag rejects the hyphen the class escapes', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"tag":"a-b"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['tag'] })
  })

  it('tag rejects the full stop of the class', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"tag":"a.b"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['tag'] })
  })

  it('tag rejects a space', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"tag":"a b"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['tag'] })
  })

  it('zip rejects a value without the hyphen', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"zip":"1234567"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['zip'] })
  })
})

// What the flag refuses and no rewrite mends is written without the flag, as it was: the
// pattern still compiles, and is still checked.
// フラグが拒否し、書き換えでも直せないパターンは、従来どおりフラグなしで書き出される。
// パターンはコンパイルでき、検証も行われる。
describe('kept: a pattern the flag refuses', () => {
  it('placeholder rejects a name without braces', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"placeholder":"id"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['placeholder'] })
  })

  it('placeholder rejects empty braces', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"placeholder":"{}"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['placeholder'] })
  })

  it('slug rejects a character outside the class', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"slug":"a b"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['slug'] })
  })

  it('slug rejects an empty string', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"slug":""}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['slug'] })
  })

  // With the escape on the comma gone, `.{1,2}` would be a quantifier, and take `aa`.
  // カンマのエスケープがなくなると、`.{1,2}` は量指定子になり、`aa` を受理してしまう。
  it('literal rejects what a quantifier would take', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"literal":"aa"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['literal'] })
  })

  it('literal rejects one character alone', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"literal":"a"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['literal'] })
  })

  it('pairs rejects a character inside the BMP', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"pairs":"a"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['pairs'] })
  })

  it('pairs rejects a character inside the BMP after one above U+FFFF', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"pairs":"😀a"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['pairs'] })
  })
})

// A property escape, `\p{..}`, means what it says only with the flag, and a leading `(?i)`
// is the flag `i`. The flag `u` joins `i` where it changes what the pattern matches.
// プロパティエスケープ `\p{..}` は、フラグがあるときだけその意味になる。先頭の `(?i)` は
// フラグ `i` である。パターンの一致する範囲が変わる場合は、`i` にフラグ `u` が加わる。
describe('flagged: a pattern that had a flag already', () => {
  it('letters rejects a digit', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"letters":"a1"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['letters'] })
  })

  it('letters rejects an emoji, which is no letter', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"letters":"😀"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['letters'] })
  })

  it('word rejects a digit', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"word":"ab1"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['word'] })
  })

  // `(?i)^[a-z]+$` has nothing else the flag `u` would change, and is written `/^[a-z]+$/i`:
  // case is folded as it was, and `ſ` (U+017F, the long s) is not `s`. With the flag `u`
  // beside `i`, Unicode folding would take it.
  // `(?i)^[a-z]+$` には、フラグ `u` によって変わる箇所がほかになく、`/^[a-z]+$/i` と書き出される。
  // 大文字と小文字の畳み込みは従来どおりで、`ſ`(U+017F、長い s)は `s` ではない。`i` に
  // フラグ `u` が並ぶと、Unicode の畳み込みによって受理される。
  it('word rejects the long s, which the flag i alone does not fold to s', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"word":"ſ"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['word'] })
  })

  it('initial rejects two characters inside the BMP', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"initial":"ab"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['initial'] })
  })

  it('initial rejects two characters above U+FFFF', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"initial":"😀😀"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['initial'] })
  })
})

// The reading is the same where the pattern is not on `type: string`: beside a combinator,
// on a schema that names no type, in `propertyNames`, and for a key of `patternProperties`.
// パターンが `type: string` にない場合も、読み方は同じである。コンビネータの横、型を指定
// しないスキーマ、`propertyNames`、`patternProperties` のキーのいずれでも変わらない。
describe('elsewhere: a pattern that is not on type: string', () => {
  it('beside rejects two characters above U+FFFF', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":"😀😀"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['beside'] })
  })

  it('beside rejects two characters inside the BMP', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":"ab"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['beside'] })
  })

  it('untyped rejects two characters', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":"ab"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['untyped'] })
  })

  // A key that fails `propertyNames` is reported under that key.
  // `propertyNames` に合わないキーは、そのキーの下に報告される。
  it('names rejects a key of two characters', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"names":{"ab":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['names.ab'] })
  })

  it('names rejects a key of two characters above U+FFFF', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"names":{"😀😀":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['names.😀😀'] })
  })

  // The pattern matches the key, so the value has to be an integer.
  // パターンがキーに一致するので、値は整数でなければならない。
  it('keys rejects a value that is not an integer', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"keys":{"😀":"x"}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['keys.😀'] })
  })

  // No pattern matches the key, so `additionalProperties: false` refuses it. The issue is
  // on the object.
  // どのパターンもキーに一致しないので、`additionalProperties: false` が拒否する。issue は
  // オブジェクトに対して報告される。
  it('keys rejects a key of two characters', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"keys":{"ab":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['keys'] })
  })

  it('keys rejects a key of two characters above U+FFFF', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"keys":{"😀😀":1}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['keys'] })
  })
})
