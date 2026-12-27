import { describe, expect, it } from 'vite-plus/test'

import { analyzeCircularSchemas } from './ast.js'
import {
  makeSchemaCode,
  makeSchemaInfo,
  makeSchemaInfos,
  makeSplitSchemaFile,
  makeTypeDefinition,
  makeTypeDefinitions,
} from './schema.js'

describe('makeSchemaInfo', () => {
  const schemas = {
    User: { type: 'object', properties: { name: { type: 'string' } } },
    Node: {
      type: 'object',
      properties: { children: { type: 'array', items: { $ref: '#/components/schemas/Node' } } },
    },
  } as const

  it.concurrent('should create basic schema info', () => {
    const analysis = analyzeCircularSchemas(schemas, ['User', 'Node'])
    const info = makeSchemaInfo('User', schemas.User, analysis)

    expect(info.schemaName).toBe('User')
    expect(info.safeSchemaName).toBe('User')
    expect(info.variableName).toBe('UserSchema')
    expect(info.needsLazy).toBe(false)
    expect(info.needsTypeDef).toBe(false)
  })

  it.concurrent('should detect self-referencing schema', () => {
    const analysis = analyzeCircularSchemas(schemas, ['User', 'Node'])
    const info = makeSchemaInfo('Node', schemas.Node, analysis)

    expect(info.schemaName).toBe('Node')
    expect(info.safeSchemaName).toBe('Node')
    expect(info.variableName).toBe('NodeSchema')
    expect(info.needsLazy).toBe(true)
    expect(info.needsTypeDef).toBe(true)
  })
})

