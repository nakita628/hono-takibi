// A Specification Extension on an operation or on a response is written into the route
// (#758). It is read by the tools that read the document, and changes nothing of what the
// route accepts or answers.
//
// オペレーションやレスポンスの仕様拡張は、ルートに書かれる(#758)。拡張を読むのはドキュメントを
// 読むツールであり、ルートが受理するものや返すものは何も変わらない。
//
// This file holds the requests that are accepted. `document.test.ts` reads the document.
// このファイルには、受理されるリクエストをまとめている。ドキュメントは `document.test.ts` が
// 読む。
//
// Contents / 目次:
//   - a route whose operation has extensions answers as before
import { describe, expect, it } from 'vite-plus/test'

import { app } from './app'

// /users has `x-internal`, `x-codeSamples` and `x-pagination`, and /subscriptions has
// `x-rate-limit`, `x-empty` and a callback. /users/{id} has no extension.
// /users は `x-internal`、`x-codeSamples`、`x-pagination` を持ち、/subscriptions は
// `x-rate-limit`、`x-empty`、コールバックを持つ。/users/{id} は拡張を持たない。
describe('a route whose operation has extensions answers as before', () => {
  it('a list is answered', async () => {
    const res = await app.request('/users')
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual([{ id: 'any' }])
  })

  it('a query parameter is read', async () => {
    const res = await app.request('/users?status=active')
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual([{ id: 'active' }])
  })

  it('a path parameter is read', async () => {
    const res = await app.request('/users/7')
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ id: '7' })
  })

  it('a body is accepted', async () => {
    const res = await app.request('/subscriptions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"url":"https://example.com/hook"}',
    })
    expect(res.status).toBe(201)
    expect(await res.text()).toBe('')
  })
})
