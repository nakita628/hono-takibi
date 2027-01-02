import { describe, expect, it } from 'vite-plus/test'

import { makeSchemaTypeString, makeTypeString } from './type.js'

describe('makeTypeString', () => {
  describe('primitive types', () => {
    it('should handle string type', () => {
      expect(makeTypeString({ type: 'string' }, 'Test')).toBe('string')
    })

    it('should handle number type', () => {
      expect(makeTypeString({ type: 'number' }, 'Test')).toBe('number')
    })

    it('should handle integer type', () => {
      expect(makeTypeString({ type: 'integer' }, 'Test')).toBe('number')
    })

    it('should handle boolean type', () => {
      expect(makeTypeString({ type: 'boolean' }, 'Test')).toBe('boolean')
    })

    it('should handle null type', () => {
      // `z.null()` outputs null
      expect(makeTypeString({ type: 'null' }, 'Test')).toBe('null')
      expect(makeTypeString({ type: ['null'] }, 'Test')).toBe('null')
    })
  })

  describe('nullable types', () => {
    it('should handle nullable string', () => {
      expect(makeTypeString({ type: 'string', nullable: true }, 'Test')).toBe('(string|null)')
    })

    it('should handle type array with null', () => {
      expect(makeTypeString({ type: ['string', 'null'] }, 'Test')).toBe('(string|null)')
    })

    // #354: a reference that is nullable keeps `| null`, as the schema does with `.nullable()`
    it('should keep | null on a nullable $ref', () => {
      expect(makeTypeString({ $ref: '#/components/schemas/Profile', nullable: true }, 'Test')).toBe(
        '(z.infer<typeof ProfileSchema>|null)',
      )
    })

    it('should keep | null on a nullable anyOf of one $ref (OpenAPI 3.0 style)', () => {
      expect(
        makeTypeString(
          { anyOf: [{ $ref: '#/components/schemas/Profile' }], nullable: true },
          'Account',
        ),
      ).toBe('(z.infer<typeof ProfileSchema>|null)')
    })

    it('should keep | null on a oneOf whose type lists null (OpenAPI 3.1 style)', () => {
      expect(
        makeTypeString(
          { type: ['object', 'null'], oneOf: [{ type: 'string' }, { type: 'number' }] },
          'Test',
        ),
      ).toBe('((string|number)|null)')
    })

    it('should keep | null on a nullable enum', () => {
      expect(makeTypeString({ type: 'string', enum: ['a', 'b'], nullable: true }, 'Test')).toBe(
        "('a'|'b'|null)",
      )
    })

    it('should write null once for an enum that lists null', () => {
      expect(makeTypeString({ type: ['string', 'null'], enum: ['a', null] }, 'Test')).toBe(
        "('a'|null)",
      )
    })

    // #357: `default: null` makes the schema `.nullable()`, so the type says so too
    it('should add | null when the default is null', () => {
      expect(
        makeTypeString(
          { default: null, oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/Ref' }] },
          'Test',
        ),
      ).toBe('((string|z.infer<typeof RefSchema>)|null)')
    })
  })

  // #511: an int64 / uint64 / bigint out of a JSON document is handed out as a number.
  // #353: it is a bigint where the schema reads its own input (`x-coerce`), as
  // `z.coerce.bigint()` outputs one.
  describe('bigint formats', () => {
    it('should type int64 as number', () => {
      expect(makeTypeString({ type: 'integer', format: 'int64' }, 'Test')).toBe('number')
    })

    it('should type uint64 as number', () => {
      expect(makeTypeString({ type: 'integer', format: 'uint64' }, 'Test')).toBe('number')
    })

    it('should type format bigint as number', () => {
      expect(makeTypeString({ type: 'integer', format: 'bigint' }, 'Test')).toBe('number')
    })

    it('should keep int32 and a plain integer as number', () => {
      expect(makeTypeString({ type: 'integer', format: 'int32' }, 'Test')).toBe('number')
      expect(makeTypeString({ type: 'integer' }, 'Test')).toBe('number')
    })

    it('should type a nullable int64 as (number|null)', () => {
      expect(makeTypeString({ type: ['integer', 'null'], format: 'int64' }, 'Test')).toBe(
        '(number|null)',
      )
    })

    it.each(['int64', 'uint64', 'bigint'] as const)(
      'should type %s with x-coerce as bigint',
      (format) => {
        expect(makeTypeString({ type: 'integer', format, 'x-coerce': true }, 'Test')).toBe('bigint')
      },
    )

    it('should type a nullable int64 with x-coerce as (bigint|null)', () => {
      expect(
        makeTypeString({ type: ['integer', 'null'], format: 'int64', 'x-coerce': true }, 'Test'),
      ).toBe('(bigint|null)')
    })
  })

  describe('$ref types', () => {
    it('should handle simple $ref', () => {
      expect(makeTypeString({ $ref: '#/components/schemas/User' }, 'Test')).toBe(
        'z.infer<typeof UserSchema>',
      )
    })

    it('should handle self-reference', () => {
      expect(makeTypeString({ $ref: '#/components/schemas/User' }, 'User')).toBe('UserType')
    })

    it('should handle cyclic group reference', () => {
      const cyclicGroup = new Set(['Parent', 'Child'])
      // For non-self references (even in cyclic group), use z.infer for split mode compatibility
      expect(makeTypeString({ $ref: '#/components/schemas/Parent' }, 'Child', cyclicGroup)).toBe(
        'z.infer<typeof ParentSchema>',
      )
    })

    it('should handle URL-encoded $ref', () => {
      expect(makeTypeString({ $ref: '#/components/schemas/User%20Profile' }, 'Test')).toBe(
        'z.infer<typeof UserProfileSchema>',
      )
    })
  })

  describe('split mode cyclic group compatibility', () => {
    const cyclicGroup = new Set(['Event', 'UserEventPayload', 'OrderEventPayload', 'TraceContext'])

    it('should use z.infer for oneOf refs in cyclic group', () => {
      const result = makeTypeString(
        {
          oneOf: [
            { $ref: '#/components/schemas/UserEventPayload' },
            { $ref: '#/components/schemas/OrderEventPayload' },
          ],
        },
        'Event',
        cyclicGroup,
      )
      expect(result).toBe(
        '(z.infer<typeof UserEventPayloadSchema>|z.infer<typeof OrderEventPayloadSchema>)',
      )
    })

    it('should use z.infer for anyOf refs in cyclic group', () => {
      const result = makeTypeString(
        {
          anyOf: [{ $ref: '#/components/schemas/TraceContext' }, { type: 'null' }],
        },
        'Event',
        cyclicGroup,
      )
      expect(result).toBe('(z.infer<typeof TraceContextSchema>|null)')
    })

    it('should use local type for self-reference in cyclic group', () => {
      const result = makeTypeString({ $ref: '#/components/schemas/Event' }, 'Event', cyclicGroup)
      expect(result).toBe('EventType')
    })

    it('should handle nested object with cyclic refs', () => {
      const result = makeTypeString(
        {
          type: 'object',
          properties: {
            payload: { $ref: '#/components/schemas/UserEventPayload' },
            trace: { $ref: '#/components/schemas/TraceContext' },
          },
        },
        'Event',
        cyclicGroup,
      )
      expect(result).toBe(
        '{payload?:z.infer<typeof UserEventPayloadSchema>;trace?:z.infer<typeof TraceContextSchema>}',
      )
    })

    it('should handle additionalProperties with cyclic ref', () => {
      const result = makeTypeString(
        {
          type: 'object',
          additionalProperties: { $ref: '#/components/schemas/TraceContext' },
        },
        'Event',
        cyclicGroup,
      )
      expect(result).toBe('{[key:string]:z.infer<typeof TraceContextSchema>}')
    })

    it('should not use local type for non-cyclic schema even when cyclicGroup exists', () => {
      const result = makeTypeString(
        { $ref: '#/components/schemas/NonCyclicSchema' },
        'Event',
        cyclicGroup,
      )
      expect(result).toBe('z.infer<typeof NonCyclicSchemaSchema>')
    })
  })

  describe('union types', () => {
    it('should handle oneOf', () => {
      const result = makeTypeString(
        {
          oneOf: [{ type: 'string' }, { type: 'number' }],
        },
        'Test',
      )
      expect(result).toBe('(string|number)')
    })

    it('should handle anyOf', () => {
      const result = makeTypeString(
        {
          anyOf: [{ type: 'string' }, { type: 'boolean' }],
        },
        'Test',
      )
      expect(result).toBe('(string|boolean)')
    })

    it('should handle allOf as intersection', () => {
      const result = makeTypeString(
        {
          allOf: [
            { type: 'object', properties: { id: { type: 'integer' } } },
            { type: 'object', properties: { name: { type: 'string' } } },
          ],
        },
        'Test',
      )
      expect(result).toBe('({id?:number}&{name?:string})')
    })

    it('should handle single item union', () => {
      const result = makeTypeString(
        {
          oneOf: [{ type: 'string' }],
        },
        'Test',
      )
      expect(result).toBe('string')
    })
  })

  describe('enum types', () => {
    it('should handle string enum', () => {
      expect(makeTypeString({ enum: ['active', 'inactive'] }, 'Test')).toBe("'active'|'inactive'")
    })

    it('should handle numeric enum', () => {
      expect(makeTypeString({ enum: [1, 2, 3] }, 'Test')).toBe('1|2|3')
    })

    it('should handle mixed enum', () => {
      expect(makeTypeString({ enum: ['a', 1, 'b'] }, 'Test')).toBe("'a'|1|'b'")
    })

    it('should escape quotes and backslashes in string enum', () => {
      expect(makeTypeString({ enum: ["it's", 'a\\'] }, 'Test')).toBe(String.raw`'it\'s'|'a\\'`)
    })
  })

  describe('const types', () => {
    it('should handle string const', () => {
      expect(makeTypeString({ const: 'fixed' }, 'Test')).toBe("'fixed'")
    })

    it('should escape quotes in string const', () => {
      expect(makeTypeString({ const: "it's" }, 'Test')).toBe(String.raw`'it\'s'`)
    })

    it('should handle numeric const', () => {
      expect(makeTypeString({ const: 42 }, 'Test')).toBe('42')
    })

    it('should handle boolean const', () => {
      expect(makeTypeString({ const: true }, 'Test')).toBe('true')
    })
  })

  describe('array types', () => {
    it('should handle array of strings', () => {
      expect(makeTypeString({ type: 'array', items: { type: 'string' } }, 'Test')).toBe('string[]')
    })

    it('should handle array of refs', () => {
      expect(
        makeTypeString({ type: 'array', items: { $ref: '#/components/schemas/User' } }, 'Test'),
      ).toBe('z.infer<typeof UserSchema>[]')
    })

    it('should handle self-referencing array', () => {
      expect(
        makeTypeString({ type: 'array', items: { $ref: '#/components/schemas/Node' } }, 'Node'),
      ).toBe('NodeType[]')
    })

    it('should handle cyclic group array reference (split mode compatibility)', () => {
      const cyclicGroup = new Set(['Event', 'UserEventPayload', 'TraceContext'])
      // For non-self references in cyclic group, use z.infer for split mode compatibility
      expect(
        makeTypeString(
          { type: 'array', items: { $ref: '#/components/schemas/TraceContext' } },
          'Event',
          cyclicGroup,
        ),
      ).toBe('z.infer<typeof TraceContextSchema>[]')
    })

    it('should handle array without items', () => {
      expect(makeTypeString({ type: 'array' }, 'Test')).toBe('any[]')
    })

    it('should handle tuple array', () => {
      const result = makeTypeString(
        { type: 'array', items: [{ type: 'string' }, { type: 'number' }] },
        'Test',
      )
      expect(result).toBe('[string,number]')
    })
  })

  describe('object types', () => {
    it('should handle object with properties', () => {
      const result = makeTypeString(
        {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            name: { type: 'string' },
          },
          required: ['id'],
        },
        'Test',
      )
      expect(result).toBe('{id:number;name?:string}')
    })

    it('should escape quotes in a non-identifier key', () => {
      expect(
        makeTypeString({ type: 'object', properties: { "it's": { type: 'string' } } }, 'Test'),
      ).toBe(String.raw`{'it\'s'?:string}`)
    })

    it('should handle object with additionalProperties true', () => {
      expect(makeTypeString({ type: 'object', additionalProperties: true }, 'Test')).toBe(
        '{[key:string]:unknown}',
      )
    })

    it('should handle object with typed additionalProperties', () => {
      expect(
        makeTypeString({ type: 'object', additionalProperties: { type: 'string' } }, 'Test'),
      ).toBe('{[key:string]:string}')
    })

    it('should handle empty object', () => {
      expect(makeTypeString({ type: 'object' }, 'Test')).toBe('{[key:string]:unknown}')
    })

    it('should handle property keys with special characters', () => {
      const result = makeTypeString(
        {
          type: 'object',
          properties: {
            'special-key': { type: 'string' },
          },
        },
        'Test',
      )
      expect(result).toBe("{'special-key'?:string}")
    })
  })

  describe('readonly types', () => {
    it('should generate readonly array type', () => {
      expect(
        makeTypeString({ type: 'array', items: { type: 'string' } }, 'Test', undefined, true),
      ).toBe('readonly string[]')
    })

    it('should generate readonly object type', () => {
      const result = makeTypeString(
        {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            name: { type: 'string' },
          },
          required: ['id'],
        },
        'Test',
        undefined,
        true,
      )
      expect(result).toBe('{readonly id:number;readonly name?:string}')
    })

    it('should generate readonly nested array', () => {
      const result = makeTypeString(
        {
          type: 'array',
          items: { type: 'array', items: { type: 'string' } },
        },
        'Test',
        undefined,
        true,
      )
      expect(result).toBe('readonly (readonly string[])[]')
    })

    it('should generate readonly tuple', () => {
      const result = makeTypeString(
        { type: 'array', items: [{ type: 'string' }, { type: 'number' }] },
        'Test',
        undefined,
        true,
      )
      expect(result).toBe('readonly [string,number]')
    })

    it('should generate readonly object with additionalProperties', () => {
      expect(
        makeTypeString(
          { type: 'object', additionalProperties: { type: 'string' } },
          'Test',
          undefined,
          true,
        ),
      ).toBe('{readonly [key:string]:string}')
    })

    it('should generate readonly self-referencing array', () => {
      expect(
        makeTypeString(
          { type: 'array', items: { $ref: '#/components/schemas/Node' } },
          'Node',
          undefined,
          true,
        ),
      ).toBe('readonly NodeType[]')
    })

    it('should generate readonly array with $ref', () => {
      expect(
        makeTypeString(
          { type: 'array', items: { $ref: '#/components/schemas/User' } },
          'Test',
          undefined,
          true,
        ),
      ).toBe('readonly z.infer<typeof UserSchema>[]')
    })

    it('should generate readonly nullable string', () => {
      expect(makeTypeString({ type: 'string', nullable: true }, 'Test', undefined, true)).toBe(
        '(string|null)',
      )
    })
  })

  describe('allOf intersection types', () => {
    it('groups each enum union before joining the members (#782)', () => {
      const left = { type: 'string', enum: ['a', 'b'] } as const
      const right = { type: 'string', enum: ['b', 'c'] } as const
      expect(makeTypeString({ allOf: [left, right] }, 'Test')).toBe("(('a'|'b')&('b'|'c'))")
      expect(makeTypeString({ allOf: [left] }, 'Test')).toBe("'a'|'b'")
    })

    it('keeps a union through single-member combinators and groups a type list', () => {
      const nested = { oneOf: [{ allOf: [{ enum: [1, 2] }] }] }
      expect(makeTypeString({ allOf: [nested, { type: ['string', 'number'] }] }, 'Test')).toBe(
        '((1|2)&(string|number))',
      )
    })

    it('leaves a nullable union grouped and a pipe in a literal alone', () => {
      expect(
        makeTypeString(
          { allOf: [{ enum: ['a|b'] }, { enum: ['a|b', 'c'], nullable: true }] },
          'Test',
        ),
      ).toBe("('a|b'&('a|b'|'c'|null))")
    })

    it('should generate intersection with two objects', () => {
      const result = makeTypeString(
        {
          allOf: [
            {
              type: 'object',
              properties: { id: { type: 'integer' } },
              required: ['id'],
            },
            {
              type: 'object',
              properties: { name: { type: 'string' } },
              required: ['name'],
            },
          ],
        },
        'Test',
      )
      expect(result).toBe('({id:number}&{name:string})')
    })

    it('should generate intersection with $ref', () => {
      const result = makeTypeString(
        {
          allOf: [
            { $ref: '#/components/schemas/Base' },
            { type: 'object', properties: { extra: { type: 'string' } } },
          ],
        },
        'Test',
      )
      expect(result).toBe('(z.infer<typeof BaseSchema>&{extra?:string})')
    })

    it('should handle single allOf item', () => {
      const result = makeTypeString({ allOf: [{ type: 'string' }] }, 'Test')
      expect(result).toBe('string')
    })
  })

  describe('complex nested types', () => {
    it('should handle object with array property containing $ref', () => {
      const result = makeTypeString(
        {
          type: 'object',
          properties: {
            tags: { type: 'array', items: { type: 'string' } },
            author: { $ref: '#/components/schemas/User' },
          },
          required: ['tags', 'author'],
        },
        'Post',
      )
      expect(result).toBe('{tags:string[];author:z.infer<typeof UserSchema>}')
    })

    it('should handle oneOf with $ref and primitive', () => {
      const result = makeTypeString(
        {
          oneOf: [{ $ref: '#/components/schemas/User' }, { type: 'null' }],
        },
        'Test',
      )
      expect(result).toBe('(z.infer<typeof UserSchema>|null)')
    })

    it('should handle nullable array of objects', () => {
      const result = makeTypeString(
        {
          type: 'array',
          items: {
            type: 'object',
            properties: { name: { type: 'string' } },
          },
          nullable: true,
        },
        'Test',
      )
      expect(result).toBe('({name?:string}[]|null)')
    })

    it('should handle object with all optional properties', () => {
      const result = makeTypeString(
        {
          type: 'object',
          properties: {
            a: { type: 'string' },
            b: { type: 'number' },
            c: { type: 'boolean' },
          },
        },
        'Test',
      )
      expect(result).toBe('{a?:string;b?:number;c?:boolean}')
    })

    it('should handle object with all required properties', () => {
      const result = makeTypeString(
        {
          type: 'object',
          properties: {
            a: { type: 'string' },
            b: { type: 'number' },
          },
          required: ['a', 'b'],
        },
        'Test',
      )
      expect(result).toBe('{a:string;b:number}')
    })
  })

  describe('edge cases', () => {
    it('should handle undefined schema', () => {
      expect(makeTypeString(undefined as never, 'Test')).toBe('unknown')
    })

    // #632: `{}` is written `z.any()`, so the value is `any`.
    // #379: `{}` constrains nothing, so the value is anything, not an object
    it('should type an empty schema as any', () => {
      expect(makeTypeString({}, 'Test')).toBe('any')
      expect(makeTypeString({ type: 'object', additionalProperties: {} }, 'Test')).toBe(
        '{[key:string]:any}',
      )
    })

    it('should handle multiple types', () => {
      const result = makeTypeString({ type: ['string', 'number'] }, 'Test')
      expect(result).toBe('string|number')
    })

    it('should handle empty enum array', () => {
      const result = makeTypeString({ type: ['string', 'number', 'null'] }, 'Test')
      expect(result).toBe('(string|number|null)')
    })

    it('should handle unknown type fallback', () => {
      const result = makeTypeString({ type: 'any' as 'string' }, 'Test')
      expect(result).toBe('any')
    })

    it('should handle readonly array without items', () => {
      expect(makeTypeString({ type: 'array' }, 'Test', undefined, true)).toBe('readonly any[]')
    })

    it('should handle empty oneOf array', () => {
      // `z.any()`: anything
      expect(makeTypeString({ oneOf: [] }, 'Test')).toBe('unknown')
    })

    it('should handle empty anyOf array', () => {
      // `z.any()`: anything
      expect(makeTypeString({ anyOf: [] }, 'Test')).toBe('unknown')
    })

    it('should handle empty allOf array', () => {
      // `z.any()`: anything
      expect(makeTypeString({ allOf: [] }, 'Test')).toBe('unknown')
    })

    it('should handle URL-encoded $ref with special characters', () => {
      expect(makeTypeString({ $ref: '#/components/schemas/My%20Schema' }, 'Test')).toBe(
        'z.infer<typeof MySchemaSchema>',
      )
    })
  })
})

