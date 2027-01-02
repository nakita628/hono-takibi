import { COMPONENT_REF_PREFIX } from '../constants/index.js'
import {
  hasNumericConstraint,
  isPresent,
  isSchemaArray,
  isSchemaObject,
  isUntypedObject,
} from '../guard/index.js'
import type { Schema, Type } from '../openapi/index.js'
import { ensureSuffix, makeStringLiteral, normalizeTypes } from '../utils/index.js'
import { makeSafeKey, toIdentifierPascalCase } from './identifier.js'

const FORMAT_TO_FAKER: { [k: string]: string } = {
  date: 'faker.date.past().toISOString().slice(0, 10)',
  'date-time': 'faker.date.past().toISOString()',
  time: 'faker.date.past().toISOString().slice(11, 19)',
  uri: 'faker.internet.url()',
  url: 'faker.internet.url()',
  email: 'faker.internet.email()',
  ipv4: 'faker.internet.ipv4()',
  ipv6: 'faker.internet.ipv6()',
  hostname: 'faker.internet.domainName()',
  uuid: 'faker.string.uuid()',
  password: 'faker.internet.password()',
  city: 'faker.location.city()',
  country: 'faker.location.country()',
  streetName: 'faker.location.street()',
  zipCode: 'faker.location.zipCode()',
  firstName: 'faker.person.firstName()',
  lastName: 'faker.person.lastName()',
  userName: 'faker.internet.username()',
  phoneNumber: 'faker.phone.number()',
  jobTitle: 'faker.person.jobTitle()',
  gender: 'faker.person.gender()',
  bic: 'faker.finance.bic()',
  iban: 'faker.finance.iban()',
  binary: 'new File([faker.string.alphanumeric(100)], faker.system.fileName())',
  byte: 'btoa(faker.string.alphanumeric(10))',
  int32: 'faker.number.int({ min: -2147483648, max: 2147483647 })',
  int64: 'faker.number.int({ min: 0, max: 9007199254740991 })',
  uint32: 'faker.number.int({ min: 0, max: 4294967295 })',
  uint64: 'faker.number.int({ min: 0, max: 9007199254740991 })',
  bigint: 'faker.number.int({ min: 0, max: 9007199254740991 })',
  float: 'faker.number.float({ min: 0, max: 1000, fractionDigits: 2 })',
  double: 'faker.number.float({ min: 0, max: 1000000, fractionDigits: 4 })',
  // The string formats the zod generator validates (`generator/zod-to-openapi/z/string.ts`),
  // so a mocked value passes the route's own `z.<format>()` check.
  uuidv4: 'faker.string.uuid({ version: 4 })',
  uuidv6: 'faker.string.uuid({ version: 6 })',
  uuidv7: 'faker.string.uuid({ version: 7 })',
  guid: 'faker.string.uuid()',
  ulid: 'faker.string.ulid()',
  nanoid: 'faker.string.nanoid()',
  // oxlint-disable-next-line no-template-curly-in-string -- the placeholder belongs to the emitted template literal
  cuid: "`c${faker.string.alphanumeric({ length: 24, casing: 'lower' })}`",
  cuid2: "faker.string.alphanumeric({ length: 24, casing: 'lower' })",
  jwt: 'faker.internet.jwt()',
  emoji: 'faker.internet.emoji()',
  mac: 'faker.internet.mac()',
  hex: "faker.string.hexadecimal({ length: 16, prefix: '' })",
  base64: 'btoa(faker.string.alphanumeric(12))',
  base64url: 'faker.string.alphanumeric(16)',
  // oxlint-disable-next-line no-template-curly-in-string -- the placeholder belongs to the emitted template literal
  cidrv4: '`${faker.internet.ipv4()}/${faker.number.int({ min: 0, max: 32 })}`',
  // oxlint-disable-next-line no-template-curly-in-string -- the placeholder belongs to the emitted template literal
  cidrv6: '`${faker.internet.ipv6()}/${faker.number.int({ min: 0, max: 128 })}`',
  // oxlint-disable-next-line no-template-curly-in-string -- the placeholder belongs to the emitted template literal
  duration: '`P${faker.number.int({ min: 1, max: 30 })}D`',
  e164: "faker.phone.number({ style: 'international' })",
  httpUrl: 'faker.internet.url()',
  creditCard: 'faker.finance.creditCardNumber()',
  // `faker.finance.currencyCode()` draws from a wider list than `z.currencyCode()` accepts.
  currencyCode: "faker.helpers.arrayElement(['USD', 'EUR', 'JPY', 'GBP'])",
  ksuid: 'faker.string.alphanumeric(27)',
  xid: "faker.string.fromCharacters('0123456789abcdefghijklmnopqrstuv', 20)",
  'uri-reference': 'faker.internet.url()',
  iri: 'faker.internet.url()',
  'iri-reference': 'faker.internet.url()',
  'idn-email': 'faker.internet.email()',
  'idn-hostname': 'faker.internet.domainName()',
  decimal: 'faker.commerce.price()',
}

const TYPE_TO_FAKER: { [k: string]: string } = {
  string: 'faker.string.alpha({ length: { min: 5, max: 20 } })',
  number: 'faker.number.float({ min: 0, max: 1000, fractionDigits: 2 })',
  integer: 'faker.number.int({ min: 1, max: 1000 })',
  boolean: 'faker.datatype.boolean()',
  null: 'null',
}

const PROPERTY_NAME_TO_FAKER: { [k: string]: string } = {
  id: 'faker.number.int({ min: 1, max: 99999 })',
  uuid: 'faker.string.uuid()',
  email: 'faker.internet.email()',
  name: 'faker.person.fullName()',
  firstName: 'faker.person.firstName()',
  lastName: 'faker.person.lastName()',
  username: 'faker.internet.username()',
  password: 'faker.internet.password()',
  phone: 'faker.phone.number()',
  address: 'faker.location.streetAddress()',
  city: 'faker.location.city()',
  state: 'faker.location.state()',
  country: 'faker.location.country()',
  zip: 'faker.location.zipCode()',
  zipCode: 'faker.location.zipCode()',
  url: 'faker.internet.url()',
  website: 'faker.internet.url()',
  createdAt: 'faker.date.past().toISOString()',
  updatedAt: 'faker.date.recent().toISOString()',
  deletedAt: 'faker.date.past().toISOString()',
  title: 'faker.lorem.sentence()',
  description: 'faker.lorem.paragraph()',
  content: 'faker.lorem.paragraphs(2)',
  status: "faker.helpers.arrayElement(['active', 'inactive', 'pending'])",
  type: "faker.helpers.arrayElement(['A', 'B', 'C'])",
  price: 'faker.number.float({ min: 1, max: 10000, fractionDigits: 2 })',
  quantity: 'faker.number.int({ min: 1, max: 100 })',
  count: 'faker.number.int({ min: 0, max: 1000 })',
  age: 'faker.number.int({ min: 1, max: 120 })',
}

// `Object.hasOwn`: a document value such as `format: constructor` or a property
// named `toString` must not resolve to an `Object.prototype` member.
function lookup(table: { readonly [k: string]: string }, key: string) {
  return Object.hasOwn(table, key) ? table[key] : undefined
}

// The order the zod generator picks a member of a multi-type (`type: [...]`)
// schema in (`generator/zod-to-openapi/index.ts`), so the mock produces the
// type the route's own schema accepts.
const TYPE_PRIORITY = ['string', 'number', 'integer', 'boolean', 'array', 'object', 'date'] as const

// A format or property-name hint is only a guess, so it is used only when the
// value it produces fits the declared `type` — otherwise the mock contradicts
// the route's own response schema (a string `status` on an `integer` field).
// The value is read off the expression's head (a template literal starts with
// a backtick, so it stays a string). An untyped schema accepts any hint;
// `number` also accepts an integer.
function isHintCompatible(type: Type | undefined, expr: string) {
  if (type === undefined) return true
  const isInt = expr.startsWith('faker.number.int(')
  if (type === 'integer') return isInt
  if (type === 'number') return isInt || expr.startsWith('faker.number.float(')
  if (type === 'string') return !expr.startsWith('faker.number.')
  return false
}

// Also tried in camelCase, so `created_at` and `first-name` hit `createdAt` and `firstName`.
function propertyNameHint(propertyName: string) {
  return (
    lookup(PROPERTY_NAME_TO_FAKER, propertyName) ??
    lookup(
      PROPERTY_NAME_TO_FAKER,
      propertyName.replaceAll(/[_-]+([a-zA-Z0-9])/gu, (_: string, char: string) =>
        char.toUpperCase(),
      ),
    )
  )
}

/**
 * The name of the generated mock factory for a component schema. Kept as
 * `mock<Name>` (dots dropped) whenever that is already an identifier, so
 * existing output is unchanged; any other name (`User-Profile`) goes through
 * the same sanitizer as the schema consts (`toIdentifierPascalCase`), since
 * OpenAPI component names may contain `-`.
 */
export function mockFunctionName(refName: string) {
  const stripped = refName.replaceAll('.', '')
  return /^[A-Za-z0-9_$]+$/u.test(stripped)
    ? `mock${stripped}`
    : `mock${toIdentifierPascalCase(refName)}`
}

