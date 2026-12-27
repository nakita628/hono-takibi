import {
  fileMimeTypes,
  hasNoUserChain,
  isBinaryFile,
  isExamplesInput,
  isPresent,
  isRecord,
  isSchemaArray,
  isUntypedObject,
} from '../guard/index.js'
import type { Header, Parameter, Schema, Type } from '../openapi/index.js'
import { bigintLiteral, normalizeTypes } from '../utils/index.js'
// oxlint-disable-next-line import/no-cycle -- zodToOpenAPI and the openapi code helpers compose in both directions
import { makeExamples } from './openapi.js'
import { regexLiteral } from './regex.js'
import {
  JSON_NUMBER,
  WIRE_EMPTY,
  WIRE_INHERITED,
  WIRE_NULL,
  resolveSchemaRef,
  wireStyle,
} from './wire.js'
import { parsesAsync } from './zod.js'

/**
 * The keys of a Schema Object (OpenAPI 3.1 §4.8.24, the type `.openapi()` and `param.schema`
 * take), plus `x-` extensions. Whatever else a document carries — `$schema`, `$id`,
 * `$defs` (#377), ajv-errors' `errorMessage` (#393) — has no place in the metadata: written
 * there, the call does not type-check. `nullable` is the 3.0 spelling of a `null` type.
 */
const SCHEMA_OBJECT_KEYS = new Set([
  '$ref',
  'discriminator',
  'readOnly',
  'writeOnly',
  'xml',
  'externalDocs',
  'example',
  'examples',
  'deprecated',
  'type',
  'format',
  'allOf',
  'oneOf',
  'anyOf',
  'not',
  'items',
  'properties',
  'additionalProperties',
  'propertyNames',
  'description',
  'default',
  'title',
  'multipleOf',
  'maximum',
  'const',
  'exclusiveMaximum',
  'minimum',
  'exclusiveMinimum',
  'maxLength',
  'minLength',
  'pattern',
  'maxItems',
  'minItems',
  'uniqueItems',
  'maxProperties',
  'minProperties',
  'required',
  'enum',
  'prefixItems',
  'contentMediaType',
  'contentEncoding',
  'nullable',
])

/** Whether a key belongs to a Schema Object as written: one of its own, or an extension. */
function isSchemaObjectKey(key: string) {
  return SCHEMA_OBJECT_KEYS.has(key) || key.startsWith('x-')
}

/**
 * What each key of an XML Object (OpenAPI 3.1 §4.8.26) takes. A key it has not — an
 * `example` written beside `attribute` (#442, openSUSE OBS) — does not type-check in the
 * metadata, nor does a value of another type.
 */
const XML_OBJECT_VALUE_TYPES: { readonly [key: string]: (value: unknown) => boolean } = {
  name: (v) => typeof v === 'string',
  namespace: (v) => typeof v === 'string',
  prefix: (v) => typeof v === 'string',
  attribute: (v) => typeof v === 'boolean',
  wrapped: (v) => typeof v === 'boolean',
}

/** An `xml` value as an XML Object: the keys it has, each of its type, and extensions. */
function pruneXmlObject(xml: { readonly [key: string]: unknown }) {
  return Object.fromEntries(
    Object.entries(xml).filter(
      ([key, value]) => key.startsWith('x-') || XML_OBJECT_VALUE_TYPES[key]?.(value) === true,
    ),
  )
}

const TYPE_NAMES = new Set(['integer', 'number', 'string', 'boolean', 'object', 'null', 'array'])

function isTypeName(value: unknown) {
  return typeof value === 'string' && TYPE_NAMES.has(value)
}

/**
 * What each Schema Object key's value is: the type `.openapi()` and `param.schema` take for
 * it. A value of another type does not type-check once written (#419) — a `minimum` written
 * as text (`"'created_at' - 21 days"`, Revolut), a `discriminator` without its
 * `propertyName` — so it is left out, as a key the Schema Object has not is. `exclusiveMinimum`
 * and `exclusiveMaximum` are numbers in 3.1 and booleans in 3.0; `type` is a type name or a
 * list of them. A key absent here (`default`, `example`, `const`) takes any value.
 */
const SCHEMA_OBJECT_VALUE_TYPES: { readonly [key: string]: (value: unknown) => boolean } = {
  $ref: (v) => typeof v === 'string',
  discriminator: (v) => isRecord(v) && typeof v.propertyName === 'string',
  readOnly: (v) => typeof v === 'boolean',
  writeOnly: (v) => typeof v === 'boolean',
  deprecated: (v) => typeof v === 'boolean',
  uniqueItems: (v) => typeof v === 'boolean',
  nullable: (v) => typeof v === 'boolean',
  xml: isRecord,
  externalDocs: (v) => isRecord(v) && typeof v.url === 'string',
  type: (v) => isTypeName(v) || (Array.isArray(v) && v.length > 0 && v.every(isTypeName)),
  format: (v) => typeof v === 'string',
  description: (v) => typeof v === 'string',
  title: (v) => typeof v === 'string',
  pattern: (v) => typeof v === 'string',
  contentMediaType: (v) => typeof v === 'string',
  contentEncoding: (v) => typeof v === 'string',
  multipleOf: (v) => typeof v === 'number',
  maximum: (v) => typeof v === 'number',
  minimum: (v) => typeof v === 'number',
  exclusiveMaximum: (v) => typeof v === 'number' || typeof v === 'boolean',
  exclusiveMinimum: (v) => typeof v === 'number' || typeof v === 'boolean',
  maxLength: (v) => typeof v === 'number',
  minLength: (v) => typeof v === 'number',
  maxItems: (v) => typeof v === 'number',
  minItems: (v) => typeof v === 'number',
  maxProperties: (v) => typeof v === 'number',
  minProperties: (v) => typeof v === 'number',
  required: Array.isArray,
  enum: Array.isArray,
  allOf: Array.isArray,
  oneOf: Array.isArray,
  anyOf: Array.isArray,
  prefixItems: Array.isArray,
  // `items` as a boolean or a tuple, and `not` as a boolean, are JSON Schema shapes the
  // Schema Object has not.
  items: isRecord,
  not: isRecord,
  propertyNames: isRecord,
  additionalProperties: (v) => typeof v === 'boolean' || isRecord(v),
  properties: isRecord,
}

/** Whether a Schema Object key's value has the type the key takes. */
function hasSchemaObjectValueType(key: string, value: unknown) {
  const check = SCHEMA_OBJECT_VALUE_TYPES[key]
  return check === undefined || check(value)
}

// The keys whose value is a schema, a list of schemas or a map of schemas: what is pruned
// is pruned under them too.
const SCHEMA_VALUED_KEYS = new Set(['items', 'not', 'additionalProperties', 'propertyNames'])
const SCHEMA_LIST_KEYS = new Set(['allOf', 'oneOf', 'anyOf', 'prefixItems'])
const SCHEMA_MAP_KEYS = new Set(['properties'])

/**
 * A schema as a Schema Object for the document: only the keys a Schema Object has, each
 * with a value of the type it takes, at every level. A `required` member YAML read as a
 * literal (`null`, `true`) is a string; a 3.0-style `examples` map is its values. The output
 * is what `.openapi()` is handed, so nothing in it may fail to type-check.
 */
function pruneSchemaObject(schema: unknown, patterns = false): unknown {
  if (!isRecord(schema)) return schema
  const pruned: { [k: string]: unknown } = {}
  for (const [key, value] of Object.entries(schema)) {
    // Where `patternProperties` is written into the document (#452) the keyword is kept at
    // every level: `schemaLiteral` hands it over in a spread, which is not type-checked.
    if (patterns && key === 'patternProperties' && isRecord(value)) {
      pruned[key] = Object.fromEntries(
        Object.entries(value).map(([pattern, sub]) => [pattern, pruneSchemaObject(sub, patterns)]),
      )
      continue
    }
    if (value === undefined || !isSchemaObjectKey(key)) continue
    if (!hasSchemaObjectValueType(key, value)) continue
    if (key === 'required' && Array.isArray(value)) {
      pruned[key] = value.map((v) => (typeof v === 'string' ? v : String(v)))
      continue
    }
    if (key === 'examples') {
      const list = examplesList(value)
      if (list !== undefined) pruned[key] = list
      continue
    }
    // A Discriminator Object has `propertyName` and a `mapping` of names to references,
    // and takes no extension (`x-default`, OpenSearch).
    if (key === 'discriminator' && isRecord(value)) {
      const mapping = isRecord(value.mapping)
        ? Object.entries(value.mapping).filter(([, v]) => typeof v === 'string')
        : undefined
      pruned[key] = {
        propertyName: value.propertyName,
        ...(mapping === undefined ? {} : { mapping: Object.fromEntries(mapping) }),
      }
      continue
    }
    if (key === 'xml' && isRecord(value)) {
      const xml = pruneXmlObject(value)
      if (Object.keys(xml).length > 0) pruned[key] = xml
      continue
    }
    if (SCHEMA_VALUED_KEYS.has(key)) {
      pruned[key] = pruneSchemaObject(value, patterns)
      continue
    }
    if (SCHEMA_LIST_KEYS.has(key) && Array.isArray(value)) {
      pruned[key] = value.map((sub) => pruneSchemaObject(sub, patterns))
      continue
    }
    if (SCHEMA_MAP_KEYS.has(key) && isRecord(value)) {
      pruned[key] = Object.fromEntries(
        Object.entries(value).map(([name, sub]) => [name, pruneSchemaObject(sub, patterns)]),
      )
      continue
    }
    pruned[key] = value
  }
  return pruned
}