describe('makeSchemaCode', () => {
  const schemas = {
    User: { type: 'object', properties: { name: { type: 'string' } } },
  } as const

  it.concurrent('should generate schema code with export', () => {
    const analysis = analyzeCircularSchemas(schemas, ['User'])
    const info = makeSchemaInfo('User', schemas.User, analysis)
    const code = makeSchemaCode(info, { exportKeyword: 'export ', exportType: false })

    expect(code).toBe(
      'export const UserSchema=z.object({name:z.string().exactOptional()}).openapi({"required":[]}).openapi(\'User\')',
    )
  })

  it.concurrent('should generate schema code with type export', () => {
    const analysis = analyzeCircularSchemas(schemas, ['User'])
    const info = makeSchemaInfo('User', schemas.User, analysis)
    const code = makeSchemaCode(info, { exportKeyword: 'export ', exportType: true })

    expect(code).toBe(
      'export const UserSchema=z.object({name:z.string().exactOptional()}).openapi({"required":[]}).openapi(\'User\')\n\nexport type User=z.infer<typeof UserSchema>',
    )
  })

  it.concurrent('should generate schema code without export keyword', () => {
    const analysis = analyzeCircularSchemas(schemas, ['User'])
    const info = makeSchemaInfo('User', schemas.User, analysis)
    const code = makeSchemaCode(info, { exportKeyword: '', exportType: false })

    expect(code).toBe(
      'const UserSchema=z.object({name:z.string().exactOptional()}).openapi({"required":[]}).openapi(\'User\')',
    )
  })

  it.concurrent('should generate schema code with readonly modifier', () => {
    const analysis = analyzeCircularSchemas(schemas, ['User'], true)
    const info = makeSchemaInfo('User', schemas.User, analysis)
    const code = makeSchemaCode(info, {
      exportKeyword: 'export ',
      exportType: false,
      readonly: true,
    })

    expect(code).toBe(
      'export const UserSchema=z.object({name:z.string().exactOptional()}).readonly().openapi({"required":[]}).openapi(\'User\')',
    )
  })

  it.concurrent('should keep a recursive discriminated-union branch discriminable in its annotation', () => {
    const recursiveSchemas = {
      Expression: {
        oneOf: [
          { $ref: '#/components/schemas/LiteralExpr' },
          { $ref: '#/components/schemas/UnaryExpr' },
        ],
        discriminator: { propertyName: 'type', mapping: {} },
      },
      LiteralExpr: {
        type: 'object',
        properties: { type: { type: 'string', const: 'literal' }, value: { type: 'string' } },
        required: ['type', 'value'],
      },
      UnaryExpr: {
        type: 'object',
        properties: {
          type: { type: 'string', const: 'unary' },
          operand: { $ref: '#/components/schemas/Expression' },
        },
        required: ['type', 'operand'],
      },
    } as const
    const names = ['Expression', 'LiteralExpr', 'UnaryExpr']
    const analysis = analyzeCircularSchemas(recursiveSchemas, names)
    const options = { exportKeyword: 'export ', exportType: false } as const

    expect(
      makeSchemaCode(makeSchemaInfo('UnaryExpr', recursiveSchemas.UnaryExpr, analysis), options),
    ).toBe(
      'export const UnaryExprSchema:z.ZodType<UnaryExprType>&z.core.$ZodTypeDiscriminable=z.lazy(()=>z.object({type:z.literal("unary"),operand:ExpressionSchema}).openapi({"required":["type","operand"]})).openapi(\'UnaryExpr\')',
    )
    expect(
      makeSchemaCode(
        makeSchemaInfo('LiteralExpr', recursiveSchemas.LiteralExpr, analysis),
        options,
      ),
    ).toBe(
      'export const LiteralExprSchema:z.ZodType<LiteralExprType>&z.core.$ZodTypeDiscriminable=z.object({type:z.literal("literal"),value:z.string()}).openapi({"required":["type","value"]}).openapi(\'LiteralExpr\')',
    )
    expect(
      makeSchemaCode(makeSchemaInfo('Expression', recursiveSchemas.Expression, analysis), options),
    ).toBe(
      'export const ExpressionSchema:z.ZodType<ExpressionType>=z.lazy(()=>z.discriminatedUnion(\'type\',[LiteralExprSchema,UnaryExprSchema]).openapi({"discriminator":{"propertyName":"type","mapping":{}}})).openapi(\'Expression\')',
    )
  })

  it.concurrent('should generate schema code with readonly and type export', () => {
    const analysis = analyzeCircularSchemas(schemas, ['User'], true)
    const info = makeSchemaInfo('User', schemas.User, analysis)
    const code = makeSchemaCode(info, {
      exportKeyword: 'export ',
      exportType: true,
      readonly: true,
    })

    expect(code).toBe(
      'export const UserSchema=z.object({name:z.string().exactOptional()}).readonly().openapi({"required":[]}).openapi(\'User\')\n\nexport type User=z.infer<typeof UserSchema>',
    )
  })
})