/**
 * Rewrites a `pattern` into the string `faker.helpers.fromRegExp` samples.
 *
 * faker reads a `RegExp` argument through `.source`, where `/` is always
 * escaped as `\/`, and copies that backslash into the value — so a regex
 * literal can never produce a value containing `/` that matches the pattern.
 * Passing a string avoids it, but faker only strips `^`/`$` from a `RegExp`,
 * so the anchors (and the no-op `\/` escape) are removed here instead. The
 * result is emitted as an escaped string literal, never as regex-literal code.
 */
function scanPattern(
  source: string,
  visit: (char: string, index: number, depth: number) => boolean,
) {
  let depth = 0
  let inClass = false
  for (let i = 0; i < source.length; i += 1) {
    const char = source.charAt(i)
    if (char === '\\') {
      i += 1
    } else if (inClass) {
      inClass = char !== ']'
    } else if (char === '[') {
      inClass = true
    } else {
      if (char === ')') depth -= 1
      if (visit(char, i, depth)) return i
      if (char === '(') depth += 1
    }
  }
  return -1
}

function firstAlternative(source: string) {
  const pipeIndex = scanPattern(source, (char, _, depth) => char === '|' && depth === 0)
  return pipeIndex === -1 ? source : source.slice(0, pipeIndex)
}

function expandGroups(source: string) {
  let open = -1
  const close = scanPattern(source, (char, index) => {
    if (char === '(') open = index
    return char === ')' && open !== -1
  })
  if (close === -1) return firstAlternative(source)
  const inner = source.slice(open + 1, close)
  const isLookaround = /^\?(?:[=!]|<[=!])/u.test(inner)
  const body = firstAlternative(inner.replace(/^\?(?::|<[A-Za-z]\w*>)/u, ''))
  const rest = source.slice(close + 1)
  const quantifier = /^(?:[?*+]|\{(\d+)(?:,\d*)?\})\??/u.exec(rest)
  const symbol = quantifier?.[0].charAt(0)
  const count = isLookaround
    ? 0
    : symbol === undefined || symbol === '+'
      ? 1
      : symbol === '{'
        ? Number(quantifier?.[1])
        : 0
  return expandGroups(
    source.slice(0, open) + body.repeat(count) + rest.slice(quantifier?.[0].length ?? 0),
  )
}

function fakerPattern(pattern: string) {
  return expandGroups(pattern)
    .replace(/^\^+/u, '')
    .replace(/(?<!\\)(?:\\\\)*\$+$/u, (anchor) => anchor.replaceAll('$', ''))
    .replaceAll(
      /\[(?:\\[\s\S]|[^\]\\])*\]|\\([\s\S])/gu,
      (match: string, escaped: string | undefined) => {
        if (escaped === undefined) return match
        if (escaped === '/' || escaped === '-') return escaped
        return '.+*?()$|{}'.includes(escaped) ? `[${escaped}]` : match
      },
    )
}

function makeBoundedPattern(
  pattern: string,
  minLength: number | undefined | null,
  maxLength: number | undefined | null,
) {
  if (
    (minLength === undefined || minLength === null) &&
    (maxLength === undefined || maxLength === null)
  ) {
    return pattern
  }
  const repeated = /^((?:\[(?:\\.|[^\]\\])+\]|\\[dws]|\.))([+*])$/u.exec(pattern)
  if (repeated === null) return pattern
  const [, atom = '', quantifier] = repeated
  const min = minLength ?? Math.min(quantifier === '+' ? 1 : 0, maxLength ?? 0)
  const max = maxLength ?? Math.max(min, 20)
  return `${atom}{${min},${max}}`
}

const BOUNDED_FORMATS: {
  readonly [k: string]: readonly { readonly head: string; readonly tail: string }[]
} = {
  email: [
    { head: '', tail: '@example.com' },
    { head: '', tail: '@a.io' },
  ],
  'idn-email': [
    { head: '', tail: '@example.com' },
    { head: '', tail: '@a.io' },
  ],
  uri: [
    { head: 'https://example.com/', tail: '' },
    { head: 'http://a.io/', tail: '' },
  ],
  url: [
    { head: 'https://example.com/', tail: '' },
    { head: 'http://a.io/', tail: '' },
  ],
  httpUrl: [
    { head: 'https://example.com/', tail: '' },
    { head: 'http://a.io/', tail: '' },
  ],
  hostname: [
    { head: '', tail: '.example.com' },
    { head: '', tail: '.io' },
  ],
  'idn-hostname': [
    { head: '', tail: '.example.com' },
    { head: '', tail: '.io' },
  ],
}

function makeBoundedFormat(schema: Schema) {
  const { format, minLength, maxLength } = schema
  if (
    format === undefined ||
    format === null ||
    ((minLength === undefined || minLength === null) &&
      (maxLength === undefined || maxLength === null))
  ) {
    return undefined
  }
  if (format === 'password') {
    const min = minLength ?? Math.min(8, maxLength ?? 8)
    const max = maxLength ?? Math.max(min, 20)
    return `faker.internet.password({ length: faker.number.int({ min: ${min}, max: ${max} }) })`
  }
  const frame = (
    Object.hasOwn(BOUNDED_FORMATS, format) ? (BOUNDED_FORMATS[format] ?? []) : []
  ).find(
    ({ head, tail }) =>
      maxLength === undefined || maxLength === null || maxLength - head.length - tail.length >= 1,
  )
  if (frame === undefined) return undefined
  const fixed = frame.head.length + frame.tail.length
  const min = Math.max(1, (minLength ?? 0) - fixed)
  const max = maxLength === undefined || maxLength === null ? Math.max(min, 20) : maxLength - fixed
  return `\`${frame.head}\${faker.string.alpha({ length: { min: ${min}, max: ${max} }, casing: 'lower' })}${frame.tail}\``
}

// Reads a schema's own example: `example` (OpenAPI 3.0), else the first entry
// of JSON Schema's `examples` array (OpenAPI 3.1).
function schemaExample(schema: Schema): unknown {
  if (schema.example !== undefined) return schema.example
  return Array.isArray(schema.examples) ? schema.examples[0] : undefined
}

// Whether the format is one an integer is validated as a bigint with: one of 64 bits, or
// `bigint` itself.
function hasBigintFormat(schema: Schema) {
  return schema.format === 'int64' || schema.format === 'uint64' || schema.format === 'bigint'
}

// An integer of a 64-bit format that reads its own input (`x-coerce`) is a bigint in the
// generated schema. Any other is handed out as the number a JSON document carries (#511),
// and its mock is that number.
function isBigintInteger(schema: Schema) {
  return (
    schema['x-coerce'] === true &&
    normalizeTypes(schema.type).includes('integer') &&
    hasBigintFormat(schema)
  )
}

// Renders a scalar example as code, or `undefined` when it cannot stand in for
// the schema's type. Object and array examples are not used as a whole: their
// literal would widen enum members to `string` and cannot express `bigint`, so
// they are built from their members instead (whose own examples still apply).
function makeExampleLiteral(schema: Schema) {
  const example = schemaExample(schema)
  if (example === undefined) return undefined
  const types = normalizeTypes(schema.type)
  // Without a declared type (a `$ref` or combinator sibling) the literal's type
  // cannot be checked against the target, so the generated value is kept.
  if (
    (schema.$ref !== undefined && schema.$ref !== null) ||
    (types.length === 0 && (schema.enum === undefined || schema.enum === null))
  ) {
    return undefined
  }
  const isAccepted = (type: Type) => types.length === 0 || types.includes(type)
  if (example === null) {
    return types.includes('null') || schema.nullable === true ? 'null' : undefined
  }
  if (
    schema.enum !== undefined &&
    schema.enum !== null &&
    !schema.enum.some((member) => member === example)
  ) {
    return undefined
  }
  // An enum member must keep its literal type to satisfy the route's `z.enum`.
  const asConst = schema.enum !== undefined && schema.enum !== null ? ' as const' : ''
  if (typeof example === 'string') {
    if (!isAccepted('string') || schema.format === 'binary') return undefined
    return `${JSON.stringify(example)}${asConst}`
  }
  if (typeof example === 'number') {
    if (isBigintInteger(schema)) {
      return Number.isInteger(example) ? `${BigInt(example)}n` : undefined
    }
    // An int64 beyond 2^53 is no value of the number it is handed out as.
    if (types.includes('integer') && hasBigintFormat(schema) && !Number.isSafeInteger(example)) {
      return undefined
    }
    if (!(isAccepted('number') || isAccepted('integer'))) return undefined
    if (!(isAccepted('number') || Number.isInteger(example))) return undefined
    return `${JSON.stringify(example)}${asConst}`
  }
  if (typeof example === 'boolean') {
    return isAccepted('boolean') ? `${example}${asConst}` : undefined
  }
  return undefined
}

// Normalize JSON Schema / OpenAPI numeric bounds into faker-compatible inclusive
// min/max. `exclusiveMinimum`/`exclusiveMaximum` are either a number (JSON Schema
// 2020-12 / OpenAPI 3.1) or a boolean paired with `minimum`/`maximum` (OpenAPI 3.0).
// faker only takes inclusive bounds, so integers shift by ±1 and floats approximate.
function shiftBound(bound: number, step: number) {
  return Number((bound + step).toFixed(12))
}

