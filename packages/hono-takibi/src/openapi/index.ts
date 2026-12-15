import path from 'node:path'

/**
 * Uses `bundle()` to resolve external $refs while preserving internal ones.
 * This enables variable references (e.g., `UserSchema`) instead of duplicated inline schemas,
 * supports circular references via `z.lazy()`, and allows dependency-aware topological sorting.
 *
 * @see https://apitools.dev/swagger-parser/docs/
 */
import SwaggerParser from '@apidevtools/swagger-parser'
import { Data, Effect } from 'effect'

class OpenAPIError extends Data.TaggedError('OpenAPIError')<{
  readonly message: string
}> {}

/**
 * Reads the document, and returns it as it was read: what `SwaggerParser.bundle()` gives for
 * a yaml or json document, what the TypeSpec emitter gives for a `.tsp` one. Nothing is
 * resolved, declared or written out here afterwards; `custom/openapi-as-read` and the import
 * rule of this directory keep it so. A generator that needs the document in another shape
 * reads it that way itself.
 */
export function parseOpenAPI(
  input:
    | `${string}.yaml`
    | `${string}.yml`
    | `${string}.json`
    | `${string}.tsp`
    | `http://${string}`
    | `https://${string}`,
) {
  return Effect.tryPromise({
    try: async () => {
      if (!input.endsWith('.tsp')) {
        return (await SwaggerParser.bundle(input)) as OpenAPI
      }
      // The TypeSpec compiler and emitter are loaded only for a `.tsp` document: together
      // they take longer to import than the whole generation of a yaml or json one.
      const [{ compile, NodeHost }, { getOpenAPI3 }] = await Promise.all([
        import('@typespec/compiler'),
        import('@typespec/openapi3'),
      ])
      const program = await compile(NodeHost, path.resolve(input), { noEmit: true })
      if (program.diagnostics.length > 0) {
        throw new Error(
          `TypeSpec compile failed:\n${program.diagnostics.map((diagnostic) => diagnostic.message).join('\n')}`,
        )
      }
      const [record] = await getOpenAPI3(program)
      const document =
        record === undefined
          ? undefined
          : 'document' in record
            ? record.document
            : record.versions[0]?.document
      if (document === undefined) throw new Error(`TypeSpec emitted no OpenAPI document: ${input}`)
      return document as OpenAPI
    },
    catch: (error) => {
      if (!(error instanceof Error)) return new OpenAPIError({ message: String(error) })
      const code = 'ioErrorCode' in error ? error.ioErrorCode : undefined
      const missingReason = !error.message.trim() || error.message.trimEnd().endsWith(':')
      return new OpenAPIError({
        message:
          missingReason && typeof code === 'string' && code
            ? `${error.message}${code}`
            : error.message,
      })
    },
  })
}

export type OpenAPI = {
  readonly openapi?: string | null
  readonly $self?: string | null
  readonly info?: {
    readonly title?: string | null
    readonly summary?: string | null
    readonly description?: string | null
    readonly termsOfService?: string | null
    readonly contact?: {
      readonly name?: string | null
      readonly url?: string | null
      readonly email?: string | null
    } | null
    readonly license?: {
      readonly name?: string | null
      readonly identifier?: string | null
      readonly url?: string | null
    } | null
    readonly version?: string | null
  } | null
  readonly jsonSchemaDialect?: string | null
  readonly servers?: readonly Server[] | null
  readonly paths: PathItem
  readonly webhooks?: {
    readonly [k: string]: PathItem
  } | null
  readonly components?: Components | null
  readonly security?: readonly { readonly [k: string]: readonly string[] }[] | null
  readonly tags?:
    | {
        readonly name: string
        readonly summary?: string | null
        readonly description?: string | null
        readonly externalDocs?: ExternalDocs | null
        readonly parent?: string | null
        readonly kind?: string | null
      }[]
    | null
  readonly externalDocs?: ExternalDocs | null
}

