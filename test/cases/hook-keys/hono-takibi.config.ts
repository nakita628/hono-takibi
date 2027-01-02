import { defineConfig } from 'hono-takibi'

export default defineConfig({
  input: '../../specs/hook-keys.yaml',
  output: '../../__generated__/hook-keys/routes.ts',
  template: { routeHandler: true },
  client: { output: '../../__generated__/hook-keys/client.ts' },
  'tanstack-query': { output: '../../__generated__/hook-keys/query.ts' },
  swr: { output: '../../__generated__/hook-keys/swr.ts' },
})
