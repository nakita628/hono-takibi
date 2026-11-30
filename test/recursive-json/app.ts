import { OpenAPIHono } from '@hono/zod-openapi'

import { getMetadataRoute, getTreeRoute } from './__generated__/routes'

/**
 * Each handler answers a value that goes as deep as its schema allows, so what the client
 * reads back has passed through the recursive part of the response type.
 *
 * 各ハンドラは、スキーマが許す限り深い値を返す。クライアントが読み戻す値は、レスポンス型の
 * 再帰部分を通ったものになる。
 */
export const app = new OpenAPIHono()
  .openapi(getMetadataRoute, (c) =>
    c.json({ metadata: { tags: ['a', 1, true, null], nested: { deeper: { deepest: 'x' } } } }, 200),
  )
  .openapi(getTreeRoute, (c) =>
    c.json({ name: 'root', children: [{ name: 'leaf', children: [] }] }, 200),
  )
