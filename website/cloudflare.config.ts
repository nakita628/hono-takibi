import { defineConfig } from 'cf/config'

// The site is static assets alone: no `entrypoint`, so no Worker code runs in front of them.
// The directory VitePress builds is not named here; the `deploy` script hands it to
// `cf deploy .vitepress/dist`, the form of the command for an assets-only project.
// oxlint-disable-next-line import/no-default-export -- cf reads the config through its default export
export default defineConfig({
  worker: {
    name: 'hono-takibi-website',
    compatibilityDate: '2026-06-11',
    assets: {
      notFoundHandling: '404-page',
    },
    domains: ['hono-takibi.dev'],
  },
})
