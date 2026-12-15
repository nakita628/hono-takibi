/**
 * Normalize a JSON Schema `type` value into an array of type strings.
 */
export function normalizeTypes(
  type?:
    | 'string'
    | 'number'
    | 'integer'
    | 'date'
    | 'boolean'
    | 'array'
    | 'object'
    | 'null'
    | [
        'string' | 'number' | 'integer' | 'date' | 'boolean' | 'array' | 'object' | 'null',
        ...('string' | 'number' | 'integer' | 'date' | 'boolean' | 'array' | 'object' | 'null')[],
      ]
    | null,
) {
  return type === undefined || type === null ? [] : Array.isArray(type) ? type : [type]
}

/**
 * The Hono path @hono/zod-openapi registers for an OpenAPI path, and the key its client type
 * is built from. It converts only a `{name}` that opens a segment (`ConvertPathType` at the
 * type level, `replaceAll(/\/{(.+?)}/g, '/:$1')` at runtime), so a parameter inside a segment
 * stays as written: `/api/v{version}/{id}` → `/api/v{version}/:id`, `/{section}.{format}` →
 * `/:section.{format}`.
 */
export function toHonoPath(openApiPath: string) {
  return openApiPath.replaceAll(/\/\{([^}]+)\}/gu, '/:$1')
}

/**
 * Generates an array of Zod validator strings from OpenAPI parameter objects.
 */
export function requestParamsArray(
  parameters: {
    readonly [k: string]: { readonly [k: string]: string }
  },
  // A function, as source, that a section runs over the request before it validates it.
  gather: { readonly [section: string]: string } = {},
) {
  return Object.freeze(
    Object.entries(parameters)
      .filter(([, entries]) => Object.keys(entries).length > 0)
      .map(([section, entries]) => {
        const name =
          section === 'path'
            ? 'params'
            : section === 'header'
              ? 'headers'
              : section === 'cookie'
                ? 'cookies'
                : section
        const fields = Object.entries(entries)
          .map(([k, v]) => `${k}:${v}`)
          .join(',')
        const before = gather[section]
        return before === undefined
          ? (`${name}:z.object({${fields}})` as const)
          : (`${name}:z.looseObject({}).transform(${before}).pipe(z.object({${fields}}))` as const)
      }),
  )
}

/**
 * An integer of the document as the bigint literal an `int64` / `uint64` / `bigint`
 * schema takes.
 *
 * `9223372036854775807` (the int64 maximum, common in Java-generated documents) was
 * already rounded to 2^63 when the document was parsed, and `${value}n` would spell that
 * double's shortest form, `9223372036854776000n` (#412, #600): the literal is the exact
 * value the double holds, kept within the range of an `int64` / `uint64`.
 *
 * @example
 * ```ts
 * bigintLiteral(5, 'int64')                    // → '5n'
 * bigintLiteral(9223372036854775807, 'int64')  // → '9223372036854775807n'
 * bigintLiteral(9223372036854775807, 'bigint') // → '9223372036854775808n'
 * ```
 */
export function bigintLiteral(value: number, format: string | undefined | null) {
  const exact = BigInt(value)
  if (format !== 'int64' && format !== 'uint64') return `${exact}n`
  // What a 64-bit integer holds, unsigned and signed.
  const [min, max] = format === 'uint64' ? [0n, 2n ** 64n - 1n] : [-(2n ** 63n), 2n ** 63n - 1n]
  return `${exact < min ? min : exact > max ? max : exact}n`
}

/**
 * Converts a string to a single-quoted TypeScript string literal.
 *
 * Use it for every document-supplied value spliced into generated code as a
 * string (header, query, cookie and path parameter names, …): a raw `'` or
 * line break would otherwise end the literal and let the rest run as code.
 *
 *
 * @example
 * ```ts
 * makeStringLiteral('X-API-Key')  // → "'X-API-Key'"
 * makeStringLiteral("it's")       // → "'it\\'s'"
 * makeStringLiteral('a\nb')       // → "'a\\nb'"
 * ```
 */
export function makeStringLiteral(value: string) {
  const escaped = value
    .replaceAll('\\', '\\\\')
    .replaceAll("'", "\\'")
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('	', '\\t')
  return `'${escaped}'` as const
}