/**
 * A pruned schema as the object literal `.openapi()` and `param.schema` are handed. It is
 * the JSON of the schema, except where an object has `patternProperties`: the type of a
 * Schema Object has no such key, and a literal that names it does not type-check, so the
 * keyword is brought by a spread, which is not checked for the keys it brings (#452). That
 * holds one level deep only — a literal nested in the spread is checked again — so every
 * object that has the keyword is written this way, wherever it stands. What a
 * `patternProperties` holds has no type to answer to, and is JSON as it is.
 */
function schemaLiteral(schema: unknown): string {
  if (!hasPatternProperties(schema)) return JSON.stringify(schema)
  if (Array.isArray(schema)) return `[${schema.map(schemaLiteral).join(',')}]`
  if (!isRecord(schema)) return JSON.stringify(schema)
  const entries = Object.entries(schema).flatMap(([key, value]) => {
    if (value === undefined) return []
    if (key === 'patternProperties') return [`...{patternProperties:${JSON.stringify(value)}}`]
    if (SCHEMA_VALUED_KEYS.has(key) || SCHEMA_LIST_KEYS.has(key)) {
      return [`${JSON.stringify(key)}:${schemaLiteral(value)}`]
    }
    if (SCHEMA_MAP_KEYS.has(key) && isRecord(value)) {
      const members = Object.entries(value).map(
        ([name, sub]) => `${JSON.stringify(name)}:${schemaLiteral(sub)}`,
      )
      return [`${JSON.stringify(key)}:{${members.join(',')}}`]
    }
    return [`${JSON.stringify(key)}:${JSON.stringify(value)}`]
  })
  return `{${entries.join(',')}}`
}

/** Whether a pruned schema has `patternProperties` where a Schema Object is typed. */
function hasPatternProperties(schema: unknown): boolean {
  if (Array.isArray(schema)) return schema.some(hasPatternProperties)
  if (!isRecord(schema)) return false
  return Object.entries(schema).some(([key, value]) => {
    if (key === 'patternProperties') return true
    if (SCHEMA_VALUED_KEYS.has(key) || SCHEMA_LIST_KEYS.has(key)) return hasPatternProperties(value)
    return SCHEMA_MAP_KEYS.has(key) && isRecord(value)
      ? Object.values(value).some(hasPatternProperties)
      : false
  })
}

/**
 * A schema with every reference to a component written out as the component, at every
 * level. What `patternProperties` holds reaches the document as metadata (#452), where a
 * reference would name a component the document defines only when a route uses it. A
 * reference `schemas` has not stays as written; one that leads back to itself is any value.
 */
function inlineSchemaRefs(
  schema: unknown,
  schemas: { readonly [k: string]: Schema } | undefined,
  reading: ReadonlySet<string> = new Set(),
): unknown {
  if (!isRecord(schema)) return schema
  const ref = schema.$ref
  if (typeof ref === 'string') {
    if (reading.has(ref)) return {}
    const target = resolveSchemaRef(ref, schemas)
    if (target === undefined) return schema
    const { $ref: _ref, ...beside } = schema
    return inlineSchemaRefs({ ...target, ...beside }, schemas, new Set([...reading, ref]))
  }
  return Object.fromEntries(
    Object.entries(schema).map(([key, value]) => {
      if (SCHEMA_VALUED_KEYS.has(key)) return [key, inlineSchemaRefs(value, schemas, reading)]
      if (SCHEMA_LIST_KEYS.has(key) && Array.isArray(value)) {
        return [key, value.map((sub: unknown) => inlineSchemaRefs(sub, schemas, reading))]
      }
      if ((SCHEMA_MAP_KEYS.has(key) || key === 'patternProperties') && isRecord(value)) {
        return [
          key,
          Object.fromEntries(
            Object.entries(value).map(([name, sub]) => [
              name,
              inlineSchemaRefs(sub, schemas, reading),
            ]),
          ),
        ]
      }
      return [key, value]
    }),
  )
}

/**
 * How many schemas one statement in the document may copy out of the components. A
 * reference is written out as the component it names, a copy for each reference at each
 * level, so a component referenced twice at every level doubles the copy with each level
 * (#510): 26 levels are 2^26 schemas. Past this, the statement is not made.
 */
const WRITTEN_OUT_LIMIT = 1000

/**
 * What is left of `left` once `inlineSchemaRefs` has written `schema` out: each schema it
 * copies out of a component takes one, and a schema the source has in place takes none.
 * Below zero nothing more is read, so the count costs no more than the limit.
 */
function leftAfterWritingOut(
  schema: unknown,
  schemas: { readonly [k: string]: Schema } | undefined,
  left: number,
  reading: ReadonlySet<string> = new Set(),
): number {
  if (!isRecord(schema) || left < 0) return left
  const ref = schema.$ref
  if (typeof ref === 'string') {
    if (reading.has(ref)) return left
    const target = resolveSchemaRef(ref, schemas)
    if (target === undefined) return left
    const { $ref: _ref, ...beside } = schema
    return leftAfterWritingOut({ ...target, ...beside }, schemas, left, new Set([...reading, ref]))
  }
  const inside = Object.entries(schema).flatMap(([key, value]): readonly unknown[] => {
    if (SCHEMA_VALUED_KEYS.has(key)) return [value]
    if (SCHEMA_LIST_KEYS.has(key) && Array.isArray(value)) return value
    if ((SCHEMA_MAP_KEYS.has(key) || key === 'patternProperties') && isRecord(value)) {
      return Object.values(value)
    }
    return []
  })
  return inside.reduce<number>(
    (rest, sub) => leftAfterWritingOut(sub, schemas, rest, reading),
    reading.size > 0 ? left - 1 : left,
  )
}

/**
 * Schemas with every reference written out (see `inlineSchemaRefs`), all of them out of
 * one `WRITTEN_OUT_LIMIT`: they make one statement. `undefined` when they copy more than
 * that out of the components, so that what is written stays in proportion to the source.
 */
function writtenOut(
  list: readonly unknown[],
  schemas: { readonly [k: string]: Schema } | undefined,
): readonly unknown[] | undefined {
  const left = list.reduce<number>(
    (rest, sub) => leftAfterWritingOut(sub, schemas, rest),
    WRITTEN_OUT_LIMIT,
  )
  return left < 0 ? undefined : list.map((sub) => inlineSchemaRefs(sub, schemas))
}

/**
 * `examples` as the Schema Object has it, a list of values: a list is taken as it is, and a
 * map of Example Objects (the 3.0 shape of a Header or Parameter Object, #398) is reduced to
 * the values its entries carry. A map whose entries carry none (`externalValue`, `$ref`) has
 * nothing the schema can state: `undefined`.
 */
function examplesList(examples: unknown): readonly unknown[] | undefined {
  if (Array.isArray(examples)) return Array.from(examples, (example: unknown) => example)
  if (!isRecord(examples)) return undefined
  const values = Object.values(examples).flatMap((example) =>
    isRecord(example) && 'value' in example && example.value !== undefined ? [example.value] : [],
  )
  return values.length > 0 ? values : undefined
}

/**
 * The formats the document reads off a schema in the word the source writes, each with the
 * call that makes that schema: `z.email()` is read as `format: email`. Any other format is
 * read as another word (`z.ipv4()` as `ip`, `z.url()` as `uri` where the source writes
 * `url`) or as none (`z.hostname()`, `z.float32()`), and has to be stated (#751).
 */