describe('makeTypeString array items edge cases', () => {
  it('object const collapses to JSON.stringify', () => {
    expect(makeTypeString({ const: { a: 1 } }, 'X')).toBe('{"a":1}')
  })
  it('array const collapses to JSON.stringify', () => {
    expect(makeTypeString({ const: [1, 'a'] }, 'X')).toBe('[1,"a"]')
  })
  it('boolean items:true → any[]', () => {
    expect(makeTypeString({ type: 'array', items: true }, 'X')).toBe('any[]')
  })
  it('tuple items (2 entries) → positional tuple', () => {
    expect(
      makeTypeString({ type: 'array', items: [{ type: 'string' }, { type: 'number' }] }, 'X'),
    ).toBe('[string,number]')
  })
  it('tuple items (2 entries, readonly) → readonly positional tuple', () => {
    expect(
      makeTypeString(
        { type: 'array', items: [{ type: 'string' }, { type: 'number' }] },
        'X',
        undefined,
        true,
      ),
    ).toBe('readonly [string,number]')
  })
  it('single-entry items array → element[]', () => {
    expect(makeTypeString({ type: 'array', items: [{ type: 'string' }] }, 'X')).toBe('string[]')
  })
  it('empty items array → any[]', () => {
    expect(makeTypeString({ type: 'array', items: [] }, 'X')).toBe('any[]')
  })

  // #413: `z.file()` outputs a File
  describe('binary strings', () => {
    it.concurrent('types a binary string as File, an encoded one as string', () => {
      expect(makeTypeString({ type: 'string', format: 'binary' }, 'T')).toBe('File')
      expect(
        makeTypeString(
          {
            type: 'string',
            format: 'binary',
            contentEncoding: 'binary',
            contentMediaType: 'image/png',
          },
          'T',
        ),
      ).toBe('File')
      expect(
        makeTypeString({ type: 'string', format: 'binary', contentEncoding: 'base64' }, 'T'),
      ).toBe('string')
      expect(
        makeTypeString(
          {
            oneOf: [
              { type: 'string', format: 'binary' },
              { type: 'string', format: 'uri' },
            ],
          },
          'T',
        ),
      ).toBe('(File|string)')
      expect(
        makeTypeString({ type: 'string', format: 'binary', contentEncoding: 'base64' }, 'T'),
      ).toBe('string')
    })
  })
})

