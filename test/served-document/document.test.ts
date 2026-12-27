// The document the app serves says of a number, an integer and a string what the source
// document says of them.
//
// `@hono/zod-openapi` derives the document from the Zod schemas, and the derivation reads
// less than the schemas check (#751):
//   - `type: integer` off `z.int()` alone. `z.int32()` and `z.uint32()` were served as
//     `type: number`, with no format.
//   - `multipleOf` off no schema.
//   - a format off a few calls only: `ip` off `z.ipv4()`, `uri` off `z.url()`, and none off
//     `z.hostname()`, `z.float32()` or `z.float64()`.
//   - nothing behind a pipe, where a format stands when a transform is read before it.
// The generated routes state in `.openapi()` what the derivation does not read. Before
// that, a client generated from the served document sent `1.5` where the route takes an
// int32, and `1.2` where it takes a multiple of `0.5`.
//
// アプリが配信するドキュメントは、数値、整数、文字列について、元のドキュメントと同じことを
// 示す。
//
// `@hono/zod-openapi` はドキュメントを Zod スキーマから導出するが、導出で読み取られる内容は、
// スキーマが検証する内容より少ない(#751)。
//   - `type: integer` は `z.int()` からしか読み取られない。`z.int32()` と `z.uint32()` は、
//     フォーマットなしの `type: number` として配信されていた。
//   - `multipleOf` は、どのスキーマからも読み取られない。
//   - フォーマットは一部の呼び出しからしか読み取られない。`z.ipv4()` からは `ip`、`z.url()`
//     からは `uri` が読み取られ、`z.hostname()`、`z.float32()`、`z.float64()` からは何も
//     読み取られない。
//   - パイプの後ろは一切読み取られない。フォーマットの前に変換がある場合、フォーマットは
//     そこに置かれる。
// 生成されたルートは、導出で読み取られない内容を `.openapi()` に記述する。以前は、配信された
// ドキュメントから生成したクライアントが、ルートが int32 を受け取る箇所に `1.5` を、`0.5` の
// 倍数を受け取る箇所に `1.2` を送っていた。
//
// How to read a test / テストの読み方:
//   Each test reads one path of the document the app derives from the generated routes, and
//   asserts the whole of it. `openapi.yaml` in this directory is the source document.
//   各テストは、生成されたルートからアプリが導出するドキュメントのパスを 1 つ読み、その全体を
//   検証する。元のドキュメントは、このディレクトリの `openapi.yaml` である。
//
// Contents / 目次:
//   - an integer of a 32-bit format
//   - a number
//   - a format of a string
//   - a format a transform is read before
//   - a schema inside another one
//   - parameters, response headers and a component
//   - an OpenAPI 3.0 document
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// An int32 and a uint32 state `type: integer` and their format. A stated `type` is all the
// document reads of a schema, so the keywords beside it are stated too, as the source has
// them: the bounds, `multipleOf`, the default and the enum. A `const` is stated as an enum
// of one member. `plain` and `big` were right before: `z.int()` is read as an integer, and
// an int64 stated its own already.
// int32 と uint32 は、`type: integer` とフォーマットを記述する。`type` を記述すると、
// ドキュメントはそのスキーマから他の内容を読み取らないので、横に置かれるキーワード(境界、
// `multipleOf`、デフォルト値、enum)も、元のドキュメントのとおりに記述される。`const` は、
// メンバーが 1 つの enum として記述される。`plain` と `big` は以前から正しかった。`z.int()` は
// 整数として読み取られ、int64 はもとから自身の内容を記述していたためである。
describe('an integer of a 32-bit format', () => {
  it('states type: integer, the format and the keywords beside them', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/integers']).toStrictEqual({
      post: {
        operationId: 'integers',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  count: { type: 'integer', format: 'int32' },
                  index: { type: 'integer', format: 'uint32' },
                  page: { type: 'integer', format: 'int32', minimum: 1, maximum: 100 },
                  above: {
                    type: 'integer',
                    format: 'int32',
                    exclusiveMinimum: 0,
                    exclusiveMaximum: 10,
                  },
                  even: { type: 'integer', format: 'int32', multipleOf: 2 },
                  size: { type: 'integer', format: 'int32', default: 20 },
                  maybe: { type: ['integer', 'null'], format: 'int32' },
                  level: { type: 'integer', format: 'int32', enum: [1, 2, 3] },
                  version: { type: 'integer', format: 'int32', enum: [2] },
                  coerced: { type: 'integer', format: 'uint32', minimum: 1 },
                  described: {
                    type: 'integer',
                    format: 'int32',
                    description: 'A number of items.',
                    example: 3,
                  },
                  plain: { type: 'integer', minimum: 0 },
                  big: { type: 'integer', format: 'int64', minimum: 1 },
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

// A number states its `multipleOf` and its format, and so does an integer of no format.
// It states no `type`, so the document still derives the bounds, `null` and the default
// from the chain. `coerced` is read from text first, `z.coerce.number().pipe(..)`: its
// bounds stand behind the pipe, and are stated with the format. `plain` was right before.
// number は、`multipleOf` とフォーマットを記述する。フォーマットのない整数も同様である。
// `type` は記述しないので、ドキュメントは引き続き、境界、`null`、デフォルト値をチェーンから
// 導出する。`coerced` は、先にテキストから読み取られる(`z.coerce.number().pipe(..)`)。その
// 境界はパイプの後ろにあるので、フォーマットとともに記述される。`plain` は以前から正しかった。
describe('a number', () => {
  it('states multipleOf and the format beside what the document derives', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/numbers']).toStrictEqual({
      post: {
        operationId: 'numbers',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  step: { type: 'number', multipleOf: 0.5 },
                  fives: { type: 'integer', multipleOf: 5 },
                  ratio: { type: 'number', format: 'float' },
                  price: { type: 'number', format: 'double', minimum: 0 },
                  single: { type: 'number', format: 'float32' },
                  wide: { type: 'number', format: 'float64' },
                  maybe: { type: ['number', 'null'], format: 'float', multipleOf: 0.25 },
                  coerced: { type: 'number', format: 'float', minimum: 1, maximum: 10 },
                  preset: { type: 'number', format: 'double', default: 1.5 },
                  plain: { type: 'number', minimum: 0, maximum: 1 },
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

// Every format is served in the word the source writes. From `email` to `duration` the
// document reads that word off the chain, and nothing is stated. From `uuidv4` to `cidrv6`
// it reads another word: `uuid`, `uri`, `ip`, `ipv4-cidr` or `ipv6-cidr`. From `hostname`
// to `password` it reads none: `lower`, `upper`, `trimmed` and `slug` have the formats that
// name a transform, and `password` one the generator does not know. `day` is read from
// text first, `z.coerce.date()`, which the document reads as `date-time`, and which takes
// `null` as a date. `maybe` and `preset` keep the `null` and the default the document
// derives.
// すべてのフォーマットは、元のドキュメントに書かれた語で配信される。`email` から `duration`
// までは、ドキュメントがその語をチェーンから読み取るので、何も記述されない。`uuidv4` から
// `cidrv6` までは、別の語(`uuid`、`uri`、`ip`、`ipv4-cidr`、`ipv6-cidr`)が読み取られる。
// `hostname` から `password` までは、何も読み取られない。`lower`、`upper`、`trimmed`、`slug` は
// 変換を表すフォーマットを持ち、`password` はジェネレーターが知らないフォーマットを持つ。
// `day` は、先にテキストから読み取られる(`z.coerce.date()`)。ドキュメントはこれを
// `date-time` として読み取る。また、これは `null` を日付として受け取る。`maybe` と `preset`
// は、ドキュメントが導出する `null` とデフォルト値を保つ。
describe('a format of a string', () => {
  it('states the format in the word the source writes', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/formats']).toStrictEqual({
      post: {
        operationId: 'formats',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string', format: 'email' },
                  uuid: { type: 'string', format: 'uuid' },
                  uri: { type: 'string', format: 'uri' },
                  emoji: { type: 'string', format: 'emoji' },
                  base64url: { type: 'string', format: 'base64url' },
                  cuid: { type: 'string', format: 'cuid' },
                  cuid2: { type: 'string', format: 'cuid2' },
                  ulid: { type: 'string', format: 'ulid' },
                  date: { type: 'string', format: 'date' },
                  time: { type: 'string', format: 'time' },
                  dateTime: { type: 'string', format: 'date-time' },
                  duration: { type: 'string', format: 'duration' },
                  uuidv4: { type: 'string', format: 'uuidv4' },
                  uuidv6: { type: 'string', format: 'uuidv6' },
                  uuidv7: { type: 'string', format: 'uuidv7' },
                  guid: { type: 'string', format: 'guid' },
                  url: { type: 'string', format: 'url' },
                  httpUrl: { type: 'string', format: 'httpUrl' },
                  ipv4: { type: 'string', format: 'ipv4' },
                  ipv6: { type: 'string', format: 'ipv6' },
                  cidrv4: { type: 'string', format: 'cidrv4' },
                  cidrv6: { type: 'string', format: 'cidrv6' },
                  hostname: { type: 'string', format: 'hostname' },
                  base64: { type: 'string', format: 'base64' },
                  hex: { type: 'string', format: 'hex' },
                  jwt: { type: 'string', format: 'jwt' },
                  nanoid: { type: 'string', format: 'nanoid' },
                  mac: { type: 'string', format: 'mac' },
                  e164: { type: 'string', format: 'e164' },
                  creditCard: { type: 'string', format: 'creditCard' },
                  iban: { type: 'string', format: 'iban' },
                  currencyCode: { type: 'string', format: 'currencyCode' },
                  ksuid: { type: 'string', format: 'ksuid' },
                  xid: { type: 'string', format: 'xid' },
                  hash: { type: 'string', format: 'hash' },
                  lower: { type: 'string', format: 'toLowerCase' },
                  upper: { type: 'string', format: 'toUpperCase' },
                  trimmed: { type: 'string', format: 'trim' },
                  slug: { type: 'string', format: 'slugify' },
                  password: { type: 'string', format: 'password', minLength: 8 },
                  day: { type: ['string', 'null'], format: 'date' },
                  maybe: { type: ['string', 'null'], format: 'hostname' },
                  preset: { type: 'string', format: 'ipv4', default: '127.0.0.1' },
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

// A transform is read before the format: `email` is `z.string().toLowerCase().pipe(
// z.email().max(50))`. The document reads the `z.string()` in front of the pipe, which has
// no format, no length and no pattern, so all three are stated. `plain` has no format and
// no pipe: its length is derived, as before.
// フォーマットの前に変換が読み取られる。`email` は `z.string().toLowerCase().pipe(
// z.email().max(50))` である。ドキュメントはパイプの前の `z.string()` を読み取るが、そこには
// フォーマットも、長さも、パターンもないので、3 つとも記述される。`plain` にはフォーマットも
// パイプもなく、その長さは従来どおり導出される。
describe('a format a transform is read before', () => {
  it('states the format, the lengths and the pattern behind the pipe', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/transformed']).toStrictEqual({
      post: {
        operationId: 'transformed',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string', format: 'email', maxLength: 50 },
                  host: { type: 'string', format: 'hostname', minLength: 1, maxLength: 63 },
                  handle: {
                    type: 'string',
                    format: 'email',
                    minLength: 3,
                    pattern: '^[a-z@.]+$',
                  },
                  maybe: { type: ['string', 'null'], format: 'email' },
                  plain: { type: 'string', maxLength: 5 },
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

// Each schema states its own, wherever it stands: the items of an array, the values of a
// record, the one member of an `allOf`, each member of an `anyOf`, and each type of a list
// of types, which the document serves as an `anyOf`.
// 各スキーマは、どこに置かれていても、自身の内容を記述する。配列の要素、レコードの値、
// `allOf` の唯一のメンバー、`anyOf` の各メンバー、型のリストの各型がこれにあたる。型のリスト
// は、ドキュメントでは `anyOf` として配信される。
describe('a schema inside another one', () => {
  it('states the same inside an array, a record, a combinator and a list of types', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/inside']).toStrictEqual({
      post: {
        operationId: 'inside',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  list: { type: 'array', items: { type: 'integer', format: 'int32' } },
                  map: {
                    type: 'object',
                    additionalProperties: { type: 'number', multipleOf: 0.5 },
                  },
                  all: { type: 'integer', format: 'int32', description: 'A count.' },
                  any: {
                    anyOf: [
                      { type: 'integer', format: 'int32' },
                      { type: 'string', format: 'hostname' },
                    ],
                  },
                  either: {
                    anyOf: [
                      { type: 'number', format: 'double', multipleOf: 0.5 },
                      { type: 'boolean' },
                    ],
                  },
                  item: { $ref: '#/components/schemas/Item' },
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

// A parameter stated its schema already, and is served as it was. A response header is a
// schema like any other: `X-Total` and `X-Ratio` were served as `type: number` alone. So
// was `count` of the component, whose `step` had no `multipleOf` and whose `email` no
// format.
// パラメータはもとから自身のスキーマを記述しており、従来どおりに配信される。レスポンス
// ヘッダーは、他と同じスキーマである。`X-Total` と `X-Ratio` は、`type: number` だけで配信
// されていた。コンポーネントの `count` も同様であり、`step` には `multipleOf` がなく、
// `email` にはフォーマットがなかった。
describe('parameters, response headers and a component', () => {
  it('states the schema of each parameter and of each response header', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/items/{id}']).toStrictEqual({
      get: {
        operationId: 'item',
        parameters: [
          { schema: { type: 'integer', format: 'int32' }, required: true, name: 'id', in: 'path' },
          {
            schema: { type: 'integer', format: 'int32', minimum: 1 },
            required: false,
            name: 'limit',
            in: 'query',
          },
          {
            schema: { type: 'string', format: 'hostname' },
            required: false,
            name: 'host',
            in: 'query',
          },
          {
            schema: { type: 'number', format: 'float', multipleOf: 0.5 },
            required: false,
            name: 'X-Ratio',
            in: 'header',
          },
        ],
        responses: {
          200: {
            description: 'OK',
            headers: {
              'X-Total': {
                schema: { type: 'integer', format: 'int32', description: 'The number of items.' },
                required: false,
                description: 'The number of items.',
              },
              'X-Ratio': {
                schema: { type: 'number', format: 'float', multipleOf: 0.5 },
                required: false,
              },
            },
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Item' } } },
          },
        },
      },
    })
  })

  it('states the schemas of a component', () => {
    const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 't', version: '1' } })
    expect(doc.components).toStrictEqual({
      schemas: {
        Item: {
          type: 'object',
          properties: {
            count: { type: 'integer', format: 'int32' },
            step: { type: 'number', multipleOf: 0.5 },
            email: { type: 'string', format: 'email', maxLength: 50 },
          },
          required: [],
        },
      },
      parameters: {},
    })
  })
})

// An OpenAPI 3.0 document says the same. A string and a number state no `type`, so the
// document writes `null` in the form of the version it is asked for: `nullable: true`
// here, a list of types in 3.1.
//
// An int32 states its `type`, and a stated keyword is written as it is, whichever version
// is asked for: `maybe` and `above` of `/integers` have the forms the source has, a list of
// types and a number for an exclusive bound, and are not asserted here. An int64, a file
// and a schema with `x-catch` state their `type` the same way.
//
// OpenAPI 3.0 のドキュメントも、同じ内容を示す。文字列と number は `type` を記述しないので、
// ドキュメントは `null` を、求められたバージョンの形式で書き出す。ここでは `nullable: true`
// であり、3.1 では型のリストである。
//
// int32 は `type` を記述する。記述されたキーワードは、どのバージョンが求められても、その
// まま書き出される。`/integers` の `maybe` と `above` は、元のドキュメントの形式(型のリストと、
// 数値で書かれた排他的境界)を持つので、ここでは検証しない。int64、ファイル、`x-catch` を持つ
// スキーマも、同じ方法で `type` を記述する。
describe('an OpenAPI 3.0 document', () => {
  it('states a number the same way, with nullable: true', () => {
    const doc = app.getOpenAPIDocument({ openapi: '3.0.3', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/numbers']).toStrictEqual({
      post: {
        operationId: 'numbers',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  step: { type: 'number', multipleOf: 0.5 },
                  fives: { type: 'integer', multipleOf: 5 },
                  ratio: { type: 'number', format: 'float' },
                  price: { type: 'number', format: 'double', minimum: 0 },
                  single: { type: 'number', format: 'float32' },
                  wide: { type: 'number', format: 'float64' },
                  maybe: { type: 'number', nullable: true, format: 'float', multipleOf: 0.25 },
                  coerced: { type: 'number', format: 'float', minimum: 1, maximum: 10 },
                  preset: { type: 'number', format: 'double', default: 1.5 },
                  plain: { type: 'number', minimum: 0, maximum: 1 },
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

  it('states a format behind a pipe the same way, with nullable: true', () => {
    const doc = app.getOpenAPIDocument({ openapi: '3.0.3', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/transformed']).toStrictEqual({
      post: {
        operationId: 'transformed',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string', format: 'email', maxLength: 50 },
                  host: { type: 'string', format: 'hostname', minLength: 1, maxLength: 63 },
                  handle: {
                    type: 'string',
                    format: 'email',
                    minLength: 3,
                    pattern: '^[a-z@.]+$',
                  },
                  maybe: { type: 'string', nullable: true, format: 'email' },
                  plain: { type: 'string', maxLength: 5 },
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

  it('states an int32 inside another schema the same way', () => {
    const doc = app.getOpenAPIDocument({ openapi: '3.0.3', info: { title: 't', version: '1' } })
    expect(doc.paths?.['/inside']).toStrictEqual({
      post: {
        operationId: 'inside',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  list: { type: 'array', items: { type: 'integer', format: 'int32' } },
                  map: {
                    type: 'object',
                    additionalProperties: { type: 'number', multipleOf: 0.5 },
                  },
                  all: { type: 'integer', format: 'int32', description: 'A count.' },
                  any: {
                    anyOf: [
                      { type: 'integer', format: 'int32' },
                      { type: 'string', format: 'hostname' },
                    ],
                  },
                  either: {
                    anyOf: [
                      { type: 'number', format: 'double', multipleOf: 0.5 },
                      { type: 'boolean' },
                    ],
                  },
                  item: { $ref: '#/components/schemas/Item' },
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

  it('states the schemas of a component the same way', () => {
    const doc = app.getOpenAPIDocument({ openapi: '3.0.3', info: { title: 't', version: '1' } })
    expect(doc.components).toStrictEqual({
      schemas: {
        Item: {
          type: 'object',
          properties: {
            count: { type: 'integer', format: 'int32' },
            step: { type: 'number', multipleOf: 0.5 },
            email: { type: 'string', format: 'email', maxLength: 50 },
          },
          required: [],
        },
      },
      parameters: {},
    })
  })
})
