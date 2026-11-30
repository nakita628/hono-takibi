import { describe, expect, it } from 'vite-plus/test'

import { isHttpMethod, isRecord } from '../guard/index.js'
import {
  bigintLiteral,
  canonicalJson,
  capitalize,
  cyclicNodes,
  ensureSuffix,
  error,
  isArrowFunction,
  escapeHtml,
  escapeRegexLiteral,
  issueMessage,
  makeBarrel,
  makeInferRequestType,
  makeSafeKey,
  makeStringLiteral,
  methodPath,
  regexLiteral,
  routeName,
  normalizeTypes,
  renderNamedImport,
  requestParamsArray,
  statusCodeToNumber,
  toHonoPath,
  toIdentifierPascalCase,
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

  describe('methodPath', () => {
    it.concurrent.each([
      ['get', '/', 'get'],
      ['get', '/posts', 'getPosts'],
      ['get', '/posts/{id}', 'getPostsId'],
      ['get', '/user/profile', 'getUserProfile'],
      ['put', '/user/settings', 'putUserSettings'],
      ['get', '/user/preferences', 'getUserPreferences'],
      ['put', '/user/avatar', 'putUserAvatar'],
      ['get', '/user/followers', 'getUserFollowers'],
      ['get', '/user/following', 'getUserFollowing'],
      ['get', '/user/blocked', 'getUserBlocked'],
      ['post', '/auth/google', 'postAuthGoogle'],
      ['post', '/auth/facebook', 'postAuthFacebook'],
      ['post', '/auth/twitter', 'postAuthTwitter'],
      ['post', '/auth/github', 'postAuthGithub'],
      ['post', '/auth/2fa/enable', 'postAuth2faEnable'],
      ['post', '/auth/2fa/verify', 'postAuth2faVerify'],
      ['post', '/articles/draft', 'postArticlesDraft'],
      ['get', '/articles/published', 'getArticlesPublished'],
      ['get', '/articles/archived', 'getArticlesArchived'],
      ['post', '/media/upload', 'postMediaUpload'],
      ['get', '/media/gallery', 'getMediaGallery'],
      ['post', '/notifications/email', 'postNotificationsEmail'],
      ['post', '/notifications/push', 'postNotificationsPush'],
      ['put', '/notifications/settings', 'putNotificationsSettings'],
      ['post', '/payment/method', 'postPaymentMethod'],
      ['get', '/payment/history', 'getPaymentHistory'],
      ['get', '/subscription/plan', 'getSubscriptionPlan'],
      ['post', '/subscription/cancel', 'postSubscriptionCancel'],
      ['get', '/billing/address', 'getBillingAddress'],
      ['get', '/invoice/download/{id}', 'getInvoiceDownloadId'],
      ['get', '/analytics/daily', 'getAnalyticsDaily'],
      ['get', '/analytics/weekly', 'getAnalyticsWeekly'],
      ['get', '/analytics/monthly', 'getAnalyticsMonthly'],
      ['get', '/stats/overview', 'getStatsOverview'],
      ['get', '/admin/dashboard', 'getAdminDashboard'],
      ['get', '/admin/users', 'getAdminUsers'],
      ['get', '/admin/roles', 'getAdminRoles'],
      ['get', '/admin/permissions', 'getAdminPermissions'],
      ['get', '/admin/logs', 'getAdminLogs'],
      ['get', '/api/keys', 'getApiKeys'],
      ['get', '/api/usage', 'getApiUsage'],
      ['get', '/api/docs', 'getApiDocs'],
      ['post', '/webhooks', 'postWebhooks'],
      ['post', '/integration/slack', 'postIntegrationSlack'],
      ['post', '/integration/discord', 'postIntegrationDiscord'],
      ['post', '/integration/jira', 'postIntegrationJira'],
      ['post', '/integration/github', 'postIntegrationGithub'],
      ['get', '/emails/{email_id}', 'getEmailsEmailId'],
      ['get', '/emails/{email-id}', 'getEmailsEmailId'],
      ['get', '/emails/{email.id}', 'getEmailsEmailId'],
      // trailing slash paths
      ['get', '/posts/', 'getPostsIndex'],
      ['post', '/api/', 'postApiIndex'],
      ['get', '/api/reverseChiban/', 'getApiReverseChibanIndex'],
      ['get', '/users/{id}/', 'getUsersIdIndex'],
      // a segment with no letter or digit is named, so it tells two paths apart (#358)
      ['get', '/groups/{id}/epics', 'getGroupsIdEpics'],
      ['get', '/groups/{id}/-/epics', 'getGroupsIdDashEpics'],
      ['get', '/-/health', 'getDashHealth'],
      ['get', '/a/--/b', 'getADashDashB'],
      ['get', '/a/_/b', 'getAUnderscoreB'],
      ['get', '/a/./b', 'getADotB'],
      ['get', '/a/~/b', 'getATildeB'],
      ['get', '/a/@/b', 'getAAtB'],
      ['get', '/a/%7C/b', 'getA7CB'],
      ['get', '/a/|/b', 'getAU7CB'],
      ['get', '/-/', 'getDashIndex'],
    ])(`methodPath('%s', '%s') -> '%s'`, (method, path, expected) => {
      expect(methodPath(method, path)).toBe(expected)
    })
  })
  // regexLiteral (#370): a PCRE inline flag group becomes the flag; what does not compile is not written
  describe('regexLiteral', () => {
    it.concurrent('moves a leading inline flag group into the flags', () => {
      expect(regexLiteral('(?i)^(pay|details)$')).toStrictEqual({
        source: '^(pay|details)$',
        flags: 'i',
      })
      expect(regexLiteral('(?ims)a')).toStrictEqual({ source: 'a', flags: 'ims' })
      expect(regexLiteral('(?ii)a')).toStrictEqual({ source: 'a', flags: 'i' })
    })

    it.concurrent('asks for u where a Unicode property escape is used', () => {
      expect(regexLiteral('\\p{L}+')).toStrictEqual({ source: '\\p{L}+', flags: 'u' })
      expect(regexLiteral('(?i)\\p{L}+')).toStrictEqual({ source: '\\p{L}+', flags: 'iu' })
    })

    // #386: a PCRE hex escape in braces is the character it names, not `x{`
    it.concurrent('writes a hex escape in braces as a Unicode escape', () => {
      expect(regexLiteral(String.raw`^[\x00-\x{FFFF}]*$`)).toStrictEqual({
        source: String.raw`^[\x00-\uFFFF]*$`,
        flags: '',
      })
      expect(regexLiteral(String.raw`\x{41}\x{1F600}`)).toStrictEqual({
        source: String.raw`\u0041\u{1F600}`,
        flags: 'u',
      })
      expect(regexLiteral(String.raw`(?i)\x{e9}`)).toStrictEqual({
        source: String.raw`\u00E9`,
        flags: 'i',
      })
      // an escaped backslash before `x{` is a backslash, and what follows it is text
      expect(regexLiteral(String.raw`\\x{41}`)).toStrictEqual({
        source: String.raw`\\x{41}`,
        flags: '',
      })
      // no character has a code above U+10FFFF
      expect(regexLiteral(String.raw`\x{110000}`)).toBeUndefined()
    })

    // #408: a legacy octal escape is the character it names, which TypeScript spells in hex
    it.concurrent('writes an octal escape as a hex escape', () => {
      expect(regexLiteral(String.raw`[^/:|\000-\037]+`)).toStrictEqual({
        source: String.raw`[^/:|\x00-\x1f]+`,
        flags: '',
      })
      expect(regexLiteral(String.raw`\377\40\7`)).toStrictEqual({
        source: String.raw`\xff\x20\x07`,
        flags: '',
      })
      // `\400` is `\40` and a `0`; `\08` is NUL and an `8`
      expect(regexLiteral(String.raw`\400\08`)).toStrictEqual({
        source: String.raw`\x200\x008`,
        flags: '',
      })
      // a backreference names a group that is there; past the count it is an octal escape
      expect(regexLiteral(String.raw`(a)\1\2`)).toStrictEqual({
        source: String.raw`(a)\1\x02`,
        flags: '',
      })
      expect(regexLiteral(String.raw`(?:a)(?<n>b)(?<=c)\1\2`)).toStrictEqual({
        source: String.raw`(?:a)(?<n>b)(?<=c)\1\x02`,
        flags: '',
      })
      // inside a class there is no backreference
      expect(regexLiteral(String.raw`(a)[\1]`)).toStrictEqual({
        source: String.raw`(a)[\x01]`,
        flags: '',
      })
      // `\0` alone, `\8` and `\9`, and an escaped backslash before digits are left alone
      expect(regexLiteral(String.raw`\0\8\9\\12`)).toStrictEqual({
        source: String.raw`\0\8\9\\12`,
        flags: '',
      })
    })

    it.concurrent('answers undefined for what JavaScript cannot compile', () => {
      expect(regexLiteral('(?x)^a b$')).toBeUndefined()
      expect(regexLiteral('a++')).toBeUndefined()
      expect(regexLiteral('(?i)^(pay|details$')).toBeUndefined()
      expect(regexLiteral('[')).toBeUndefined()
    })

    it.concurrent('leaves a plain pattern as it is, with no flags', () => {
      expect(regexLiteral('^[0-9A-Z_]+$')).toStrictEqual({ source: '^[0-9A-Z_]+$', flags: '' })
      // a group that is not an inline flag group is part of the pattern
      expect(regexLiteral('(?:a|b)c')).toStrictEqual({ source: '(?:a|b)c', flags: '' })
      expect(regexLiteral('(?<name>a)')).toStrictEqual({ source: '(?<name>a)', flags: '' })
    })
  })
  // routeName (#368): two paths that make one name are told apart by their place
  describe('routeName', () => {
    const paths = {
      '/accounts/{account_id}/billable-usage': {},
      '/accounts/{account_id}/billable/usage': {},
      '/events/indicator-types': {},
      '/events/indicatorTypes': {},
      '/events/indicator_types': {},
      '/users': {},
    } as const

    it.concurrent('keeps the name of the first path and numbers the later ones', () => {
      expect(routeName('get', '/accounts/{account_id}/billable-usage', paths)).toBe(
        'getAccountsAccountIdBillableUsage',
      )
      expect(routeName('get', '/accounts/{account_id}/billable/usage', paths)).toBe(
        'getAccountsAccountIdBillableUsage2',
      )
      expect(routeName('get', '/events/indicator-types', paths)).toBe('getEventsIndicatorTypes')
      expect(routeName('get', '/events/indicatorTypes', paths)).toBe('getEventsIndicatorTypes2')
      expect(routeName('get', '/events/indicator_types', paths)).toBe('getEventsIndicatorTypes3')
    })

    it.concurrent('numbers by the path, so every method and an empty method agree', () => {
      expect(routeName('post', '/events/indicatorTypes', paths)).toBe('postEventsIndicatorTypes2')
      expect(routeName('', '/events/indicatorTypes', paths)).toBe('EventsIndicatorTypes2')
    })

    it.concurrent('is methodPath for a path that shares its name with none', () => {
      expect(routeName('get', '/users', paths)).toBe(methodPath('get', '/users'))
      expect(routeName('get', '/not/in/the/document', paths)).toBe('getNotInTheDocument')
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
  // makeSafeKey
  describe('makeSafeKey', () => {
    it.concurrent.each([
      // Valid identifiers (returned as-is)
      ['validName', 'validName'],
      ['_underscore', '_underscore'],
      ['$dollar', '$dollar'],
      ['camelCase123', 'camelCase123'],
      ['class', 'class'],
      ['function', 'function'],
      // Invalid identifiers (wrapped in single quotes)
      ['has space', "'has space'"],
      ['invalid-name', "'invalid-name'"],
      ['123startWithNumber', "'123startWithNumber'"],
      ['has.dot', "'has.dot'"],
      ['hyphen-ated', "'hyphen-ated'"],
      ['', "''"],
      [' ', "' '"],
      ['-', "'-'"],
      // Escape handling
      ["it's", "'it\\'s'"],
      ['line\nbreak', "'line\\nbreak'"],
      ['tab\there', "'tab\\there'"],
      ['return\rhere', "'return\\rhere'"],
      ['back\\slash', "'back\\\\slash'"],
      ["quote'and\\slash", "'quote\\'and\\\\slash'"],
    ])(`makeSafeKey('%s') -> '%s'`, (input, expected) => {
      expect(makeSafeKey(input)).toBe(expected)
    })

    // `{ __proto__: x }` sets the prototype of the object instead of defining a key; a
    // computed key defines one.
    // `{ __proto__: x }` は、キーを定義する代わりにオブジェクトのプロトタイプを設定してしまう。
    // 計算されたキーであれば、キーが定義される。
    it.concurrent('writes __proto__ as a computed key', () => {
      expect(makeSafeKey('__proto__')).toBe("['__proto__']")
    })

    // constructor is an identifier like any other as a key.
    // constructor は、キーとしては他と同じ識別子である。
    it.concurrent('writes constructor as it is', () => {
      expect(makeSafeKey('constructor')).toBe('constructor')
    })
  })
  // toIdentifierPascalCase
  describe('toIdentifierPascalCase', () => {
    it.concurrent.each([
      ['test', 'Test'],
      ['test123', 'Test123'],
      ['_test', 'Test'],
      ['$test', '$test'],
      ['foo-bar', 'FooBar'],
      ['foo@bar!baz', 'FooBarBaz'],
      ['post.title', 'PostTitle'],
      ['テスト', 'Unnamed37447'],
      ['user名前', 'User43033'],
      ['123startWithNumber', '_123startWithNumber'],
    ])(`toIdentifierPascalCase('%s') -> '%s'`, (input, expected) => {
      expect(toIdentifierPascalCase(input)).toBe(expected)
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
  // error
  describe('error', () => {
    it.concurrent.each([
      ['Name must be 3-20 characters', '{error:"Name must be 3-20 characters"}'],
      ['Invalid email address', '{error:"Invalid email address"}'],
      ['Age must be >= 0', '{error:"Age must be >= 0"}'],
      ['Must have 1-5 tags', '{error:"Must have 1-5 tags"}'],
      ['Contains "quotes"', '{error:"Contains \\"quotes\\""}'],
      // Arrow function expressions (Zod v4)
      [
        '()=>`[${Date.now()}]: Validation failure.`',
        '{error:()=>`[${Date.now()}]: Validation failure.`}',
      ],
      [
        '(iss) => iss.input === undefined ? "Field is required." : "Invalid input."',
        '{error:(iss) => iss.input === undefined ? "Field is required." : "Invalid input."}',
      ],
      ['()=>"error"', '{error:()=>"error"}'],
      // Text that only starts like an arrow function (#644)
      ['(see docs) => too short', '{error:"(see docs) => too short"}'],
    ])(`error('%s') -> '%s'`, (input, expected) => {
      expect(error(input)).toBe(expected)
    })
  })
  describe('isArrowFunction (#644)', () => {
    it.concurrent.each([
      ['()=>"error"', true],
      ['(issue) => `bad ${issue.code}`', true],
      ['  (iss) => iss.input === undefined ? "required" : "invalid"', true],
      ['({ code }) => code', true],
      ['(issue, fallback = "bad") => fallback', true],
      ['(issue: { code: string }) => issue.code', true],
      ['(issue) => { return issue.code }', true],
      ['((issue) => issue.code)', true],
      // Text: a parenthesised phrase and `=>`, which is no parameter list and no body.
      ['(see docs) => too short', false],
      ['(note) => see the docs', false],
      ['(a, b) =>', false],
      // More than the one function.
      ['(issue) => "a"; process.exit(1)', false],
      ['(issue) => "a") + ((other) => "b"', false],
      ['Must be a string', false],
      ['issue => issue.code', false],
    ])('isArrowFunction(%o) -> %s', (message, expected) => {
      expect(isArrowFunction(message)).toBe(expected)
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
  describe('issueMessage', () => {
    it.concurrent.each([
      ['dep failed', 'issue', '"dep failed"'],
      ['Contains "quotes"', 'issue', '"Contains \\"quotes\\""'],
      ['(issue) => `bad ${issue.code}`', 'issue', '((issue) => `bad ${issue.code}`)(issue)'],
      ['()=>"error"', "{code:'custom',input:val}", '(()=>"error")({code:\'custom\',input:val})'],
      // Text that only starts like an arrow function (#644)
      ['(see docs) => no duplicates', 'issue', '"(see docs) => no duplicates"'],
    ])(`issueMessage('%s', '%s') -> '%s'`, (message, issue, expected) => {
      expect(issueMessage(message, issue)).toBe(expected)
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
  // makeInferRequestType
  describe('makeInferRequestType', () => {
    it.concurrent('generates type for simple path', () => {
      const result = makeInferRequestType(
        'api',
        {
          runtimePath: '.users',
          typeofPrefix: '',
          bracketSuffix: '',
          hasBracket: false,
        },
        'get',
      )
      expect(result).toBe('InferRequestType<typeof api.users.$get>')
    })

    it.concurrent('generates type for bracket path', () => {
      const result = makeInferRequestType(
        'api',
        {
          runtimePath: '',
          typeofPrefix: '.users',
          bracketSuffix: "[':id']",
          hasBracket: true,
        },
        'post',
      )
      expect(result).toBe("InferRequestType<typeof api.users[':id']['$post']>")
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
