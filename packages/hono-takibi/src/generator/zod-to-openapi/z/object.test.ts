import { describe, expect, it } from 'vite-plus/test'
import { z } from 'zod'

import type { Schema } from '../../../openapi/index.js'
import { object } from './object.js'

describe('object', () => {
  it.concurrent.each<[Schema, string]>([
    [{ type: 'object' }, 'z.looseObject({})'],
    [
      { type: 'object', properties: { foo: { type: 'string' } }, required: ['foo'] },
      'z.object({foo:z.string()})',
    ],
    [
      {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['A', 'B', 'C'],
          },
        },
        required: ['type'],
        discriminator: {
          propertyName: 'type',
        },
      },
      'z.object({type:z.enum(["A","B","C"])})',
    ],
    [
      {
        type: 'object',
        properties: {
          test: {
            type: 'string',
          },
        },
        required: ['test'],
        additionalProperties: false,
      },
      'z.strictObject({test:z.string()})',
    ],
    [
      {
        type: 'object',
        properties: {
          test: {
            type: 'string',
          },
        },
        required: ['test'],
        additionalProperties: true,
      },
      'z.looseObject({test:z.string()})',
    ],
    [
      {
        type: 'object',
        properties: {
          test: {
            type: 'string',
          },
        },
      },
      'z.object({test:z.string().exactOptional()})',
    ],
  ])('object(%o) → %s', (input, expected) => {
    expect(object(input)).toBe(expected)
  })

  describe('x-minProperties-message / x-maxProperties-message', () => {
    it.concurrent.each<[Schema, string]>([
      [
        { type: 'object', minProperties: 1, 'x-minProperties-message': 'At least 1 property' },
        'z.looseObject({}).refine((val)=>Object.keys(val).length>=1,{error:"At least 1 property"})',
      ],
      [
        { type: 'object', maxProperties: 5, 'x-maxProperties-message': 'At most 5 properties' },
        'z.looseObject({}).refine((val)=>Object.keys(val).length<=5,{error:"At most 5 properties"})',
      ],
      [
        {
          type: 'object',
          minProperties: 1,
          maxProperties: 10,
          'x-minProperties-message': 'At least 1',
          'x-maxProperties-message': 'At most 10',
        },
        'z.looseObject({}).refine((val)=>Object.keys(val).length>=1,{error:"At least 1"}).refine((val)=>Object.keys(val).length<=10,{error:"At most 10"})',
      ],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  describe('x-dependentRequired-message', () => {
    it.concurrent.each<[Schema, string]>([
      // dependentRequired uses superRefine, emits per-dep issues with
      // path:[d]. x-dependentRequired-message overrides x-error-message.
      [
        {
          type: 'object',
          dependentRequired: { foo: ['bar'] },
          'x-error-message': 'オブジェクト必須',
          'x-dependentRequired-message': 'fooにはbarが必要',
        },
        `z.looseObject({}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"foo")){return}if(!Object.hasOwn(o,"bar")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["bar"],message:"fooにはbarが必要"})}})`,
      ],
      // x-dependentRequired-message alone (no x-error-message)
      [
        {
          type: 'object',
          dependentRequired: { foo: ['bar'] },
          'x-dependentRequired-message': 'fooにはbarが必要',
        },
        `z.looseObject({}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"foo")){return}if(!Object.hasOwn(o,"bar")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["bar"],message:"fooにはbarが必要"})}})`,
      ],
      // fallback: no x-dependentRequired-message → x-error-message used
      [
        {
          type: 'object',
          dependentRequired: { foo: ['bar'] },
          'x-error-message': 'エラー',
        },
        `z.looseObject({}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"foo")){return}if(!Object.hasOwn(o,"bar")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["bar"],message:"エラー"})}})`,
      ],
      // no message at all → the issue Zod has for a required key that is absent,
      // which the locale words (#755)
      [
        {
          type: 'object',
          dependentRequired: { foo: ['bar'] },
        },
        `z.looseObject({}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"foo")){return}if(!Object.hasOwn(o,"bar")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["bar"]})}})`,
      ],
      // multiple deps per key (foo requires both bar and baz)
      // each missing dep emits its own issue at path:[d]
      [
        {
          type: 'object',
          dependentRequired: { foo: ['bar', 'baz'] },
          'x-dependentRequired-message': '依存エラー',
        },
        `z.looseObject({}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"foo")){return}if(!Object.hasOwn(o,"bar")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["bar"],message:"依存エラー"})};if(!Object.hasOwn(o,"baz")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["baz"],message:"依存エラー"})}})`,
      ],
      // multiple dependentRequired entries
      [
        {
          type: 'object',
          dependentRequired: { foo: ['bar'], baz: ['qux'] },
          'x-dependentRequired-message': '依存エラー',
        },
        `z.looseObject({}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"foo")){return}if(!Object.hasOwn(o,"bar")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["bar"],message:"依存エラー"})}}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"baz")){return}if(!Object.hasOwn(o,"qux")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["qux"],message:"依存エラー"})}})`,
      ],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  describe('x-propertyNames-message / x-patternProperties-message', () => {
    it.concurrent.each<[Schema, string]>([
      // patternProperties + x-patternProperties-message
      // superRefine with closure-captured RegExp/Schema; the message
      // slot OVERRIDES inner sub-issue messages (path/code preserved).
      [
        {
          type: 'object',
          patternProperties: { '^S_': { type: 'string' } },
          'x-patternProperties-message': 'S_ prefixed keys must be strings',
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^S_/;const Schema=z.string();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path],message:"S_ prefixed keys must be strings"})}}}})',
      ],
      // record path (additionalProperties: Schema) + patternProperties + x-patternProperties-message
      // same superRefine pattern as object path
      [
        {
          type: 'object',
          additionalProperties: { type: 'number' },
          patternProperties: { '^x-': { type: 'string' } },
          'x-patternProperties-message': 'x- keys must be strings',
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const Schema=z.number();for(const [k,val] of Object.entries(o)){if(![/^x-/].some((p)=>p.test(k))){const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}}}).superRefine((o,ctx)=>{const regex=/^x-/;const Schema=z.string();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path],message:"x- keys must be strings"})}}}})',
      ],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  describe('x-propertyNames-message (with x-patternProperties-message)', () => {
    it.concurrent.each<[Schema, string]>([
      // x-propertyNames-message alone
      [
        {
          type: 'object',
          propertyNames: { pattern: '^[a-z]+$' },
          'x-propertyNames-message': 'キー名は小文字のみ',
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^[a-z]+$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k],message:"キー名は小文字のみ"})}}})',
      ],
      // x-propertyNames-message with enum
      [
        {
          type: 'object',
          propertyNames: { enum: ['a', 'b', 'c'] },
          'x-propertyNames-message': 'a,b,cのみ',
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const allowed=["a","b","c"];for(const k of Object.keys(o)){if(!allowed.includes(k)){ctx.addIssue({code:"custom",path:[k],message:"a,b,cのみ"})}}})',
      ],
      // x-propertyNames-message on record path
      [
        {
          type: 'object',
          additionalProperties: { type: 'string' },
          propertyNames: { pattern: '^[a-z]+$' },
          'x-propertyNames-message': 'キー名は小文字のみ',
        },
        'z.record(z.string(),z.string()).superRefine((o,ctx)=>{const regex=/^[a-z]+$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k],message:"キー名は小文字のみ"})}}})',
      ],
      // no message at all → no errorArg
      [
        {
          type: 'object',
          propertyNames: { pattern: '^[a-z]+$' },
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^[a-z]+$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k]})}}})',
      ],
      // propertyNames + patternProperties with separate messages
      [
        {
          type: 'object',
          propertyNames: { pattern: '^[a-z]+$' },
          patternProperties: { '^x-': { type: 'string' } },
          'x-patternProperties-message': 'x-の値は文字列のみ',
          'x-propertyNames-message': 'キー名は小文字のみ',
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^[a-z]+$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k],message:"キー名は小文字のみ"})}}}).superRefine((o,ctx)=>{const regex=/^x-/;const Schema=z.string();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path],message:"x-の値は文字列のみ"})}}}})',
      ],
      // object path with properties + propertyNames pattern
      [
        {
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
          propertyNames: { pattern: '^[a-z]+$' },
          'x-propertyNames-message': 'キー名は小文字英字のみ',
        },
        'z.looseObject({name:z.string()}).superRefine((o,ctx)=>{const regex=/^[a-z]+$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k],message:"キー名は小文字英字のみ"})}}})',
      ],
      // enum no message
      [
        {
          type: 'object',
          propertyNames: { enum: ['a', 'b'] },
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const allowed=["a","b"];for(const k of Object.keys(o)){if(!allowed.includes(k)){ctx.addIssue({code:"custom",path:[k]})}}})',
      ],
      // record path: no message
      [
        {
          type: 'object',
          additionalProperties: { type: 'string' },
          propertyNames: { pattern: '^[a-z]+$' },
        },
        'z.record(z.string(),z.string()).superRefine((o,ctx)=>{const regex=/^[a-z]+$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k]})}}})',
      ],
      // record path: propertyNames + patternProperties with separate messages
      [
        {
          type: 'object',
          additionalProperties: { type: 'number' },
          propertyNames: { pattern: '^[a-z_]+$' },
          patternProperties: { '^x_': { type: 'integer' } },
          'x-patternProperties-message': 'x_の値は整数のみ',
          'x-propertyNames-message': 'キー名は英小文字とアンダースコアのみ',
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const Schema=z.number();for(const [k,val] of Object.entries(o)){if(![/^x_/].some((p)=>p.test(k))){const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}}}).superRefine((o,ctx)=>{const regex=/^[a-z_]+$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k],message:"キー名は英小文字とアンダースコアのみ"})}}}).superRefine((o,ctx)=>{const regex=/^x_/;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path],message:"x_の値は整数のみ"})}}}})',
      ],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  describe('additionalProperties as schema (record type)', () => {
    it.concurrent.each<[Schema, string]>([
      // record with string values
      [
        { type: 'object', additionalProperties: { type: 'string' } },
        'z.record(z.string(),z.string())',
      ],
      // record with number values
      [
        { type: 'object', additionalProperties: { type: 'number' } },
        'z.record(z.string(),z.number())',
      ],
      // record with integer values
      [
        { type: 'object', additionalProperties: { type: 'integer' } },
        'z.record(z.string(),z.int())',
      ],
      // record with boolean values
      [
        { type: 'object', additionalProperties: { type: 'boolean' } },
        'z.record(z.string(),z.boolean())',
      ],
      // record with nested object values (inner required triggers .openapi)
      [
        {
          type: 'object',
          additionalProperties: {
            type: 'object',
            properties: { name: { type: 'string' } },
            required: ['name'],
          },
        },
        'z.record(z.string(),z.object({name:z.string()}).openapi({"required":["name"]}))',
      ],
      // record with array values
      [
        {
          type: 'object',
          additionalProperties: { type: 'array', items: { type: 'string' } },
        },
        'z.record(z.string(),z.array(z.string()))',
      ],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  describe('readonly modifier', () => {
    it.concurrent.each<[Schema, boolean | undefined, string]>([
      // readonly on simple object
      [
        {
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
        },
        true,
        'z.object({name:z.string()}).readonly()',
      ],
      // readonly on object with optional property
      [
        {
          type: 'object',
          properties: { name: { type: 'string' }, age: { type: 'integer' } },
          required: ['name'],
        },
        true,
        'z.object({name:z.string(),age:z.int().exactOptional()}).readonly()',
      ],
      // readonly on strict object
      [
        {
          type: 'object',
          properties: { id: { type: 'integer' } },
          required: ['id'],
          additionalProperties: false,
        },
        true,
        'z.strictObject({id:z.int()}).readonly()',
      ],
      // readonly on loose object
      [
        {
          type: 'object',
          properties: { id: { type: 'integer' } },
          required: ['id'],
          additionalProperties: true,
        },
        true,
        'z.looseObject({id:z.int()}).readonly()',
      ],
      // readonly on record type
      [
        { type: 'object', additionalProperties: { type: 'string' } },
        true,
        'z.record(z.string(),z.string()).readonly()',
      ],
      // readonly false should not add .readonly()
      [
        {
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
        },
        false,
        'z.object({name:z.string()})',
      ],
      // readonly undefined should not add .readonly()
      [
        {
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
        },
        undefined,
        'z.object({name:z.string()})',
      ],
    ])('object(%o, %s) → %s', (input, readonly, expected) => {
      expect(object(input, readonly === true ? { readonly: true } : undefined)).toBe(expected)
    })
  })

  describe('nested objects', () => {
    it.concurrent.each<[Schema, string]>([
      // nested object with required property (inner required triggers .openapi)
      [
        {
          type: 'object',
          properties: {
            address: {
              type: 'object',
              properties: {
                street: { type: 'string' },
                city: { type: 'string' },
              },
              required: ['street', 'city'],
            },
          },
          required: ['address'],
        },
        'z.object({address:z.object({street:z.string(),city:z.string()}).openapi({"required":["street","city"]})})',
      ],
      // nested object as optional property
      [
        {
          type: 'object',
          properties: {
            metadata: {
              type: 'object',
              properties: {
                key: { type: 'string' },
              },
            },
          },
        },
        'z.object({metadata:z.object({key:z.string().exactOptional()}).exactOptional().openapi({"required":[]})})',
      ],
      // multiple properties with mixed types (no inner required array)
      [
        {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            name: { type: 'string' },
            active: { type: 'boolean' },
            score: { type: 'number' },
            tags: { type: 'array', items: { type: 'string' } },
          },
          required: ['id', 'name'],
        },
        'z.object({id:z.int(),name:z.string(),active:z.boolean().exactOptional(),score:z.number().exactOptional(),tags:z.array(z.string()).exactOptional()})',
      ],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  describe('empty object', () => {
    it.concurrent.each<[Schema, string]>([
      // empty strict object
      [{ type: 'object', additionalProperties: false }, 'z.strictObject({})'],
      // empty loose object
      [{ type: 'object', additionalProperties: true }, 'z.looseObject({})'],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  describe('patternProperties + additionalProperties: false (#447)', () => {
    // JSON Schema 2020-12 §10.3.2.3: additionalProperties applies only to keys
    // matched by neither properties nor patternProperties. A strictObject base
    // rejects pattern-matched keys before the patternProperties superRefine can
    // see them, so the base must be looseObject and undeclared non-pattern keys
    // rejected in a superRefine instead.
    it.concurrent('codegen: pattern-only schema → looseObject + undeclared-key superRefine', () => {
      expect(
        object({
          type: 'object',
          patternProperties: { '^x-': { type: 'integer' } },
          additionalProperties: false,
        }),
      ).toBe(
        'z.looseObject({}).superRefine((o,ctx)=>{const keys=Object.keys(o).filter((k)=>![/^x-/].some((p)=>p.test(k)));if(keys.length>0){ctx.addIssue({code:"unrecognized_keys",keys,input:o})}}).superRefine((o,ctx)=>{const regex=/^x-/;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})',
      )
    })

    it.concurrent('codegen: declared properties stay allowed alongside pattern keys', () => {
      expect(
        object({
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
          patternProperties: { '^x-': { type: 'integer' } },
          additionalProperties: false,
        }),
      ).toBe(
        'z.looseObject({name:z.string()}).superRefine((o,ctx)=>{const keys=Object.keys(o).filter((k)=>!["name"].includes(k)&&![/^x-/].some((p)=>p.test(k)));if(keys.length>0){ctx.addIssue({code:"unrecognized_keys",keys,input:o})}}).superRefine((o,ctx)=>{const regex=/^x-/;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})',
      )
    })

    it.concurrent('codegen: x-additionalProperties-message rides the undeclared-key issue', () => {
      expect(
        object({
          type: 'object',
          patternProperties: { '^x-': { type: 'integer' } },
          additionalProperties: false,
          'x-additionalProperties-message': 'No extra keys',
        }),
      ).toBe(
        'z.looseObject({}).superRefine((o,ctx)=>{const keys=Object.keys(o).filter((k)=>![/^x-/].some((p)=>p.test(k)));if(keys.length>0){ctx.addIssue({code:"unrecognized_keys",keys,input:o,message:"No extra keys"})}}).superRefine((o,ctx)=>{const regex=/^x-/;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})',
      )
    })

    // Runtime checks: the equivalent Zod schema is mirrored by hand in TS rather
    // than evaluated from the generated string, so no `new Function` / `eval` is
    // introduced here (repo convention, see string.test.ts).
    const PatProps = z
      .looseObject({})
      .superRefine((o, ctx) => {
        const keys = Object.keys(o).filter(
          // oxlint-disable-next-line require-unicode-regexp -- mirrors the regex the generator emits
          (k) => ![/^x-/].some((p) => p.test(k)),
        )
        if (keys.length > 0) {
          ctx.addIssue({ code: 'unrecognized_keys', keys, input: o })
        }
      })
      .superRefine((o, ctx) => {
        // oxlint-disable-next-line require-unicode-regexp -- mirrors the regex the generator emits
        const regex = /^x-/
        const Schema = z.int()
        for (const [k, val] of Object.entries(o)) {
          // oxlint-disable-next-line typescript/prefer-string-starts-ends-with -- mirrors the emitted code verbatim
          if (!regex.test(k)) {
            continue
          }
          const result = Schema.safeParse(val)
          if (!result.success) {
            for (const issue of result.error.issues) {
              ctx.addIssue({ ...issue, path: [k, ...issue.path] })
            }
          }
        }
      })

    it.concurrent('runtime: { "x-a": 1 } passes', () => {
      expect(PatProps.safeParse({ 'x-a': 1 }).success).toBe(true)
    })

    it.concurrent('runtime: { "x-a": "s" } fails on the value type', () => {
      const result = PatProps.safeParse({ 'x-a': 's' })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues).toStrictEqual([
          {
            expected: 'number',
            code: 'invalid_type',
            path: ['x-a'],
            message: 'Invalid input: expected number, received string',
          },
        ])
      }
    })

    // #449: the issue is the one `z.strictObject` raises, so a schema reports an
    // undeclared key the same way whether or not it has patternProperties.
    it.concurrent('runtime: undeclared keys fail as strictObject reports them', () => {
      const result = PatProps.safeParse({ y: 1, 'x-a': 1, z: 2 })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues).toStrictEqual([
          {
            code: 'unrecognized_keys',
            keys: ['y', 'z'],
            path: [],
            message: 'Unrecognized keys: "y", "z"',
          },
        ])
        expect(result.error.issues).toStrictEqual(
          z.strictObject({}).safeParse({ y: 1, z: 2 }).error?.issues,
        )
      }
    })

    // #449: as on the strict path, x-error-message is not the message of an
    // undeclared key; only x-additionalProperties-message is.
    it.concurrent('codegen: x-error-message is not applied to undeclared keys', () => {
      expect(
        object({
          type: 'object',
          patternProperties: { '^x-': { type: 'integer' } },
          additionalProperties: false,
          'x-error-message': 'E',
        }),
      ).toBe(
        'z.looseObject({}).superRefine((o,ctx)=>{const keys=Object.keys(o).filter((k)=>![/^x-/].some((p)=>p.test(k)));if(keys.length>0){ctx.addIssue({code:"unrecognized_keys",keys,input:o})}}).superRefine((o,ctx)=>{const regex=/^x-/;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path],message:"E"})}}}})',
      )
    })

    it.concurrent('runtime: declared property + pattern key pass, undeclared key fails', () => {
      const WithDeclared = z
        .looseObject({ name: z.string() })
        .superRefine((o, ctx) => {
          const keys = Object.keys(o).filter(
            // oxlint-disable-next-line require-unicode-regexp -- mirrors the regex the generator emits
            (k) => !['name'].includes(k) && ![/^x-/].some((p) => p.test(k)),
          )
          if (keys.length > 0) {
            ctx.addIssue({ code: 'unrecognized_keys', keys, input: o })
          }
        })
        .superRefine((o, ctx) => {
          // oxlint-disable-next-line require-unicode-regexp -- mirrors the regex the generator emits
          const regex = /^x-/
          const Schema = z.int()
          for (const [k, val] of Object.entries(o)) {
            // oxlint-disable-next-line typescript/prefer-string-starts-ends-with -- mirrors the emitted code verbatim
            if (!regex.test(k)) {
              continue
            }
            const result = Schema.safeParse(val)
            if (!result.success) {
              for (const issue of result.error.issues) {
                ctx.addIssue({ ...issue, path: [k, ...issue.path] })
              }
            }
          }
        })
      expect(WithDeclared.safeParse({ name: 'a', 'x-1': 2 }).success).toBe(true)
      expect(WithDeclared.safeParse({ name: 'a', y: 1 }).success).toBe(false)
      expect(WithDeclared.safeParse({ name: 'a', 'x-1': 's' }).success).toBe(false)
    })
  })

  describe('patternProperties + schema-valued additionalProperties (#454)', () => {
    // JSON Schema 2020-12 §10.3.2.3: additionalProperties applies only to keys
    // matched by neither properties nor patternProperties. `z.record(z.string(), X)`
    // and `.catchall(X)` hold every undeclared key to X, the pattern-matched ones
    // among them, so the base is looseObject and the remaining keys are held to X
    // in a superRefine.
    it.concurrent('codegen: no properties → looseObject + additional-key superRefine', () => {
      expect(
        object({
          type: 'object',
          patternProperties: { '^x-': { type: 'integer' } },
          additionalProperties: { type: 'string' },
        }),
      ).toBe(
        'z.looseObject({}).superRefine((o,ctx)=>{const Schema=z.string();for(const [k,val] of Object.entries(o)){if(![/^x-/].some((p)=>p.test(k))){const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}}}).superRefine((o,ctx)=>{const regex=/^x-/;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})',
      )
    })

    it.concurrent('codegen: declared properties are not held to the additional schema', () => {
      expect(
        object({
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
          patternProperties: { '^x-': { type: 'integer' } },
          additionalProperties: { type: 'boolean' },
        }),
      ).toBe(
        'z.looseObject({name:z.string()}).superRefine((o,ctx)=>{const Schema=z.boolean();for(const [k,val] of Object.entries(o)){if(!["name"].includes(k)&&![/^x-/].some((p)=>p.test(k))){const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}}}).superRefine((o,ctx)=>{const regex=/^x-/;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})',
      )
    })

    it.concurrent('codegen: without patternProperties the record and the catchall stay', () => {
      expect(object({ type: 'object', additionalProperties: { type: 'string' } })).toBe(
        'z.record(z.string(),z.string())',
      )
      expect(
        object({
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
          additionalProperties: { type: 'string' },
        }),
      ).toBe('z.object({name:z.string()}).catchall(z.string())')
      expect(
        object({
          type: 'object',
          patternProperties: {},
          additionalProperties: { type: 'string' },
        }),
      ).toBe('z.record(z.string(),z.string())')
    })

    // Runtime checks: the emitted schema mirrored by hand (repo convention, no
    // `new Function` / `eval`).
    const Mixed = z
      .looseObject({ name: z.string() })
      .superRefine((o, ctx) => {
        const Schema = z.boolean()
        for (const [k, val] of Object.entries(o)) {
          // oxlint-disable-next-line require-unicode-regexp -- mirrors the regex the generator emits
          if (!['name'].includes(k) && ![/^x-/].some((p) => p.test(k))) {
            const result = Schema.safeParse(val)
            if (!result.success) {
              for (const issue of result.error.issues) {
                ctx.addIssue({ ...issue, path: [k, ...issue.path] })
              }
            }
          }
        }
      })
      .superRefine((o, ctx) => {
        // oxlint-disable-next-line require-unicode-regexp -- mirrors the regex the generator emits
        const regex = /^x-/
        const Schema = z.int()
        for (const [k, val] of Object.entries(o)) {
          // oxlint-disable-next-line typescript/prefer-string-starts-ends-with -- mirrors the emitted code verbatim
          if (!regex.test(k)) {
            continue
          }
          const result = Schema.safeParse(val)
          if (!result.success) {
            for (const issue of result.error.issues) {
              ctx.addIssue({ ...issue, path: [k, ...issue.path] })
            }
          }
        }
      })

    it.concurrent('runtime: a pattern key is held to its pattern schema alone', () => {
      expect(Mixed.safeParse({ name: 'a', 'x-a': 1 }).success).toBe(true)
      const result = Mixed.safeParse({ name: 'a', 'x-a': true })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues).toStrictEqual([
          {
            expected: 'number',
            code: 'invalid_type',
            path: ['x-a'],
            message: 'Invalid input: expected number, received boolean',
          },
        ])
      }
    })

    it.concurrent('runtime: a declared key is held to its own schema alone', () => {
      expect(Mixed.safeParse({ name: 'a' }).success).toBe(true)
      expect(Mixed.safeParse({ name: true }).success).toBe(false)
    })

    it.concurrent('runtime: any other key is held to the additional schema, as a catchall holds it', () => {
      expect(Mixed.safeParse({ name: 'a', y: true }).success).toBe(true)
      const result = Mixed.safeParse({ name: 'a', y: 1, 'x-a': 1 })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues).toStrictEqual([
          {
            expected: 'boolean',
            code: 'invalid_type',
            path: ['y'],
            message: 'Invalid input: expected boolean, received number',
          },
        ])
        expect(result.error.issues).toStrictEqual(
          z.object({ name: z.string() }).catchall(z.boolean()).safeParse({ name: 'a', y: 1 }).error
            ?.issues,
        )
      }
    })
  })

  // A pattern is written as the regex literal `regexLiteral` reads it as (#748). The pattern
  // text used to be handed to `new RegExp()`: `(?i)` threw while the object was parsed, and
  // `\p{L}` was compiled without the `u` flag.
  describe('a pattern is written as a regex literal (#748)', () => {
    it.concurrent.each<[Schema, string]>([
      // propertyNames: an inline flag becomes the flag
      [
        { type: 'object', propertyNames: { pattern: '(?i)^x-' } },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^x-/i;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k]})}}})',
      ],
      // propertyNames: a Unicode property asks for u
      [
        { type: 'object', propertyNames: { pattern: '^\\p{L}+$' } },
        String.raw`z.looseObject({}).superRefine((o,ctx)=>{const regex=/^\p{L}+$/u;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k]})}}})`,
      ],
      // propertyNames: a pattern no literal can stand for is not checked
      [{ type: 'object', propertyNames: { pattern: '(?x)^a b$' } }, 'z.looseObject({})'],
      // patternProperties: each pattern is its literal
      [
        {
          type: 'object',
          patternProperties: { '(?i)^x-': { type: 'string' }, '^\\p{L}+$': { type: 'integer' } },
        },
        String.raw`z.looseObject({}).superRefine((o,ctx)=>{const regex=/^x-/i;const Schema=z.string();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}}).superRefine((o,ctx)=>{const regex=/^\p{L}+$/u;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})`,
      ],
      // patternProperties: an entry whose pattern has no literal is not written
      [
        {
          type: 'object',
          patternProperties: { '(?x)^a b$': { type: 'string' }, '^y': { type: 'integer' } },
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^y/;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})',
      ],
      // beside additionalProperties: false, the keys a pattern matches are asked of the literals
      [
        {
          type: 'object',
          properties: { id: { type: 'integer' } },
          patternProperties: { '(?i)^x-': { type: 'string' } },
          additionalProperties: false,
        },
        'z.looseObject({id:z.int().exactOptional()}).superRefine((o,ctx)=>{const keys=Object.keys(o).filter((k)=>!["id"].includes(k)&&![/^x-/i].some((p)=>p.test(k)));if(keys.length>0){ctx.addIssue({code:"unrecognized_keys",keys,input:o})}}).superRefine((o,ctx)=>{const regex=/^x-/i;const Schema=z.string();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})',
      ],
      // beside a schema-valued additionalProperties
      [
        {
          type: 'object',
          patternProperties: { '(?i)^x-': { type: 'string' } },
          additionalProperties: { type: 'boolean' },
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const Schema=z.boolean();for(const [k,val] of Object.entries(o)){if(![/^x-/i].some((p)=>p.test(k))){const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}}}).superRefine((o,ctx)=>{const regex=/^x-/i;const Schema=z.string();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})',
      ],
      // an object whose patterns all lack a literal is written as one that has none
      [
        {
          type: 'object',
          patternProperties: { '(?x)^a b$': { type: 'string' } },
          additionalProperties: false,
        },
        'z.strictObject({})',
      ],
      [
        {
          type: 'object',
          patternProperties: { '(?x)^a b$': { type: 'string' } },
          additionalProperties: { type: 'boolean' },
        },
        'z.record(z.string(),z.boolean())',
      ],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  // A pattern has the flag `u` where the flag changes what it matches (#749): a key with a
  // character above U+FFFF is read as the one character it is, and a range above U+FFFF,
  // which only `u` compiles, is checked.
  describe('a pattern has the flag u where it changes the reading (#749)', () => {
    it.concurrent.each<[Schema, string]>([
      // propertyNames: `.` is one character of the key, whatever its code
      [
        { type: 'object', propertyNames: { pattern: '^.$' } },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^.$/u;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k]})}}})',
      ],
      // patternProperties: a range above U+FFFF had no literal, so the entry was left out
      [
        {
          type: 'object',
          patternProperties: { '^[😀-🙏]$': { type: 'integer' } },
          additionalProperties: false,
        },
        'z.looseObject({}).superRefine((o,ctx)=>{const keys=Object.keys(o).filter((k)=>![/^[😀-🙏]$/u].some((p)=>p.test(k)));if(keys.length>0){ctx.addIssue({code:"unrecognized_keys",keys,input:o})}}).superRefine((o,ctx)=>{const regex=/^[😀-🙏]$/u;const Schema=z.int();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})',
      ],
      // beside the flag, an escape `u` refuses is written as the character it stands for
      [
        { type: 'object', propertyNames: { pattern: '^[^\\-\\_]+$' } },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^[^\\-_]+$/u;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k]})}}})',
      ],
      // what `u` refuses and no rewrite mends keeps the literal without it
      [
        { type: 'object', propertyNames: { pattern: '^.{[a-z]+}$' } },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^.{[a-z]+}$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k]})}}})',
      ],
      // a pattern the flag changes nothing in is written as it was
      [
        { type: 'object', propertyNames: { pattern: '^x\\-[a-z]+$' } },
        'z.looseObject({}).superRefine((o,ctx)=>{const regex=/^x\\-[a-z]+$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k]})}}})',
      ],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  describe('combined x-* messages', () => {
    it.concurrent.each<[Schema, string]>([
      // all constraints with separate messages
      // dependentRequired uses superRefine, emits per-dep issue at path:[d]
      [
        {
          type: 'object',
          minProperties: 1,
          maxProperties: 10,
          propertyNames: { pattern: '^[a-z]+$' },
          dependentRequired: { email: ['name'] },
          'x-minProperties-message': '最低1つ',
          'x-maxProperties-message': '最大10',
          'x-propertyNames-message': 'キー名は小文字',
          'x-dependentRequired-message': 'emailにはnameが必要',
        },
        `z.looseObject({}).refine((val)=>Object.keys(val).length>=1,{error:"最低1つ"}).refine((val)=>Object.keys(val).length<=10,{error:"最大10"}).superRefine((o,ctx)=>{const regex=/^[a-z]+$/;for(const k of Object.keys(o)){if(!regex.test(k)){ctx.addIssue({code:"custom",path:[k],message:"キー名は小文字"})}}}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"email")){return}if(!Object.hasOwn(o,"name")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["name"],message:"emailにはnameが必要"})}})`,
      ],
      // x-error-message as fallback for dependentRequired, independent minProperties
      [
        {
          type: 'object',
          minProperties: 2,
          dependentRequired: { a: ['b'] },
          'x-error-message': 'オブジェクトエラー',
          'x-minProperties-message': '最低2つ必要',
        },
        `z.looseObject({}).refine((val)=>Object.keys(val).length>=2,{error:"最低2つ必要"}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"a")){return}if(!Object.hasOwn(o,"b")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["b"],message:"オブジェクトエラー"})}})`,
      ],
    ])('object(%o) → %s', (input, expected) => {
      expect(object(input)).toBe(expected)
    })
  })

  describe('combinator delegation', () => {
    it.concurrent('delegates oneOf to zodToOpenAPI', () => {
      expect(object({ oneOf: [{ type: 'string' }, { type: 'number' }] })).toBe(
        'z.xor([z.string(),z.number()])',
      )
    })

    it.concurrent('delegates anyOf to zodToOpenAPI', () => {
      expect(object({ anyOf: [{ type: 'string' }, { type: 'integer' }] })).toBe(
        'z.union([z.string(),z.int()])',
      )
    })

    it.concurrent('delegates allOf to zodToOpenAPI', () => {
      expect(
        object({
          allOf: [
            { type: 'object', properties: { a: { type: 'string' } } },
            { type: 'object', properties: { b: { type: 'number' } } },
          ],
        }),
      ).toBe(
        'z.object({a:z.string().exactOptional()}).openapi({"required":[]}).and(z.object({b:z.number().exactOptional()}).openapi({"required":[]}))',
      )
    })
  })
})