function numericRange(
  schema: {
    readonly minimum?: number | null
    readonly maximum?: number | null
    readonly exclusiveMinimum?: number | boolean | null
    readonly exclusiveMaximum?: number | boolean | null
    readonly multipleOf?: number | null
    readonly format?: string | null
  },
  integer: boolean,
) {
  const step = integer ? 1 : (schema.multipleOf ?? (schema.format === 'double' ? 0.0001 : 0.01))
  const exclusiveMin =
    typeof schema.exclusiveMinimum === 'number'
      ? schema.exclusiveMinimum
      : schema.exclusiveMinimum === true
        ? schema.minimum
        : undefined
  const exclusiveMax =
    typeof schema.exclusiveMaximum === 'number'
      ? schema.exclusiveMaximum
      : schema.exclusiveMaximum === true
        ? schema.maximum
        : undefined
  const shiftedMin =
    exclusiveMin === undefined || exclusiveMin === null
      ? schema.minimum
      : shiftBound(exclusiveMin, step)
  const shiftedMax =
    exclusiveMax === undefined || exclusiveMax === null
      ? schema.maximum
      : shiftBound(exclusiveMax, -step)
  const isInverted =
    !integer &&
    shiftedMin !== undefined &&
    shiftedMin !== null &&
    shiftedMax !== undefined &&
    shiftedMax !== null &&
    shiftedMin > shiftedMax
  const min = isInverted ? (exclusiveMin ?? schema.minimum) : shiftedMin
  const max = isInverted ? (exclusiveMax ?? schema.maximum) : shiftedMax
  return {
    ...(min !== undefined && min !== null ? { min } : {}),
    ...(max !== undefined && max !== null ? { max } : {}),
    ...(schema.multipleOf !== undefined && schema.multipleOf !== null
      ? { multipleOf: schema.multipleOf }
      : {}),
  }
}

// Build a faker numeric expression from a resolved range, filling each unset side
// with the format/type default. A side the default cannot fill, a minimum past the
// default maximum or a maximum below zero, opens a range as wide as the default one.
// `faker.number.float` rejects `multipleOf` and `fractionDigits` together, so
// `multipleOf` drops `fractionDigits`.
function closedRange(
  range: { readonly min?: number; readonly max?: number; readonly multipleOf?: number },
  defaultMin: number,
  defaultMax: number,
) {
  const span = defaultMax - defaultMin
  const min =
    range.min ??
    (range.max === undefined || range.max > defaultMin
      ? defaultMin
      : range.max > 0
        ? 0
        : range.max - span)
  const max = range.max ?? (min < defaultMax ? defaultMax : min + span)
  // The default window can be narrower than the common step. Only move
  // a bound the schema left open, and only as far as the nearest multiple.
  const step = range.multipleOf
  if (step !== undefined && step > 0 && Math.ceil(min / step) > Math.floor(max / step)) {
    if (range.max === undefined) return { min, max: Math.ceil(min / step) * step }
    if (range.min === undefined) return { min: Math.floor(max / step) * step, max }
  }
  return { min, max }
}

function numericFaker(
  schema: Schema,
  range: { readonly min?: number; readonly max?: number; readonly multipleOf?: number },
) {
  if (isBigintInteger(schema)) {
    const { min, max } = closedRange(
      {
        ...(range.min !== undefined ? { min: Math.ceil(range.min) } : {}),
        ...(range.max !== undefined ? { max: Math.floor(range.max) } : {}),
      },
      0,
      9_007_199_254_740_991,
    )
    return `faker.number.bigInt({ min: ${min}n, max: ${max}n })`
  }
  if (schema.type === 'integer') {
    // An int64, a uint64 or a bigint.
    const isInt64 = hasBigintFormat(schema)
    const { min, max } = closedRange(
      range,
      schema.format === 'int32' ? -2_147_483_648 : isInt64 ? 0 : 1,
      schema.format === 'int32' ? 2_147_483_647 : isInt64 ? Number.MAX_SAFE_INTEGER : 1000,
    )
    // An int64 is handed out as a number (#511), which holds no integer beyond 2^53: a
    // bound past it is brought back to the last one a number holds.
    const held = (bound: number) =>
      isInt64 ? Math.min(Math.max(bound, Number.MIN_SAFE_INTEGER), Number.MAX_SAFE_INTEGER) : bound
    const parts = [
      `min: ${held(min)}`,
      `max: ${held(max)}`,
      ...(range.multipleOf !== undefined ? [`multipleOf: ${range.multipleOf}`] : []),
    ]
    return `faker.number.int({ ${parts.join(', ')} })`
  }
  const { min, max } = closedRange(range, 1, schema.format === 'double' ? 1_000_000 : 1000)
  // Decimal subtraction can put adjacent values less than one step apart
  // (0.3 - 0.2 < 0.1). Sample the exact endpoints without multiplying back.
  const step = range.multipleOf
  if (step !== undefined && min <= max) {
    const first = multipleIndex(min, step)
    const last = multipleIndex(max, step)
    if (first !== undefined && last === first + 1n) {
      return `faker.helpers.arrayElement([${min}, ${max}])`
    }
    if (max - min < step) {
      if (first !== undefined) return String(min)
      if (last !== undefined) return String(max)
    }
  }
  const fractionDigits = schema.format === 'double' ? 4 : 2
  const parts =
    range.multipleOf !== undefined
      ? [`min: ${min}`, `max: ${max}`, `multipleOf: ${range.multipleOf}`]
      : [`min: ${min}`, `max: ${max}`, `fractionDigits: ${fractionDigits}`]
  return `faker.number.float({ ${parts.join(', ')} })`
}

// How many times mock data nests a recursive schema before it takes the way out: the
// empty array, the absent property, the variant that does not recurse. A required
// property that recurses has no way out, and no finite value satisfies it, so it stops
// at the same depth as `undefined`.
const MAX_RECURSION_DEPTH = 2

function containsRecursion(value: string) {
  return value.includes('(depth + 1)')
}

function recursiveCall(schema: Schema, recursive: ReadonlySet<string> | undefined) {
  if (!(schema.$ref !== undefined && schema.$ref !== null && recursive !== undefined)) {
    return undefined
  }
  const refName = schema.$ref.split('/').at(-1)
  return refName !== undefined && recursive.has(refName)
    ? `${mockFunctionName(refName)}(depth + 1)`
    : undefined
}

/**
 * The head of the function that mocks a component schema. It answers the type the schema
 * infers, so that a value that does not fit is reported there, once, and the handlers that
 * answer with it type-check against the route (a nested object that takes any key, read
 * through Hono's own mapping of the response, would otherwise not). A recursive schema's
 * function answers `any`: its depth guard answers `undefined` where the schema does not.
 */
export function mockFunctionSignature(refName: string, isRecursive: boolean) {
  return isRecursive
    ? `function ${mockFunctionName(refName)}(depth = 0): any`
    : `function ${mockFunctionName(refName)}(): z.infer<typeof ${toIdentifierPascalCase(ensureSuffix(refName, 'Schema'))}>`
}

// Resolves a `$ref` against the component schema map. Returns the schema
// unchanged when it has no `$ref` or the target is unknown (so callers can
// treat unresolved refs conservatively).
function resolveRef(schema: Schema, schemas: { readonly [k: string]: Schema } | undefined) {
  if (schema.$ref === undefined || schema.$ref === null) return schema
  const name = schema.$ref.split('/').at(-1)
  const resolved = name !== undefined && name !== '' ? schemas?.[name] : undefined
  return resolved ?? schema
}

// Decides whether a schema mocks to a primitive (string/number/enum/const) as
// opposed to an object. Used by the `allOf` branch to tell a scalar refinement
// (e.g. a branded scalar or an enum alias, common in TypeSpec output) from an
// object composition. Anything unresolvable, object-shaped, array, or a union
// is treated as non-scalar so it stays on the object-spread path — this also
// keeps `$ref` members spreadable when no schema map is supplied (unit tests).
function isKnownScalar(
  schema: Schema,
  schemas: { readonly [k: string]: Schema } | undefined,
): boolean {
  const resolved = resolveRef(schema, schemas)
  const types = normalizeTypes(resolved.type)
  if ((resolved.enum !== undefined && resolved.enum !== null) || resolved.const !== undefined) {
    return true
  }
  if (
    (resolved.properties !== undefined && resolved.properties !== null) ||
    types.includes('object')
  ) {
    return false
  }
  if (resolved.allOf !== undefined && resolved.allOf !== null && resolved.allOf.length > 0) {
    return resolved.allOf.every((s) => isKnownScalar(s, schemas))
  }
  if (
    (resolved.oneOf !== undefined && resolved.oneOf !== null) ||
    (resolved.anyOf !== undefined && resolved.anyOf !== null) ||
    types.includes('array')
  ) {
    return false
  }
  return types.length > 0
}

const HASH_BYTES: { readonly [k: string]: number } = {
  md5: 16,
  sha1: 20,
  sha256: 32,
  sha384: 48,
  sha512: 64,
}

