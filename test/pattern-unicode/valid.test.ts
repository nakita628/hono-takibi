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
// This file holds the requests that are accepted. Each answers 200 with `{ ok: true }`.
// このファイルには、受理されるリクエストをまとめている。いずれも 200 と `{ ok: true }` を返す。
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
  it('family accepts a name inside the BMP', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"family":"吉田"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // `𠮷` is U+20BB7. Without the flag the class `[𠮷吉]` held its two halves, and neither
  // half is the character.
  // `𠮷` は U+20BB7 である。フラグがなければ、クラス `[𠮷吉]` はその 2 つの半分を持ち、
  // どちらの半分もこの文字ではない。
  it('family accepts a name with a character above U+FFFF', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"family":"𠮷田"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('kanji accepts characters inside the BMP', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kanji":"漢字"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // `𠀋` is U+2000B, inside the range `𠀀-𪛟`.
  // `𠀋` は U+2000B で、範囲 `𠀀-𪛟` の中にある。
  it('kanji accepts a character of the range above U+FFFF', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kanji":"𠀋"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('any accepts a character inside the BMP where the pattern asks for one', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"any":"吉田"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('any accepts a character above U+FFFF where the pattern asks for one', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"any":"𠮷田"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('short accepts three characters inside the BMP', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":"abc"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // A quantifier counts characters: two emoji are two, not four.
  // 量指定子は文字を数える。絵文字 2 つは 2 文字であり、4 文字ではない。
  it('short accepts two characters above U+FFFF', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":"😀😀"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('short accepts three characters above U+FFFF', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"short":"😀😀😀"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // `\u{1F600}` is a code point escape, which names a character only with the flag.
  // `\u{1F600}` はコードポイントのエスケープで、フラグがあるときだけ文字を表す。
  it('face accepts the character a code point escape names', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"face":"😀😀"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('bmp accepts characters inside the BMP', async () => {
    const res = await app.request('/astral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"bmp":"吉田 abc"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// The flag refuses an escape on a character that needs none: `\-` outside a class, `\_`,
// `\@`. Without the flag such an escape is the character, so a pattern that gets the flag
// is written with the character in its place.
// フラグは、エスケープの要らない文字へのエスケープを拒否する(クラスの外の `\-`、`\_`、
// `\@`)。フラグがなければ、こうしたエスケープはその文字そのものである。そのため、
// フラグが付くパターンは、エスケープを文字に置き換えて書き出される。
describe('escapes: an escape the flag refuses', () => {
  it('one accepts a character inside the BMP', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"one":"a"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // `^[^\-\_]$` is written `/^[^\-_]$/u`: an emoji is one character that is neither `-`
  // nor `_`.
  // `^[^\-\_]$` は `/^[^\-_]$/u` と書き出される。絵文字は、`-` でも `_` でもない 1 文字である。
  it('one accepts a character above U+FFFF', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"one":"😀"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('pair accepts two characters inside the BMP joined by the hyphen the pattern escapes', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"pair":"a-b"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('pair accepts two characters above U+FFFF joined by the hyphen', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"pair":"😀-😀"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('mail accepts a value with the at sign the pattern escapes', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"mail":"a@b"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // Inside a class the flag takes `\-`, and the escape stays: a `-` alone would be a range.
  // クラスの中では、フラグは `\-` を受け付けるので、エスケープは残る。`-` だけでは範囲になる。
  it('tag accepts characters outside the class', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"tag":"v1_0"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('tag accepts a character above U+FFFF', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"tag":"😀"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // `^\d{3}\-\d{4}$` names characters below U+D800 one by one: the flag would change
  // nothing in it, and it is written as it was, with its escape.
  // `^\d{3}\-\d{4}$` は、U+D800 より下の文字を 1 つずつ指定している。フラグを付けても
  // 何も変わらないので、エスケープを含め、従来どおりに書き出される。
  it('zip accepts a value with the hyphen the pattern escapes', async () => {
    const res = await app.request('/escapes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"zip":"123-4567"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// What the flag refuses and no rewrite mends is written without the flag, as it was: the
// pattern still compiles, and is still checked.
// フラグが拒否し、書き換えでも直せないパターンは、従来どおりフラグなしで書き出される。
// パターンはコンパイルでき、検証も行われる。
describe('kept: a pattern the flag refuses', () => {
  // The flag refuses a `{` that opens no quantifier.
  // フラグは、量指定子を開かない `{` を拒否する。
  it('placeholder accepts a name in braces', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"placeholder":"{id}"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('placeholder accepts a character above U+FFFF in braces', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"placeholder":"{😀}"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // The flag refuses `\w` as the end of a range, `[\w-.]`.
  // フラグは、範囲の端としての `\w`(`[\w-.]`)を拒否する。
  it('slug accepts the characters of the class', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"slug":"a-b.c_d"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // `{1\,2}` is the text `{1,2}`, not a quantifier: the escape on the comma stays.
  // `{1\,2}` は量指定子ではなく、`{1,2}` という文字列である。カンマのエスケープは残る。
  it('literal accepts the text the pattern spells', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"literal":"a{1,2}"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // The pattern names the UTF-16 halves themselves, a lead then a trail. It is written for
  // a reading without the flag, where every character above U+FFFF is such a pair.
  // このパターンは、UTF-16 の半分そのもの(前半、次に後半)を指定している。フラグなしの
  // 読み方を前提に書かれており、そこでは U+FFFF を超える文字はすべてこの対である。
  it('pairs accepts characters above U+FFFF', async () => {
    const res = await app.request('/kept', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"pairs":"😀𠮷"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A property escape, `\p{..}`, means what it says only with the flag, and a leading `(?i)`
// is the flag `i`. The flag `u` joins `i` where it changes what the pattern matches.
// プロパティエスケープ `\p{..}` は、フラグがあるときだけその意味になる。先頭の `(?i)` は
// フラグ `i` である。パターンの一致する範囲が変わる場合は、`i` にフラグ `u` が加わる。
describe('flagged: a pattern that had a flag already', () => {
  it('letters accepts letters inside the BMP', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"letters":"吉田"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('letters accepts a letter above U+FFFF', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"letters":"𠮷"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('word accepts upper case, which the inline flag allows', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"word":"ABC"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('initial accepts one character inside the BMP', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"initial":"A"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // `(?i)^.$` is written `/^.$/iu`. With the flag `i` alone, `.` took half of the emoji.
  // `(?i)^.$` は `/^.$/iu` と書き出される。フラグが `i` だけのとき、`.` は絵文字の半分に
  // 一致していた。
  it('initial accepts one character above U+FFFF', async () => {
    const res = await app.request('/flagged', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"initial":"😀"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// The reading is the same where the pattern is not on `type: string`: beside a combinator,
// on a schema that names no type, in `propertyNames`, and for a key of `patternProperties`.
// パターンが `type: string` にない場合も、読み方は同じである。コンビネータの横、型を指定
// しないスキーマ、`propertyNames`、`patternProperties` のキーのいずれでも変わらない。
describe('elsewhere: a pattern that is not on type: string', () => {
  it('beside accepts one character above U+FFFF', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":"😀"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  // null is not a string: the pattern does not apply, and the union takes it.
  // null は文字列ではない。パターンは適用されず、ユニオンが受理する。
  it('beside accepts null', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"beside":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('untyped accepts one character above U+FFFF', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":"😀"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('untyped accepts a number, which a pattern does not constrain', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"untyped":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('names accepts a key that is one character above U+FFFF', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"names":{"😀":1,"a":2}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('keys accepts a key that is one character above U+FFFF', async () => {
    const res = await app.request('/elsewhere', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"keys":{"😀":1}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})
