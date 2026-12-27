import { makeSafeKey } from '../../../helper/identifier.js'
import { error, issueMessage } from '../../../helper/message.js'
import { regexLiteral } from '../../../helper/regex.js'
import {
  makePatternKeyTest,
  makeRefinement,
  makeUnevaluatedProperties,
  mayBeAsync,
} from '../../../helper/zod.js'
import type { Parse } from '../../../helper/zod.js'
import type { Schema } from '../../../openapi/index.js'
// oxlint-disable-next-line import/no-cycle -- the schema emitter and its per-type emitters recurse into each other
import { zodToOpenAPI } from '../index.js'

export function object(
  schema: Schema,
  options?: { readonly?: boolean; schemas?: { readonly [k: string]: Schema } },
) {
  const readonly = options?.readonly
  if (
    (schema.oneOf !== undefined && schema.oneOf !== null) ||
    (schema.anyOf !== undefined && schema.anyOf !== null) ||
    (schema.allOf !== undefined && schema.allOf !== null) ||
    (schema.not !== undefined && schema.not !== null)
  ) {
    return zodToOpenAPI(schema, undefined, options)
  }
  const errorMessage = schema['x-error-message']
  // The refinements below parse the subschemas of these keywords: with one that may be
  // asynchronous they come with an awaited form (see `makeRefinement`).
  const isObjectAsync = mayBeAsync(
    [
      schema.patternProperties,
      schema.additionalProperties,
      schema.dependentSchemas,
      schema.if,
      schema.then,
      schema.else,
    ],
    options?.schemas,
  )
  const objectRefinement = (build: (parse: Parse) => string) =>
    makeRefinement('o,ctx', build, isObjectAsync)
  // minProperties / maxProperties / patternProperties each have a dedicated
  // message slot, falling back to x-error-message when unset.
  const minPropertiesMessage = schema['x-minProperties-message'] ?? errorMessage
  const minErrorArg =
    minPropertiesMessage !== undefined &&
    minPropertiesMessage !== null &&
    minPropertiesMessage !== ''
      ? `,${error(minPropertiesMessage)}`
      : ''
  const maxPropertiesMessage = schema['x-maxProperties-message'] ?? errorMessage
  const maxErrorArg =
    maxPropertiesMessage !== undefined &&
    maxPropertiesMessage !== null &&
    maxPropertiesMessage !== ''
      ? `,${error(maxPropertiesMessage)}`
      : ''
  const patternPropertiesMessage = schema['x-patternProperties-message'] ?? errorMessage
  const propertyNamesMessage = schema['x-propertyNames-message'] ?? errorMessage
  const dependentRequiredMessage = schema['x-dependentRequired-message']
  // The pattern message slot, if set, OVERRIDES the inner issue's message
  // (otherwise we keep Zod's native message verbatim — code/expected stay).
  const patternPropertiesMessageOverride =
    patternPropertiesMessage !== undefined &&
    patternPropertiesMessage !== null &&
    patternPropertiesMessage !== ''
      ? `,message:${issueMessage(patternPropertiesMessage, 'issue')}`
      : ''
  // `x-if-message` overrides the inner issue message emitted by the
  // if/then/else superRefine. Inner `path`/`code`/`expected` are preserved;
  //   x-then-message / x-else-message > x-if-message > x-error-message > undefined
  // (Zod default、JSON Schema 2020-12 §7.1 / OpenAPI 3.2 §4.9)
  const ifMessage = schema['x-if-message'] ?? errorMessage
  const thenMessageSlot = schema['x-then-message']
  const elseMessageSlot = schema['x-else-message']
  const thenMessage = thenMessageSlot ?? ifMessage
  const elseMessage = elseMessageSlot ?? ifMessage
  const ifMessageOverride =
    ifMessage !== undefined && ifMessage !== null && ifMessage !== ''
      ? `,message:${issueMessage(ifMessage, 'issue')}`
      : ''
  const thenOverride =
    thenMessage !== undefined && thenMessage !== null && thenMessage !== ''
      ? `,message:${issueMessage(thenMessage, 'issue')}`
      : ''
  const elseOverride =
    elseMessage !== undefined && elseMessage !== null && elseMessage !== ''
      ? `,message:${issueMessage(elseMessage, 'issue')}`
      : ''
  // The keys the schema declares in `properties`.
  const declaredKeys = Object.keys(schema.properties ?? {})
  // `x-properties-message` is the message of every issue a declared property raises, at
  // whatever depth, with the path and the code the issue has. The `error` of the object is
  // not asked about those (#752): Zod asks it about the issues the object raises itself,
  // and an issue of a property is raised by the property's schema. So the message is
  // written in a refinement that runs although the value has issues (`when`), and that
  // stands before every other refinement, whose issues are not its to rewrite. A key that
  // is absent fails `required`, not `properties`, and keeps the message it has.
  // The refinement is the one way to the message that leaves the object a `z.object()`, read
  // once: parsing the value again to hand its issues on, as `x-allOf-message` does, costs a
  // second parse at every object that has the message, inside one another. Its limit is
  // Zod's: no refinement runs after an issue raised with `continue: false`, which a fraction
  // for an integer is, so the issues of such a value keep the messages they have.
  const propertiesMessage = schema['x-properties-message']
  const propertiesOverride =
    propertiesMessage !== undefined &&
    propertiesMessage !== null &&
    propertiesMessage !== '' &&
    declaredKeys.length > 0
      ? `.superRefine((_,ctx)=>{for(const issue of ctx.issues){const key=issue.path?.[0];if(typeof key==='string'&&${JSON.stringify(declaredKeys)}.includes(key)&&!(issue.path?.length===1&&issue.input===undefined)){Object.assign(issue,{message:${issueMessage(propertiesMessage, 'issue')}})}}},{when:()=>true})`
      : ''
  // When additionalProperties is undefined but patternProperties / propertyNames /
  // unevaluatedProperties are present, use looseObject so the refines see unknown
  // keys — z.object strips them before the refine runs, masking violations (silent bug).
  // A free-form object, `type: object` declaring no property at all, takes any key in
  // OpenAPI; `z.object({})` would strip every one of them (#411), so it is loose as well.
  // dependentSchemas and if / then / else are asked about the whole instance: a subschema
  // that requires or constrains a key the object does not declare has to see it (#651).
  const needsLoose =
    (schema.additionalProperties === undefined || schema.additionalProperties === null) &&
    ((schema.patternProperties !== undefined && schema.patternProperties !== null) ||
      (schema.propertyNames !== undefined && schema.propertyNames !== null) ||
      (schema.unevaluatedProperties !== undefined && schema.unevaluatedProperties !== null) ||
      (schema.dependentSchemas !== undefined && schema.dependentSchemas !== null) ||
      (schema.if !== undefined && schema.if !== null) ||
      declaredKeys.length === 0)
  // Whether `k` matches a pattern of `patternProperties`, as the generated code asks it. A
  // pattern no regex literal can stand for is not written (#748), so an object whose
  // patterns are all of that kind is written as one that has none; the document keeps them.
  const patternKeyTest = makePatternKeyTest(schema)
  const hasPatternProperties = patternKeyTest !== undefined
  const objectType =
    schema.additionalProperties === true
      ? 'looseObject'
      : schema.additionalProperties === false
        ? // additionalProperties applies only to keys matched by neither properties
          // nor patternProperties (JSON Schema 2020-12 §10.3.2.3). A strictObject
          // base would reject pattern-matched keys before the patternProperties
          // superRefine sees them (#447), so use looseObject here and reject
          // undeclared non-pattern keys in `undeclaredKeys` below instead.
          hasPatternProperties
          ? 'looseObject'
          : 'strictObject'
        : needsLoose
          ? 'looseObject'
          : 'object'
  const propertiesCode =
    schema.properties !== undefined && schema.properties !== null
      ? Object.entries(schema.properties)
          .map(([key, propSchema]) => {
            const isRequired = Array.isArray(schema.required) && schema.required.includes(key)
            const safeKey = makeSafeKey(key)
            // A property named like something every object inherits, `constructor`, is read
            // as what the object inherits when it was not sent.
            const z = zodToOpenAPI(propSchema, undefined, {
              ...options,
              ...(isRequired ? {} : { isOptional: true }),
              ...(key in Object.prototype ? { inheritedAbsent: true } : {}),
            })
            return `${safeKey}:${z}`
          })
          .join(',')
      : ''
  // The `error` of the object answers for the issues the object raises itself: a value that
  // is no object, with `x-error-message`, and on a strictObject the keys it does not
  // declare, with `x-additionalProperties-message`. It is attached only where one of the
  // two is set, and `x-error-message` only where the object declares a property: on one
  // that declares none it is left to the refinements below, which take it as their own.
  const additionalPropertiesMessage = schema['x-additionalProperties-message']
  const objectParams = (() => {
    const hasStrictAdditional =
      objectType === 'strictObject' && Boolean(additionalPropertiesMessage)
    const errorMessageEffective = declaredKeys.length > 0 ? errorMessage : undefined
    if (
      !hasStrictAdditional &&
      (errorMessageEffective === undefined ||
        errorMessageEffective === null ||
        errorMessageEffective === '')
    ) {
      return ''
    }
    const unrecExpr =
      hasStrictAdditional &&
      additionalPropertiesMessage !== undefined &&
      additionalPropertiesMessage !== null &&
      additionalPropertiesMessage !== ''
        ? issueMessage(additionalPropertiesMessage, 'issue')
        : 'undefined'
    const otherExpr =
      errorMessageEffective !== undefined &&
      errorMessageEffective !== null &&
      errorMessageEffective !== ''
        ? issueMessage(errorMessageEffective, 'issue')
        : 'undefined'
    return `,{error:(issue)=>issue.code==='unrecognized_keys'?${unrecExpr}:${otherExpr}}`
  })()
  // For `additionalProperties: { ... }`, switch the base to `z.record(z.string(), …)`
  // so the unified constraint chain below (minProperties / propertyNames /
  // dependentRequired / dependentSchemas / if-then-else / unevaluatedProperties /
  // patternProperties) applies to both shapes. Previously the record path
  // early-returned and silently dropped every one of those constraints.
  // Beside declared properties it is what every other key is held to: a record would hold
  // the declared ones to it as well, and drop what they declare.
  // Beside patternProperties neither will do (#454): a record and a catchall hold every
  // undeclared key to the schema, the ones a pattern matches among them, while
  // additionalProperties applies to the keys matched by neither properties nor
  // patternProperties (JSON Schema 2020-12 §10.3.2.3). The base is then looseObject, and
  // `additionalKeys` below holds the remaining keys to the schema.
  const additionalSchema =
    typeof schema.additionalProperties === 'object' && schema.additionalProperties !== null
      ? zodToOpenAPI(schema.additionalProperties, undefined, options)
      : undefined
  const base =
    additionalSchema === undefined
      ? `z.${objectType}({${propertiesCode}}${objectParams})`
      : hasPatternProperties
        ? `z.looseObject({${propertiesCode}}${objectParams})`
        : declaredKeys.length > 0
          ? `z.object({${propertiesCode}}${objectParams}).catchall(${additionalSchema})`
          : `z.record(z.string(),${additionalSchema})`
  const minProperties =
    typeof schema.minProperties === 'number'
      ? `.refine((val)=>Object.keys(val).length>=${schema.minProperties}${minErrorArg})`
      : ''
  const maxProperties =
    typeof schema.maxProperties === 'number'
      ? `.refine((val)=>Object.keys(val).length<=${schema.maxProperties}${maxErrorArg})`
      : ''
  const propertyNamesMessageField =
    propertyNamesMessage !== undefined &&
    propertyNamesMessage !== null &&
    propertyNamesMessage !== ''
      ? `,message:${issueMessage(propertyNamesMessage, "{code:'custom',path:[k],input:o}")}`
      : ''
  // The pattern is the literal a `pattern` on a string is written as (#748). One no
  // literal can stand for is not checked, as there.
  const propertyNamesLiteral =
    schema.propertyNames?.pattern === undefined ||
    schema.propertyNames.pattern === null ||
    schema.propertyNames.pattern === ''
      ? undefined
      : regexLiteral(schema.propertyNames.pattern)
  const propertyNames =
    propertyNamesLiteral !== undefined
      ? `.superRefine((o,ctx)=>{const regex=${propertyNamesLiteral};for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k]${propertyNamesMessageField}})}}})`
      : schema.propertyNames?.enum !== undefined && schema.propertyNames.enum !== null
        ? (() => {
            const allowed = JSON.stringify(schema.propertyNames.enum)
            return `.superRefine((o,ctx)=>{const allowed=${allowed};for(const k of Object.keys(o)){if(!allowed.includes(k)){ctx.addIssue({code:"custom",path:[k]${propertyNamesMessageField}})}}})`
          })()
        : ''
  // patternProperties propagates each sub-issue's path/code/message; the pattern message
  // slot overrides the inner message when set, otherwise Zod's native message stays.
  // The pattern is the literal a `pattern` on a string is written as (#748). An entry whose
  // pattern no literal can stand for is not written, here and in `makePatternKeyTest`.
  const patternProperties =
    schema.patternProperties !== undefined && schema.patternProperties !== null
      ? Object.entries(schema.patternProperties)
          .map(([pattern, propSchema]) => {
            const literal = regexLiteral(pattern)
            if (literal === undefined) return ''
            const zodSchema = zodToOpenAPI(propSchema, undefined, options)
            return `.superRefine(${objectRefinement((parse) => `const regex=${literal};const Schema=${zodSchema};for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=${parse('Schema', 'val')};if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]${patternPropertiesMessageOverride}})}}}`)})`
          })
          .join('')
      : ''
  // additionalProperties: false with patternProperties (#447): the base is
  // looseObject, so undeclared keys that match no pattern are rejected here
  // instead of by strictObject (which would also reject pattern-matched keys).
  // The issue is the one strictObject raises (#449): a single `unrecognized_keys`
  // naming every such key, with Zod's own message unless
  // x-additionalProperties-message is set. As on the strict path,
  // x-error-message is not applied to it.
  // The document would read `additionalProperties: {}` for this base; `wrap` states
  // `patternProperties` and `additionalProperties: false` in `.openapi()` (#452).
  // Whether `k` is a key additionalProperties applies to: one the schema neither declares
  // nor matches with a pattern. Asked only where there is a pattern to match with.
  const isAdditionalKey = (() => {
    if (patternKeyTest === undefined) return undefined
    return [
      ...(declaredKeys.length > 0 ? [`!${JSON.stringify(declaredKeys)}.includes(k)`] : []),
      `!${patternKeyTest}`,
    ].join('&&')
  })()
  const undeclaredKeys =
    schema.additionalProperties === false && isAdditionalKey !== undefined
      ? (() => {
          const messageField =
            additionalPropertiesMessage !== undefined && additionalPropertiesMessage !== null
              ? `,message:${issueMessage(additionalPropertiesMessage, "{code:'unrecognized_keys',keys,path:[],input:o}")}`
              : ''
          return `.superRefine((o,ctx)=>{const keys=Object.keys(o).filter((k)=>${isAdditionalKey});if(keys.length>0){ctx.addIssue({code:"unrecognized_keys",keys,input:o${messageField}})}})`
        })()
      : ''
  // A schema-valued additionalProperties with patternProperties (#454): the base is
  // looseObject, so the keys that are neither declared nor matched by a pattern are held
  // to the schema here. Each issue is passed on as the schema raised it, with the key
  // ahead of its path: what a catchall reports for the same key.
  const additionalKeys =
    additionalSchema !== undefined && isAdditionalKey !== undefined
      ? `.superRefine(${objectRefinement((parse) => `const Schema=${additionalSchema};for(const [k,val] of Object.entries(o)){if(${isAdditionalKey}){const result=${parse('Schema', 'val')};if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}}`)})`
      : ''
  // A key that another key requires and that is absent is reported as Zod reports a
  // required key that is absent: `invalid_type` with `expected: 'nonoptional'`, at the path
  // of the key. The locale words that issue (#755); the generator wrote an English sentence
  // of its own before, which no locale changed. `x-dependentRequired-message` (or
  // `x-error-message`) is the message of the issue where one is set.
  // `input: undefined` is written out: `ctx.addIssue` gives an issue with no `input` key
  // the whole object, and the locale would say `received object`.
  const dependentRequired =
    schema.dependentRequired !== undefined && schema.dependentRequired !== null
      ? Object.entries(schema.dependentRequired)
          .map(([key, deps]) => {
            const stmts = deps
              .map((dependency) => {
                const issue = `code:'invalid_type',expected:'nonoptional',input:undefined,path:[${JSON.stringify(dependency)}]`
                const message = dependentRequiredMessage ?? errorMessage
                const messageProp =
                  message === undefined || message === null || message === ''
                    ? ''
                    : `,message:${issueMessage(message, `{${issue}}`)}`
                return `if(!Object.hasOwn(o,${JSON.stringify(dependency)})){ctx.addIssue({${issue}${messageProp}})}`
              })
              .join(';')
            return `.superRefine((o,ctx)=>{if(!Object.hasOwn(o,${JSON.stringify(key)})){return}${stmts}})`
          })
          .join('')
      : ''
  // dependentSchemas propagates inner issues with their original path/code/expected;
  // x-dependentSchemas-message (or x-error-message) replaces the inner message
  // (override semantics, aligned with x-allOf-message in zod-to-openapi/index.ts).
  const dependentSchemasMessage = schema['x-dependentSchemas-message'] ?? schema['x-error-message']
  const dependentSchemasMessageField =
    dependentSchemasMessage !== undefined && dependentSchemasMessage !== null
      ? `,message:${issueMessage(dependentSchemasMessage, 'issue')}`
      : ''
  const dependentSchemas =
    schema.dependentSchemas !== undefined && schema.dependentSchemas !== null
      ? Object.entries(schema.dependentSchemas)
          .map(([key, subSchema]) => {
            const subZod = zodToOpenAPI(subSchema, undefined, options)
            return `.superRefine(${objectRefinement((parse) => `if(!Object.hasOwn(o,${JSON.stringify(key)})){return}const Schema=${subZod};const result=${parse('Schema', 'o')};if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:issue.path${dependentSchemasMessageField}})}}`)})`
          })
          .join('')
      : ''
  // if-then-else emits a superRefine whose inner issues propagate with original
  // path/code. When neither then nor else is set, no refine is emitted (no-op).
  const ifThenElse = (() => {
    // A boolean schema is a schema: `then: false` fails every object the `if` holds for.
    // `true` constrains nothing, like an absent one.
    const thenSchema = schema.then === true ? undefined : schema.then
    const elseSchema = schema.else === true ? undefined : schema.else
    if (schema.if === undefined || schema.if === null) return ''
    if (
      (thenSchema === undefined || thenSchema === null) &&
      (elseSchema === undefined || elseSchema === null)
    ) {
      return ''
    }
    const ifZod = zodToOpenAPI(schema.if, undefined, options)
    const thenZod =
      thenSchema === undefined || thenSchema === null
        ? 'undefined'
        : zodToOpenAPI(thenSchema, undefined, options)
    const elseZod =
      elseSchema === undefined || elseSchema === null
        ? 'undefined'
        : zodToOpenAPI(elseSchema, undefined, options)
    const useSplitBranch =
      (thenMessageSlot !== undefined && thenMessageSlot !== null) ||
      (elseMessageSlot !== undefined && elseMessageSlot !== null)
    if (!useSplitBranch) {
      return `.superRefine(${objectRefinement((parse) => `const If=${ifZod};const ifOk=${parse('If', 'o')}.success;const Branch=ifOk?${thenZod}:${elseZod};if(!Branch){return}const result=${parse('Branch', 'o')};if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:issue.path${ifMessageOverride}})}}`)})`
    }
    return `.superRefine(${objectRefinement((parse) => `const If=${ifZod};const ifOk=${parse('If', 'o')}.success;if(ifOk){const Branch=${thenZod};if(!Branch){return}const result=${parse('Branch', 'o')};if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:issue.path${thenOverride}})}}}else{const Branch=${elseZod};if(!Branch){return}const result=${parse('Branch', 'o')};if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:issue.path${elseOverride}})}}}`)})`
  })()
  // Delegated to makeUnevaluatedProperties (see helper/zod.ts).
  // JSON Schema 2020-12 §11.2: anyOf/oneOf/if-then-else contribute evaluated
  // keys only for branches that ACTUALLY succeeded at runtime.
  const unevaluatedProperties = makeUnevaluatedProperties(
    schema,
    zodToOpenAPI,
    errorMessage,
    options?.schemas,
  )
  return `${base}${propertiesOverride}${undeclaredKeys}${additionalKeys}${minProperties}${maxProperties}${propertyNames}${patternProperties}${dependentRequired}${dependentSchemas}${ifThenElse}${unevaluatedProperties}${readonly === true ? '.readonly()' : ''}`
}
