import { OpenAPIHono } from '@hono/zod-openapi'

import {
  getSearchRoute,
  postBesideRoute,
  postFormsRoute,
  postUnknownRoute,
} from './__generated__/routes'

/**
 * Every handler answers what came out of validation: the body, or the query and the
 * headers. A request reaches it only when the generated schema accepted it. A rejected
 * request answers 422 with the path, the code and the message of every issue.
 *
 * すべてのハンドラは、検証を通過した後の値(ボディ、またはクエリとヘッダー)をそのまま返す。
 * リクエストがハンドラに届くのは、生成されたスキーマがリクエストを受理したときだけである。
 * 拒否されたリクエストは、422 と各 issue のパス、コード、メッセージを返す。
 */
export const app = new OpenAPIHono({
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json(
        {
          issues: result.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
            message: issue.message,
          })),
        },
        422,
      )
    }
    return undefined
  },
})
  .openapi(postFormsRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postUnknownRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postBesideRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(getSearchRoute, (c) =>
    c.json({ query: c.req.valid('query'), header: c.req.valid('header') }, 200),
  )
