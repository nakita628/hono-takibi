import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import type { FileSystem } from 'effect'
import { Effect } from 'effect'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { FormatError } from '../error/index.js'
// oxlint-disable-next-line import/no-namespace -- the type of the whole module, which `vi.importActual` hands back
import type * as FormatModule from '../format/index.js'
// oxlint-disable-next-line import/no-namespace -- the type of the whole module, which `vi.importActual` hands back
import type * as OpenAPIModule from '../openapi/index.js'
import type { OpenAPI } from '../openapi/index.js'
import { honoTakibiVite } from './index.js'

type ViteDevServer = {
  watcher: {
    add: (paths: string | readonly string[]) => void
    on: (event: 'all', callback: (eventType: string, filePath: string) => void) => void
  }
  ws: { send: (payload: { type: string; [key: string]: unknown }) => void }
  pluginContainer: { resolveId: (moduleId: string) => Promise<{ id: string } | null> }
  moduleGraph: {
    invalidateModule: (module: { id?: string } | null) => void
    invalidateAll: () => void
    getModuleById: (moduleId: string) => { id?: string } | null
  }
  ssrLoadModule: (moduleId: string) => Promise<unknown>
}

const createDeferred = <T = void>() => {
  const deferredBox: {
    resolve: (value: T | PromiseLike<T>) => void
    reject: (reason?: unknown) => void
  } = {
    resolve: () => {},
    reject: () => {},
  }
  const promise = new Promise<T>((resolve, reject) => {
    deferredBox.resolve = resolve
    deferredBox.reject = reject
  })
  return { promise, resolve: deferredBox.resolve, reject: deferredBox.reject }
}

const fileExists = async (filePath: string) => Boolean(await fsp.stat(filePath).catch(() => null))

/**
 * `vi.waitFor` with a budget that matches what these tests actually wait for.
 *
 * Its default is one second, and every wait here sits behind the plugin's 200ms debounce
 * and then a real generation pass — oxfmt and oxc-parser over real files — while eighty
 * other test files run the same work across eight workers. One second is contention, not
 * a verdict; the allowance below is only paid when the plugin is genuinely broken.
 */
function waitFor(assertion: () => void | Promise<void>) {
  return vi.waitFor(assertion, { timeout: 20_000, interval: 50 })
}

const createMockViteDevServer = (configuration: unknown) => {
  const reloadedDeferred = createDeferred()

  const server: ViteDevServer = {
    watcher: {
      add: (_paths: string | readonly string[]) => {},
      on: (_event: 'all', _callback: (eventType: string, filePath: string) => void) => {},
    },
    ws: {
      send: (payload: { type: string }) => {
        if (payload?.type === 'full-reload') reloadedDeferred.resolve()
      },
    },
    pluginContainer: {
      resolveId: (moduleId: string) => Promise.resolve({ id: moduleId }),
    },
    moduleGraph: {
      invalidateModule: (_module: { id?: string } | null) => {},
      invalidateAll: () => {},
      getModuleById: (moduleId: string) => ({ id: moduleId }),
    },
    ssrLoadModule: (_moduleId: string) => Promise.resolve({ default: configuration }),
  }

  return { server, reloaded: reloadedDeferred.promise }
}

vi.mock('../core/index.js', () => ({
  callbacks: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('callbacks')),
  client: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('client')),
  docs: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('docs')),
  examples: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('examples')),
  headers: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('headers')),
  links: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('links')),
  mediaTypes: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('mediaTypes')),
  mock: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('mock')),
  parameters: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('parameters')),
  pathItems: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('pathItems')),
  requestBodies: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('requestBodies')),
  responses: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('responses')),
  schemas: vi.fn<(schemas: unknown, outputDir: string, split: boolean) => Effect.Effect<string>>(
    (_schemas: unknown, outputDir: string, split: boolean) =>
      Effect.promise(async () => {
        if (split) {
          await fsp.mkdir(outputDir, { recursive: true })
          await fsp.writeFile(path.join(outputDir, 'Pet.ts'), '// Pet', 'utf8')
          await fsp.writeFile(path.join(outputDir, 'User.ts'), '// User', 'utf8')
          await fsp.writeFile(path.join(outputDir, 'index.ts'), '// index', 'utf8')
        }
        return 'schemas'
      }),
  ),
  hooks: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('hooks')),
  securitySchemes: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('securitySchemes')),
  route: vi.fn<
    (openAPI: unknown, config: { output: string; split: boolean }) => Effect.Effect<string>
  >((_openAPI: unknown, config: { output: string; split: boolean }) =>
    Effect.promise(async () => {
      if (config.split) {
        await fsp.mkdir(config.output, { recursive: true })
        await fsp.writeFile(path.join(config.output, 'getPets.ts'), '// getPets', 'utf8')
        await fsp.writeFile(path.join(config.output, 'postUsers.ts'), '// postUsers', 'utf8')
        await fsp.writeFile(path.join(config.output, 'index.ts'), '// index', 'utf8')
      }
      return 'route'
    }),
  ),
  rpc: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('rpc')),
  // Writes through the real file writeFile with the received document embedded,
  // so an identical document produces byte-identical output and no rewrite.
  takibi: vi.fn<
    (openAPI: unknown, output: string) => Effect.Effect<string, never, FileSystem.FileSystem>
  >((openAPI: unknown, output: string) =>
    Effect.gen(function* () {
      const { writeFile } = yield* Effect.promise(() => import('../file/index.js'))
      yield* Effect.promise(() => fsp.mkdir(path.dirname(output), { recursive: true }))
      yield* writeFile(output, `// ${JSON.stringify(openAPI)}`).pipe(Effect.orDie)
      return 'takibi'
    }),
  ),
  template: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('template')),
  test: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('test')),
  type: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('type')),
  webhooks: vi.fn<() => Effect.Effect<string>>(() => Effect.succeed('webhooks')),
}))

