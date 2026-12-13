import { describe, expect, it } from 'vite-plus/test'

import { makeSafeKey, methodPath, routeName, toIdentifierPascalCase } from './identifier.js'

describe('identifier', () => {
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
})
