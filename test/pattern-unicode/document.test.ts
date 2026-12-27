// The document the app serves states each `pattern` as the source document spells it.
//
// `@hono/zod-openapi` derives the `pattern` of the document from the literal `.regex()`
// carries: the source of the literal, and after it a `/` and the flags when the literal has
// any. From `.regex(/^.{1,3}$/u)` alone it derives `^.{1,3}$/u`, which is not the pattern.
// So a pattern whose literal has a flag is stated in `.openapi({ pattern })` too (#749).
// Before that, a pattern with `\p{..}` or a leading `(?i)` was served with its flag after
// it, `^\p{L}+$/u` and `^[a-z]+$/i`.
//
// アプリが配信するドキュメントは、各 `pattern` を元のドキュメントの表記どおりに示す。
//
// `@hono/zod-openapi` は、ドキュメントの `pattern` を `.regex()` が持つリテラルから導出する。
// 導出されるのはリテラルのソースであり、リテラルにフラグがあれば、その後ろに `/` とフラグが
// 続く。`.regex(/^.{1,3}$/u)` だけからは `^.{1,3}$/u` が導出され、これは元のパターンではない。
// そのため、リテラルにフラグがあるパターンは、`.openapi({ pattern })` にも記述される(#749)。
// 以前は、`\p{..}` や先頭の `(?i)` を含むパターンが、`^\p{L}+$/u` や `^[a-z]+$/i` のように、
// フラグを後ろに付けた形で配信されていた。
//
// How to read a test / テストの読み方:
//   Each test reads one path of the document the app derives from the generated routes, and
//   asserts the whole of it. `openapi.yaml` in this directory is the source document.
//   各テストは、生成されたルートからアプリが導出するドキュメントのパスを 1 つ読み、その全体を
//   検証する。元のドキュメントは、このディレクトリの `openapi.yaml` である。
//
// Contents / 目次:
//   - a pattern whose literal has a flag
//   - a pattern whose literal has no flag
//   - a pattern that is not on type: string
//   - an OpenAPI 3.0 document
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// The literal has the flag `u`, the flag `i`, or both. The document states the pattern, not
// the literal: no flag after it, an escape the literal dropped still there, and a leading
// `(?i)` where the source document has one.
// リテラルは、フラグ `u`、フラグ `i`、またはその両方を持つ。ドキュメントが示すのはリテラル
// ではなく、パターンである。後ろにフラグは付かず、リテラルで外されたエスケープは残り、元の
// ドキュメントにある先頭の `(?i)` もそのまま示される。
describe('a pattern whose literal has a flag', () => {
  it('states a pattern that reads a character above U+FFFF, without the flag', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/astral']).toStrictEqual({
      post: {
        operationId: 'astral',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  family: { type: 'string', pattern: '^[𠮷吉]田$' },
                  kanji: { type: 'string', pattern: '^[一-龠𠀀-𪛟]+$' },
                  any: { type: 'string', pattern: '^.田$' },
                  short: { type: 'string', pattern: '^.{1,3}$' },
                  face: { type: 'string', pattern: '^\\u{1F600}+$' },
                  bmp: { type: 'string', pattern: '^[\\x00-\\uFFFF]*$' },
                },
                required: [],
              },
            },
          },
        },
        responses: { 200: { description: 'OK' } },
      },
    })
  })

  // `one` is checked with `/^[^\-_]$/u` and `mail` with `/^\S+@\S+$/u`: the flag refuses
  // `\_` and `\@`, so the literal has the character alone. The document keeps the escape.
  // `zip` has no flag, and its pattern is derived from the literal.
  // `one` は `/^[^\-_]$/u`、`mail` は `/^\S+@\S+$/u` で検証される。フラグは `\_` と `\@` を
  // 拒否するので、リテラルには文字だけが書かれる。ドキュメントはエスケープを保つ。`zip` には
  // フラグがなく、そのパターンはリテラルから導出される。
  it('states a pattern with the escapes the literal dropped', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/escapes']).toStrictEqual({
      post: {
        operationId: 'escapes',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  one: { type: 'string', pattern: '^[^\\-\\_]$' },
                  pair: { type: 'string', pattern: '^.\\-.$' },
                  mail: { type: 'string', pattern: '^\\S+\\@\\S+$' },
                  tag: { type: 'string', pattern: '^[^\\s\\-.]+$' },
                  zip: { type: 'string', pattern: '^\\d{3}\\-\\d{4}$' },
                },
                required: [],
              },
            },
          },
        },
        responses: { 200: { description: 'OK' } },
      },
    })
  })

  // `letters` was served as `^\p{L}+$/u`, and `word` as `^[a-z]+$/i`.
  // `letters` は `^\p{L}+$/u`、`word` は `^[a-z]+$/i` として配信されていた。
  it('states a pattern that had a flag already as the source document spells it', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/flagged']).toStrictEqual({
      post: {
        operationId: 'flagged',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  letters: { type: 'string', pattern: '^\\p{L}+$' },
                  word: { type: 'string', pattern: '(?i)^[a-z]+$' },
                  initial: { type: 'string', pattern: '(?i)^.$' },
                },
                required: [],
              },
            },
          },
        },
        responses: { 200: { description: 'OK' } },
      },
    })
  })
})