/**
 * Escapes unescaped forward slashes in a string that will be embedded inside a
 * regular-expression literal (`/.../`).
 *
 * A value taken from an OpenAPI document (`pattern`, `x-emailRegex`,
 * `x-urlProtocol`, `x-urlHostname`, …) must not be able to terminate the
 * generated literal — an unescaped `/` would close it and let arbitrary code
 * follow. Slashes already escaped (`\/`) are left untouched.
 *
 * The source is scanned as escape pairs, so a slash after an escaped backslash
 * (`\\/`) is still recognised as unescaped. Line terminators, which a regex
 * literal cannot contain, become their escape sequences (same meaning), and a
 * trailing lone backslash — which would escape the closing `/` — is doubled.
 *
 *
 * @example
 * ```ts
 * escapeRegexLiteral('^https?$')   // → '^https?$'
 * escapeRegexLiteral('a/b')        // → 'a\\/b'
 * escapeRegexLiteral('a\\/b')      // → 'a\\/b'
 * escapeRegexLiteral('a\\\\/b')    // → 'a\\\\\\/b'
 * escapeRegexLiteral('a\nb')       // → 'a\\nb'
 * ```
 */
export function escapeRegexLiteral(source: string) {
  const lineTerminators: { readonly [k: string]: string } = {
    '\n': '\\n',
    '\r': '\\r',
    '\u2028': '\\u2028',
    '\u2029': '\\u2029',
  }
  return source.replaceAll(
    /\\([\s\S]?)|[/\n\r\u2028\u2029]/gu,
    (match: string, escaped: string | undefined) => {
      if (escaped === undefined) {
        return match === '/' ? '\\/' : (lineTerminators[match] ?? match)
      }
      if (escaped === '') return '\\\\'
      return lineTerminators[escaped] ?? match
    },
  )
}

/**
 * Escapes the HTML special characters in a string that will be embedded as
 * element text or inside a double-quoted attribute value (`<a href="...">`).
 *
 * Free-form OpenAPI fields (`info.title`, `servers[].url`, `info.contact`,
 * `info.license`, tag names, …) flow into the generated documentation's HTML.
 * Without escaping, a `&`, `<`, `>`, or `"` in those values breaks the markup
 * (or injects elements when the docs are rendered). `'` is intentionally left
 * untouched — it needs no escaping in text or double-quoted attributes, and
 * escaping it would needlessly churn output for values like `Bob's API`.
 *
 *
 * @example
 * ```ts
 * escapeHtml('My API')             // → 'My API'
 * escapeHtml('a?x=1&y=2')          // → 'a?x=1&amp;y=2'
 * escapeHtml('"><script>')         // → '&quot;&gt;&lt;script&gt;'
 * ```
 */
