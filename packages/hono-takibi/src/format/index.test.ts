import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import type { FormatConfig } from 'oxfmt'
import { describe, expect, it } from 'vite-plus/test'

import { fmt } from './index.js'

describe('fmt', () => {
  it.concurrent('returns formatted code as ok result', async () => {
    const input = "const takibi = 'hono-takibi';"
    const result = await Effect.runPromise(Effect.provide(fmt(input), NodeFileSystem.layer))
    const expected = `const takibi = 'hono-takibi'
`
    expect(result).toStrictEqual(expected)
  })

  it.concurrent('returns error result for invalid code', async () => {
    const result = await Effect.runPromise(
      Effect.flip(Effect.provide(fmt('const = ;'), NodeFileSystem.layer)),
    )
    expect(result.message).toBe('Unexpected token')
  })
})

/** Formats with an explicit option set, the way a config file's `format` block does. */
const fmtWith = (options: FormatConfig, input: string) =>
  Effect.runPromise(Effect.provide(fmt(input, options), NodeFileSystem.layer))

// Every option is forwarded to oxfmt through one argument, so one option and the empty
// object are enough to prove the plumbing; the options themselves are oxfmt's to test.
describe('fmt with a config', () => {
  it('uses default options without a config', async () => {
    // default: printWidth: 100, singleQuote: true, semi: false
    const result = await Effect.runPromise(
      Effect.provide(fmt("const x = 'hello';"), NodeFileSystem.layer),
    )
    expect(result).toBe("const x = 'hello'\n")
  })

  it('semi: true adds semicolons', async () => {
    const result = await fmtWith({ semi: true, singleQuote: true }, "const x = 'hello'")
    expect(result).toBe("const x = 'hello';\n")
  })

  // A config file's `format` block usually sets one option. Losing the merge with the
  // defaults would silently flip every generated file to double quotes and semicolons.
  it('keeps the other defaults when one option is overridden', async () => {
    const result = await fmtWith(
      { printWidth: 30 },
      "const a = 'x';\nconst pair = [aaaaaaaaaa, bbbbbbbbbb, cccccccccc]",
    )
    expect(result).toBe(`const a = 'x'
const pair = [
  aaaaaaaaaa,
  bbbbbbbbbb,
  cccccccccc,
]
`)
  })

  it('falls back to defaults when called with empty object', async () => {
    // default: singleQuote: true, semi: false
    const result = await fmtWith({}, "const x = 'hello'")
    expect(result).toBe("const x = 'hello'\n")
  })
})

// What the docs generator writes: a table without padding, and JSON as `JSON.stringify`
// prints it.
// docs ジェネレーターが書き出す形。パディングのない表と、`JSON.stringify` が出力したままの JSON。
const markdown = `# Users

|Name|Type|
|---|---|
|id|integer|

\`\`\`json
{
  "tags": [
    "string"
  ]
}
\`\`\`
`

describe('fmt of Markdown', () => {
  it('aligns a table and formats the code of a fenced block', async () => {
    const result = await Effect.runPromise(fmt(markdown, {}, 'md'))
    expect(result).toBe(`# Users

| Name | Type    |
| ---- | ------- |
| id   | integer |

\`\`\`json
{
  "tags": ["string"]
}
\`\`\`
`)
  })

  // The language is what the caller says, never what the text looks like: the same line is
  // a statement as TypeScript and a paragraph as Markdown.
  // 言語は呼び出し側が指定したものであり、テキストの見た目からは判定しない。同じ1行が
  // TypeScript では文、Markdown では段落になる。
  it('reads the input as TypeScript unless Markdown is named', async () => {
    const input = 'const x = "hello";'
    const asTypeScript = await Effect.runPromise(fmt(input))
    const asMarkdown = await Effect.runPromise(fmt(input, {}, 'md'))
    expect(asTypeScript).toBe("const x = 'hello'\n")
    expect(asMarkdown).toBe('const x = "hello";\n')
  })

  // The options reach the code inside a fenced block: the defaults of hono-takibi, then the
  // config over them, as for a TypeScript file.
  // オプションはコードブロックの中のコードにも届く。TypeScript ファイルと同じく、hono-takibi の
  // 既定値に config を重ねたものになる。
  it('formats the code of a fenced block with the defaults, then the config', async () => {
    const input = '```ts\nconst x = "hello";\n```\n'
    const byDefault = await Effect.runPromise(fmt(input, {}, 'md'))
    const withSemi = await Effect.runPromise(fmt(input, { semi: true }, 'md'))
    expect(byDefault).toBe("```ts\nconst x = 'hello'\n```\n")
    expect(withSemi).toBe("```ts\nconst x = 'hello';\n```\n")
  })

  it('leaves the code of a fenced block as written when the config turns it off', async () => {
    const result = await Effect.runPromise(
      fmt(markdown, { embeddedLanguageFormatting: 'off' }, 'md'),
    )
    expect(result).toBe(`# Users

| Name | Type    |
| ---- | ------- |
| id   | integer |

\`\`\`json
{
  "tags": [
    "string"
  ]
}
\`\`\`
`)
  })

  // A description is Markdown the author of the document wrote, so a block it names `json`
  // may hold text that is not JSON. It is no error: the block is left as written and the
  // rest is formatted.
  // description はドキュメントの作者が書いた Markdown なので、`json` と名付けたブロックに JSON で
  // ないテキストが入ることがある。これはエラーではなく、そのブロックは書かれたまま残り、ほかは
  // 整形される。
  it('leaves a fenced block that does not parse as written', async () => {
    const result = await Effect.runPromise(
      fmt('|a|b|\n|---|---|\n|1|2|\n\n```json\n{"id": 1,, }\n```\n', {}, 'md'),
    )
    expect(result).toBe(
      '| a   | b   |\n| --- | --- |\n| 1   | 2   |\n\n```json\n{"id": 1,, }\n```\n',
    )
  })
})
