import { OpenAPIHono } from '@hono/zod-openapi'

import {
  postAstralRoute,
  postElsewhereRoute,
  postEscapesRoute,
  postFlaggedRoute,
  postKeptRoute,
} from './__generated__/routes'

/**
 * Every handler answers `{ ok: true }`: a request reaches it only when the generated schema
 * accepted the body. A rejected request answers 422 with the path of every issue, so a test
 * can tell which value failed. Nothing catches an error: a pattern the generated code could
 * not compile would throw while the body is validated, and the request would answer 500.
 *
 * すべてのハンドラは `{ ok: true }` を返す。リクエストがハンドラに届くのは、生成された
 * スキーマがボディを受理したときだけである。拒否されたリクエストは、422 と各 issue の
 * パスを返すので、どの値が失敗したかをテストで判別できる。エラーはどこでも捕捉しない。
 * 生成コードがコンパイルできないパターンは、ボディの検証中に例外を投げ、リクエストは
 * 500 を返すことになる。
 */
export const app = new OpenAPIHono({
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json({ issues: result.error.issues.map((issue) => issue.path.join('.')) }, 422)
    }
    return undefined
  },
})
  .openapi(postAstralRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postEscapesRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postKeptRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postFlaggedRoute, (c) => c.json({ ok: true }, 200))
  .openapi(postElsewhereRoute, (c) => c.json({ ok: true }, 200))
