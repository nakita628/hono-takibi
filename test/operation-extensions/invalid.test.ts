// A Specification Extension on an operation or on a response is written into the route
// (#758). It is read by the tools that read the document, and changes nothing of what the
// route accepts or answers.
//
// オペレーションやレスポンスの仕様拡張は、ルートに書かれる(#758)。拡張を読むのはドキュメントを
// 読むツールであり、ルートが受理するものや返すものは何も変わらない。
//
// This file holds the requests that are rejected. Each answers 422 with the path of every
// issue. `document.test.ts` reads the document.
// このファイルには、拒否されるリクエストをまとめている。いずれも 422 と各 issue のパスを返す。
// ドキュメントは `document.test.ts` が読む。
//
// Contents / 目次:
//   - a route whose operation has extensions validates as before
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// /subscriptions has `x-rate-limit`, `x-empty` and a callback. Its body takes a `url`.
// /subscriptions は `x-rate-limit`、`x-empty`、コールバックを持つ。ボディは `url` を取る。
describe('a route whose operation has extensions validates as before', () => {
  it('a url that is no URL is rejected', async () => {
    const res = await app.request('/subscriptions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"url":"no"}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['url'] })
  })

  it('a body with no url is rejected', async () => {
    const res = await app.request('/subscriptions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(res.status).toBe(422)
    expect(await res.json()).toStrictEqual({ issues: ['url'] })
  })
})
