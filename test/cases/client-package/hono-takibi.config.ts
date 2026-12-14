import { defineConfig } from 'hono-takibi'

// The client in a package of its own, between the package of the app and the package of
// the frontend. `client.import` names the module the client imports the app type from and
// `client.package` the name the hooks of another package import the client by; the hooks
// that name the same `package` are in the package of the client and import it relatively.
// The three package.json files come from seed/, so each output directory resolves as a
// package when the output is type-checked.
export default defineConfig({
  input: '../../specs/users.yaml',
  output: '../../__generated__/client-package/server/src/index.ts',
  template: { define: true },
  client: {
    output: '../../__generated__/client-package/client/src/lib/client.ts',
    import: '@fixtures/client-package-server',
    package: '@fixtures/client-package-client',
  },
  swr: {
    output: '../../__generated__/client-package/client/src/swr.ts',
    package: '@fixtures/client-package-client',
  },
  'tanstack-query': { output: '../../__generated__/client-package/web/src/hooks.ts' },
})