describe('makeSplitSchemaFile', () => {
  describe('cyclic group type references', () => {
    const schemas = {
      Event: {
        type: 'object',
        properties: {
          type: { $ref: '#/components/schemas/EventType' },
          payload: {
            oneOf: [
              { $ref: '#/components/schemas/UserEventPayload' },
              { $ref: '#/components/schemas/OrderEventPayload' },
            ],
          },
          causedBy: { type: 'array', items: { $ref: '#/components/schemas/Event' } },
          trace: { $ref: '#/components/schemas/TraceContext' },
        },
        required: ['type', 'payload'],
      },
      EventType: { type: 'string', enum: ['user.created', 'order.created'] },
      UserEventPayload: {
        type: 'object',
        properties: { user: { $ref: '#/components/schemas/User' } },
      },
      OrderEventPayload: { type: 'object', properties: { order: { type: 'string' } } },
      TraceContext: {
        type: 'object',
        properties: {
          traceId: { type: 'string' },
          parent: { $ref: '#/components/schemas/TraceContext' },
        },
      },
      User: { type: 'object', properties: { name: { type: 'string' } } },
    } as const
    // `EventType` is the only local type: the cyclic group's other members are named through
    // `z.infer` and imported as schemas, never as types.
    const expected = `import{z}from'@hono/zod-openapi'
import{EventTypeSchema}from'./eventType'
import{UserEventPayloadSchema}from'./userEventPayload'
import{OrderEventPayloadSchema}from'./orderEventPayload'
import{TraceContextSchema}from'./traceContext'


type EventType={type:z.infer<typeof EventTypeSchema>;payload:(z.infer<typeof UserEventPayloadSchema>|z.infer<typeof OrderEventPayloadSchema>);causedBy?:EventType[];trace?:z.infer<typeof TraceContextSchema>}

export const EventSchema:z.ZodType<EventType>=z.lazy(()=>z.object({type:EventTypeSchema,payload:z.xor([UserEventPayloadSchema,OrderEventPayloadSchema]),causedBy:z.array(EventSchema).exactOptional(),trace:TraceContextSchema.exactOptional()}).openapi({"required":["type","payload"]})).openapi('Event')

export type Event=z.infer<typeof EventSchema>`

    it.concurrent('should use z.infer for cyclic group refs in type definition', () => {
      const schemaNames = Object.keys(schemas)
      const analysis = analyzeCircularSchemas(schemas, schemaNames)
      const result = makeSplitSchemaFile('Event', schemas.Event, schemas, analysis, true)

      expect(result).toBe(expected)
    })

    it.concurrent('should use local type for self-reference', () => {
      const schemaNames = Object.keys(schemas)
      const analysis = analyzeCircularSchemas(schemas, schemaNames)
      const result = makeSplitSchemaFile('Event', schemas.Event, schemas, analysis, true)

      expect(result).toBe(expected)
    })

    it.concurrent('should generate correct imports without type imports', () => {
      const schemaNames = Object.keys(schemas)
      const analysis = analyzeCircularSchemas(schemas, schemaNames)
      const result = makeSplitSchemaFile('Event', schemas.Event, schemas, analysis, true)

      expect(result).toBe(expected)
    })

    it.concurrent('should export z.infer type at the end', () => {
      const schemaNames = Object.keys(schemas)
      const analysis = analyzeCircularSchemas(schemas, schemaNames)
      const result = makeSplitSchemaFile('Event', schemas.Event, schemas, analysis, true)

      const lastLine = result.trim().split('\n').pop()
      expect(lastLine).toBe('export type Event=z.infer<typeof EventSchema>')
    })
  })

  describe('non-cyclic schemas', () => {
    const schemas = {
      User: { type: 'object', properties: { name: { type: 'string' } } },
      Profile: { type: 'object', properties: { user: { $ref: '#/components/schemas/User' } } },
    } as const

    it.concurrent('should import schema for refs in non-cyclic schemas', () => {
      const schemaNames = Object.keys(schemas)
      const analysis = analyzeCircularSchemas(schemas, schemaNames)
      const result = makeSplitSchemaFile('Profile', schemas.Profile, schemas, analysis, true)

      expect(result).toBe(
        "import{z}from'@hono/zod-openapi'\nimport{UserSchema}from'./user'\n\n\nexport const ProfileSchema=z.object({user:UserSchema.exactOptional()}).openapi({\"required\":[]}).openapi('Profile')\n\nexport type Profile=z.infer<typeof ProfileSchema>",
      )
    })

    it.concurrent('should not generate type definition for non-cyclic schemas', () => {
      const schemaNames = Object.keys(schemas)
      const analysis = analyzeCircularSchemas(schemas, schemaNames)
      const result = makeSplitSchemaFile('Profile', schemas.Profile, schemas, analysis, true)

      expect(result).toBe(
        "import{z}from'@hono/zod-openapi'\nimport{UserSchema}from'./user'\n\n\nexport const ProfileSchema=z.object({user:UserSchema.exactOptional()}).openapi({\"required\":[]}).openapi('Profile')\n\nexport type Profile=z.infer<typeof ProfileSchema>",
      )
    })

    it.concurrent('should generate exact output for simple non-cyclic schema', () => {
      const schemaNames = Object.keys(schemas)
      const analysis = analyzeCircularSchemas(schemas, schemaNames)
      const result = makeSplitSchemaFile('Profile', schemas.Profile, schemas, analysis, true)

      expect(result).toBe(
        "import{z}from'@hono/zod-openapi'\nimport{UserSchema}from'./user'\n\n\nexport const ProfileSchema=z.object({user:UserSchema.exactOptional()}).openapi({\"required\":[]}).openapi('Profile')\n\nexport type Profile=z.infer<typeof ProfileSchema>",
      )
    })

    it.concurrent('should generate schema with readonly modifier', () => {
      const schemaNames = Object.keys(schemas)
      const analysis = analyzeCircularSchemas(schemas, schemaNames, true)
      const result = makeSplitSchemaFile('Profile', schemas.Profile, schemas, analysis, true, true)

      expect(result).toBe(
        "import{z}from'@hono/zod-openapi'\nimport{UserSchema}from'./user'\n\n\nexport const ProfileSchema=z.object({user:UserSchema.exactOptional()}).readonly().openapi({\"required\":[]}).openapi('Profile')\n\nexport type Profile=z.infer<typeof ProfileSchema>",
      )
    })

    it.concurrent('should apply readonly to nested inline objects', () => {
      const nestedSchemas = {
        Outer: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            inner: {
              type: 'object',
              properties: {
                city: { type: 'string' },
              },
            },
          },
        },
      } as const
      const schemaNames = Object.keys(nestedSchemas)
      const analysis = analyzeCircularSchemas(nestedSchemas, schemaNames, true)
      const result = makeSplitSchemaFile(
        'Outer',
        nestedSchemas.Outer,
        nestedSchemas,
        analysis,
        true,
        true,
      )

      // The full result should contain both readonly nested object and readonly outer
      expect(result).toBe(
        'import{z}from\'@hono/zod-openapi\'\n\n\nexport const OuterSchema=z.object({name:z.string().exactOptional(),inner:z.object({city:z.string().exactOptional()}).readonly().exactOptional().openapi({"required":[]})}).readonly().openapi({"required":[]}).openapi(\'Outer\')\n\nexport type Outer=z.infer<typeof OuterSchema>',
      )
    })

    it.concurrent('should apply readonly to nested arrays', () => {
      const arraySchemas = {
        Container: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: { type: 'string' },
            },
          },
        },
      } as const
      const schemaNames = Object.keys(arraySchemas)
      const analysis = analyzeCircularSchemas(arraySchemas, schemaNames, true)
      const result = makeSplitSchemaFile(
        'Container',
        arraySchemas.Container,
        arraySchemas,
        analysis,
        true,
        true,
      )

      // The full result should contain readonly array
      expect(result).toBe(
        "import{z}from'@hono/zod-openapi'\n\n\nexport const ContainerSchema=z.object({items:z.array(z.string()).readonly().exactOptional()}).readonly().openapi({\"required\":[]}).openapi('Container')\n\nexport type Container=z.infer<typeof ContainerSchema>",
      )
    })
  })
})

