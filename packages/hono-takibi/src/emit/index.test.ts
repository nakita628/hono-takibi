import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

import { WriteOptions } from '../context/index.js'
import { emit } from './index.js'

describe('emit', () => {
  const testDir = 'tmp-emit-test'
  beforeEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
    fs.mkdirSync(testDir, { recursive: true })
  })
  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true })
  })
  it('should format, create directory, and write file successfully', async () => {
    await Effect.runPromise(
      Effect.provide(
        emit('console.log("Hello, world!")', testDir, `${testDir}/test.ts`),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.existsSync(`${testDir}/test.ts`)).toBe(true)
  })
  it('should create nested directories', async () => {
    const nestedDir = `${testDir}/a/b/c`
    await Effect.runPromise(
      Effect.provide(emit('const x = 1', nestedDir, `${nestedDir}/out.ts`), NodeFileSystem.layer),
    )
    expect(fs.existsSync(`${nestedDir}/out.ts`)).toBe(true)
  })
  // The import style of the run is applied to the formatted source: under a `#` alias the
  // specifiers name their files, and the file is recorded for the pass after the run.
  // 実行の import style は整形後のソースに適用される。`#` エイリアスのもとでは specifier が
  // ファイルを名指しし、そのファイルは実行後のパスのために記録される。
  it('writes in the import style of the run', async () => {
    fs.writeFileSync(`${testDir}/users.ts`, 'export const users = 1\n')
    const written = new Set<string>()
    await Effect.runPromise(
      emit('export * from "./users"', testDir, `${testDir}/index.ts`).pipe(
        Effect.provideService(WriteOptions, { importStyle: { fullySpecified: true, written } }),
        Effect.provide(NodeFileSystem.layer),
      ),
    )
    expect(fs.readFileSync(`${testDir}/index.ts`, 'utf8')).toBe("export * from './users.ts'\n")
    expect([...written]).toStrictEqual([`${testDir}/index.ts`])
  })
  // The docs are generated text too. The language is named by the caller and not read from
  // the output, so a file under any name is formatted as what it holds.
  // docs も生成されたテキストである。言語は呼び出し側が指定し、出力先の名前からは読み取らない
  // ので、どんな名前のファイルでも中身に合わせて整形される。
  it('formats Markdown when the language names it', async () => {
    await Effect.runPromise(
      Effect.provide(
        emit('|a|b|\n|---|---|\n|1|2|\n', testDir, `${testDir}/REFERENCE`, 'md'),
        NodeFileSystem.layer,
      ),
    )
    expect(fs.readFileSync(`${testDir}/REFERENCE`, 'utf8')).toBe(
      '| a   | b   |\n| --- | --- |\n| 1   | 2   |\n',
    )
  })
  it('should return error when write fails on read-only path', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'emit-readonly-'))
    const readonlyDir = path.join(tmpDir, 'readonly')
    fs.mkdirSync(readonlyDir)
    fs.chmodSync(readonlyDir, 0o444)
    const error = await Effect.runPromise(
      Effect.flip(
        Effect.provide(
          emit('const x = 1', readonlyDir, `${readonlyDir}/sub/out.ts`),
          NodeFileSystem.layer,
        ),
      ),
    )
    expect(error.message).toBe(`PermissionDenied: FileSystem.writeFile (${readonlyDir}/sub/out.ts)`)

    // Cleanup
    fs.chmodSync(readonlyDir, 0o755)
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })
})