describe('makeTypeString: an enum of arrays (#504)', () => {
  it('writes an array value as its JSON', () => {
    expect(
      makeTypeString({ type: 'array', items: { type: 'string' }, enum: [[], ['a']] }, 'Test'),
    ).toBe('[]|["a"]')
  })
})

describe('makeTypeString: a nullable member of an allOf (#527)', () => {
  it('applies the null of a `nullable: true` member to the whole intersection', () => {
    expect(
      makeTypeString(
        {
          allOf: [
            { type: 'object', properties: { name: { type: 'string' } } },
            { description: 'Details about the classification.' },
            { nullable: true },
          ],
        },
        'Folder',
      ),
    ).toBe('({name?:string}|null)')
  })
  it('keeps the intersection of the other members', () => {
    expect(
      makeTypeString(
        {
          allOf: [
            { $ref: '#/components/schemas/A' },
            { $ref: '#/components/schemas/Folder' },
            { description: 'd', nullable: true },
          ],
        },
        'Folder',
      ),
    ).toBe('((z.infer<typeof ASchema>&FolderType)|null)')
  })
  it('applies the null of a `type: null` member to the whole intersection', () => {
    expect(makeTypeString({ allOf: [{ type: 'string' }, { type: 'null' }] }, 'Test')).toBe(
      '(string|null)',
    )
  })
  it('leaves a member that validates and is nullable inside the intersection', () => {
    expect(
      makeTypeString({ allOf: [{ type: 'string', nullable: true }, { type: 'string' }] }, 'Test'),
    ).toBe('((string|null)&string)')
  })
  it('is any, as z.any() is, when no member validates', () => {
    expect(makeTypeString({ allOf: [{ description: 'd' }] }, 'Test')).toBe('any')
    expect(makeTypeString({ allOf: [{ nullable: true }] }, 'Test')).toBe('(any|null)')
  })
})