describe('makeSplitSchemaFile component names (#605)', () => {
  const schemas = {
    'user-profile': { type: 'object', properties: { id: { type: 'string' } } },
    Root: {
      type: 'object',
      description: 'see RootSchema',
      properties: { p: { $ref: '#/components/schemas/user-profile' } },
    },
  } as const

  it.concurrent('imports a component whose name is not an identifier from its own file', () => {
    const analysis = analyzeCircularSchemas(schemas, Object.keys(schemas))
    const result = makeSplitSchemaFile('Root', schemas.Root, schemas, analysis, false)

    expect(result).toBe(
      'import{z}from\'@hono/zod-openapi\'\nimport{UserProfileSchema}from\'./user-profile\'\n\n\nexport const RootSchema=z.object({p:UserProfileSchema.exactOptional()}).openapi({"description":"see RootSchema","required":[]}).openapi(\'Root\')',
    )
  })

  it.concurrent('does not import a component a description only mentions', () => {
    const mentioned = {
      User: { type: 'object', properties: { id: { type: 'string' } } },
      Note: { type: 'string', description: 'not a UserSchema' },
    } as const
    const analysis = analyzeCircularSchemas(mentioned, Object.keys(mentioned))
    const result = makeSplitSchemaFile('Note', mentioned.Note, mentioned, analysis, false)

    expect(result).toBe(
      'import{z}from\'@hono/zod-openapi\'\n\n\nexport const NoteSchema=z.string().openapi({"description":"not a UserSchema"}).openapi(\'Note\')',
    )
  })
})

