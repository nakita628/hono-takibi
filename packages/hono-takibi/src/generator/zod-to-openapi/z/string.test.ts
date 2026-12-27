import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'
import { describe, expect, it } from 'vite-plus/test'
import { z } from 'zod'

import { fmt } from '../../../format/index.js'
import type { Schema } from '../../../openapi/index.js'
import { string } from './string.js'

describe('string', () => {
  it.concurrent.each<[Schema, string]>([
    [{ type: 'string' }, 'z.string()'],
    [{ type: 'string', minLength: 1, maxLength: 10 }, 'z.string().min(1).max(10)'],
    [{ type: 'string', pattern: '^\\w+$' }, 'z.string().regex(/^\\w+$/)'],
    [{ type: 'string', format: 'email' }, 'z.email()'],
    [{ type: 'string', format: 'uuid' }, 'z.uuid()'],
    [{ type: 'string', format: 'uuidv4' }, 'z.uuidv4()'],
    [{ type: 'string', format: 'uuidv7' }, 'z.uuidv7()'],
    [{ type: 'string', format: 'uri' }, 'z.url()'],
    [{ type: 'string', format: 'url' }, 'z.url()'],
    [{ type: 'string', format: 'emoji' }, 'z.emoji()'],
    [{ type: 'string', format: 'base64' }, 'z.base64()'],
    [{ type: 'string', format: 'nanoid' }, 'z.nanoid()'],
    [{ type: 'string', format: 'cuid' }, 'z.cuid()'],
    [{ type: 'string', format: 'cuid2' }, 'z.cuid2()'],
    [{ type: 'string', format: 'ulid' }, 'z.ulid()'],
    [{ type: 'string', format: 'ipv4' }, 'z.ipv4()'],
    [{ type: 'string', format: 'ipv6' }, 'z.ipv6()'],
    [{ type: 'string', format: 'cidrv4' }, 'z.cidrv4()'],
    [{ type: 'string', format: 'cidrv6' }, 'z.cidrv6()'],
    [{ type: 'string', format: 'date' }, 'z.iso.date()'],
    [
      { type: 'string', format: 'time' },
      'z.string().regex(/^(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d(?:\\.\\d+)?)?(?:Z|[+-](?:[01]\\d|2[0-3]):[0-5]\\d)?$/)',
    ],
    [{ type: 'string', format: 'time', 'x-isoOffset': false }, 'z.iso.time()'],
    [{ type: 'string', format: 'date-time' }, 'z.iso.datetime({offset:true})'],
    [{ type: 'string', format: 'duration' }, 'z.iso.duration()'],
    [{ type: 'string', format: 'binary' }, 'z.file()'],
    // `z.toLowerCase()` and friends are checks, not schemas — they belong on a string.
    [{ type: 'string', format: 'toLowerCase' }, 'z.string().toLowerCase()'],
    [{ type: 'string', format: 'toUpperCase' }, 'z.string().toUpperCase()'],
    [{ type: 'string', format: 'trim' }, 'z.string().trim()'],
    [{ type: 'string', format: 'jwt' }, 'z.jwt()'],
  ])('string(%o) → %s', (input, expected) => {
    expect(string(input)).toBe(expected)
  })

  describe('x-error-message', () => {
    it.concurrent.each<[Schema, string]>([
      [
        { type: 'string', format: 'email', 'x-error-message': 'メール不正' },
        'z.email({error:"メール不正"})',
      ],
      [
        { type: 'string', format: 'uuid', 'x-error-message': 'Invalid UUID' },
        'z.uuid({error:"Invalid UUID"})',
      ],
      [
        { type: 'string', format: 'uri', 'x-error-message': 'Invalid URL' },
        'z.url({error:"Invalid URL"})',
      ],
      [
        { type: 'string', format: 'ipv4', 'x-error-message': 'Invalid IPv4' },
        'z.ipv4({error:"Invalid IPv4"})',
      ],
      // A transform format now sits on a real `z.string()`, so the message reaches the
      // type check the same way it does for a formatless string.
      [
        { type: 'string', format: 'toLowerCase', 'x-error-message': 'applied' },
        'z.string({error:"applied"}).toLowerCase()',
      ],
      [
        { type: 'string', format: 'toUpperCase', 'x-error-message': 'applied' },
        'z.string({error:"applied"}).toUpperCase()',
      ],
      [
        { type: 'string', format: 'trim', 'x-error-message': 'applied' },
        'z.string({error:"applied"}).trim()',
      ],
      // x-error-message on base z.string() (no format)
      [{ type: 'string', 'x-error-message': '文字列必須' }, 'z.string({error:"文字列必須"})'],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('x-pattern-message', () => {
    it.concurrent.each<[Schema, string]>([
      [
        { type: 'string', pattern: '^[a-z]+$', 'x-pattern-message': '小文字のみ' },
        'z.string().regex(/^[a-z]+$/,{error:"小文字のみ"})',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('x-length-message (Zod .length() chainable)', () => {
    it.concurrent.each<[Schema, string]>([
      // alone → emits .length()
      [
        { type: 'string', minLength: 5, maxLength: 5, 'x-length-message': '5文字' },
        'z.string().length(5,{error:"5文字"})',
      ],
      // fixed length wins: x-length-message overrides x-minLength-message / x-maxLength-message
      [
        {
          type: 'string',
          minLength: 5,
          maxLength: 5,
          'x-length-message': '固定長エラー',
          'x-minLength-message': 'min エラー',
          'x-maxLength-message': 'max エラー',
        },
        'z.string().length(5,{error:"固定長エラー"})',
      ],
      // No x-length-message → existing behavior
      [{ type: 'string', minLength: 3, maxLength: 20 }, 'z.string().min(3).max(20)'],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('x-minLength-message / x-maxLength-message', () => {
    it.concurrent.each<[Schema, string]>([
      // x-minimum-message on .min()
      [
        { type: 'string', minLength: 1, 'x-minLength-message': '1文字以上' },
        'z.string().min(1,{error:"1文字以上"})',
      ],
      // x-maximum-message on .max()
      [
        { type: 'string', maxLength: 100, 'x-maxLength-message': '100文字以下' },
        'z.string().max(100,{error:"100文字以下"})',
      ],
      // both
      [
        {
          type: 'string',
          minLength: 3,
          maxLength: 20,
          'x-minLength-message': '3文字以上',
          'x-maxLength-message': '20文字以下',
        },
        'z.string().min(3,{error:"3文字以上"}).max(20,{error:"20文字以下"})',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('x-error-message fallback to chain slots (precedence contract)', () => {
    // openapi/index.ts contract: `x-<keyword>-message` > `x-error-message` > Zod default.
    // Locks the 4-case precedence for string min / max / pattern / length slots.
    it.concurrent.each<[Schema, string]>([
      // 1) x-error-message only → flows into .min() / .max() / .regex() / .length()
      [
        { type: 'string', minLength: 3, 'x-error-message': 'common' },
        'z.string({error:"common"}).min(3,{error:"common"})',
      ],
      [
        { type: 'string', maxLength: 10, 'x-error-message': 'common' },
        'z.string({error:"common"}).max(10,{error:"common"})',
      ],
      [
        { type: 'string', pattern: '^[a-z]+$', 'x-error-message': 'common' },
        'z.string({error:"common"}).regex(/^[a-z]+$/,{error:"common"})',
      ],
      [
        { type: 'string', minLength: 5, maxLength: 5, 'x-error-message': 'common' },
        'z.string({error:"common"}).length(5,{error:"common"})',
      ],
      // 2) Per-keyword message only → keyword slot, no fallback noise on z.string()
      [
        { type: 'string', minLength: 3, 'x-minLength-message': 'min only' },
        'z.string().min(3,{error:"min only"})',
      ],
      // 3) Both → per-keyword wins, x-error-message stays on z.string() type slot
      [
        {
          type: 'string',
          minLength: 3,
          'x-error-message': 'common',
          'x-minLength-message': 'min wins',
        },
        'z.string({error:"common"}).min(3,{error:"min wins"})',
      ],
      [
        {
          type: 'string',
          pattern: '^[a-z]+$',
          'x-error-message': 'common',
          'x-pattern-message': 'pattern wins',
        },
        'z.string({error:"common"}).regex(/^[a-z]+$/,{error:"pattern wins"})',
      ],
      // 4) Neither → no message attached anywhere
      [{ type: 'string', minLength: 3 }, 'z.string().min(3)'],
      [{ type: 'string', pattern: '^[a-z]+$' }, 'z.string().regex(/^[a-z]+$/)'],
      // Symmetric coverage: every chain slot must show both `per-keyword wins`
      // and `keyword-only` so a future copy-paste that omits the fallback in
      // one slot fails loudly.
      // maxLength
      [
        {
          type: 'string',
          maxLength: 10,
          'x-error-message': 'common',
          'x-maxLength-message': 'max wins',
        },
        'z.string({error:"common"}).max(10,{error:"max wins"})',
      ],
      [
        { type: 'string', maxLength: 10, 'x-maxLength-message': 'max only' },
        'z.string().max(10,{error:"max only"})',
      ],
      // length (fixed length: minLength === maxLength)
      [
        { type: 'string', minLength: 5, maxLength: 5, 'x-length-message': 'len only' },
        'z.string().length(5,{error:"len only"})',
      ],
      [
        {
          type: 'string',
          minLength: 5,
          maxLength: 5,
          'x-error-message': 'common',
          'x-length-message': 'len wins',
        },
        'z.string({error:"common"}).length(5,{error:"len wins"})',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('combined x-* extensions', () => {
    it.concurrent.each<[Schema, string]>([
      [
        {
          type: 'string',
          format: 'email',
          minLength: 5,
          maxLength: 100,
          'x-error-message': 'メール不正',
          'x-minLength-message': '5文字以上',
          'x-maxLength-message': '100文字以下',
        },
        'z.email({error:"メール不正"}).min(5,{error:"5文字以上"}).max(100,{error:"100文字以下"})',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('multi-constraint combinations', () => {
    it.concurrent.each<[Schema, string]>([
      // minLength + pattern (no format)
      [
        { type: 'string', minLength: 3, pattern: '^[a-z]+$' },
        'z.string().regex(/^[a-z]+$/).min(3)',
      ],
      // maxLength + pattern
      [{ type: 'string', maxLength: 50, pattern: '^\\w+$' }, 'z.string().regex(/^\\w+$/).max(50)'],
      // minLength + maxLength + pattern
      [
        { type: 'string', minLength: 1, maxLength: 100, pattern: '^[A-Z]' },
        'z.string().regex(/^[A-Z]/).min(1).max(100)',
      ],
      // format + pattern
      [
        { type: 'string', format: 'email', pattern: '^.+@example\\.com$' },
        'z.email().regex(/^.+@example\\.com$/u)',
      ],
      // format + minLength
      [{ type: 'string', format: 'uuid', minLength: 36 }, 'z.uuid().min(36)'],
      // format + fixed length
      [{ type: 'string', format: 'nanoid', minLength: 21, maxLength: 21 }, 'z.nanoid().length(21)'],
      // format + pattern + minLength + maxLength with all messages
      [
        {
          type: 'string',
          format: 'uri',
          pattern: '^https://',
          minLength: 10,
          maxLength: 2000,
          'x-error-message': 'URL不正',
          'x-pattern-message': 'httpsのみ',
          'x-minLength-message': '10文字以上',
          'x-maxLength-message': '2000文字以下',
        },
        'z.url({error:"URL不正"}).regex(/^https:\\/\\//,{error:"httpsのみ"}).min(10,{error:"10文字以上"}).max(2000,{error:"2000文字以下"})',
      ],
      // transform format + minLength
      [{ type: 'string', format: 'trim', minLength: 1 }, 'z.string().trim().min(1)'],
      // transform format + pattern
      [
        { type: 'string', format: 'toLowerCase', pattern: '^[a-z]+$' },
        'z.string().toLowerCase().regex(/^[a-z]+$/)',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('additional formats', () => {
    it.concurrent.each<[Schema, string]>([
      // formats not in initial test list
      [{ type: 'string', format: 'uuidv6' }, 'z.uuidv6()'],
      [{ type: 'string', format: 'base64url' }, 'z.base64url()'],
      [{ type: 'string', format: 'hex' }, 'z.hex()'],
      [{ type: 'string', format: 'mac' } as any, 'z.mac()'],
      [{ type: 'string', format: 'creditCard' }, 'z.creditCard()'],
      [{ type: 'string', format: 'iban' }, 'z.iban()'],
      [{ type: 'string', format: 'currencyCode' }, 'z.currencyCode()'],
      [{ type: 'string', format: 'ksuid' }, 'z.ksuid()'],
      [{ type: 'string', format: 'xid' }, 'z.xid()'],
      // `z.slugify()` is a check like `z.trim()`, so it hangs off a string
      [{ type: 'string', format: 'slugify' }, 'z.string().slugify()'],
      // unknown format falls back to z.string()
      [{ type: 'string', format: 'unknown-format' } as any, 'z.string()'],
      // empty format string falls back to z.string()
      [{ type: 'string', format: '' } as any, 'z.string()'],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('x-trim / x-toLowerCase / x-toUpperCase / x-normalize (P1)', () => {
    it.concurrent.each<[Schema, string]>([
      // single transform
      [{ type: 'string', 'x-trim': true }, 'z.string().trim()'],
      [{ type: 'string', 'x-toLowerCase': true }, 'z.string().toLowerCase()'],
      [{ type: 'string', 'x-toUpperCase': true }, 'z.string().toUpperCase()'],
      [{ type: 'string', 'x-normalize': 'NFC' }, 'z.string().normalize("NFC")'],
      [{ type: 'string', 'x-normalize': 'NFKC' }, 'z.string().normalize("NFKC")'],
      // chained: trim → case → normalize
      [
        { type: 'string', 'x-trim': true, 'x-toLowerCase': true },
        'z.string().trim().toLowerCase()',
      ],
      [
        { type: 'string', 'x-trim': true, 'x-toLowerCase': true, 'x-normalize': 'NFC' },
        'z.string().trim().toLowerCase().normalize("NFC")',
      ],
      // combined with validation format → uses pipe pattern so transforms run
      // before validation (canonical input normalization).
      [
        { type: 'string', format: 'email', 'x-trim': true, 'x-toLowerCase': true },
        'z.string().trim().toLowerCase().pipe(z.email())',
      ],
      [{ type: 'string', format: 'uuid', 'x-trim': true }, 'z.string().trim().pipe(z.uuid())'],
      // combined with length: pre-validation transforms run BEFORE refinements
      [
        { type: 'string', minLength: 1, maxLength: 100, 'x-trim': true },
        'z.string().trim().min(1).max(100)',
      ],
      // idempotent: format:"trim" + x-trim → single .trim() via base, no extra
      [{ type: 'string', format: 'trim', 'x-trim': true }, 'z.string().trim()'],
      [
        { type: 'string', format: 'toLowerCase', 'x-toLowerCase': true },
        'z.string().toLowerCase()',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('x-lowercase / x-uppercase (validation, distinct from transforms)', () => {
    it.concurrent.each<[Schema, string]>([
      // single validation
      [{ type: 'string', 'x-lowercase': true }, 'z.string().lowercase()'],
      [{ type: 'string', 'x-uppercase': true }, 'z.string().uppercase()'],
      // coexist with the *transform* extensions: input is mapped first, then
      // the validation enforces the case constraint.
      [
        { type: 'string', 'x-toLowerCase': true, 'x-lowercase': true },
        'z.string().toLowerCase().lowercase()',
      ],
      [
        { type: 'string', 'x-toUpperCase': true, 'x-uppercase': true },
        'z.string().toUpperCase().uppercase()',
      ],
      // coexist with length constraints — validation comes after refinements
      [
        { type: 'string', minLength: 1, maxLength: 10, 'x-lowercase': true },
        'z.string().min(1).max(10).lowercase()',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('x-coerce (P1)', () => {
    it.concurrent.each<[Schema, string]>([
      // bare coerce
      [{ type: 'string', 'x-coerce': true }, 'z.coerce.string()'],
      // coerce + date
      [{ type: 'string', format: 'date-time', 'x-coerce': true }, 'z.coerce.date()'],
      [{ type: 'string', format: 'date', 'x-coerce': true }, 'z.coerce.date()'],
      // coerce + error message
      [
        { type: 'string', 'x-coerce': true, 'x-error-message': '文字列必須' },
        'z.coerce.string({error:"文字列必須"})',
      ],
      [
        { type: 'string', format: 'date-time', 'x-coerce': true, 'x-error-message': '日付不正' },
        'z.coerce.date({error:"日付不正"})',
      ],
      // coerce + transforms
      [
        { type: 'string', 'x-coerce': true, 'x-trim': true, 'x-toLowerCase': true },
        'z.coerce.string().trim().toLowerCase()',
      ],
      // coerce + x-required-message: requiredMessage dropped (unreachable under coerce)
      [
        {
          type: 'string',
          'x-coerce': true,
          'x-required-message': '必須です',
          'x-error-message': '文字列必須',
        },
        'z.coerce.string({error:"文字列必須"})',
      ],
      [
        {
          type: 'string',
          format: 'date-time',
          'x-coerce': true,
          'x-required-message': '必須です',
          'x-error-message': '日付不正',
        },
        'z.coerce.date({error:"日付不正"})',
      ],
      // coerce + x-required-message only (no x-error-message) → completely dropped
      [{ type: 'string', 'x-coerce': true, 'x-required-message': '必須です' }, 'z.coerce.string()'],
      [
        {
          type: 'string',
          format: 'date',
          'x-coerce': true,
          'x-required-message': '必須です',
        },
        'z.coerce.date()',
      ],
      // coerce ignored for non-date format (out of P1 scope, base unchanged)
      [{ type: 'string', format: 'email', 'x-coerce': true }, 'z.email()'],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('x-coerce + x-error-message + constraints', () => {
    it.concurrent.each<[Schema, string]>([
      [
        { type: 'string', 'x-coerce': true, minLength: 3, 'x-error-message': '文字列必須' },
        'z.coerce.string({error:"文字列必須"}).min(3,{error:"文字列必須"})',
      ],
      [
        { type: 'string', 'x-coerce': true, maxLength: 100, 'x-error-message': '文字列必須' },
        'z.coerce.string({error:"文字列必須"}).max(100,{error:"文字列必須"})',
      ],
      [
        {
          type: 'string',
          'x-coerce': true,
          pattern: '^[a-z]+$',
          'x-error-message': '文字列必須',
        },
        'z.coerce.string({error:"文字列必須"}).regex(/^[a-z]+$/,{error:"文字列必須"})',
      ],
      [
        {
          type: 'string',
          'x-coerce': true,
          minLength: 3,
          maxLength: 20,
          'x-error-message': '文字列必須',
        },
        'z.coerce.string({error:"文字列必須"}).min(3,{error:"文字列必須"}).max(20,{error:"文字列必須"})',
      ],
      [
        {
          type: 'string',
          'x-coerce': true,
          minLength: 3,
          'x-error-message': '文字列必須',
          'x-minLength-message': '3文字以上',
        },
        'z.coerce.string({error:"文字列必須"}).min(3,{error:"3文字以上"})',
      ],
      [
        {
          type: 'string',
          'x-coerce': true,
          minLength: 5,
          maxLength: 5,
          'x-error-message': '文字列必須',
        },
        'z.coerce.string({error:"文字列必須"}).length(5,{error:"文字列必須"})',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('regression: x-required-message unreachable under coerce', () => {
    it.concurrent('z.coerce.string(undefined) succeeds with "undefined" — error handler never runs', () => {
      const Schema = z.coerce.string({
        error: (issue) => (issue.input === undefined ? '必須です' : '文字列必須'),
      })
      const result = Schema.safeParse(undefined)
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe('undefined')
      }
    })
    it.concurrent('z.coerce.date(undefined) fails — but issue.input is Invalid Date, not undefined', () => {
      const Schema = z.coerce.date({
        error: (issue) => (issue.input === undefined ? '必須です' : '日付不正'),
      })
      const result = Schema.safeParse(undefined)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe('日付不正')
      }
    })
    it.concurrent('non-coerce preserves issue.input === undefined', () => {
      const Schema = z.string({
        error: (issue) => (issue.input === undefined ? '必須です' : '文字列必須'),
      })
      const result = Schema.safeParse(undefined)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe('必須です')
      }
    })
  })

  describe('x-emailPattern / x-uuidVersion / x-url* / x-iso* / x-mac* / x-jwt* / x-hash* (P1 format options)', () => {
    it.concurrent.each<[Schema, string]>([
      // email presets
      [
        { type: 'string', format: 'email', 'x-emailPattern': 'html5' },
        'z.email({pattern:z.regexes.html5Email})',
      ],
      [
        { type: 'string', format: 'email', 'x-emailPattern': 'rfc5322' },
        'z.email({pattern:z.regexes.rfc5322Email})',
      ],
      [
        { type: 'string', format: 'email', 'x-emailPattern': 'unicode' },
        'z.email({pattern:z.regexes.unicodeEmail})',
      ],
      // email + preset + error message
      [
        {
          type: 'string',
          format: 'email',
          'x-emailPattern': 'html5',
          'x-error-message': 'メール不正',
        },
        'z.email({pattern:z.regexes.html5Email,error:"メール不正"})',
      ],
      // uuid versions (v1/v2/v3/v5/v8 — non-dedicated formats)
      [{ type: 'string', format: 'uuid', 'x-uuidVersion': 'v8' }, 'z.uuid({version:"v8"})'],
      [{ type: 'string', format: 'uuid', 'x-uuidVersion': 'v1' }, 'z.uuid({version:"v1"})'],
      // url constraints
      [
        { type: 'string', format: 'uri', 'x-urlProtocol': '^https?$' },
        'z.url({protocol:/^https?$/})',
      ],
      [
        { type: 'string', format: 'uri', 'x-urlHostname': '^example\\.com$' },
        'z.url({hostname:/^example\\.com$/})',
      ],
      [{ type: 'string', format: 'uri', 'x-urlNormalize': true }, 'z.url({normalize:true})'],
      // url all three
      [
        {
          type: 'string',
          format: 'uri',
          'x-urlProtocol': '^https$',
          'x-urlHostname': '^example\\.com$',
          'x-urlNormalize': true,
        },
        'z.url({protocol:/^https$/,hostname:/^example\\.com$/,normalize:true})',
      ],
      // iso datetime options
      [
        { type: 'string', format: 'date-time', 'x-isoPrecision': 3 },
        'z.iso.datetime({precision:3,offset:true})',
      ],
      [{ type: 'string', format: 'date-time', 'x-isoOffset': false }, 'z.iso.datetime()'],
      [
        { type: 'string', format: 'date-time', 'x-isoOffset': true },
        'z.iso.datetime({offset:true})',
      ],
      [
        { type: 'string', format: 'date-time', 'x-isoLocal': true },
        'z.iso.datetime({offset:true,local:true})',
      ],
      [
        {
          type: 'string',
          format: 'date-time',
          'x-isoPrecision': 3,
          'x-isoOffset': true,
          'x-isoLocal': true,
        },
        'z.iso.datetime({precision:3,offset:true,local:true})',
      ],
      // iso time precision
      [
        { type: 'string', format: 'time', 'x-isoPrecision': 0 },
        'z.string().regex(/^(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:Z|[+-](?:[01]\\d|2[0-3]):[0-5]\\d)?$/)',
      ],
      [
        { type: 'string', format: 'time', 'x-isoPrecision': 0, 'x-isoOffset': false },
        'z.iso.time({precision:0})',
      ],
      // mac delimiter
      [{ type: 'string', format: 'mac', 'x-macDelimiter': ':' }, 'z.mac({delimiter:":"})'],
      [{ type: 'string', format: 'mac', 'x-macDelimiter': '-' }, 'z.mac({delimiter:"-"})'],
      // jwt alg
      [{ type: 'string', format: 'jwt', 'x-jwtAlg': 'HS256' }, 'z.jwt({alg:"HS256"})'],
      // hash (algo positional + enc option)
      [{ type: 'string', format: 'hash', 'x-hashAlg': 'sha256' }, 'z.hash("sha256")'],
      [
        { type: 'string', format: 'hash', 'x-hashAlg': 'sha256', 'x-hashEnc': 'hex' },
        'z.hash("sha256",{enc:"hex"})',
      ],
      [
        {
          type: 'string',
          format: 'hash',
          'x-hashAlg': 'sha512',
          'x-hashEnc': 'base64url',
          'x-error-message': 'ハッシュ不正',
        },
        'z.hash("sha512",{enc:"base64url",error:"ハッシュ不正"})',
      ],
      // e164 phone
      [{ type: 'string', format: 'e164' }, 'z.e164()'],
      // option + transforms chain
      [
        {
          type: 'string',
          format: 'email',
          'x-emailPattern': 'html5',
          'x-trim': true,
          'x-toLowerCase': true,
        },
        'z.string().trim().toLowerCase().pipe(z.email({pattern:z.regexes.html5Email}))',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('x-emailRegex (custom regex) / format: guid / x-includes / x-startsWith / x-endsWith (P1+P2)', () => {
    it.concurrent.each<[Schema, string]>([
      // custom email regex via x-emailRegex
      [
        { type: 'string', format: 'email', 'x-emailRegex': '^.+@example\\.com$' },
        'z.email({pattern:/^.+@example\\.com$/})',
      ],
      // x-emailRegex wins over x-emailPattern when both are set
      [
        {
          type: 'string',
          format: 'email',
          'x-emailPattern': 'html5',
          'x-emailRegex': '^.+@example\\.com$',
        },
        'z.email({pattern:/^.+@example\\.com$/})',
      ],
      // GUID format (RFC-lenient)
      [{ type: 'string', format: 'guid' }, 'z.guid()'],
      [
        { type: 'string', format: 'guid', 'x-error-message': 'GUID不正' },
        'z.guid({error:"GUID不正"})',
      ],
      // httpUrl and hostname formats
      [{ type: 'string', format: 'httpUrl' }, 'z.httpUrl()'],
      [{ type: 'string', format: 'hostname' }, 'z.hostname()'],
      [
        { type: 'string', format: 'httpUrl', 'x-error-message': 'HTTP URLのみ' },
        'z.httpUrl({error:"HTTP URLのみ"})',
      ],
      // mac with custom delimiter (any string now)
      [{ type: 'string', format: 'mac', 'x-macDelimiter': '.' }, 'z.mac({delimiter:"."})'],
      // P2 substring checks
      [{ type: 'string', 'x-includes': '@example.com' }, 'z.string().includes("@example.com")'],
      [{ type: 'string', 'x-startsWith': 'https://' }, 'z.string().startsWith("https://")'],
      [{ type: 'string', 'x-endsWith': '.test' }, 'z.string().endsWith(".test")'],
      // includes with special chars preserved exactly (no regex escape)
      [{ type: 'string', 'x-includes': '.foo()' }, 'z.string().includes(".foo()")'],
      // combined with length + transforms
      [
        {
          type: 'string',
          minLength: 1,
          maxLength: 100,
          'x-startsWith': 'foo',
          'x-trim': true,
        },
        'z.string().trim().min(1).max(100).startsWith("foo")',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  describe('edge cases', () => {
    it.concurrent.each<[Schema, string]>([
      // only minLength
      [{ type: 'string', minLength: 0 }, 'z.string().min(0)'],
      // only maxLength
      [{ type: 'string', maxLength: 0 }, 'z.string().max(0)'],
      // fixed length 0
      [{ type: 'string', minLength: 0, maxLength: 0 }, 'z.string().length(0)'],
      // fixed length 1
      [{ type: 'string', minLength: 1, maxLength: 1 }, 'z.string().length(1)'],
      // pattern with forward slashes (should be escaped)
      [
        { type: 'string', pattern: '^https://example\\.com/' },
        'z.string().regex(/^https:\\/\\/example\\.com\\//)',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  // The contentSchema decode failure (base64 + JSON) delegates its message to the Zod default:
  // `x-error-message` overrides it, otherwise the message field is omitted entirely. The
  // SyntaxError text (err.message) is kept in `params.cause` for debugging in both cases.
  describe('v0.13.0 contentSchema base64-json: x-error-message 上書き + params.cause 保全', () => {
    it.concurrent('A: x-error-message 指定時はメッセージを上書き', () => {
      const out = string({
        type: 'string',
        contentEncoding: 'base64',
        contentMediaType: 'application/json',
        contentSchema: { type: 'object', properties: { x: { type: 'string' } } },
        'x-error-message': 'デコード失敗',
      })
      expect(out).toBe(
        'z.base64().transform((val,ctx)=>{try{return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(val),(char)=>char.charCodeAt(0))))}catch(err){ctx.addIssue({code:"custom",message:"デコード失敗",params:{cause:err instanceof Error?err.message:String(err)}});return z.NEVER}}).pipe(z.object({x:z.string().exactOptional()}).openapi({"required":[]}))',
      )
    })

    it.concurrent('B: x-error-message 未指定時は message 省略 + params.cause 保全', () => {
      const out = string({
        type: 'string',
        contentEncoding: 'base64',
        contentMediaType: 'application/json',
        contentSchema: { type: 'object', properties: { x: { type: 'string' } } },
      })
      expect(out).toBe(
        'z.base64().transform((val,ctx)=>{try{return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(val),(char)=>char.charCodeAt(0))))}catch(err){ctx.addIssue({code:"custom",params:{cause:err instanceof Error?err.message:String(err)}});return z.NEVER}}).pipe(z.object({x:z.string().exactOptional()}).openapi({"required":[]}))',
      )
    })

    // Runtime check: the equivalent Zod schema is mirrored by hand in TS rather than evaluated
    // from the generated string, so no `new Function` / `eval` is introduced here.
    it.concurrent('C: ランタイム: x-error-message="M" 指定時、不正 base64 で issue.message === "M"', () => {
      const schema = z
        .base64()
        .transform((val, ctx) => {
          try {
            return JSON.parse(
              new TextDecoder().decode(Uint8Array.from(atob(val), (char) => char.charCodeAt(0))),
            )
          } catch (error) {
            // codegen emits message="M" alongside params.cause
            ctx.addIssue({
              code: 'custom',
              message: 'M',
              params: { cause: error instanceof Error ? error.message : String(error) },
            })
            return z.NEVER
          }
        })
        .pipe(z.object({ x: z.string().exactOptional() }))
      // Valid base64 but not JSON → enters the catch block.
      const invalidB64Json = Buffer.from('not-json', 'utf8').toString('base64')
      const result = schema.safeParse(invalidB64Json)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe('M')
      }
    })

    // `atob` yields a latin1 binary string; decoding it as text directly would turn "あ"
    // into "ã\x81\x82". The emitted TextDecoder round-trip must keep multibyte intact.
    it.concurrent('D: ランタイム: 非 ASCII (UTF-8 マルチバイト) の JSON ペイロードが化けない', () => {
      const schema = z
        .base64()
        .transform((val, ctx) => {
          try {
            return JSON.parse(
              new TextDecoder().decode(Uint8Array.from(atob(val), (char) => char.charCodeAt(0))),
            )
          } catch (error) {
            ctx.addIssue({
              code: 'custom',
              params: { cause: error instanceof Error ? error.message : String(error) },
            })
            return z.NEVER
          }
        })
        .pipe(z.object({ x: z.string() }))
      // base64 of '{"x":"あいう🔥"}' (UTF-8)
      const b64 = 'eyJ4Ijoi44GC44GE44GG8J+UpSJ9'
      const result = schema.safeParse(b64)
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toStrictEqual({ x: 'あいう🔥' })
      }
    })

    // `atob` rejects `-` / `_` (InvalidCharacterError) and base64url is unpadded, so the
    // emitted base64url path swaps the alphabet back before calling atob.
    it.concurrent('E: ランタイム: base64url (`-`/`_`、パディング無し) を atob でデコードできる', () => {
      const schema = z
        .base64url()
        .transform((val) =>
          new TextDecoder().decode(
            Uint8Array.from(atob(val.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
              c.charCodeAt(0),
            ),
          ),
        )
      // "~~~?/あ" → base64 "fn5+Py/jgYI=" → base64url "fn5-Py_jgYI" (both url-safe chars, no padding).
      const result = schema.safeParse('fn5-Py_jgYI')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe('~~~?/あ')
      }
    })
  })

  // #522: `z.string().pipe(<object>)` does not type-check, and the text never matches an object
  // schema. A JSON string is parsed before its contentSchema validates it. JSON Schema 2020-12
  // ignores contentSchema without a contentMediaType, and the bytes of a binary type are not an
  // instance a schema describes.
  describe('contentSchema without contentEncoding', () => {
    const parse =
      '.transform((val,ctx)=>{try{return JSON.parse(val)}catch(err){ctx.addIssue({code:"custom",params:{cause:err instanceof Error?err.message:String(err)}});return z.NEVER}})'
    it.concurrent.each<[Schema, string]>([
      [
        {
          type: 'string',
          contentMediaType: 'application/json',
          contentSchema: { $ref: '#/components/schemas/Payload' },
        },
        `z.string()${parse}.pipe(PayloadSchema)`,
      ],
      [
        {
          type: 'string',
          contentMediaType: 'application/vnd.api+json',
          contentSchema: { type: 'object', properties: { x: { type: 'string' } } },
        },
        `z.string()${parse}.pipe(z.object({x:z.string().exactOptional()}).openapi({"required":[]}))`,
      ],
      // No contentSchema: the string stays a string.
      [{ type: 'string', contentMediaType: 'application/json' }, 'z.string()'],
      // A text media type validates the string itself.
      [
        {
          type: 'string',
          contentMediaType: 'text/plain',
          contentSchema: { type: 'string', maxLength: 3 },
        },
        'z.string().pipe(z.string().max(3))',
      ],
      // No contentMediaType: contentSchema is ignored.
      [{ type: 'string', contentSchema: { $ref: '#/components/schemas/Payload' } }, 'z.string()'],
      // Binary bytes: contentSchema is ignored.
      [
        {
          type: 'string',
          contentEncoding: 'base64',
          contentMediaType: 'image/png',
          contentSchema: { type: 'object' },
        },
        'z.base64().transform((val)=>Uint8Array.from(atob(val),(char)=>char.charCodeAt(0)))',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })

    it.concurrent('parses before validating at run time', () => {
      const schema = z
        .string()
        .transform((val, ctx) => {
          try {
            return JSON.parse(val)
          } catch (error) {
            ctx.addIssue({
              code: 'custom',
              params: { cause: error instanceof Error ? error.message : String(error) },
            })
            return z.NEVER
          }
        })
        .pipe(z.object({ type: z.string() }))
      expect(schema.parse('{"type":"a"}')).toStrictEqual({ type: 'a' })
      expect(schema.safeParse('{"type":1}').success).toBe(false)
      expect(schema.safeParse('not json').success).toBe(false)
    })
  })

  describe('edge case combinations', () => {
    it.concurrent.each<[Schema, string]>([
      // url + x-coerce → coerce ignored (only DATE_FORMATS accept coerce)
      [{ type: 'string', format: 'url', 'x-coerce': true }, 'z.url()'],
      // base64 + binary MIME → Uint8Array decode path (preserves raw bytes)
      [
        { type: 'string', contentEncoding: 'base64', contentMediaType: 'image/png' },
        'z.base64().transform((val)=>Uint8Array.from(atob(val),(char)=>char.charCodeAt(0)))',
      ],
      // base64url + text MIME → UTF-8 string decode path
      [
        { type: 'string', contentEncoding: 'base64url', contentMediaType: 'text/plain' },
        'z.base64url().transform((val)=>new TextDecoder().decode(Uint8Array.from(atob(val.replace(/-/g,"+").replace(/_/g,"/")),(char)=>char.charCodeAt(0))))',
      ],
      // contentEncoding: binary alone → falls through to plain z.string()
      [{ type: 'string', contentEncoding: 'binary' }, 'z.string()'],
      // hash format + x-codec → hashBase wins, codec is ignored
      [
        {
          type: 'string',
          format: 'hash',
          'x-hashAlg': 'sha256',
          'x-codec': 'z.codec(z.string(),z.string(),{decode:(v)=>v,encode:(v)=>v})',
        },
        'z.hash("sha256")',
      ],
      // email + x-normalize: NFKD → pre-validation transform via pipe
      [
        { type: 'string', format: 'email', 'x-normalize': 'NFKD' },
        'z.string().normalize("NFKD").pipe(z.email())',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  // #370: a PCRE inline flag group becomes the flag; what JavaScript cannot compile is not written
  describe('pattern as a JavaScript regex literal', () => {
    it.concurrent.each<[Schema, string]>([
      [{ type: 'string', pattern: '(?i)^(pay|details)$' }, 'z.string().regex(/^(pay|details)$/i)'],
      [{ type: 'string', pattern: '(?im)^a$' }, 'z.string().regex(/^a$/im)'],
      [{ type: 'string', pattern: '(?i)\\p{L}+' }, 'z.string().regex(/\\p{L}+/iu)'],
      // `(?x)` has no flag, and a possessive quantifier no JavaScript reading
      [{ type: 'string', pattern: '(?x)^a b$' }, 'z.string()'],
      [{ type: 'string', pattern: 'a++' }, 'z.string()'],
      [{ type: 'string', pattern: '(?i)^(pay|details$' }, 'z.string()'],
      // an empty pattern matches every string; `//` would start a comment (#748)
      [{ type: 'string', pattern: '' }, 'z.string().regex(/(?:)/)'],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  // #749: a pattern has the flag `u` where the flag changes what it matches. Without it a
  // character above U+FFFF is two to `.`, a negated class and a quantifier on them.
  describe('pattern with the flag u (#749)', () => {
    it.concurrent.each<[Schema, string]>([
      [{ type: 'string', pattern: '^[𠮷吉]田$' }, 'z.string().regex(/^[𠮷吉]田$/u)'],
      [{ type: 'string', pattern: '^.田$' }, 'z.string().regex(/^.田$/u)'],
      [
        { type: 'string', pattern: '^.{1,3}$', maxLength: 3 },
        'z.string().regex(/^.{1,3}$/u).max(3)',
      ],
      [{ type: 'string', pattern: '^[^/]+$' }, 'z.string().regex(/^[^\\/]+$/u)'],
      // a range above U+FFFF compiles only with `u`: the schema had no `.regex()` at all
      [{ type: 'string', pattern: '^[一-龠𠀀-𪛟]+$' }, 'z.string().regex(/^[一-龠𠀀-𪛟]+$/u)'],
      // beside the flag, an escape `u` refuses is written as the character it stands for
      [{ type: 'string', pattern: '^[^\\-\\_]$' }, 'z.string().regex(/^[^\\-_]$/u)'],
      [{ type: 'string', pattern: '^.+\\@.+$' }, 'z.string().regex(/^.+@.+$/u)'],
      // what `u` refuses and no rewrite mends keeps the literal without it
      [{ type: 'string', pattern: '^.{[a-z]+}$' }, 'z.string().regex(/^.{[a-z]+}$/)'],
      // a pattern that names UTF-16 halves is written for a reading without the flag
      [
        { type: 'string', pattern: '^(?:[\\uD800-\\uDBFF][\\uDC00-\\uDFFF])+$' },
        'z.string().regex(/^(?:[\\uD800-\\uDBFF][\\uDC00-\\uDFFF])+$/)',
      ],
      [
        { type: 'string', pattern: '^.田$', 'x-pattern-message': '姓は 2 文字' },
        'z.string().regex(/^.田$/u,{error:"姓は 2 文字"})',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })

    // A pattern that names characters below U+D800 one by one matches the same strings
    // with the flag and without: it is written as it was, escapes and all.
    it.concurrent.each<[Schema, string]>([
      [{ type: 'string', pattern: '^[a-z0-9-]+$' }, 'z.string().regex(/^[a-z0-9-]+$/)'],
      [{ type: 'string', pattern: '^[a-zA-Z0-9._-]+$' }, 'z.string().regex(/^[a-zA-Z0-9._-]+$/)'],
      [{ type: 'string', pattern: '^v\\d+\\.\\d+$' }, 'z.string().regex(/^v\\d+\\.\\d+$/)'],
      [{ type: 'string', pattern: '^\\d{3}\\-\\d{4}$' }, 'z.string().regex(/^\\d{3}\\-\\d{4}$/)'],
      [{ type: 'string', pattern: '^\\w+\\@\\w+$' }, 'z.string().regex(/^\\w+\\@\\w+$/)'],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })

    // The literal is one the formatter reads: a character above U+FFFF inside a class, a
    // range of two, and an escape written as its character.
    it.concurrent.each<[Schema, string]>([
      [
        { type: 'string', pattern: '^[𠮷吉]田$' },
        'export const X = z.string().regex(/^[𠮷吉]田$/u)\n',
      ],
      [
        { type: 'string', pattern: '^[一-龠𠀀-𪛟]+$' },
        'export const X = z.string().regex(/^[一-龠𠀀-𪛟]+$/u)\n',
      ],
      [
        { type: 'string', pattern: '^[^\\-\\_]$' },
        'export const X = z.string().regex(/^[^\\-_]$/u)\n',
      ],
    ])('fmt(string(%o)) is ok', async (input, expected) => {
      await expect(
        Effect.runPromise(
          Effect.provide(fmt(`export const X = ${string(input)}`), NodeFileSystem.layer),
        ),
      ).resolves.toBe(expected)
    })
  })

  describe('regex-literal injection hardening (x-* values escaped)', () => {
    it.concurrent.each<[Schema, string]>([
      [{ type: 'string', format: 'email', 'x-emailRegex': 'a/b' }, 'z.email({pattern:/a\\/b/})'],
      [{ type: 'string', format: 'uri', 'x-urlProtocol': 'a/b' }, 'z.url({protocol:/a\\/b/})'],
      [{ type: 'string', format: 'uri', 'x-urlHostname': 'a/b' }, 'z.url({hostname:/a\\/b/})'],
      // A slash after an escaped backslash is unescaped; the look-behind used to miss it.
      [
        { type: 'string', pattern: '(\\p{L}\\\\/);globalThis.pwned=true;(2)' },
        'z.string().regex(/(\\p{L}\\\\\\/);globalThis.pwned=true;(2)/u)',
      ],
    ])('string(%o) → %s', (input, expected) => {
      expect(string(input)).toBe(expected)
    })
  })

  // Correctness contract: a forward slash is legal in a JSON Schema `pattern`
  // (ECMA-262 source) and in the url/email x-* regex values. The generated
  // code must stay valid TypeScript — the slash must not terminate the emitted
  // `/.../ ` literal. Verifies the formatted output fmt accepts and returns.
  describe('forward slash in regex value yields valid TypeScript (fmt accepts)', () => {
    it.concurrent.each<[Schema, string]>([
      [
        { type: 'string', pattern: '\\d{4}/\\d{2}/\\d{2}' },
        `export const X = z.string().regex(/\\d{4}\\/\\d{2}\\/\\d{2}/)\n`,
      ],
      [
        { type: 'string', format: 'email', 'x-emailRegex': '^[a-z]+@a/b$' },
        `export const X = z.email({ pattern: /^[a-z]+@a\\/b$/ })\n`,
      ],
      [
        { type: 'string', format: 'uri', 'x-urlProtocol': 'ht/tps?' },
        `export const X = z.url({ protocol: /ht\\/tps?/ })\n`,
      ],
      [
        { type: 'string', format: 'uri', 'x-urlHostname': 'a/b' },
        `export const X = z.url({ hostname: /a\\/b/ })\n`,
      ],
      [
        { type: 'string', pattern: '^a\\\\/b$' },
        `export const X = z.string().regex(/^a\\\\\\/b$/)\n`,
      ],
      [{ type: 'string', pattern: 'a\nb' }, `export const X = z.string().regex(/a\\nb/)\n`],
      [{ type: 'string', pattern: 'a\\' }, 'export const X = z.string()\n'],
    ])('fmt(string(%o)) is ok', async (input, expected) => {
      await expect(
        Effect.runPromise(
          Effect.provide(fmt(`export const X = ${string(input)}`), NodeFileSystem.layer),
        ),
      ).resolves.toBe(expected)
    })
  })
})

describe('string format:hash without x-hashAlg (z.string fallback)', () => {
  it.concurrent.each<[Schema, string]>([
    [{ type: 'string', format: 'hash' }, 'z.string()'],
    [{ type: 'string', format: 'hash', 'x-error-message': 'bad' }, 'z.string({error:"bad"})'],
  ])('string(%o) → %s', (input, expected) => {
    expect(string(input)).toBe(expected)
  })
})

describe('string pattern with unicode property escapes (/u flag)', () => {
  it.concurrent.each<[Schema, string]>([
    [{ type: 'string', pattern: '\\p{L}+' }, 'z.string().regex(/\\p{L}+/u)'],
    [{ type: 'string', pattern: '\\p{Lu}\\p{Ll}+' }, 'z.string().regex(/\\p{Lu}\\p{Ll}+/u)'],
    [{ type: 'string', pattern: '[a-z]+' }, 'z.string().regex(/[a-z]+/)'],
  ])('string(%o) → %s', (input, expected) => {
    expect(string(input)).toBe(expected)
  })

  // #413: `z.file()` has no `.regex()`; `maxLength` is the size of the file
  describe('format: binary', () => {
    // What `z.toJSONSchema()` writes for `z.file().min(1).max(1048576).mime("image/png")`
    it.concurrent('reads the size and the MIME type of a file as Zod writes them', () => {
      expect(
        string({
          type: 'string',
          format: 'binary',
          contentEncoding: 'binary',
          minLength: 1,
          maxLength: 1_048_576,
          contentMediaType: 'image/png',
        }),
      ).toBe('z.file().min(1).max(1048576).mime("image/png")')
      expect(string({ type: 'string', format: 'binary', contentEncoding: 'binary' })).toBe(
        'z.file()',
      )
    })
    it.concurrent('reads several MIME types from an anyOf of them, with a message', () => {
      expect(
        string({
          type: 'string',
          format: 'binary',
          anyOf: [{ contentMediaType: 'image/png' }, { contentMediaType: 'image/jpeg' }],
        }),
      ).toBe('z.file().mime(["image/png","image/jpeg"])')
      expect(
        string({
          type: 'string',
          format: 'binary',
          contentMediaType: 'application/pdf',
          'x-contentMediaType-message': 'PDF only',
        }),
      ).toBe('z.file().mime("application/pdf",{error:"PDF only"})')
    })
    it.concurrent('skips a pattern and keeps the length bound', () => {
      expect(string({ type: 'string', format: 'binary', pattern: '^.{1,5}', maxLength: 5 })).toBe(
        'z.file().max(5)',
      )
      // an encoded string is text: its pattern applies
      expect(
        string({ type: 'string', format: 'binary', contentEncoding: 'base64', pattern: '^a' }),
      ).toBe(
        'z.base64().transform((val)=>new TextDecoder().decode(Uint8Array.from(atob(val),(char)=>char.charCodeAt(0))))',
      )
    })
  })
})

// #430: the result of `.pipe()` has no `.max()` / `.min()` / `.regex()`
describe('format with a normalizing extension and string constraints', () => {
  it.concurrent.each<[Schema, string]>([
    [
      { type: 'string', format: 'email', maxLength: 254, 'x-trim': true },
      'z.string().trim().pipe(z.email().max(254))',
    ],
    [
      { type: 'string', format: 'email', maxLength: 254, 'x-toLowerCase': true },
      'z.string().toLowerCase().pipe(z.email().max(254))',
    ],
    [
      { type: 'string', format: 'email', minLength: 3, 'x-toUpperCase': true },
      'z.string().toUpperCase().pipe(z.email().min(3))',
    ],
    [
      { type: 'string', format: 'uuid', minLength: 36, maxLength: 36, 'x-normalize': 'NFC' },
      'z.string().normalize("NFC").pipe(z.uuid().length(36))',
    ],
    [
      { type: 'string', format: 'email', pattern: '^[a-z@.]+$', 'x-trim': true },
      'z.string().trim().pipe(z.email().regex(/^[a-z@.]+$/))',
    ],
    [
      {
        type: 'string',
        format: 'email',
        maxLength: 254,
        'x-trim': true,
        'x-error-message': 'bad',
      },
      'z.string().trim().pipe(z.email({error:"bad"}).max(254,{error:"bad"}))',
    ],
    [
      { type: 'string', format: 'email', 'x-startsWith': 'a', 'x-lowercase': true, 'x-trim': true },
      'z.string().trim().pipe(z.email().startsWith("a").lowercase())',
    ],
    // controls
    [{ type: 'string', format: 'email', maxLength: 254 }, 'z.email().max(254)'],
    [{ type: 'string', maxLength: 50, 'x-trim': true }, 'z.string().trim().max(50)'],
  ])('string(%o) → %s', (input, expected) => {
    expect(string(input)).toBe(expected)
  })
})

// #754: `x-normalize` was written with whatever it held. `String.prototype.normalize` throws a
// `RangeError` for a form it does not know, so `x-normalize: nfkc` made a schema that threw
// for every string. A document is not checked against the type of the extension, which is
// why the values below are cast. `zod-to-openapi/index.test.ts` runs values through the code
// these tests spell.
describe('x-normalize is written for the four forms alone (#754)', () => {
  it.concurrent.each<[Schema, string]>([
    [{ type: 'string', 'x-normalize': 'NFC' }, 'z.string().normalize("NFC")'],
    [{ type: 'string', 'x-normalize': 'NFD' }, 'z.string().normalize("NFD")'],
    [{ type: 'string', 'x-normalize': 'NFKC' }, 'z.string().normalize("NFKC")'],
    [{ type: 'string', 'x-normalize': 'NFKD' }, 'z.string().normalize("NFKD")'],
  ])('codegen: string(%o) → %s', (input, expected) => {
    expect(string(input)).toBe(expected)
  })

  it.concurrent.each<[unknown]>([
    ['nfkc'],
    ['Nfkc'],
    ['NFKX'],
    ['NFC '],
    [''],
    [true],
    [false],
    [1],
    [null],
    [['NFC']],
    [{ form: 'NFC' }],
  ])('codegen: x-normalize: %o is not written', (form) => {
    expect(string({ type: 'string', 'x-normalize': form } as unknown as Schema)).toBe('z.string()')
  })

  it.concurrent('codegen: the transforms and the keywords beside it are written', () => {
    expect(
      string({
        type: 'string',
        minLength: 2,
        'x-trim': true,
        'x-toLowerCase': true,
        'x-normalize': 'nfkc',
      } as unknown as Schema),
    ).toBe('z.string().trim().toLowerCase().min(2)')
  })

  // A format is piped behind the transforms that are read before it. Where the form is
  // none of the four there is nothing to read before the format.
  it.concurrent('codegen: a format is piped behind a form, and stands alone without one', () => {
    expect(string({ type: 'string', format: 'email', 'x-normalize': 'NFKC' })).toBe(
      'z.string().normalize("NFKC").pipe(z.email())',
    )
    expect(
      string({ type: 'string', format: 'email', 'x-normalize': 'nfkc' } as unknown as Schema),
    ).toBe('z.email()')
    expect(
      string({ type: 'string', format: 'email', 'x-normalize': '' } as unknown as Schema),
    ).toBe('z.email()')
  })
})
