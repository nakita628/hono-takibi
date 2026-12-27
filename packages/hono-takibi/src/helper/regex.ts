import { escapeRegexLiteral } from '../utils/index.js'

/** A UTF-16 half named by a pattern: an escape of one, `\uD83D`, or one with no other half beside it. */
const UTF16_HALF = /\\u[dD][89a-fA-F][0-9a-fA-F]{2}|[\uD800-\uDFFF]/u

/**
 * A `.` outside a character class, where it is any character: without the flag `u` it
 * takes one UTF-16 half of a character above U+FFFF. Inside a class it is a full stop.
 */
const DOT = /^(?:\\[\s\S]|\[(?:\\[\s\S]|[^\]\\])*\]|[^.\\[])*\./u

/**
 * What else lets a pattern tell half of a character from a whole one. Without the flag `u`
 * a negated class, `\D`, `\W` and `\S` take one UTF-16 half, and `\B` and a negative
 * lookaround hold between two halves. `\p{..}` and `\u{..}` mean what they say only with
 * it, and a character above U+FFFF is made of two halves. A class range that ends above
 * the halves and starts below them, `[\x00-\uFFFF]`, holds every half; one that starts
 * above them too, `[ｦ-ﾟ]`, holds none. Each escape is read after an even number of
 * backslashes, so `\\D` is not taken for `\D`.
 */