const DERIVED_FORMATS: readonly (readonly [call: string, format: string])[] = [
  ['z.email(', 'email'],
  ['z.uuid(', 'uuid'],
  ['z.url(', 'uri'],
  ['z.emoji(', 'emoji'],
  ['z.base64url(', 'base64url'],
  ['z.cuid(', 'cuid'],
  ['z.cuid2(', 'cuid2'],
  ['z.ulid(', 'ulid'],
  ['z.iso.date(', 'date'],
  ['z.iso.time(', 'time'],
  ['z.iso.datetime(', 'date-time'],
  ['z.coerce.date(', 'date-time'],
  ['z.iso.duration(', 'duration'],
]

// Drop-list: keys already expressed in the zod method chain.
const zodExpressedProps = new Set([
  'type',
  'format',
  'default',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'pattern',
  'enum',
  'items',
  'minItems',
  'maxItems',
  'properties',
  'additionalProperties',
  'oneOf',
  'anyOf',
  'allOf',
  'not',
  'multipleOf',
  'uniqueItems',
  'minProperties',
  'maxProperties',
  'patternProperties',
  'propertyNames',
  'dependentRequired',
  'nullable',
  'const',
  '$ref',
  'prefixItems',
  'x-error-message',
  'x-length-message',
  'x-pattern-message',
  'x-minimum-message',
  'x-maximum-message',
  'x-multipleOf-message',
  'x-dependentRequired-message',
  'x-propertyNames-message',
  'x-allOf-message',
  'x-anyOf-message',
  'x-oneOf-message',
  'x-not-message',
  'x-required-message',
  'x-additionalProperties-message',
  'x-uniqueItems-message',
  'x-const-message',
  'x-enum-message',
  'x-dependentSchemas-message',
  'x-minLength-message',
  'x-maxLength-message',
  'x-contentMediaType-message',
  'x-minItems-message',
  'x-maxItems-message',
  'x-minProperties-message',
  'x-maxProperties-message',
  'x-patternProperties-message',
  'x-contains-message',
  'x-exclusiveMinimum-message',
  'x-exclusiveMaximum-message',
  'x-minContains-message',
  'x-maxContains-message',
  '$comment',
  'contains',
  'minContains',
  'maxContains',
  // full JSON Schema 2020-12 coverage
  'contentEncoding',
  'contentMediaType',
  'contentSchema',
  'dependentSchemas',
  'if',
  'then',
  'else',
  'unevaluatedProperties',
  'unevaluatedItems',
  'x-enum-error-messages',
  'x-brand',
  'x-trim',
  'x-toLowerCase',
  'x-toUpperCase',
  'x-normalize',
  'x-coerce',
  'x-stringbool',
  'x-lowercase',
  'x-uppercase',
  'x-emailPattern',
  'x-emailRegex',
  'x-uuidVersion',
  'x-urlHostname',
  'x-urlProtocol',
  'x-urlNormalize',
  'x-isoPrecision',
  'x-isoOffset',
  'x-isoLocal',
  'x-macDelimiter',
  'x-jwtAlg',
  'x-hashAlg',
  'x-hashEnc',
  'x-catch',
  'x-prefault',
  'x-readonly',
  'x-includes',
  'x-startsWith',
  'x-endsWith',
  'x-refine',
  'x-superRefine',
  'x-codec',
  'x-preprocess',
  'x-transform',
  'x-pipe',
  'x-properties-message',
  'x-prefixItems-message',
  'x-items-message',
  'x-unevaluatedProperties-message',
  'x-unevaluatedItems-message',
  'x-if-message',
  'x-then-message',
  'x-else-message',
])

// What `wrap` puts around a schema, as opposed to what the schema validates.
const decorationProps = new Set([
  'default',
  'nullable',
  'x-prefault',
  'x-catch',
  'x-readonly',
  'x-refine',
  'x-superRefine',
  'x-brand',
  'x-codec',
  'x-preprocess',
  'x-transform',
  'x-pipe',
])

/**
 * A schema reduced to what it validates: no default, no metadata, nothing `wrap` would add
 * around it. It is what a schema emitted inside another one is made from — a branch of a
 * type list, the base of a `not` — so that the decoration is written once, outside.
 */
export function undecorated(schema: Schema) {
  return Object.entries(schema).reduce<Schema>(
    (kept, [key, value]) =>
      zodExpressedProps.has(key) && !decorationProps.has(key)
        ? Object.assign(kept, { [key]: value })
        : kept,
    {},
  )
}

/** The keys of a Parameter Object (OpenAPI 3.1 §4.8.12); a document may carry others. */
const PARAMETER_KEYS = new Set([
  'name',
  'in',
  'description',
  'required',
  'deprecated',
  'allowEmptyValue',
  'style',
  'explode',
  'allowReserved',
  'schema',
  'content',
  'example',
  'examples',
])

function makeSerializedParam(param: Parameter) {
  // Skip keys whose value is `undefined` so the emitted object never contains a
  // bare `undefined`. Only what a Parameter Object has, and `x-` extensions, is written: a
  // Swagger 2.0 leftover beside `schema` (`enum`, `type`) would make `.openapi({param})`
  // miss `ParameterObject` and fail to type-check (#371).
  const entries = Object.entries(param)
    .filter(
      ([key, value]) => value !== undefined && (PARAMETER_KEYS.has(key) || key.startsWith('x-')),
    )
    .map(([key, value]) => {
      if (key === 'examples' && isExamplesInput(value)) {
        return `"examples":${makeExamples(value)}`
      }
      if (key === 'schema') {
        return `"schema":${schemaLiteral(pruneSchemaObject(value, true))}`
      }
      if (key === 'content' && isRecord(value)) {
        const media = Object.entries(value).map(([mediaType, mediaObj]) => {
          if (!isRecord(mediaObj)) {
            return `${JSON.stringify(mediaType)}:${JSON.stringify(mediaObj)}`
          }
          const { examples: mediaExamples, ...mediaRest } = mediaObj
          // `JSON.stringify(undefined)` yields the value `undefined`, which would be
          // interpolated into the emitted code as the literal text `undefined`.
          const restEntries = Object.entries(mediaRest)
            .filter(([, v]) => v !== undefined)
            .map(
              ([k, v]) =>
                `${JSON.stringify(k)}:${k === 'schema' ? schemaLiteral(pruneSchemaObject(v, true)) : JSON.stringify(v)}`,
            )
          const examplesEntry = isExamplesInput(mediaExamples)
            ? `"examples":${makeExamples(mediaExamples)}`
            : undefined
          const mediaEntries =
            examplesEntry !== undefined && examplesEntry !== ''
              ? [...restEntries, examplesEntry]
              : restEntries
          return `${JSON.stringify(mediaType)}:{${mediaEntries.join(',')}}`
        })
        return `"content":{${media.join(',')}}`
      }
      return `${JSON.stringify(key)}:${JSON.stringify(value)}`
    })
  return `{${entries.join(',')}}`
}

/**
 * The default as a value of its schema, or that it is not one. A string that spells a
 * boolean (`'true'`) or a number (`'10'`) for a schema of that type is read as the value
 * (YAML and query strings arrive as text); a number for a string is written as text. An
 * enum or const takes only what it lists; an array takes an array whose every item
 * conforms; an object keeps the keys its `properties` declare, each conforming, and has
 * every `required` one (#387). A reference is read as the component it names when
 * `schemas` has it; a schema with no type of its own otherwise (a `oneOf`) is not checked.
 */
