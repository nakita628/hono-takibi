import { parseSync } from 'oxc-parser'

import { ARROW_FUNCTION_PATTERN } from '../constants/index.js'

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
 * Builds the base `{error:...}` argument for a Zod v4 schema constructor when
 * either or both of `x-error-message` (type / generic) and `x-required-message`
 * (input is undefined) are present.
 *
 * Combined behavior uses Zod's issue-aware function form:
 * `{ error: (issue) => issue.input === undefined ? required : type }`.
 */
export function baseError(
  typeMessage: string | undefined | null,
  requiredMessage: string | undefined | null,
) {
  if (
    (requiredMessage === undefined || requiredMessage === null) &&
    (typeMessage === undefined || typeMessage === null)
  ) {
    return '' as const
  }
  if (
    (requiredMessage === undefined || requiredMessage === null) &&
    typeMessage !== undefined &&
    typeMessage !== null
  ) {
    return error(typeMessage)
  }
  if (
    requiredMessage !== undefined &&
    requiredMessage !== null &&
    (typeMessage === undefined || typeMessage === null)
  ) {
    return `{error:(issue)=>issue.input===undefined?${issueMessage(requiredMessage, 'issue')}:undefined}`
  }
  return `{error:(issue)=>issue.input===undefined?${issueMessage(requiredMessage ?? '', 'issue')}:${issueMessage(typeMessage ?? '', 'issue')}}`
}