function hashFaker(schema: Schema) {
  const alg = schema['x-hashAlg']
  const bytes =
    alg !== undefined && alg !== null && Object.hasOwn(HASH_BYTES, alg)
      ? HASH_BYTES[alg]
      : undefined
  if (bytes === undefined) return undefined
  const enc = schema['x-hashEnc'] ?? 'hex'
  if (enc === 'hex') {
    return `faker.string.hexadecimal({ length: ${bytes * 2}, casing: 'lower', prefix: '' })`
  }
  const base64 = `btoa(String.fromCharCode(...Array.from({ length: ${bytes} }, () => faker.number.int({ min: 0, max: 255 }))))`
  return enc === 'base64'
    ? base64
    : `${base64}.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')`
}

function makeVendorFormat(schema: Schema) {
  const hash = hashFaker(schema)
  if (hash !== undefined) return hash
  const { format } = schema
  if (
    schema['x-emailRegex'] !== undefined &&
    schema['x-emailRegex'] !== null &&
    format === 'email'
  ) {
    return `faker.helpers.fromRegExp(${makeStringLiteral(fakerPattern(schema['x-emailRegex']).replaceAll('.+', '[a-z]{5,10}').replaceAll('.*', '[a-z]{0,10}'))})`
  }
  const version = schema['x-uuidVersion']?.slice(1)
  if (version !== undefined && (format === 'uuid' || format === 'guid')) {
    return `faker.helpers.fromRegExp('[0-9a-f]{8}-[0-9a-f]{4}-${version}[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}')`
  }
  if (
    schema['x-macDelimiter'] !== undefined &&
    schema['x-macDelimiter'] !== null &&
    format === 'mac'
  ) {
    return `faker.internet.mac().replaceAll(':', ${makeStringLiteral(schema['x-macDelimiter'])})`
  }
  if (schema['x-jwtAlg'] !== undefined && schema['x-jwtAlg'] !== null && format === 'jwt') {
    return `faker.internet.jwt({ header: { alg: ${makeStringLiteral(schema['x-jwtAlg'])} } })`
  }
  const protocol = /^\^?(https?)\$?$/u.exec(schema['x-urlProtocol'] ?? '')?.[1]
  if (protocol !== undefined && (format === 'uri' || format === 'url')) {
    return `faker.internet.url({ protocol: '${protocol}' })`
  }
  if (format === 'date-time' && schema['x-isoLocal'] === true) {
    return 'faker.date.past().toISOString().slice(0, 19)'
  }
  return undefined
}

function makeAffixedValue(schema: Schema, value: string) {
  const parts = [
    ...(schema['x-startsWith'] === undefined || schema['x-startsWith'] === null
      ? []
      : [makeStringLiteral(schema['x-startsWith'])]),
    value,
    ...(schema['x-includes'] === undefined || schema['x-includes'] === null
      ? []
      : [makeStringLiteral(schema['x-includes'])]),
    ...(schema['x-endsWith'] === undefined || schema['x-endsWith'] === null
      ? []
      : [makeStringLiteral(schema['x-endsWith'])]),
  ]
  const joined = parts.length === 1 ? value : `[${parts.join(', ')}].join('')`
  if (schema['x-uppercase'] === true) return `${joined}.toUpperCase()`
  if (schema['x-lowercase'] === true) return `${joined}.toLowerCase()`
  return joined
}

type ObjectShape = {
  readonly required: ReadonlySet<string>
  readonly properties: ReadonlyMap<string, Schema>
  readonly isOpen: boolean
}

function objectShape(
  schema: Schema,
  schemas: { readonly [k: string]: Schema } | undefined,
  seen: ReadonlySet<string> = new Set(),
): ObjectShape | undefined {
  if (schema.$ref !== undefined && schema.$ref !== null) {
    if (seen.has(schema.$ref)) return undefined
    const resolved = resolveRef(schema, schemas)
    return resolved === schema
      ? undefined
      : objectShape(resolved, schemas, new Set([...seen, schema.$ref]))
  }
  if (
    (schema.oneOf !== undefined && schema.oneOf !== null) ||
    (schema.anyOf !== undefined && schema.anyOf !== null) ||
    (schema.not !== undefined && schema.not !== null) ||
    (schema['x-refine'] !== undefined &&
      schema['x-refine'] !== null &&
      schema['x-refine'] !== '') ||
    (schema['x-superRefine'] !== undefined &&
      schema['x-superRefine'] !== null &&
      schema['x-superRefine'] !== '') ||
    (schema.minProperties !== undefined && schema.minProperties !== null)
  ) {
    return undefined
  }
  const types = normalizeTypes(schema.type)
  if (types.length > 0 && !(types.length === 1 && types[0] === 'object')) return undefined
  const members = (schema.allOf ?? []).map((member) => objectShape(member, schemas, seen))
  if (members.some((member) => member === undefined)) return undefined
  const shapes = members.filter((member) => member !== undefined)
  if (
    shapes.length === 0 &&
    types.length === 0 &&
    (schema.properties === undefined || schema.properties === null)
  ) {
    return undefined
  }
  return {
    required: new Set([...shapes.flatMap((m) => [...m.required]), ...(schema.required ?? [])]),
    properties: new Map([
      ...shapes.flatMap((m) => [...m.properties]),
      ...Object.entries(schema.properties ?? {}),
    ]),
    isOpen: schema.additionalProperties !== false && shapes.every((m) => m.isOpen),
  }
}

function propertyType(
  schema: Schema | undefined,
  schemas: { readonly [k: string]: Schema } | undefined,
) {
  return schema !== undefined ? normalizeTypes(resolveRef(schema, schemas).type).join(',') : ''
}

function alsoMatches(
  value: ObjectShape,
  other: ObjectShape,
  schemas: { readonly [k: string]: Schema } | undefined,
) {
  return (
    other.isOpen &&
    [...other.required].every(
      (key) =>
        value.required.has(key) &&
        propertyType(other.properties.get(key), schemas) ===
          propertyType(value.properties.get(key), schemas),
    )
  )
}

function exclusiveVariants(
  variants: readonly Schema[],
  schemas: { readonly [k: string]: Schema } | undefined,
) {
  const shapes = variants.map((variant) => objectShape(variant, schemas))
  const exclusive = variants.filter((_, index) => {
    const shape = shapes[index]
    return (
      shape === undefined ||
      shapes.every(
        (other, otherIndex) =>
          otherIndex === index || other === undefined || !alsoMatches(shape, other, schemas),
      )
    )
  })
  return exclusive.length > 0 ? exclusive : variants
}

// The keys a subschema requires; a boolean schema requires none.
function requiredOf(sub: Schema | boolean | undefined | null) {
  return typeof sub === 'object' && sub !== null ? (sub.required ?? []) : []
}

// A missing type leaves the other member unrestricted. An empty
// intersection, unlike an omitted type, rules out every item.
function sharedItemType(left: Schema['type'], right: Schema['type']): Schema['type'] {
  if (!isPresent(left)) return right ?? null
  if (!isPresent(right)) return left
  const members = [normalizeTypes(left), normalizeTypes(right)]
  const [first, ...rest] = [...new Set(members.flat())].filter((type) =>
    members.every(
      (types) => types.includes(type) || (type === 'integer' && types.includes('number')),
    ),
  )
  if (first === undefined) return undefined
  return rest.length === 0 ? first : [first, ...rest]
}

// Intersect steps on the same decimal scale. The common step of 0.2 and 0.3
// is 0.6. With an integer constraint, the common step of 1 and 1.5 is 3.
function commonStep(left: number, right: number): number {
  if (left === right || !Number.isFinite(left) || left <= 0) return left
  if (!Number.isFinite(right) || right <= 0) return right
  const { lhs, rhs, power } = scaledSteps(left, right)
  return Number(`${(lhs / gcd(lhs, rhs)) * rhs}e${power}`)
}

// Compare the decimal digits directly. Dividing 0.29 by 0.01 in binary
// floating point gives a value just below 29.
function multipleIndex(value: number, step: number) {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return undefined
  const { lhs, rhs } = scaledSteps(Math.abs(value), step)
  if (lhs % rhs !== 0n) return undefined
  return (value < 0 ? -lhs : lhs) / rhs
}

function scaledSteps(left: number, right: number) {
  const first = decimalStep(left)
  const second = decimalStep(right)
  const power = Math.min(first.exponent, second.exponent)
  const lhs = first.value * 10n ** BigInt(first.exponent - power)
  const rhs = second.value * 10n ** BigInt(second.exponent - power)
  return { lhs, rhs, power }
}

function decimalStep(step: number) {
  const [coefficient = '', power] = step.toExponential().split('e')
  const digits = coefficient.replace('.', '')
  return { value: BigInt(digits), exponent: Number(power) - digits.length + 1 }
}

function gcd(left: bigint, right: bigint): bigint {
  return right === 0n ? left : gcd(right, left % right)
}