export function conformDefault(
  schema: Schema,
  value: unknown,
  schemas?: { readonly [k: string]: Schema },
  // The references already being read: a cycle through a component ends at the reference,
  // as written.
  reading: ReadonlySet<string> = new Set(),
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
  if (value === undefined) return { ok: false }
  if (value === null) return { ok: true, value }
  if (schema.$ref !== undefined && schema.$ref !== null) {
    const target = reading.has(schema.$ref) ? undefined : resolveSchemaRef(schema.$ref, schemas)
    if (target === undefined) return { ok: true, value }
    const { $ref: _ref, default: _default, ...beside } = schema
    return conformDefault(
      { ...target, ...beside },
      value,
      schemas,
      new Set([...reading, schema.$ref]),
    )
  }
  // The members of an `allOf` all have to take the value, each reading what the one before
  // handed on; what is written beside them is read last. A `default` beside
  // `allOf: [{ $ref }]` is thereby read against the component (#394).
  if (schema.allOf !== undefined && schema.allOf !== null && schema.allOf.length > 0) {
    const { allOf, default: _default, ...beside } = schema
    return [...allOf, beside].reduce<ReturnType<typeof conformDefault>>(
      (read, member) => (read.ok ? conformDefault(member, read.value, schemas, reading) : read),
      { ok: true, value },
    )
  }
  // A value one branch of a `oneOf` / `anyOf` takes is a value of the union, whatever is
  // written beside the branches (`type: string` beside a boolean branch, #396): the branch
  // that takes it as it is comes first, then the first that reads it. A value no branch takes
  // is read by what is written beside them, when that says what the value is; otherwise it
  // is not a value of the union (`'create_time,id'` for an enum or a list of it, Elasticsearch).
  const branches = schema.oneOf ?? schema.anyOf
  if (branches !== undefined && branches !== null && branches.length > 0) {
    const read = branches.map((branch) => conformDefault(branch, value, schemas, reading))
    const taken =
      read.find((result) => result.ok && result.value === value) ?? read.find((result) => result.ok)
    if (taken !== undefined) return taken
    const { oneOf: _oneOf, anyOf: _anyOf, default: _default, ...beside } = schema
    const isTyped =
      (beside.type !== undefined && beside.type !== null) ||
      (beside.enum !== undefined && beside.enum !== null) ||
      beside.const !== undefined ||
      (beside.allOf !== undefined && beside.allOf !== null)
    return isTyped ? conformDefault(beside, value, schemas, reading) : { ok: false }
  }
  if (schema.enum !== undefined && schema.enum !== null) {
    return schema.enum.some((member) => member === value) ? { ok: true, value } : { ok: false }
  }
  if (schema.const !== undefined) {
    return JSON.stringify(schema.const) === JSON.stringify(value)
      ? { ok: true, value }
      : { ok: false }
  }
  // A schema with no `type` that is an object in all but name is emitted as `z.object()`,
  // so its default is read as an object's (`default: []` beside `properties`, #422).
  const types = (
    isUntypedObject(schema)
      ? ['object' as const]
      : Array.isArray(schema.type)
        ? schema.type
        : [schema.type]
  ).filter((typeName) => typeName !== undefined && typeName !== null && typeName !== 'null')
  if (types.length === 0) return { ok: true, value }
  const read = (type: Type): { readonly ok: true; readonly value: unknown } | undefined => {
    if (type === 'boolean') {
      if (typeof value === 'boolean') return { ok: true, value }
      if (value === 'true' || value === 'false') return { ok: true, value: value === 'true' }
      return undefined
    }
    if (type === 'number' || type === 'integer') {
      const number =
        typeof value === 'number'
          ? value
          : typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))
            ? Number(value)
            : undefined
      if (number === undefined) return undefined
      if (type === 'integer' && !Number.isInteger(number)) return undefined
      return { ok: true, value: number }
    }
    if (type === 'string') {
      // `z.file()` hands out a File: no text is a value of it (#413).
      if (isBinaryFile(schema)) return undefined
      if (typeof value === 'string') return { ok: true, value }
      if (typeof value === 'number' || typeof value === 'boolean') {
        return { ok: true, value: String(value) }
      }
      return undefined
    }
    if (type === 'array') {
      if (!Array.isArray(value)) return undefined
      const items = schema.items
      if (
        items === undefined ||
        items === null ||
        typeof items === 'boolean' ||
        isSchemaArray(items)
      ) {
        return { ok: true, value }
      }
      const readItems = value.map((item) => conformDefault(items, item, schemas, reading))
      return readItems.every((item) => item.ok)
        ? { ok: true, value: readItems.map((item) => item.value) }
        : undefined
    }
    if (type === 'object') {
      if (!isRecord(value)) return undefined
      const properties = schema.properties
      // `z.looseObject()` and `.catchall()` take any key; `z.object()` strips the keys the
      // schema does not declare, and `z.strictObject()` rejects them, so neither output type
      // has such a key: a default that carries one does not type-check (#387). The keys the
      // schema declares are kept, as values of their properties, and a required key has to
      // be among them.
      if (
        properties === undefined ||
        properties === null ||
        schema.additionalProperties === true ||
        typeof schema.additionalProperties === 'object'
      ) {
        return { ok: true, value }
      }
      const required = Array.isArray(schema.required) ? schema.required : []
      if (required.some((key) => !Object.hasOwn(value, String(key)))) return undefined
      const members = Object.entries(value).flatMap(([key, item]) => {
        const property = properties[key]
        return property === undefined
          ? []
          : [[key, conformDefault(property, item, schemas, reading)] as const]
      })
      return members.every(([, item]) => item.ok)
        ? {
            ok: true,
            value: Object.fromEntries(
              members.map(([key, item]) => [key, item.ok ? item.value : undefined]),
            ),
          }
        : undefined
    }
    // `date`, or a type the generator does not know: taken as written.
    return { ok: true, value }
  }
  // The type the value already is comes first, so `['string', 'boolean']` keeps `'true'`.
  const asIs = types.find((type) => typeOf(value) === type)
  return (
    (asIs === undefined ? undefined : read(asIs)) ??
    types.map(read).find((result) => result !== undefined) ?? { ok: false }
  )
}

function typeOf(value: unknown) {
  if (typeof value === 'boolean') return 'boolean'
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number'
  if (typeof value === 'string') return 'string'
  if (Array.isArray(value)) return 'array'
  if (isRecord(value)) return 'object'
  return undefined
}

/**
 * A schema without the vendor extensions the emitter turns into Zod (`x-error-message`,
 * `x-catch`, `x-stringbool`), at every level: they say how the schema is emitted, not what
 * it is, and the document does not carry them. An extension the emitter does not know stays.
 */
function withoutEmitterExtensions(schema: unknown): unknown {
  if (!isRecord(schema)) return schema
  return Object.fromEntries(
    Object.entries(schema).flatMap(([key, value]): [string, unknown][] => {
      if (key.startsWith('x-') && zodExpressedProps.has(key)) return []
      if (SCHEMA_VALUED_KEYS.has(key)) return [[key, withoutEmitterExtensions(value)]]
      if (SCHEMA_LIST_KEYS.has(key) && Array.isArray(value)) {
        return [[key, value.map((sub: unknown) => withoutEmitterExtensions(sub))]]
      }
      if ((SCHEMA_MAP_KEYS.has(key) || key === 'patternProperties') && isRecord(value)) {
        return [
          [
            key,
            Object.fromEntries(
              Object.entries(value).map(([name, sub]) => [name, withoutEmitterExtensions(sub)]),
            ),
          ],
        ]
      }
      return [[key, value]]
    }),
  )
}

/**
 * A list of schemas as the literal the document is handed: every reference written out as
 * the component it names, since the document defines a component only where a route uses
 * it, and only what a Schema Object has. It states the `anyOf` / `oneOf` written beside the
 * combinator a schema is emitted as (#469), which nothing in the emitted schema renders.
 * `undefined` when the list copies too much out of the components to be stated (#510).
 */
export function schemaList(list: readonly Schema[], schemas?: { readonly [k: string]: Schema }) {
  const written = writtenOut(list, schemas)
  return written === undefined
    ? undefined
    : schemaLiteral(written.map((sub) => pruneSchemaObject(withoutEmitterExtensions(sub), true)))
}

/**
 * What a value is read by: the schema itself, the component a reference names, the members
 * of its `allOf`, and the branch of a `oneOf` / `anyOf` that takes the value. A schema with a
 * user chain hands out what the chain does, which nothing here can tell, so it reads nothing.
 * `inline` says that the reader is written in the schema itself, not in a component the
 * schema names: a component is emitted for a JSON document, whoever names it.
 */
function readersOf(
  schema: Schema,
  value: unknown,
  schemas: { readonly [k: string]: Schema } | undefined,
  reading: ReadonlySet<string> = new Set(),
  inline = true,
): readonly { readonly reader: Schema; readonly inline: boolean }[] {
  if (!hasNoUserChain(schema)) return []
  if (schema.$ref !== undefined && schema.$ref !== null) {
    const target = reading.has(schema.$ref) ? undefined : resolveSchemaRef(schema.$ref, schemas)
    if (target === undefined) return []
    const { $ref: _ref, ...beside } = schema
    return readersOf(
      { ...target, ...beside },
      value,
      schemas,
      new Set([...reading, schema.$ref]),
      false,
    )
  }
  const branch = (schema.oneOf ?? schema.anyOf)?.find(
    (candidate) => conformDefault(candidate, value, schemas, reading).ok,
  )
  return [
    { reader: schema, inline },
    ...(schema.allOf ?? []).flatMap((member) => readersOf(member, value, schemas, reading, inline)),
    ...(branch === undefined ? [] : readersOf(branch, value, schemas, reading, inline)),
  ]
}

