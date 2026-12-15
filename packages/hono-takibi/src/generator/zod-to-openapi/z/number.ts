import { isPresent } from '../../../guard/index.js'
import { baseError, error } from '../../../helper/message.js'
import { makeBoundErrorArgs } from '../../../helper/zod.js'
import type { Schema } from '../../../openapi/index.js'

/**
 * Generates a Zod schema for number types (number / float32 / float64), with
 * min/max/multipleOf constraints and `x-*-message` vendor extensions translated
 * to Zod v4 `{error: "msg"}` parameters.
 */
export function number(schema: Schema) {
  const errorMessage = schema['x-error-message']
  const requiredMessage = schema['x-required-message']
  const wantsCoerce = schema['x-coerce'] === true
  // coerce converts undefined → NaN before the error handler runs,
  // so issue.input === undefined is unreachable — drop x-required-message.
  const baseErrorArg = baseError(errorMessage, wantsCoerce ? undefined : requiredMessage)
  const isFloat32 = schema.format === 'float' || schema.format === 'float32'
  const isFloat64 = schema.format === 'float64' || schema.format === 'double'
  const wirePipe = wantsCoerce && (isFloat32 || isFloat64)
  const wirePlain = wantsCoerce && !isFloat32 && !isFloat64
  const base = wirePlain
    ? `z.coerce.number(${baseErrorArg})`
    : isFloat32
      ? `z.float32(${baseErrorArg})`
      : isFloat64
        ? `z.float64(${baseErrorArg})`
        : `z.number(${baseErrorArg})`
  // (`.min()` uses x-minimum-message, `.gt()` / `.positive()` uses
  // x-exclusiveMinimum-message; same for max).
  // Per-keyword precedence (openapi/index.ts): `x-<keyword>-message` >
  // `x-error-message` > Zod default. `baseErrorArg` covers invalid-type only,
  // so each numeric bound needs an explicit fallback to honor the contract.
  const {
    arg: minErrorArg,
    part: minErrorPart,
    exclusiveArg: exMinErrorArg,
    exclusivePart: exMinErrorPart,
  } = makeBoundErrorArgs(schema, 'minimum', errorMessage)
  // A bound written as text (`minimum: "'created_at' - 21 days"`, Revolut) is no number to
  // compare with: left out here, it stays out of the document too (#419).
  const minimum = (() => {
    if (typeof schema.minimum === 'number') {
      if (schema.minimum === 0 && schema.exclusiveMinimum === true) {
        return `.positive(${exMinErrorArg})`
      }
      if (schema.minimum === 0 && schema.exclusiveMinimum === false) {
        return `.nonnegative(${minErrorArg})`
      }
      if (schema.exclusiveMinimum === true) {
        return `.gt(${schema.minimum}${exMinErrorPart})`
      }
      return `.min(${schema.minimum}${minErrorPart})`
    }
    if (typeof schema.exclusiveMinimum === 'number') {
      return `.gt(${schema.exclusiveMinimum}${exMinErrorPart})`
    }
    return undefined
  })()
  // In 3.1 `minimum` and a numeric `exclusiveMinimum` are two keywords, and both apply.
  const exclusiveMinimum =
    typeof schema.minimum === 'number' && typeof schema.exclusiveMinimum === 'number'
      ? `.gt(${schema.exclusiveMinimum}${exMinErrorPart})`
      : undefined
  const {
    arg: maxErrorArg,
    part: maxErrorPart,
    exclusiveArg: exMaxErrorArg,
    exclusivePart: exMaxErrorPart,
  } = makeBoundErrorArgs(schema, 'maximum', errorMessage)
  const maximum = (() => {
    if (typeof schema.maximum === 'number') {
      if (schema.maximum === 0 && schema.exclusiveMaximum === true) {
        return `.negative(${exMaxErrorArg})`
      }
      if (schema.maximum === 0 && schema.exclusiveMaximum === false) {
        return `.nonpositive(${maxErrorArg})`
      }
      if (schema.exclusiveMaximum === true) {
        return `.lt(${schema.maximum}${exMaxErrorPart})`
      }
      return `.max(${schema.maximum}${maxErrorPart})`
    }
    if (typeof schema.exclusiveMaximum === 'number') {
      return `.lt(${schema.exclusiveMaximum}${exMaxErrorPart})`
    }
    return undefined
  })()
  // In 3.1 `maximum` and a numeric `exclusiveMaximum` are two keywords, and both apply.
  const exclusiveMaximum =
    typeof schema.maximum === 'number' && typeof schema.exclusiveMaximum === 'number'
      ? `.lt(${schema.exclusiveMaximum}${exMaxErrorPart})`
      : undefined
  // multipleOf falls back to errorMessage directly (not baseErrorArg) so the
  // invalid-type message doesn't bleed into a multipleOf constraint failure.
  const multipleOfMessage = schema['x-multipleOf-message'] ?? errorMessage
  const multipleOfErrorArg =
    isPresent(multipleOfMessage) && multipleOfMessage !== '' ? `,${error(multipleOfMessage)}` : ''
  const multipleOf =
    typeof schema.multipleOf === 'number'
      ? `.multipleOf(${schema.multipleOf}${multipleOfErrorArg})`
      : undefined
  const innerChain = [base, minimum, exclusiveMinimum, maximum, exclusiveMaximum, multipleOf]
    .filter((v) => v !== undefined)
    .join('')
  return wirePipe ? `z.coerce.number(${baseErrorArg}).pipe(${innerChain})` : innerChain
}