describe('object if/then/else split-branch (per-branch message override)', () => {
  it.concurrent('emits split if/else when x-then-message is present', () => {
    expect(
      object({
        type: 'object',
        if: { type: 'object', properties: { a: { type: 'string' } } },
        // oxlint-disable-next-line no-thenable -- JSON Schema `then` keyword as property name (essential)
        then: { type: 'object', properties: { b: { type: 'number' } } },
        else: { type: 'object', properties: { c: { type: 'boolean' } } },
        'x-then-message': 'then failed',
      }),
    ).toBe(
      `z.looseObject({}).superRefine((o,ctx)=>{const If=z.object({a:z.string().exactOptional()}).openapi({"required":[]});const ifOk=If.safeParse(o).success;if(ifOk){const Branch=z.object({b:z.number().exactOptional()}).openapi({"required":[]});if(!Branch){return}const result=Branch.safeParse(o);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:issue.path,message:"then failed"})}}}else{const Branch=z.object({c:z.boolean().exactOptional()}).openapi({"required":[]});if(!Branch){return}const result=Branch.safeParse(o);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:issue.path})}}}})`,
    )
  })

  it.concurrent('emits merged ternary branch when no per-branch message is present', () => {
    expect(
      object({
        type: 'object',
        if: { type: 'object', properties: { a: { type: 'string' } } },
        // oxlint-disable-next-line no-thenable -- JSON Schema `then` keyword as property name (essential)
        then: { type: 'object', properties: { b: { type: 'number' } } },
        else: { type: 'object', properties: { c: { type: 'boolean' } } },
      }),
    ).toBe(
      `z.looseObject({}).superRefine((o,ctx)=>{const If=z.object({a:z.string().exactOptional()}).openapi({"required":[]});const ifOk=If.safeParse(o).success;const Branch=ifOk?z.object({b:z.number().exactOptional()}).openapi({"required":[]}):z.object({c:z.boolean().exactOptional()}).openapi({"required":[]});if(!Branch){return}const result=Branch.safeParse(o);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:issue.path})}}})`,
    )
  })
})

