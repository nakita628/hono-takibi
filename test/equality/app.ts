import { OpenAPIHono } from '@hono/zod-openapi'

import {
  postConstRoute,
  postEnumRoute,
  postInsideRoute,
  postUniqueRoute,
} from './__generated__/routes'

/**
 * Every handler answers `{ ok: true }`: a request reaches it only when the generated schema
 * accepted the body. A rejected request answers 422 with the path of every issue, so a test
 * can tell which value failed. Nothing catches an error: a comparison that threw while the
 * body was validated would answer 500.
 *
 * すべてのハンドラは `{ ok: true }` を返す。リクエストがハンドラに届くのは、生成された
 * スキーマがボディを受理したときだけである。拒否されたリクエストは、422 と各 issue の
 * パスを返すので、どの値が失敗したかをテストで判別できる。エラーはどこでも捕捉しない。
 * ボディの検証中に比較が例外を投げれば、リクエストは 500 を返すことになる。
 */
export const app = new OpenAPIHono({
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json({ issues: result.error.issues.map((issue) => issue.path.join('.')) }, 422)
    }
    return undefined
  },
})
  .openapi(postConstRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postEnumRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postUniqueRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postInsideRoute, (c) => c.json({ ok: true }, 200))
