import { describe, expect, it } from 'vite-plus/test'

import type { Format, Schema } from '../openapi/index.js'
import { getNonExistentValue, mockFunctionName, schemaToFaker } from './faker.js'

describe('schemaToFaker', () => {
  describe('example values', () => {
    it.concurrent('uses example when useExamples is true', () => {
      expect(
        schemaToFaker({ type: 'string', example: 'hello' }, undefined, { useExamples: true }),
      ).toBe('"hello"')
    })

    it.concurrent('ignores example when useExamples is false', () => {
      expect(schemaToFaker({ type: 'string', example: 'hello' })).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })

    it.concurrent('uses numeric example', () => {
      expect(schemaToFaker({ type: 'number', example: 42 }, undefined, { useExamples: true })).toBe(
        '42',
      )
    })
  })

  describe('const values', () => {
    it.concurrent('handles string const', () => {
      expect(schemaToFaker({ const: 'fixed' })).toBe('"fixed" as const')
    })

    it.concurrent('handles numeric const', () => {
      expect(schemaToFaker({ const: 100 })).toBe('100 as const')
    })

    it.concurrent('handles boolean const', () => {
      expect(schemaToFaker({ const: true })).toBe('true as const')
    })
  })

  describe('enum', () => {
    it.concurrent('handles string enum', () => {
      expect(schemaToFaker({ type: 'string', enum: ['active', 'inactive'] })).toBe(
        'faker.helpers.arrayElement(["active", "inactive"] as const)',
      )
    })

    it.concurrent('handles numeric enum', () => {
      expect(schemaToFaker({ type: 'integer', enum: [1, 2, 3] })).toBe(
        'faker.helpers.arrayElement([1, 2, 3] as const)',
      )
    })
  })

  describe('$ref', () => {
    it.concurrent('generates mock function call for $ref', () => {
      expect(schemaToFaker({ $ref: '#/components/schemas/User' })).toBe('mockUser()')
    })

    it.concurrent('handles nested $ref path', () => {
      expect(schemaToFaker({ $ref: '#/components/schemas/OrderItem' })).toBe('mockOrderItem()')
    })

    it.concurrent('sanitizes dotted $ref name (TypeSpec namespace)', () => {
      expect(schemaToFaker({ $ref: '#/components/schemas/Auth.SignupRequest' })).toBe(
        'mockAuthSignupRequest()',
      )
    })

    it.concurrent('sanitizes multiple dots in $ref name', () => {
      expect(schemaToFaker({ $ref: '#/components/schemas/Api.V1.CreateUser' })).toBe(
        'mockApiV1CreateUser()',
      )
    })

    it.concurrent('$ref without dots is unchanged', () => {
      expect(schemaToFaker({ $ref: '#/components/schemas/UserId' })).toBe('mockUserId()')
    })

    it.concurrent('$ref with trailing slash falls back to mockunknown()', () => {
      expect(schemaToFaker({ $ref: '#/components/schemas/' })).toBe('mockunknown()')
    })
  })

  describe('oneOf vs anyOf precedence', () => {
    it.concurrent('prefers oneOf over anyOf when both are present', () => {
      expect(
        schemaToFaker({
          oneOf: [{ type: 'boolean' }],
          anyOf: [{ type: 'integer' }],
        }),
      ).toBe('faker.helpers.arrayElement([faker.datatype.boolean()])')
    })

    it.concurrent('falls back to anyOf when oneOf is empty', () => {
      expect(
        schemaToFaker({
          oneOf: [],
          anyOf: [{ type: 'integer' }],
        }),
      ).toBe('faker.helpers.arrayElement([faker.number.int({ min: 1, max: 1000 })])')
    })

    it.concurrent('returns undefined when both oneOf and anyOf are empty', () => {
      expect(schemaToFaker({ oneOf: [], anyOf: [] })).toBe('undefined')
    })
  })

  describe('array', () => {
    it.concurrent('generates array of strings', () => {
      expect(schemaToFaker({ type: 'array', items: { type: 'string' } })).toBe(
        'Array.from({ length: faker.number.int({ min: 1, max: 10 }) }, () => (faker.string.alpha({ length: { min: 5, max: 20 } })))',
      )
    })

    it.concurrent('generates array of integers', () => {
      expect(schemaToFaker({ type: 'array', items: { type: 'integer' } })).toBe(
        'Array.from({ length: faker.number.int({ min: 1, max: 10 }) }, () => (faker.number.int({ min: 1, max: 1000 })))',
      )
    })

    it.concurrent('generates array of $ref', () => {
      expect(schemaToFaker({ type: 'array', items: { $ref: '#/components/schemas/Tag' } })).toBe(
        'Array.from({ length: faker.number.int({ min: 1, max: 10 }) }, () => (mockTag()))',
      )
    })
  })

  describe('object', () => {
    it.concurrent('generates object with required property', () => {
      const result = schemaToFaker({
        type: 'object',
        properties: { name: { type: 'string' } },
        required: ['name'],
      })
      expect(result).toBe('{ name: faker.person.fullName() }')
    })

    it.concurrent('generates object with optional property', () => {
      const result = schemaToFaker({
        type: 'object',
        properties: { age: { type: 'integer' } },
      })
      expect(result).toBe(
        '{ ...(faker.datatype.boolean() ? { age: faker.number.int({ min: 1, max: 120 }) } : {}) }',
      )
    })

    it.concurrent('generates object with nullable property', () => {
      const result = schemaToFaker({
        type: 'object',
        properties: { bio: { type: 'string', nullable: true } },
      })
      expect(result).toBe(
        '{ bio: faker.helpers.arrayElement([faker.string.alpha({ length: { min: 5, max: 20 } }), null]) }',
      )
    })
  })

  describe('allOf', () => {
    it.concurrent('merges schemas with spread', () => {
      expect(
        schemaToFaker({
          allOf: [{ $ref: '#/components/schemas/Base' }, { $ref: '#/components/schemas/Extra' }],
        }),
      ).toBe('{ ...mockBase(), ...mockExtra() }')
    })

    it.concurrent('delegates a single scalar member without spreading', () => {
      expect(
        schemaToFaker({ allOf: [{ $ref: '#/components/schemas/Kind' }] }, undefined, {
          schemas: { Kind: { type: 'string', enum: ['a', 'b'] } },
        }),
      ).toBe('mockKind()')
    })

    it.concurrent('inlines a single inline enum member without spreading', () => {
      expect(schemaToFaker({ allOf: [{ type: 'string', enum: ['a', 'b'] }] })).toBe(
        'faker.helpers.arrayElement(["a", "b"] as const)',
      )
    })

    it.concurrent('spreads only the object members of a mixed allOf, dropping scalars', () => {
      expect(
        schemaToFaker(
          {
            allOf: [{ $ref: '#/components/schemas/Base' }, { $ref: '#/components/schemas/Tag' }],
          },
          undefined,
          {
            schemas: {
              Base: { type: 'object', properties: { x: { type: 'string' } } },
              Tag: { type: 'string', enum: ['a'] },
            },
          },
        ),
      ).toBe('{ ...mockBase() }')
    })
  })

  describe('oneOf / anyOf', () => {
    it.concurrent('picks random from oneOf', () => {
      expect(
        schemaToFaker({
          oneOf: [{ type: 'string' }, { type: 'integer' }],
        }),
      ).toBe(
        'faker.helpers.arrayElement([faker.string.alpha({ length: { min: 5, max: 20 } }), faker.number.int({ min: 1, max: 1000 })])',
      )
    })

    it.concurrent('picks random from anyOf', () => {
      expect(
        schemaToFaker({
          anyOf: [{ type: 'boolean' }, { type: 'string' }],
        }),
      ).toBe(
        'faker.helpers.arrayElement([faker.datatype.boolean(), faker.string.alpha({ length: { min: 5, max: 20 } })])',
      )
    })
  })

  describe('format mapping', () => {
    it.concurrent('uses format over type for date-time', () => {
      expect(schemaToFaker({ type: 'string', format: 'date-time' })).toBe(
        'faker.date.past().toISOString()',
      )
    })

    it.concurrent('uses format for email', () => {
      expect(schemaToFaker({ type: 'string', format: 'email' })).toBe('faker.internet.email()')
    })

    it.concurrent('uses format for uuid', () => {
      expect(schemaToFaker({ type: 'string', format: 'uuid' })).toBe('faker.string.uuid()')
    })

    it.concurrent('generates a File for binary (matches the z.file() / File response type)', () => {
      expect(schemaToFaker({ type: 'string', format: 'binary' })).toBe(
        'new File([faker.string.alphanumeric(100)], faker.system.fileName())',
      )
    })

    it.concurrent('generates a number for int32 (z.int32() is a number)', () => {
      expect(schemaToFaker({ type: 'integer', format: 'int32' })).toBe(
        'faker.number.int({ min: -2147483648, max: 2147483647 })',
      )
    })

    // #511: an int64 is handed out as the number a JSON document carries, and is mocked
    // as one, within what a number holds.
    it.concurrent('generates a number for int64 (an int64 is handed out as a number)', () => {
      expect(schemaToFaker({ type: 'integer', format: 'int64' })).toBe(
        'faker.number.int({ min: 0, max: 9007199254740991 })',
      )
    })

    it.concurrent('generates a number for uint64', () => {
      expect(schemaToFaker({ type: 'integer', format: 'uint64' })).toBe(
        'faker.number.int({ min: 0, max: 9007199254740991 })',
      )
    })

    it.concurrent('generates a number for the bigint format', () => {
      expect(schemaToFaker({ type: 'integer', format: 'bigint' })).toBe(
        'faker.number.int({ min: 0, max: 9007199254740991 })',
      )
    })

    // An int64 that reads its own input (`x-coerce`) is `z.coerce.bigint()`: a bigint.
    it.concurrent.each(['int64', 'uint64', 'bigint'] as const)(
      'generates a bigint for %s with x-coerce',
      (format) => {
        expect(schemaToFaker({ type: 'integer', format, 'x-coerce': true })).toBe(
          'faker.number.bigInt({ min: 0n, max: 9007199254740991n })',
        )
      },
    )

    it.concurrent('keeps float as a number', () => {
      expect(schemaToFaker({ type: 'number', format: 'float' })).toBe(
        'faker.number.float({ min: 0, max: 1000, fractionDigits: 2 })',
      )
    })

    it.concurrent('keeps double as a number', () => {
      expect(schemaToFaker({ type: 'number', format: 'double' })).toBe(
        'faker.number.float({ min: 0, max: 1000000, fractionDigits: 4 })',
      )
    })

    it.concurrent('generates a number for an optional int64 object property', () => {
      expect(
        schemaToFaker({
          type: 'object',
          properties: { id: { type: 'integer', format: 'int64' } },
        }),
      ).toBe(
        '{ ...(faker.datatype.boolean() ? { id: faker.number.int({ min: 0, max: 9007199254740991 }) } : {}) }',
      )
    })
  })

  describe('property name heuristics', () => {
    it.concurrent('uses property name hint for email', () => {
      expect(schemaToFaker({ type: 'string' }, 'email')).toBe('faker.internet.email()')
    })

    it.concurrent('uses property name hint for createdAt', () => {
      expect(schemaToFaker({ type: 'string' }, 'createdAt')).toBe('faker.date.past().toISOString()')
    })

    it.concurrent('skips number hint when type is string', () => {
      expect(schemaToFaker({ type: 'string' }, 'id')).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })

    it.concurrent('uses number hint when type is integer', () => {
      expect(schemaToFaker({ type: 'integer' }, 'id')).toBe(
        'faker.number.int({ min: 1, max: 99999 })',
      )
    })
  })

  describe('type mapping with constraints', () => {
    it.concurrent('uses minLength/maxLength for string', () => {
      expect(schemaToFaker({ type: 'string', minLength: 1, maxLength: 100 })).toBe(
        'faker.string.alpha({ length: { min: 1, max: 100 } })',
      )
    })

    it.concurrent('uses minimum/maximum for integer', () => {
      expect(schemaToFaker({ type: 'integer', minimum: 0, maximum: 10 })).toBe(
        'faker.number.int({ min: 0, max: 10 })',
      )
    })

    it.concurrent('uses minimum/maximum for number', () => {
      expect(schemaToFaker({ type: 'number', minimum: 0, maximum: 100 })).toBe(
        'faker.number.float({ min: 0, max: 100, fractionDigits: 2 })',
      )
    })

    // faker strips `^`/`$` only from a RegExp, and copies the `\/` a RegExp's
    // `.source` always contains into the value, so the pattern goes in as a string.
    it.concurrent('passes the pattern to faker as a string without anchors', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^[A-Z]{3}$' })).toBe(
        "faker.helpers.fromRegExp('[A-Z]{3}')",
      )
    })

    it.concurrent('keeps a forward slash literal so the value can match the pattern', () => {
      expect(schemaToFaker({ type: 'string', pattern: 'a/b' })).toBe(
        "faker.helpers.fromRegExp('a/b')",
      )
    })

    it.concurrent('drops the no-op escape of a forward slash', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^a\\/b$' })).toBe(
        "faker.helpers.fromRegExp('a/b')",
      )
    })

    it.concurrent('keeps an escaped trailing dollar (it is not an anchor)', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^a\\$' })).toBe(
        "faker.helpers.fromRegExp('a[$]')",
      )
    })

    it.concurrent('strips the end anchor after an escaped backslash', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^a\\\\$' })).toBe(
        "faker.helpers.fromRegExp('a\\\\\\\\')",
      )
    })

    it.concurrent('emits a pattern that tries to break out as an inert string literal', () => {
      expect(schemaToFaker({ type: 'string', pattern: "x');globalThis.pwned=1;('\n" })).toBe(
        "faker.helpers.fromRegExp('x\\');globalThis.pwned=1;(\\'\\n')",
      )
    })
  })

  describe('example values (additional)', () => {
    it.concurrent('uses boolean example', () => {
      expect(
        schemaToFaker({ type: 'boolean', example: false }, undefined, { useExamples: true }),
      ).toBe('false')
    })

    it.concurrent('uses null example', () => {
      expect(
        schemaToFaker({ type: 'string', example: null, nullable: true }, undefined, {
          useExamples: true,
        }),
      ).toBe('null')
    })

    // A whole-object literal would widen enum members to `string` and cannot
    // express `bigint`, so object/array examples are composed from their members.
    it.concurrent('builds an object from its members instead of its own example', () => {
      expect(
        schemaToFaker(
          {
            type: 'object',
            example: { key: 'value' },
            required: ['key'],
            properties: { key: { type: 'string', example: 'from-property' } },
          },
          undefined,
          { useExamples: true },
        ),
      ).toBe('{ key: "from-property" }')
    })

    it.concurrent('builds an array from its items instead of its own example', () => {
      expect(
        schemaToFaker(
          { type: 'array', example: [1, 2, 3], items: { type: 'integer', example: 7 } },
          undefined,
          { useExamples: true },
        ),
      ).toBe('Array.from({ length: faker.number.int({ min: 1, max: 10 }) }, () => (7))')
    })
  })

  describe('const values (additional)', () => {
    it.concurrent('handles null const', () => {
      expect(schemaToFaker({ const: null })).toBe('null as const')
    })
  })

  describe('allOf with sibling properties', () => {
    it.concurrent('merges allOf refs with sibling required property', () => {
      expect(
        schemaToFaker({
          allOf: [{ $ref: '#/components/schemas/Base' }],
          properties: { extra: { type: 'string' } },
          required: ['extra'],
        }),
      ).toBe('{ ...mockBase(), extra: faker.string.alpha({ length: { min: 5, max: 20 } }) }')
    })

    it.concurrent('merges allOf refs with sibling optional property', () => {
      expect(
        schemaToFaker({
          allOf: [{ $ref: '#/components/schemas/Base' }],
          properties: { note: { type: 'string' } },
        }),
      ).toBe(
        '{ ...mockBase(), ...(faker.datatype.boolean() ? { note: faker.string.alpha({ length: { min: 5, max: 20 } }) } : {}) }',
      )
    })

    it.concurrent('merges allOf refs with sibling nullable property', () => {
      expect(
        schemaToFaker({
          allOf: [{ $ref: '#/components/schemas/Base' }],
          properties: { tag: { type: 'string', nullable: true } },
        }),
      ).toBe(
        '{ ...mockBase(), tag: faker.helpers.arrayElement([faker.string.alpha({ length: { min: 5, max: 20 } }), null]) }',
      )
    })
  })

  describe('oneOf / anyOf (additional)', () => {
    it.concurrent('picks random from oneOf with $ref variants', () => {
      expect(
        schemaToFaker({
          oneOf: [{ $ref: '#/components/schemas/Cat' }, { $ref: '#/components/schemas/Dog' }],
        }),
      ).toBe('faker.helpers.arrayElement([mockCat(), mockDog()])')
    })

    it.concurrent('picks random from anyOf with mixed types', () => {
      expect(
        schemaToFaker({
          anyOf: [{ type: 'integer' }, { $ref: '#/components/schemas/Custom' }],
        }),
      ).toBe('faker.helpers.arrayElement([faker.number.int({ min: 1, max: 1000 }), mockCustom()])')
    })
  })

  describe('object with additionalProperties only', () => {
    it.concurrent('generates a few entries for a map', () => {
      expect(
        schemaToFaker({
          type: 'object',
          additionalProperties: { type: 'string' },
        }),
      ).toBe(
        'Object.fromEntries(Array.from({ length: faker.number.int({ min: 1, max: 3 }) }, () => [faker.string.alpha(8), faker.string.alpha({ length: { min: 5, max: 20 } })] satisfies [string, unknown]))',
      )
    })

    it.concurrent('honors minProperties / maxProperties for a map', () => {
      expect(
        schemaToFaker({
          type: 'object',
          additionalProperties: { type: 'boolean' },
          minProperties: 2,
          maxProperties: 5,
        }),
      ).toBe(
        'Object.fromEntries(Array.from({ length: faker.number.int({ min: 2, max: 5 }) }, () => [faker.string.alpha(8), faker.datatype.boolean()] satisfies [string, unknown]))',
      )
    })

    it.concurrent('never inverts the entry count when only maxProperties is 0', () => {
      const result = schemaToFaker({
        type: 'object',
        additionalProperties: { type: 'boolean' },
        maxProperties: 0,
      })
      expect(result).toBe(
        'Object.fromEntries(Array.from({ length: faker.number.int({ min: 0, max: 0 }) }, () => [faker.string.alpha(8), faker.datatype.boolean()] satisfies [string, unknown]))',
      )
    })

    it.concurrent('keeps a map with propertyNames empty (random keys would violate it)', () => {
      expect(
        schemaToFaker({
          type: 'object',
          additionalProperties: { type: 'string' },
          propertyNames: { pattern: '^x-' },
        }),
      ).toBe('{}')
    })

    it.concurrent('returns an empty object for a free-form object', () => {
      expect(schemaToFaker({ type: 'object' })).toBe('{}')
    })

    it.concurrent('returns empty object for additionalProperties true', () => {
      expect(
        schemaToFaker({
          type: 'object',
          additionalProperties: true,
        }),
      ).toBe('{}')
    })
  })

  describe('string constraints (partial)', () => {
    it.concurrent('uses only minLength with default max', () => {
      expect(schemaToFaker({ type: 'string', minLength: 10 })).toBe(
        'faker.string.alpha({ length: { min: 10, max: 20 } })',
      )
    })

    it.concurrent('uses only maxLength with default min', () => {
      expect(schemaToFaker({ type: 'string', maxLength: 50 })).toBe(
        'faker.string.alpha({ length: { min: 5, max: 50 } })',
      )
    })
  })

  describe('number/integer constraints (partial)', () => {
    it.concurrent('uses only minimum with default max for integer', () => {
      expect(schemaToFaker({ type: 'integer', minimum: 100 })).toBe(
        'faker.number.int({ min: 100, max: 1000 })',
      )
    })

    it.concurrent('uses only maximum with default min for integer', () => {
      expect(schemaToFaker({ type: 'integer', maximum: 50 })).toBe(
        'faker.number.int({ min: 1, max: 50 })',
      )
    })

    it.concurrent('uses only minimum with default max for number', () => {
      expect(schemaToFaker({ type: 'number', minimum: 10 })).toBe(
        'faker.number.float({ min: 10, max: 1000, fractionDigits: 2 })',
      )
    })

    it.concurrent('uses only maximum with default min for number', () => {
      expect(schemaToFaker({ type: 'number', maximum: 500 })).toBe(
        'faker.number.float({ min: 1, max: 500, fractionDigits: 2 })',
      )
    })
  })

  describe('property name heuristics (additional conflicts)', () => {
    it.concurrent('skips number hint for price when type is string', () => {
      expect(schemaToFaker({ type: 'string' }, 'price')).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })

    it.concurrent('skips number hint for quantity when type is string', () => {
      expect(schemaToFaker({ type: 'string' }, 'quantity')).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })

    it.concurrent('skips number hint for age when type is string', () => {
      expect(schemaToFaker({ type: 'string' }, 'age')).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })

    it.concurrent('uses string hint for title when type is string', () => {
      expect(schemaToFaker({ type: 'string' }, 'title')).toBe('faker.lorem.sentence()')
    })

    it.concurrent('uses string hint for description when type is string', () => {
      expect(schemaToFaker({ type: 'string' }, 'description')).toBe('faker.lorem.paragraph()')
    })

    it.concurrent('ignores property name when name is not in map', () => {
      expect(schemaToFaker({ type: 'string' }, 'unknownProp')).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })
  })

  describe('array with tuple-style items', () => {
    it.concurrent('uses first item from tuple-style items array', () => {
      const schema = {
        type: 'array' as const,
        items: [{ type: 'string' as const }, { type: 'integer' as const }],
      }
      expect(schemaToFaker(schema)).toBe(
        'Array.from({ length: faker.number.int({ min: 1, max: 10 }) }, () => (faker.string.alpha({ length: { min: 5, max: 20 } })))',
      )
    })

    it.concurrent('returns empty array for empty tuple items', () => {
      const schema = {
        type: 'array' as const,
        items: [] as readonly [],
      }
      expect(schemaToFaker(schema)).toBe('[]')
    })
  })

  describe('object with nullable required property', () => {
    it.concurrent('generates nullable for required nullable property', () => {
      const result = schemaToFaker({
        type: 'object',
        properties: { label: { type: 'string', nullable: true } },
        required: ['label'],
      })
      expect(result).toBe(
        '{ label: faker.helpers.arrayElement([faker.string.alpha({ length: { min: 5, max: 20 } }), null]) }',
      )
    })
  })

  describe('object with multiple properties', () => {
    it.concurrent('generates object with required, optional, and nullable properties', () => {
      const result = schemaToFaker({
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string' },
          bio: { type: 'string', nullable: true },
        },
        required: ['id', 'name'],
      })
      expect(result).toBe(
        '{ id: faker.number.int({ min: 1, max: 99999 }), name: faker.person.fullName(), bio: faker.helpers.arrayElement([faker.string.alpha({ length: { min: 5, max: 20 } }), null]) }',
      )
    })
  })

  describe('null type', () => {
    it.concurrent('returns null for null type', () => {
      expect(schemaToFaker({ type: 'null' })).toBe('null')
    })
  })

  describe('numeric format with constraints', () => {
    it.concurrent('respects minimum/maximum over int32 default range', () => {
      expect(schemaToFaker({ type: 'integer', format: 'int32', minimum: 0, maximum: 100 })).toBe(
        'faker.number.int({ min: 0, max: 100 })',
      )
    })

    it.concurrent('keeps int32 upper bound when only minimum is set', () => {
      expect(schemaToFaker({ type: 'integer', format: 'int32', minimum: 5 })).toBe(
        'faker.number.int({ min: 5, max: 2147483647 })',
      )
    })

    it.concurrent('keeps int32 lower bound when only maximum is set', () => {
      expect(schemaToFaker({ type: 'integer', format: 'int32', maximum: 5 })).toBe(
        'faker.number.int({ min: -2147483648, max: 5 })',
      )
    })

    it.concurrent('respects minimum/maximum for int64', () => {
      expect(schemaToFaker({ type: 'integer', format: 'int64', minimum: 0, maximum: 1000 })).toBe(
        'faker.number.int({ min: 0, max: 1000 })',
      )
    })

    it.concurrent('respects minimum/maximum for int64 with x-coerce as bigint literals', () => {
      expect(
        schemaToFaker({
          type: 'integer',
          format: 'int64',
          minimum: 0,
          maximum: 1000,
          'x-coerce': true,
        }),
      ).toBe('faker.number.bigInt({ min: 0n, max: 1000n })')
    })

    // A number holds no integer beyond 2^53: a bound past it is brought back to the last
    // one it holds. The document's 9223372036854775807 is 2^63 once parsed.
    it.concurrent('keeps the bounds of an int64 within what a number holds', () => {
      expect(
        schemaToFaker({ type: 'integer', format: 'int64', minimum: 0, maximum: 2 ** 63 }),
      ).toBe('faker.number.int({ min: 0, max: 9007199254740991 })')
      expect(
        schemaToFaker({ type: 'integer', format: 'int64', minimum: -(2 ** 63), maximum: 0 }),
      ).toBe('faker.number.int({ min: -9007199254740991, max: 0 })')
    })

    it.concurrent('respects minimum/maximum for the bigint format', () => {
      expect(schemaToFaker({ type: 'integer', format: 'bigint', minimum: 0, maximum: 5 })).toBe(
        'faker.number.int({ min: 0, max: 5 })',
      )
    })

    it.concurrent('shifts int64 exclusive bounds inward', () => {
      expect(
        schemaToFaker({
          type: 'integer',
          format: 'int64',
          exclusiveMinimum: 0,
          exclusiveMaximum: 1000,
        }),
      ).toBe('faker.number.int({ min: 1, max: 999 })')
    })

    it.concurrent('keeps int64 default upper bound when only minimum is set', () => {
      expect(schemaToFaker({ type: 'integer', format: 'int64', minimum: 5 })).toBe(
        'faker.number.int({ min: 5, max: 9007199254740991 })',
      )
    })

    it.concurrent('keeps multipleOf for int64', () => {
      expect(schemaToFaker({ type: 'integer', format: 'int64', multipleOf: 5 })).toBe(
        'faker.number.int({ min: 0, max: 9007199254740991, multipleOf: 5 })',
      )
    })

    it.concurrent('drops multipleOf for int64 with x-coerce (faker.number.bigInt has no multipleOf option)', () => {
      expect(
        schemaToFaker({ type: 'integer', format: 'int64', multipleOf: 5, 'x-coerce': true }),
      ).toBe('faker.number.bigInt({ min: 0n, max: 9007199254740991n })')
    })

    it.concurrent('respects minimum/maximum for float', () => {
      expect(schemaToFaker({ type: 'number', format: 'float', minimum: 0, maximum: 10 })).toBe(
        'faker.number.float({ min: 0, max: 10, fractionDigits: 2 })',
      )
    })

    it.concurrent('keeps double fractionDigits while respecting bounds', () => {
      expect(schemaToFaker({ type: 'number', format: 'double', minimum: 0, maximum: 1 })).toBe(
        'faker.number.float({ min: 0, max: 1, fractionDigits: 4 })',
      )
    })
  })

  describe('property name hint with constraints', () => {
    it.concurrent('respects minimum/maximum over the age hint', () => {
      expect(schemaToFaker({ type: 'integer', minimum: 18, maximum: 65 }, 'age')).toBe(
        'faker.number.int({ min: 18, max: 65 })',
      )
    })

    it.concurrent('respects maximum over the count hint', () => {
      expect(schemaToFaker({ type: 'integer', maximum: 50 }, 'count')).toBe(
        'faker.number.int({ min: 1, max: 50 })',
      )
    })

    it.concurrent('respects minimum/maximum over the price hint', () => {
      expect(schemaToFaker({ type: 'number', minimum: 9.99, maximum: 99.99 }, 'price')).toBe(
        'faker.number.float({ min: 9.99, max: 99.99, fractionDigits: 2 })',
      )
    })

    it.concurrent('respects pattern over the status hint', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^[0-9]+$' }, 'status')).toBe(
        "faker.helpers.fromRegExp('[0-9]+')",
      )
    })

    it.concurrent('respects maxLength over the name hint', () => {
      expect(schemaToFaker({ type: 'string', maxLength: 5 }, 'name')).toBe(
        'faker.string.alpha({ length: { min: 5, max: 5 } })',
      )
    })

    it.concurrent('respects minLength over the title hint', () => {
      expect(schemaToFaker({ type: 'string', minLength: 30 }, 'title')).toBe(
        'faker.string.alpha({ length: { min: 30, max: 30 } })',
      )
    })

    it.concurrent('keeps the name hint for an unconstrained string', () => {
      expect(schemaToFaker({ type: 'string' }, 'name')).toBe('faker.person.fullName()')
    })

    it.concurrent('treats minLength 0 as a constraint over the name hint', () => {
      expect(schemaToFaker({ type: 'string', minLength: 0 }, 'name')).toBe(
        'faker.string.alpha({ length: { min: 0, max: 20 } })',
      )
    })
  })

  describe('exclusive bounds', () => {
    it.concurrent('shifts integer number-form exclusive bounds inward', () => {
      expect(schemaToFaker({ type: 'integer', exclusiveMinimum: 0, exclusiveMaximum: 10 })).toBe(
        'faker.number.int({ min: 1, max: 9 })',
      )
    })

    it.concurrent('shifts integer boolean-form exclusiveMinimum inward', () => {
      expect(schemaToFaker({ type: 'integer', minimum: 0, exclusiveMinimum: true })).toBe(
        'faker.number.int({ min: 1, max: 1000 })',
      )
    })

    it.concurrent('shifts integer boolean-form exclusiveMaximum inward', () => {
      expect(schemaToFaker({ type: 'integer', maximum: 10, exclusiveMaximum: true })).toBe(
        'faker.number.int({ min: 1, max: 9 })',
      )
    })

    it.concurrent('treats boolean-form exclusiveMinimum false as inclusive', () => {
      expect(schemaToFaker({ type: 'integer', minimum: 0, exclusiveMinimum: false })).toBe(
        'faker.number.int({ min: 0, max: 1000 })',
      )
    })

    it.concurrent('moves a float exclusiveMinimum one fraction step inside the bound', () => {
      expect(schemaToFaker({ type: 'number', format: 'float', exclusiveMinimum: 0 })).toBe(
        'faker.number.float({ min: 0.01, max: 1000, fractionDigits: 2 })',
      )
    })

    it.concurrent('moves a float exclusiveMaximum one fraction step inside the bound', () => {
      expect(schemaToFaker({ type: 'number', minimum: 0, exclusiveMaximum: 1 })).toBe(
        'faker.number.float({ min: 0, max: 0.99, fractionDigits: 2 })',
      )
    })

    it.concurrent('moves a float exclusive bound by multipleOf when one is declared', () => {
      expect(
        schemaToFaker({ type: 'number', exclusiveMinimum: 0, maximum: 10, multipleOf: 0.5 }),
      ).toBe('faker.number.float({ min: 0.5, max: 10, multipleOf: 0.5 })')
    })
  })

  describe('one-sided bounds', () => {
    it.concurrent('keeps max above an integer minimum beyond the default max', () => {
      expect(schemaToFaker({ type: 'integer', minimum: 5000 })).toBe(
        'faker.number.int({ min: 5000, max: 5999 })',
      )
    })

    it.concurrent('keeps min below an integer maximum beneath the default min', () => {
      expect(schemaToFaker({ type: 'integer', maximum: 0 })).toBe(
        'faker.number.int({ min: -999, max: 0 })',
      )
    })

    it.concurrent('starts a number with a small positive maximum at 0', () => {
      expect(schemaToFaker({ type: 'number', maximum: 0.5 })).toBe(
        'faker.number.float({ min: 0, max: 0.5, fractionDigits: 2 })',
      )
    })

    it.concurrent('keeps min below a negative int64 maximum', () => {
      expect(schemaToFaker({ type: 'integer', format: 'int64', maximum: -5 })).toBe(
        'faker.number.int({ min: -9007199254740991, max: -5 })',
      )
      expect(
        schemaToFaker({ type: 'integer', format: 'int64', maximum: -5, 'x-coerce': true }),
      ).toBe('faker.number.bigInt({ min: -9007199254740996n, max: -5n })')
    })

    it.concurrent('keeps the default minimum length within maxLength', () => {
      expect(schemaToFaker({ type: 'string', maxLength: 3 })).toBe(
        'faker.string.alpha({ length: { min: 3, max: 3 } })',
      )
    })
  })

  describe('uniqueItems', () => {
    it.concurrent('draws distinct items', () => {
      expect(
        schemaToFaker({
          type: 'array',
          uniqueItems: true,
          minItems: 2,
          items: { type: 'integer' },
        }),
      ).toBe(
        'faker.helpers.uniqueArray(() => (faker.number.int({ min: 1, max: 1000 })), faker.number.int({ min: 2, max: 10 }))',
      )
    })
  })

  describe('prefixItems', () => {
    it.concurrent('draws one value per tuple entry', () => {
      expect(
        schemaToFaker({ type: 'array', prefixItems: [{ type: 'boolean' }, { type: 'integer' }] }),
      ).toBe('[faker.datatype.boolean(), faker.number.int({ min: 1, max: 1000 })]')
    })
  })

  describe('property without a type', () => {
    it.concurrent('answers null when the property is required', () => {
      expect(schemaToFaker({ type: 'object', required: ['meta'], properties: { meta: {} } })).toBe(
        '{ meta: null }',
      )
    })

    it.concurrent('leaves the property out when it is optional', () => {
      expect(schemaToFaker({ type: 'object', properties: { meta: {} } })).toBe('{}')
    })
  })

  describe('an object the schema it is typed with reads the same way (#606)', () => {
    it.concurrent('reads properties without a type as an object', () => {
      expect(schemaToFaker({ properties: { id: { type: 'integer' } }, required: ['id'] })).toBe(
        '{ id: faker.number.int({ min: 1, max: 99999 }) }',
      )
    })

    it.concurrent('composes allOf beside type: object and properties', () => {
      expect(
        schemaToFaker({
          type: 'object',
          allOf: [{ $ref: '#/components/schemas/Base' }],
          properties: { extra: { type: 'boolean' } },
          required: ['extra'],
        }),
      ).toBe('{ ...mockBase(), extra: faker.datatype.boolean() }')
    })
  })

  describe('pattern with a length', () => {
    it.concurrent('bounds a repeated character class by minLength and maxLength', () => {
      expect(
        schemaToFaker({ type: 'string', pattern: '^[a-z]+$', minLength: 3, maxLength: 5 }),
      ).toBe("faker.helpers.fromRegExp('[a-z]{3,5}')")
    })

    it.concurrent('bounds a repeated character class by maxLength alone', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^\\d*$', maxLength: 4 })).toBe(
        "faker.helpers.fromRegExp('\\\\d{0,4}')",
      )
    })

    it.concurrent('keeps a pattern it cannot bound', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^[A-Z]{2}-\\d+$', maxLength: 8 })).toBe(
        "faker.helpers.fromRegExp('[A-Z]{2}-\\\\d+')",
      )
    })
  })

  describe('format with a length', () => {
    it.concurrent('fits an email into maxLength', () => {
      expect(schemaToFaker({ type: 'string', format: 'email', maxLength: 12 })).toBe(
        "`${faker.string.alpha({ length: { min: 1, max: 7 }, casing: 'lower' })}@a.io`",
      )
    })

    it.concurrent('stretches an email to minLength', () => {
      expect(schemaToFaker({ type: 'string', format: 'email', minLength: 40 })).toBe(
        "`${faker.string.alpha({ length: { min: 28, max: 28 }, casing: 'lower' })}@example.com`",
      )
    })

    it.concurrent('fits a uri into maxLength', () => {
      expect(schemaToFaker({ type: 'string', format: 'uri', maxLength: 30 })).toBe(
        "`https://example.com/${faker.string.alpha({ length: { min: 1, max: 10 }, casing: 'lower' })}`",
      )
    })

    it.concurrent('draws a password between minLength and maxLength', () => {
      expect(
        schemaToFaker({ type: 'string', format: 'password', minLength: 4, maxLength: 6 }),
      ).toBe('faker.internet.password({ length: faker.number.int({ min: 4, max: 6 }) })')
    })

    it.concurrent('keeps the format default when maxLength leaves no room', () => {
      expect(schemaToFaker({ type: 'string', format: 'email', maxLength: 5 })).toBe(
        'faker.internet.email()',
      )
    })

    it.concurrent('keeps a fixed-length format as it is', () => {
      expect(schemaToFaker({ type: 'string', format: 'uuid', maxLength: 36 })).toBe(
        'faker.string.uuid()',
      )
    })
  })

  describe('minProperties', () => {
    it.concurrent('always draws enough optional properties', () => {
      expect(
        schemaToFaker({
          type: 'object',
          minProperties: 1,
          properties: { theme: { type: 'boolean' }, locale: { type: 'boolean' } },
        }),
      ).toBe(
        '{ theme: faker.datatype.boolean(), ...(faker.datatype.boolean() ? { locale: faker.datatype.boolean() } : {}) }',
      )
    })
  })

  describe('pattern with escaped punctuation', () => {
    it.concurrent('draws the escaped character itself', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^[a-z]{3}\\.com$' })).toBe(
        "faker.helpers.fromRegExp('[a-z]{3}[.]com')",
      )
    })
  })

  describe('vendor extensions', () => {
    it.concurrent('joins x-startsWith, x-includes and x-endsWith around the value', () => {
      expect(
        schemaToFaker({
          type: 'string',
          'x-startsWith': 'https://',
          'x-includes': '/api/',
          'x-endsWith': '.test',
        }),
      ).toBe(
        "['https://', faker.string.alpha({ length: { min: 5, max: 20 } }), '/api/', '.test'].join('')",
      )
    })

    it.concurrent('draws the uuid version x-uuidVersion names', () => {
      expect(schemaToFaker({ type: 'string', format: 'uuid', 'x-uuidVersion': 'v8' })).toBe(
        "faker.helpers.fromRegExp('[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}')",
      )
    })

    it.concurrent('draws a hex digest as long as x-hashAlg makes it', () => {
      expect(schemaToFaker({ type: 'string', 'x-hashAlg': 'sha256', 'x-hashEnc': 'hex' })).toBe(
        "faker.string.hexadecimal({ length: 64, casing: 'lower', prefix: '' })",
      )
    })

    it.concurrent('separates a mac address by x-macDelimiter', () => {
      expect(schemaToFaker({ type: 'string', format: 'mac', 'x-macDelimiter': '-' })).toBe(
        "faker.internet.mac().replaceAll(':', '-')",
      )
    })

    it.concurrent('upper-cases a value for x-uppercase', () => {
      expect(schemaToFaker({ type: 'string', 'x-uppercase': true })).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } }).toUpperCase()',
      )
    })
  })

  describe('contains', () => {
    it.concurrent('adds the value the array has to contain', () => {
      expect(
        schemaToFaker({
          type: 'array',
          items: { type: 'string' },
          contains: { const: 'important' },
        }),
      ).toBe(
        '[...Array.from({ length: faker.number.int({ min: 1, max: 10 }) }, () => (faker.string.alpha({ length: { min: 5, max: 20 } }))), "important" as const]',
      )
    })
  })

  describe('contentEncoding', () => {
    it.concurrent('encodes a value of contentSchema as base64', () => {
      expect(
        schemaToFaker({
          type: 'string',
          contentEncoding: 'base64',
          contentSchema: { type: 'boolean' },
        }),
      ).toBe('(btoa(JSON.stringify(faker.datatype.boolean())) as any)')
    })
  })

  describe('if / then', () => {
    it.concurrent('always draws what then requires', () => {
      expect(
        schemaToFaker({
          type: 'object',
          properties: { kind: { type: 'boolean' }, feature: { type: 'boolean' } },
          if: { properties: { kind: { const: true } } },
          // oxlint-disable-next-line unicorn/no-thenable -- `then` is the JSON Schema keyword
          then: { required: ['feature'] },
        }),
      ).toBe(
        '{ ...(faker.datatype.boolean() ? { kind: faker.datatype.boolean() } : {}), feature: faker.datatype.boolean() }',
      )
    })
  })

  describe('oneOf with overlapping variants', () => {
    it.concurrent('leaves out a variant whose every value also matches another', () => {
      expect(
        schemaToFaker(
          {
            oneOf: [
              { $ref: '#/components/schemas/User' },
              { $ref: '#/components/schemas/Company' },
              { $ref: '#/components/schemas/Person' },
            ],
          },
          undefined,
          {
            schemas: {
              User: {
                type: 'object',
                required: ['name', 'email'],
                properties: { name: { type: 'string' }, email: { type: 'string' } },
              },
              Company: {
                type: 'object',
                required: ['name'],
                properties: { name: { type: 'string' } },
              },
              Person: {
                type: 'object',
                required: ['displayName'],
                properties: { displayName: { type: 'string' } },
              },
            },
          },
        ),
      ).toBe('faker.helpers.arrayElement([mockCompany(), mockPerson()])')
    })

    it.concurrent('keeps every variant of a discriminated oneOf', () => {
      expect(
        schemaToFaker({
          oneOf: [{ $ref: '#/components/schemas/Cat' }, { $ref: '#/components/schemas/Dog' }],
          discriminator: { propertyName: 'kind' },
        }),
      ).toBe('faker.helpers.arrayElement([mockCat(), mockDog()])')
    })
  })

  describe('pattern with groups', () => {
    it.concurrent('leaves out an optional group', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^[a-z]{2}(-[A-Z]{2})?$' })).toBe(
        "faker.helpers.fromRegExp('[a-z]{2}')",
      )
    })

    it.concurrent('keeps the first alternative of a group', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^(cat|dog)-[0-9]{3}$' })).toBe(
        "faker.helpers.fromRegExp('cat-[0-9]{3}')",
      )
    })

    it.concurrent('repeats a group as often as its quantifier says', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^(?:ab){2}c$' })).toBe(
        "faker.helpers.fromRegExp('ababc')",
      )
    })

    it.concurrent('keeps the first alternative of the whole pattern', () => {
      expect(schemaToFaker({ type: 'string', pattern: '^[0-9]+$|^none$' })).toBe(
        "faker.helpers.fromRegExp('[0-9]+')",
      )
    })
  })

  describe('optional recursive property', () => {
    it.concurrent('is left out once the depth is reached', () => {
      expect(
        schemaToFaker(
          { type: 'object', properties: { next: { $ref: '#/components/schemas/Node' } } },
          undefined,
          { recursive: new Set(['Node']) },
        ),
      ).toBe(
        '{ ...(depth < 2 && faker.datatype.boolean() ? { next: (depth < 2 ? mockNode(depth + 1) : undefined) } : {}) }',
      )
    })
  })

  describe('recursive schemas', () => {
    it.concurrent('stops a recursive $ref at a fixed depth', () => {
      expect(
        schemaToFaker({ $ref: '#/components/schemas/Node' }, undefined, {
          recursive: new Set(['Node']),
        }),
      ).toBe('(depth < 2 ? mockNode(depth + 1) : undefined)')
    })

    it.concurrent('ends an array of recursive items with an empty array', () => {
      expect(
        schemaToFaker({ type: 'array', items: { $ref: '#/components/schemas/Node' } }, undefined, {
          recursive: new Set(['Node']),
        }),
      ).toBe(
        '(depth < 2 ? Array.from({ length: faker.number.int({ min: 1, max: 10 }) }, () => (mockNode(depth + 1))) : [])',
      )
    })

    it.concurrent('calls a non-recursive $ref without a depth', () => {
      expect(
        schemaToFaker({ $ref: '#/components/schemas/Leaf' }, undefined, {
          recursive: new Set(['Node']),
        }),
      ).toBe('mockLeaf()')
    })
  })

  describe('allOf that makes a referenced member required', () => {
    it.concurrent('draws the member after the spread', () => {
      expect(
        schemaToFaker(
          { allOf: [{ $ref: '#/components/schemas/Base' }, { required: ['x'] }] },
          undefined,
          {
            schemas: {
              Base: {
                type: 'object',
                properties: { x: { type: 'boolean' }, y: { type: 'boolean' } },
              },
            },
          },
        ),
      ).toBe('{ ...mockBase(), x: faker.datatype.boolean() }')
    })
  })

  describe('recursive schema inside a union', () => {
    it.concurrent('draws from the other variants once the depth is reached', () => {
      expect(
        schemaToFaker(
          { oneOf: [{ $ref: '#/components/schemas/Node' }, { type: 'boolean' }] },
          undefined,
          { recursive: new Set(['Node']) },
        ),
      ).toBe(
        '(depth < 2 ? faker.helpers.arrayElement([mockNode(depth + 1), faker.datatype.boolean()]) : faker.helpers.arrayElement([faker.datatype.boolean()]))',
      )
    })
  })

  describe('allOf with a member that has no value', () => {
    it.concurrent('leaves a required-only member out of the spread', () => {
      expect(
        schemaToFaker({ allOf: [{ $ref: '#/components/schemas/Base' }, { required: ['x'] }] }),
      ).toBe('{ ...mockBase() }')
    })
  })

  describe('multipleOf', () => {
    it.concurrent('appends multipleOf for integer', () => {
      expect(schemaToFaker({ type: 'integer', multipleOf: 5 })).toBe(
        'faker.number.int({ min: 1, max: 1000, multipleOf: 5 })',
      )
    })

    it.concurrent('expands only an open bound to reach the next multiple', () => {
      const item = { type: 'integer', multipleOf: 1600 } as const
      expect(schemaToFaker(item)).toBe('faker.number.int({ min: 1, max: 1600, multipleOf: 1600 })')
      expect(schemaToFaker({ ...item, minimum: 1700 })).toBe(
        'faker.number.int({ min: 1700, max: 3200, multipleOf: 1600 })',
      )
      expect(schemaToFaker({ ...item, maximum: -1601 })).toBe(
        'faker.number.int({ min: -3200, max: -1601, multipleOf: 1600 })',
      )
      expect(schemaToFaker({ ...item, maximum: 1500 })).toBe(
        'faker.number.int({ min: 0, max: 1500, multipleOf: 1600 })',
      )
    })

    it.concurrent('uses an exact decimal bound when it is the only valid multiple', () => {
      for (const value of [1.8, -1.8, 0]) {
        expect(
          schemaToFaker({ type: 'number', minimum: value, maximum: value, multipleOf: 0.6 }),
        ).toBe(String(value))
      }
      expect(
        schemaToFaker({ type: 'number', minimum: 0.29, maximum: 0.29, multipleOf: 0.01 }),
      ).toBe('0.29')
    })

    it.concurrent('samples both exact endpoints when they are adjacent multiples', () => {
      for (const [minimum, maximum, multipleOf] of [
        [0.2, 0.3, 0.1],
        [-0.3, -0.2, 0.1],
        [0.28, 0.29, 0.01],
        [1.8, 2.4, 0.6],
        [0.00002, 0.00003, 0.00001],
      ] as const) {
        expect(schemaToFaker({ type: 'number', minimum, maximum, multipleOf })).toBe(
          `faker.helpers.arrayElement([${minimum}, ${maximum}])`,
        )
      }
    })

    it.concurrent('appends multipleOf alongside minimum/maximum', () => {
      expect(schemaToFaker({ type: 'integer', minimum: 10, maximum: 100, multipleOf: 5 })).toBe(
        'faker.number.int({ min: 10, max: 100, multipleOf: 5 })',
      )
    })

    it.concurrent('drops fractionDigits when float has multipleOf', () => {
      expect(schemaToFaker({ type: 'number', format: 'float', multipleOf: 0.5 })).toBe(
        'faker.number.float({ min: 1, max: 1000, multipleOf: 0.5 })',
      )
    })
  })

  describe('unsatisfiable range (input is source of truth)', () => {
    it.concurrent('passes through inverted minimum/maximum unchanged', () => {
      expect(schemaToFaker({ type: 'integer', minimum: 10, maximum: 5 })).toBe(
        'faker.number.int({ min: 10, max: 5 })',
      )
    })
  })

  describe('array options', () => {
    it.concurrent('defaults array length to min 1 max 10 when bounds are omitted', () => {
      expect(schemaToFaker({ type: 'array', items: { type: 'boolean' } })).toBe(
        'Array.from({ length: faker.number.int({ min: 1, max: 10 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('applies arrayMin and arrayMax to generated array length', () => {
      expect(
        schemaToFaker({ type: 'array', items: { type: 'boolean' } }, undefined, {
          arrayMin: 2,
          arrayMax: 10,
        }),
      ).toBe(
        'Array.from({ length: faker.number.int({ min: 2, max: 10 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('keeps arrayMin 0 instead of coercing the falsy value to 1', () => {
      expect(
        schemaToFaker({ type: 'array', items: { type: 'boolean' } }, undefined, { arrayMin: 0 }),
      ).toBe(
        'Array.from({ length: faker.number.int({ min: 0, max: 10 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('honors minItems when items is omitted', () => {
      expect(schemaToFaker({ type: 'array', minItems: 1, maxItems: 1 })).toBe('[null]')
    })

    it.concurrent('honors minItems when items is true', () => {
      expect(schemaToFaker({ type: 'array', items: true, minItems: 2 })).toBe(
        'Array.from({ length: 2 }, () => null)',
      )
    })

    it.concurrent('uses distinct values when unrestricted items must be unique', () => {
      expect(schemaToFaker({ type: 'array', minItems: 3, uniqueItems: true })).toBe(
        'Array.from({ length: 3 }, (_, index) => index)',
      )
    })

    it.concurrent('clamps arrayMin to maxItems when items is omitted', () => {
      expect(schemaToFaker({ type: 'array', maxItems: 1 }, undefined, { arrayMin: 4 })).toBe(
        '[null]',
      )
    })

    it.concurrent('keeps an empty array when no items are required or allowed', () => {
      expect(schemaToFaker({ type: 'array' })).toBe('[]')
      expect(schemaToFaker({ type: 'array', items: true, maxItems: 0 })).toBe('[]')
      expect(schemaToFaker({ type: 'array', items: false })).toBe('[]')
    })

    it.concurrent.each(['oneOf', 'anyOf'] as const)(
      'draws typed array variants from %s before falling back to unrestricted items',
      (keyword) => {
        const variants = [
          { type: 'array', items: { type: 'string' } },
          { type: 'array', items: { type: 'integer' } },
        ] as const
        for (const parent of [{}, { items: true }] as const) {
          expect(
            schemaToFaker({ type: 'array', ...parent, minItems: 1, [keyword]: variants }),
          ).toBe(
            `faker.helpers.arrayElement([${variants.map((v) => schemaToFaker(v)).join(', ')}])`,
          )
        }
      },
    )

    it.concurrent('keeps the outer length bounds on array variants', () => {
      const branch = { type: 'array', items: { type: 'boolean' }, maxItems: 5 } as const
      expect(schemaToFaker({ type: 'array', minItems: 2, maxItems: 3, anyOf: [branch] })).toBe(
        `faker.helpers.arrayElement([${schemaToFaker({ ...branch, minItems: 2, maxItems: 3 })}])`,
      )
    })

    it.concurrent('keeps the scalar type when only one item schema declares it', () => {
      const typed = { type: 'array', items: { type: 'string' } } as const
      const length = { type: 'array', items: { minLength: 1 } } as const
      const expected = schemaToFaker({ type: 'array', items: { type: 'string', minLength: 1 } })
      for (const allOf of [
        [typed, length],
        [length, typed],
      ]) {
        expect(schemaToFaker({ type: 'array', items: true, allOf })).toBe(expected)
      }
    })

    it.concurrent('keeps only lengths that can satisfy an empty item range', () => {
      const allOf = [
        { type: 'array', items: { type: 'integer', minimum: 10 } },
        { type: 'array', items: { type: 'integer', maximum: 5 } },
      ] as const
      const empty = { type: 'array', items: true, allOf } as const
      const strings = { type: 'array', items: { type: 'string' } } as const
      expect(schemaToFaker(empty)).toBe('[]')
      expect(schemaToFaker({ type: 'array', oneOf: [{ ...empty, minItems: 1 }, strings] })).toBe(
        `faker.helpers.arrayElement([${schemaToFaker(strings)}])`,
      )
    })

    it.concurrent('checks the common item type and step before drawing any values', () => {
      const ints = { type: 'integer', minimum: 4, multipleOf: 3 } as const
      const values = { type: 'integer', enum: [1, 2, 3, 4] } as const
      const decimal = { type: 'number', minimum: 0.1, multipleOf: 0.2 } as const
      const tiny = { type: 'number', minimum: 0.00003, multipleOf: 0.00001 } as const
      const cases: readonly [Schema, Schema, Schema | null][] = [
        [ints, { type: 'string' }, null],
        [values, { minimum: 2, maximum: 3 }, { ...values, enum: [2, 3] }],
        [values, { exclusiveMinimum: 2, exclusiveMaximum: 4 }, { ...values, enum: [3] }],
        [values, { multipleOf: 2 }, { ...values, enum: [2, 4] }],
        [values, { minimum: 5 }, null],
        [
          { type: 'number', enum: [0.28, 0.29, 0.3] },
          { multipleOf: 0.03 },
          { type: 'number', enum: [0.3] },
        ],
        [
          { type: 'string', enum: ['a', 'bb', 'ccc'] },
          { minLength: 2, maxLength: 2 },
          { type: 'string', enum: ['bb'] },
        ],
        [{ type: 'string' }, { type: ['string', 'null'] }, { type: 'string' }],
        [{ type: ['string', 'null'] }, { type: ['null', 'string'] }, { type: ['string', 'null'] }],
        [{ type: ['string', 'null'] }, { type: ['boolean', 'null'] }, { type: 'null' }],
        [
          { type: ['integer', 'null'] },
          { type: ['number', 'null'] },
          { type: ['integer', 'null'] },
        ],
        [{ type: 'boolean' }, { type: ['integer', 'null'] }, null],
        [
          { type: 'number', minimum: 1.7, multipleOf: 0.2 },
          { maximum: 1.7, multipleOf: 0.3 },
          null,
        ],
        [ints, { type: 'number', maximum: 5 }, null],
        [ints, { type: 'number', maximum: 6 }, { ...ints, maximum: 6 }],
        [decimal, { maximum: 0.5, multipleOf: 0.3 }, null],
        [decimal, { maximum: 0.6, multipleOf: 0.3 }, { ...decimal, maximum: 0.6, multipleOf: 0.6 }],
        [tiny, { maximum: 0.00003 }, { ...tiny, maximum: 0.00003 }],
        [
          { type: 'number', minimum: 0.28, multipleOf: 0.01 },
          { maximum: 0.29 },
          { type: 'number', minimum: 0.28, maximum: 0.29, multipleOf: 0.01 },
        ],
        [{ type: 'integer' }, { multipleOf: 1.5 }, { type: 'integer', multipleOf: 3 }],
        [
          { type: ['integer', 'null'] },
          { type: ['number', 'null'], minimum: 2, maximum: 4, multipleOf: 1.5 },
          { type: ['integer', 'null'], minimum: 2, maximum: 4, multipleOf: 3 },
        ],
      ]
      for (const [left, right, result] of cases) {
        const expected = result === null ? '[]' : schemaToFaker({ type: 'array', items: result })
        for (const pair of [
          [left, right],
          [right, left],
        ]) {
          const allOf = pair.map((items) => ({ type: 'array', items }) as const)
          expect(schemaToFaker({ type: 'array', items: true, allOf })).toBe(expected)
        }
      }
    })

    it.concurrent('only draws null when no integer satisfies the shared step', () => {
      const integers: Schema = { type: ['integer', 'null'] }
      const numbers: Schema = { type: ['number', 'null'], minimum: 2, maximum: 2, multipleOf: 1.5 }
      const array = { type: 'array', minItems: 1, maxItems: 1 } as const
      for (const pair of [
        [integers, numbers],
        [numbers, integers],
      ]) {
        const allOf = pair.map((items) => ({ type: 'array', items }) as const)
        expect(schemaToFaker({ ...array, items: true, allOf })).toBe(
          schemaToFaker({ ...array, items: { type: 'null' } }),
        )
      }
    })

    it.concurrent('applies item refinements to this use of a component only', () => {
      const Word = { type: 'string' } as const
      const Row = { type: 'array', items: { type: 'integer' }, maxItems: 1 } as const
      const ComposedRow = {
        type: 'array',
        maxItems: 1,
        items: true,
        allOf: [{ type: 'array', items: { type: 'integer' } }],
      } as const
      const options = { schemas: { Word, Row, ComposedRow } }
      for (const [name, constraint] of [
        ['Word', { minLength: 1 }],
        ['Row', { type: 'array', minItems: 1 }],
        ['ComposedRow', { type: 'array', minItems: 1 }],
      ] as const) {
        const ref = { $ref: `#/components/schemas/${name}` } as const
        const expected = schemaToFaker({
          type: 'array',
          items: { ...(name === 'Word' ? Word : Row), ...constraint },
        })
        for (const pair of [
          [ref, constraint],
          [constraint, ref],
        ]) {
          const allOf = pair.map((items) => ({ type: 'array', items }) as const)
          expect(schemaToFaker({ type: 'array', items: true, allOf }, undefined, options)).toBe(
            expected,
          )
        }
        expect(schemaToFaker(ref, undefined, options)).toBe(`mock${name}()`)
      }
      expect(Word).toStrictEqual({ type: 'string' })
      expect(Row).toStrictEqual({ type: 'array', items: { type: 'integer' }, maxItems: 1 })
    })

    it.concurrent('keeps a bounded recursive item factory inside a non-recursive array', () => {
      const ref = { $ref: '#/components/schemas/Row' } as const
      const Row = { type: 'array', items: { anyOf: [{ type: 'string' }, ref] } } as const
      const nested = { type: 'array', items: ref } as const
      for (const [items, other] of [
        [ref, nested],
        [nested, ref],
      ] as const) {
        const Result = {
          type: 'array',
          minItems: 1,
          maxItems: 1,
          items,
          allOf: [{ type: 'array', items: other }],
        } as const
        const actual = schemaToFaker(Result, undefined, { schemas: { Row, Result } })
        expect(actual).toBe(schemaToFaker({ ...Result, allOf: [], items: nested }))
      }
    })

    it.concurrent('ends different recursive array items at a shared empty array', () => {
      const ref = { $ref: '#/components/schemas/Row' } as const
      const Other = { type: 'array', items: ref } as const
      const Row = {
        type: 'array',
        items: { anyOf: [{ type: 'string' }, { $ref: '#/components/schemas/Other' }] },
      } as const
      const result = schemaToFaker(
        { type: 'array', items: ref, allOf: [{ type: 'array', items: Other }] },
        undefined,
        { schemas: { Row, Other } },
      )
      const terminal = { type: 'array', maxItems: 0 } as const
      expect(result).toBe(
        schemaToFaker({ type: 'array', items: { type: 'array', items: terminal } }),
      )
    })

    it.concurrent('rejects const and referenced object choices that cannot satisfy the other item', () => {
      const integer = { type: 'integer', minimum: 1 } as const
      const Thing = { type: 'object', properties: { id: integer } } as const
      const one = { type: 'integer', const: 1 } as const
      for (const [choice, expected] of [
        [{ anyOf: [{ type: 'integer', const: 0 }, one] }, one],
        [{ anyOf: [{ $ref: '#/components/schemas/Thing' }, { type: 'integer' }] }, integer],
      ] as const) {
        for (const pair of [
          [choice, integer],
          [integer, choice],
        ]) {
          const allOf = pair.map((items) => ({ type: 'array', items }) as const)
          const result = schemaToFaker({ type: 'array', allOf }, undefined, { schemas: { Thing } })
          expect(result).toBe(schemaToFaker({ type: 'array', items: expected }))
        }
      }
    })

    it.concurrent('keeps the bounds on a referenced union while narrowing its choices', () => {
      const Word = { type: 'string', minLength: 3 } as const
      const Choice = {
        anyOf: [{ $ref: '#/components/schemas/Word' }, { type: 'integer' }],
      } as const
      const result = schemaToFaker(
        {
          type: 'array',
          items: { $ref: '#/components/schemas/Choice' },
          allOf: [{ type: 'array', items: { type: 'string', maxLength: 5 } }],
        },
        undefined,
        { schemas: { Word, Choice } },
      )
      expect(result).toBe(schemaToFaker({ type: 'array', items: { ...Word, maxLength: 5 } }))
    })

    it.concurrent('narrows each anyOf item against the other array', () => {
      const integer = { type: 'integer' } as const
      const string = { type: 'string' } as const
      const array = { type: 'array', items: integer } as const
      for (const anyOf of [
        [integer, string],
        [string, integer],
      ]) {
        const union = { type: 'array', items: { anyOf } } as const
        expect(schemaToFaker({ ...array, allOf: [union] })).toBe(schemaToFaker(array))
        expect(schemaToFaker({ ...union, allOf: [array] })).toBe(schemaToFaker(array))
      }
    })

    it.concurrent('keeps an item ban and omits a union branch that also requires items', () => {
      const strings = { type: 'array', items: { type: 'string' } } as const
      const none = { type: 'array', items: false } as const
      for (const allOf of [
        [strings, none],
        [none, strings],
        [strings, { items: false }],
      ] as const) {
        const empty = { type: 'array', items: true, allOf } as const
        expect(schemaToFaker(empty)).toBe('[]')
        expect(schemaToFaker({ type: 'array', anyOf: [{ ...empty, minItems: 1 }, strings] })).toBe(
          `faker.helpers.arrayElement([${schemaToFaker(strings)}])`,
        )
      }
    })

    it.concurrent('intersects item ranges and array bounds without a repeated type', () => {
      const first = { type: 'array', items: { type: 'integer', minimum: 7, maximum: 10 } } as const
      const second = { type: 'array', items: { type: 'integer', minimum: 2, maximum: 8 } } as const
      const combined = {
        type: 'array',
        minItems: 1,
        maxItems: 1,
        items: { type: 'integer', minimum: 7, maximum: 8 },
      } as const
      for (const pair of [
        [first, second],
        [second, first],
      ]) {
        expect(
          schemaToFaker({ type: 'array', minItems: 1, allOf: [...pair, { maxItems: 1 }] }),
        ).toBe(schemaToFaker(combined))
      }
    })

    it.concurrent('selects only enum values accepted by every array member', () => {
      const actual = schemaToFaker({
        type: 'array',
        allOf: [
          { type: 'array', items: { type: 'string', enum: ['ok', 'left'] } },
          { type: 'array', items: { type: 'string', enum: ['right', 'ok'] } },
        ],
      })
      expect(actual).toBe(schemaToFaker({ type: 'array', items: { type: 'string', enum: ['ok'] } }))
    })

    it.concurrent('limits a referenced array only where the bound is declared', () => {
      const list = { type: 'array', items: { type: 'string' } } as const
      const ref = { $ref: '#/components/schemas/StringList' } as const
      const options = { schemas: { StringList: list } }
      const bounded = { type: 'array', maxItems: 1, oneOf: [ref] } as const
      expect(schemaToFaker(bounded, undefined, options)).toBe(
        `faker.helpers.arrayElement([${schemaToFaker({ ...list, maxItems: 1 })}])`,
      )
      expect(schemaToFaker(ref, undefined, options)).toBe('mockStringList()')
      expect(list).toStrictEqual({ type: 'array', items: { type: 'string' } })
    })

    it.concurrent('rechecks a conditional length after narrowing the allowed items', () => {
      const schema = {
        type: 'array',
        items: { type: 'integer', enum: [1, 2] },
        if: { type: 'array', minItems: 2 },
        // oxlint-disable-next-line unicorn/no-thenable -- `then` is the JSON Schema keyword
        then: false,
        else: { type: 'array', items: { type: 'integer', minimum: 3 } },
      } as const
      expect(schemaToFaker(schema)).toBe('[]')
    })

    it.concurrent('applies items: false only after the permitted prefix', () => {
      const tuple = { type: 'array', prefixItems: [{ type: 'string' }], items: false } as const
      const words = { type: 'array', items: { type: 'string', enum: ['ok'] } } as const
      for (const allOf of [
        [tuple, words],
        [words, tuple],
      ]) {
        expect(schemaToFaker({ type: 'array', minItems: 1, maxItems: 1, allOf })).toBe(
          '[faker.helpers.arrayElement(["ok"] as const)]',
        )
      }
      const prefix = { prefixItems: tuple.prefixItems, items: false, allOf: [words] } as const
      expect(schemaToFaker(prefix)).toBe('[faker.helpers.arrayElement(["ok"] as const)]')
      expect(schemaToFaker({ ...tuple, allOf: [words] })).toBe(schemaToFaker(prefix))
    })

    it.concurrent('counts required matches toward the selected length', () => {
      const schema = {
        type: 'array',
        items: { type: 'string' },
        contains: { const: 'ID-1' },
        minItems: 1,
        if: { type: 'array', minItems: 1, maxItems: 1 },
        // oxlint-disable-next-line unicorn/no-thenable -- `then` is the JSON Schema keyword
        then: false,
      } as const
      const other = schemaToFaker({ type: 'array', items: schema.items, minItems: 1, maxItems: 1 })
      expect(schemaToFaker(schema)).toBe(`[...${other}, "ID-1" as const]`)
      expect(schemaToFaker({ ...schema, minContains: 2 })).toBe(
        '["ID-1" as const, "ID-1" as const]',
      )
      expect(schemaToFaker({ ...schema, items: true })).toBe(
        '[...Array.from({ length: 1 }, () => null), "ID-1" as const]',
      )
    })

    it.concurrent('draws required matches from the items allowed by both members', () => {
      const items = { type: 'array', items: { type: 'integer', enum: [-1, 0] } } as const
      const match = { type: 'array', contains: { type: 'integer' } } as const
      for (const allOf of [
        [items, match],
        [match, items],
      ]) {
        expect(schemaToFaker({ type: 'array', minItems: 1, maxItems: 1, allOf })).toBe(
          '[faker.helpers.arrayElement([-1, 0] as const)]',
        )
      }
    })

    it.concurrent('fills only the trailing slots allowed after a prefix', () => {
      const word = { type: 'string' } as const
      const number = { type: 'integer' } as const
      const pair = { type: 'array', prefixItems: [word, number] } as const
      const tail = { ...pair, prefixItems: [word], items: number, minItems: 2, maxItems: 2 }
      expect(schemaToFaker(tail)).toBe(schemaToFaker(pair))
      expect(schemaToFaker({ ...pair, maxItems: 1 })).toBe(`[${schemaToFaker(word)}]`)
      expect(schemaToFaker({ ...pair, maxItems: 0 })).toBe('[]')
      expect(schemaToFaker({ ...tail, items: false })).toBe(`[${schemaToFaker(word)}]`)
    })

    it.concurrent('allows different entries to satisfy the parent and branch', () => {
      const words = {
        type: 'array',
        items: { type: 'string' },
        contains: { const: 'ID-1' },
      } as const
      const other = { type: 'array', contains: { type: 'string', minLength: 5 } } as const
      const longer = schemaToFaker(other.contains)
      const result = `["ID-1" as const, ${longer}]`
      for (const minItems of [1, 2]) {
        expect(
          schemaToFaker({
            ...words,
            minItems,
            if: { minItems: 1 },
            // oxlint-disable-next-line unicorn/no-thenable -- `then` is the JSON Schema keyword
            then: other,
          }),
        ).toBe(result)
        expect(schemaToFaker({ ...words, minItems, if: { maxItems: 0 }, else: other })).toBe(result)
      }
    })

    it.concurrent('lets one slot satisfy compatible matches and counts it once', () => {
      const one = { type: 'array', minItems: 1, maxItems: 1 } as const
      const integer = { type: 'array', contains: { type: 'integer' } } as const
      const zero = { type: 'array', contains: { const: 0 } } as const
      expect(schemaToFaker({ ...one, allOf: [integer, zero] })).toBe('[0 as const]')
      expect(schemaToFaker({ ...one, allOf: [zero, integer] })).toBe('[0 as const]')
      expect(schemaToFaker({ ...one, uniqueItems: true, allOf: [zero, zero] })).toBe('[0 as const]')
    })

    it.concurrent('fits a required match to the prefix or its tail', () => {
      const tuple = {
        type: 'array',
        minItems: 2,
        maxItems: 2,
        prefixItems: [{ type: 'string' }],
        items: { type: 'integer' },
      } as const
      expect(schemaToFaker({ ...tuple, contains: { const: 'word' } })).toBe(
        `["word" as const, ${schemaToFaker(tuple.items)}]`,
      )
      expect(schemaToFaker({ ...tuple, contains: { const: 0 } })).toBe(
        `[${schemaToFaker(tuple.prefixItems[0])}, 0 as const]`,
      )
    })

    it.concurrent('retains the valid length after a false conditional branch', () => {
      const schema = {
        type: 'array',
        minItems: 1,
        if: { type: 'array', minItems: 1, maxItems: 1 },
        // oxlint-disable-next-line unicorn/no-thenable -- `then` is the JSON Schema keyword
        then: false,
      } as const
      for (const item of [schema, { ...schema, else: true }, { ...schema, else: {} }] as const) {
        expect(schemaToFaker(item)).toBe('Array.from({ length: 2 }, () => null)')
        const items = { type: 'integer' } as const
        expect(schemaToFaker({ ...item, items })).toBe(
          schemaToFaker({ type: 'array', items, minItems: 2, maxItems: 2 }),
        )
      }
      expect(
        schemaToFaker({
          type: 'array',
          items: { type: 'integer' },
          if: { type: 'array', maxItems: 0 },
          else: false,
        }),
      ).toBe('[]')
    })

    it.concurrent('keeps the condition true only if the selected length permits it', () => {
      const schema = {
        type: 'array',
        if: { type: 'array', maxItems: 1 },
        // oxlint-disable-next-line unicorn/no-thenable -- `then` is the JSON Schema keyword
        then: { type: 'array', minItems: 3, items: { type: 'string' } },
        else: { type: 'array', items: { type: 'integer' } },
      } as const
      expect(schemaToFaker(schema, undefined, { arrayMin: 1 })).toBe(
        schemaToFaker({ ...schema.else, minItems: 2, maxItems: 2 }),
      )
    })

    it.concurrent('avoids values excluded by either the parent or the selected branch', () => {
      expect(
        schemaToFaker({
          type: 'array',
          minItems: 1,
          not: { const: [null] },
          if: false,
          else: { type: 'array', not: { enum: [[0], [1]] } },
        }),
      ).toBe('[2]')
    })

    it.concurrent('keeps arrayMin without returning an array excluded by not', () => {
      expect(
        schemaToFaker({ type: 'array', not: { const: [null] } }, undefined, { arrayMin: 1 }),
      ).toBe('[0]')
      expect(schemaToFaker({ type: 'array', minItems: 1, not: { const: [0] } })).toBe('[null]')
      expect(
        schemaToFaker({ type: 'array', minItems: 2, uniqueItems: true, not: { const: [0, 1] } }),
      ).toBe('Array.from({ length: 2 }, (_, index) => index + 1)')
    })

    it.concurrent('uses the items of the branch selected by the generated array length', () => {
      const schema = {
        type: 'array',
        if: { type: 'array', minItems: 1 },
        // oxlint-disable-next-line unicorn/no-thenable -- `then` is the JSON Schema keyword
        then: { type: 'array', items: { type: 'string' } },
      } as const
      expect(schemaToFaker(schema, undefined, { arrayMin: 1 })).toBe(
        schemaToFaker({ ...schema.then, minItems: 1, maxItems: 1 }),
      )
      expect(schemaToFaker(schema)).toBe('[]')
      expect(
        schemaToFaker({
          ...schema,
          if: { type: 'array', maxItems: 1 },
          else: { type: 'array', items: { type: 'integer' } },
          minItems: 2,
        }),
      ).toBe(schemaToFaker({ type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 2 }))
    })

    it.concurrent('uses schema minItems and maxItems for array length', () => {
      expect(
        schemaToFaker({ type: 'array', items: { type: 'boolean' }, minItems: 2, maxItems: 5 }),
      ).toBe(
        'Array.from({ length: faker.number.int({ min: 2, max: 5 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('lets schema minItems and maxItems win over arrayMin and arrayMax', () => {
      expect(
        schemaToFaker(
          { type: 'array', items: { type: 'boolean' }, minItems: 2, maxItems: 4 },
          undefined,
          {
            arrayMin: 1,
            arrayMax: 99,
          },
        ),
      ).toBe(
        'Array.from({ length: faker.number.int({ min: 2, max: 4 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('floors the default upper bound to minItems so a lone minItems never inverts', () => {
      expect(schemaToFaker({ type: 'array', items: { type: 'boolean' }, minItems: 20 })).toBe(
        'Array.from({ length: faker.number.int({ min: 20, max: 20 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('fills the lower bound from default when only maxItems is set', () => {
      expect(schemaToFaker({ type: 'array', items: { type: 'boolean' }, maxItems: 5 })).toBe(
        'Array.from({ length: faker.number.int({ min: 1, max: 5 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('passes an inverted minItems/maxItems through unchanged (input is source of truth)', () => {
      expect(
        schemaToFaker({ type: 'array', items: { type: 'boolean' }, minItems: 5, maxItems: 3 }),
      ).toBe(
        'Array.from({ length: faker.number.int({ min: 5, max: 3 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('floors the default string max to minLength so a lone minLength never inverts', () => {
      expect(schemaToFaker({ type: 'string', minLength: 25 })).toBe(
        'faker.string.alpha({ length: { min: 25, max: 25 } })',
      )
    })

    it.concurrent('defaults string length to min 5 max 20 when bounds are omitted', () => {
      expect(schemaToFaker({ type: 'string' })).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })

    it.concurrent('wraps optional and nullable properties by default', () => {
      expect(
        schemaToFaker({
          type: 'object',
          properties: { a: { type: 'string' }, b: { type: 'string', nullable: true } },
          required: ['b'],
        }),
      ).toBe(
        '{ ...(faker.datatype.boolean() ? { a: faker.string.alpha({ length: { min: 5, max: 20 } }) } : {}), b: faker.helpers.arrayElement([faker.string.alpha({ length: { min: 5, max: 20 } }), null]) }',
      )
    })
  })

  describe('fallback', () => {
    it.concurrent('returns undefined for empty schema', () => {
      expect(schemaToFaker({})).toBe('undefined')
    })

    it.concurrent('returns boolean for boolean type', () => {
      expect(schemaToFaker({ type: 'boolean' })).toBe('faker.datatype.boolean()')
    })

    it.concurrent('returns undefined for unknown type', () => {
      expect(schemaToFaker({ type: 'date' })).toBe('undefined')
    })
  })

  describe('property names that are not identifiers', () => {
    it.concurrent.each([
      ['first-name', "'first-name'"],
      ['user.name', "'user.name'"],
      ['full name', "'full name'"],
      ['1st', "'1st'"],
      ["it's", "'it\\'s'"],
    ])('quotes the %s key', (name, key) => {
      expect(
        schemaToFaker({
          type: 'object',
          required: [name],
          properties: { [name]: { type: 'boolean' } },
        }),
      ).toBe(`{ ${key}: faker.datatype.boolean() }`)
    })

    it.concurrent('emits a key that is a JS expression as an inert string key', () => {
      const name = 'a: (globalThis.pwned = true), b'
      expect(
        schemaToFaker({
          type: 'object',
          required: [name],
          properties: { [name]: { type: 'boolean' } },
        }),
      ).toBe("{ 'a: (globalThis.pwned = true), b': faker.datatype.boolean() }")
    })

    it.concurrent('leaves identifier keys (reserved words included) unquoted', () => {
      expect(
        schemaToFaker({
          type: 'object',
          required: ['class', '$id'],
          properties: { class: { type: 'boolean' }, $id: { type: 'boolean' } },
        }),
      ).toBe('{ class: faker.datatype.boolean(), $id: faker.datatype.boolean() }')
    })
  })

  describe('mockFunctionName', () => {
    it.concurrent.each([
      ['User', 'mockUser'],
      ['user', 'mockuser'],
      ['api.v1.User', 'mockapiv1User'],
      ['User_Profile', 'mockUser_Profile'],
      ['User-Profile', 'mockUserProfile'],
      ['User Profile', 'mockUserProfile'],
    ])('%s -> %s', (name, expected) => {
      expect(mockFunctionName(name)).toBe(expected)
    })

    it.concurrent('calls a hyphenated component through the same sanitized name', () => {
      expect(schemaToFaker({ $ref: '#/components/schemas/User-Profile' })).toBe('mockUserProfile()')
    })
  })

  describe('property-name hints respect the declared type', () => {
    it.concurrent.each([
      ['status', 'integer', 'faker.number.int({ min: 1, max: 1000 })'],
      ['createdAt', 'integer', 'faker.number.int({ min: 1, max: 1000 })'],
      ['type', 'integer', 'faker.number.int({ min: 1, max: 1000 })'],
      ['price', 'integer', 'faker.number.int({ min: 1, max: 1000 })'],
      ['name', 'number', 'faker.number.float({ min: 1, max: 1000, fractionDigits: 2 })'],
      ['email', 'boolean', 'faker.datatype.boolean()'],
    ] as const)('ignores the %s hint on a %s', (name, type, expected) => {
      expect(schemaToFaker({ type }, name)).toBe(expected)
    })

    it.concurrent('keeps an integer hint on a number (every integer is a number)', () => {
      expect(schemaToFaker({ type: 'number' }, 'age')).toBe(
        'faker.number.int({ min: 1, max: 120 })',
      )
    })

    it.concurrent('keeps using hints for an untyped schema', () => {
      expect(schemaToFaker({}, 'email')).toBe('faker.internet.email()')
    })

    it.concurrent.each([
      ['created_at', 'faker.date.past().toISOString()'],
      ['first_name', 'faker.person.firstName()'],
      ['first-name', 'faker.person.firstName()'],
      ['zip_code', 'faker.location.zipCode()'],
    ])('matches the snake/kebab-case name %s', (name, expected) => {
      expect(schemaToFaker({ type: 'string' }, name)).toBe(expected)
    })

    it.concurrent.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
      'does not resolve the Object.prototype member %s as a hint',
      (name) => {
        expect(schemaToFaker({ type: 'string' }, name)).toBe(
          'faker.string.alpha({ length: { min: 5, max: 20 } })',
        )
      },
    )
  })

  describe('format hints respect the declared type', () => {
    it.concurrent('does not emit a bigint for a string int64', () => {
      expect(schemaToFaker({ type: 'string', format: 'int64' })).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })

    it.concurrent('does not emit an integer for a number int64 (z.number(), not z.int64())', () => {
      expect(schemaToFaker({ type: 'number', format: 'int64' })).toBe(
        'faker.number.float({ min: 1, max: 1000, fractionDigits: 2 })',
      )
    })

    it.concurrent('does not emit a string for an integer with a string format', () => {
      expect(schemaToFaker({ type: 'integer', format: 'email' })).toBe(
        'faker.number.int({ min: 1, max: 1000 })',
      )
    })

    it.concurrent.each<[Format, string]>([
      ['uuidv7', 'faker.string.uuid({ version: 7 })'],
      ['ulid', 'faker.string.ulid()'],
      ['nanoid', 'faker.string.nanoid()'],
      ['jwt', 'faker.internet.jwt()'],
      ['duration', '`P${faker.number.int({ min: 1, max: 30 })}D`'],
      ['e164', "faker.phone.number({ style: 'international' })"],
      ['creditCard', 'faker.finance.creditCardNumber()'],
      ['iban', 'faker.finance.iban()'],
      ['currencyCode', "faker.helpers.arrayElement(['USD', 'EUR', 'JPY', 'GBP'])"],
      ['ksuid', 'faker.string.alphanumeric(27)'],
      ['xid', "faker.string.fromCharacters('0123456789abcdefghijklmnopqrstuv', 20)"],
      ['cidrv4', '`${faker.internet.ipv4()}/${faker.number.int({ min: 0, max: 32 })}`'],
    ])('maps the %s format', (format, expected) => {
      expect(schemaToFaker({ type: 'string', format })).toBe(expected)
    })
  })

  describe('OpenAPI 3.1 type arrays', () => {
    it.concurrent('mocks a nullable string', () => {
      expect(schemaToFaker({ type: ['string', 'null'] })).toBe(
        'faker.helpers.arrayElement([faker.string.alpha({ length: { min: 5, max: 20 } }), null])',
      )
    })

    it.concurrent('mocks a single-member type array as that type', () => {
      expect(schemaToFaker({ type: ['integer'], minimum: 3, maximum: 4 })).toBe(
        'faker.number.int({ min: 3, max: 4 })',
      )
    })

    it.concurrent('picks the member the zod schema is built from', () => {
      expect(schemaToFaker({ type: ['integer', 'string'] })).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })

    it.concurrent('mocks a null-only type array as null', () => {
      expect(schemaToFaker({ type: ['null'] })).toBe('null')
    })

    it.concurrent('mocks a nullable object with properties', () => {
      expect(
        schemaToFaker({
          type: ['object', 'null'],
          required: ['ok'],
          properties: { ok: { type: 'boolean' } },
        }),
      ).toBe('faker.helpers.arrayElement([{ ok: faker.datatype.boolean() }, null])')
    })

    it.concurrent('keeps the property hint through the type array', () => {
      expect(schemaToFaker({ type: ['string', 'null'] }, 'email')).toBe(
        'faker.helpers.arrayElement([faker.internet.email(), null])',
      )
    })

    it.concurrent('treats a type-array nullable property like a nullable one', () => {
      expect(
        schemaToFaker({
          type: 'object',
          properties: { nick: { type: ['string', 'null'] }, age: { type: ['integer', 'null'] } },
          required: ['nick'],
        }),
      ).toBe(
        '{ nick: faker.helpers.arrayElement([faker.string.alpha({ length: { min: 5, max: 20 } }), null]), age: faker.helpers.arrayElement([faker.number.int({ min: 1, max: 120 }), null]) }',
      )
    })
  })

  describe('array bounds from config never invert the spec bounds', () => {
    it.concurrent('clamps arrayMin to maxItems', () => {
      expect(
        schemaToFaker({ type: 'array', items: { type: 'boolean' }, maxItems: 3 }, undefined, {
          arrayMin: 5,
        }),
      ).toBe(
        'Array.from({ length: faker.number.int({ min: 3, max: 3 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('raises arrayMax to minItems', () => {
      expect(
        schemaToFaker({ type: 'array', items: { type: 'boolean' }, minItems: 4 }, undefined, {
          arrayMax: 2,
        }),
      ).toBe(
        'Array.from({ length: faker.number.int({ min: 4, max: 4 }) }, () => (faker.datatype.boolean()))',
      )
    })

    it.concurrent('keeps arrayMin/arrayMax that fit inside the spec bounds', () => {
      expect(
        schemaToFaker({ type: 'array', items: { type: 'boolean' }, maxItems: 8 }, undefined, {
          arrayMin: 2,
        }),
      ).toBe(
        'Array.from({ length: faker.number.int({ min: 2, max: 8 }) }, () => (faker.datatype.boolean()))',
      )
    })
  })

  describe('schema-level examples (useExamples)', () => {
    const options = { useExamples: true }

    it.concurrent('uses a property example', () => {
      expect(
        schemaToFaker(
          {
            type: 'object',
            required: ['bio'],
            properties: { bio: { type: 'string', example: 'Hi' } },
          },
          undefined,
          options,
        ),
      ).toBe('{ bio: "Hi" }')
    })

    it.concurrent('reads the first entry of an OpenAPI 3.1 examples array', () => {
      expect(
        schemaToFaker({ type: 'string', examples: ['first', 'second'] }, undefined, options),
      ).toBe('"first"')
    })

    it.concurrent('keeps an enum example literal so it satisfies z.enum', () => {
      expect(
        schemaToFaker({ type: 'string', enum: ['a', 'b'], example: 'b' }, undefined, options),
      ).toBe('"b" as const')
    })

    it.concurrent('ignores an example that is not an enum member', () => {
      expect(
        schemaToFaker({ type: 'string', enum: ['a', 'b'], example: 'z' }, undefined, options),
      ).toBe('faker.helpers.arrayElement(["a", "b"] as const)')
    })

    it.concurrent('emits an int64 example as a number', () => {
      expect(
        schemaToFaker({ type: 'integer', format: 'int64', example: 42 }, undefined, options),
      ).toBe('42')
    })

    it.concurrent('emits the example of an int64 with x-coerce as a bigint', () => {
      expect(
        schemaToFaker(
          { type: 'integer', format: 'int64', example: 42, 'x-coerce': true },
          undefined,
          options,
        ),
      ).toBe('42n')
    })

    // A number holds no integer beyond 2^53, so such an example is no value the schema
    // hands out: a generated one stands in for it.
    it.concurrent('ignores an int64 example beyond what a number holds', () => {
      expect(
        schemaToFaker({ type: 'integer', format: 'int64', example: 2 ** 63 }, undefined, options),
      ).toBe('faker.number.int({ min: 0, max: 9007199254740991 })')
    })

    it.concurrent('ignores an example whose type disagrees with the schema', () => {
      expect(schemaToFaker({ type: 'integer', example: 'ten' }, undefined, options)).toBe(
        'faker.number.int({ min: 1, max: 1000 })',
      )
      expect(schemaToFaker({ type: 'integer', example: 1.5 }, undefined, options)).toBe(
        'faker.number.int({ min: 1, max: 1000 })',
      )
    })

    it.concurrent('ignores an example next to a $ref (its type is unknown here)', () => {
      expect(
        schemaToFaker({ $ref: '#/components/schemas/Status', example: 'x' }, undefined, options),
      ).toBe('mockStatus()')
    })

    it.concurrent('lets const win over an example', () => {
      expect(schemaToFaker({ const: 'fixed', example: 'other' }, undefined, options)).toBe(
        '"fixed" as const',
      )
    })

    it.concurrent('ignores examples unless requested', () => {
      expect(schemaToFaker({ type: 'string', examples: ['first'] })).toBe(
        'faker.string.alpha({ length: { min: 5, max: 20 } })',
      )
    })
  })

  describe('getNonExistentValue', () => {
    it.concurrent('uses -1 for an integer type array', () => {
      expect(getNonExistentValue({ type: ['integer', 'null'] })).toBe('-1')
    })

    it.concurrent('follows the zod member priority for a mixed type array', () => {
      expect(getNonExistentValue({ type: ['integer', 'string'] })).toBe('__non_existent__')
    })
  })
})
