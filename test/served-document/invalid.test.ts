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
// This file holds the requests that are rejected. Each answers 422, and the test asserts the
// path of every issue.
// このファイルには、拒否されるリクエストをまとめている。いずれも 422 を返し、
// テストでは各 issue のパスを検証する。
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
  it('count rejects a fraction', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":1.5}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['count'] })
  })

  it('count rejects an integer above the largest int32', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":2147483648}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['count'] })
  })

  it('count rejects an integer below the smallest int32', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":-2147483649}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['count'] })
  })

  it('count rejects text', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"count":"1"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['count'] })
  })

  it('index rejects a negative integer', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"index":-1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['index'] })
  })

  it('index rejects an integer above the largest uint32', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"index":4294967296}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['index'] })
  })

  it('page rejects a value below its minimum', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"page":0}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['page'] })
  })

  it('page rejects a value above its maximum', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"page":101}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['page'] })
  })

  it('above rejects its exclusive minimum', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"above":0}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['above'] })
  })

  it('above rejects its exclusive maximum', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"above":10}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['above'] })
  })

  it('even rejects an odd integer', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"even":3}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['even'] })
  })

  it('size rejects a fraction', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"size":20.5}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['size'] })
  })

  it('maybe rejects text', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['maybe'] })
  })

  it('level rejects a value outside the enum', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"level":4}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['level'] })
  })

  it('version rejects another value than the const', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"version":3}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['version'] })
  })

  it('coerced rejects text that spells a value below its minimum', async () => {
    const res = await app.request('/integers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"coerced":"0"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['coerced'] })
  })
})

// A number is checked against its multiple and its format: a `float` is a number a single
// precision float can hold.
// number は、倍数とフォーマットに対して検証される。`float` は、単精度浮動小数点数で表せる
// 数値である。
describe('numbers: multipleOf and the formats of a number', () => {
  it('step rejects a value that is no multiple of 0.5', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"step":1.2}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['step'] })
  })

  it('fives rejects a value that is no multiple of 5', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"fives":7}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['fives'] })
  })

  it('ratio rejects a number a float cannot hold', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ratio":1e39}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['ratio'] })
  })

  it('price rejects a value below its minimum', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"price":-1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['price'] })
  })

  it('maybe rejects a value that is no multiple of 0.25', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":0.3}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['maybe'] })
  })

  it('coerced rejects text that spells a value above its maximum', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"coerced":"11"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['coerced'] })
  })

  it('plain rejects a value above its maximum', async () => {
    const res = await app.request('/numbers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"plain":2}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['plain'] })
  })
})

// A format checks the text it names, whatever word the document serves it in.
// フォーマットは、ドキュメントがどの語で配信するかにかかわらず、その名前のテキストを検証
// する。
describe('formats: the formats of a string', () => {
  it('hostname rejects text with a space', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"hostname":"exa mple"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['hostname'] })
  })

  it('ipv4 rejects an IPv6 address', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ipv4":"::1"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['ipv4'] })
  })

  it('ipv6 rejects an IPv4 address', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"ipv6":"192.168.0.1"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['ipv6'] })
  })

  it('cidrv4 rejects an address with no prefix length', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"cidrv4":"10.0.0.0"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['cidrv4'] })
  })

  it('url rejects text that is no URL', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"url":"not a url"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['url'] })
  })

  it('uuidv4 rejects a UUID of version 1', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"uuidv4":"c232ab00-9414-11ec-b3c8-9f6bdeced846"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['uuidv4'] })
  })

  it('hex rejects text that is not hexadecimal', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"hex":"xyz"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['hex'] })
  })

  it('hash rejects text that is no SHA-256 digest', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"hash":"e3b0"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['hash'] })
  })

  it('lower rejects a number', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"lower":1}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['lower'] })
  })

  it('password rejects text below its minimum length', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"password":"short"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['password'] })
  })

  it('day rejects text that is no date', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"day":"not a date"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['day'] })
  })

  it('maybe rejects text that is no host name', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":"exa mple"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['maybe'] })
  })

  it('preset rejects text that is no IPv4 address', async () => {
    const res = await app.request('/formats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"preset":"::1"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['preset'] })
  })
})

// The transform is applied first, and the format, the lengths and the pattern are checked
// on what it returns.
// 先に変換が適用され、フォーマット、長さ、パターンは、変換の結果に対して検証される。
describe('transformed: a format a transform is read before', () => {
  it('email rejects text that is no address', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"email":"not an email"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['email'] })
  })

  it('email rejects an address above its maximum length', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"email":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@example.com"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['email'] })
  })

  it('host rejects text that is only spaces', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"host":"   "}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['host', 'host'] })
  })

  it('handle rejects an address the pattern does not match', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"handle":"A@b.co"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['handle'] })
  })

  it('maybe rejects text that is no address', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"maybe":"x"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['maybe'] })
  })

  it('plain rejects text above its maximum length', async () => {
    const res = await app.request('/transformed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"plain":"ABCDEF"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['plain'] })
  })
})

// The same checks hold for the items of an array, the values of a record, the members of a
// combinator, each type of a list of types, and the properties of a component.
// 同じ検証は、配列の要素、レコードの値、コンビネーターのメンバー、型のリストの各型、
// コンポーネントのプロパティに対しても成り立つ。
describe('inside: the same schemas inside another one', () => {
  it('list rejects a fraction', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"list":[1,1.5]}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['list.1'] })
  })

  it('map rejects a value that is no multiple of 0.5', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"map":{"a":1.2}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['map.a'] })
  })

  it('all rejects a fraction', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"all":1.5}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['all'] })
  })

  it('any rejects text that is no host name', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"any":"exa mple"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['any'] })
  })

  it('either rejects a value that is no multiple of 0.5', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"either":1.2}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['either'] })
  })

  it('item rejects a count that is a fraction', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"item":{"count":1.5}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['item.count'] })
  })

  it('item rejects a step that is no multiple of 0.5', async () => {
    const res = await app.request('/inside', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"item":{"step":0.3}}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['item.step'] })
  })
})

// A parameter arrives as text, and is read as a number before it is checked.
// パラメータはテキストとして届き、検証の前に数値として読み取られる。
describe('parameters: an int32 in the path, the query and a header', () => {
  it('id rejects a fraction', async () => {
    const res = await app.request('/items/1.5')
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['id'] })
  })

  it('id rejects text that spells no number', async () => {
    const res = await app.request('/items/abc')
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['id'] })
  })

  it('limit rejects a value below its minimum', async () => {
    const res = await app.request('/items/5?limit=0')
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['limit'] })
  })

  it('host rejects text that is no host name', async () => {
    const res = await app.request('/items/5?host=exa%20mple')
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['host'] })
  })

  it('X-Ratio rejects a value that is no multiple of 0.5', async () => {
    const res = await app.request('/items/5', { headers: { 'X-Ratio': '1.2' } })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['X-Ratio'] })
  })
})