const HALVES =
  /(?:^|[^\\])(?:\\\\)*(?:\[\^|\\[DWSBPp]|\\u\{|\(\?<?!)|[\u{10000}-\u{10FFFF}]|(?<!(?<!\\)(?:\\\\)*\\u[e-fE-F][0-9a-fA-F]{3}|[\uE000-\uFFFF])-(?:\\u[e-fE-F][0-9a-fA-F]{3}|[\uE000-\uFFFF])/u

/**
 * A `pattern` as the JavaScript regex literal that stands for it, `/source/flags`, or
 * `undefined` when no literal can. A leading inline flag group, `(?i)` / `(?s)` / `(?m)`
 * (PCRE, which JavaScript has not), becomes the flag; a PCRE hex escape in braces,
 * `\x{FFFF}`, becomes `\uFFFF`, or `\u{10FFFF}` above the BMP (#386); a legacy octal escape,
 * `\000`, becomes `\x00` (#408).
 * What is left is compiled once here: a pattern JavaScript rejects (`(?x)`, a possessive
 * quantifier) would otherwise be written into a literal that keeps the whole file from
 * parsing (#370).
 * Every place that writes a pattern into the generated code writes this literal, whatever
 * schema the pattern is on (#748): `new RegExp('<pattern>')` reads none of the above, and
 * throws while a request is validated where a literal would not have been written at all.
 * An empty pattern is `/(?:)/`, as `RegExp.prototype.source` spells it: `//` is a comment.
 *
 * JSON Schema reads a pattern with Unicode support (2020-12 §6.4), which is the flag `u`:
 * `.`, a class and a quantifier see a character above U+FFFF, `𠮷` or an emoji, as the one
 * character it is, where without `u` they see its two UTF-16 halves, and a class range
 * above U+FFFF compiles at all (#749). The literal has the flag where that changes what
 * the pattern matches, see {@link DOT} and {@link HALVES}; any other pattern is written as
 * it was.
 * With the flag, three readings are tried, in this order:
 *
 * 1. The pattern as it is, with `u`.
 * 2. `u` refuses what a pattern may hold without it, most of all an escaped character
 *    that needs no escape (`\-` outside a class, `\_`, `\@`). A pattern that compiles
 *    without `u` is tried again with those escapes written as the characters they stand
 *    for, see {@link withoutIdentityEscapes}.
 * 3. The pattern without `u`, as before #749: what `u` still refuses (`\A`, a `{` that
 *    opens no quantifier, `[\w-.]`) keeps the reading it had. A pattern that only `u` can
 *    read, `\p{..}` or a hex escape above U+FFFF, is never written without it.
 *
 * A pattern that names a UTF-16 half itself, `[\uD800-\uDBFF][\uDC00-\uDFFF]`, is written
 * for an engine that matches halves, and matches nothing above U+FFFF once `u` puts the
 * halves together: it keeps the third reading.
 *
 * A literal with a flag is one whose pattern the document has to state: what the document
 * derives from `.regex()` is the source followed by `/` and the flags, see `wrap`.
 *
 * @example
 * regexLiteral('^[a-z0-9-]+$') // '/^[a-z0-9-]+$/'
 * regexLiteral('^.{1,3}$') // '/^.{1,3}$/u'
 * regexLiteral('(?i)^(pay|details)$') // '/^(pay|details)$/i'
 * regexLiteral('^[\\x00-\\x{FFFF}]*$') // '/^[\\x00-\\uFFFF]*$/u'
 * regexLiteral('[^/:|\\000-\\037]+') // '/[^\\/:|\\x00-\\x1f]+/u'
 * regexLiteral('^[^\\-\\_]$') // '/^[^\\-_]$/u'
 * regexLiteral('^.\\Aa$') // '/^.\\Aa$/'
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
  const flags = [...new Set(letters.split(''))].join('')
  // The flag changes what a pattern matches only where the pattern can tell half of a
  // character from a whole one. A pattern with neither names its characters one by one,
  // none of them above U+FFFF, and matches the same strings with the flag and without.
  // The one exception is left as it was: with the flag `i`, the flag `u` folds case as
  // Unicode does, and `[a-z]` would take `ſ` and the Kelvin sign too.
  if ((DOT.test(source) || HALVES.test(source)) && !UTF16_HALF.test(source)) {
    const unicode = literalOf(source, `${flags}u`)
    if (unicode !== undefined) return unicode
    if (literalOf(source, flags) !== undefined) {
      const rewritten = literalOf(withoutIdentityEscapes(source), `${flags}u`)
      if (rewritten !== undefined) return rewritten
    }
  }
  return literalOf(source, hex.astral || /\\[pP]\{/u.test(source) ? `${flags}u` : flags)
}

/** The literal of a source under these flags, or `undefined` when JavaScript does not compile it. */
function literalOf(source: string, flags: string) {
  try {
    return `/${source === '' ? '(?:)' : escapeRegexLiteral(source)}/${new RegExp(source, flags).flags}`
  } catch {
    return undefined
  }
}

/** What `u` lets a backslash stand before, beside `-` inside a class: a letter or a digit is an escape of its own, the rest is syntax. */
const UNICODE_ESCAPABLE = /[A-Za-z0-9^$\\.*+?()[\]{}|/]/u

/**
 * The source of a pattern that compiles without `u`, with every escape `u` refuses on a
 * character that needs none written as that character: `\-` outside a class is `-`, `\_` is
 * `_`. Without `u` such an escape is the character itself (Annex B), so the pattern says
 * the same. Two escapes stay, since the character alone would say something else: `\-`
 * inside a class, where a bare `-` is a range (and `u` takes the escape), and `\,` after
 * `{` and digits, where a bare `,` would make a quantifier of `{1\,2}`. A letter and a
 * digit stay as well: `\A` or `\h` is no escape in JavaScript and something else in the
 * engine the pattern was written for, so it is left to the reading without `u`.
 */
function withoutIdentityEscapes(source: string) {
  let out = ''
  let inClass = false
  let i = 0
  while (i < source.length) {
    const char = source[i] ?? ''
    if (char === '\\') {
      const escaped = source[i + 1] ?? ''
      const isKept =
        escaped === '' ||
        UNICODE_ESCAPABLE.test(escaped) ||
        (escaped === '-' && inClass) ||
        (escaped === ',' && !inClass && /\{[0-9]+$/u.test(out))
      out += isKept ? source.slice(i, i + 2) : escaped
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
