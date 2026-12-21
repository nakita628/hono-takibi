import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { writeBarrel, writeMerged } from './write.js'

let tmpDir = ''

afterEach(() => {
  if (tmpDir !== '') fs.rmSync(tmpDir, { recursive: true, force: true })
  tmpDir = ''
})

/** A directory holding `files`, each with the text given for it. */
function setup(files: { readonly [file: string]: string }) {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'write-'))
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(tmpDir, file)), { recursive: true })
    fs.writeFileSync(path.join(tmpDir, file), text)
  }
  return tmpDir
}

/** `writeMerged` run to its end. */
function merged(...args: Parameters<typeof writeMerged>) {
  return Effect.runPromise(Effect.provide(writeMerged(...args), NodeFileSystem.layer))
}

/** `writeBarrel` run to its end. */
function barrel(...args: Parameters<typeof writeBarrel>) {
  return Effect.runPromise(Effect.provide(writeBarrel(...args), NodeFileSystem.layer))
}

describe('writeMerged', () => {
  // With nothing on disk there is nothing to merge into: the formatted source is the file.
  // ディスクに何もなければマージ先がないので、整形したソースがそのままファイルになる。
  it('writes the formatted source when the file is not there', async () => {
    const dir = setup({ 'handlers/other.ts': 'export {}\n' })
    const file = path.join(dir, 'handlers/users.ts')
    const calls: (readonly [string, string])[] = []
    await merged(
      file,
      'export const users = [ "a" ]',
      (existing, incoming) => {
        calls.push([existing, incoming])
        return incoming
      },
      {},
    )
    expect(fs.readFileSync(file, 'utf8')).toBe("export const users = ['a']\n")
    expect(calls).toStrictEqual([])
  })

  // `merge` is given the file as it is on disk and the source as oxfmt wrote it.
  // `merge` には、ディスク上のファイルそのままと、oxfmt が整形したソースが渡る。
  it('merges the formatted source into the file that is there', async () => {
    const dir = setup({ 'handlers/users.ts': 'export const kept = 1\n' })
    const file = path.join(dir, 'handlers/users.ts')
    const calls: (readonly [string, string])[] = []
    await merged(
      file,
      'export const added = [ "b" ]',
      (existing, incoming) => {
        calls.push([existing, incoming])
        return `${existing}${incoming}`
      },
      {},
    )
    expect(calls).toStrictEqual([['export const kept = 1\n', "export const added = ['b']\n"]])
    expect(fs.readFileSync(file, 'utf8')).toBe(
      "export const kept = 1\nexport const added = ['b']\n",
    )
  })

  it('formats the merge', async () => {
    const dir = setup({ 'handlers/users.ts': 'export const kept = 1\n' })
    const file = path.join(dir, 'handlers/users.ts')
    await merged(
      file,
      'export const added = 2',
      (existing) => `${existing}export   const  merged = [ "c" ]`,
      {},
    )
    expect(fs.readFileSync(file, 'utf8')).toBe(
      "export const kept = 1\nexport const merged = ['c']\n",
    )
  })

  // Losing a hand-written edit would be worse than writing a file oxfmt will not take.
  // 手書きの編集を失うよりは、oxfmt が受け付けないファイルを書くほうがよい。
  it('writes a merge that will not format as it is', async () => {
    const dir = setup({ 'handlers/users.ts': 'export const kept = 1\n' })
    const file = path.join(dir, 'handlers/users.ts')
    await merged(file, 'export const added = 2', (existing) => `${existing}const = ;\n`, {})
    expect(fs.readFileSync(file, 'utf8')).toBe('export const kept = 1\nconst = ;\n')
  })

  // The generated source is ours: one that will not format is an error, and nothing is written.
  // 生成したソースは自分たちのものなので、整形できなければエラーとし、何も書かない。
  it('fails on a source that will not format and leaves the file as it is', async () => {
    const dir = setup({ 'handlers/users.ts': 'export const kept = 1\n' })
    const file = path.join(dir, 'handlers/users.ts')
    const error = await Effect.runPromise(
      Effect.flip(
        Effect.provide(
          writeMerged(file, 'const = ;', (existing) => existing, {}),
          NodeFileSystem.layer,
        ),
      ),
    )
    expect(error._tag).toBe('FormatError')
    expect(error.message).toBe('Unexpected token')
    expect(fs.readFileSync(file, 'utf8')).toBe('export const kept = 1\n')
  })

  it('formats the source and the merge as the format of the options asks', async () => {
    const dir = setup({ 'handlers/users.ts': 'export const kept = 1\n' })
    const file = path.join(dir, 'handlers/users.ts')
    const calls: (readonly [string, string])[] = []
    await merged(
      file,
      'export const added = [ "b" ]',
      (existing, incoming) => {
        calls.push([existing, incoming])
        return `${existing}${incoming}`
      },
      { format: { semi: true } },
    )
    expect(calls).toStrictEqual([['export const kept = 1\n', "export const added = ['b'];\n"]])
    expect(fs.readFileSync(file, 'utf8')).toBe(
      "export const kept = 1;\nexport const added = ['b'];\n",
    )
  })

  // Under a `#` alias the specifiers are completed to their files after the last format.
  // `#` エイリアスのもとでは、最後の整形のあとで specifier がファイルまで補完される。
  it('completes the specifiers and records the file under a fully specified style', async () => {
    const dir = setup({ 'handlers/shared.ts': 'export const shared = 1\n' })
    const file = path.join(dir, 'handlers/users.ts')
    const written = new Set<string>()
    await merged(
      file,
      'import { shared } from "./shared"\nexport const users = shared',
      (existing) => existing,
      { importStyle: { fullySpecified: true, written } },
    )
    expect(fs.readFileSync(file, 'utf8')).toBe(
      "import { shared } from './shared.ts'\nexport const users = shared\n",
    )
    expect([...written]).toStrictEqual([file])
  })
})

