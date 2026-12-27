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
      expect(regexLiteral(String.raw`\x{41}\x{1F600}`)).toBe(String.raw`/\u0041\u{1F600}/u`)
      expect(regexLiteral(String.raw`(?i)\x{e9}`)).toBe(String.raw`/\u00E9/i`)
      // an escaped backslash before `x{` is a backslash, and what follows it is text
      expect(regexLiteral(String.raw`\\x{41}`)).toBe(String.raw`/\\x{41}/`)
      // no character has a code above U+10FFFF
      expect(regexLiteral(String.raw`\x{110000}`)).toBeUndefined()
    })

    // #408: a legacy octal escape is the character it names, which TypeScript spells in hex
    it.concurrent('writes an octal escape as a hex escape', () => {
      expect(regexLiteral(String.raw`[/:|\000-\037]+`)).toBe(String.raw`/[\/:|\x00-\x1f]+/`)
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

  // #749: JSON Schema reads a pattern with Unicode support, which is the flag `u`. Without
  // it `.`, a negated class and a quantifier on them see a character above U+FFFF as its
  // two UTF-16 halves. The flag is written where it changes what the pattern matches.
  describe('regexLiteral: the flag u (#749)', () => {
    it.concurrent('reads a character above U+FFFF as one character', () => {
      expect(regexLiteral('^[𠮷吉]田$')).toBe('/^[𠮷吉]田$/u')
      expect(regexLiteral('^.田$')).toBe('/^.田$/u')
      expect(regexLiteral('^.{1,3}$')).toBe('/^.{1,3}$/u')
      expect(regexLiteral('(?i)^[𠮷a]$')).toBe('/^[𠮷a]$/iu')
      // a code point escape names a character only with `u`: without it, it is the text `u{1F600}`
      expect(regexLiteral(String.raw`^\u{1F600}+$`)).toBe(String.raw`/^\u{1F600}+$/u`)
    })

    // Without `u` the range does not compile, and the pattern had no literal at all.
    it.concurrent('writes a range above U+FFFF, which only u compiles', () => {
      expect(regexLiteral('^[一-龠𠀀-𪛟]+$')).toBe('/^[一-龠𠀀-𪛟]+$/u')
      expect(regexLiteral('^[😀-🙏]$')).toBe('/^[😀-🙏]$/u')
    })

    // What takes half of a character without the flag, or holds between two halves.
    it.concurrent.each<[string, string]>([
      ['^.+$', '/^.+$/u'],
      ['^[^/]+$', String.raw`/^[^\/]+$/u`],
      [String.raw`^\D+$`, String.raw`/^\D+$/u`],
      [String.raw`^\W+$`, String.raw`/^\W+$/u`],
      [String.raw`^\S+$`, String.raw`/^\S+$/u`],
      [String.raw`^[\s\S]{2}$`, String.raw`/^[\s\S]{2}$/u`],
      [String.raw`a\Bb`, String.raw`/a\Bb/u`],
      ['^(?!x)a$', '/^(?!x)a$/u'],
      ['^a(?<!x)$', '/^a(?<!x)$/u'],
      // a class range that starts below the halves and ends above them holds every half:
      // with `u` it holds no character above U+FFFF
      [String.raw`^[\x00-\x{FFFF}]*$`, String.raw`/^[\x00-\uFFFF]*$/u`],
      [String.raw`^[\u0020-\uFFFF]*$`, String.raw`/^[\u0020-\uFFFF]*$/u`],
      ['^[ -\uFFFD]*$', '/^[ -\uFFFD]*$/u'],
      ['^[ -～]+$', '/^[ -～]+$/u'],
      [String.raw`^[\u4E00-\uFF5A]+$`, String.raw`/^[\u4E00-\uFF5A]+$/u`],
      // `\\uFF10` is a backslash and the text `uFF10`: the range starts at `0`
      [String.raw`^[\\uFF10-\uFF19]$`, String.raw`/^[\\uFF10-\uFF19]$/u`],
      // an escaped backslash, then a `.` that is any character
      [String.raw`^\\.$`, String.raw`/^\\.$/u`],
      [String.raw`[^/:|\000-\037]+`, String.raw`/[^\/:|\x00-\x1f]+/u`],
    ])('regexLiteral(%j) → %s', (pattern, expected) => {
      expect(regexLiteral(pattern)).toBe(expected)
    })

    // A pattern that names its characters one by one, none of them above U+FFFF, matches
    // the same strings with the flag and without: it is written as it was.
    it.concurrent.each<[string, string]>([
      ['^[a-z0-9-]+$', '/^[a-z0-9-]+$/'],
      [String.raw`^\d{3}-\d{4}$`, String.raw`/^\d{3}-\d{4}$/`],
      [String.raw`^\w+\s\w+$`, String.raw`/^\w+\s\w+$/`],
      ['^[ぁ-んァ-ヶー一-龠]+$', '/^[ぁ-んァ-ヶー一-龠]+$/'],
      [String.raw`^[\u3040-\u309F]+$`, String.raw`/^[\u3040-\u309F]+$/`],
      ['^(?=a)a(?<=a)$', '/^(?=a)a(?<=a)$/'],
      [String.raw`^a\b$`, String.raw`/^a\b$/`],
      // a `.` that is a full stop: escaped, or inside a class
      [String.raw`^v\d+\.\d+$`, String.raw`/^v\d+\.\d+$/`],
      ['^[a-zA-Z0-9._-]+$', '/^[a-zA-Z0-9._-]+$/'],
      [String.raw`^[\w.+-]+@[\w-]+$`, String.raw`/^[\w.+-]+@[\w-]+$/`],
      // an escaped backslash, then a letter
      [String.raw`^\\D$`, String.raw`/^\\D$/`],
      // an escaped `[`, then `^`
      [String.raw`^\[^a$`, String.raw`/^\[^a$/`],
      // an escape `u` would refuse stays as the document has it
      [String.raw`^\d{3}\-\d{4}$`, String.raw`/^\d{3}\-\d{4}$/`],
      [String.raw`^[a-z]+\_[a-z]+$`, String.raw`/^[a-z]+\_[a-z]+$/`],
      // half-width katakana and full-width letters are above the halves, U+FF00 and up: a
      // character alone, and a range that starts there too, hold no half
      ['^[ｦ-ﾟ]+$', '/^[ｦ-ﾟ]+$/'],
      ['^[０-９Ａ-Ｚａ-ｚ]+$', '/^[０-９Ａ-Ｚａ-ｚ]+$/'],
      ['^[ァ-ヶー－]+$', '/^[ァ-ヶー－]+$/'],
      [String.raw`^[\uFF61-\uFF9F]+$`, String.raw`/^[\uFF61-\uFF9F]+$/`],
      [String.raw`^\uFF0D[\uE000-\uF8FF]$`, String.raw`/^\uFF0D[\uE000-\uF8FF]$/`],
      // `\\` is a backslash, and `\uFF10` after it the escape: the range starts above the halves
      [String.raw`^[\\\uFF10-\uFF19]$`, String.raw`/^[\\\uFF10-\uFF19]$/`],
    ])('regexLiteral(%j) → %s', (pattern, expected) => {
      expect(regexLiteral(pattern)).toBe(expected)
    })

    // With the flag `i`, `u` folds case as Unicode does: `[a-z]` would take `ſ` (U+017F) and
    // the Kelvin sign (U+212A). A pattern the flag changes in nothing else keeps the
    // folding it had; one that gets the flag for another reason gets both.
    it.concurrent('leaves the flag i alone', () => {
      expect(regexLiteral('(?i)^[a-z]+$')).toBe('/^[a-z]+$/i')
      expect(regexLiteral('(?i)^[a-z]+.$')).toBe('/^[a-z]+.$/iu')
    })

    // `u` refuses an escape on a character that needs none. Without `u` such an escape is
    // the character, so the character is what is written beside the flag.
    it.concurrent.each<[string, string]>([
      [String.raw`^[^\-\_]$`, String.raw`/^[^\-_]$/u`],
      [String.raw`^.+\@.+$`, '/^.+@.+$/u'],
      [String.raw`^\S+\-\S+$`, String.raw`/^\S+-\S+$/u`],
      // every ASCII character `u` takes no escape on, outside a class and inside one
      [String.raw`^.\ \!\"\#\%\&\'\,\-\:\;\<\=\>\@\_\`\~$`, '/^. !"#%&\',-:;<=>@_`~$/u'],
      [String.raw`^.[\ \!\"\#\%\&\'\,\:\;\<\=\>\@\_\`\~]$`, '/^.[ !"#%&\',:;<=>@_`~]$/u'],
      // a character outside ASCII, and one above U+FFFF
      ['^.\\é\\😀$', '/^.é😀$/u'],
      // a line break after a backslash is the line break
      ['^.\\\nb$', String.raw`/^.\nb$/u`],
      // beside a property escape, which only `u` reads
      [String.raw`^\p{L}+\-\p{L}+$`, String.raw`/^\p{L}+-\p{L}+$/u`],
    ])('regexLiteral(%j) → %s', (pattern, expected) => {
      expect(regexLiteral(pattern)).toBe(expected)
    })

    // An escape `u` takes is kept: the character alone would say something else, or the
    // same.
    it.concurrent.each<[string, string]>([
      // inside a class `-` alone is a range, and `u` takes the escape there
      [String.raw`^[^\w\-.]+$`, String.raw`/^[^\w\-.]+$/u`],
      [String.raw`^.[a\-z]$`, String.raw`/^.[a\-z]$/u`],
      // syntax characters and `/`
      [
        String.raw`^.\^\$\\\.\*\+\?\(\)\[\]\{\}\|\/$`,
        String.raw`/^.\^\$\\\.\*\+\?\(\)\[\]\{\}\|\/$/u`,
      ],
      [String.raw`^[^\^\]\\]$`, String.raw`/^[^\^\]\\]$/u`],
    ])('regexLiteral(%j) → %s', (pattern, expected) => {
      expect(regexLiteral(pattern)).toBe(expected)
    })

    // What `u` refuses and no rewrite mends keeps the literal it had before #749.
    it.concurrent.each<[string, string]>([
      // a `{` that opens no quantifier
      ['^.{[a-z]+}$', '/^.{[a-z]+}$/'],
      ['^.{$', '/^.{$/'],
      // a `]` that closes no class
      ['^.]$', '/^.]$/'],
      // a class escape as the end of a range
      [String.raw`^[^\w-.]+$`, String.raw`/^[^\w-.]+$/`],
      // a letter JavaScript has no escape for: `\A` and `\z` are anchors elsewhere
      [String.raw`^\A.$`, String.raw`/^\A.$/`],
      [String.raw`^.\z`, String.raw`/^.\z/`],
      [String.raw`^[^\h]+$`, String.raw`/^[^\h]+$/`],
      // a quantifier on a lookahead
      ['^(?=.)*a$', '/^(?=.)*a$/'],
      // `{1\,2}` is the text `{1,2}`. With the escape gone it would be a quantifier, so the
      // escape stays, and `u` refuses the `{`.
      [String.raw`^.{1\,2}$`, String.raw`/^.{1\,2}$/`],
    ])('regexLiteral(%j) → %s', (pattern, expected) => {
      expect(regexLiteral(pattern)).toBe(expected)
    })

    // A pattern that names a UTF-16 half is written for an engine that matches halves:
    // with `u` the two halves of a character are one, and the pattern would match nothing
    // above U+FFFF.
    it.concurrent('keeps a pattern that names a UTF-16 half without u', () => {
      expect(regexLiteral(String.raw`^(?:[\uD800-\uDBFF][\uDC00-\uDFFF])+$`)).toBe(
        String.raw`/^(?:[\uD800-\uDBFF][\uDC00-\uDFFF])+$/`,
      )
      expect(regexLiteral(String.raw`^.\uD83D\uDE00$`)).toBe(String.raw`/^.\uD83D\uDE00$/`)
      expect(regexLiteral(String.raw`^.\x{D83D}\x{DE00}$`)).toBe(String.raw`/^.\uD83D\uDE00$/`)
    })

    // `\p{..}` and a hex escape above U+FFFF mean what they say only with `u`: a pattern
    // that has one and that `u` refuses has no literal, as before.
    it.concurrent('never writes without u what only u reads', () => {
      expect(regexLiteral(String.raw`\p{L}\A`)).toBeUndefined()
      expect(regexLiteral(String.raw`\x{1F600}\A`)).toBeUndefined()
      expect(regexLiteral(String.raw`^\p{L}{$`)).toBeUndefined()
    })
  })
})
