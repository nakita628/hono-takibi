import { describe, expect, it } from 'vite-plus/test'

import { regexLiteral } from './regex.js'

describe('regex', () => {
  // regexLiteral (#370): a PCRE inline flag group becomes the flag; what does not compile is not written
  describe('regexLiteral', () => {
    it.concurrent('moves a leading inline flag group into the flags', () => {
      expect(regexLiteral('(?i)^(pay|details)$')).toBe('/^(pay|details)$/i')
      expect(regexLiteral('(?ims)a')).toBe('/a/ims')
      expect(regexLiteral('(?ii)a')).toBe('/a/i')
    })

    it.concurrent('asks for u where a Unicode property escape is used', () => {
      expect(regexLiteral('\\p{L}+')).toBe('/\\p{L}+/u')
      expect(regexLiteral('(?i)\\p{L}+')).toBe('/\\p{L}+/iu')
    })

    // #386: a PCRE hex escape in braces is the character it names, not `x{`
    it.concurrent('writes a hex escape in braces as a Unicode escape', () => {
      expect(regexLiteral(String.raw`^[\x00-\x{FFFF}]*$`)).toBe(String.raw`/^[\x00-\uFFFF]*$/`)
      expect(regexLiteral(String.raw`\x{41}\x{1F600}`)).toBe(String.raw`/\u0041\u{1F600}/u`)
      expect(regexLiteral(String.raw`(?i)\x{e9}`)).toBe(String.raw`/\u00E9/i`)
      // an escaped backslash before `x{` is a backslash, and what follows it is text
      expect(regexLiteral(String.raw`\\x{41}`)).toBe(String.raw`/\\x{41}/`)
      // no character has a code above U+10FFFF
      expect(regexLiteral(String.raw`\x{110000}`)).toBeUndefined()
    })

    // #408: a legacy octal escape is the character it names, which TypeScript spells in hex
    it.concurrent('writes an octal escape as a hex escape', () => {
      expect(regexLiteral(String.raw`[^/:|\000-\037]+`)).toBe(String.raw`/[^\/:|\x00-\x1f]+/`)
      expect(regexLiteral(String.raw`\377\40\7`)).toBe(String.raw`/\xff\x20\x07/`)
      // `\400` is `\40` and a `0`; `\08` is NUL and an `8`
      expect(regexLiteral(String.raw`\400\08`)).toBe(String.raw`/\x200\x008/`)
      // a backreference names a group that is there; past the count it is an octal escape
      expect(regexLiteral(String.raw`(a)\1\2`)).toBe(String.raw`/(a)\1\x02/`)
      expect(regexLiteral(String.raw`(?:a)(?<n>b)(?<=c)\1\2`)).toBe(
        String.raw`/(?:a)(?<n>b)(?<=c)\1\x02/`,
      )
      // inside a class there is no backreference
      expect(regexLiteral(String.raw`(a)[\1]`)).toBe(String.raw`/(a)[\x01]/`)
      // `\0` alone, `\8` and `\9`, and an escaped backslash before digits are left alone
      expect(regexLiteral(String.raw`\0\8\9\\12`)).toBe(String.raw`/\0\8\9\\12/`)
    })

    it.concurrent('answers undefined for what JavaScript cannot compile', () => {
      expect(regexLiteral('(?x)^a b$')).toBeUndefined()
      expect(regexLiteral('a++')).toBeUndefined()
      expect(regexLiteral('(?i)^(pay|details$')).toBeUndefined()
      expect(regexLiteral('[')).toBeUndefined()
      // an inline flag group anywhere but at the start, and a Python named group
      expect(regexLiteral('^a(?i)b$')).toBeUndefined()
      expect(regexLiteral('(?P<year>[0-9]{4})')).toBeUndefined()
    })

    it.concurrent('leaves a plain pattern as it is, with no flags', () => {
      expect(regexLiteral('^[0-9A-Z_]+$')).toBe('/^[0-9A-Z_]+$/')
      // a group that is not an inline flag group is part of the pattern
      expect(regexLiteral('(?:a|b)c')).toBe('/(?:a|b)c/')
      expect(regexLiteral('(?<name>a)')).toBe('/(?<name>a)/')
    })

    // The literal is what is written into the generated code, so it has to be one: a `/`
    // would end it, a line break would break it, and nothing between the slashes is a comment.
    it.concurrent('writes a literal the generated code can hold', () => {
      expect(regexLiteral('^a/b$')).toBe(String.raw`/^a\/b$/`)
      // a `/` the document already escaped is not escaped twice
      expect(regexLiteral(String.raw`^a\/b$`)).toBe(String.raw`/^a\/b$/`)
      expect(regexLiteral('^a\nb$')).toBe(String.raw`/^a\nb$/`)
      expect(regexLiteral('')).toBe('/(?:)/')
      expect(regexLiteral('(?i)')).toBe('/(?:)/i')
    })
  })
})
