// A Specification Extension, a key that starts with `x-`, on an operation or on a response
// is in the document the app serves (#758).
//
// The generator wrote a fixed list of the keys of an operation and of a response into the
// route, so an extension was dropped. `x-internal: true` tells a documentation tool to hide
// an operation: without it, the served document showed that operation. `x-codeSamples` and
// every other extension a tool reads on an operation were gone too. An extension on a
// parameter or on a schema was kept already.
//
// 仕様拡張(`x-` で始まるキー)をオペレーションまたはレスポンスに書くと、アプリが配信する
// ドキュメントにも含まれる(#758)。
//
// 以前のジェネレーターは、オペレーションとレスポンスのキーのうち、決まった一覧だけをルートに
// 書いていたため、拡張は落ちていた。`x-internal: true` は、ドキュメントツールにオペレーションを
// 隠させるための印である。これが落ちると、配信するドキュメントにそのオペレーションが表示
// されていた。`x-codeSamples` など、ツールがオペレーションから読むほかの拡張も消えていた。
// パラメータやスキーマに書いた拡張は、以前から残っていた。
//
// How to read a test / テストの読み方:
//   Each test reads one path of the document the app derives from the generated routes, and
//   asserts the whole of it. `openapi.yaml` in this directory is the source document.
//   各テストは、生成されたルートからアプリが導出するドキュメントのパスを 1 つ読み、その全体を
//   検証する。元のドキュメントは、このディレクトリの `openapi.yaml` である。
//
// Contents / 目次:
//   - an operation and its responses
//   - an operation with no extension
//   - an extension that is an object or null, and a callback
//   - a webhook
import { describe, expect, it } from 'vite-plus/test'

import { userCreatedPostWebhook } from './__generated__/routes'
import { app } from './app'

// The operation has `x-internal`, `x-codeSamples` and `x-pagination`, its response of 200 has
// `x-note`, and its default response is a component that has `x-note` as well. The parameter
// and its schema have one each, as before.
// オペレーションは `x-internal`、`x-codeSamples`、`x-pagination` を持つ。200 のレスポンスは
// `x-note` を持ち、default のレスポンスは、同じく `x-note` を持つコンポーネントである。
// パラメータとそのスキーマは、以前と同じく、それぞれ 1 つずつ拡張を持つ。
describe('an operation and its responses', () => {
  it('has every extension the source has', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/users']).toStrictEqual({
      get: {
        summary: 'List users',
        operationId: 'listUsers',
        'x-internal': true,
        'x-codeSamples': [
          { lang: 'curl', label: 'cURL', source: 'curl https://example.com/users' },
        ],
        'x-pagination': true,
        parameters: [
          {
            schema: { type: 'string', 'x-note': 'on the schema' },
            required: false,
            name: 'status',
            in: 'query',
            'x-note': 'on the parameter',
          },
        ],
        responses: {
          200: {
            description: 'The users',
            'x-note': 'on the response',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/User' } },
              },
            },
          },
          default: {
            description: 'A problem',
            'x-note': 'on a component response',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { title: { type: 'string' } }, required: [] },
              },
            },
          },
        },
      },
    })
  })
})

// The source has no extension on this operation, and the document has none.
// 元のドキュメントは、このオペレーションに拡張を持たない。配信するドキュメントにも拡張はない。
describe('an operation with no extension', () => {
  it('has the keys of the operation alone', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/users/{id}']).toStrictEqual({
      get: {
        summary: 'Get a user',
        operationId: 'getUser',
        parameters: [{ schema: { type: 'string' }, required: true, name: 'id', in: 'path' }],
        responses: {
          200: {
            description: 'The user',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } },
          },
        },
      },
    })
  })
})

// An extension takes any value: `x-rate-limit` is an object and `x-empty` is null. The
// operation of a callback and its response keep theirs too.
// 拡張は任意の値を取る。`x-rate-limit` はオブジェクト、`x-empty` は null である。
// コールバックのオペレーションとそのレスポンスも、自身の拡張を保つ。
describe('an extension that is an object or null, and a callback', () => {
  it('has every extension the source has', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/subscriptions']).toStrictEqual({
      post: {
        operationId: 'subscribe',
        callbacks: {
          onEvent: {
            '{$request.body#/url}': {
              post: {
                responses: {
                  200: { description: 'Received', 'x-note': 'on the response of a callback' },
                },
                'x-internal': true,
              },
            },
          },
        },
        'x-rate-limit': { requests: 10, per: 'minute' },
        'x-empty': null,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { url: { type: 'string', format: 'uri' } },
                required: ['url'],
              },
            },
          },
        },
        responses: { 201: { description: 'Subscribed' } },
      },
    })
  })
})

// A webhook is written as an object, which the application registers itself. Its operation
// and its response keep their extensions.
// Webhook はオブジェクトとして書かれ、アプリケーションが自身で登録する。そのオペレーションと
// レスポンスは、自身の拡張を保つ。
describe('a webhook', () => {
  it('has the extensions of its operation and of its response', () => {
    expect(userCreatedPostWebhook).toStrictEqual({
      method: 'post',
      path: '/userCreated',
      operationId: 'userCreated',
      responses: { 200: { description: 'Received', 'x-note': 'on the response of a webhook' } },
      'x-internal': true,
    })
  })
})
