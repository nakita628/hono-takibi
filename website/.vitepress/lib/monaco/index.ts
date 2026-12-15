import type { MonacoEditor } from '@guolao/vue-monaco-editor'

// Pinned to the versions hono-takibi generates for; bump together with the
// hono-takibi devDependency.
const HONO_VERSION = '4.12.22'
const ZOD_VERSION = '4.5.4'
const HONO_ZOD_OPENAPI_VERSION = '1.4.0'

const ZOD_OPENAPI_AUGMENT_BODY = `
  interface ZodType {
    openapi(refId: string, metadata?: { readonly [k: string]: unknown }): this
    openapi(metadata: { readonly [k: string]: unknown }): this
  }
`

const EXTRA_LIB_MODULES = [
  {
    alias: '@hono/zod-openapi',
    spec: `@hono/zod-openapi@${HONO_ZOD_OPENAPI_VERSION}?deps=hono@${HONO_VERSION},zod@${ZOD_VERSION}`,
    path: 'file:///node_modules/@hono/zod-openapi/index.d.ts',
    augmentBody: '',
    augmentTargetMarker: '',
    excludeModulePrefixes: ['zod'],
  },
  {
    alias: 'zod',
    spec: `zod@${ZOD_VERSION}`,
    path: 'file:///node_modules/zod/index.d.ts',
    augmentBody: ZOD_OPENAPI_AUGMENT_BODY,
    augmentTargetMarker: 'interface ZodType',
    excludeModulePrefixes: [],
  },
]

// The monaco-editor package and its workers stay behind this dynamic import so
// statically importing this module never pulls them into the page chunk.
export async function loadMonaco() {
  const [monaco, { default: EditorWorker }, { default: JsonWorker }, { default: TsWorker }] =
    await Promise.all([
      import('monaco-editor'),
      import('monaco-editor/editor/editor.worker.js?worker'),
      import('monaco-editor/language/json/json.worker.js?worker'),
      import('monaco-editor/language/typescript/ts.worker.js?worker'),
    ])
  // oxlint-disable-next-line unicorn/prefer-global-this -- `self.MonacoEnvironment` is where Monaco looks, in a page and in a worker
  self.MonacoEnvironment = {
    getWorker: (_workerId: string, label: string) => {
      if (label === 'typescript' || label === 'javascript') return new TsWorker()
      if (label === 'json') return new JsonWorker()
      return new EditorWorker()
    },
  }
  return monaco
}

export function configureTypeScriptDefaults(monaco: MonacoEditor) {
  const { typescriptDefaults, ScriptTarget, ModuleKind, ModuleResolutionKind } = monaco.typescript
  typescriptDefaults.setCompilerOptions({
    target: ScriptTarget.ES2020,
    module: ModuleKind.ESNext,
    moduleResolution: ModuleResolutionKind.NodeJs,
    esModuleInterop: true,
    allowSyntheticDefaultImports: true,
    skipLibCheck: true,
    noEmit: true,
    strict: true,
  })
}

function fetchWithTimeout(url: string) {
  return fetch(url, { signal: AbortSignal.timeout(8000) })
}

async function getBundledDts(
  module: { readonly spec: string; readonly alias: string },
  augmentBody = '',
  augmentTargetMarker = '',
  excludeModulePrefixes: readonly string[] = [],
) {
  const ESM_URL_PATTERN =
    /^https:\/\/esm\.sh\/(?:v\d+\/)?(@?[\w.-]+(?:\/[\w.-]+)?)(?:@[\w.\-+]+)?(\/[^?]*)?(?:\?.*)?$/u

  function normalizeModulePath(url: string) {
    const matched = ESM_URL_PATTERN.exec(url)
    if (matched === null) return (url.split('?')[0] ?? url).replace(/\.d\.[mc]?ts$/u, '')
    const pkg = matched[1] ?? ''
    const subpath = (matched[2] ?? '').replace(/\.d\.[mc]?ts$/u, '')
    return `${pkg}${subpath}`
  }

  async function walkDts(
    rootUrl: string,
    visited: ReadonlyMap<string, string>,
  ): Promise<ReadonlyMap<string, string>> {
    if (visited.has(rootUrl)) return visited
    const response = await fetchWithTimeout(rootUrl)
    const dts = response.ok ? await response.text() : ''
    const dtsImports = [...dts.matchAll(/from\s+["']([^"']+)["']/gu)]
      .map((match) => match[1] ?? '')
      .filter((p) => /\.d\.[mc]?ts$/u.test(p))
    const resolvedUrls = dtsImports.map((p) => new URL(p, rootUrl).toString())
    const rewritten = dtsImports.reduce(
      (acc, original, index) =>
        acc.replace(original, normalizeModulePath(resolvedUrls[index] ?? '')),
      dts,
    )
    const next = new Map(visited).set(rootUrl, rewritten)
    return resolvedUrls.reduce<Promise<ReadonlyMap<string, string>>>(
      async (accPromise, childUrl) => walkDts(childUrl, await accPromise),
      Promise.resolve(next),
    )
  }

  const response = await fetchWithTimeout(`https://esm.sh/${module.spec}`)
  if (!response.ok) return ''
  const indexDtsUrl = response.headers.get('x-typescript-types')
  if (indexDtsUrl === null || indexDtsUrl === '') return ''
  const files = await walkDts(indexDtsUrl, new Map())
  const indexModulePath = normalizeModulePath(indexDtsUrl)
  const declarations = [...files.entries()]
    .filter(([url]) => {
      const path = normalizeModulePath(url)
      return !excludeModulePrefixes.some(
        (prefix) => path === prefix || path.startsWith(`${prefix}/`),
      )
    })
    .map(([url, dts]) => `declare module "${normalizeModulePath(url)}"{${dts}}`)
    .join('\n')
  const augmentTargetUrl = augmentTargetMarker
    ? [...files.entries()].find(([_url, dts]) => dts.includes(augmentTargetMarker))?.[0]
    : undefined
  const augmentTarget =
    augmentTargetUrl === undefined || augmentTargetUrl === ''
      ? indexModulePath
      : normalizeModulePath(augmentTargetUrl)
  const augment = augmentBody ? `declare module "${augmentTarget}"{${augmentBody}}` : ''
  return `${declarations}\n${augment}\ndeclare module "${module.alias}" {export * from "${indexModulePath}"}`
}

// Type-acquisition only: the fetched text feeds addExtraLib (monaco's TS
// worker) and nothing else. Failures degrade to no type info — generation
// never depends on it.
export function loadOutputEditorTypes(monaco: MonacoEditor) {
  const { typescriptDefaults } = monaco.typescript
  return Promise.all(
    EXTRA_LIB_MODULES.map(async (mod) => {
      const dts = await getBundledDts(
        { spec: mod.spec, alias: mod.alias },
        mod.augmentBody,
        mod.augmentTargetMarker,
        mod.excludeModulePrefixes,
      )
      if (dts) {
        typescriptDefaults.addExtraLib(dts, mod.path)
      }
    }),
  )
    .then(() => undefined)
    .catch(() => undefined)
}
