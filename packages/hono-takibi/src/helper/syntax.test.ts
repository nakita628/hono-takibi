import process from 'node:process'

import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { parseSource } from './syntax.js'

describe('parseSource', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // Node prints a process warning on the terminal of whoever runs the CLI. The parser emits
  // one for an option it has deprecated, once per process.
  // Node はプロセスの警告を、CLI を実行した人のターミナルに表示する。パーサーは、非推奨にした
  // オプションに対して、プロセスごとに 1 回だけ警告を出す。
  it('parses a module without a process warning', () => {
    const emitWarning = vi.spyOn(process, 'emitWarning').mockImplementation(() => {})
    const { program, errors } = parseSource('const a = 1')
    expect(program.body.map((statement) => statement.type)).toStrictEqual(['VariableDeclaration'])
    expect(errors).toStrictEqual([])
    expect(emitWarning).not.toHaveBeenCalled()
  })
})