// The flag refuses these patterns, so each literal is written without it, and the document
// derives the pattern from the literal as it did before.
// フラグはこれらのパターンを拒否するので、各リテラルはフラグなしで書き出される。ドキュメント
// は、従来どおりリテラルからパターンを導出する。
describe('a pattern whose literal has no flag', () => {
  it('states a pattern the flag refuses', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/kept']).toStrictEqual({
      post: {
        operationId: 'kept',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  placeholder: { type: 'string', pattern: '^{[^}]+}$' },
                  slug: { type: 'string', pattern: '^.[\\w-.]*$' },
                  literal: { type: 'string', pattern: '^.{1\\,2}$' },
                  pairs: { type: 'string', pattern: '^(?:[\\uD800-\\uDBFF][\\uDC00-\\uDFFF])+$' },
                },
                required: [],
              },
            },
          },
        },
        responses: { 200: { description: 'OK' } },
      },
    })
  })
})

// No `.regex()` carries these patterns: each is checked with `/^.$/u` in a refinement. The
// document states the pattern beside `anyOf` and the key of `patternProperties`, with no
// flag. It has no statement for the pattern of a schema that names no type, nor for
// `propertyNames`.
// これらのパターンを持つ `.regex()` はない。いずれも、リファインメントの中で `/^.$/u` に
// よって検証される。ドキュメントは、`anyOf` の横のパターンと `patternProperties` のキーを、
// フラグなしで示す。型を指定しないスキーマのパターンと `propertyNames` は、ドキュメントに
// 記述されない。
describe('a pattern that is not on type: string', () => {
  it('states the pattern beside anyOf and the key of patternProperties without the flag', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/elsewhere']).toStrictEqual({
      post: {
        operationId: 'elsewhere',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  beside: { anyOf: [{ type: 'string' }, { type: 'null' }], pattern: '^.$' },
                  untyped: {},
                  names: { type: 'object', properties: {}, additionalProperties: {} },
                  keys: {
                    type: 'object',
                    properties: {},
                    additionalProperties: false,
                    patternProperties: { '^.$': { type: 'integer' } },
                  },
                },
                required: [],
              },
            },
          },
        },
        responses: { 200: { description: 'OK' } },
      },
    })
  })
})

// An OpenAPI 3.0 document derives its patterns the same way.
// OpenAPI 3.0 のドキュメントも、同じ方法でパターンを導出する。
describe('an OpenAPI 3.0 document', () => {
  it('states a pattern whose literal has a flag, without the flag', () => {
    const doc = app.getOpenAPIDocument({ openapi: '3.0.3', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/flagged']).toStrictEqual({
      post: {
        operationId: 'flagged',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  letters: { type: 'string', pattern: '^\\p{L}+$' },
                  word: { type: 'string', pattern: '(?i)^[a-z]+$' },
                  initial: { type: 'string', pattern: '(?i)^.$' },
                },
                required: [],
              },
            },
          },
        },
        responses: { 200: { description: 'OK' } },
      },
    })
  })
})