vi.mock('../openapi/index.js', () => ({
  parseOpenAPI: vi.fn<() => Effect.Effect<unknown>>(() =>
    Effect.succeed({
      paths: {
        '/pets': { get: { responses: {} } },
        '/users': { post: { responses: {} } },
      },
      components: { schemas: { Pet: {}, User: {} } },
    }),
  ),
}))

vi.mock('../format/index.js', async () => {
  const actual = await vi.importActual<typeof FormatModule>('../format/index.js')
  return {
    FormatOptions: actual.FormatOptions,
    fmt: vi.fn<(source: string) => Effect.Effect<string>>((source: string) =>
      Effect.succeed(source),
    ),
  }
})
const { route: routeMock } = await import('../core/index.js')

const testState: { previousWorkingDirectory: string; sandboxDirectory: string } = {
  previousWorkingDirectory: '',
  sandboxDirectory: '',
}

beforeEach(async () => {
  vi.clearAllMocks()
  testState.previousWorkingDirectory = process.cwd()
  testState.sandboxDirectory = await fsp.mkdtemp(path.join(os.tmpdir(), 'takibi-test-'))
  process.chdir(testState.sandboxDirectory)

  await fsp.mkdir(path.join(testState.sandboxDirectory, 'out/schema'), { recursive: true })
  await fsp.mkdir(path.join(testState.sandboxDirectory, 'out/route'), { recursive: true })
  await fsp.writeFile(
    path.join(testState.sandboxDirectory, 'out/schema/extra.ts'),
    '// should be pruned',
    'utf8',
  )
  await fsp.writeFile(
    path.join(testState.sandboxDirectory, 'out/route/extra.ts'),
    '// should be pruned',
    'utf8',
  )

  await fsp.writeFile(path.join(testState.sandboxDirectory, 'out/schema/README.md'), 'keep', 'utf8')
  await fsp.writeFile(path.join(testState.sandboxDirectory, 'out/route/README.md'), 'keep', 'utf8')
})

afterEach(async () => {
  process.chdir(testState.previousWorkingDirectory)
  // In-flight generation tasks may still write into the sandbox; retry until
  // the removal wins over the last write.
  await waitFor(async () => {
    await fsp.rm(testState.sandboxDirectory, { recursive: true, force: true })
  })
})