export type Components = {
  readonly schemas?: {
    readonly [k: string]: Schema
  } | null
  readonly responses?: {
    readonly [k: string]: Responses
  } | null
  readonly parameters?: {
    readonly [k: string]: Parameter
  } | null
  readonly examples?: {
    readonly [k: string]:
      | {
          readonly summary?: string | null
          readonly description?: string | null
          readonly dataValue?: unknown
          readonly serializedValue?: string | null
          readonly externalValue?: string | null
          readonly value?: unknown
        }
      | Reference
  } | null
  readonly requestBodies?: {
    readonly [k: string]: RequestBody
  } | null
  readonly headers?: {
    readonly [k: string]: Header | Reference
  } | null
  readonly securitySchemes?: {
    readonly [k: string]:
      | {
          readonly type?: string | null
          readonly description?: string | null
          readonly name?: string | null
          readonly in?: string | null
          readonly scheme?: string | null
          readonly bearerFormat?: string | null
          readonly flows?: OAuthFlow | null
          readonly password?: OAuthFlow | null
          readonly clientCredentials?: OAuthFlow | null
          readonly authorizationCode?: OAuthFlow | null
          readonly deviceAuthorization?: OAuthFlow | null
          readonly openIdConnectUrl?: string | null
          readonly oauth2MetadataUrl?: string | null
          readonly deprecated?: boolean | null
        }
      | Reference
  } | null
  readonly links?: {
    readonly [k: string]: Link | Reference
  } | null
  readonly callbacks?: {
    readonly [k: string]: Callbacks | Reference
  } | null
  readonly pathItems?: {
    readonly [k: string]: PathItem
  } | null
  readonly mediaTypes?: {
    readonly [k: string]: Media | Reference
  } | null
}

type OAuthFlowDetail = {
  readonly authorizationUrl?: string | null
  readonly deviceAuthorizationUrl?: string | null
  readonly tokenUrl?: string | null
  readonly refreshUrl?: string | null
  readonly scopes: {
    readonly [k: string]: string
  }
}

type OAuthFlow = {
  readonly implicit?: OAuthFlowDetail | null
  readonly password?: OAuthFlowDetail | null
  readonly clientCredentials?: OAuthFlowDetail | null
  readonly authorizationCode?: OAuthFlowDetail | null
  readonly deviceAuthorization?: OAuthFlowDetail | null
}

export type OpenAPIPaths = {
  readonly [k: string]: PathItem
}

export type Type =
  | 'string'
  | 'number'
  | 'integer'
  | 'date'
  | 'boolean'
  | 'array'
  | 'object'
  | 'null'

export type Format = FormatString | FormatNumber

type FormatString =
  | 'email'
  | 'uuid'
  | 'uuidv4'
  | 'uuidv6'
  | 'uuidv7'
  | 'url' /* Zod-aligned canonical name */
  | 'uri' /* OpenAPI/JSON Schema standard, kept for backward compatibility */
  | 'httpUrl'
  | 'hostname'
  | 'hex'
  | 'jwt'
  | 'emoji'
  | 'base64'
  | 'base64url'
  | 'nanoid'
  | 'cuid'
  | 'cuid2'
  | 'ulid'
  | 'ipv4'
  | 'ipv6'
  | 'cidrv4'
  | 'cidrv6'
  | 'date' /* ISO date format (YYYY-MM-DD) */
  | 'time' /* ISO time format (HH:mm:ss[.SSSSSS]) */
  | 'date-time' /* ISO 8601; by default only `Z` timezone allowed */
  | 'duration' /* ISO 8601 duration */
  | 'binary'
  | 'byte' /* base64-encoded octets (OpenAPI 3.0 Data Types) */
  | 'password' /* UI hint to obscure input (OpenAPI 3.0 Data Types) */
  | 'mac' /* MAC address */
  | 'hash' /* hash digest — requires x-hashAlg */
  | 'e164' /* E.164 phone */
  | 'guid' /* UUID-like without strict RFC check */
  | 'creditCard' /* Luhn-valid card number, digits with optional spaces or dashes */
  | 'iban' /* IBAN with a valid ISO 7064 MOD 97-10 checksum */
  | 'currencyCode' /* ISO 4217 currency code */
  | 'ksuid' /* K-Sortable Unique Identifier */
  | 'xid' /* globally unique, sortable 20-character id */
  /* transforms */
  | 'toLowerCase' /* toLowerCase */
  | 'toUpperCase' /* toUpperCase */
  | 'trim' /* trim whitespace */
  | 'slugify' /* URL slug: lowercase, hyphen separated */

type FormatNumber =
  | 'int32'
  | 'uint32'
  | 'int64'
  | 'uint64'
  | 'bigint'
  | 'float'
  | 'float32'
  | 'float64'
  | 'double'
  | 'password'