// An enum is drawn before numeric or string generation, so narrow the
// choices against both item schemas while their bounds are still separate.
function acceptsItem(schema: Schema, value: unknown) {
  const types = normalizeTypes(schema.type)
  const accepts = (type: Type) => types.length === 0 || types.includes(type)
  if (typeof value === 'number') {
    if (!accepts('number') && !(accepts('integer') && Number.isInteger(value))) return false
    if (isPresent(schema.minimum) && value < schema.minimum) return false
    if (isPresent(schema.maximum) && value > schema.maximum) return false
    const min = schema.exclusiveMinimum
    const max = schema.exclusiveMaximum
    if (typeof min === 'number' ? value <= min : min === true && value === schema.minimum) {
      return false
    }
    if (typeof max === 'number' ? value >= max : max === true && value === schema.maximum) {
      return false
    }
    return !isPresent(schema.multipleOf) || multipleIndex(value, schema.multipleOf) !== undefined
  }
  if (typeof value === 'string') {
    return (
      (accepts('string') || accepts('date')) &&
      value.length >= (schema.minLength ?? 0) &&
      value.length <= (schema.maxLength ?? Infinity)
    )
  }
  if (value === null) return accepts('null') || schema.nullable === true
  return accepts(typeof value === 'boolean' ? 'boolean' : 'array')
}

function isEmptyArrayAllowed(schema: Schema) {
  return (
    schema.type === 'array' &&
    (schema.minItems ?? 0) === 0 &&
    requiredMatches(schema).length === 0 &&
    !isPresent(schema.allOf) &&
    !isPresent(schema.not) &&
    !isPresent(schema.prefixItems) &&
    !isPresent(schema.enum) &&
    schema.const === undefined
  )
}

// A reference or union can name the same item as an inline schema. Resolve
// it at this use only, leaving object composition and recursive mocks intact.
function intersectItems(left: Schema, right: Schema, options: FakerOptions): Schema {
  // Intersect each choice before generating it. A union of primitives
  // cannot be combined by spreading the generated value into an object.
  if (isPresent(left.anyOf)) {
    const { anyOf, ...rest } = left
    const shared = Object.keys(rest).length === 0 ? right : intersectItems(rest, right, options)
    const choices = anyOf
      .map((branch) => drawableItem(intersectItems(branch, shared, options)))
      .filter((branch) => !hasEmptyItemRange(branch))
    const [only] = choices
    if (only === undefined) return { enum: [] }
    return choices.length === 1 ? only : { anyOf: choices }
  }
  if (isPresent(right.anyOf)) return intersectItems(right, left, options)
  if (isPresent(left.$ref)) {
    const resolved = resolveRef(left, options.schemas)
    if (resolved === left) return { allOf: [left, right] }
    const other = resolveRef(right, options.schemas)
    const type = isUntypedObject(resolved) ? 'object' : resolved.type
    if (sharedItemType(type, other.type) === undefined) {
      return { enum: [] }
    }
    // The enclosing factory need not be recursive. A repeated component in
    // a nested array still needs its own bounded factory, even without depth.
    if (
      options.resolvingItems?.has(resolved) === true ||
      recursiveCall(left, options.recursive) !== undefined
    ) {
      // Two different recursive arrays can terminate together at [].
      if (resolved !== other && [resolved, other].every(isEmptyArrayAllowed)) {
        return { type: 'array', maxItems: 0 }
      }
      return left
    }
    if (normalizeTypes(type).includes('object')) {
      return { allOf: [left, right] }
    }
    const resolvingItems = new Set(options.resolvingItems).add(resolved)
    return intersectItems(resolved, right, { ...options, resolvingItems })
  }
  if (isPresent(right.$ref)) return intersectItems(right, left, options)
  const type = sharedItemType(left.type, right.type)
  if (type === undefined) return { enum: [] }
  if (left.const !== undefined || right.const !== undefined) {
    return matchItem(left, right, options) ?? { enum: [] }
  }
  const types = normalizeTypes(type)
  if (types.includes('array') && types.every((member) => member === 'array' || member === 'null')) {
    const array = arrayVariant(
      arrayMember({ ...left, type: 'array' }, options),
      arrayMember({ ...right, type: 'array' }, options),
      options,
    )
    return { ...array, type }
  }
  if (
    !isKnownScalar({ ...left, type }, undefined) ||
    !isKnownScalar({ ...right, type }, undefined)
  ) {
    return { allOf: [left, right] }
  }
  const values = left.enum ?? right.enum
  const other = right.enum
  return {
    ...left,
    ...right,
    type,
    ...(isPresent(left.multipleOf) &&
      isPresent(right.multipleOf) && {
        multipleOf: commonStep(left.multipleOf, right.multipleOf),
      }),
    ...(isPresent(left.minimum) && { minimum: Math.max(left.minimum, right.minimum ?? -Infinity) }),
    ...(isPresent(left.maximum) && { maximum: Math.min(left.maximum, right.maximum ?? Infinity) }),
    ...(isPresent(left.minLength) && { minLength: Math.max(left.minLength, right.minLength ?? 0) }),
    ...(isPresent(left.maxLength) && {
      maxLength: Math.min(left.maxLength, right.maxLength ?? Infinity),
    }),
    ...(isPresent(values) && {
      enum: values.filter(
        (value) =>
          (!isPresent(other) || other.includes(value)) &&
          acceptsItem(left, value) &&
          acceptsItem(right, value),
      ),
    }),
  }
}

// No item can be drawn. An empty array is still valid unless a minimum
// rules it out, in which case the union's length check skips the branch.
function hasEmptyItemRange(item: Schema): boolean {
  if (item.enum?.length === 0) return true
  if (item.type === 'array') return (item.minItems ?? 0) > (item.maxItems ?? Infinity)
  if (item.type === 'string') return (item.minLength ?? 0) > (item.maxLength ?? Infinity)
  if (item.type !== 'integer' && item.type !== 'number') return false
  const { min, max, multipleOf } = numericRange(item, item.type === 'integer')
  if (min === undefined || max === undefined) return false
  // Faker needs at least one multiple in the inclusive range, even when min <= max.
  if (item.type === 'integer') {
    const step = multipleOf ?? 1
    return Math.ceil(min / step) > Math.floor(max / step)
  }
  if (multipleOf === undefined) return min > max
  if (min > max) return true
  if (
    multipleIndex(min, multipleOf) !== undefined ||
    multipleIndex(max, multipleOf) !== undefined
  ) {
    return false
  }
  if (min === max) return true
  // Match Faker's decimal scaling so endpoints like 0.3 on a 0.1 grid count.
  const power = Math.log10(multipleOf)
  const scale = multipleOf < 1 && Number.isInteger(power) ? 10 ** -power : 1 / multipleOf
  return Math.ceil(min * scale) > Math.floor(max * scale)
}

function drawableItem(item: Schema): Schema {
  const types = normalizeTypes(item.type)
  const [primary, ...others] = types.filter((type) => type !== 'null')
  if (primary === undefined || others.length > 0) return item
  // Faker requires the step itself to be an integer for faker.number.int.
  const step = item.multipleOf
  const adjusted =
    primary === 'integer' && isPresent(step) && !Number.isInteger(step)
      ? { ...item, multipleOf: commonStep(1, step) }
      : item
  // arrayElement evaluates both arguments. Avoid drawing a number from
  // an empty range even when the other choice is null.
  if (
    types.includes('null') &&
    !isPresent(item.enum) &&
    hasEmptyItemRange({ ...adjusted, type: primary })
  ) {
    return { type: 'null' }
  }
  return adjusted
}

// At a prefix position one member can specify a tuple entry while the
// other applies its ordinary item schema. Each ban starts after its own prefix.
function arrayPrefix(parent: Schema, variant: Schema, options: FakerOptions) {
  const length = Math.max(parent.prefixItems?.length ?? 0, variant.prefixItems?.length ?? 0)
  const prefix: Schema[] = []
  for (let i = 0; i < length; i += 1) {
    const left = parent.prefixItems?.[i] ?? parent.items
    const right = variant.prefixItems?.[i] ?? variant.items
    if (left === false || right === false) break
    if (isSchemaObject(left) && isSchemaObject(right)) {
      const item = drawableItem(intersectItems(left, right, options))
      if (hasEmptyItemRange(item)) break
      prefix.push(item)
    } else if (isSchemaObject(left)) prefix.push(left)
    else if (isSchemaObject(right)) prefix.push(right)
  }
  return prefix
}

// A parent and a branch can each require a different element. Carry those
// requirements through composition without overwriting either `contains`.
const arrayMatches = Symbol('required array matches')
type ArraySchema = Schema & { readonly [arrayMatches]?: readonly Schema[] }

function requiredMatches(schema: ArraySchema): readonly Schema[] {
  const { contains } = schema
  return (
    schema[arrayMatches] ??
    (isPresent(contains) ? Array.from({ length: schema.minContains ?? 1 }, () => contains) : [])
  )
}

// A required value still has to fit its position. Keep named object factories
// intact: intersecting a free-form object with a reference needs no spread.
function matchItem(item: Schema, match: Schema, options: FakerOptions): Schema | undefined {
  if (match.const !== undefined) {
    return (item.const === undefined || item.const === match.const) &&
      (!isPresent(item.enum) || item.enum.some((value) => value === match.const)) &&
      acceptsItem(item, match.const)
      ? match
      : undefined
  }
  if (item.const !== undefined) return matchItem(match, item, options)
  if (item.type === 'object' && !isPresent(item.properties)) return match
  const result = drawableItem(intersectItems(item, match, options))
  return hasEmptyItemRange(result) ? undefined : result
}

