import { describe, expect, it } from 'vite-plus/test'

import { regexLiteral } from './regex.js'

describe('regex', () => {
  // regexLiteral (#370): a PCRE inline flag group becomes the flag; what does not compile is not written
  describe('regexLiteral', () => {
    it.concurrent('moves a leading inline flag group into the flags', () => {
      expect(regexLiteral('(?i)^(pay|details)$')).toStrictEqual({
        source: '^(pay|details)$',
        flags: 'i',
      })
      expect(regexLiteral('(?ims)a')).toStrictEqual({ source: 'a', flags: 'ims' })
      expect(regexLiteral('(?ii)a')).toStrictEqual({ source: 'a', flags: 'i' })
    })

    it.concurrent('asks for u where a Unicode property escape is used', () => {
      expect(regexLiteral('\\p{L}+')).toStrictEqual({ source: '\\p{L}+', flags: 'u' })
      expect(regexLiteral('(?i)\\p{L}+')).toStrictEqual({ source: '\\p{L}+', flags: 'iu' })
    })

    // #386: a PCRE hex escape in braces is the character it names, not `x{`
    it.concurrent('writes a hex escape in braces as a Unicode escape', () => {
      expect(regexLiteral(String.raw`^[\x00-\x{FFFF}]*$`)).toStrictEqual({
        source: String.raw`^[\x00-\uFFFF]*$`,
        flags: '',
      })
      expect(regexLiteral(String.raw`\x{41}\x{1F600}`)).toStrictEqual({
        source: String.raw`\u0041\u{1F600}`,
        flags: 'u',
      })
      expect(regexLiteral(String.raw`(?i)\x{e9}`)).toStrictEqual({
        source: String.raw`\u00E9`,
        flags: 'i',
      })
      // an escaped backslash before `x{` is a backslash, and what follows it is text
      expect(regexLiteral(String.raw`\\x{41}`)).toStrictEqual({
        source: String.raw`\\x{41}`,
        flags: '',
      })
      // no character has a code above U+10FFFF
      expect(regexLiteral(String.raw`\x{110000}`)).toBeUndefined()
    })

    // #408: a legacy octal escape is the character it names, which TypeScript spells in hex
    it.concurrent('writes an octal escape as a hex escape', () => {
      expect(regexLiteral(String.raw`[^/:|\000-\037]+`)).toStrictEqual({
        source: String.raw`[^/:|\x00-\x1f]+`,
        flags: '',
      })
      expect(regexLiteral(String.raw`\377\40\7`)).toStrictEqual({
        source: String.raw`\xff\x20\x07`,
        flags: '',
      })
      // `\400` is `\40` and a `0`; `\08` is NUL and an `8`
      expect(regexLiteral(String.raw`\400\08`)).toStrictEqual({
        source: String.raw`\x200\x008`,
        flags: '',
      })
      // a backreference names a group that is there; past the count it is an octal escape
      expect(regexLiteral(String.raw`(a)\1\2`)).toStrictEqual({
        source: String.raw`(a)\1\x02`,
        flags: '',
      })
      expect(regexLiteral(String.raw`(?:a)(?<n>b)(?<=c)\1\2`)).toStrictEqual({
        source: String.raw`(?:a)(?<n>b)(?<=c)\1\x02`,
        flags: '',
      })
      // inside a class there is no backreference
      expect(regexLiteral(String.raw`(a)[\1]`)).toStrictEqual({
        source: String.raw`(a)[\x01]`,
        flags: '',
      })
      // `\0` alone, `\8` and `\9`, and an escaped backslash before digits are left alone
      expect(regexLiteral(String.raw`\0\8\9\\12`)).toStrictEqual({
        source: String.raw`\0\8\9\\12`,
        flags: '',
      })
    })

    it.concurrent('answers undefined for what JavaScript cannot compile', () => {
      expect(regexLiteral('(?x)^a b$')).toBeUndefined()
      expect(regexLiteral('a++')).toBeUndefined()
      expect(regexLiteral('(?i)^(pay|details$')).toBeUndefined()
      expect(regexLiteral('[')).toBeUndefined()
    })

    it.concurrent('leaves a plain pattern as it is, with no flags', () => {
      expect(regexLiteral('^[0-9A-Z_]+$')).toStrictEqual({ source: '^[0-9A-Z_]+$', flags: '' })
      // a group that is not an inline flag group is part of the pattern
      expect(regexLiteral('(?:a|b)c')).toStrictEqual({ source: '(?:a|b)c', flags: '' })
      expect(regexLiteral('(?<name>a)')).toStrictEqual({ source: '(?<name>a)', flags: '' })
    })
  })
})
