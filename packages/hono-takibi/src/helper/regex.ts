import { escapeRegexLiteral } from '../utils/index.js'

/**
 * A `pattern` as the JavaScript regex literal that stands for it, `/source/flags`, or
 * `undefined` when no literal can. A leading inline flag group, `(?i)` / `(?s)` / `(?m)`
 * (PCRE, which JavaScript has not), becomes the flag; a PCRE hex escape in braces,
 * `\x{FFFF}`, becomes `\uFFFF`, or `\u{10FFFF}` with `u` above the BMP (#386); `\p{..}` asks
 * for `u`; a legacy octal escape, `\000`, becomes `\x00` (#408).
 * What is left is compiled once here: a pattern JavaScript rejects (`(?x)`, a possessive
 * quantifier) would otherwise be written into a literal that keeps the whole file from
 * parsing (#370).
 * Every place that writes a pattern into the generated code writes this literal, whatever
 * schema the pattern is on (#748): `new RegExp('<pattern>')` reads none of the above, and
 * throws while a request is validated where a literal would not have been written at all.
 * An empty pattern is `/(?:)/`, as `RegExp.prototype.source` spells it: `//` is a comment.
 *
 * @example
 * regexLiteral('(?i)^(pay|details)$') // '/^(pay|details)$/i'
 * regexLiteral('^[\\x00-\\x{FFFF}]*$') // '/^[\\x00-\\uFFFF]*$/'
 * regexLiteral('[^/:|\\000-\\037]+') // '/[^\\/:|\\x00-\\x1f]+/'
 * regexLiteral('') // '/(?:)/'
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
    return `/${source === '' ? '(?:)' : escapeRegexLiteral(source)}/${new RegExp(source, flags).flags}`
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
    const char = source[i] ?? ''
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
