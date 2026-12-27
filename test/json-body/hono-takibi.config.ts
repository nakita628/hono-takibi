import { defineConfig } from 'hono-takibi'

export default defineConfig({
  input: './openapi.yaml',
  output: './__generated__/routes.ts',
  // The handler of `/usage/parsed` parses what it answers with the schema of the response.
  // `/usage/parsed` のハンドラは、返す値をレスポンスのスキーマでパースする。
  exportSchemas: true,
})