describe('writeBarrel', () => {
  it('writes one export line for each file', async () => {
    const dir = setup({ 'handlers/users.ts': 'export {}\n', 'handlers/posts.ts': 'export {}\n' })
    await barrel(path.join(dir, 'handlers'), ['users.ts', 'posts.ts'], {})
    expect(fs.readFileSync(path.join(dir, 'handlers/index.ts'), 'utf8')).toBe(
      "export * from './users'\nexport * from './posts'\n",
    )
  })

  // A line that is there stays as it was written, quotes and semicolon included: the barrel
  // that is there is not formatted again.
  // すでにある行は、引用符やセミコロンも含めて書かれたまま残る。既存のバレルは再整形しない。
  it('keeps the lines that are there as written and adds the files that are missing', async () => {
    const dir = setup({
      'handlers/index.ts': 'export * from "./custom";\nexport * from \'./users\'\n',
    })
    await barrel(path.join(dir, 'handlers'), ['users.ts', 'posts.ts'], {})
    expect(fs.readFileSync(path.join(dir, 'handlers/index.ts'), 'utf8')).toBe(
      "export * from \"./custom\";\nexport * from './users'\nexport * from './posts'\n",
    )
  })

  it('formats the lines it writes as the format of the options asks', async () => {
    const dir = setup({ 'handlers/users.ts': 'export {}\n' })
    await barrel(path.join(dir, 'handlers'), ['users.ts'], { format: { semi: true } })
    expect(fs.readFileSync(path.join(dir, 'handlers/index.ts'), 'utf8')).toBe(
      "export * from './users';\n",
    )
  })

  // Under a `#` alias every line names the file it re-exports.
  // `#` エイリアスのもとでは、どの行も再エクスポートするファイルを名指しする。
  it('completes the specifiers and records the barrel under a fully specified style', async () => {
    const dir = setup({ 'handlers/users.ts': 'export {}\n', 'handlers/posts.ts': 'export {}\n' })
    const written = new Set<string>()
    await barrel(path.join(dir, 'handlers'), ['users.ts', 'posts.ts'], {
      importStyle: { fullySpecified: true, written },
    })
    expect(fs.readFileSync(path.join(dir, 'handlers/index.ts'), 'utf8')).toBe(
      "export * from './users.ts'\nexport * from './posts.ts'\n",
    )
    expect([...written]).toStrictEqual([`${path.join(dir, 'handlers')}/index.ts`])
  })
})