type Ref =
  | `#/components/schemas/${string}`
  | `#/components/responses/${string}`
  | `#/components/parameters/${string}`
  | `#/components/examples/${string}`
  | `#/components/requestBodies/${string}`
  | `#/components/headers/${string}`
  | `#/components/securitySchemes/${string}`
  | `#/components/links/${string}`
  | `#/components/callbacks/${string}`
  | `#/components/pathItems/${string}`
  | `#/components/mediaTypes/${string}`

type Server = {
  readonly url: string
  readonly description?: string | null
  readonly name?: string | null
  readonly variables?: {
    readonly [k: string]: {
      readonly enum?: readonly string[] | null
      readonly default?: string | null
      readonly description?: string | null
    }
  } | null
}

export type Header = {
  readonly description?: string | null
  readonly required?: boolean | null
  readonly deprecated?: boolean | null
  readonly example?: unknown
  readonly examples?: {
    readonly [k: string]:
      | {
          readonly summary?: string | null
          readonly description?: string | null
          readonly defaultValue?: unknown
          readonly serializedValue?: string | null
          readonly externalValue?: string | null
          readonly value?: unknown
        }
      | Reference
  } | null
  style?: string | null
  explode?: boolean | null
  allowReserved?: boolean | null
  schema?: Schema | null
  content?: Content | null
}

export type Link = {
  readonly operationRef?: string | null
  readonly operationId?: string | null
  readonly parameters?: {
    readonly [k: string]: unknown
  } | null
  readonly requestBody?: unknown
  readonly description?: string | null
  readonly server?: Server | null
}

export type Reference = {
  readonly $ref?: Ref | null
  readonly summary?: string | null
  readonly description?: string | null
}

export type Encoding = {
  readonly contentType?: string | null
  readonly headers?: {
    readonly [k: string]: Header | Reference
  } | null
  readonly encoding?: {
    readonly [k: string]: Encoding
  } | null
  readonly prefixEncoding?: Encoding | null
  readonly itemEncoding?: Encoding | null
}

export type Content = {
  readonly [k: string]: Media
}

export type PathItem = {
  readonly $ref?: Ref | null
  readonly summary?: string | null
  readonly description?: string | null
  readonly get?: Operation | null
  readonly put?: Operation | null
  readonly post?: Operation | null
  readonly delete?: Operation | null
  readonly options?: Operation | null
  readonly head?: Operation | null
  readonly patch?: Operation | null
  readonly trace?: Operation | null
  readonly query?: Operation | null
  readonly additionalOperations?: {
    readonly [k: string]: Operation
  } | null
  readonly servers?: readonly Server[] | null
  readonly parameters?: readonly (Parameter | Reference)[] | null
}

export type Operation = {
  readonly tags?: readonly string[] | null
  readonly summary?: string | null
  readonly description?: string | null
  readonly externalDocs?: {
    readonly description?: string | null
    readonly url: string
  } | null
  readonly operationId?: string | null
  readonly parameters?: readonly (Parameter | Reference)[] | null
  readonly requestBody?: RequestBody | Reference | null
  // Optional since OpenAPI 3.1: an operation may describe a request alone.
  readonly responses?: {
    readonly [k: string]: Responses
  } | null
  readonly callbacks?: {
    readonly [k: string]: Callbacks | Reference
  } | null
  readonly deprecated?: boolean | null
  readonly security?: readonly { readonly [scheme: string]: readonly string[] }[] | null
  readonly servers?:
    | readonly {
        readonly url: string
        readonly description?: string | null
        readonly variables?: {
          readonly [k: string]: {
            readonly enum?: readonly string[] | null
            readonly default?: string | null
            readonly description?: string | null
          }
        } | null
      }[]
    | null
  readonly 'x-pagination'?: boolean | null
}

export type Responses = {
  readonly $ref?: Ref | null
  readonly summary?: string | null
  readonly description?: string | null
  readonly content?: Content | null
  readonly headers?: {
    readonly [k: string]: Header | Reference
  } | null
  readonly links?: {
    readonly [k: string]: Link | Reference
  } | null
}

type Discriminator = {
  readonly propertyName?: string | null
  readonly mapping?: {
    readonly [k: string]: string
  } | null
  readonly defaultMapping?: string | null
}

type ExternalDocs = {
  readonly url: string
  readonly description?: string | null
}

