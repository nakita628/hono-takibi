---
title: API Docs
prev:
  text: 'Mock'
  link: '/docs/guides/mock'
next:
  text: 'Vendor Extensions'
  link: '/docs/guides/vendor'
---

# API Docs

Generates a Markdown reference with one request example per operation.

```ts
export default defineConfig({
  input: 'openapi.yaml',
  docs: {
    output: './docs/api.md',
    entry: 'src/index.ts', // app entry the examples import
  },
})
```

Set `curl: true` with a `baseUrl` to get `curl` commands instead:

```ts
export default defineConfig({
  input: 'openapi.yaml',
  docs: {
    output: './docs/api.md',
    curl: true,
    baseUrl: 'http://localhost:3000',
  },
})
```

The file is formatted with oxfmt, as the generated code is: tables are aligned, and the JSON of an example is formatted. The [`format`](./config.md#full-reference) option reaches it, so the code of fenced blocks can be left as generated:

```ts
export default defineConfig({
  input: 'openapi.yaml',
  format: { embeddedLanguageFormatting: 'off' },
  docs: { output: './docs/api.md' },
})
```