describe('makeSchemaTypeString', () => {
  const alias = {
    ref: (ref: string) => ref.split('/').at(-1) ?? '',
    readonly: false,
    schemas: undefined,
  }

  it('writes a $ref as the writer says', () => {
    expect(
      makeSchemaTypeString(
        { type: 'array', items: { $ref: '#/components/schemas/User', nullable: true } },
        alias,
      ),
    ).toBe('(User|null)[]')
  })

  it('writes an optional property without | undefined', () => {
    expect(
      makeSchemaTypeString(
        {
          type: 'object',
          required: ['a'],
          properties: { a: { type: 'string' }, b: { type: 'number' } },
        },
        alias,
      ),
    ).toBe('{a:string;b?:number}')
  })

  it('writes readonly on properties, arrays and tuples', () => {
    expect(
      makeSchemaTypeString(
        {
          type: 'object',
          required: ['a', 'b'],
          properties: {
            a: { type: 'array', items: { type: 'string' } },
            b: { type: 'array', items: [{ type: 'string' }, { type: 'number' }] },
          },
        },
        { ...alias, readonly: true },
      ),
    ).toBe('{readonly a:readonly string[];readonly b:readonly [string,number]}')
  })
})

describe('makeTypeString: what both type outputs share (#608)', () => {
  it('writes an object that allows no property as {}', () => {
    expect(makeTypeString({ type: 'object', additionalProperties: false }, 'Test')).toBe('{}')
  })

  it('writes the enum and the const of an int64 as number literals', () => {
    expect(makeTypeString({ type: 'integer', format: 'int64', enum: [1, 2] }, 'Test')).toBe('1|2')
    expect(makeTypeString({ type: 'integer', format: 'int64', const: 1 }, 'Test')).toBe('1')
  })

  it('writes the enum and the const of an int64 with x-coerce as bigint literals', () => {
    expect(
      makeTypeString({ type: 'integer', format: 'int64', enum: [1, 2], 'x-coerce': true }, 'Test'),
    ).toBe('1n|2n')
    expect(
      makeTypeString({ type: 'integer', format: 'int64', const: 1, 'x-coerce': true }, 'Test'),
    ).toBe('1n')
  })

  it('writes an enum value with a newline as one line', () => {
    expect(makeTypeString({ type: 'string', enum: ['a\nb'] }, 'Test')).toBe("'a\\nb'")
  })
})

