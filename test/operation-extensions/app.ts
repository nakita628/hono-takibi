import { OpenAPIHono } from '@hono/zod-openapi'

import { getUsersIdRoute, getUsersRoute, postSubscriptionsRoute } from './__generated__/routes'

/**
 * A handler answers with what it read of the request: a request reaches it only when the
 * generated schema accepted it. A rejected request answers 422 with the path of every
 * issue. The document the tests read is the one this app derives from the routes.
 *
 * ハンドラは、リクエストから読み取った内容を返す。リクエストがハンドラに届くのは、生成された
 * スキーマがリクエストを受理したときだけである。拒否されたリクエストは、422 と各 issue の
 * パスを返す。テストが読むドキュメントは、このアプリがルートから導出するものである。
 */
export const app = new OpenAPIHono({
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json({ issues: result.error.issues.map((issue) => issue.path.join('.')) }, 422)
    }
    return undefined
  },
})
  .openapi(getUsersRoute, (c) => c.json([{ id: c.req.valid('query').status ?? 'any' }], 200))
  .openapi(getUsersIdRoute, (c) => c.json({ id: c.req.valid('param').id }, 200))
  .openapi(postSubscriptionsRoute, (c) => c.body(null, 201))