export type Schema = {
  readonly discriminator?: Discriminator | null
  readonly xml?: {
    readonly nodeType?: string | null
    readonly name?: string | null
    readonly namespace?: string | null
    readonly prefix?: string | null
    readonly attribute?: boolean | null
    readonly wrapped?: boolean | null
  } | null
  readonly externalDocs?: ExternalDocs | null
  readonly example?: unknown
  /** An array of values in OpenAPI 3.1 / JSON Schema 2020-12; the keyed map is the 3.0 shape. */
  readonly examples?:
    | readonly unknown[]
    | {
        readonly [k: string]:
          | {
              readonly summary?: string | null
              readonly description?: string | null
              readonly defaultValue?: unknown
              readonly serializedValue?: string | null
              readonly externalValue?: string | null
              readonly value?: unknown
            }
          | Reference
      }
    | null
  readonly title?: string | null
  readonly name?: string | null
  readonly description?: string | null
  readonly type?: Type | [Type, ...Type[]] | null
  readonly format?: Format | null
  readonly pattern?: string | null
  readonly minLength?: number | null
  readonly maxLength?: number | null
  readonly minimum?: number | null
  readonly maximum?: number | null
  readonly exclusiveMinimum?: number | boolean | null
  readonly exclusiveMaximum?: number | boolean | null
  readonly multipleOf?: number | null
  readonly minItems?: number | null
  readonly maxItems?: number | null
  readonly uniqueItems?: boolean | null
  readonly minProperties?: number | null
  readonly maxProperties?: number | null
  readonly default?: unknown
  readonly properties?: {
    readonly [k: string]: Schema
  } | null
  readonly required?: readonly string[] | null
  /**
   * JSON Schema 2020-12 §10.3.1.2: `items` may be a schema, a tuple of schemas
   * (Draft-04 compat), or a boolean schema (`true` = any item allowed,
   * `false` = no trailing items / length cap). Boolean form is exercised when
   * paired with `prefixItems` to enforce a strict tuple shape.
   */
  readonly items?: Schema | readonly Schema[] | boolean | null
  /** JSON Schema 2020-12: Tuple validation */
  readonly prefixItems?: readonly Schema[] | null
  readonly enum?:
    | readonly (string | number | boolean | null | readonly (string | number | boolean | null)[])[]
    | null
  readonly nullable?: boolean | null
  readonly readOnly?: boolean | null
  readonly writeOnly?: boolean | null
  readonly deprecated?: boolean | null
  readonly additionalProperties?: Schema | boolean | null
  readonly $ref?: Ref | null
  readonly oneOf?: readonly Schema[] | null
  readonly allOf?: readonly Schema[] | null
  readonly anyOf?: readonly Schema[] | null
  readonly not?: Schema | null
  readonly const?: unknown
  readonly patternProperties?: {
    readonly [k: string]: Schema
  } | null
  readonly propertyNames?: Schema | null
  readonly dependentRequired?: {
    readonly [k: string]: readonly string[]
  } | null
  // Vendor extensions for custom validation messages (OpenAPI Generator compatible).
  // Per-slot precedence: x-<keyword>-message > x-error-message > Zod default.
  // See `helper/zod.ts#messageFor` for the resolution chain.
  readonly 'x-error-message'?: string | null
  readonly 'x-length-message'?: string | null
  readonly 'x-pattern-message'?: string | null // string `pattern` only
  readonly 'x-minimum-message'?: string | null // numeric `minimum` (inclusive) only
  readonly 'x-maximum-message'?: string | null // numeric `maximum` (inclusive) only
  readonly 'x-exclusiveMinimum-message'?: string | null // numeric `exclusiveMinimum` (>)
  readonly 'x-exclusiveMaximum-message'?: string | null // numeric `exclusiveMaximum` (<)
  readonly 'x-multipleOf-message'?: string | null
  readonly 'x-dependentRequired-message'?: string | null
  /**
   * Overrides the validation message for `dependentSchemas` violations
   * (JSON Schema 2020-12 §10.2.2.4). The inner sub-schema's `code` / `path`
   * / `expected` are preserved; only `message` is replaced. Falls back to
   * `x-error-message`.
   */
  readonly 'x-dependentSchemas-message'?: string | null
  readonly 'x-propertyNames-message'?: string | null
  readonly 'x-allOf-message'?: string | null
  readonly 'x-anyOf-message'?: string | null
  readonly 'x-oneOf-message'?: string | null
  readonly 'x-not-message'?: string | null
  /**
   * Semantic alias for the implication pattern (`A → B`) encoded as
   * `anyOf:[{not:A},{required:B}]`. Takes precedence over `x-anyOf-message`
   * in the anyOf code path, then falls back to `x-error-message`. Acts as a
   * documentation aid — explicitly marking the schema author's intent — and
   * is silently ignored on schemas without `anyOf`.
   */
  readonly 'x-implication-message'?: string | null
  readonly 'x-required-message'?: string | null
  readonly 'x-additionalProperties-message'?: string | null
  readonly 'x-uniqueItems-message'?: string | null
  readonly 'x-const-message'?: string | null
  readonly 'x-enum-message'?: string | null
  readonly 'x-minLength-message'?: string | null // string minLength
  readonly 'x-maxLength-message'?: string | null // string maxLength
  readonly 'x-contentMediaType-message'?: string | null // file mime
  readonly 'x-minItems-message'?: string | null // array minItems
  readonly 'x-maxItems-message'?: string | null // array maxItems
  readonly 'x-minProperties-message'?: string | null // object minProperties
  readonly 'x-maxProperties-message'?: string | null // object maxProperties
  readonly 'x-patternProperties-message'?: string | null // object patternProperties
  readonly 'x-contains-message'?: string | null // array contains (type-match presence)
  readonly 'x-minContains-message'?: string | null // array minContains (count lower bound)
  readonly 'x-maxContains-message'?: string | null // array maxContains (count upper bound)
  // Slot absent → `ctx.addIssue` omits `message` → Zod's built-in default
  // ('Invalid input') is used, picking up future locale config automatically.
  readonly 'x-properties-message'?: string | null // failed per-property validation in a typeless object
  readonly 'x-prefixItems-message'?: string | null // failed tuple position validation
  readonly 'x-items-message'?: string | null // failed trailing items validation (incl. `items: false`)
  readonly 'x-unevaluatedProperties-message'?: string | null // unevaluatedProperties violation
  readonly 'x-unevaluatedItems-message'?: string | null // unevaluatedItems violation
  readonly 'x-if-message'?: string | null // failed `then`/`else` branch under `if` (shared fallback)
  readonly 'x-then-message'?: string | null // failed `then` branch (overrides x-if-message for then)
  readonly 'x-else-message'?: string | null // failed `else` branch (overrides x-if-message for else)
  readonly $comment?: string | null
  readonly contains?: Schema | null
  readonly minContains?: number | null
  readonly maxContains?: number | null
  readonly contentEncoding?:
    | 'base64'
    | 'base64url'
    | 'binary'
    | '7bit'
    | '8bit'
    | 'quoted-printable'
    | null
  readonly contentMediaType?: string | null
  readonly contentSchema?: Schema | null
  readonly dependentSchemas?: { readonly [k: string]: Schema } | null
  readonly if?: Schema | boolean | null
  readonly then?: Schema | boolean | null
  readonly else?: Schema | boolean | null
  readonly unevaluatedProperties?: boolean | Schema | null
  readonly unevaluatedItems?: boolean | Schema | null
  // JSON Schema 2020-12 Core meta keywords (pass-through to .openapi())
  // These have no validation effect — they're documentation/identification only.
  readonly $schema?: string | null
  readonly $id?: string | null
  readonly $anchor?: string | null
  readonly $dynamicAnchor?: string | null
  readonly $dynamicRef?: string | null
  readonly $vocabulary?: { readonly [k: string]: boolean } | null
  readonly $defs?: { readonly [k: string]: Schema } | null
  readonly 'x-brand'?: string | null
  readonly 'x-trim'?: boolean | null
  readonly 'x-toLowerCase'?: boolean | null
  readonly 'x-toUpperCase'?: boolean | null
  readonly 'x-lowercase'?: boolean | null
  readonly 'x-uppercase'?: boolean | null
  readonly 'x-normalize'?: 'NFC' | 'NFD' | 'NFKC' | 'NFKD' | null
  readonly 'x-coerce'?: boolean | null
  /**
   * Opt into `z.stringbool()` for boolean schemas. Use `true` for the default
   * truthy/falsy lists, or pass an object to customize. Beside it, `x-coerce`
   * has nothing left to read: `z.stringbool()` is what the schema emits.
   * @see https://zod.dev/api?id=stringbool
   */
  readonly 'x-stringbool'?:
    | true
    | {
        readonly truthy?: readonly string[] | null
        readonly falsy?: readonly string[] | null
        readonly case?: 'sensitive' | 'insensitive' | null
      }
    | null
  readonly 'x-emailPattern'?: 'html5' | 'rfc5322' | 'unicode' | null
  readonly 'x-emailRegex'?: string | null
  readonly 'x-uuidVersion'?: 'v1' | 'v2' | 'v3' | 'v4' | 'v5' | 'v6' | 'v7' | 'v8' | null
  readonly 'x-urlHostname'?: string | null
  readonly 'x-urlProtocol'?: string | null
  readonly 'x-urlNormalize'?: boolean | null
  readonly 'x-isoPrecision'?: number | null
  readonly 'x-isoOffset'?: boolean | null
  readonly 'x-isoLocal'?: boolean | null
  readonly 'x-macDelimiter'?: string | null
  readonly 'x-jwtAlg'?: string | null
  readonly 'x-hashAlg'?: 'sha1' | 'sha256' | 'sha384' | 'sha512' | 'md5' | null
  readonly 'x-hashEnc'?: 'hex' | 'base64' | 'base64url' | null
  readonly 'x-catch'?: unknown
  readonly 'x-prefault'?: unknown
  readonly 'x-readonly'?: boolean | null
  readonly 'x-includes'?: string | null
  readonly 'x-startsWith'?: string | null
  readonly 'x-endsWith'?: string | null
  // Custom validation. Complete `.refine(...)` / `.superRefine(...)` chain
  // fragment string appended to the schema verbatim. Multiple checks are
  // written as a chain: `.refine(...).refine(...)`. Paste Zod docs examples
  // directly.
  readonly 'x-refine'?: string | null
  readonly 'x-superRefine'?: string | null
  /**
   * Bidirectional codec. The value is a complete `z.codec(...)` expression
   * string and replaces the base schema verbatim. Authors can paste the Zod
   * docs example directly: `z.codec(z.iso.datetime(), z.date(), {...})`.
   *
   * Applied to any schema type. The author is responsible for ensuring the
   * codec's input side matches the surrounding wire shape; the generator does
   * not introspect the expression. Precedence among replacing extensions
   * (outermost wins): `x-preprocess` > `x-transform` > `x-pipe` > `x-codec`.
   * On `type: 'string'` with `format: ^sha\\d+$` or `x-coerce: true`, the
   * string emitter consumes the codec first — those exclusions are intentional.
   *
   * @see https://zod.dev/codecs
   */
  readonly 'x-codec'?: string | null
  // Pre-validation normalization. The value is a complete `z.preprocess(...)`
  // expression string and replaces the base schema verbatim (same convention
  // as x-codec). Paste Zod docs example directly.
  readonly 'x-preprocess'?: string | null
  // Post-validation transform. The value is a complete Zod expression string
  // (e.g. `z.string().transform((val) => ...)`) and replaces the base schema
  // verbatim (same convention as x-codec).
  readonly 'x-transform'?: string | null
  // Schema-level pipe. The value is a complete Zod expression string (e.g.
  // `z.string().pipe(z.number())`) and replaces the base schema verbatim
  // (same convention as x-codec).
  readonly 'x-pipe'?: string | null
}