function schemaRef(name: string) {
  return { $ref: `#/components/schemas/${name}` } as const
}

describe('makeSchemaTypeString: a reference nothing defers (#635)', () => {
  const writer = {
    ref: (ref: string, direct: boolean) =>
      `${direct ? 'Direct' : ''}${ref.split('/').at(-1) ?? ''}`,
    readonly: false,
    schemas: undefined,
  }
  it('tells the writer that a $ref is the schema itself or a member of its combinator', () => {
    expect(makeSchemaTypeString(schemaRef('A'), writer)).toBe('DirectA')
    expect(makeSchemaTypeString({ allOf: [schemaRef('A'), schemaRef('B')] }, writer)).toBe(
      '(DirectA&DirectB)',
    )
    expect(
      makeSchemaTypeString({ oneOf: [schemaRef('A'), { anyOf: [schemaRef('B')] }] }, writer),
    ).toBe('(DirectA|DirectB)')
  })

  it('tells the writer that a property, an element or an index signature defers a $ref', () => {
    expect(
      makeSchemaTypeString(
        {
          type: 'object',
          allOf: [schemaRef('A')],
          properties: {
            p: schemaRef('B'),
            list: { type: 'array', items: schemaRef('C') },
            pair: { type: 'array', items: [schemaRef('D'), schemaRef('E')] },
            map: { type: 'object', additionalProperties: schemaRef('F') },
          },
        },
        writer,
      ),
    ).toBe('(DirectA&{p?:B;list?:C[];pair?:[D,E];map?:{[key:string]:F}})')
  })

  it('drops a member the writer answers with unknown from an intersection', () => {
    const cut = { ...writer, ref: () => 'unknown' }
    expect(
      makeSchemaTypeString(
        { type: 'object', allOf: [schemaRef('A')], properties: { a: { type: 'string' } } },
        cut,
      ),
    ).toBe('{a?:string}')
    expect(makeSchemaTypeString({ allOf: [schemaRef('A'), schemaRef('B')] }, cut)).toBe('unknown')
    // A union keeps it: `unknown | string` is not `string`.
    expect(makeSchemaTypeString({ oneOf: [schemaRef('A'), { type: 'string' }] }, cut)).toBe(
      '(unknown|string)',
    )
  })
})