// The refinement `x-properties-message` is written as, for the keys an object declares and a
// message as it is written.
const override = (keys: readonly string[], message: string) =>
  `.superRefine((_,ctx)=>{for(const issue of ctx.issues){const key=issue.path?.[0];if(typeof key==='string'&&${JSON.stringify(keys)}.includes(key)&&!(issue.path?.length===1&&issue.input===undefined)){Object.assign(issue,{message:${message}})}}},{when:()=>true})`

// #752: `x-properties-message` was written as the `error` of the object, which Zod asks
// about the issues the object raises itself. A value that is no object got the message,
// and a property that failed did not. It is written as a refinement now, which gives the
// message to every issue of a declared property. `zod-to-openapi/index.test.ts` runs
// values through the code these tests spell.
describe('x-properties-message (#752)', () => {
  it.concurrent('codegen: the schema of the issue, spelled out', () => {
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        'x-properties-message': 'meta.id must be a string',
      }),
    ).toBe(
      `z.object({id:z.string().exactOptional()}).superRefine((_,ctx)=>{for(const issue of ctx.issues){const key=issue.path?.[0];if(typeof key==='string'&&["id"].includes(key)&&!(issue.path?.length===1&&issue.input===undefined)){Object.assign(issue,{message:"meta.id must be a string"})}}},{when:()=>true})`,
    )
  })

  it.concurrent('codegen: the refinement names every declared key', () => {
    expect(
      object({
        type: 'object',
        required: ['a'],
        properties: { a: { type: 'string' }, b: { type: 'number' } },
        'x-properties-message': 'M',
      }),
    ).toBe(`z.object({a:z.string(),b:z.number().exactOptional()})${override(['a', 'b'], '"M"')}`)
    expect(
      object({
        type: 'object',
        properties: { 'a-b': { type: 'string' }, 'it"s': { type: 'string' } },
        'x-properties-message': 'M',
      }),
    ).toBe(
      `z.object({'a-b':z.string().exactOptional(),'it"s':z.string().exactOptional()})${override(['a-b', 'it"s'], '"M"')}`,
    )
  })

  // The `error` of the object is for the issues the object raises itself.
  it.concurrent('codegen: x-error-message stays the error of the object', () => {
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        'x-error-message': 'E',
        'x-properties-message': 'M',
      }),
    ).toBe(
      `z.object({id:z.string().exactOptional()},{error:(issue)=>issue.code==='unrecognized_keys'?undefined:"E"})${override(['id'], '"M"')}`,
    )
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        'x-error-message': 'E',
      }),
    ).toBe(
      `z.object({id:z.string().exactOptional()},{error:(issue)=>issue.code==='unrecognized_keys'?undefined:"E"})`,
    )
  })

  it.concurrent('codegen: x-additionalProperties-message stays the error of a strictObject', () => {
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        additionalProperties: false,
        'x-additionalProperties-message': 'A',
        'x-properties-message': 'M',
      }),
    ).toBe(
      `z.strictObject({id:z.string().exactOptional()},{error:(issue)=>issue.code==='unrecognized_keys'?"A":undefined})${override(['id'], '"M"')}`,
    )
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        additionalProperties: false,
        'x-properties-message': 'M',
      }),
    ).toBe(`z.strictObject({id:z.string().exactOptional()})${override(['id'], '"M"')}`)
  })

  // A key the catchall reads is no declared one: the refinement names the declared keys.
  it.concurrent('codegen: the refinement stands after a catchall', () => {
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        additionalProperties: { type: 'number' },
        'x-properties-message': 'M',
      }),
    ).toBe(
      `z.object({id:z.string().exactOptional()}).catchall(z.number())${override(['id'], '"M"')}`,
    )
  })

  // The issues of the refinements after it are not its to rewrite.
  it.concurrent('codegen: the refinement stands before every other refinement', () => {
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        minProperties: 1,
        dependentRequired: { id: ['name'] },
        'x-properties-message': 'M',
      }),
    ).toBe(
      `z.object({id:z.string().exactOptional()})${override(['id'], '"M"')}.refine((val)=>Object.keys(val).length>=1).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"id")){return}if(!Object.hasOwn(o,"name")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["name"]})}})`,
    )
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        patternProperties: { '^x_': { type: 'string' } },
        'x-properties-message': 'M',
      }),
    ).toBe(
      `z.looseObject({id:z.string().exactOptional()})${override(['id'], '"M"')}.superRefine((o,ctx)=>{const regex=/^x_/;const Schema=z.string();for(const [k,val] of Object.entries(o)){if(!regex.test(k)){continue}const result=Schema.safeParse(val);if(!result.success){for(const issue of result.error.issues){ctx.addIssue({...issue,path:[k,...issue.path]})}}}})`,
    )
  })

  it.concurrent('codegen: a message that is an arrow function is handed the issue', () => {
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        'x-properties-message': '(issue) => `bad ${issue.code}`',
      }),
    ).toBe(
      `z.object({id:z.string().exactOptional()})${override(['id'], '((issue) => `bad ${issue.code}`)(issue)')}`,
    )
  })

  it.concurrent('codegen: the refinement stands before readonly', () => {
    expect(
      object(
        {
          type: 'object',
          properties: { id: { type: 'string' } },
          'x-properties-message': 'M',
        },
        { readonly: true },
      ),
    ).toBe(`z.object({id:z.string().exactOptional()})${override(['id'], '"M"')}.readonly()`)
  })

  // There is no property whose issue the message could be.
  it.concurrent('codegen: an object that declares no property has no refinement', () => {
    expect(object({ type: 'object', 'x-properties-message': 'M' })).toBe('z.looseObject({})')
    expect(
      object({
        type: 'object',
        additionalProperties: { type: 'number' },
        'x-properties-message': 'M',
      }),
    ).toBe('z.record(z.string(),z.number())')
  })

  it.concurrent('codegen: an empty message is no message', () => {
    expect(
      object({
        type: 'object',
        properties: { id: { type: 'string' } },
        'x-properties-message': '',
      }),
    ).toBe('z.object({id:z.string().exactOptional()})')
  })
})

