import { OpenAPIHono } from '@hono/zod-openapi'

import {
  postFunctionRoute,
  postKeywordsRoute,
  postKindsRoute,
  postNullableRoute,
  postRequiredRoute,
  postValueRoute,
} from './__generated__/routes'

/**
 * Every handler answers the body as it came out of validation: a request reaches it only
 * when the generated schema accepted it. A rejected request answers 422 with the path, the
 * code and the message of every issue, so a test can tell which value failed, why, and
 * with which message.
 *
 * すべてのハンドラは、検証を通過した後のボディをそのまま返す。リクエストがハンドラに届くのは、
 * 生成されたスキーマがリクエストを受理したときだけである。拒否されたリクエストは、422 と
 * 各 issue のパス、コード、メッセージを返すので、どの値が、なぜ、どのメッセージで失敗したかを
 * テストで判別できる。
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
  .openapi(postValueRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postKeywordsRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postRequiredRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postNullableRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postKindsRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postFunctionRoute, (c) => c.json(c.req.valid('json'), 200))