function mergedMatches(parent: Schema, variant: Schema, maxItems: number, options: FakerOptions) {
  const first = requiredMatches(parent)
  const second = requiredMatches(variant)
  const left = first[0]
  const right = second[0]
  // One element can satisfy both rules when there is only one slot, or
  // when the same constant is required twice in a unique array.
  if (
    first.length === 1 &&
    second.length === 1 &&
    left !== undefined &&
    right !== undefined &&
    (maxItems === 1 || (left.const !== undefined && left.const === right.const))
  ) {
    const shared = matchItem(left, right, options)
    if (shared !== undefined) return [shared]
  }
  return [...first, ...second]
}

function matchValues(schema: Schema, options: FakerOptions, rules: readonly Schema[]) {
  const { items } = schema
  const item =
    isSchemaObject(items) && isKnownScalar(items, options.schemas)
      ? resolveRef(items, options.schemas)
      : items
  const entries = rules.map((match) => {
    if (!isSchemaObject(item)) return schemaToFaker(match, undefined, options)
    const rule = isKnownScalar(match, options.schemas) ? resolveRef(match, options.schemas) : match
    return schemaToFaker(matchItem(item, rule, options) ?? match, undefined, options)
  })
  const first = entries[0]
  if (
    schema.uniqueItems === true &&
    entries.length > 1 &&
    first !== undefined &&
    entries.every((entry) => entry === first)
  ) {
    return [`...faker.helpers.uniqueArray(() => (${first}), ${entries.length})`]
  }
  return entries
}

function prefixValues(schema: Schema, options: FakerOptions) {
  const prefix = (schema.prefixItems ?? []).slice(0, schema.maxItems ?? Infinity)
  const pending = [...requiredMatches(schema)]
  const values = prefix.map((item) => {
    for (const [index, rule] of pending.entries()) {
      const matched = matchItem(item, rule, options)
      if (matched === undefined) continue
      pending.splice(index, 1)
      return schemaToFaker(matched, undefined, options)
    }
    return schemaToFaker(item, undefined, options)
  })
  if (schema.items !== false) {
    const remaining = Math.min(schema.minItems ?? 0, schema.maxItems ?? Infinity) - values.length
    const rest = remaining - pending.length
    if (rest > 0) {
      const tail = isSchemaObject(schema.items)
        ? schemaToFaker(schema.items, undefined, options)
        : 'null'
      values.push(rest === 1 ? tail : `...Array.from({ length: ${rest} }, () => (${tail}))`)
    }
    values.push(...matchValues(schema, options, pending))
  }
  return `[${values.join(', ')}]`
}

function withMatches(entries: readonly string[], drawn: string) {
  if (entries.length === 0) return drawn
  return `[${drawn === '[]' ? '' : `...${drawn}, `}${entries.join(', ')}]`
}

// Put the required entries first. A candidate equal to one of them cannot
// use up a second slot, so allow enough distinct candidates for the full array.
function uniqueWithMatches(entries: readonly string[], length: number, candidates: string) {
  return `[...new Set([${entries.join(', ')}, ...${candidates}])].slice(0, ${length})`
}

function arrayVariant(parent: Schema, variant: Schema, options: FakerOptions): ArraySchema {
  if (parent.type !== 'array' || variant.type !== 'array') return variant
  const combined =
    parent.items === false || variant.items === false
      ? false
      : isSchemaObject(parent.items) && isSchemaObject(variant.items)
        ? intersectItems(parent.items, variant.items, options)
        : isSchemaObject(parent.items)
          ? parent.items
          : variant.items
  const items = isSchemaObject(combined) ? drawableItem(combined) : combined
  const prefix = arrayPrefix(parent, variant, options)
  const limited =
    items === false ||
    (isSchemaObject(items) && hasEmptyItemRange(items)) ||
    prefix.length < Math.max(parent.prefixItems?.length ?? 0, variant.prefixItems?.length ?? 0)
  const maxItems = Math.min(
    parent.maxItems ?? Infinity,
    variant.maxItems ?? Infinity,
    limited ? prefix.length : Infinity,
  )
  return {
    ...variant,
    ...(items !== undefined && { items }),
    ...(prefix.length > 0 || isPresent(variant.prefixItems)
      ? { prefixItems: prefix.slice(0, maxItems) }
      : {}),
    [arrayMatches]: mergedMatches(parent, variant, maxItems, options),
    ...(isPresent(parent.not) && {
      not: isPresent(variant.not) ? { anyOf: [parent.not, variant.not] } : parent.not,
    }),
    ...(isPresent(parent.minItems) && {
      minItems: Math.max(parent.minItems, variant.minItems ?? 0),
    }),
    ...(Number.isFinite(maxItems) && { maxItems }),
    ...(parent.uniqueItems === true && { uniqueItems: true }),
  }
}

function excludedArrays(rule: Schema | undefined | null): readonly (readonly unknown[])[] {
  if (!isPresent(rule)) return []
  return [
    ...[rule.const, ...(rule.enum ?? [])].filter((value): value is readonly unknown[] =>
      Array.isArray(value),
    ),
    ...(rule.anyOf ?? []).flatMap(excludedArrays),
  ]
}

type FakerOptions = {
  readonly arrayMin?: number
  readonly arrayMax?: number
  readonly useExamples?: boolean
  readonly schemas?: { readonly [k: string]: Schema }
  readonly recursive?: ReadonlySet<string>
  readonly resolvingItems?: ReadonlySet<Schema>
}

// Resolve array members locally so a bound on one use never changes other
// uses. Recursive references keep the depth guard on their named mock.
function arrayMember(
  member: Schema,
  options: FakerOptions,
  seen: ReadonlySet<Schema> = new Set(),
): Schema {
  if (recursiveCall(member, options.recursive) !== undefined) return member
  const resolved = resolveRef(member, options.schemas)
  if (resolved.type !== 'array' && resolved.type !== undefined) return member
  if (seen.has(resolved)) return member
  const { allOf, ...rest } = resolved
  if (!isPresent(allOf) || allOf.length === 0) {
    if (resolved.type === 'array') return resolved
    // Inside an array intersection, minItems and items also apply without a type.
    if (
      isPresent(resolved.minItems) ||
      isPresent(resolved.maxItems) ||
      isPresent(resolved.prefixItems) ||
      isPresent(resolved.contains) ||
      resolved.items === false ||
      isPresent(resolved.items) ||
      resolved.uniqueItems === true ||
      isPresent(resolved.not)
    ) {
      return { ...resolved, type: 'array' }
    }
    return member
  }
  const nested = new Set([...seen, resolved])
  return allOf.reduce<Schema>(
    (array, part) => arrayVariant(arrayMember(part, options, nested), array, options),
    { ...rest, type: 'array' },
  )
}

// The selected branch can impose its own minimum. Consider the first possible
// length in each range, including where the condition changes from true to false.
function conditionalArray(schema: Schema, min: number, options: FakerOptions): Schema | undefined {
  const condition = schema.if
  if (condition === undefined || condition === null) return undefined
  const positive = isSchemaObject(schema.then) ? arrayMember(schema.then, options) : schema.then
  const negative = isSchemaObject(schema.else) ? arrayMember(schema.else, options) : schema.else
  const start = isSchemaObject(condition) ? (condition.minItems ?? 0) : 0
  const end = isSchemaObject(condition) ? (condition.maxItems ?? Infinity) : Infinity
  const count = requiredMatches(schema).length
  const lengths = [
    min,
    start,
    end + 1,
    count,
    ...[positive, negative]
      .filter(isSchemaObject)
      .map((branch) => Math.max(branch.minItems ?? 0, count + requiredMatches(branch).length)),
  ].toSorted((a, b) => a - b)
  for (const length of lengths) {
    if (length < min || !Number.isFinite(length) || length > (schema.maxItems ?? Infinity)) continue
    const matches =
      typeof condition === 'boolean'
        ? condition
        : (condition.type === undefined || condition.type === 'array') &&
          length >= start &&
          length <= end
    const selected = matches ? positive : negative
    if (selected === false) continue
    // An omitted or true branch accepts this length just like an empty schema.
    const branch = isSchemaObject(selected) ? selected : {}
    if (length < (branch.minItems ?? 0) || length > (branch.maxItems ?? Infinity)) continue
    const candidate = arrayVariant(
      schema,
      {
        ...branch,
        type: 'array',
        minItems: length,
        maxItems: length,
      },
      options,
    )
    // Merging the item schemas can rule out a previously possible length.
    if (length <= (candidate.maxItems ?? Infinity) && length >= requiredMatches(candidate).length) {
      return candidate
    }
  }
  return undefined
}

export function schemaToFaker(
  schema: Schema,
  propertyName?: string,
  options: FakerOptions = {},
): string {
  const value = schemaValue(schema, propertyName, options)
  const isGeneratedString =
    schema.type === 'string' &&
    schema.const === undefined &&
    (schema.enum === undefined || schema.enum === null) &&
    !value.startsWith('"')
  return isGeneratedString ? makeAffixedValue(schema, value) : value
}