describe('makeTypeString: properties beside allOf (#634)', () => {
  const P = { type: 'object', required: ['p'], properties: { p: { type: 'string' } } } as const
  const ref = { $ref: '#/components/schemas/P' } as const

  it('writes them as one more member beside a declared object type', () => {
    expect(
      makeTypeString(
        { type: 'object', allOf: [ref], required: ['a'], properties: { a: { type: 'string' } } },
        'Test',
      ),
    ).toBe('(z.infer<typeof PSchema>&{a:string})')
  })

  it('writes them as one more member when a member only accepts objects', () => {
    const schema = { allOf: [ref], properties: { a: { type: 'string' } } } as const
    expect(makeTypeString(schema, 'Test', undefined, false, { P })).toBe(
      '(z.infer<typeof PSchema>&{a?:string})',
    )
    // What `P` is cannot be told without the components: the shape is then a check.
    expect(makeTypeString(schema, 'Test')).toBe('z.infer<typeof PSchema>')
  })

  it('leaves them out where the schema writer checks them on the raw value', () => {
    expect(
      makeTypeString({ allOf: [{ minLength: 1 }], properties: { a: { type: 'string' } } }, 'Test'),
    ).toBe('unknown')
    // The intersection admits `null` and the parent does not: the shape is distributed
    // into a member, or checked on the raw value. Which one is not followed here, and a
    // type without the property holds either way.
    expect(
      makeTypeString(
        { allOf: [{ ...ref, nullable: true }], properties: { a: { type: 'string' } } },
        'Test',
        undefined,
        false,
        { P },
      ),
    ).toBe('(z.infer<typeof PSchema>|null)')
  })
})