export function escapeHtml(source: string) {
  return source
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/**
 * Builds a named import line for a module specifier.
 * Returns an empty string when there are no names to import.
 */
export function renderNamedImport(names: readonly string[], spec: string) {
  const unique = [...new Set(names)]
  return unique.length > 0 ? (`import{${unique.join(',')}}from'${spec}'` as const) : ('' as const)
}

/**
 * Converts the first character of a string to lowercase.
 *
 * @example
 * ```ts
 * uncapitalize('Hello')  // → 'hello'
 * uncapitalize('ABC')    // → 'aBC'
 * uncapitalize('')       // → ''
 * ```
 */
export function uncapitalize(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

/**
 * Lower-cases the leading word of a PascalCase identifier, keeping an acronym whole:
 * `Users` → `users`, `APIKeys` → `apiKeys`, `ZodOpenAPIHono` → `zodOpenAPIHono`.
 */
export function uncapitalizeWord(text: string) {
  return text.replace(/^[A-Z]+(?=[A-Z][a-z]|[^A-Za-z]|$)|^[A-Z]/u, (m) => m.toLowerCase())
}

/**
 * Converts the first character of a string to uppercase.
 *
 * @example
 * ```ts
 * capitalize('hello')  // → 'Hello'
 * capitalize('abc')    // → 'Abc'
 * capitalize('')       // → ''
 * ```
 */
export function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * Appends a suffix to a string unconditionally.
 *
 * Always concatenates the suffix to ensure unique variable names even when
 * the original name already ends with the suffix (e.g., an OpenAPI schema
 * named `UserSchema` must produce the variable `UserSchemaSchema`).
 *
 *
 * @example
 * ```ts
 * ensureSuffix('User', 'Schema')           // → 'UserSchema'
 * ensureSuffix('UserSchema', 'Schema')     // → 'UserSchemaSchema'
 * ensureSuffix('file', '.ts')              // → 'file.ts'
 * ```
 */
export function ensureSuffix(text: string, suffix: string) {
  return `${text}${suffix}` as const
}

/**
 * Undoes the percent-encoding of one `$ref` segment. A segment that is not valid
 * percent-encoding (`Foo%ZZ`) is kept as it is: no `$ref` makes the generator throw, it
 * just names a component that is not there.
 */
export function decodePercent(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * Generates a Zod schema constant and optional inferred type alias.
 *
 *
 * @example
 * zodToOpenAPISchema('User', 'z.object({name: z.string()})', true, true)
 * // → 'export const UserSchema = z.object({name: z.string()}).openapi("User")\n\nexport type User = z.infer<typeof UserSchema>'
 *
 * `.readonly()` is no concern of this function: `zodToOpenAPI` puts it on the objects and
 * arrays of a schema when asked, and a scalar never takes it. `Readonly<number>` is `number`,
 * but on a branded scalar `.readonly()` wraps the brand and loses the primitive.
 */
export function zodToOpenAPISchema(
  schemaName: string,
  zodSchema: string,
  exportSchema: boolean,
  exportType: boolean,
  notComponentSchema?: boolean,
) {
  const schemaCode = exportSchema
    ? (`export const ${schemaName}=${zodSchema}` as const)
    : (`const ${schemaName}=${zodSchema}` as const)
  const typeName = schemaName.replace(/Schema$/u, '')
  const componentSchemaCode = exportSchema
    ? (`export const ${schemaName}=${zodSchema}.openapi('${typeName}')` as const)
    : (`const ${schemaName}=${zodSchema}.openapi('${typeName}')` as const)
  const zodInferCode = exportType
    ? (`\n\nexport type ${typeName}=z.infer<typeof ${schemaName}>` as const)
    : ('' as const)
  if (notComponentSchema === true) return `${schemaCode}${zodInferCode}` as const
  return `${componentSchemaCode}${zodInferCode}` as const
}

/**
 * Generates a barrel file content with sorted export statements.
 *
 *
 * @example
 * ```ts
 * makeBarrel({ User: {}, Post: {}, Comment: {} })
 * // Returns:
 * // "export * from './comment'\nexport * from './post'\nexport * from './user'\n"
 * ```
 */
export function makeBarrel(value: { readonly [k: string]: unknown }) {
  return `${Object.keys(value)
    .toSorted()
    .map((k) => `export * from './${k.charAt(0).toLowerCase() + k.slice(1)}'`)
    .join('\n')}\n`
}

/**
 * A value of the document as the JSON `CANONICAL_JSON_REPLACER` writes for an equal value.
 *
 * @example
 * ```ts
 * canonicalJson({ b: 2, a: 1 })
 * // → '{"a":1,"b":2}'
 * ```
 */
export function canonicalJson(value: unknown) {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  )
}

export function statusCodeToNumber(statusCode: string) {
  if (statusCode === 'default') return 200
  if (statusCode.toUpperCase().endsWith('XX')) {
    return Number.parseInt(statusCode.charAt(0), 10) * 100
  }
  return Number.parseInt(statusCode, 10)
}

export function cyclicNodes(deps: ReadonlyMap<string, readonly string[]>) {
  const indices = new Map<string, number>()
  const lowLinks = new Map<string, number>()
  const onStack = new Set<string>()
  const stack: string[] = []
  const result = new Set<string>()
  const open = (node: string) => {
    const index = indices.size
    indices.set(node, index)
    lowLinks.set(node, index)
    stack.push(node)
    onStack.add(node)
  }
  const close = (node: string) => {
    if (lowLinks.get(node) !== indices.get(node)) return
    const sccStart = stack.lastIndexOf(node)
    const scc = stack.slice(sccStart)
    stack.length = sccStart
    for (const member of scc) {
      onStack.delete(member)
    }
    if (scc.length > 1 || (deps.get(node) ?? []).includes(node)) {
      for (const member of scc) {
        result.add(member)
      }
    }
  }
  const connect = (root: string) => {
    open(root)
    const frames = [{ node: root, depIndex: 0 }]
    while (frames.length > 0) {
      const frame = frames.at(-1)
      if (frame === undefined) return
      const dep = (deps.get(frame.node) ?? [])[frame.depIndex]
      if (dep === undefined) {
        close(frame.node)
        frames.length -= 1
        const parent = frames.at(-1)
        if (parent !== undefined) {
          lowLinks.set(
            parent.node,
            Math.min(lowLinks.get(parent.node) ?? 0, lowLinks.get(frame.node) ?? 0),
          )
        }
        continue
      }
      frame.depIndex += 1
      if (!indices.has(dep)) {
        open(dep)
        frames.push({ node: dep, depIndex: 0 })
      } else if (onStack.has(dep)) {
        lowLinks.set(frame.node, Math.min(lowLinks.get(frame.node) ?? 0, indices.get(dep) ?? 0))
      }
    }
  }
  for (const node of deps.keys()) {
    if (!indices.has(node)) connect(node)
  }
  return result
}