describe('honoTakibiVite', () => {
  it('prunes stray .ts files in split outputs and preserves non-.ts files', async () => {
    const configuration = {
      input: 'openapi.yaml',
      components: {
        schemas: {
          output: path.join(testState.sandboxDirectory, 'out/schema'),
          split: true,
          exportTypes: true,
        },
      },
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }

    const { server, reloaded } = createMockViteDevServer(configuration)
    const plugin = honoTakibiVite()

    plugin.configureServer(server)
    await reloaded

    await expect(
      fileExists(path.join(testState.sandboxDirectory, 'out/schema/extra.ts')),
    ).resolves.toBe(false)
    await expect(
      fileExists(path.join(testState.sandboxDirectory, 'out/route/extra.ts')),
    ).resolves.toBe(false)
    await expect(
      fileExists(path.join(testState.sandboxDirectory, 'out/schema/README.md')),
    ).resolves.toBe(true)
    await expect(
      fileExists(path.join(testState.sandboxDirectory, 'out/route/README.md')),
    ).resolves.toBe(true)
    expect(fs.existsSync(path.join(testState.sandboxDirectory, 'out/schema'))).toBe(true)
    expect(fs.existsSync(path.join(testState.sandboxDirectory, 'out/route'))).toBe(true)
  })

  // `cleanSplitOutputs` empties every `.ts` in a split directory, so a single-file
  // output that lives inside one is deleted and has to be rewritten by its own job.
  // That only holds while every cleanup precedes every write; the plugin sequences them
  // that way, and this pins it — the previous interleaving happened to win the race in
  // practice, but nothing made it do so.
  it('keeps a single-file output that lives inside another job split directory', async () => {
    const core = await import('../core/index.js')
    vi.mocked(core.type).mockImplementationOnce((_openAPI: unknown, output: string) =>
      Effect.promise(async () => {
        await fsp.mkdir(path.dirname(output), { recursive: true })
        await fsp.writeFile(output, '// types', 'utf8')
        return 'type'
      }),
    )
    const routeDirectory = path.join(testState.sandboxDirectory, 'out/route')
    const { server, reloaded } = createMockViteDevServer({
      input: 'openapi.yaml',
      routes: { output: routeDirectory, split: true },
      type: { output: path.join(routeDirectory, 'types.ts') },
    })

    honoTakibiVite().configureServer(server)
    await reloaded

    expect(fs.readdirSync(routeDirectory).sort()).toStrictEqual([
      'README.md',
      'getPets.ts',
      'index.ts',
      'postUsers.ts',
      'types.ts',
    ])
  })

  it('runs routes even without schema outputs', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }

    const { server, reloaded } = createMockViteDevServer(configuration)
    const plugin = honoTakibiVite()

    plugin.configureServer(server)
    await reloaded

    expect(routeMock).toHaveBeenCalled()
  })

  it('returns plugin with correct name', () => {
    const plugin = honoTakibiVite()
    expect(plugin.name).toBe('hono-takibi-vite')
  })

  it('handleHotUpdate returns empty array for config file changes', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }

    const { server, reloaded } = createMockViteDevServer(configuration)
    const plugin = honoTakibiVite()

    plugin.configureServer(server)
    await reloaded

    const reloadDeferred = createDeferred()
    const originalSend = server.ws.send
    server.ws.send = (payload: { type: string; [key: string]: unknown }) => {
      originalSend(payload)
      if (payload?.type === 'full-reload') reloadDeferred.resolve()
    }

    const result = plugin.handleHotUpdate({ file: 'hono-takibi.config.ts', server })
    expect(result).toStrictEqual([])

    await reloadDeferred.promise
  })

  it('handleHotUpdate returns undefined for non-config files', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }

    const { server, reloaded } = createMockViteDevServer(configuration)
    const plugin = honoTakibiVite()

    plugin.configureServer(server)
    await reloaded

    const result = plugin.handleHotUpdate({ file: 'some-other-file.ts', server })
    expect(result).toBeUndefined()
  })

  it('creates independent plugin instances', () => {
    const plugin1 = honoTakibiVite()
    const plugin2 = honoTakibiVite()
    expect(plugin1).not.toBe(plugin2)
    expect(plugin1.name).toBe(plugin2.name)
  })

  it('cleans up stale directories when config changes', async () => {
    await fsp.mkdir(path.join(testState.sandboxDirectory, 'out/stale-schema'), { recursive: true })
    await fsp.writeFile(
      path.join(testState.sandboxDirectory, 'out/stale-schema/User.ts'),
      '// stale',
      'utf8',
    )
    await fsp.writeFile(
      path.join(testState.sandboxDirectory, 'out/stale-schema/Pet.ts'),
      '// stale',
      'utf8',
    )

    const initialConfiguration = {
      input: 'openapi.yaml',
      components: {
        schemas: {
          output: path.join(testState.sandboxDirectory, 'out/stale-schema'),
          split: true,
          exportTypes: true,
        },
      },
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }

    const { server, reloaded } = createMockViteDevServer(initialConfiguration)
    const plugin = honoTakibiVite()

    plugin.configureServer(server)
    await reloaded

    expect(fs.existsSync(path.join(testState.sandboxDirectory, 'out/stale-schema'))).toBe(true)

    const newConfiguration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }

    const { server: newServer, reloaded: newReloaded } = createMockViteDevServer(newConfiguration)
    newServer.ssrLoadModule = (_moduleId: string) => {
      const callCount = (newServer as unknown as { callCount?: number }).callCount ?? 0
      ;(newServer as unknown as { callCount: number }).callCount = callCount + 1
      return Promise.resolve(
        callCount === 0 ? { default: initialConfiguration } : { default: newConfiguration },
      )
    }

    const newPlugin = honoTakibiVite()
    newPlugin.configureServer(newServer)
    await newReloaded

    const { server: changeServer, reloaded: changeReloaded } =
      createMockViteDevServer(newConfiguration)

    const moduleLoadState = { loadCount: 0 }
    changeServer.ssrLoadModule = (_moduleId: string) => {
      moduleLoadState.loadCount += 1
      return Promise.resolve(
        moduleLoadState.loadCount === 1
          ? { default: initialConfiguration }
          : { default: newConfiguration },
      )
    }

    const changePlugin = honoTakibiVite()
    changePlugin.configureServer(changeServer)
    await changeReloaded

    changeServer.ssrLoadModule = (_moduleId: string) =>
      Promise.resolve({ default: newConfiguration })

    await changePlugin.handleHotUpdate({ file: 'hono-takibi.config.ts', server: changeServer })

    // Debounced, so the cleanup lands after the hook returns rather than during it.
    await waitFor(() => {
      expect(fs.existsSync(path.join(testState.sandboxDirectory, 'out/stale-schema'))).toBe(false)
    })
  })

  it('watcher.add is called during configureServer', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }

    const addSpy = vi.fn<(paths: string | readonly string[]) => void>()
    const { server, reloaded } = createMockViteDevServer(configuration)
    server.watcher.add = addSpy

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    expect(addSpy).toHaveBeenCalled()
  })

  it('watcher.on is called to register file change handler', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }

    const onSpy =
      vi.fn<(event: 'all', callback: (eventType: string, filePath: string) => void) => void>()
    const { server, reloaded } = createMockViteDevServer(configuration)
    server.watcher.on = onSpy

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    expect(onSpy).toHaveBeenCalledOnce()
    expect(onSpy.mock.calls[0]?.[0]).toBe('all')
    expect(typeof onSpy.mock.calls[0]?.[1]).toBe('function')
  })

  it('sends full-reload via ws after generation', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }

    const sendSpy = vi.fn<(payload: { type: string }) => void>()
    const reloadedDeferred = createDeferred()
    const { server } = createMockViteDevServer(configuration)
    server.ws.send = (payload: { type: string }) => {
      sendSpy(payload)
      if (payload?.type === 'full-reload') reloadedDeferred.resolve()
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloadedDeferred.promise

    expect(sendSpy).toHaveBeenCalledWith({ type: 'full-reload' })
  })

  // --- error paths in readConfigurationWithHotReload ---

  it('logs config error when default export is not an object', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { server } = createMockViteDevServer({})
    server.ssrLoadModule = () => Promise.resolve({ default: 'not-an-object' })

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(errorSpy).toHaveBeenCalledWith('❌ config: Config must export default object')
    errorSpy.mockRestore()
  })

  it('logs config error when parseConfig fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { server } = createMockViteDevServer({})
    server.ssrLoadModule = () => Promise.resolve({ default: { input: 'invalid.txt' } })

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(errorSpy).toHaveBeenCalledWith(
      '❌ config: Invalid config: input: must be .yaml | .yml | .json | .tsp, or an http(s) URL',
    )
    errorSpy.mockRestore()
  })

  it('logs config error when ssrLoadModule throws', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { server } = createMockViteDevServer({})
    server.ssrLoadModule = () => Promise.reject(new Error('module load failure'))

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(errorSpy).toHaveBeenCalledWith('❌ config: module load failure')
    errorSpy.mockRestore()
  })

  it('invalidates all modules when resolveId returns null', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const invalidateAllSpy = vi.fn<() => void>()
    const { server, reloaded } = createMockViteDevServer(configuration)
    server.pluginContainer.resolveId = () => Promise.resolve(null)
    server.moduleGraph.invalidateAll = invalidateAllSpy

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    expect(invalidateAllSpy).toHaveBeenCalled()
  })

  // --- watcher.on 'all' callback paths ---

  it('regenerates when input .yaml file changes inside input directory', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded
    expect(typeof watcherCallback).toBe('function')

    const reloadDeferred = createDeferred()
    server.ws.send = (payload) => {
      if (payload?.type === 'full-reload') reloadDeferred.resolve()
    }
    const yamlPath = path.resolve(process.cwd(), 'openapi.yaml')
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await reloadDeferred.promise
  })

  it('ignores file changes outside input directory', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    const sendSpy = vi.fn<(payload: { type: string }) => void>()
    server.ws.send = (payload) => {
      sendSpy(payload)
    }
    if (watcherCallback) await watcherCallback('change', '/some/other/place/file.yaml')
    await new Promise((resolve) => setTimeout(resolve, 250))

    expect(sendSpy).not.toHaveBeenCalled()
  })

  // `spec-old` starts with `spec` as a string and is a different directory. Comparing
  // the paths as text used to let an edit there rerun the generators.
  // `spec-old` は文字列としては `spec` で始まるが、別のディレクトリである。パスを
  // 文字列として比較していたため、そこでの編集でも再生成が走っていた。
  it('ignores a sibling directory whose name starts with the input directory name', async () => {
    const configuration = {
      input: 'spec/openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }
    const { parseOpenAPI } = await import('../openapi/index.js')

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded
    vi.mocked(parseOpenAPI).mockClear()

    const siblingPath = path.resolve(process.cwd(), 'spec-old/openapi.yaml')
    if (watcherCallback) await watcherCallback('change', siblingPath)
    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(parseOpenAPI).not.toHaveBeenCalled()
  })

  // A `$ref` can point at a file anywhere on disk, so the input directory does not cover
  // every edit that changes the output. The file is handed to the watcher by name and an
  // edit to it regenerates.
  // `$ref` はディスク上のどこにあるファイルでも指せるため、入力ディレクトリだけでは
  // 出力を変える編集をすべて拾えない。そのファイルは名前で watcher に渡され、
  // 編集されると再生成が走る。
  it('regenerates when a file referenced from outside the input directory changes', async () => {
    const root = process.cwd()
    const sharedPath = path.join(root, 'shared/item.yaml')
    await fsp.mkdir(path.join(root, 'spec'), { recursive: true })
    await fsp.mkdir(path.join(root, 'shared'), { recursive: true })
    await fsp.writeFile(sharedPath, 'type: object\n', 'utf8')
    await fsp.writeFile(
      path.join(root, 'spec/openapi.yaml'),
      [
        'openapi: 3.1.0',
        'info: { title: A, version: "1" }',
        'paths: {}',
        'components:',
        '  schemas:',
        '    Item:',
        "      $ref: '../shared/item.yaml'",
        '',
      ].join('\n'),
      'utf8',
    )
    const configuration = {
      input: 'spec/openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }
    const addSpy = vi.fn<(paths: string | readonly string[]) => void>()
    server.watcher.add = addSpy
    const { parseOpenAPI } = await import('../openapi/index.js')

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded
    expect(addSpy).toHaveBeenCalledWith([sharedPath])
    vi.mocked(parseOpenAPI).mockClear()

    await fsp.writeFile(sharedPath, 'type: string\n', 'utf8')
    if (watcherCallback) await watcherCallback('change', sharedPath)

    await waitFor(() => {
      expect(parseOpenAPI).toHaveBeenCalled()
    })
  })

  it('ignores non-yaml/json/tsp files inside input directory', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    const sendSpy = vi.fn<(payload: { type: string }) => void>()
    server.ws.send = (payload) => {
      sendSpy(payload)
    }
    const txtPath = path.resolve(process.cwd(), 'note.txt')
    if (watcherCallback) await watcherCallback('change', txtPath)
    await new Promise((resolve) => setTimeout(resolve, 250))

    expect(sendSpy).not.toHaveBeenCalled()
  })

  it('handles config file change via watcher callback', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    const configPath = path.resolve(process.cwd(), 'hono-takibi.config.ts')
    if (watcherCallback) await watcherCallback('change', configPath)

    // Debounced, so the handler has not run at the moment the callback returns.
    await waitFor(() => {
      expect(logSpy).toHaveBeenCalledWith('config changed')
    })
    logSpy.mockRestore()
  })

  // The watcher used to be registered only after the first config read succeeded, so a
  // config that was broken at startup left the inputs unwatched even once it was fixed.
  // 以前は最初の config 読み込みが成功した後にしか watcher を登録していなかったため、
  // 起動時に config が壊れていると、直した後も入力ファイルが監視されなかった。
  it('watches the input once a config that failed at startup is fixed', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { server } = createMockViteDevServer({})
    server.ssrLoadModule = () => Promise.resolve({ default: { input: 'invalid.txt' } })
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith(
        '❌ config: Invalid config: input: must be .yaml | .yml | .json | .tsp, or an http(s) URL',
      )
    })
    expect(typeof watcherCallback).toBe('function')

    const fixedDeferred = createDeferred()
    server.ws.send = (payload) => {
      if (payload?.type === 'full-reload') fixedDeferred.resolve()
    }
    server.ssrLoadModule = () =>
      Promise.resolve({
        default: {
          input: 'openapi.yaml',
          routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
        },
      })
    const configPath = path.resolve(process.cwd(), 'hono-takibi.config.ts')
    if (watcherCallback) await watcherCallback('change', configPath)
    await fixedDeferred.promise

    // Removing an output is what makes the next pass change something, so the reload
    // below can only come from the input edit having been seen.
    await fsp.rm(path.join(testState.sandboxDirectory, 'out/route/getPets.ts'))
    const regeneratedDeferred = createDeferred()
    server.ws.send = (payload) => {
      if (payload?.type === 'full-reload') regeneratedDeferred.resolve()
    }
    const yamlPath = path.resolve(process.cwd(), 'openapi.yaml')
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await regeneratedDeferred.promise
    errorSpy.mockRestore()
  })

  // --- runAllGenerationTasks: error paths ---

  it('logs error and does not send full-reload when parseOpenAPI fails', async () => {
    const { parseOpenAPI } = await import('../openapi/index.js')
    // `OpenAPIError` is module-private, so take a real one from the unmocked parser.
    const actual = await vi.importActual<typeof OpenAPIModule>('../openapi/index.js')
    const failure = await Effect.runPromise(
      Effect.flip(actual.parseOpenAPI(`${testState.sandboxDirectory}/missing.yaml`)),
    )
    vi.mocked(parseOpenAPI).mockReturnValueOnce(Effect.fail(failure))

    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const { server } = createMockViteDevServer(configuration)
    const sendSpy = vi.fn<(payload: { type: string }) => void>()
    server.ws.send = (payload) => {
      sendSpy(payload)
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await waitFor(() => {
      expect(logSpy).toHaveBeenCalledWith(`❌ parseOpenAPI: ${failure.message}`)
    })
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(sendSpy).not.toHaveBeenCalledWith({ type: 'full-reload' })
    logSpy.mockRestore()
  })

  // The package check runs before the jobs; its failure is logged like a document's.
  // パッケージの検査はジョブの前に走り、失敗はドキュメントの失敗と同じように記録される。
  it('logs a config error when a split output in another package names no package', async () => {
    const { parseOpenAPI } = await import('../openapi/index.js')
    vi.mocked(parseOpenAPI).mockReturnValueOnce(
      Effect.succeed({
        openapi: '3.1.0',
        info: { title: 'Pets', version: '1.0.0' },
        paths: {
          '/pets': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: { 'application/json': { schema: { $ref: '#/components/schemas/Pet' } } },
                },
              },
            },
          },
        },
        components: { schemas: { Pet: { type: 'object' } } },
      } as unknown as OpenAPI),
    )
    const schemas = path.join(testState.sandboxDirectory, 'out/schemas')
    fs.mkdirSync(schemas, { recursive: true })
    fs.writeFileSync(path.join(schemas, 'package.json'), '{ "name": "@packages/schemas" }')
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/routes'), split: true },
      components: { schemas: { output: schemas, split: true } },
    }
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const { server } = createMockViteDevServer(configuration)

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await waitFor(() => {
      expect(logSpy).toHaveBeenCalledWith(
        `❌ config: routes imports components.schemas from another package: set components.schemas.package to the name of the package ${schemas} is written into.`,
      )
    })
    logSpy.mockRestore()
  })

  it('logs config error when output path is not .ts', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const configuration = {
      input: 'openapi.yaml',
      output: path.join(testState.sandboxDirectory, 'out/routes.json'),
    }
    const { server } = createMockViteDevServer(configuration)

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(errorSpy).toHaveBeenCalledWith('❌ config: Invalid config: output: must be .ts file')
    errorSpy.mockRestore()
  })

  // --- generators broader coverage ---

  it('runs full pipeline: type/mock/docs/test/template + all clients', async () => {
    const configuration = {
      input: 'openapi.yaml',
      output: path.join(testState.sandboxDirectory, 'out/single.ts'),
      template: {},
      client: { output: path.join(testState.sandboxDirectory, 'out/lib/client.ts') },
      type: { output: path.join(testState.sandboxDirectory, 'out/types.ts') },
      mock: { output: path.join(testState.sandboxDirectory, 'out/mock.ts') },
      docs: { output: path.join(testState.sandboxDirectory, 'out/api.md') },
      rpc: { output: path.join(testState.sandboxDirectory, 'out/rpc/index.ts') },
      swr: { output: path.join(testState.sandboxDirectory, 'out/swr/index.ts') },
      'tanstack-query': { output: path.join(testState.sandboxDirectory, 'out/tanstack/index.ts') },
      'svelte-query': { output: path.join(testState.sandboxDirectory, 'out/svelte/index.ts') },
      'vue-query': { output: path.join(testState.sandboxDirectory, 'out/vue/index.ts') },
    }
    const { server } = createMockViteDevServer(configuration)
    const plugin = honoTakibiVite()
    plugin.configureServer(server)

    const core = await import('../core/index.js')
    await waitFor(() => {
      expect(core.takibi).toHaveBeenCalled()
      expect(core.type).toHaveBeenCalled()
      expect(core.mock).toHaveBeenCalled()
      expect(core.docs).toHaveBeenCalled()
      expect(core.rpc).toHaveBeenCalled()
    })
    const hookLibraries = vi.mocked(core.hooks).mock.calls.map((call) => call[3])
    expect(hookLibraries).toStrictEqual(['swr', 'tanstack-query', 'vue-query', 'svelte-query'])
  })

  it('runs every component generator branch', async () => {
    const configuration = {
      input: 'openapi.yaml',
      webhooks: { output: path.join(testState.sandboxDirectory, 'out/webhooks.ts') },
      components: {
        schemas: { output: path.join(testState.sandboxDirectory, 'out/schemas.ts') },
        parameters: { output: path.join(testState.sandboxDirectory, 'out/parameters.ts') },
        headers: { output: path.join(testState.sandboxDirectory, 'out/headers.ts') },
        securitySchemes: { output: path.join(testState.sandboxDirectory, 'out/security.ts') },
        requestBodies: { output: path.join(testState.sandboxDirectory, 'out/bodies.ts') },
        responses: { output: path.join(testState.sandboxDirectory, 'out/responses.ts') },
        examples: { output: path.join(testState.sandboxDirectory, 'out/examples.ts') },
        links: { output: path.join(testState.sandboxDirectory, 'out/links.ts') },
        callbacks: { output: path.join(testState.sandboxDirectory, 'out/callbacks.ts') },
        pathItems: { output: path.join(testState.sandboxDirectory, 'out/pathItems.ts') },
        mediaTypes: { output: path.join(testState.sandboxDirectory, 'out/mediaTypes.ts') },
      },
    }
    const { server } = createMockViteDevServer(configuration)
    const plugin = honoTakibiVite()
    plugin.configureServer(server)

    const core = await import('../core/index.js')
    await waitFor(() => {
      expect(core.parameters).toHaveBeenCalled()
      expect(core.headers).toHaveBeenCalled()
      expect(core.securitySchemes).toHaveBeenCalled()
      expect(core.requestBodies).toHaveBeenCalled()
      expect(core.responses).toHaveBeenCalled()
      expect(core.examples).toHaveBeenCalled()
      expect(core.links).toHaveBeenCalled()
      expect(core.callbacks).toHaveBeenCalled()
      expect(core.pathItems).toHaveBeenCalled()
      expect(core.mediaTypes).toHaveBeenCalled()
      expect(core.webhooks).toHaveBeenCalled()
    })
  })

  it('logs error when a generator returns failure result', async () => {
    const core = await import('../core/index.js')
    // Any error in `takibi`'s channel will do; the plugin only reads `.message`.
    vi.mocked(core.takibi).mockReturnValueOnce(
      Effect.fail(new FormatError({ message: 'takibi internal failure' })),
    )
    const configuration = {
      input: 'openapi.yaml',
      output: path.join(testState.sandboxDirectory, 'out/single.ts'),
    }
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const { server } = createMockViteDevServer(configuration)

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await waitFor(() => {
      expect(logSpy).toHaveBeenCalledWith('❌ zod-openapi: takibi internal failure')
    })
    logSpy.mockRestore()
  })

  it('handleHotUpdate logs config error when invalid config is loaded later', async () => {
    const initialConfiguration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(initialConfiguration)
    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    server.ssrLoadModule = () => Promise.resolve({ default: { input: 'broken.txt' } })
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    plugin.handleHotUpdate({ file: 'hono-takibi.config.ts', server })

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith(
        '❌ config: Invalid config: input: must be .yaml | .yml | .json | .tsp, or an http(s) URL',
      )
    })
    errorSpy.mockRestore()
  })

  it('does not send full-reload when config has no outputs', async () => {
    const configuration = { input: 'openapi.yaml' }
    const { server } = createMockViteDevServer(configuration)
    const sendSpy = vi.fn<(payload: { type: string }) => void>()
    server.ws.send = (payload) => {
      sendSpy(payload)
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)

    const { parseOpenAPI } = await import('../openapi/index.js')
    await waitFor(() => {
      expect(parseOpenAPI).toHaveBeenCalled()
    })
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(sendSpy).not.toHaveBeenCalledWith({ type: 'full-reload' })
  })

  // --- input content hash short-circuit ---

  it('skips regeneration (including split cleanup) when watched input contents are unchanged', async () => {
    await fsp.writeFile('openapi.yaml', 'openapi: 3.1.0', 'utf8')
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    // A skipped run must not run the split cleanup either, or this file would vanish.
    await fsp.writeFile(
      path.join(testState.sandboxDirectory, 'out/route/marker.ts'),
      '// not produced by generators',
      'utf8',
    )
    const callsAfterInitialRun = vi.mocked(routeMock).mock.calls.length
    const sendSpy = vi.fn<(payload: { type: string }) => void>()
    server.ws.send = (payload) => {
      sendSpy(payload)
    }
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const yamlPath = path.resolve(process.cwd(), 'openapi.yaml')
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await waitFor(() => {
      expect(logSpy).toHaveBeenCalledWith('⏭️ input unchanged - skipped regeneration')
    })

    expect(vi.mocked(routeMock).mock.calls).toHaveLength(callsAfterInitialRun)
    await expect(
      fileExists(path.join(testState.sandboxDirectory, 'out/route/marker.ts')),
    ).resolves.toBe(true)
    expect(sendSpy).not.toHaveBeenCalledWith({ type: 'full-reload' })
    logSpy.mockRestore()
  })

  it('regenerates when a declared output is missing even if input is unchanged', async () => {
    await fsp.writeFile('openapi.yaml', 'openapi: 3.1.0', 'utf8')
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    const callsAfterInitialRun = vi.mocked(routeMock).mock.calls.length
    await fsp.rm(path.join(testState.sandboxDirectory, 'out/route'), {
      recursive: true,
      force: true,
    })
    const reloadDeferred = createDeferred()
    server.ws.send = (payload) => {
      if (payload?.type === 'full-reload') reloadDeferred.resolve()
    }
    const yamlPath = path.resolve(process.cwd(), 'openapi.yaml')
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await reloadDeferred.promise

    expect(vi.mocked(routeMock).mock.calls).toHaveLength(callsAfterInitialRun + 1)
    expect(fs.existsSync(path.join(testState.sandboxDirectory, 'out/route'))).toBe(true)
  })

  it('config change regenerates even when input is unchanged, then unchanged input skips', async () => {
    await fsp.writeFile('openapi.yaml', 'openapi: 3.1.0', 'utf8')
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    const callsAfterInitialRun = vi.mocked(routeMock).mock.calls.length
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const configPath = path.resolve(process.cwd(), 'hono-takibi.config.ts')
    if (watcherCallback) await watcherCallback('change', configPath)
    await waitFor(() => {
      expect(vi.mocked(routeMock).mock.calls).toHaveLength(callsAfterInitialRun + 1)
    })

    const yamlPath = path.resolve(process.cwd(), 'openapi.yaml')
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await waitFor(() => {
      expect(logSpy).toHaveBeenCalledWith('⏭️ input unchanged - skipped regeneration')
    })
    expect(vi.mocked(routeMock).mock.calls).toHaveLength(callsAfterInitialRun + 1)
    logSpy.mockRestore()
  })

  it('regenerates on every event when watched input files are absent', async () => {
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    const callsAfterInitialRun = vi.mocked(routeMock).mock.calls.length
    const yamlPath = path.resolve(process.cwd(), 'openapi.yaml')
    const firstReload = createDeferred()
    server.ws.send = (payload) => {
      if (payload?.type === 'full-reload') firstReload.resolve()
    }
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await firstReload.promise
    expect(vi.mocked(routeMock).mock.calls).toHaveLength(callsAfterInitialRun + 1)

    const secondReload = createDeferred()
    server.ws.send = (payload) => {
      if (payload?.type === 'full-reload') secondReload.resolve()
    }
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await secondReload.promise
    expect(vi.mocked(routeMock).mock.calls).toHaveLength(callsAfterInitialRun + 2)
  })

  it('serializes an overlapping config-change run with an in-flight input-change run', async () => {
    await fsp.writeFile('openapi.yaml', 'openapi: 3.1.0', 'utf8')
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    const configLoadState = { count: 0 }
    server.ssrLoadModule = (_moduleId: string) => {
      configLoadState.count += 1
      return Promise.resolve({ default: configuration })
    }
    const gate = createDeferred()
    vi.mocked(routeMock).mockReturnValueOnce(
      Effect.promise(() => gate.promise).pipe(
        Effect.as('Generated route code written to out/route'),
      ),
    )

    const callsAfterInitialRun = vi.mocked(routeMock).mock.calls.length
    await fsp.writeFile('openapi.yaml', 'openapi: 3.1.0\ninfo:\n  title: changed', 'utf8')
    const yamlPath = path.resolve(process.cwd(), 'openapi.yaml')
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await waitFor(() => {
      expect(vi.mocked(routeMock).mock.calls).toHaveLength(callsAfterInitialRun + 1)
    })

    const configPath = path.resolve(process.cwd(), 'hono-takibi.config.ts')
    const configEvent = watcherCallback ? watcherCallback('change', configPath) : undefined
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(configLoadState.count).toBe(0)

    gate.resolve()
    await waitFor(() => {
      expect(configLoadState.count).toBe(1)
    })
    await configEvent
  })

  it('regenerates when watched input content changes', async () => {
    await fsp.writeFile('openapi.yaml', 'openapi: 3.1.0', 'utf8')
    const configuration = {
      input: 'openapi.yaml',
      routes: { output: path.join(testState.sandboxDirectory, 'out/route'), split: true },
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    const callsAfterInitialRun = vi.mocked(routeMock).mock.calls.length
    const reloadDeferred = createDeferred()
    server.ws.send = (payload) => {
      if (payload?.type === 'full-reload') reloadDeferred.resolve()
    }
    await fsp.writeFile('openapi.yaml', 'openapi: 3.1.0\ninfo:\n  title: changed', 'utf8')
    const yamlPath = path.resolve(process.cwd(), 'openapi.yaml')
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await reloadDeferred.promise

    expect(vi.mocked(routeMock).mock.calls).toHaveLength(callsAfterInitialRun + 1)
  })

  // --- output snapshot: reload only when output files change ---

  it('does not send full-reload when regenerated outputs are byte-identical', async () => {
    await fsp.writeFile('openapi.yaml', 'openapi: 3.1.0', 'utf8')
    const configuration = {
      input: 'openapi.yaml',
      output: path.join(testState.sandboxDirectory, 'out/single.ts'),
    }
    const { server, reloaded } = createMockViteDevServer(configuration)
    let watcherCallback: ((eventType: string, filePath: string) => void | Promise<void>) | undefined
    server.watcher.on = (_event: 'all', callback) => {
      watcherCallback = callback
    }

    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded

    const core = await import('../core/index.js')
    const callsAfterInitialRun = vi.mocked(core.takibi).mock.calls.length
    const sendSpy = vi.fn<(payload: { type: string }) => void>()
    server.ws.send = (payload) => {
      sendSpy(payload)
    }
    // Input bytes change (hash short-circuit does not engage) but the parsed
    // document is identical, so the regenerated output is byte-identical and
    // the real writeFile leaves the file untouched.
    await fsp.writeFile('openapi.yaml', 'openapi: 3.1.0 # comment only', 'utf8')
    const yamlPath = path.resolve(process.cwd(), 'openapi.yaml')
    if (watcherCallback) await watcherCallback('change', yamlPath)
    await waitFor(() => {
      expect(vi.mocked(core.takibi).mock.calls).toHaveLength(callsAfterInitialRun + 1)
    })
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(sendSpy).not.toHaveBeenCalledWith({ type: 'full-reload' })
  })

  // --- what the plugin tracks, watches, and where it resolves from (#616) ---

  it('removes the client file once the config no longer names it', async () => {
    const clientFile = path.join(process.cwd(), 'out/lib/client.ts')
    const withoutClient = {
      input: 'openapi.yaml',
      output: path.join(process.cwd(), 'out/single.ts'),
      template: {},
    }
    const { server, reloaded } = createMockViteDevServer({
      ...withoutClient,
      client: { output: clientFile },
    })
    const plugin = honoTakibiVite()
    plugin.configureServer(server)
    await reloaded
    // The mocked client generator writes nothing, so the file it would have left is put there.
    await fsp.mkdir(path.dirname(clientFile), { recursive: true })
    await fsp.writeFile(clientFile, '// client', 'utf8')

    server.ssrLoadModule = (_moduleId: string) => Promise.resolve({ default: withoutClient })
    plugin.handleHotUpdate({ file: 'hono-takibi.config.ts', server })

    await waitFor(() => {
      expect(fs.existsSync(clientFile)).toBe(false)
    })
  })

  it('watches every input extension under the input directory', async () => {
    const root = process.cwd()
    const addSpy = vi.fn<(paths: string | readonly string[]) => void>()
    const { server, reloaded } = createMockViteDevServer({
      input: 'spec/openapi.yaml',
      output: './out/single.ts',
    })
    server.watcher.add = addSpy

    honoTakibiVite().configureServer(server)
    await reloaded

    expect(addSpy.mock.calls).toStrictEqual([
      [path.join(root, 'hono-takibi.config.ts')],
      [
        [
          path.join(root, 'spec/openapi.yaml'),
          `${root}/spec/**/*.yaml`,
          `${root}/spec/**/*.yml`,
          `${root}/spec/**/*.json`,
          `${root}/spec/**/*.tsp`,
        ],
      ],
    ])
  })

  // `vite --root app`, or a monorepo run from the top: the working directory is not the root.
  it('resolves the config, the input and the outputs from the root Vite resolved', async () => {
    const workingDirectory = process.cwd()
    const root = path.join(workingDirectory, 'app')
    const addSpy = vi.fn<(paths: string | readonly string[]) => void>()
    const { server, reloaded } = createMockViteDevServer({
      input: 'openapi.yaml',
      output: './src/routes.ts',
    })
    server.watcher.add = addSpy

    const plugin = honoTakibiVite()
    plugin.configResolved({ root, command: 'serve' })
    plugin.configureServer(server)
    await reloaded

    expect(addSpy.mock.calls).toStrictEqual([
      [path.join(root, 'hono-takibi.config.ts')],
      [
        [
          path.join(root, 'openapi.yaml'),
          `${root}/**/*.yaml`,
          `${root}/**/*.yml`,
          `${root}/**/*.json`,
          `${root}/**/*.tsp`,
        ],
      ],
    ])
    expect(fs.existsSync(path.join(root, 'src/routes.ts'))).toBe(true)
    expect(fs.existsSync(path.join(workingDirectory, 'src/routes.ts'))).toBe(false)
  })

  it('reads the config file the option names', async () => {
    const configFile = path.join(process.cwd(), 'config/takibi.config.ts')
    const resolveSpy = vi.fn<(moduleId: string) => Promise<{ id: string } | null>>(
      (moduleId: string) => Promise.resolve({ id: moduleId }),
    )
    const { server, reloaded } = createMockViteDevServer({
      input: 'openapi.yaml',
      output: './out/single.ts',
    })
    server.pluginContainer.resolveId = resolveSpy
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

    const plugin = honoTakibiVite({ config: 'config/takibi.config.ts' })
    plugin.configureServer(server)
    await reloaded

    expect(resolveSpy.mock.calls).toStrictEqual([[configFile]])
    expect(
      plugin.handleHotUpdate({ file: path.join(process.cwd(), 'hono-takibi.config.ts'), server }),
    ).toBeUndefined()
    expect(plugin.handleHotUpdate({ file: configFile, server })).toStrictEqual([])
    await waitFor(() => {
      expect(logSpy).toHaveBeenCalledWith('config changed')
    })
    logSpy.mockRestore()
  })

  // --- vite build ---

  it('generates at buildStart for vite build', async () => {
    await fsp.writeFile(
      'hono-takibi.config.ts',
      "export default { input: 'openapi.yaml', output: './out/single.ts' }\n",
      'utf8',
    )
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const root = process.cwd()

    const plugin = honoTakibiVite()
    plugin.configResolved({ root, command: 'build' })
    await plugin.buildStart()

    expect(logSpy.mock.calls).toStrictEqual([
      ['🔥 hono-takibi'],
      [`✅ zod-openapi -> ${path.join(root, 'out/single.ts')}`],
    ])
    expect(fs.existsSync(path.join(root, 'out/single.ts'))).toBe(true)
    logSpy.mockRestore()
  })

  // Vite calls `buildStart` for the dev server too, where `configureServer` generates.
  it('does not generate at buildStart for the dev server', async () => {
    await fsp.writeFile(
      'hono-takibi.config.ts',
      "export default { input: 'openapi.yaml', output: './out/single.ts' }\n",
      'utf8',
    )
    const root = process.cwd()

    const plugin = honoTakibiVite()
    plugin.configResolved({ root, command: 'serve' })
    await plugin.buildStart()

    expect(fs.existsSync(path.join(root, 'out/single.ts'))).toBe(false)
  })

  it('fails the build when the config is invalid', async () => {
    await fsp.writeFile(
      'hono-takibi.config.ts',
      "export default { input: 'openapi.txt' }\n",
      'utf8',
    )

    const plugin = honoTakibiVite()
    plugin.configResolved({ root: process.cwd(), command: 'build' })

    await expect(plugin.buildStart()).rejects.toStrictEqual(
      new Error(
        'config: Invalid config: input: must be .yaml | .yml | .json | .tsp, or an http(s) URL',
      ),
    )
  })

  it('fails the build when a generator fails', async () => {
    const core = await import('../core/index.js')
    vi.mocked(core.takibi).mockReturnValueOnce(
      Effect.fail(new FormatError({ message: 'takibi internal failure' })),
    )
    await fsp.writeFile(
      'hono-takibi.config.ts',
      "export default { input: 'openapi.yaml', output: './out/single.ts' }\n",
      'utf8',
    )
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

    const plugin = honoTakibiVite()
    plugin.configResolved({ root: process.cwd(), command: 'build' })

    await expect(plugin.buildStart()).rejects.toStrictEqual(
      new Error('❌ zod-openapi: takibi internal failure'),
    )
    logSpy.mockRestore()
  })
})