function schemaValue(schema: Schema, propertyName?: string, options: FakerOptions = {}): string {
  if (schema.const !== undefined) {
    // `null as const` fails with TS1355, and `null` already has the literal type.
    if (schema.const === null) return 'null'
    return `${JSON.stringify(schema.const)} as const`
  }
  if (options.useExamples === true) {
    const example = makeExampleLiteral(schema)
    if (example !== undefined) return example
  }
  if (schema.enum !== undefined && schema.enum !== null && schema.enum.length > 0) {
    const values = schema.enum.map((v) => JSON.stringify(v)).join(', ')
    return `faker.helpers.arrayElement([${values}] as const)`
  }
  if (schema.$ref !== undefined && schema.$ref !== null) {
    const call = recursiveCall(schema, options.recursive)
    if (call !== undefined) return `(depth < ${MAX_RECURSION_DEPTH} ? ${call} : undefined)`
    // An empty trailing segment falls back too.
    const last = schema.$ref.split('/').pop()
    const refName = last === undefined || last === '' ? 'unknown' : last
    return `${mockFunctionName(refName)}()`
  }
  // `properties` with no `type` is an object, as the Zod output reads it (#606). A union
  // beside them is left to the union branch below.
  if (
    isUntypedObject(schema) &&
    (schema.oneOf === undefined || schema.oneOf === null) &&
    (schema.anyOf === undefined || schema.anyOf === null)
  ) {
    return schemaValue({ ...schema, type: 'object' }, propertyName, options)
  }
  // OpenAPI 3.1 / JSON Schema type array: mock the member the zod schema is
  // built from (`TYPE_PRIORITY`, `properties` meaning an object), and let a
  // `'null'` member yield `null` too — the same `.nullable()` zod applies.
  if (Array.isArray(schema.type)) {
    const types: readonly Type[] = schema.type
    const primary =
      schema.properties !== undefined && schema.properties !== null && types.includes('object')
        ? 'object'
        : TYPE_PRIORITY.find((typeName) => types.includes(typeName))
    if (primary === undefined) return types.includes('null') ? 'null' : 'undefined'
    const value = schemaToFaker({ ...schema, type: primary }, propertyName, options)
    return types.includes('null') ? `faker.helpers.arrayElement([${value}, null])` : value
  }
  // An allOf member can supply the array type for a prefix on the parent.
  if (
    isPresent(schema.allOf) &&
    schema.allOf.length > 0 &&
    (schema.type === 'array' ||
      (schema.type === undefined &&
        schema.allOf.some((part) => resolveRef(part, options.schemas).type === 'array')))
  ) {
    return schemaToFaker(arrayMember(schema, options), propertyName, options)
  }
  if (
    schema.type === 'array' &&
    schema.prefixItems !== undefined &&
    schema.prefixItems !== null &&
    schema.prefixItems.length > 0
  ) {
    return prefixValues(schema, options)
  }
  if (schema.type === 'array' && isPresent(schema.items) && schema.items !== true) {
    const itemSchema = isSchemaArray(schema.items) ? schema.items[0] : schema.items
    if (!isSchemaObject(itemSchema)) return '[]'
    if (schema.maxItems === 0 && (schema.minItems ?? 0) === 0) return '[]'
    const itemCall = recursiveCall(itemSchema, options.recursive)
    const itemFaker = itemCall ?? schemaToFaker(itemSchema, undefined, options)
    // A spec `minItems`/`maxItems` wins so the array satisfies the route's own
    // response schema (which enforces them); `arrayMin`/`arrayMax` then `1`/`10`
    // fill an unconstrained side, clamped against the spec side so a config
    // bound never inverts the range (`arrayMin: 5` with `maxItems: 3` → 3..3).
    // An inverted range written in the spec itself is passed through verbatim,
    // mirroring the numeric range.
    const min = schema.minItems ?? Math.min(options.arrayMin ?? 1, schema.maxItems ?? Infinity)
    if (
      schema.then === false ||
      schema.else === false ||
      (isSchemaObject(schema.if) &&
        (isPresent(schema.if.minItems) || isPresent(schema.if.maxItems)))
    ) {
      // The configured minimum is a preference. A branch can require an
      // empty array even though typed arrays normally start at one item.
      const branch =
        conditionalArray(schema, min, options) ??
        (min > 0 && !isPresent(schema.minItems) ? conditionalArray(schema, 0, options) : undefined)
      if (branch !== undefined) return schemaToFaker(branch, propertyName, options)
    }
    // Only the slots left after the required matches are random draws.
    const rules = requiredMatches(schema)
    const entries = matchValues(schema, options, rules)
    const count = rules.length
    const max = isPresent(schema.maxItems)
      ? Math.max(0, schema.maxItems - count)
      : Math.max(options.arrayMax ?? 10, min)
    const lower = isPresent(schema.minItems) ? Math.max(0, min - count) : Math.min(min, max)
    if (max === 0 && count > 0) return withMatches(entries, '[]')
    if (schema.uniqueItems === true && count > 0) {
      const length = Math.max(min, count)
      return uniqueWithMatches(
        entries,
        length,
        `faker.helpers.uniqueArray(() => (${itemFaker}), ${length})`,
      )
    }
    const length = `faker.number.int({ min: ${lower}, max: ${max} })`
    const drawn =
      schema.uniqueItems === true
        ? `faker.helpers.uniqueArray(() => (${itemFaker}), ${length})`
        : `Array.from({ length: ${length} }, () => (${itemFaker}))`
    const items = withMatches(entries, drawn)
    const fewest =
      (schema.minItems ?? 0) > 0
        ? `Array.from({ length: ${schema.minItems} }, () => (${itemFaker}))`
        : '[]'
    return itemCall === undefined
      ? items
      : `(depth < ${MAX_RECURSION_DEPTH} ? ${items} : ${fewest})`
  }
  const renderProps = (
    properties: { readonly [k: string]: Schema },
    required: readonly string[] | undefined,
  ) => {
    const requiredSet = new Set(required)
    return Object.entries(properties)
      .map(([k, v]) => {
        const key = makeSafeKey(k)
        const value = schemaToFaker(v, k, options)
        // A `type: [..., 'null']` member already yields `null` from its own value.
        const isNullable = v.nullable === true || normalizeTypes(v.type).includes('null')
        // An optional property may be absent and a nullable one may be null, so
        // the mock exercises both — staying faithful to what the spec allows. An absent
        // property is left out of the object, not written as `undefined`: with
        // `exactOptionalPropertyTypes` an optional property does not take `undefined`, and
        // an object that takes any key (`additionalProperties: true`) takes no `undefined`
        // among its values.
        if (value === 'undefined') {
          return requiredSet.has(k) ? `${key}: null` : undefined
        }
        if (!(requiredSet.has(k) || isNullable)) {
          if (!containsRecursion(value)) {
            return `...(faker.datatype.boolean() ? { ${key}: ${value} } : {})`
          }
          // The depth is checked once, with the draw: a recursive value guarded by it
          // on its own (`depth < N ? mockX(depth + 1) : undefined`) is written unguarded.
          const guarded = /^depth < \d+ \? ([\s\S]*) : undefined$/u.exec(value)
          const drawn = guarded?.[1] ?? value
          return `...(depth < ${MAX_RECURSION_DEPTH} && faker.datatype.boolean() ? { ${key}: ${drawn} } : {})`
        }
        if (v.nullable === true) {
          return `${key}: faker.helpers.arrayElement([${value}, null])`
        }
        return `${key}: ${value}`
      })
      .filter((entry) => entry !== undefined)
      .join(', ')
  }
  // Beside `allOf` the properties are one member more of the composition below (#606).
  const composed = schema.allOf !== undefined && schema.allOf !== null && schema.allOf.length > 0
  if (
    schema.type === 'object' &&
    schema.properties !== undefined &&
    schema.properties !== null &&
    !composed
  ) {
    const required = [
      ...(schema.required ?? []),
      ...requiredOf(schema.then),
      ...requiredOf(schema.else),
    ]
    const optional = Object.keys(schema.properties).filter((k) => !required.includes(k))
    const missing = Math.max(0, (schema.minProperties ?? 0) - required.length)
    const props = renderProps(schema.properties, [...required, ...optional.slice(0, missing)])
    return props === '' ? '{}' : `{ ${props} }`
  }
  if (
    schema.type === 'object' &&
    (schema.properties === undefined || schema.properties === null) &&
    isPresent(schema.additionalProperties) &&
    !composed
  ) {
    // A map (`z.record(z.string(), X)`) gets a few entries so consumers see its
    // shape. `additionalProperties: true` says nothing about the values, and
    // `propertyNames`/`patternProperties` constrain keys a random key would
    // violate, so those stay `{}`.
    if (
      typeof schema.additionalProperties === 'boolean' ||
      (schema.propertyNames !== undefined && schema.propertyNames !== null) ||
      (schema.patternProperties !== undefined && schema.patternProperties !== null)
    ) {
      return '{}'
    }
    const value = schemaToFaker(schema.additionalProperties, undefined, options)
    const max = schema.maxProperties ?? Math.max(schema.minProperties ?? 1, 3)
    const min = schema.minProperties ?? Math.min(1, max)
    const map = `Object.fromEntries(Array.from({ length: faker.number.int({ min: ${min}, max: ${max} }) }, () => [faker.string.alpha(8), ${value}] satisfies [string, unknown]))`
    return containsRecursion(value) && min === 0
      ? `(depth < ${MAX_RECURSION_DEPTH} ? ${map} : {})`
      : map
  }
  if (schema.allOf !== undefined && schema.allOf !== null && composed) {
    // A scalar refinement (`allOf` of only scalar/enum members, no own
    // properties) is not an object composition — spreading its primitive value
    // would corrupt it (`{ ...'follow' }` → `{0:'f',...}`). A single member (the
    // common branded-scalar / enum-alias wrapper) is delegated without
    // spreading, so a `$ref` member stays `mockX()` (a primitive) and reuses its
    // generator. Multiple members (a constrained scalar split across `allOf`)
    // are merged into one synthetic scalar and recursed. Object members of a
    // mixed `allOf` are spread; scalar members there (a contradictory schema)
    // are dropped since they cannot spread into an object.
    if (
      (schema.properties === undefined || schema.properties === null) &&
      schema.allOf.every((s) => isKnownScalar(s, options.schemas))
    ) {
      const [only] = schema.allOf
      if (schema.allOf.length === 1 && only !== undefined) {
        return schemaToFaker(only, propertyName, options)
      }
      const mergedScalar = schema.allOf
        .map((s) => resolveRef(s, options.schemas))
        .reduce<Schema>((acc, s) => Object.assign(acc, s), {})
      return schemaToFaker(mergedScalar, propertyName, options)
    }
    const members = schema.allOf.filter((s) => !isKnownScalar(s, options.schemas))
    const spreads = members
      .map((s) => schemaToFaker(s, propertyName, options))
      .filter((member) => member !== 'undefined')
      .map((member) => `...${member}`)
    const resolvedMembers = members.map((s) => resolveRef(s, options.schemas))
    const required = [
      ...(schema.required ?? []),
      ...resolvedMembers.flatMap((member) => member.required ?? []),
    ]
    const promoted = resolvedMembers.flatMap((member) =>
      Object.entries(member.properties ?? {})
        .filter(([k]) => required.includes(k) && !(member.required ?? []).includes(k))
        .map(([k, v]) => renderProps({ [k]: v }, [k])),
    )
    const own =
      schema.properties !== undefined && schema.properties !== null
        ? [renderProps(schema.properties, required)]
        : []
    const entries = [...spreads, ...promoted, ...own].filter((entry) => entry !== '')
    return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`
  }
  const union =
    schema.oneOf !== undefined && schema.oneOf !== null && schema.oneOf.length > 0
      ? schema.discriminator !== undefined && schema.discriminator !== null
        ? schema.oneOf
        : exclusiveVariants(schema.oneOf, options.schemas)
      : schema.anyOf !== undefined && schema.anyOf !== null && schema.anyOf.length > 0
        ? schema.anyOf
        : undefined
  if (union !== undefined) {
    // faker evaluates every candidate before arrayElement selects one.
    const candidates =
      schema.type === 'array'
        ? union
            .map((s) => arrayVariant(schema, arrayMember(s, options), options))
            .filter((s) => (s.minItems ?? 0) <= (s.maxItems ?? Infinity))
        : union
    if (candidates.length === 0) return '[]'
    const variants = candidates.map((s) => ({
      call: recursiveCall(s, options.recursive),
      value: schemaToFaker(s, propertyName, options),
    }))
    const terminal = variants.filter(({ call }) => call === undefined).map(({ value }) => value)
    if (terminal.length > 0 && terminal.length < variants.length) {
      const all = variants.map(({ call, value }) => call ?? value)
      return `(depth < ${MAX_RECURSION_DEPTH} ? faker.helpers.arrayElement([${all.join(', ')}]) : faker.helpers.arrayElement([${terminal.join(', ')}]))`
    }
    return `faker.helpers.arrayElement([${variants.map(({ value }) => value).join(', ')}])`
  }
  if (schema.type === 'array' && (schema.items === undefined || schema.items === true)) {
    const min = schema.minItems ?? Math.min(options.arrayMin ?? 0, schema.maxItems ?? Infinity)
    const branch = conditionalArray(schema, min, options)
    if (branch !== undefined) return schemaToFaker(branch, propertyName, options)
    const rules = requiredMatches(schema)
    if (rules.length > 0) {
      const entries = matchValues(schema, options, rules)
      const rest = Math.max(0, min - rules.length)
      if (schema.uniqueItems === true && rest > 0) {
        return uniqueWithMatches(
          entries,
          min,
          `Array.from({ length: ${min} }, (_, index) => index)`,
        )
      }
      const drawn = rest === 0 ? '[]' : `Array.from({ length: ${rest} }, () => null)`
      return withMatches(entries, drawn)
    }
    if (min === 0) return '[]'

    // A finite enum can exclude several consecutive sequences of indices.
    const excluded = excludedArrays(schema.not).filter((value) => value.length === min)
    const distinct = min > 1 && schema.uniqueItems === true
    if (!distinct && !excluded.some((array) => array.every((item) => item === null))) {
      return min === 1 ? '[null]' : `Array.from({ length: ${min} }, () => null)`
    }
    let offset = 0
    while (excluded.some((array) => array.every((item, i) => item === i + offset))) offset += 1
    if (min === 1) return `[${offset}]`
    const index = offset === 0 ? 'index' : `index + ${offset}`
    return `Array.from({ length: ${min} }, (_, index) => ${index})`
  }
  // Numeric constraints win over format/property-name defaults so generated
  // values satisfy the schema's bounds (minimum/maximum/exclusive*/multipleOf).
  // Type arrays were narrowed to a single member above.
  const type = typeof schema.type === 'string' ? schema.type : undefined
  // So does a bigint: the hint of its format is a number, which is what any other int64 is.
  if (
    (type === 'integer' || type === 'number') &&
    (hasNumericConstraint(schema) || isBigintInteger(schema))
  ) {
    return numericFaker(schema, numericRange(schema, type === 'integer'))
  }
  if (type === 'string' && schema.contentEncoding === 'base64') {
    return schema.contentSchema !== undefined && schema.contentSchema !== null
      ? `(btoa(JSON.stringify(${schemaToFaker(schema.contentSchema, undefined, options)})) as any)`
      : 'btoa(faker.string.alphanumeric(12))'
  }
  const boundedHint =
    type === 'string' || type === undefined
      ? (makeVendorFormat(schema) ?? makeBoundedFormat(schema))
      : undefined
  // A 64-bit format is the hint of an integer: `type: number` beside it is `z.number()`
  // (#412), and is mocked as any other number.
  const formatHint =
    boundedHint ??
    (schema.format && !(type === 'number' && hasBigintFormat(schema))
      ? lookup(FORMAT_TO_FAKER, schema.format)
      : undefined)
  if (formatHint !== undefined && formatHint !== '' && isHintCompatible(type, formatHint)) {
    return formatHint
  }
  // A property-name hint is a guess; the declared `type` and explicit string
  // constraints are the schema's own contract. A hint that ignores them emits
  // values the response schema itself rejects (a string `status` on an
  // `integer`, or a `pattern`-violating string — 422 in the host app), so such
  // schemas fall through to the type/constraint-aware branches below.
  const nameHint =
    propertyName !== undefined && propertyName !== '' ? propertyNameHint(propertyName) : undefined
  if (nameHint !== undefined && nameHint !== '' && isHintCompatible(type, nameHint)) {
    const hasStringConstraint =
      (schema.pattern !== undefined && schema.pattern !== null) ||
      (schema.minLength !== undefined && schema.minLength !== null) ||
      (schema.maxLength !== undefined && schema.maxLength !== null)
    if (!(type === 'string' && hasStringConstraint)) {
      return nameHint
    }
  }
  if (type === 'string') {
    if (schema.pattern !== undefined && schema.pattern !== null && schema.pattern !== '') {
      const pattern = makeBoundedPattern(
        fakerPattern(schema.pattern),
        schema.minLength,
        schema.maxLength,
      )
      return `faker.helpers.fromRegExp(${makeStringLiteral(pattern)})`
    }
    const min = schema.minLength ?? Math.min(5, schema.maxLength ?? 5)
    const max = schema.maxLength ?? Math.max(min, 20)
    return `faker.string.alpha({ length: { min: ${min}, max: ${max} } })`
  }
  if (type === 'integer' || type === 'number') {
    return numericFaker(schema, numericRange(schema, type === 'integer'))
  }
  // A free-form object (`type: object` with neither `properties` nor
  // `additionalProperties`) is `z.object({})`, which `{}` satisfies.
  if (type === 'object') return '{}'
  if (type === 'array') return '[]'
  return (type ? lookup(TYPE_TO_FAKER, type) : undefined) ?? 'undefined'
}

/**
 * Sentinel path-param value both the test generator (request path) and the mock
 * generator (404 guard) agree on. The pair forms a cross-generator contract:
 * a generated test requests this value and the generated mock answers 404.
 */
export function getNonExistentValue(schema?: Schema, schemas?: { readonly [k: string]: Schema }) {
  if (schema === undefined) return '__non_existent__'
  const resolved =
    schema.$ref !== undefined && schema.$ref !== null && schemas !== undefined
      ? (schemas[schema.$ref.replace(COMPONENT_REF_PREFIX.schemas, '')] ?? schema)
      : schema
  const types = normalizeTypes(resolved.type)
  const primary = TYPE_PRIORITY.find((typeName) => types.includes(typeName))
  if (primary === 'integer' || primary === 'number') return '-1'
  if (resolved.format === 'uuid') return '00000000-0000-0000-0000-000000000000'
  return '__non_existent__'
}