describe('makeTypeString: what the schema writer emits as z.any() (#632)', () => {
  it('is any for a schema with nothing that validates', () => {
    expect(makeTypeString({ description: 'd' }, 'Test')).toBe('any')
    expect(makeTypeString({ type: 'object', properties: { u: {} } }, 'Test')).toBe('{u?:any}')
    expect(makeTypeString({ type: 'array', items: {} }, 'Test')).toBe('any[]')
  })

  it('is unknown for a schema checked on z.unknown()', () => {
    expect(makeTypeString({ minLength: 1 }, 'Test')).toBe('unknown')
    expect(makeTypeString({ required: ['x'] }, 'Test')).toBe('unknown')
    expect(makeTypeString({ type: 'array', prefixItems: [{ type: 'string' }] }, 'Test')).toBe(
      'unknown[]',
    )
  })

  it('is unknown for the values of z.looseObject({})', () => {
    expect(makeTypeString({ type: 'object' }, 'Test')).toBe('{[key:string]:unknown}')
    expect(makeTypeString({ type: 'object', additionalProperties: true }, 'Test')).toBe(
      '{[key:string]:unknown}',
    )
  })
})

describe('makeTypeString: patternProperties (#629)', () => {
  it('does not type the values by additionalProperties beside patternProperties', () => {
    expect(
      makeTypeString(
        {
          type: 'object',
          patternProperties: { '^x-': {} },
          additionalProperties: { $ref: '#/components/schemas/PathItem' },
        },
        'Callback',
      ),
    ).toBe('{[key:string]:unknown}')
    expect(
      makeTypeString(
        {
          type: 'object',
          patternProperties: { '^x-': { type: 'string' } },
          additionalProperties: false,
        },
        'Test',
      ),
    ).toBe('{[key:string]:unknown}')
  })

  it('types the values by additionalProperties without patternProperties', () => {
    expect(
      makeTypeString(
        { type: 'object', additionalProperties: { $ref: '#/components/schemas/PathItem' } },
        'Callback',
      ),
    ).toBe('{[key:string]:z.infer<typeof PathItemSchema>}')
    expect(makeTypeString({ type: 'object', additionalProperties: false }, 'Test')).toBe('{}')
  })
})

