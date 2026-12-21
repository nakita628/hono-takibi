import { IDENTIFIER_PATTERN } from '../constants/index.js'
import { makeStringLiteral } from '../utils/index.js'

/** The word a character of a path segment of punctuation alone is named by. */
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
      // nothing, and `/groups/{id}/epics` and `/groups/{id}/-/epics` would share a name. It
      // is named by one word per character: the word of the table, or the code point.
      /[A-Za-z0-9]/u.test(segment)
        ? segment.replaceAll(/[^A-Za-z0-9]/gu, ' ')
        : Array.from(
            segment,
            (char) =>
              SYMBOL_WORDS[char] ?? `U${(char.codePointAt(0) ?? 0).toString(16).toUpperCase()}`,
          ).join(' '),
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