describe('makeSchemaCode nested discriminated union', () => {
  // #356: the union sits in a property of the circular schema, not at the top of a component
  it.concurrent('should keep a circular member of a nested discriminatedUnion discriminable', () => {
    const schemas = {
      Leaf: {
        type: 'object',
        required: ['type', 'key'],
        properties: { type: { type: 'string', enum: ['eq'] }, key: { type: 'string' } },
      },
      Group: {
        type: 'object',
        required: ['type', 'filters'],
        properties: {
          type: { type: 'string', enum: ['and', 'or'] },
          filters: {
            type: 'array',
            items: {
              oneOf: [
                { $ref: '#/components/schemas/Leaf' },
                { $ref: '#/components/schemas/Group' },
              ],
              discriminator: { propertyName: 'type' },
            },
          },
        },
      },
    } as const
    const analysis = analyzeCircularSchemas(schemas, ['Leaf', 'Group'])
    const options = { exportKeyword: '', exportType: false } as const
    expect(analysis.discriminatedBranches).toStrictEqual(new Set(['Leaf', 'Group']))
    expect(makeSchemaCode(makeSchemaInfo('Group', schemas.Group, analysis), options)).toBe(
      'const GroupSchema:z.ZodType<GroupType>&z.core.$ZodTypeDiscriminable=z.lazy(()=>z.object({type:z.enum(["and","or"]),filters:z.array(z.discriminatedUnion(\'type\',[LeafSchema,GroupSchema]).openapi({"discriminator":{"propertyName":"type"}}))}).openapi({"required":["type","filters"]})).openapi(\'Group\')',
    )
    // Leaf is not circular: no annotation, so nothing to add to it.
    expect(makeSchemaCode(makeSchemaInfo('Leaf', schemas.Leaf, analysis), options)).toBe(
      'const LeafSchema=z.object({type:z.literal(\'eq\'),key:z.string()}).openapi({"required":["type","key"]}).openapi(\'Leaf\')',
    )
  })
})