describe('makeTypeString: a declared type beside allOf (#468)', () => {
  it('is the declared type when no member validates', () => {
    expect(makeTypeString({ type: 'string', allOf: [{ description: 'd' }] }, 'Test')).toBe('string')
  })

  it('is the declared type of a member that takes it', () => {
    expect(makeTypeString({ type: 'string', allOf: [{ minLength: 1 }] }, 'Test')).toBe('string')
    expect(makeTypeString({ type: 'object', allOf: [{ required: ['a'] }] }, 'Test')).toBe(
      '{[key:string]:unknown}',
    )
  })
})

describe('makeTypeString: not without a type (#632)', () => {
  it('is any, as the refinement of z.any() it is written as', () => {
    expect(makeTypeString({ not: { type: 'string' } }, 'Test')).toBe('any')
    expect(makeTypeString({ not: { const: 1 }, required: ['a'] }, 'Test')).toBe('any')
  })
})

// The literal type of an int64 enum / const is the literal the schema hands out: the exact
// bigint where the schema reads its own input (`x-coerce`), and otherwise the number the
// document's value is once parsed (#511).
// int64 の enum / const のリテラル型は、スキーマが渡すリテラルと同じである。スキーマが自分で
// 入力を読む(`x-coerce`)ときは正確な bigint、それ以外はドキュメントの値をパースした number
// である(#511)。
describe('the enum and the const of an int64 at 2^63-1 are the literal handed out (#600)', () => {
  it.concurrent('const', () => {
    expect(
      makeTypeString(
        { type: 'integer', format: 'int64', const: 2 ** 63, 'x-coerce': true },
        'Test',
      ),
    ).toBe('9223372036854775807n')
    expect(makeTypeString({ type: 'integer', format: 'int64', const: 2 ** 63 }, 'Test')).toBe(
      '9223372036854776000',
    )
  })

  it.concurrent('enum', () => {
    expect(
      makeTypeString(
        { type: 'integer', format: 'int64', enum: [0, 2 ** 63], 'x-coerce': true },
        'Test',
      ),
    ).toBe('0n|9223372036854775807n')
    expect(makeTypeString({ type: 'integer', format: 'int64', enum: [0, 2 ** 63] }, 'Test')).toBe(
      '0|9223372036854776000',
    )
  })
})