// What the check of one dependency is written as: `message` is the last key, where the
// document has a message.
const dependency = (key: string, message = '') =>
  `if(!Object.hasOwn(o,${JSON.stringify(key)})){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:[${JSON.stringify(key)}]${message === '' ? '' : `,message:${message}`}})}`

// #755: a key that another key requires and that is absent is reported as Zod reports a
// required key that is absent, so the locale words it. The generator wrote an English
// sentence of its own before, `requires "billing" when "card" present`, which no locale
// changed.
describe('dependentRequired reports the issue Zod has for a required key (#755)', () => {
  // The schema of the issue.
  const Deps: Schema = {
    type: 'object',
    properties: { card: { type: 'string' }, billing: { type: 'string' } },
    dependentRequired: { card: ['billing'] },
  }
  const base = 'z.object({card:z.string().exactOptional(),billing:z.string().exactOptional()})'

  it.concurrent('codegen: with no message of the document, the issue has no message', () => {
    expect(object(Deps)).toBe(
      `${base}.superRefine((o,ctx)=>{if(!Object.hasOwn(o,"card")){return}${dependency('billing')}})`,
    )
  })

  // `input: undefined` is written out: `ctx.addIssue` gives an issue with no `input` the
  // whole object, and the locale would say `received object`.
  it.concurrent('codegen: the issue is written in full', () => {
    expect(dependency('billing')).toBe(
      `if(!Object.hasOwn(o,"billing")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["billing"]})}`,
    )
  })

  it.concurrent('codegen: x-dependentRequired-message is the message of the issue', () => {
    expect(object({ ...Deps, 'x-dependentRequired-message': 'billing goes with card' })).toBe(
      `${base}.superRefine((o,ctx)=>{if(!Object.hasOwn(o,"card")){return}${dependency('billing', '"billing goes with card"')}})`,
    )
  })

  it.concurrent('codegen: x-error-message is the message where there is no other', () => {
    expect(object({ ...Deps, 'x-error-message': 'payment is invalid' })).toBe(
      `z.object({card:z.string().exactOptional(),billing:z.string().exactOptional()},{error:(issue)=>issue.code==='unrecognized_keys'?undefined:"payment is invalid"}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"card")){return}${dependency('billing', '"payment is invalid"')}})`,
    )
    expect(
      object({
        ...Deps,
        'x-error-message': 'payment is invalid',
        'x-dependentRequired-message': 'billing goes with card',
      }),
    ).toBe(
      `z.object({card:z.string().exactOptional(),billing:z.string().exactOptional()},{error:(issue)=>issue.code==='unrecognized_keys'?undefined:"payment is invalid"}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"card")){return}${dependency('billing', '"billing goes with card"')}})`,
    )
  })

  // A message that is a function is called with the issue it words.
  it.concurrent('codegen: a function is called with the issue', () => {
    expect(
      object({
        ...Deps,
        'x-dependentRequired-message': '(issue) => `${issue.code} at ${issue.path.join(".")}`',
      }),
    ).toBe(
      `${base}.superRefine((o,ctx)=>{if(!Object.hasOwn(o,"card")){return}${dependency('billing', '((issue) => `${issue.code} at ${issue.path.join(".")}`)({code:\'invalid_type\',expected:\'nonoptional\',input:undefined,path:["billing"]})')}})`,
    )
  })

  it.concurrent.each<[unknown]>([[''], [null]])(
    'codegen: x-dependentRequired-message: %o is no message',
    (message) => {
      expect(object({ ...Deps, 'x-dependentRequired-message': message } as unknown as Schema)).toBe(
        `${base}.superRefine((o,ctx)=>{if(!Object.hasOwn(o,"card")){return}${dependency('billing')}})`,
      )
    },
  )

  it.concurrent('codegen: each key has a refinement, each dependency a check', () => {
    expect(object({ type: 'object', dependentRequired: { a: ['b', 'c'], d: ['e'] } })).toBe(
      `z.looseObject({}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"a")){return}${dependency('b')};${dependency('c')}}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"d")){return}${dependency('e')}})`,
    )
  })

  it.concurrent('codegen: a key is written as a string of JavaScript', () => {
    expect(object({ type: 'object', dependentRequired: { 'a"b': ["c'd", 'e\\f'] } })).toBe(
      `z.looseObject({}).superRefine((o,ctx)=>{if(!Object.hasOwn(o,"a\\"b")){return}if(!Object.hasOwn(o,"c'd")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["c'd"]})};if(!Object.hasOwn(o,"e\\\\f")){ctx.addIssue({code:'invalid_type',expected:'nonoptional',input:undefined,path:["e\\\\f"]})}})`,
    )
  })
})
