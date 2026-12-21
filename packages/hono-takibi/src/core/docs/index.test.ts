import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { WriteOptions } from '../../context/index.js'
import type { OpenAPI } from '../../openapi/index.js'
import { docs } from './index.js'

let tmpDir: string

afterEach(() => {
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true })
})

// One operation whose response body holds an array: its docs carry two tables and a JSON
// example, which is everything the formatter changes.
// レスポンスボディに配列を持つ操作を1つ。その docs は表2つと JSON の例を含み、フォーマッターが
// 変えるものがすべて揃う。
const openAPI = {
  openapi: '3.1.0',
  info: { title: 'Test API', version: '1.0.0' },
  paths: {
    '/users': {
      get: {
        operationId: 'getUsers',
        responses: {
          '200': {
            description: 'OK',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['tags'],
                  properties: { tags: { type: 'array', items: { type: 'string' } } },
                },
              },
            },
          },
        },
      },
    },
  },
} as OpenAPI

/** The docs of `openAPI`, with `example` as the JSON of its response body. */
const expected = (example: string) => `<h1 id="test-api">Test API v1.0.0</h1>

> Scroll down for code samples, example requests and responses. Select a language for code samples from the tabs above or the mobile navigation menu.

<h1 id="test-api-default">Default</h1>

## getUsers

<a id="opIdgetUsers"></a>

> Code samples

\`\`\`bash
hono request \\
  -X GET \\
  -P /users \\
  -H 'Accept: application/json' \\
  src/index.ts
\`\`\`

\`GET /users\`

> Example responses

> 200 Response

\`\`\`json
${example}
\`\`\`

<h3 id="getusers-responses">Responses</h3>

| Status | Meaning | Description | Schema |
| ------ | ------- | ----------- | ------ |
| 200    | OK      | OK          | Inline |

<h3 id="getusers-responseschema">Response Schema</h3>

Status Code **200**

| Name | Type     | Required | Restrictions | Description |
| ---- | -------- | -------- | ------------ | ----------- |
| tags | [string] | true     | none         | none        |

<aside class="success">
This operation does not require authentication
</aside>
`

describe('docs', () => {
  // The tables are aligned and the JSON of an example is printed as the formatter prints
  // it: an array that fits is on one line.
  // 表は列が揃い、例の JSON はフォーマッターの出力になる。収まる配列は1行になる。
  it('writes the docs formatted as Markdown', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-docs-'))
    const output = path.join(tmpDir, 'docs.md')
    const result = await Effect.runPromise(
      Effect.provide(docs(openAPI, output), NodeFileSystem.layer),
    )
    expect(result).toBe(`Generated docs written to ${output}`)
    expect(fs.readFileSync(output, 'utf8')).toBe(expected('{\n  "tags": ["string"]\n}'))
  })

  // `docs` takes any path. The config asks for `.md`, a caller of this function may not.
  // `docs` は任意のパスを受け取る。config は `.md` を要求するが、この関数を直接呼ぶ側は
  // そうとは限らない。
  it('formats the docs as Markdown whatever the output is named', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-docs-'))
    const output = path.join(tmpDir, 'REFERENCE')
    await Effect.runPromise(Effect.provide(docs(openAPI, output), NodeFileSystem.layer))
    expect(fs.readFileSync(output, 'utf8')).toBe(expected('{\n  "tags": ["string"]\n}'))
  })

  // The `format` of the config reaches the docs as it reaches every generated file. With
  // the code of fenced blocks left alone, an example stays as the generator printed it.
  // config の `format` は、ほかの生成ファイルと同じく docs にも届く。コードブロックの中を整形
  // しない設定では、例はジェネレーターが出力したままになる。
  it('formats with the `format` of the run', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-docs-'))
    const output = path.join(tmpDir, 'docs.md')
    await Effect.runPromise(
      docs(openAPI, output).pipe(
        Effect.provideService(WriteOptions, { format: { embeddedLanguageFormatting: 'off' } }),
        Effect.provide(NodeFileSystem.layer),
      ),
    )
    expect(fs.readFileSync(output, 'utf8')).toBe(expected('{\n  "tags": [\n    "string"\n  ]\n}'))
  })

  it('returns ok:false when the output directory cannot be created', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-docs-'))
    const blockingFile = path.join(tmpDir, 'block')
    fs.writeFileSync(blockingFile, 'x')
    const output = path.join(blockingFile, 'docs.md')
    const result = await Effect.runPromise(
      Effect.flip(Effect.provide(docs(openAPI, output), NodeFileSystem.layer)),
    )
    expect(result.message).toBe(`AlreadyExists: FileSystem.makeDirectory (${blockingFile})`)
  })
})
