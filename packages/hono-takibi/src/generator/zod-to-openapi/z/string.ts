import { OCTET_STREAM_MEDIA_TYPE } from '../../../constants/index.js'
import { fileMimeTypes, isBinaryFile, isOffsetTime } from '../../../guard/index.js'
import { baseError, error, issueMessage } from '../../../helper/message.js'
import { regexLiteral } from '../../../helper/regex.js'
import type { Schema } from '../../../openapi/index.js'
import { escapeRegexLiteral } from '../../../utils/index.js'
// oxlint-disable-next-line import/no-cycle -- the schema emitter and its per-type emitters recurse into each other
import { zodToOpenAPI } from '../index.js'

export function string(
  schema: Schema,
  options?: {
    coerce?: boolean
    readonly?: boolean
    isOptional?: boolean
  },
) {
  const errorMessage = schema['x-error-message']
  const requiredMessage = schema['x-required-message']
  const coerce = schema['x-coerce'] === true
  // coerce converts undefined → "undefined" (string) or Invalid Date — success
  // or non-undefined failure, so issue.input === undefined is unreachable.
  const baseErrorArg = baseError(errorMessage, coerce ? undefined : requiredMessage)

  // Hash: z.hash(algo, { enc }) — algo is a required positional arg. The hash
  // branch merges x-error-message into its options object below; the format-specific slot
  // is reserved for the standard validation-format constructors (email/uuid/url/...).
  const hashBase = (() => {
    if (schema.format !== 'hash') return undefined
    const algo = schema['x-hashAlg']
    if (!algo) return baseErrorArg ? `z.string(${baseErrorArg})` : 'z.string()'
    const enc = schema['x-hashEnc']
    const opts = [
      enc ? `enc:${JSON.stringify(enc)}` : undefined,
      // `error(...)` returns `{error:...}`; strip the braces to merge it into the options object
      errorMessage !== undefined && errorMessage !== null && errorMessage !== ''
        ? error(errorMessage).slice(1, -1)
        : undefined,
    ].filter((v) => v !== undefined)
    const optsStr = opts.length > 0 ? `,{${opts.join(',')}}` : ''
    return `z.hash(${JSON.stringify(algo)}${optsStr})`
  })()

  // x-codec: bidirectional codec between an input string schema and a runtime
  // value. The user-supplied string (complete `z.codec(...)` expression)
  // replaces the base schema verbatim.
  const codec = schema['x-codec']
  if (
    codec !== undefined &&
    codec !== null &&
    !coerce &&
    (hashBase === undefined || hashBase === '')
  ) {
    return codec
  }

  // Decodes the encoded payload, optionally JSON-parses it, then validates
  // against contentSchema. Generates: z.<base>().transform((s) => decoded).pipe(z.<contentSchema>())
  // A file's `contentEncoding: binary` and `contentMediaType` describe the file, not text
  // to decode: `z.file()` takes them as `.mime()` below.
  const enc = schema.contentEncoding
  const mediaType = schema.contentMediaType
  const contentSchema = schema.contentSchema
  if (
    ((enc !== undefined && enc !== null) ||
      (mediaType !== undefined && mediaType !== null) ||
      (contentSchema !== undefined && contentSchema !== null)) &&
    (hashBase === undefined || hashBase === '') &&
    !isBinaryFile(schema)
  ) {
    const baseStr = (() => {
      if (enc === 'base64') return 'z.base64()'
      if (enc === 'base64url') return 'z.base64url()'
      // Other encodings (binary, 7bit, 8bit, quoted-printable) fall back to
      // a plain string with no decode step.
      return 'z.string()'
    })()
    // MIME-family classification. Binary families MUST stay as raw bytes
    // (UTF-8 stringification corrupts non-text payloads — e.g. PNG magic
    // 0x89 expands to 0xC2 0x89). JSON families round-trip through
    // JSON.parse with a guarded try/catch so syntax errors surface as
    // Zod issues instead of uncaught exceptions.
    const mt =
      mediaType !== undefined && mediaType !== null && mediaType !== ''
        ? mediaType.toLowerCase()
        : ''
    const isBinary = /^(image|audio|video)\//u.test(mt) || mt === OCTET_STREAM_MEDIA_TYPE
    const isJson = mt.length > 0 && mt.includes('json')
    const isEncoded = enc === 'base64' || enc === 'base64url'
    // JSON Schema 2020-12 §8.5: `contentSchema` is ignored without `contentMediaType`, and the
    // bytes of a binary media type are not a JSON instance a schema can describe either.
    const validates =
      contentSchema !== undefined && contentSchema !== null && mt.length > 0 && !isBinary
    // JSON MIME: try/catch + ctx.addIssue so SyntaxError becomes a Zod
    // issue rather than an uncaught throw at safeParse time.
    const jsonParseStep = (textExpr: string) => {
      const issueExpr =
        errorMessage !== undefined && errorMessage !== null && errorMessage !== ''
          ? `{code:"custom",message:${issueMessage(errorMessage, '{code:"custom",path:[],input:val}')},params:{cause:err instanceof Error?err.message:String(err)}}`
          : '{code:"custom",params:{cause:err instanceof Error?err.message:String(err)}}'
      return `.transform((val,ctx)=>{try{return JSON.parse(${textExpr})}catch(err){ctx.addIssue(${issueExpr});return z.NEVER}})`
    }
    const decodeStep = (() => {
      // An unencoded JSON string is parsed only when a `contentSchema` validates the result:
      // `.pipe()` needs the value the schema describes, not the text (`z.string().pipe(z.object())`
      // does not type-check). Without one the string stays a string.
      if (!isEncoded) return isJson && validates ? jsonParseStep('val') : ''
      // Decode with a bare `atob`, exactly as Zod does internally
      // (core/util.js base64ToUint8Array) — Zod 4 already requires it, so no
      // Buffer fallback is needed. `atob` rejects the base64url alphabet
      // (`-` / `_` → InvalidCharacterError) but accepts unpadded input, so
      // base64url only needs the alphabet swapped back.
      const b64Expr = enc === 'base64url' ? 'val.replace(/-/g,"+").replace(/_/g,"/")' : 'val'
      const bytesExpr = `Uint8Array.from(atob(${b64Expr}),(char)=>char.charCodeAt(0))`
      // `atob` returns a latin1 binary string, NOT UTF-8 text — multibyte
      // payloads (e.g. "あ") would be mangled. Go through the bytes and
      // TextDecoder for the text / JSON families.
      const textExpr = `new TextDecoder().decode(${bytesExpr})`
      // Binary MIME types decode base64 directly to Uint8Array — UTF-8
      // decoding would corrupt the bytes.
      if (isBinary) return `.transform((val)=>${bytesExpr})`
      if (isJson) return jsonParseStep(textExpr)
      // Text / unspecified MIME → UTF-8 string.
      return `.transform((val)=>${textExpr})`
    })()
    // contentSchema may be a $ref or inline schema; both branches recurse
    // through zodToOpenAPI which already handles refs via makeRef. Propagate
    // `options` so nested array/object receives `.readonly()` when requested.
    const validateStep = validates
      ? `.pipe(${zodToOpenAPI(contentSchema, undefined, options)})`
      : ''
    return `${baseStr}${decodeStep}${validateStep}`
  }

  const formatString: { readonly [k: string]: string } = {
    email: 'email()',
    uuid: 'uuid()',
    uuidv4: 'uuidv4()',
    uuidv6: 'uuidv6()',
    uuidv7: 'uuidv7()',
    url: 'url()',
    uri: 'url()',
    emoji: 'emoji()',
    base64: 'base64()',
    base64url: 'base64url()',
    hex: 'hex()',
    jwt: 'jwt()',
    nanoid: 'nanoid()',
    cuid: 'cuid()',
    cuid2: 'cuid2()',
    ulid: 'ulid()',
    ipv4: 'ipv4()',
    ipv6: 'ipv6()',
    mac: 'mac()',
    cidrv4: 'cidrv4()',
    cidrv6: 'cidrv6()',
    date: 'iso.date()',
    time: 'iso.time()',
    'date-time': 'iso.datetime()',
    duration: 'iso.duration()',
    binary: 'file()',
    e164: 'e164()',
    guid: 'guid()',
    httpUrl: 'httpUrl()',
    hostname: 'hostname()',
    creditCard: 'creditCard()',
    iban: 'iban()',
    currencyCode: 'currencyCode()',
    ksuid: 'ksuid()',
    xid: 'xid()',
    toLowerCase: 'toLowerCase()',
    toUpperCase: 'toUpperCase()',
    trim: 'trim()',
    slugify: 'slugify()',
  }
  // `Object.hasOwn`: a document `format: constructor` must not resolve to
  // `Object.prototype.constructor` and be spliced into the output as source.
  const format =
    schema.format && Object.hasOwn(formatString, schema.format)
      ? formatString[schema.format]
      : undefined
  const isTransformFormat =
    schema.format === 'toLowerCase' ||
    schema.format === 'toUpperCase' ||
    schema.format === 'trim' ||
    schema.format === 'slugify'
  const isValidationFormat = format !== undefined && format !== '' && !isTransformFormat
  // Transform extensions applied as pre-validation when paired with a
  // validation format (e.g. email, uuid). Otherwise they chain after the base.
  const trimX = schema['x-trim'] === true
  const lowerX = schema['x-toLowerCase'] === true
  const upperX = schema['x-toUpperCase'] === true
  // `String.prototype.normalize` takes these four forms and throws a `RangeError` for any
  // other, at every request (#754). A document is not checked against the type the
  // extension has, so a value that is none of the four is not written.
  const normalizeForm = schema['x-normalize']
  const normalizeX =
    normalizeForm === 'NFC' ||
    normalizeForm === 'NFD' ||
    normalizeForm === 'NFKC' ||
    normalizeForm === 'NFKD'
      ? normalizeForm
      : undefined
  const hasPreTransform = trimX || lowerX || upperX || normalizeX !== undefined
  // For validation formats (e.g. `email`), transforms must wrap via `.pipe()`
  // so they apply before the format's own check. For plain `z.string()` chains
  // (no format), transforms are inserted before refinements in the method
  // chain order — see the return array below.
  const usePipe = isValidationFormat && hasPreTransform && !coerce

  // The text of a `time` that may end in an offset, as the source of a pattern. The time
  // itself is what `z.iso.time()` reads, seconds optional unless a precision is asked for. No
  // part of it can be matched two ways, so the pattern does not backtrack.
  const offsetTimePattern = (precision: number | undefined | null) => {
    const seconds =
      precision === undefined || precision === null
        ? String.raw`(?::[0-5]\d(?:\.\d+)?)?`
        : precision < 0
          ? ''
          : precision === 0
            ? String.raw`:[0-5]\d`
            : String.raw`:[0-5]\d\.\d{${precision}}`
    return String.raw`^(?:[01]\d|2[0-3]):[0-5]\d${seconds}(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$`
  }
  // Builds format-specific option entries (excluding `error`) for Zod v4 format
  // constructors like `z.email({ pattern })`, `z.iso.datetime({ precision })`.
  // Returns an empty array when no options apply.
  const makeFormatOptions = (): readonly string[] => {
    // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- the default branch covers every other format
    switch (schema.format) {
      case 'email': {
        // x-emailRegex wins over x-emailPattern when both are set.
        const regex = schema['x-emailRegex']
        const preset = schema['x-emailPattern']
        const emailPatternPreset: { readonly [k: string]: string } = {
          html5: 'html5Email',
          rfc5322: 'rfc5322Email',
          unicode: 'unicodeEmail',
        }
        return [
          regex !== undefined && regex !== null && regex !== ''
            ? `pattern:/${escapeRegexLiteral(regex)}/`
            : preset && Object.hasOwn(emailPatternPreset, preset)
              ? `pattern:z.regexes.${emailPatternPreset[preset]}`
              : undefined,
        ].filter((v) => v !== undefined)
      }
      case 'uuid':
        return schema['x-uuidVersion'] ? [`version:${JSON.stringify(schema['x-uuidVersion'])}`] : []
      case 'url':
      case 'uri':
        return [
          schema['x-urlProtocol'] !== undefined &&
          schema['x-urlProtocol'] !== null &&
          schema['x-urlProtocol'] !== ''
            ? `protocol:/${escapeRegexLiteral(schema['x-urlProtocol'])}/`
            : undefined,
          schema['x-urlHostname'] !== undefined &&
          schema['x-urlHostname'] !== null &&
          schema['x-urlHostname'] !== ''
            ? `hostname:/${escapeRegexLiteral(schema['x-urlHostname'])}/`
            : undefined,
          schema['x-urlNormalize'] === true ? 'normalize:true' : undefined,
        ].filter((v) => v !== undefined)
      case 'date-time':
        return [
          schema['x-isoPrecision'] !== undefined && schema['x-isoPrecision'] !== null
            ? `precision:${schema['x-isoPrecision']}`
            : undefined,
          // `date-time` is an RFC 3339 date-time, whose offset is `Z` or `+09:00` alike, and
          // `z.iso.datetime()` takes `Z` only. `x-isoOffset: false` asks for that.
          schema['x-isoOffset'] === false ? undefined : 'offset:true',
          schema['x-isoLocal'] === true ? 'local:true' : undefined,
        ].filter((v) => v !== undefined)
      case 'time':
        return schema['x-isoPrecision'] !== undefined && schema['x-isoPrecision'] !== null
          ? [`precision:${schema['x-isoPrecision']}`]
          : []
      case 'mac':
        return schema['x-macDelimiter'] !== undefined &&
          schema['x-macDelimiter'] !== null &&
          schema['x-macDelimiter'] !== ''
          ? [`delimiter:${JSON.stringify(schema['x-macDelimiter'])}`]
          : []
      case 'jwt':
        return schema['x-jwtAlg'] !== undefined &&
          schema['x-jwtAlg'] !== null &&
          schema['x-jwtAlg'] !== ''
          ? [`alg:${JSON.stringify(schema['x-jwtAlg'])}`]
          : []
      default:
        return []
    }
  }
  const makeValidationBase = (): string => {
    if (hashBase !== undefined && hashBase !== '') return hashBase
    if (coerce && (schema.format === 'date' || schema.format === 'date-time')) {
      return baseErrorArg ? `z.coerce.date(${baseErrorArg})` : 'z.coerce.date()'
    }
    if (format === undefined || format === '') {
      if (coerce) return baseErrorArg ? `z.coerce.string(${baseErrorArg})` : 'z.coerce.string()'
      return baseErrorArg ? `z.string(${baseErrorArg})` : 'z.string()'
    }
    // `z.iso.time()` takes no offset and no pattern of its own, so a time that may carry one
    // is a string matched against the pattern.
    if (isOffsetTime(schema)) {
      const pattern = offsetTimePattern(schema['x-isoPrecision'])
      const message =
        errorMessage !== undefined && errorMessage !== null && errorMessage !== ''
          ? `,${error(errorMessage)}`
          : ''
      return `z.string(${baseErrorArg}).regex(/${pattern}/${message})`
    }
    // `z.trim()` / `z.toLowerCase()` / `z.toUpperCase()` are checks, not schemas — they
    // carry no `.parse` and no `.openapi`, so emitting one on its own produces a module
    // that throws on import. They belong on a string.
    if (isTransformFormat) {
      return baseErrorArg ? `z.string(${baseErrorArg}).${format}` : `z.string().${format}`
    }
    const fmtOpts = isValidationFormat ? makeFormatOptions() : []
    const includeBaseError = baseErrorArg !== '' && isValidationFormat
    // baseErrorArg already wraps in `{...}`. Strip the outer braces to merge
    // with format options.
    const baseInner = includeBaseError ? baseErrorArg.slice(1, -1) : ''
    const allOpts = baseInner ? [...fmtOpts, baseInner] : [...fmtOpts]
    if (allOpts.length > 0) {
      return `z.${format.replace(/\(\)$/u, `({${allOpts.join(',')}})`)}`
    }
    return `z.${format}`
  }

  const baseHasTrim = schema.format === 'trim'
  const baseHasLower = schema.format === 'toLowerCase'
  const baseHasUpper = schema.format === 'toUpperCase'

  // Post-base transform chain (used when usePipe is false): the base already
  // owns the format, so just append .trim()/.toLowerCase() etc. on top.
  const postTrim = trimX && !baseHasTrim ? '.trim()' : ''
  const postLower = lowerX && !baseHasLower ? '.toLowerCase()' : ''
  const postUpper = upperX && !baseHasUpper ? '.toUpperCase()' : ''
  const postNormalize = normalizeX === undefined ? '' : `.normalize(${JSON.stringify(normalizeX)})`

  // Per-keyword precedence: `x-<keyword>-message` > `x-error-message` > Zod default.
  // The `x-error-message` already flows into the `z.string({error})` constructor via
  // `baseErrorArg`, but Zod scopes that to invalid-type errors only — `.min/.max/...`
  // need an explicit fallback to honor the contract in openapi/index.ts.
  const patternMessage = schema['x-pattern-message'] ?? errorMessage
  const patternMessagePart =
    patternMessage !== undefined && patternMessage !== null && patternMessage !== ''
      ? `,${error(patternMessage)}`
      : ''
  // A pattern no JavaScript literal can stand for is left to the document (`wrap` keeps it
  // in `.openapi({pattern})`) rather than written into one that does not parse.
  // `z.file()` has no `.regex()`: a pattern on a binary string describes the encoded text,
  // which the file is not (#413); `wrap` keeps it in the document.
  const literal =
    schema.pattern === undefined || schema.pattern === null || isBinaryFile(schema)
      ? undefined
      : regexLiteral(schema.pattern)
  const pattern = literal === undefined ? undefined : `.regex(${literal}${patternMessagePart})`
  const lengthMessage = schema['x-length-message'] ?? errorMessage
  const lengthMessagePart =
    lengthMessage !== undefined && lengthMessage !== null && lengthMessage !== ''
      ? `,${error(lengthMessage)}`
      : ''
  const minLengthMessage = schema['x-minLength-message'] ?? errorMessage
  const minLengthMessagePart =
    minLengthMessage !== undefined && minLengthMessage !== null && minLengthMessage !== ''
      ? `,${error(minLengthMessage)}`
      : ''
  const maxLengthMessage = schema['x-maxLength-message'] ?? errorMessage
  const maxLengthMessagePart =
    maxLengthMessage !== undefined && maxLengthMessage !== null && maxLengthMessage !== ''
      ? `,${error(maxLengthMessage)}`
      : ''
  const isFixedLength =
    schema.minLength !== undefined &&
    schema.minLength !== null &&
    schema.maxLength !== undefined &&
    schema.maxLength !== null &&
    schema.minLength === schema.maxLength
  // `z.file().mime()`: the type the file has (`contentMediaType`), or the ones an `anyOf`
  // of such members lists, which is how `z.toJSONSchema()` writes `.mime([...])`.
  const mimeTypes = isBinaryFile(schema) ? fileMimeTypes(schema) : undefined
  const mimeMessage = schema['x-contentMediaType-message'] ?? errorMessage
  const mimeMessagePart =
    mimeMessage !== undefined && mimeMessage !== null && mimeMessage !== ''
      ? `,${error(mimeMessage)}`
      : ''
  const mime =
    mimeTypes === undefined
      ? undefined
      : `.mime(${JSON.stringify(mimeTypes.length === 1 ? mimeTypes[0] : mimeTypes)}${mimeMessagePart})`
  // P2 string substring checks. Each carries the original plain string so the
  // round-trip to Zod preserves the user's literal (not a regex-escaped pattern).
  const includes =
    schema['x-includes'] !== undefined && schema['x-includes'] !== null
      ? `.includes(${JSON.stringify(schema['x-includes'])})`
      : undefined
  const startsWith =
    schema['x-startsWith'] !== undefined && schema['x-startsWith'] !== null
      ? `.startsWith(${JSON.stringify(schema['x-startsWith'])})`
      : undefined
  const endsWith =
    schema['x-endsWith'] !== undefined && schema['x-endsWith'] !== null
      ? `.endsWith(${JSON.stringify(schema['x-endsWith'])})`
      : undefined
  // x-lowercase / x-uppercase are *validation* checks (.lowercase() /
  // .uppercase()), distinct from the *transform* extensions x-toLowerCase /
  // x-toUpperCase (.toLowerCase() / .toUpperCase()). Both can coexist on the
  // same field — the input is mapped first, then the validation enforces the
  // case constraint.
  const lowercaseValidate = schema['x-lowercase'] === true ? '.lowercase()' : undefined
  const uppercaseValidate = schema['x-uppercase'] === true ? '.uppercase()' : undefined
  // What the value is checked against once the format has read it.
  const refinements = [
    pattern,
    isFixedLength ? `.length(${schema.minLength}${lengthMessagePart})` : undefined,
    !isFixedLength && schema.minLength !== undefined && schema.minLength !== null
      ? `.min(${schema.minLength}${minLengthMessagePart})`
      : undefined,
    !isFixedLength && schema.maxLength !== undefined && schema.maxLength !== null
      ? `.max(${schema.maxLength}${maxLengthMessagePart})`
      : undefined,
    mime,
    includes,
    startsWith,
    endsWith,
    lowercaseValidate,
    uppercaseValidate,
  ]
    .filter((v) => v !== undefined)
    .join('')
  // The result of `.pipe()` is a `ZodPipe`, which has no `.max()` / `.regex()`: the checks
  // go on the format schema inside it, where they read the normalized value (#430).
  if (usePipe) {
    return `z.string()${postTrim}${postLower}${postUpper}${postNormalize}.pipe(${makeValidationBase()}${refinements})`
  }
  // Pre-validation transforms come BEFORE refinements so input is normalized
  // first (`z.string().toLowerCase().regex(...)`).
  return `${makeValidationBase()}${postTrim}${postLower}${postUpper}${postNormalize}${refinements}`
}
