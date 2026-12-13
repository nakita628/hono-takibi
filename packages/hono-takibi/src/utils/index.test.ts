import { describe, expect, it } from 'vite-plus/test'

import { isHttpMethod, isRecord } from '../guard/index.js'
import {
  bigintLiteral,
  canonicalJson,
  capitalize,
  cyclicNodes,
  ensureSuffix,
  escapeHtml,
  escapeRegexLiteral,
  makeBarrel,
  makeStringLiteral,
  normalizeTypes,
  renderNamedImport,
  requestParamsArray,
  statusCodeToNumber,
  toHonoPath,
  uncapitalize,
  uncapitalizeWord,
  zodToOpenAPISchema,
} from './index.js'

describe('utils', () => {
  // normalizeTypes
  describe('normalizeTypes', () => {
    it('should return empty array if type is undefined', () => {
      expect(normalizeTypes(undefined)).toStrictEqual([])
    })
    it('should wrap string type in array', () => {
      expect(normalizeTypes('string')).toStrictEqual(['string'])
    })
    it('should return the array as is if already array', () => {
      expect(normalizeTypes(['string', 'null'])).toStrictEqual(['string', 'null'])
    })
    it('should wrap number type in array', () => {
      expect(normalizeTypes('number')).toStrictEqual(['number'])
    })
    it('should handle "null" as string', () => {
      expect(normalizeTypes('null')).toStrictEqual(['null'])
    })
    it('should handle mixed type array', () => {
      expect(normalizeTypes(['integer', 'null'])).toStrictEqual(['integer', 'null'])
    })
  })
  // isRecord
  describe('isRecord Test', () => {
    it.concurrent.each([
      [{ key: 'value' }, true],
      [{ type: 'object' }, true],
      [[], false],
      [{}, true],
      [null, false],
      [undefined, false],
      ['string', false],
      [123, false],
      [true, false],
    ])('isRecord(%j) -> %s', (input, expected) => {
      expect(isRecord(input)).toBe(expected)
    })
  })
  // isHttpMethod
  describe('isHttpMethod Test', () => {
    it.concurrent.each([
      ['get', true],
      ['post', true],
      ['put', true],
      ['delete', true],
      ['patch', true],
      ['head', true],
      ['options', true],
      ['trace', true],
      ['invalidMethod', false],
    ])(`isHttpMethod('%s') -> %s`, (method, expected) => {
      expect(isHttpMethod(method)).toBe(expected)
    })
  })
  // methodPath
  // The path @hono/zod-openapi registers: only a parameter that opens a segment is converted.
  describe('toHonoPath', () => {
    it.concurrent.each([
      ['/', '/'],
      ['/users/{id}', '/users/:id'],
      ['/users/{userId}/posts/{postId}', '/users/:userId/posts/:postId'],
      ['/api/v{version}/items/{id}', '/api/v{version}/items/:id'],
      ['/{section}.{format}', '/:section.{format}'],
      ['/files/{name}/', '/files/:name/'],
    ])('toHonoPath(%s) → %s', (input, expected) => {
      expect(toHonoPath(input)).toBe(expected)
    })
  })
  // requestParamsArray
  describe('requestParamsArray', () => {
    it.concurrent.each([
      [
        {
          query: { id: 'z.string()' },
          params: { id: 'z.string()' },
        },
        ['query:z.object({id:z.string()})', 'params:z.object({id:z.string()})'],
      ],
      [
        { path: { petId: 'z.int64().openapi({ example: 198772 })' } },
        ['params:z.object({petId:z.int64().openapi({ example: 198772 })})'],
      ],
    ])('requestParamsArray(%o) -> %o', (input, expected) => {
      expect(requestParamsArray(input)).toStrictEqual(expected)
    })

    it.concurrent('maps header section to headers key', () => {
      const result = requestParamsArray({
        header: { 'X-API-Key': 'z.string()' },
      })
      expect(result).toStrictEqual(['headers:z.object({X-API-Key:z.string()})'])
    })

    it.concurrent('maps cookie section to cookies key', () => {
      const result = requestParamsArray({
        cookie: { session: 'z.string()' },
      })
      expect(result).toStrictEqual(['cookies:z.object({session:z.string()})'])
    })

    it.concurrent('filters out empty sections', () => {
      const result = requestParamsArray({
        query: { page: 'z.string()' },
        path: {},
      })
      expect(result).toStrictEqual(['query:z.object({page:z.string()})'])
    })

    it.concurrent('handles multiple fields in one section', () => {
      const result = requestParamsArray({
        query: { page: 'z.string()', limit: 'z.number()' },
      })
      expect(result).toStrictEqual(['query:z.object({page:z.string(),limit:z.number()})'])
    })

    it.concurrent('returns empty array for all empty sections', () => {
      const result = requestParamsArray({
        query: {},
        path: {},
        header: {},
      })
      expect(result).toStrictEqual([])
    })

    it.concurrent('handles all four section types simultaneously', () => {
      const result = requestParamsArray({
        query: { page: 'z.string()' },
        path: { id: 'z.string()' },
        header: { 'X-Token': 'z.string()' },
        cookie: { session: 'z.string()' },
      })
      expect(result).toStrictEqual([
        'query:z.object({page:z.string()})',
        'params:z.object({id:z.string()})',
        'headers:z.object({X-Token:z.string()})',
        'cookies:z.object({session:z.string()})',
      ])
    })
  })
  // uncapitalize
  describe('uncapitalize', () => {
    it.concurrent.each([
      ['test', 'test'],
      ['Test', 'test'],
      ['TEST', 'tEST'],
      ['', ''],
    ])(`uncapitalize('%s') -> '%s'`, (input, expected) => {
      expect(uncapitalize(input)).toBe(expected)
    })
  })

  describe('uncapitalizeWord', () => {
    it.concurrent.each([
      ['users', 'users'],
      ['Users', 'users'],
      ['TEST', 'test'],
      ['APIKeys', 'apiKeys'],
      ['ZodOpenAPIHono', 'zodOpenAPIHono'],
      ['HonoX', 'honoX'],
      ['API2', 'api2'],
      ['', ''],
    ])(`uncapitalizeWord('%s') -> '%s'`, (input, expected) => {
      expect(uncapitalizeWord(input)).toBe(expected)
    })
  })
  // makeBarrel
  describe('makeBarrel', () => {
    it.concurrent('generates single export statement', () => {
      const result = makeBarrel({ User: {} })
      expect(result).toBe(`export * from './user'\n`)
    })

    it.concurrent('generates multiple export statements sorted alphabetically', () => {
      const result = makeBarrel({ User: {}, Admin: {}, Post: {} })
      expect(result).toBe(`export * from './admin'
export * from './post'
export * from './user'
`)
    })

    it.concurrent('handles PascalCase keys with uncapitalize', () => {
      const result = makeBarrel({ UserProfile: {} })
      expect(result).toBe(`export * from './userProfile'\n`)
    })

    it.concurrent('returns only newline for empty object', () => {
      const result = makeBarrel({})
      expect(result).toBe('\n')
    })

    it.concurrent('handles single lowercase key', () => {
      const result = makeBarrel({ user: {} })
      expect(result).toBe(`export * from './user'\n`)
    })
  })
  // ensureSuffix
  describe('ensureSuffix', () => {
    it.concurrent.each([
      ['test', 'Example', 'testExample'],
      ['Test', 'Link', 'TestLink'],
      ['TEST', 'Response', 'TESTResponse'],
      ['', 'Example', 'Example'],
    ])(`ensureSuffix('%s', '%s') -> '%s'`, (input, suffix, expected) => {
      expect(ensureSuffix(input, suffix)).toBe(expected)
    })
  })
  describe('canonicalJson', () => {
    it.concurrent.each([
      [{ b: 2, a: 1 }, '{"a":1,"b":2}'],
      [{ a: { d: [{ z: 1, y: 2 }], c: null } }, '{"a":{"c":null,"d":[{"y":2,"z":1}]}}'],
      [[2, 1], '[2,1]'],
      ['x', '"x"'],
    ])('canonicalJson(%o) -> %s', (value, expected) => {
      expect(canonicalJson(value)).toBe(expected)
    })
  })
  // renderNamedImport
  describe('renderNamedImport', () => {
    it.concurrent('generates import statement with single name', () => {
      expect(renderNamedImport(['UserSchema'], './schemas')).toBe(
        "import{UserSchema}from'./schemas'",
      )
    })

    it.concurrent('generates import statement with multiple names', () => {
      expect(renderNamedImport(['UserSchema', 'PostSchema'], './schemas')).toBe(
        "import{UserSchema,PostSchema}from'./schemas'",
      )
    })

    it.concurrent('deduplicates names', () => {
      expect(renderNamedImport(['UserSchema', 'UserSchema', 'PostSchema'], './schemas')).toBe(
        "import{UserSchema,PostSchema}from'./schemas'",
      )
    })

    it.concurrent('returns empty string for empty array', () => {
      expect(renderNamedImport([], './schemas')).toBe('')
    })
  })
  // capitalize
  describe('capitalize', () => {
    it.concurrent.each([
      ['hello', 'Hello'],
      ['Hello', 'Hello'],
      ['abc', 'Abc'],
      ['', ''],
      ['a', 'A'],
    ])(`capitalize('%s') -> '%s'`, (input, expected) => {
      expect(capitalize(input)).toBe(expected)
    })
  })
  // zodToOpenAPISchema
  describe('zodToOpenAPISchema Test', () => {
    // #1: exportSchema=true, exportType=true
    it.concurrent('zodToOpenAPISchema --export-schema true --export-type true', () => {
      const result = zodToOpenAPISchema('TestSchema', 'z.object({test:z.string()})', true, true)
      const expected = `export const TestSchema=z.object({test:z.string()}).openapi('Test')\n\nexport type Test=z.infer<typeof TestSchema>`
      expect(result).toBe(expected)
    })
    // #2: exportSchema=true, exportType=false
    it.concurrent('zodToOpenAPISchema --export-schema true --export-type false', () => {
      const result = zodToOpenAPISchema('TestSchema', 'z.object({test:z.string()})', true, false)
      const expected = `export const TestSchema=z.object({test:z.string()}).openapi('Test')`
      expect(result).toBe(expected)
    })
    // #3: exportSchema=false, exportType=true
    it.concurrent('zodToOpenAPISchema --export-schema false --export-type true', () => {
      const result = zodToOpenAPISchema('TestSchema', 'z.object({test:z.string()})', false, true)
      const expected = `const TestSchema=z.object({test:z.string()}).openapi('Test')\n\nexport type Test=z.infer<typeof TestSchema>`
      expect(result).toBe(expected)
    })
    // #4: exportSchema=false, exportType=false
    it.concurrent('zodToOpenAPISchema --export-schema false --export-type false', () => {
      const result = zodToOpenAPISchema('TestSchema', 'z.object({test:z.string()})', false, false)
      const expected = `const TestSchema=z.object({test:z.string()}).openapi('Test')`
      expect(result).toBe(expected)
    })
    // #5: a schema that is readonly already arrives so; the wrapper adds nothing around it
    it.concurrent('zodToOpenAPISchema writes a readonly schema as it is', () => {
      const result = zodToOpenAPISchema(
        'TestSchema',
        'z.object({test:z.string()}).readonly()',
        true,
        true,
      )
      const expected = `export const TestSchema=z.object({test:z.string()}).readonly().openapi('Test')\n\nexport type Test=z.infer<typeof TestSchema>`
      expect(result).toBe(expected)
    })
    // #6: no `.readonly()` is put around a scalar: a branded one would lose its primitive
    it.concurrent('zodToOpenAPISchema wraps no scalar in readonly', () => {
      const result = zodToOpenAPISchema('SkipSchema', 'z.number().brand<"Skip">()', false, false)
      const expected = `const SkipSchema=z.number().brand<"Skip">().openapi('Skip')`
      expect(result).toBe(expected)
    })
    // #7: notComponentSchema=true (no .openapi() suffix)
    it.concurrent('zodToOpenAPISchema with notComponentSchema skips openapi call', () => {
      const result = zodToOpenAPISchema(
        'IdParamsSchema',
        'z.object({id:z.string()})',
        true,
        false,
        true,
      )
      const expected = 'export const IdParamsSchema=z.object({id:z.string()})'
      expect(result).toBe(expected)
    })
    // #8: notComponentSchema=true with exportType
    it.concurrent('zodToOpenAPISchema with notComponentSchema and type export', () => {
      const result = zodToOpenAPISchema(
        'IdParamsSchema',
        'z.object({id:z.string()})',
        true,
        true,
        true,
      )
      const expected =
        'export const IdParamsSchema=z.object({id:z.string()})\n\nexport type IdParams=z.infer<typeof IdParamsSchema>'
      expect(result).toBe(expected)
    })
    // #9: notComponentSchema=true with a readonly schema
    it.concurrent('zodToOpenAPISchema with notComponentSchema keeps a readonly schema', () => {
      const result = zodToOpenAPISchema(
        'HeaderSchema',
        'z.object({auth:z.string()}).readonly()',
        true,
        false,
        true,
      )
      const expected = 'export const HeaderSchema=z.object({auth:z.string()}).readonly()'
      expect(result).toBe(expected)
    })
    // #10: complex schema name with nested suffix stripping
    it.concurrent('zodToOpenAPISchema strips only trailing Schema for type name', () => {
      const result = zodToOpenAPISchema(
        'UserProfileSchema',
        'z.object({name:z.string()})',
        true,
        true,
      )
      const expected = `export const UserProfileSchema=z.object({name:z.string()}).openapi('UserProfile')\n\nexport type UserProfile=z.infer<typeof UserProfileSchema>`
      expect(result).toBe(expected)
    })
  })

  describe('escapeRegexLiteral', () => {
    it('leaves a value without forward slashes unchanged', () => {
      expect(escapeRegexLiteral('^https?$')).toBe('^https?$')
    })

    it('escapes an unescaped forward slash', () => {
      expect(escapeRegexLiteral('a/b')).toBe('a\\/b')
    })

    it('leaves an already-escaped forward slash untouched', () => {
      expect(escapeRegexLiteral('a\\/b')).toBe('a\\/b')
    })

    it('neutralizes a literal-breakout injection by escaping every unescaped slash', () => {
      expect(escapeRegexLiteral('x/}); evil(); z.string({a:/y')).toBe(
        'x\\/}); evil(); z.string({a:\\/y',
      )
    })

    it('escapes a slash that follows an escaped backslash', () => {
      expect(escapeRegexLiteral('a\\\\/b')).toBe('a\\\\\\/b')
    })

    it('neutralizes a breakout that hides the slash behind an escaped backslash', () => {
      // `\\/` used to pass the look-behind: the literal ended at the slash and the
      // rest ran as code once the `u` flag made the tail `(2/u)` parse.
      const escaped = escapeRegexLiteral('\\p{L}\\\\/);globalThis.pwned=true;(2')
      expect(escaped).toBe('\\p{L}\\\\\\/);globalThis.pwned=true;(2')
    })

    it('keeps an escaped slash as one escape', () => {
      expect(escapeRegexLiteral('a\\/b\\\\\\/c')).toBe('a\\/b\\\\\\/c')
    })

    it('rewrites line terminators, which a regex literal cannot contain', () => {
      expect(escapeRegexLiteral('a\nb\rc\u2028d\u2029e')).toBe('a\\nb\\rc\\u2028d\\u2029e')
    })

    it('rewrites an escaped line terminator to its escape sequence', () => {
      expect(escapeRegexLiteral('a\\\nb')).toBe('a\\nb')
    })

    it('doubles a trailing lone backslash so it cannot escape the closing slash', () => {
      expect(escapeRegexLiteral('a\\')).toBe('a\\\\')
    })
  })

  describe('makeStringLiteral', () => {
    it.concurrent.each([
      ['X-API-Key', "'X-API-Key'"],
      ["it's", "'it\\'s'"],
      ['a\\b', "'a\\\\b'"],
      ['a\nb', "'a\\nb'"],
      ["x'); evil(); ('", "'x\\'); evil(); (\\''"],
    ])('makeStringLiteral(%j) -> %s', (input, expected) => {
      expect(makeStringLiteral(input)).toBe(expected)
    })
  })

  describe('escapeHtml', () => {
    it('leaves a value without HTML special characters unchanged', () => {
      expect(escapeHtml('My API')).toBe('My API')
    })

    it('escapes an ampersand (e.g. a URL query separator)', () => {
      expect(escapeHtml('a?x=1&y=2')).toBe('a?x=1&amp;y=2')
    })

    it('escapes angle brackets, ampersand, and double quote (attribute breakout)', () => {
      expect(escapeHtml('"><script>')).toBe('&quot;&gt;&lt;script&gt;')
    })

    it('does not escape a single quote', () => {
      expect(escapeHtml("Bob's API")).toBe("Bob's API")
    })

    it('escapes ampersand before producing entities (no double escaping)', () => {
      expect(escapeHtml('<')).toBe('&lt;')
    })
  })

  describe('statusCodeToNumber', () => {
    it('parses an explicit numeric status code', () => {
      expect(statusCodeToNumber('200')).toBe(200)
    })

    it('parses 201 and 204', () => {
      expect(statusCodeToNumber('201')).toBe(201)
      expect(statusCodeToNumber('204')).toBe(204)
    })

    it('parses a 4xx/5xx numeric status code', () => {
      expect(statusCodeToNumber('404')).toBe(404)
      expect(statusCodeToNumber('500')).toBe(500)
    })

    it('maps default to 200', () => {
      expect(statusCodeToNumber('default')).toBe(200)
    })

    it('maps a wildcard range to its hundreds boundary', () => {
      expect(statusCodeToNumber('2XX')).toBe(200)
      expect(statusCodeToNumber('4XX')).toBe(400)
      expect(statusCodeToNumber('5XX')).toBe(500)
    })

    it('treats a lowercase wildcard the same as uppercase', () => {
      expect(statusCodeToNumber('2xx')).toBe(200)
    })
  })

  describe('cyclicNodes', () => {
    it('should return empty set for an empty graph', () => {
      expect(cyclicNodes(new Map())).toStrictEqual(new Set())
    })

    it('should return empty set for an acyclic chain', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['B']],
            ['B', ['C']],
            ['C', []],
          ]),
        ),
      ).toStrictEqual(new Set())
    })

    it('should detect a self-loop', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['A']],
            ['B', ['A']],
          ]),
        ),
      ).toStrictEqual(new Set(['A']))
    })

    it('should detect a two-node cycle', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['B']],
            ['B', ['A']],
          ]),
        ),
      ).toStrictEqual(new Set(['A', 'B']))
    })

    it('should exclude a node that only points into a cycle', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['B']],
            ['B', ['C']],
            ['C', ['B']],
          ]),
        ),
      ).toStrictEqual(new Set(['B', 'C']))
    })

    it('should detect a three-node cycle and exclude a branch out of it', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['B']],
            ['B', ['C']],
            ['C', ['A', 'D']],
            ['D', []],
          ]),
        ),
      ).toStrictEqual(new Set(['A', 'B', 'C']))
    })

    it('should ignore edges to nodes that do not exist in the graph', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['Missing']],
            ['B', ['A']],
          ]),
        ),
      ).toStrictEqual(new Set())
    })

    it('should detect two independent cycles', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['B']],
            ['B', ['A']],
            ['C', ['D']],
            ['D', ['C']],
            ['E', []],
          ]),
        ),
      ).toStrictEqual(new Set(['A', 'B', 'C', 'D']))
    })

    it('should return empty set for a diamond DAG (shared successor is not a cycle)', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['B', 'C']],
            ['B', ['D']],
            ['C', ['D']],
            ['D', []],
          ]),
        ),
      ).toStrictEqual(new Set())
    })

    it('should keep a cycle intact and exclude a later node that cross-edges into it', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['B']],
            ['B', ['A']],
            ['C', ['A']],
          ]),
        ),
      ).toStrictEqual(new Set(['A', 'B']))
    })

    it('should detect a self-loop alongside a separate multi-node cycle', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['A']],
            ['B', ['C']],
            ['C', ['B']],
          ]),
        ),
      ).toStrictEqual(new Set(['A', 'B', 'C']))
    })

    it('should include a self-looping branch node hanging off a cycle', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['B']],
            ['B', ['C']],
            ['C', ['A', 'D']],
            ['D', ['D']],
          ]),
        ),
      ).toStrictEqual(new Set(['A', 'B', 'C', 'D']))
    })

    it('should detect two cycles connected by a one-way bridge', () => {
      expect(
        cyclicNodes(
          new Map([
            ['A', ['B']],
            ['B', ['A', 'C']],
            ['C', ['D']],
            ['D', ['C']],
          ]),
        ),
      ).toStrictEqual(new Set(['A', 'B', 'C', 'D']))
    })

    it('should return empty set for a 10000-node linear chain without stack overflow', () => {
      const chainEntries: [string, string[]][] = Array.from({ length: 10_000 }, (_, i) => [
        `N${i}`,
        i + 1 < 10_000 ? [`N${i + 1}`] : [],
      ])
      expect(cyclicNodes(new Map(chainEntries))).toStrictEqual(new Set())
    })

    it('should detect all nodes of a 10000-node ring without stack overflow', () => {
      const ringEntries: [string, string[]][] = Array.from({ length: 10_000 }, (_, i) => [
        `N${i}`,
        [`N${(i + 1) % 10_000}`],
      ])
      expect(cyclicNodes(new Map(ringEntries))).toStrictEqual(
        new Set(Array.from({ length: 10_000 }, (_, i) => `N${i}`)),
      )
    })
  })
})

// A number of the document as a bigint literal: the exact value the double holds, kept
// within the range of an int64 / uint64.
// ドキュメントの数値を bigint リテラルにする。double が保持する正確な値を、int64 / uint64 の
// 範囲に収めて書く。
describe('bigintLiteral (#600)', () => {
  it.concurrent.each([
    [5, 'int64', '5n'],
    [-5, 'int64', '-5n'],
    [2 ** 63, 'int64', '9223372036854775807n'],
    [-(2 ** 63), 'int64', '-9223372036854775808n'],
    [1e30, 'int64', '9223372036854775807n'],
    [2 ** 64, 'uint64', '18446744073709551615n'],
    [-1, 'uint64', '0n'],
    [2 ** 63, 'bigint', '9223372036854775808n'],
    [1e21, 'bigint', '1000000000000000000000n'],
    [5, undefined, '5n'],
  ])('bigintLiteral(%d, %s) is %s', (value, format, expected) => {
    expect(bigintLiteral(value, format)).toBe(expected)
  })
})