/**
 * A value as the literal of its schema, at every level (#491). JSON has one kind of number,
 * and an `int64` / `uint64` / `bigint` integer that holds a bigint takes a number as one —
 * `{"n":1n}`, `[1n,2n]` — wherever it stands in an object or an array; a `date` is written as
 * the `Date` it names. Everything else is its JSON. `bigint` says whether the literal holds a
 * bigint, which no document can.
 *
 * `holds` says where such an integer holds a bigint. What a JSON document carries is handed
 * out as a number (#511), so it holds one in two places alone: where the schema reads text
 * (a parameter, a field of a form), and in front of the step that hands the number out —
 * `own`, for the schema itself, `nested` for what stands in its properties and items. An
 * integer with `x-coerce` holds a bigint wherever it stands, and a component none: it is
 * emitted for a JSON document, whoever names it.
 */
export function valueLiteral(
  schema: Schema,
  value: unknown,
  schemas?: { readonly [k: string]: Schema },
  holds?: { readonly own: boolean; readonly nested: boolean },
): { readonly code: string; readonly bigint: boolean } {
  if (value === undefined) return { code: 'undefined', bigint: false }
  if (value === null || typeof value === 'boolean') {
    return { code: JSON.stringify(value), bigint: false }
  }
  const read = readersOf(schema, value, schemas)
  const readers = read.map(({ reader }) => reader)
  const within = { own: holds?.nested === true, nested: holds?.nested === true }
  if (typeof value === 'number') {
    // Only an integer of a 64-bit format is emitted as a bigint (`z.int64()`); a
    // `type: number` with `format: int64` is `z.number()`, and takes a number (#412).
    const format = Number.isInteger(value)
      ? read.find(
          ({ reader, inline }) =>
            normalizeTypes(reader.type).includes('integer') &&
            (reader.format === 'int64' ||
              reader.format === 'uint64' ||
              reader.format === 'bigint') &&
            (reader['x-coerce'] === true || (inline && holds?.own === true)),
        )?.reader.format
      : undefined
    if (format === undefined || format === null) return { code: `${value}`, bigint: false }
    return {
      code: format === 'bigint' ? `BigInt(${value})` : bigintLiteral(value, format),
      bigint: true,
    }
  }
  if (typeof value === 'string') {
    return {
      code: readers.some((reader) => reader.type === 'date')
        ? `new Date(${JSON.stringify(value)})`
        : JSON.stringify(value),
      bigint: false,
    }
  }
  if (Array.isArray(value)) {
    const items = readers
      .map((reader) => reader.items)
      .find(
        (item) =>
          item !== undefined && item !== null && typeof item !== 'boolean' && !isSchemaArray(item),
      )
    const members = value.map((member: unknown) =>
      items === undefined || items === null || typeof items === 'boolean' || isSchemaArray(items)
        ? valueLiteral({}, member, schemas, within)
        : valueLiteral(items, member, schemas, within),
    )
    return {
      code: `[${members.map((member) => member.code).join(',')}]`,
      bigint: members.some((member) => member.bigint),
    }
  }
  if (isRecord(value)) {
    // A key is read by the property that declares it, or by what every other key is held to.
    const members = Object.entries(value).flatMap(([key, member]) => {
      if (member === undefined) return []
      const additional = readers
        .map((reader) => reader.additionalProperties)
        .find((sub) => typeof sub === 'object')
      const property =
        readers.map((reader) => reader.properties?.[key]).find((sub) => sub !== undefined) ??
        (typeof additional === 'object' ? additional : undefined)
      const literal = valueLiteral(property ?? {}, member, schemas, within)
      return [{ code: `${JSON.stringify(key)}:${literal.code}`, bigint: literal.bigint }]
    })
    return {
      code: `{${members.map((member) => member.code).join(',')}}`,
      bigint: members.some((member) => member.bigint),
    }
  }
  return { code: JSON.stringify(value), bigint: false }
}