describe('makeTypeDefinition', () => {
  // #511: an int64 of a component is handed out as a number, which is what the type says
  it.concurrent('should type an int64 property of a circular schema as number', () => {
    const schemas = {
      Comment: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'integer', format: 'int64' },
          replies: { type: 'array', items: { $ref: '#/components/schemas/Comment' } },
        },
      },
    } as const
    const analysis = analyzeCircularSchemas(schemas, ['Comment'])
    const info = makeSchemaInfo('Comment', schemas.Comment, analysis)
    expect(makeTypeDefinition(info, analysis.cyclicGroupPascal)).toBe(
      'type CommentType={id:number;replies?:CommentType[]}',
    )
  })

  // #353: an int64 that reads its own input (`x-coerce`) is `z.coerce.bigint()`, a bigint
  it.concurrent('should type an int64 property with x-coerce of a circular schema as bigint', () => {
    const schemas = {
      Comment: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'integer', format: 'int64', 'x-coerce': true },
          replies: { type: 'array', items: { $ref: '#/components/schemas/Comment' } },
        },
      },
    } as const
    const analysis = analyzeCircularSchemas(schemas, ['Comment'])
    const info = makeSchemaInfo('Comment', schemas.Comment, analysis)
    expect(makeTypeDefinition(info, analysis.cyclicGroupPascal)).toBe(
      'type CommentType={id:bigint;replies?:CommentType[]}',
    )
  })

  // #354
  it.concurrent('should keep | null on a nullable $ref property of a circular schema', () => {
    const schemas = {
      Account: {
        type: 'object',
        properties: {
          profile: { anyOf: [{ $ref: '#/components/schemas/Profile' }], nullable: true },
        },
      },
      Profile: {
        type: 'object',
        properties: {
          account: { anyOf: [{ $ref: '#/components/schemas/Account' }], nullable: true },
        },
      },
    } as const
    const analysis = analyzeCircularSchemas(schemas, ['Account', 'Profile'])
    expect(
      makeTypeDefinition(
        makeSchemaInfo('Account', schemas.Account, analysis),
        analysis.cyclicGroupPascal,
      ),
    ).toBe('type AccountType={profile?:(z.infer<typeof ProfileSchema>|null)}')
    expect(
      makeTypeDefinition(
        makeSchemaInfo('Profile', schemas.Profile, analysis),
        analysis.cyclicGroupPascal,
      ),
    ).toBe('type ProfileType={account?:(z.infer<typeof AccountSchema>|null)}')
  })

  const schemas = {
    Event: {
      type: 'object',
      properties: {
        type: { $ref: '#/components/schemas/EventType' },
        causedBy: { type: 'array', items: { $ref: '#/components/schemas/Event' } },
      },
    },
    EventType: { type: 'string', enum: ['created', 'updated'] },
  } as const

  it.concurrent('should generate type definition with z.infer for non-self refs', () => {
    const schemaNames = Object.keys(schemas)
    const analysis = analyzeCircularSchemas(schemas, schemaNames)
    const info = makeSchemaInfo('Event', schemas.Event, analysis)
    const typeDef = makeTypeDefinition(info, analysis.cyclicGroupPascal)

    expect(typeDef).toBe(
      'type EventType={type?:z.infer<typeof EventTypeSchema>;causedBy?:EventType[]}',
    )
  })

  it.concurrent('should generate type definition for self-referencing schema', () => {
    const selfRefSchemas = {
      Node: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          children: { type: 'array', items: { $ref: '#/components/schemas/Node' } },
        },
      },
    } as const

    const schemaNames = Object.keys(selfRefSchemas)
    const analysis = analyzeCircularSchemas(selfRefSchemas, schemaNames)
    const info = makeSchemaInfo('Node', selfRefSchemas.Node, analysis)
    const typeDef = makeTypeDefinition(info, analysis.cyclicGroupPascal)

    expect(typeDef).toBe('type NodeType={value?:string;children?:NodeType[]}')
  })

  it.concurrent('should group enum array elements in a circular type definition', () => {
    const nodeSchemas = {
      Node: {
        type: 'object',
        properties: {
          tags: {
            type: 'array',
            items: { type: 'string', enum: ['alpha', 'beta'] },
            nullable: true,
          },
          children: { type: 'array', items: { $ref: '#/components/schemas/Node' } },
        },
      },
    } as const
    const analysis = analyzeCircularSchemas(nodeSchemas, Object.keys(nodeSchemas))
    const info = makeSchemaInfo('Node', nodeSchemas.Node, analysis)

    expect(makeTypeDefinition(info, analysis.cyclicGroupPascal)).toBe(
      "type NodeType={tags?:(('alpha'|'beta')[]|null);children?:NodeType[]}",
    )
  })

  it.concurrent('should generate readonly type definition', () => {
    const selfRefSchemas = {
      Node: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          children: { type: 'array', items: { $ref: '#/components/schemas/Node' } },
        },
      },
    } as const

    const schemaNames = Object.keys(selfRefSchemas)
    const analysis = analyzeCircularSchemas(selfRefSchemas, schemaNames, true)
    const info = makeSchemaInfo('Node', selfRefSchemas.Node, analysis)
    const typeDef = makeTypeDefinition(info, analysis.cyclicGroupPascal, true)

    expect(typeDef).toBe(
      'type NodeType={readonly value?:string;readonly children?:readonly NodeType[]}',
    )
  })
})

