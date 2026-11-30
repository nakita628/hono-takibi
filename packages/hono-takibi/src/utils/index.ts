import { parseSync } from 'oxc-parser'

import { ARROW_FUNCTION_PATTERN, IDENTIFIER_PATTERN } from '../constants/index.js'
import type { HTTP_METHODS } from '../constants/index.js'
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
      ],
) {
  return type === undefined ? [] : Array.isArray(type) ? type : [type]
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
 * Generates a PascalCase route name from HTTP method and path.
 *
 *
 * @example
 * methodPath('get', '/users/{id}/posts') // 'getUsersIdPosts'
 */
export function methodPath(method: string, path: string) {
  const hasTrailingSlash = path !== '/' && path.endsWith('/')
  const apiPath = path
    .split('/')
    .filter((segment) => segment !== '')
    .map((segment) =>
      // A segment with no letter or digit (GitLab's `/-/`) would otherwise contribute
      // nothing, and `/groups/{id}/epics` and `/groups/{id}/-/epics` would share a name.
      /[A-Za-z0-9]/u.test(segment)
        ? segment.replaceAll(/[^A-Za-z0-9]/gu, ' ')
        : Array.from(segment, symbolWord).join(' '),
    )
    .join(' ')
    .trim()
    .split(/\s+/u)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join('')
  const suffix = hasTrailingSlash ? 'Index' : ''
  return apiPath ? (`${method}${apiPath}${suffix}` as const) : method
}

/**
 * `methodPath`, made unique within a document. Two paths that differ only in separators
 * or case (`/billable-usage` and `/billable/usage`, `/indicator-types` and
 * `/indicatorTypes`) share a name; the first in document order keeps it, and every later
 * one is numbered (`getEventsIndicatorTypes2`). The number comes from the path alone, so
 * every method of the same path, and every generator that names a route, a handler, a
 * client function or a hook after it, agrees.
 *
 * @example
 * routeName('get', '/events/indicatorTypes', { '/events/indicator-types': {}, '/events/indicatorTypes': {} })
 * // 'getEventsIndicatorTypes2'
 */
export function routeName(method: string, path: string, paths: { readonly [k: string]: unknown }) {
  const ordinal = pathOrdinals(paths).get(path) ?? 0
  const name = methodPath(method, path)
  return ordinal === 0 ? name : `${name}${ordinal + 1}`
}

// Answered once per document: the paths are read in order and each is given its place among
// those it shares a name with. Keyed on the object itself, so the same document reads the same.
const PATH_ORDINALS = new WeakMap<object, ReadonlyMap<string, number>>()

function pathOrdinals(paths: { readonly [k: string]: unknown }) {
  const known = PATH_ORDINALS.get(paths)
  if (known !== undefined) return known
  const seen = new Map<string, number>()
  const ordinals = new Map<string, number>()
  for (const path of Object.keys(paths)) {
    const name = methodPath('', path)
    const count = seen.get(name) ?? 0
    seen.set(name, count + 1)
    ordinals.set(path, count)
  }
  PATH_ORDINALS.set(paths, ordinals)
  return ordinals
}

const SYMBOL_WORDS: { readonly [k: string]: string } = {
  '-': 'Dash',
  _: 'Underscore',
  '.': 'Dot',
  '~': 'Tilde',
  '@': 'At',
  $: 'Dollar',
  '!': 'Bang',
  '*': 'Star',
  '+': 'Plus',
  ',': 'Comma',
  ';': 'Semicolon',
  '=': 'Equals',
  ':': 'Colon',
  '%': 'Percent',
}

/** The word a path segment of punctuation alone is named by, one per character. */
function symbolWord(char: string) {
  return SYMBOL_WORDS[char] ?? `U${(char.codePointAt(0) ?? 0).toString(16).toUpperCase()}`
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
 * Converts a string to a safe TypeScript object key with single quotes.
 *
 * Returns the key as-is if it's a valid JavaScript identifier.
 * Otherwise, wraps it in single quotes with proper escaping for
 * backslashes, single quotes, newlines, carriage returns, and tabs.
 *
 *
 * @example
 * ```ts
 * makeSafeKey('user')        // → 'user'
 * makeSafeKey('_id')         // → '_id'
 * makeSafeKey('123key')      // → "'123key'"
 * makeSafeKey('hello world') // → "'hello world'"
 * makeSafeKey("it's")        // → "'it\\'s'"
 * makeSafeKey('line\nbreak') // → "'line\\nbreak'"
 * ```
 */
export function makeSafeKey(key: string) {
  // `{ __proto__: x }` and `{ '__proto__': x }` set the prototype of the object instead of
  // defining a key; only a computed key defines one.
  if (key === '__proto__') return "['__proto__']"
  if (IDENTIFIER_PATTERN.test(key)) return key
  return makeStringLiteral(key)
}

/** What a 64-bit integer holds, signed and unsigned. */
const INT64_RANGE = [-(2n ** 63n), 2n ** 63n - 1n] as const
const UINT64_RANGE = [0n, 2n ** 64n - 1n] as const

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
export function bigintLiteral(value: number, format: string | undefined) {
  const exact = BigInt(value)
  if (format !== 'int64' && format !== 'uint64') return `${exact}n`
  const [min, max] = format === 'uint64' ? UINT64_RANGE : INT64_RANGE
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

const REGEX_LINE_TERMINATOR_ESCAPES: { readonly [k: string]: string } = {
  '\n': '\\n',
  '\r': '\\r',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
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
/**
 * A `pattern` as a JavaScript regex literal: its source and flags, or `undefined` when no
 * literal can stand for it. A leading inline flag group, `(?i)` / `(?s)` / `(?m)` (PCRE,
 * which JavaScript has not), becomes the flag; a PCRE hex escape in braces, `\x{FFFF}`,
 * becomes `\uFFFF`, or `\u{10FFFF}` with `u` above the BMP (#386); `\p{..}` asks for `u`; a
 * legacy octal escape, `\000`, becomes `\x00` (#408).
 * What is left is compiled once here: a pattern JavaScript rejects (`(?x)`, a possessive
 * quantifier) would otherwise be written into a literal that keeps the whole file from
 * parsing (#370).
 *
 * @example
 * regexLiteral('(?i)^(pay|details)$') // { source: '^(pay|details)$', flags: 'i' }
 * regexLiteral('^[\\x00-\\x{FFFF}]*$') // { source: '^[\\x00-\\uFFFF]*$', flags: '' }
 * regexLiteral('[^/:|\\000-\\037]+') // { source: '[^/:|\\x00-\\x1f]+', flags: '' }
 * regexLiteral('a++') // undefined
 */
export function regexLiteral(pattern: string) {
  const inline = /^\(\?([a-z]+)\)/u.exec(pattern)
  const letters = inline?.[1] ?? ''
  // `x` (ignore whitespace) and the rest have no JavaScript flag: no literal says the same.
  if (letters.split('').some((letter) => !'ims'.includes(letter))) return undefined
  const hex = hexBraceEscapes(inline === null ? pattern : pattern.slice(inline[0].length))
  if (hex === undefined) return undefined
  const source = octalEscapes(hex.source)
  const flags = [
    ...new Set([...letters.split(''), ...(hex.astral || /\\[pP]\{/u.test(source) ? ['u'] : [])]),
  ].join('')
  try {
    return { source, flags: new RegExp(source, flags).flags } as const
  } catch {
    return undefined
  }
}

/** An escape pair, with the braces and the digits of a PCRE hex escape after it if any. */
const HEX_BRACE_ESCAPE = /\\([\s\S])(\{([0-9A-Fa-f]{1,8})\})?/gu

/**
 * The source with every PCRE hex escape in braces, `\x{FFFF}`, written as the JavaScript
 * escape of the same character: `\uFFFF` up to U+FFFF, `\u{10FFFF}` above it, which only
 * the `u` flag reads (`astral`). Without the flag JavaScript reads `\x{` as the letter `x`
 * followed by `{`, and TypeScript rejects the literal (#386). A code above U+10FFFF is no
 * character: `undefined`. The source is read as escape pairs, so an escaped backslash
 * before `x{` is left alone.
 */
function hexBraceEscapes(source: string) {
  const codes = Array.from(source.matchAll(HEX_BRACE_ESCAPE), (match) =>
    match[1] === 'x' && match[3] !== undefined ? Number.parseInt(match[3], 16) : undefined,
  ).filter((code) => code !== undefined)
  if (codes.some((code) => code > 0x10_ff_ff)) return undefined
  const rewritten = source.replaceAll(
    HEX_BRACE_ESCAPE,
    (match: string, escaped: string, _brace: string | undefined, digits: string | undefined) => {
      if (escaped !== 'x' || digits === undefined) return match
      const code = Number.parseInt(digits, 16)
      return code > 0xff_ff
        ? `\\u{${code.toString(16).toUpperCase()}}`
        : `\\u${code.toString(16).toUpperCase().padStart(4, '0')}`
    },
  )
  return { source: rewritten, astral: codes.some((code) => code > 0xff_ff) } as const
}

/**
 * The source with every legacy octal escape (Annex B), `\000` or `\37`, written as the hex
 * escape of the same character, `\x00` or `\x1f`: TypeScript rejects the octal form in a
 * regex literal (TS1487, #408), and V8 reads both the same. Outside a character class a
 * backslash and digits name a capturing group when there are that many (`(a)\1`), and are
 * kept; inside one, or past the count, they are an octal escape. `\0` alone is the NUL
 * escape JavaScript has, and `\8` / `\9` are the identity escapes it has, so both stay.
 */
function octalEscapes(source: string) {
  const groups = capturingGroups(source)
  let out = ''
  let inClass = false
  let i = 0
  while (i < source.length) {
    const char = source[i]
    if (char === '\\') {
      const digits = /^[0-9]+/u.exec(source.slice(i + 1))?.[0] ?? ''
      const isBackreference =
        !inClass && !digits.startsWith('0') && Number.parseInt(digits, 10) <= groups
      const octal = isBackreference ? undefined : /^[0-3]?[0-7]{1,2}|^[0-7]/u.exec(digits)?.[0]
      if (octal !== undefined && digits !== '0') {
        out += `\\x${Number.parseInt(octal, 8).toString(16).padStart(2, '0')}`
        i += 1 + octal.length
        continue
      }
      out += source.slice(i, i + 2)
      i += 2
      continue
    }
    if (char === '[' && !inClass) inClass = true
    else if (char === ']' && inClass) inClass = false
    out += char
    i += 1
  }
  return out
}

/** How many capturing groups a pattern has: `(` that is not a lookaround, a lookbehind or `(?:`, outside a class. */
function capturingGroups(source: string) {
  let count = 0
  let inClass = false
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]
    if (char === '\\') {
      i += 1
      continue
    }
    if (char === '[' && !inClass) inClass = true
    else if (char === ']' && inClass) inClass = false
    else if (char === '(' && !inClass) {
      const next = source.slice(i + 1, i + 3)
      // `(?<name>` captures; `(?:`, `(?=`, `(?!`, `(?<=` and `(?<!` do not.
      if (!next.startsWith('?') || (next === '?<' && !'=!'.includes(source[i + 3] ?? ''))) {
        count += 1
      }
    }
  }
  return count
}

export function escapeRegexLiteral(source: string) {
  return source.replaceAll(
    /\\([\s\S]?)|[/\n\r\u2028\u2029]/gu,
    (match: string, escaped: string | undefined) => {
      if (escaped === undefined) {
        return match === '/' ? '\\/' : (REGEX_LINE_TERMINATOR_ESCAPES[match] ?? match)
      }
      if (escaped === '') return '\\\\'
      return REGEX_LINE_TERMINATOR_ESCAPES[escaped] ?? match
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

// The same component names are turned into identifiers over and over, once per reference
// and once per analysis pass; a name reads the same every time.
const PASCAL_CASE_IDENTIFIERS = new Map<string, string>()

/**
 * Converts a string to a valid PascalCase TypeScript identifier.
 *
 * Handles special characters, numbers at the start, and non-ASCII characters
 * by sanitizing and transforming the input.
 *
 *
 * @example
 * ```ts
 * toIdentifierPascalCase('user-name')     // → 'UserName'
 * toIdentifierPascalCase('123_value')     // → '_123Value'
 * toIdentifierPascalCase('hello_world')   // → 'HelloWorld'
 * toIdentifierPascalCase('日本語')         // → 'Unnamed12345' (hash-based fallback)
 * ```
 */
export function toIdentifierPascalCase(text: string) {
  const known = PASCAL_CASE_IDENTIFIERS.get(text)
  if (known !== undefined) return known
  const identifier = pascalCaseIdentifier(text)
  PASCAL_CASE_IDENTIFIERS.set(text, identifier)
  return identifier
}

function pascalCaseIdentifier(text: string) {
  // oxlint-disable-next-line typescript/no-misused-spread -- code-point iteration is intended
  const hasNonAscii = [...text].some((char) => char.charCodeAt(0) > 127)
  const result = text
    .replaceAll(/[^A-Za-z0-9_$]/gu, '_')
    .replaceAll(/_+/gu, '_')
    .replaceAll(/^_+|_+$/gu, '')
    .replace(/^([0-9])/u, '_$1')
    .replaceAll(/_+([a-zA-Z])/gu, (_: string, char: string) => char.toUpperCase())
    .replace(/^([a-z])/u, (_: string, char: string) => char.toUpperCase())
  if (!result || /^_+$/u.test(result)) {
    // oxlint-disable-next-line typescript/no-misused-spread -- code-point iteration is intended
    const hash = [...text].reduce((acc, char) => acc + char.charCodeAt(0), 0)
    return `Unnamed${String(hash)}` as const
  }
  if (hasNonAscii) {
    // oxlint-disable-next-line typescript/no-misused-spread -- code-point iteration is intended
    const hash = [...text].reduce((acc, char) => acc + char.charCodeAt(0), 0)
    return `${result}${String(hash)}` as const
  }
  return result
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
  if (notComponentSchema) return `${schemaCode}${zodInferCode}` as const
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
 * Whether a message option is an arrow function, `(issue) => ...`, rather than text. Such a
 * message is spliced into the generated code as an expression, so it has to parse as one:
 * text that only starts like a function, `(see docs) => too short`, stays text (#644).
 *
 * @example
 * ```ts
 * isArrowFunction('(issue) => `bad ${issue.code}`') // → true
 * isArrowFunction('(see docs) => too short') // → false
 * ```
 */
export function isArrowFunction(message: string) {
  if (!ARROW_FUNCTION_PATTERN.test(message)) return false
  // The parentheses are left out of the tree, however many the message has of its own.
  // oxlint-disable-next-line node/no-sync -- parses a string in memory; nothing is read or awaited
  const { program, errors } = parseSync('message.ts', `(${message})`, {
    lang: 'ts',
    preserveParens: false,
  })
  const [statement, ...others] = program.body
  if (errors.length > 0 || statement?.type !== 'ExpressionStatement' || others.length > 0) {
    return false
  }
  return statement.expression.type === 'ArrowFunctionExpression'
}

/**
 * Formats an error message argument using the Zod v4 unified `error` parameter.
 *
 *
 * @example
 * ```ts
 * error('Name must be 3-20 characters')
 * // → '{error:"Name must be 3-20 characters"}'
 * ```
 */
export function error(message: string) {
  if (isArrowFunction(message)) {
    return `{error:${message}}` as const
  }
  return `{error:${JSON.stringify(message)}}` as const
}

/**
 * The `message` of an issue written by hand, as source: the text, or what an arrow function
 * answers for the issue. `issue` is the source of the issue the function is handed, as the
 * `error` parameter of a Zod schema hands it one.
 *
 * @example
 * ```ts
 * issueMessage('dep failed', 'issue')
 * // → '"dep failed"'
 * issueMessage('(issue) => `bad ${issue.code}`', 'issue')
 * // → '((issue) => `bad ${issue.code}`)(issue)'
 * ```
 */
export function issueMessage(message: string, issue: string) {
  return isArrowFunction(message) ? `(${message})(${issue})` : JSON.stringify(message)
}

/**
 * The replacer the emitted code hands `JSON.stringify` to compare a value with an object or
 * an array of the document: keys in one order, since JSON Schema equality does not see the
 * order they were written in, and a bigint as the number it was read from, which
 * `JSON.stringify` would otherwise throw on.
 */
export const CANONICAL_JSON_REPLACER =
  "(_,v)=>typeof v==='bigint'?Number(v):typeof v==='object'&&v!==null&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v"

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

/**
 * Builds the base `{error:...}` argument for a Zod v4 schema constructor when
 * either or both of `x-error-message` (type / generic) and `x-required-message`
 * (input is undefined) are present.
 *
 * Combined behavior uses Zod's issue-aware function form:
 * `{ error: (issue) => issue.input === undefined ? required : type }`.
 */
export function baseError(typeMessage: string | undefined, requiredMessage: string | undefined) {
  if (requiredMessage === undefined && typeMessage === undefined) return '' as const
  if (requiredMessage === undefined && typeMessage !== undefined) return error(typeMessage)
  if (requiredMessage !== undefined && typeMessage === undefined) {
    return `{error:(issue)=>issue.input===undefined?${issueMessage(requiredMessage, 'issue')}:undefined}`
  }
  return `{error:(issue)=>issue.input===undefined?${issueMessage(requiredMessage ?? '', 'issue')}:${issueMessage(typeMessage ?? '', 'issue')}}`
}

export function statusCodeToNumber(statusCode: string) {
  if (statusCode === 'default') return 200
  if (statusCode.toUpperCase().endsWith('XX')) {
    return Number.parseInt(statusCode.charAt(0), 10) * 100
  }
  return Number.parseInt(statusCode, 10)
}

export function makeInferRequestType(
  clientName: string,
  pathResult: {
    runtimePath: string
    typeofPrefix: string
    bracketSuffix: string
    hasBracket: boolean
  },
  method: (typeof HTTP_METHODS)[number],
) {
  const { runtimePath, typeofPrefix, bracketSuffix, hasBracket } = pathResult
  return hasBracket
    ? (`InferRequestType<typeof ${clientName}${typeofPrefix}${bracketSuffix}['$${method}']>` as const)
    : (`InferRequestType<typeof ${clientName}${runtimePath}.$${method}>` as const)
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
        if (parent) {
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