export function wrap(
  zod: string,
  schema: Schema,
  meta?: {
    parameters?: Parameter
    headers?: Header
  },
  options?: {
    /** Triggers `.exactOptional()`; do not pass from external callers. @internal */
    isOptional?: boolean
    /** What reads the value from the wire, put directly around `zod`. @internal */
    around?: (zod: string) => string
    /** `zod` is the identifier of a component schema and nothing else. @internal */
    component?: boolean
    /** What reads the value before its serialisation is undone, outermost first. @internal */
    readers?: readonly string[]
    /** An empty value is read as an absent one (`allowEmptyValue: true`). @internal */
    emptyAbsent?: boolean
    /** What the request object inherits is read as an absent value. @internal */
    inheritedAbsent?: boolean
    /** The text `null` is read as the value, before or after it is read as text. @internal */
    nullRead?: 'first' | 'last'
    /**
     * The value is read from text — a parameter, a field of a form — where an int64 holds a
     * bigint (see `valueLiteral`). @internal
     */
    text?: boolean
    /**
     * The schema of the number an int64 out of a JSON document is handed out as (#511): the
     * chain ends in a pipe into it. @internal
     */
    handOut?: string
    /** The component schemas, which a default on a reference is read against. @internal */
    schemas?: { readonly [k: string]: Schema }
  },
) {
  const typeList = Array.isArray(schema.type)
    ? schema.type
    : schema.type !== undefined && schema.type !== null
      ? [schema.type]
      : []
  // Where an int64 holds a bigint (see `valueLiteral`): wherever the value is read from
  // text, and in the chain of a schema that hands a number out, whose literals stand in
  // front of that step. Around the chain the number has been handed out.
  const isText = options?.text === true
  const inChain = { own: isText || options?.handOut !== undefined, nested: isText }
  const aroundChain = { own: isText, nested: isText }
  const formatLiteral = (v: unknown, holds = inChain): string => {
    // JSON.stringify(undefined) returns the string "undefined" — emit the
    // JS token explicitly so `.prefault(undefined)` reads unambiguously.
    if (v === undefined) {
      return 'undefined'
    }
    if (typeof v === 'boolean') {
      return `${v}`
    }
    if (typeof v === 'number') {
      // A bigint where the schema that reads the number is an integer of a 64-bit format
      // that holds one, be it this schema or a member of its `allOf` (#600).
      return valueLiteral(schema, v, options?.schemas, holds).code
    }
    if (schema.type === 'date' && typeof v === 'string') {
      return `new Date(${JSON.stringify(v)})`
    }
    // An enum member or a `const` is emitted as the literal it is written as (#443):
    // `type: boolean` with a string enum `['false', 'true']` emits string literals, so
    // a default that names one of them has to stay a string — coercing it to the
    // boolean it spells would not type-check against the union (TS2769).
    if (
      (v === 'true' || v === 'false') &&
      ((schema.enum?.includes(v) ?? false) || schema.const === v)
    ) {
      return JSON.stringify(v)
    }
    // YAML `default: 'true'` on a boolean schema: `.default()` takes the output type, so
    // the text has to become the boolean it names.
    if (typeList.includes('boolean') && (v === 'true' || v === 'false')) {
      return v
    }
    // An object or an array is written member by member, each as the literal of its own
    // schema: a number an int64 member reads from text is a bigint there too (#491).
    if (Array.isArray(v) || isRecord(v)) {
      return valueLiteral(schema, v, options?.schemas, holds).code
    }
    return JSON.stringify(v)
  }
  // `.exactOptional()` fails the `safeParse(undefined)` probe @hono/zod-openapi derives
  // `required` from, so an optional parameter or header states `required: false` itself
  // (the spec default for everything but a path parameter).
  const parameter =
    meta?.parameters !== undefined &&
    (meta.parameters.required === undefined || meta.parameters.required === null) &&
    meta.parameters.in !== 'path'
      ? { ...meta.parameters, required: false }
      : meta?.parameters
  // Only `style: form` + `explode: true` (`?ids=1&ids=2`) reaches the handler as an array,
  // and even then a one-element array arrives as a bare string. Every other serialisation
  // is one piece of text to split, and a `label` or `matrix` path segment carries a prefix.
  // The wrapper sits directly on the schema, inside `.default()` and the rest of the chain:
  // an absent parameter has to reach `.default()` as `undefined`.
  const style =
    parameter === undefined ? undefined : wireStyle(parameter, typeList.includes('array'))
  const readers = [...(options?.readers ?? []), ...(style === undefined ? [] : [style])]
  const acceptBothArities = (inner: string) =>
    readers.reduceRight((read, reader) => `z.preprocess(${reader},${read})`, inner)
  // A default that is not a value of its schema (`default: type` beside `enum: [name]`,
  // `['true']` for an array of booleans) is written only where it reads as one: a string
  // that spells a boolean or a number is read as that value, and what cannot be read is
  // left to the document (`.openapi({default})`) rather than written as `.default()`, which
  // would not type-check.
  const conformed = conformDefault(schema, schema.default, options?.schemas)
  const defaultValue = conformed.ok ? conformed.value : undefined
  const droppedDefault = schema.default !== undefined && !conformed.ok
  // The document reads its `default` off `.default()` / `.prefault()`, and a bigint inside
  // one cannot be serialised — serving the document throws. The JSON value is what the
  // source declares, so the document states that instead (#491).
  const documentedDefault = defaultValue === undefined ? schema['x-prefault'] : defaultValue
  const statedDefault =
    documentedDefault !== undefined &&
    valueLiteral(schema, documentedDefault, options?.schemas, inChain).bigint
      ? documentedDefault
      : undefined
  // A schema that declares `null` nowhere but in `default: null` (a `oneOf`, a reference, a
  // string) still has to accept it: `.default(null)` on a non-nullable schema does not
  // type-check, and the default makes `null` a value the schema answers with.
  // `x-prefault: null` and `x-catch: null` say the same of their own value (#490):
  // `.prefault(null)` hands `null` to the schema, which has to take it, and `null` is what
  // the catch answers with.
  const isNullable =
    schema.nullable === true ||
    typeList.includes('null') ||
    defaultValue === null ||
    schema['x-prefault'] === null ||
    schema['x-catch'] === null
  // What the document is told of a schema with `x-catch` (#492): the schema as the source
  // declares it, every reference written out, with the `type` the document needs to read
  // it at all. `null` is among the types when the schema takes it. `undefined` when no type
  // can be stated, when a user chain replaces the catch, or when writing the references
  // out copies too much (#510).
  const catchDocument = (() => {
    if (schema['x-catch'] === undefined || !hasNoUserChain(schema)) return undefined
    const written = writtenOut([schema], options?.schemas)
    if (written === undefined) return undefined
    const source = withoutEmitterExtensions(written[0])
    if (!isRecord(source)) return undefined
    const declared = Array.isArray(source.type)
      ? source.type.filter((type): type is string => typeof type === 'string')
      : typeof source.type === 'string'
        ? [source.type]
        : isUntypedObject(schema)
          ? ['object']
          : []
    if (declared.length === 0) return undefined
    const types = isNullable && !declared.includes('null') ? [...declared, 'null'] : declared
    const [only, ...others] = types
    const { nullable: _nullable, ...rest } = source
    return { ...rest, type: others.length === 0 ? only : types }
  })()
  // `.nullable()` must precede `.default()` so `.default(null)` validates.
  const build = (core: string) => {
    const typed = isNullable ? `${acceptBothArities(core)}.nullable()` : acceptBothArities(core)
    // `null` is read outside whatever takes it: `.nullable()`, or a branch of the schema.
    // A schema that takes strings is asked about the text first.
    const n =
      options?.nullRead === 'first'
        ? `z.preprocess(${WIRE_NULL},${typed})`
        : options?.nullRead === 'last'
          ? `((schema)=>z.union([schema,z.preprocess(${WIRE_NULL},schema)]))(${typed})`
          : typed
    // `!== undefined` (not truthy): `default: 0` is valid.
    const defaulted =
      defaultValue !== undefined ? `${n}.default(${formatLiteral(defaultValue)})` : n
    const pf =
      schema['x-prefault'] !== undefined
        ? `${defaulted}.prefault(${formatLiteral(schema['x-prefault'])})`
        : defaulted
    // `.catch()` is a `ZodCatch`, which `@hono/zod-openapi` cannot render: the document
    // throws as soon as a route uses the schema (#492) — unless the schema states its own
    // `type`, which is then all the document reads. So the catch is written as it is, and
    // the document is told the schema the source declares (see `catchDocument` above).
    // Where no type can be stated (a combinator, a schema of any type) the catch is a
    // `z.preprocess` instead, which the document renders by the schema inside it: a value
    // the schema does not take is replaced by the fallback before the schema reads it.
    const caught =
      schema['x-catch'] === undefined
        ? pf
        : catchDocument === undefined && hasNoUserChain(schema)
          ? // The probe parses the schema: where that may be asynchronous, `safeParse`
            // throws, and the probe is made again, awaited. It is then a check that
            // replaces the value, on a transform that hands its input on: a callback of
            // `z.preprocess` that answers with a promise under a synchronous parse leaves
            // one behind that rejects unhandled (see `withRawCheck`).
            parsesAsync(schema, options?.schemas)
            ? `(()=>{const Schema=${pf};return z.transform((val: z.input<typeof Schema>)=>val).check((ctx: z.core.ParsePayload)=>{try{if(!Schema.safeParse(ctx.value).success){ctx.value=${formatLiteral(schema['x-catch'])}}return undefined}catch(error){if(!(error instanceof z.core.$ZodAsyncError))throw error;return Schema.safeParseAsync(ctx.value).then((result)=>{if(!result.success){ctx.value=${formatLiteral(schema['x-catch'])}}})}}).pipe(Schema)})()`
            : `(()=>{const Schema=${pf};return z.preprocess((val: z.input<typeof Schema>)=>Schema.safeParse(val).success?val:${formatLiteral(schema['x-catch'])},Schema)})()`
          : `${pf}.catch(${formatLiteral(schema['x-catch'])})`
    const fr = schema['x-readonly'] === true ? `${caught}.readonly()` : caught
    const refineChain = `${fr}${schema['x-refine'] ?? ''}`
    const refined = `${refineChain}${schema['x-superRefine'] ?? ''}`
    // An int64 out of a JSON document is validated as the bigint it was read as, by
    // everything above, and handed out as the number the document carries (#511). The pipe
    // refuses what a number does not hold, 2^53 and beyond, which the transform alone
    // would round to a neighbouring value.
    const superRefineChain =
      options?.handOut === undefined
        ? refined
        : `${refined}.transform(${JSON_NUMBER}).pipe(${options.handOut}${isNullable ? '.nullable()' : ''})`
    // Precedence (outermost wins): x-preprocess > x-transform > x-pipe > x-codec.
    const preprocess = schema['x-preprocess']
    const transform = schema['x-transform']
    const pipe = schema['x-pipe']
    const codec = schema['x-codec']
    // A user-supplied chain replaces the generated one wholesale, so the arity wrapper goes
    // around it instead.
    const userChain = preprocess ?? transform ?? pipe ?? codec
    const replaced =
      userChain === undefined || userChain === null
        ? superRefineChain
        : acceptBothArities(userChain)
    return schema['x-brand'] !== undefined && schema['x-brand'] !== null && schema['x-brand'] !== ''
      ? `${replaced}.brand<${JSON.stringify(schema['x-brand'])}>()`
      : replaced
  }
  const around = options?.around ?? ((core: string) => core)
  // An empty value that stands for an absent one is read as `undefined` before anything
  // else sees it — outside `.default()`, which only applies to a value that is missing, and
  // around `.optional()`, without which a missing value is rejected. The default is stated
  // again outside: a parameter that is not sent at all never reaches the one inside.
  // A parameter named like something every object inherits is read the same way: what the
  // request object answers with when the parameter was not sent stands for an absent value.
  const absent = (chain: string) => {
    const absentReaders = [
      ...(options?.inheritedAbsent === true ? [WIRE_INHERITED] : []),
      ...(options?.emptyAbsent === true ? [WIRE_EMPTY] : []),
    ]
    if (absentReaders.length === 0) return chain
    const read = (inner: string) =>
      absentReaders.reduceRight((inside, reader) => `z.preprocess(${reader},${inside})`, inner)
    if (defaultValue !== undefined) {
      return `${read(chain)}.default(${formatLiteral(defaultValue, aroundChain)})`
    }
    const isRequired =
      parameter === undefined ? options?.isOptional !== true : parameter.required === true
    return read(`${chain}${isRequired ? '' : '.optional()'}`)
  }
  const z = absent(build(around(zod)))
  // Drop schema-level keys that header meta already emits (avoids duplicates
  // at the top of `.openapi({...})`). Parameters serialize under `param:{...}`
  // and don't need this.
  const headerDupKeys = new Set<string>(
    meta?.headers !== undefined
      ? Object.entries(meta.headers)
          .filter(([, v]) => v !== undefined)
          .map(([k]) => k)
      : [],
  )
  // A bigint has no place in a document: the schema derived from `z.int64()` is a string
  // of digits, which drops the bounds, and a bigint default cannot be serialised at all —
  // serving the document throws. What the source declares is a JSON integer, so its own
  // keywords are what the document states. A parameter states its schema already.
  const isBigintInteger =
    meta?.parameters === undefined &&
    typeList.includes('integer') &&
    (schema.format === 'int64' || schema.format === 'uint64' || schema.format === 'bigint') &&
    hasNoUserChain(schema)
  // The one type the schema has beside `null`, where it has one. A list of types is a
  // union, whose members each state what follows of themselves.
  const ownTypes = typeList.filter((type) => type !== 'null')
  const scalar = ownTypes.length === 1 ? ownTypes[0] : undefined
  // `z.int32()` and `z.uint32()` are numbers to the document, which reads `type: integer`
  // off `z.int()` alone (#751). Such an integer states its `type` as an int64 does, and
  // with it the rest of what its chain says: a stated `type` is all the document reads.
  const isInt32 =
    meta?.parameters === undefined &&
    scalar === 'integer' &&
    (schema.format === 'int32' || schema.format === 'uint32') &&
    hasNoUserChain(schema)
  const statesInteger = isBigintInteger || isInt32
  // `z.file()` (OpenAPI `format: binary`) is opaque to @hono/zod-openapi's
  // schema derivation: emitting it without an explicit `type`/`format` makes
  // `getOpenAPIDocument()` throw `UnknownZodTypeError`. `type`/`format` are
  // dropped as `zodExpressedProps` above, so re-surface them in `.openapi()`
  // for the binary-file case only (other formats are derived from the chain).
  const isFile = isBinaryFile(schema)
  // The text of the schema is encoded, of a media type, or described by a schema of its own.
  const hasContent =
    (schema.contentEncoding !== undefined && schema.contentEncoding !== null) ||
    (schema.contentMediaType !== undefined && schema.contentMediaType !== null) ||
    (schema.contentSchema !== undefined && schema.contentSchema !== null)
  // What the document does not read off the chain of a string, a number or an integer
  // (#751) is stated as the source has it. A parameter states its schema already, and an
  // integer of a format states all of itself (`integerMetaProps`). A string with content
  // keywords is the text they describe: its chain reads no format and checks no length.
  const statesKeywords =
    meta?.parameters === undefined &&
    (scalar === 'string' || scalar === 'number' || scalar === 'integer') &&
    !statesInteger &&
    !isFile &&
    !hasContent &&
    hasNoUserChain(schema)
  // What stands behind a pipe is not read at all: the checks of a format a transform is
  // read in front of (`z.string().toLowerCase().pipe(z.email().max(50))`), and those of a
  // number read from text first (`z.coerce.number().pipe(z.float32().min(1))`).
  const isPiped = statesKeywords && zod.includes('.pipe(')
  const patternLiteral =
    typeof schema.pattern === 'string' ? regexLiteral(schema.pattern) : undefined
  // The chain of a string carries the literal in `.regex()`: `string` is the one type
  // beside `null`, and no combinator stands beside it, where the pattern is checked on the
  // raw input and stated there. A literal without a flag ends in its closing `/`.
  const hasFlaggedRegex =
    patternLiteral !== undefined &&
    !patternLiteral.endsWith('/') &&
    zod.includes(`.regex(${patternLiteral}`) &&
    typeList.includes('string') &&
    typeList.every((type) => type === 'string' || type === 'null') &&
    (schema.allOf ?? schema.anyOf ?? schema.oneOf ?? undefined) === undefined
  // What the chain does not express and the Schema Object has: an unknown keyword stays
  // out of `.openapi()`, as does `$defs` (#377, #393).
  const baseArgs = Object.fromEntries([
    ...Object.entries(schema).filter(
      ([k, v]) =>
        isSchemaObjectKey(k) &&
        !(
          zodExpressedProps.has(k) ||
          (k === 'required' && typeof v === 'boolean') ||
          headerDupKeys.has(k)
        ),
    ),
    // A default that `.default()` could not take still belongs to the document, as does a
    // pattern that no JavaScript regex literal can stand for (#370) or that describes the
    // text of a file (#413). An int64 states its default below, once (#403).
    // A pattern `.regex()` carries with a flag is stated too (#749): from `.regex(/^.$/u)`
    // the document derives `^.$/u`, the source followed by `/` and the flags. Each branch
    // of a list of types states its own. So is a pattern behind a pipe (#751).
    ...(droppedDefault && !statesInteger ? [['default', schema.default] as const] : []),
    ...(statedDefault !== undefined && !statesInteger && !droppedDefault
      ? [['default', statedDefault] as const]
      : []),
    ...(typeof schema.pattern === 'string' &&
    (isFile || patternLiteral === undefined || hasFlaggedRegex || (isPiped && scalar === 'string'))
      ? [['pattern', schema.pattern] as const]
      : []),
    // `not` is checked in a refinement, or on the raw input beside a combinator (#469), and
    // the document derives nothing from either: it is stated as the source has it, every
    // reference written out, unless that copies too much (#510). Beside a `$ref` it is not
    // emitted, so it is not stated, and a parameter states its schema already.
    ...((schema.$ref === undefined || schema.$ref === null) &&
    meta?.parameters === undefined &&
    isRecord(schema.not)
      ? (writtenOut([schema.not], options?.schemas) ?? []).map(
          (not) => ['not', withoutEmitterExtensions(not)] as const,
        )
      : []),
  ])
  const args = pruneSchemaObject(baseArgs)
  // What a response header says about itself that is also schema metadata. `style`,
  // `explode` and `allowReserved` describe its serialisation and `content` its media type:
  // they belong to the Header Object in the document, not to `.openapi()`, which has no
  // such keys (#376). `param: {required: false}` stays: `.exactOptional()` fails the
  // `safeParse(undefined)` probe the document derives `required` from, so an optional
  // header has to say so itself.
  const headerMetaProps =
    meta?.headers !== undefined
      ? [
          meta.headers.description !== undefined &&
          meta.headers.description !== null &&
          meta.headers.description !== ''
            ? `description:${JSON.stringify(meta.headers.description)}`
            : undefined,
          meta.headers.deprecated === true
            ? `deprecated:${JSON.stringify(meta.headers.deprecated)}`
            : undefined,
          // `!== undefined` (not truthy): an example of `0`, `false` or `''` is an example.
          meta.headers.example !== undefined
            ? `example:${JSON.stringify(meta.headers.example)}`
            : undefined,
          // A Header Object's `examples` is a map of Example Objects; the schema's is a list
          // of values (#398).
          ...(() => {
            const list = examplesList(meta.headers.examples)
            return list === undefined ? [] : [`examples:${JSON.stringify(list)}`]
          })(),
        ].filter((v) => v !== undefined)
      : []
  const openapiSchema = isPresent(args) ? JSON.stringify(args) : undefined
  // Strip outer braces so the body embeds directly in `.openapi({...})`.
  const openapiSchemaBody =
    openapiSchema?.startsWith('{') === true && openapiSchema.endsWith('}')
      ? openapiSchema.slice(1, -1)
      : openapiSchema
  // What `.min()`, `.max()` and `.mime()` check is stated too, since the document derives
  // none of it from a `z.file()`: the size as `minLength` and `maxLength`, the MIME types as
  // an `anyOf` of `contentMediaType` members, the way `z.toJSONSchema()` writes a list of
  // them. `contentMediaType` and `contentEncoding` at the top would not type-check: the
  // argument of `.openapi()` has the keys the 3.0 and 3.1 Schema Objects share, and those two
  // are 3.1's alone (`contentEncoding: binary` says what `format: binary` says anyway).
  const fileMimes = isFile ? fileMimeTypes(schema) : undefined
  const fileMetaProps = isFile
    ? [
        isNullable ? 'type:["string","null"]' : 'type:"string"',
        'format:"binary"',
        ...(typeof schema.minLength === 'number' ? [`minLength:${schema.minLength}`] : []),
        ...(typeof schema.maxLength === 'number' ? [`maxLength:${schema.maxLength}`] : []),
        ...(fileMimes === undefined
          ? []
          : [
              `anyOf:${JSON.stringify(fileMimes.map((contentMediaType) => ({ contentMediaType })))}`,
            ]),
      ]
    : []
  // A `time` that may carry an offset is emitted as a string matched against a pattern,
  // which the document would describe as a pattern alone. What the source declares is a
  // `time`, so the format is stated beside it.
  const isOffsetTime =
    schema.format === 'time' &&
    schema['x-isoOffset'] !== false &&
    typeList.includes('string') &&
    !hasContent &&
    hasNoUserChain(schema)
  const timeMetaProps = isOffsetTime ? ['format:"time"'] : []
  // The keywords of the schema that are numbers, as the source has them. A bound written as
  // text is none: it is left out of the chain, and stays out of the document too (#419).
  const numbersOf = (
    keys: readonly (
      | 'minimum'
      | 'maximum'
      | 'exclusiveMinimum'
      | 'exclusiveMaximum'
      | 'multipleOf'
      | 'minLength'
      | 'maxLength'
    )[],
  ) =>
    keys.flatMap((key) => {
      const value = schema[key]
      return typeof value === 'number' || typeof value === 'boolean'
        ? [`${key}:${JSON.stringify(value)}`]
        : []
    })
  // The default the document reads off `.default()` or `.prefault()`, or is told where
  // neither could be written. An int64 states the one the source has (#403).
  const integerDefault = isBigintInteger || droppedDefault ? schema.default : documentedDefault
  const integerMetaProps = statesInteger
    ? [
        isNullable ? 'type:["integer","null"]' : 'type:"integer"',
        `format:${JSON.stringify(schema.format)}`,
        ...numbersOf(['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf']),
        ...(integerDefault === undefined ? [] : [`default:${JSON.stringify(integerDefault)}`]),
        ...(schema.enum === undefined || schema.enum === null
          ? []
          : [`enum:${JSON.stringify(schema.enum)}`]),
        // `const` is typed by what the schema hands out, a bigint, which no document can
        // hold. An enum of one member says the same, and is what the document reads off
        // the literal an int32 is emitted as.
        ...(schema.const === undefined || (schema.enum !== undefined && schema.enum !== null)
          ? []
          : [`enum:${JSON.stringify([schema.const])}`]),
      ]
    : []
  // The format, unless the document reads the same word off the chain: it reads it off
  // the call the chain begins with (`DERIVED_FORMATS`), so not off the `z.string()` in
  // front of a pipe. An offset `time` has stated its own above.
  const isDerivedFormat = DERIVED_FORMATS.some(
    ([call, format]) => format === schema.format && zod.startsWith(call),
  )
  const scalarMetaProps = statesKeywords
    ? [
        ...(typeof schema.format === 'string' && !isOffsetTime && !isDerivedFormat
          ? [`format:${JSON.stringify(schema.format)}`]
          : []),
        ...(isPiped && scalar === 'string' ? numbersOf(['minLength', 'maxLength']) : []),
        ...(isPiped && scalar !== 'string'
          ? numbersOf(['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'])
          : []),
        // `multipleOf`, which the document reads off no chain.
        ...(scalar === 'string' ? [] : numbersOf(['multipleOf'])),
      ]
    : []
  // `patternProperties` is checked in a refinement, which the document derives nothing
  // from: an object that has it reads as one taking any key, or none (#452). So the keyword
  // is stated, as the source has it. The argument of `.openapi()` has no such key (it is
  // not in the Schema Object of 3.0 or 3.1 as typed), and an object literal that names it
  // does not type-check; a spread is not checked for the keys it brings, and the document
  // is handed whatever the metadata holds. `additionalProperties` is stated beside it when
  // it is `false` or a schema, since the object is then loose for the refinements to see
  // the keys (#447, #454).
  const patternMetaProps = (() => {
    if (
      meta?.parameters !== undefined ||
      meta?.headers !== undefined ||
      schema.patternProperties === undefined ||
      schema.patternProperties === null
    ) {
      return []
    }
    const patterns = Object.keys(schema.patternProperties)
    if (patterns.length === 0) return []
    // The schemas of the patterns, then the one of `additionalProperties`: one statement,
    // which is not made when it copies too much out of the components (#510).
    const written = writtenOut(
      [
        ...Object.values(schema.patternProperties),
        ...(typeof schema.additionalProperties === 'object' ? [schema.additionalProperties] : []),
      ],
      options?.schemas,
    )
    if (written === undefined) return []
    return [
      `...{patternProperties:${JSON.stringify(
        Object.fromEntries(
          patterns.map((pattern, i) => [pattern, pruneSchemaObject(written[i], true)]),
        ),
      )}}`,
      ...(schema.additionalProperties === false ? ['additionalProperties:false'] : []),
      ...(typeof schema.additionalProperties === 'object'
        ? [
            `additionalProperties:${schemaLiteral(
              pruneSchemaObject(written[patterns.length], true),
            )}`,
          ]
        : []),
    ]
  })()
  // `.openapi()` on a wrapper — `.exactOptional()`, the `z.preprocess` that reads the wire —
  // hides the component inside it: the document then names the component in the
  // parameter's `$ref` and never defines it. On the component itself the metadata keeps
  // the definition in the document. Whatever else decorates the schema (`.nullable()`,
  // `.default()`, a refinement) would be written into that definition, so a decorated
  // reference keeps its metadata outside.
  const isDecorated =
    isNullable ||
    schema.default !== undefined ||
    schema['x-prefault'] !== undefined ||
    schema['x-catch'] !== undefined ||
    schema['x-readonly'] === true ||
    (schema['x-refine'] !== undefined && schema['x-refine'] !== null) ||
    (schema['x-superRefine'] !== undefined && schema['x-superRefine'] !== null) ||
    (schema['x-brand'] !== undefined && schema['x-brand'] !== null) ||
    (schema['x-preprocess'] !== undefined && schema['x-preprocess'] !== null) ||
    (schema['x-transform'] !== undefined && schema['x-transform'] !== null) ||
    (schema['x-pipe'] !== undefined && schema['x-pipe'] !== null) ||
    (schema['x-codec'] !== undefined && schema['x-codec'] !== null)
  if (options?.component === true && parameter !== undefined && !isDecorated) {
    const inside = absent(
      build(around(`${zod}.openapi({param:${makeSerializedParam(parameter)}})`)),
    )
    return parameter.required === true ? inside : `${inside}.exactOptional()`
  }
  // A schema with a catch states the whole of itself (see `catchDocument`): the document
  // reads nothing off a `ZodCatch`, so what the chain would have said is said here, as the
  // source has it. A bigint's `const` is an enum of one member (see `integerMetaProps`).
  const catchMetaProps = (() => {
    if (catchDocument === undefined) return undefined
    const stated = Object.fromEntries(
      Object.entries(catchDocument).flatMap(([key, value]): [string, unknown][] => {
        if (headerDupKeys.has(key)) return []
        if (isBigintInteger && key === 'const') {
          return 'enum' in catchDocument ? [] : [['enum', [value]]]
        }
        return [[key, value]]
      }),
    )
    return schemaLiteral(pruneSchemaObject(stated, true)).slice(1, -1)
  })()
  const result = [
    parameter !== undefined ? `param:${makeSerializedParam(parameter)}` : undefined,
    ...headerMetaProps,
    meta?.headers !== undefined && meta.headers.required !== true
      ? 'param:{required:false}'
      : undefined,
    ...(catchMetaProps === undefined
      ? [
          ...fileMetaProps,
          ...timeMetaProps,
          ...integerMetaProps,
          ...scalarMetaProps,
          ...patternMetaProps,
          openapiSchemaBody !== undefined &&
          openapiSchemaBody !== '' &&
          openapiSchemaBody.length > 0
            ? openapiSchemaBody
            : undefined,
        ]
      : [catchMetaProps]),
  ].filter((v) => v !== undefined)
  // https://github.com/OAI/OpenAPI-Specification/issues/2385
  if (meta?.parameters !== undefined || meta?.headers !== undefined) {
    if (meta.parameters?.required === true || meta.headers?.required === true) {
      return result.length === 0 ? z : `${z}.openapi({${result.join(',')}})`
    }
    return result.length === 0
      ? `${z}.exactOptional()`
      : `${z}.exactOptional().openapi({${result.join(',')}})`
  }
  if (options?.isOptional === true) {
    return result.length === 0
      ? `${z}.exactOptional()`
      : `${z}.exactOptional().openapi({${result.join(',')}})`
  }
  return result.length === 0 ? z : `${z}.openapi({${result.join(',')}})`
}