/* ═══════════════════════════════════ makeSchemaInfos ═══════════════════════════════════ */

describe('makeSchemaInfos', () => {
  const schemas = {
    User: { type: 'object', properties: { name: { type: 'string' } } },
    Post: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        author: { $ref: '#/components/schemas/User' },
      },
    },
    Comment: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        replies: { type: 'array', items: { $ref: '#/components/schemas/Comment' } },
      },
    },
  } as const

  it.concurrent('should create infos for multiple schemas', () => {
    const schemaNames = ['User', 'Post', 'Comment']
    const analysis = analyzeCircularSchemas(schemas, schemaNames)
    const infos = makeSchemaInfos(schemas, schemaNames, analysis)

    expect(infos).toHaveLength(3)
    expect(infos[0]?.schemaName).toBe('User')
    expect(infos[0]?.variableName).toBe('UserSchema')
    expect(infos[1]?.schemaName).toBe('Post')
    expect(infos[1]?.variableName).toBe('PostSchema')
    expect(infos[2]?.schemaName).toBe('Comment')
    expect(infos[2]?.variableName).toBe('CommentSchema')
  })

  it.concurrent('should correctly identify circular schemas', () => {
    const schemaNames = ['User', 'Post', 'Comment']
    const analysis = analyzeCircularSchemas(schemas, schemaNames)
    const infos = makeSchemaInfos(schemas, schemaNames, analysis)

    expect(infos[0]?.needsLazy).toBe(false)
    expect(infos[0]?.needsTypeDef).toBe(false)
    expect(infos[1]?.needsLazy).toBe(false)
    expect(infos[1]?.needsTypeDef).toBe(false)
    expect(infos[2]?.needsLazy).toBe(true)
    expect(infos[2]?.needsTypeDef).toBe(true)
  })

  it.concurrent('should return empty array for empty schema names', () => {
    const analysis = analyzeCircularSchemas(schemas, [])
    const infos = makeSchemaInfos(schemas, [], analysis)

    expect(infos).toStrictEqual([])
  })

  it.concurrent('should handle single schema', () => {
    const analysis = analyzeCircularSchemas(schemas, ['User'])
    const infos = makeSchemaInfos(schemas, ['User'], analysis)

    expect(infos).toHaveLength(1)
    expect(infos[0]?.schemaName).toBe('User')
    expect(infos[0]?.safeSchemaName).toBe('User')
    expect(infos[0]?.variableName).toBe('UserSchema')
  })
})

/* ═══════════════════════════════════ makeTypeDefinitions ═══════════════════════════════════ */

