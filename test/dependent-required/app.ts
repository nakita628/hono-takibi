import { OpenAPIHono } from '@hono/zod-openapi'

import {
  postFallbackRoute,
  postFunctionRoute,
  postMessageRoute,
  postNestedRoute,
  postPaymentRoute,
  postRequiredRoute,
  postSeveralRoute,
  postUndeclaredRoute,
} from './__generated__/routes'

/**
 * Every handler answers the body as it came out of validation: a request reaches it only
 * when the generated schema accepted it. A rejected request answers 422 with the path, the
 * code and the message of every issue, so a test can tell which key failed, why, and with
 * which message.
 *
 * すべてのハンドラは、検証を通過した後のボディをそのまま返す。リクエストがハンドラに届くのは、
 * 生成されたスキーマがリクエストを受理したときだけである。拒否されたリクエストは、422 と
 * 各 issue のパス、コード、メッセージを返すので、どのキーが、なぜ、どのメッセージで失敗したかを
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
  .openapi(postPaymentRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postMessageRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postFallbackRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postFunctionRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postSeveralRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postNestedRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postRequiredRoute, (c) => c.json(c.req.valid('json'), 200))
  .openapi(postUndeclaredRoute, (c) => c.json(c.req.valid('json'), 200))
