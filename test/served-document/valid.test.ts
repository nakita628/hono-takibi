// The generated routes state in `.openapi()` what the served document does not read off a
// number, an integer or a string (#751): `type: integer` for an int32, `multipleOf`, a
// format, and the checks that stand behind a pipe. A statement is for the document alone.
// The schema beside it takes and refuses what the source document says, as it did before
// the statement was written.
//
// 生成されたルートは、配信されるドキュメントが数値、整数、文字列から読み取らない内容を
// `.openapi()` に記述する(#751)。int32 の `type: integer`、`multipleOf`、フォーマット、パイプの
// 後ろにある検証がこれにあたる。この記述は、ドキュメントのためだけのものである。横にある
// スキーマは、記述が書かれる前と同じく、元のドキュメントのとおりに値を受理し、拒否する。
//
// How to read a test / テストの読み方:
//   Every route answers 200 when the generated schema accepted the request, and 422 with
//   `{ issues: [...] }`, the path of every issue, when it did not.
//   すべてのルートは、生成されたスキーマがリクエストを受理した場合は 200 を、受理しなかった
//   場合は 422 と `{ issues: [...] }`(各 issue のパス)を返す。
//
// Routes / ルート:
//   /integers     `int32` and `uint32` / `int32` と `uint32`
//   /numbers      `multipleOf` and the formats of a number / `multipleOf` と number のフォーマット
//   /formats      the formats of a string / 文字列のフォーマット
//   /transformed  a format a transform is read before / 前に変換が置かれるフォーマット
//   /inside       the same schemas inside another one / 別のスキーマの内側にある、同じスキーマ
//   /items/{id}   parameters / パラメータ
//
// This file holds the requests that are accepted. Each answers 200.
// このファイルには、受理されるリクエストをまとめている。いずれも 200 を返す。
//
// Contents / 目次:
//   - integers: int32 and uint32
//   - numbers: multipleOf and the formats of a number
//   - formats: the formats of a string
//   - transformed: a format a transform is read before
//   - inside: the same schemas inside another one
//   - parameters: an int32 in the path, the query and a header
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// An int32 is an integer from -2147483648 to 2147483647, a uint32 one from 0 to 4294967295.
// The bounds, the multiple, the enum and the const of the source hold beside the format.
// int32 は -2147483648 から 2147483647 までの整数、uint32 は 0 から 4294967295 までの整数で
// ある。元のドキュメントの境界、倍数、enum、const は、フォーマットとともに成り立つ。
describe('integers: int32 and uint32', () => {
  it('count accepts an integer', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('count accepts the largest int32', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":2147483647}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('count accepts the smallest int32', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":-2147483648}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('index accepts the largest uint32', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"index":4294967295}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('page accepts its minimum and its maximum', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"page":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('above accepts a value between its exclusive bounds', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"above":5}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('even accepts a multiple of 2', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"even":4}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('size accepts a body that leaves it out', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('maybe accepts null', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('level accepts a member of the enum', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"level":2}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('version accepts the const', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"version":2}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('coerced accepts text that spells an integer', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"coerced":"5"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('big accepts an integer', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"big":1}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A number is checked against its multiple and its format: a `float` is a number a single
// precision float can hold.
// number は、倍数とフォーマットに対して検証される。`float` は、単精度浮動小数点数で表せる
// 数値である。
describe('numbers: multipleOf and the formats of a number', () => {
  it('step accepts a multiple of 0.5', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"step":1.5}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('fives accepts a multiple of 5', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"fives":10}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('ratio accepts a float', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ratio":1.5}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('price accepts its minimum', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"price":0}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('maybe accepts null', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('maybe accepts a multiple of 0.25', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":0.75}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('coerced accepts text that spells a number', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"coerced":"2.5"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('plain accepts a number within its bounds', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"plain":0.5}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A format checks the text it names, whatever word the document serves it in.
// フォーマットは、ドキュメントがどの語で配信するかにかかわらず、その名前のテキストを検証
// する。
describe('formats: the formats of a string', () => {
  it('hostname accepts a host name', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"hostname":"example.com"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('ipv4 accepts an IPv4 address', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ipv4":"192.168.0.1"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('ipv6 accepts an IPv6 address', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ipv6":"::1"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('cidrv4 accepts an IPv4 range', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"cidrv4":"10.0.0.0/8"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('url accepts a URL', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"url":"https://example.com/a"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('uuidv4 accepts a UUID of version 4', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"uuidv4":"9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('hex accepts hexadecimal text', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"hex":"0af9"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('hash accepts a SHA-256 digest', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"hash":"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('lower accepts text in upper case', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"lower":"ABC"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('password accepts text of its minimum length', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"password":"12345678"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('day accepts a date', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"day":"2026-12-27"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('maybe accepts null', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('preset accepts a body that leaves it out', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// The transform is applied first, and the format, the lengths and the pattern are checked
// on what it returns.
// 先に変換が適用され、フォーマット、長さ、パターンは、変換の結果に対して検証される。
describe('transformed: a format a transform is read before', () => {
  it('email accepts an address in upper case', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"email":"A@Example.COM"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('host accepts a host name with spaces around it', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"host":"  example.com  "}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('handle accepts an address the pattern matches', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"handle":"a@b.co"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('maybe accepts null', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":null}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('plain accepts text of its maximum length', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"plain":"ABCDE"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// The same checks hold for the items of an array, the values of a record, the members of a
// combinator, each type of a list of types, and the properties of a component.
// 同じ検証は、配列の要素、レコードの値、コンビネーターのメンバー、型のリストの各型、
// コンポーネントのプロパティに対しても成り立つ。
describe('inside: the same schemas inside another one', () => {
  it('list accepts integers', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[1,2]}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('map accepts multiples of 0.5', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"map":{"a":1.5,"b":2}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('all accepts an integer', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"all":3}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('any accepts an integer', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"any":5}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('any accepts a host name', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"any":"example.com"}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('either accepts a multiple of 0.5', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"either":1.5}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('either accepts a boolean', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"either":true}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })

  it('item accepts a component', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"item":{"count":1,"step":0.5,"email":"A@B.CO"}}',
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ ok: true })
  })
})

// A parameter arrives as text, and is read as a number before it is checked.
// パラメータはテキストとして届き、検証の前に数値として読み取られる。
describe('parameters: an int32 in the path, the query and a header', () => {
  it('id accepts an integer', async () => {
    const res = await app.request('/items/5')
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ count: 1 })
  })

  it('limit accepts its minimum', async () => {
    const res = await app.request('/items/5?limit=1')
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ count: 1 })
  })

  it('host accepts a host name', async () => {
    const res = await app.request('/items/5?host=example.com')
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ count: 1 })
  })

  it('X-Ratio accepts a multiple of 0.5', async () => {
    const res = await app.request('/items/5', { headers: { 'X-Ratio': '1.5' } })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ count: 1 })
  })
})