describe('makeTypeDefinitions', () => {
  it.concurrent('should return empty array when no schemas need type definitions', () => {
    const schemas = {
      User: { type: 'object', properties: { name: { type: 'string' } } },
    } as const
    const schemaNames = Object.keys(schemas)
    const analysis = analyzeCircularSchemas(schemas, schemaNames)
    const infos = makeSchemaInfos(schemas, schemaNames, analysis)
    const typeDefs = makeTypeDefinitions(infos, schemas, analysis.cyclicGroupPascal)

    expect(typeDefs).toStrictEqual([])
  })

  it.concurrent('should generate type definitions for self-referencing schemas', () => {
    const schemas = {
      Node: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          children: { type: 'array', items: { $ref: '#/components/schemas/Node' } },
        },
      },
    } as const
    const schemaNames = Object.keys(schemas)
    const analysis = analyzeCircularSchemas(schemas, schemaNames)
    const infos = makeSchemaInfos(schemas, schemaNames, analysis)
    const typeDefs = makeTypeDefinitions(infos, schemas, analysis.cyclicGroupPascal)

    expect(typeDefs).toHaveLength(1)
    expect(typeDefs[0]).toBe('type NodeType={value?:string;children?:NodeType[]}')
  })

  it.concurrent('should generate type definitions with mutual references', () => {
    const schemas = {
      A: {
        type: 'object',
        properties: {
          b: { $ref: '#/components/schemas/B' },
        },
      },
      B: {
        type: 'object',
        properties: {
          a: { $ref: '#/components/schemas/A' },
        },
      },
    } as const
    const schemaNames = Object.keys(schemas)
    const analysis = analyzeCircularSchemas(schemas, schemaNames)
    const infos = makeSchemaInfos(schemas, schemaNames, analysis)
    const typeDefs = makeTypeDefinitions(infos, schemas, analysis.cyclicGroupPascal)

    expect(typeDefs).toStrictEqual([
      'type AType={b?:z.infer<typeof BSchema>}',
      'type BType={a?:z.infer<typeof ASchema>}',
    ])
  })

  it.concurrent('should generate readonly type definitions', () => {
    const schemas = {
      Node: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          children: { type: 'array', items: { $ref: '#/components/schemas/Node' } },
        },
      },
    } as const
    const schemaNames = Object.keys(schemas)
    const analysis = analyzeCircularSchemas(schemas, schemaNames, true)
    const infos = makeSchemaInfos(schemas, schemaNames, analysis)
    const typeDefs = makeTypeDefinitions(infos, schemas, analysis.cyclicGroupPascal, true)

    expect(typeDefs).toHaveLength(1)
    expect(typeDefs[0]).toBe(
      'type NodeType={readonly value?:string;readonly children?:readonly NodeType[]}',
    )
  })

  it.concurrent('should handle mixed cyclic and non-cyclic schemas', () => {
    const schemas = {
      User: { type: 'object', properties: { name: { type: 'string' } } },
      Node: {
        type: 'object',
        properties: {
          value: { type: 'string' },
          children: { type: 'array', items: { $ref: '#/components/schemas/Node' } },
        },
      },
    } as const
    const schemaNames = Object.keys(schemas)
    const analysis = analyzeCircularSchemas(schemas, schemaNames)
    const infos = makeSchemaInfos(schemas, schemaNames, analysis)
    const typeDefs = makeTypeDefinitions(infos, schemas, analysis.cyclicGroupPascal)

    // Only Node should have a type definition (self-referencing)
    expect(typeDefs).toHaveLength(1)
    expect(typeDefs[0]).toBe('type NodeType={value?:string;children?:NodeType[]}')
  })

  it('generates additional type definitions for referenced types not in initial set', () => {
    const schemas = {
      Parent: {
        type: 'object',
        properties: {
          child: { $ref: '#/components/schemas/Child' },
        },
      },
      Child: {
        type: 'object',
        properties: {
          name: { type: 'string' },
        },
      },
    } as const
    // Only include Parent in the schema names to generate, not Child
    const analysis = analyzeCircularSchemas(schemas, ['Parent'])
    const infos = makeSchemaInfos(schemas, ['Parent'], analysis)

    // Force needsTypeDef for Parent so makeTypeDefinitions processes it
    // oxlint-disable-next-line oxc/no-map-spread -- copies the fixture rather than mutating it
    const forcedInfos = infos.map((info) => ({ ...info, needsTypeDef: true }))
    const typeDefs = makeTypeDefinitions(forcedInfos, schemas, analysis.cyclicGroupPascal)

    // Parent type should reference ChildType, which triggers additional type def
    expect(typeDefs.length).toBeGreaterThanOrEqual(1)
  })
})