export type Parameter = {
  readonly $ref?: Ref | null
  readonly name: string
  readonly in: 'path' | 'query' | 'header' | 'cookie'
  readonly description?: string | null
  readonly required?: boolean | null
  readonly deprecated?: boolean | null
  readonly allowEmptyValue?: boolean | null
  readonly style?: string | null
  readonly explode?: boolean | null
  readonly allowReserved?: boolean | null
  readonly schema?: Schema | null
  readonly content?: Content | null
  readonly example?: unknown
  readonly examples?: {
    readonly [k: string]:
      | {
          readonly summary?: string | null
          readonly description?: string | null
          readonly defaultValue?: unknown
          readonly serializedValue?: string | null
          readonly externalValue?: string | null
          readonly value?: unknown
        }
      | Reference
  } | null
}

export type RequestBody = {
  readonly description?: string | null
  readonly content?: {
    readonly [k: string]: Media | Reference
  } | null
  readonly required?: boolean | null
}

export type Media = {
  readonly schema: Schema
  readonly itemSchema?: Schema | null
  readonly example?: unknown
  readonly examples?: {
    readonly [k: string]:
      | {
          readonly summary?: string | null
          readonly description?: string | null
          readonly defaultValue?: unknown
          readonly serializedValue?: string | null
          readonly externalValue?: string | null
          readonly value?: unknown
        }
      | Reference
  } | null
  readonly encoding?: {
    readonly [k: string]: Encoding
  } | null
  readonly prefixEncoding?: Encoding | null
  readonly itemEncoding?: Encoding | null
}

export type Callbacks = {
  readonly [k: string]: PathItem
}
