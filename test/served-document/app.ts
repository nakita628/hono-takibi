import { OpenAPIHono } from '@hono/zod-openapi'

import {
  getItemsIdRoute,
  postFormatsRoute,
  postInsideRoute,
  postIntegersRoute,
  postNumbersRoute,
  postTransformedRoute,
} from './__generated__/routes'

/**
 * Every handler answers `{ ok: true }`, or an item where the route declares one: a request
 * reaches it only when the generated schema accepted it. A rejected request answers 422
 * with the path of every issue, so a test can tell which value failed. The document the
 * tests read is the one this app derives from the routes.
 *
 * すべてのハンドラは `{ ok: true }` を返す。ルートがアイテムを宣言している場合は、アイテムを
 * 返す。リクエストがハンドラに届くのは、生成されたスキーマがリクエストを受理したときだけで
 * ある。拒否されたリクエストは、422 と各 issue のパスを返すので、どの値が失敗したかをテストで
 * 判別できる。テストが読むドキュメントは、このアプリがルートから導出するものである。
 */
export const app = new OpenAPIHono({
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json({ issues: result.error.issues.map((issue) => issue.path.join('.')) }, 422)
    }
    return undefined
  },
})
  .openapi(postIntegersRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postNumbersRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postFormatsRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postTransformedRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postInsideRoute, (c) => c.json({ ok: true }, 200))
  .openapi(getItemsIdRoute, (c) => c.json({ count: 1 }, 200))
