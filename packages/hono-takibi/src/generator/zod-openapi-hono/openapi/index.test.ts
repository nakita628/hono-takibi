import { describe, expect, it } from 'vite-plus/test'

import type { OpenAPI } from '../../../openapi/index.js'
import { zodOpenAPIHono } from './index.js'

const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'ABC only / components x3 (B -> C -> A)',
    version: '1.0.0',
  },
  paths: {
    '/A/{C}': {
      post: {
        operationId: 'A',
        security: [
          {
            A: [],
          },
        ],
        parameters: [
          {
            $ref: '#/components/parameters/C',
          },
          {
            $ref: '#/components/parameters/B',
          },
          {
            $ref: '#/components/parameters/A',
          },
        ],
        requestBody: {
          $ref: '#/components/requestBodies/A',
        },
        responses: {
          '200': {
            $ref: '#/components/responses/A',
          },
        },
        callbacks: {
          A: {
            $ref: '#/components/callbacks/A',
          },
        },
      },
    },
    '/B/{C}': {
      post: {
        operationId: 'B',
        security: [
          {
            B: [],
          },
        ],
        parameters: [
          {
            $ref: '#/components/parameters/C',
          },
          {
            $ref: '#/components/parameters/B',
          },
          {
            $ref: '#/components/parameters/A',
          },
        ],
        requestBody: {
          $ref: '#/components/requestBodies/B',
        },
        responses: {
          '200': {
            $ref: '#/components/responses/B',
          },
        },
        callbacks: {
          B: {
            $ref: '#/components/callbacks/B',
          },
        },
      },
    },
    '/C/{C}': {
      post: {
        operationId: 'C',
        security: [
          {
            C: [],
          },
        ],
        parameters: [
          {
            $ref: '#/components/parameters/C',
          },
          {
            $ref: '#/components/parameters/B',
          },
          {
            $ref: '#/components/parameters/A',
          },
        ],
        requestBody: {
          $ref: '#/components/requestBodies/C',
        },
        responses: {
          '200': {
            $ref: '#/components/responses/C',
          },
        },
        callbacks: {
          C: {
            $ref: '#/components/callbacks/C',
          },
        },
      },
    },
  },
  components: {
    schemas: {
      B: {
        type: 'object',
        required: ['B', 'C'],
        properties: {
          B: {
            type: 'string',
            format: 'uri',
          },
          C: {
            $ref: '#/components/schemas/C',
          },
        },
      },
      C: {
        type: 'object',
        required: ['B', 'A'],
        properties: {
          B: {
            type: 'string',
            format: 'uri',
          },
          A: {
            $ref: '#/components/schemas/A',
          },
        },
      },
      A: {
        type: 'object',
        required: ['B', 'A'],
        properties: {
          B: {
            type: 'string',
            format: 'uri',
          },
          A: {
            type: 'string',
          },
        },
      },
    },
    parameters: {
      B: {
        name: 'B',
        in: 'query',
        required: false,
        schema: {
          type: 'string',
        },
      },
      C: {
        name: 'C',
        in: 'path',
        required: true,
        schema: {
          type: 'string',
        },
      },
      A: {
        name: 'A',
        in: 'header',
        required: false,
        schema: {
          type: 'string',
        },
      },
    },
    securitySchemes: {
      B: {
        type: 'http',
        scheme: 'bearer',
      },
      C: {
        type: 'http',
        scheme: 'bearer',
      },
      A: {
        type: 'http',
        scheme: 'bearer',
      },
    },
    requestBodies: {
      B: {
        required: true,
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/B',
            },
            examples: {
              B: {
                $ref: '#/components/examples/B',
              },
            },
          },
        },
      },
      C: {
        required: true,
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/C',
            },
            examples: {
              C: {
                $ref: '#/components/examples/C',
              },
            },
          },
        },
      },
      A: {
        required: true,
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/A',
            },
            examples: {
              A: {
                $ref: '#/components/examples/A',
              },
            },
          },
        },
      },
    },
    responses: {
      B: {
        description: 'B',
        headers: {
          B: {
            $ref: '#/components/headers/B',
          },
          C: {
            $ref: '#/components/headers/C',
          },
          A: {
            $ref: '#/components/headers/A',
          },
        },
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/B',
            },
            examples: {
              B: {
                $ref: '#/components/examples/B',
              },
            },
          },
        },
        links: {
          B: {
            $ref: '#/components/links/B',
          },
        },
      },
      C: {
        description: 'C',
        headers: {
          B: {
            $ref: '#/components/headers/B',
          },
          C: {
            $ref: '#/components/headers/C',
          },
          A: {
            $ref: '#/components/headers/A',
          },
        },
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/C',
            },
            examples: {
              C: {
                $ref: '#/components/examples/C',
              },
            },
          },
        },
        links: {
          C: {
            $ref: '#/components/links/C',
          },
        },
      },
      A: {
        description: 'A',
        headers: {
          B: {
            $ref: '#/components/headers/B',
          },
          C: {
            $ref: '#/components/headers/C',
          },
          A: {
            $ref: '#/components/headers/A',
          },
        },
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/A',
            },
            examples: {
              A: {
                $ref: '#/components/examples/A',
              },
            },
          },
        },
        links: {
          A: {
            $ref: '#/components/links/A',
          },
        },
      },
    },
    headers: {
      B: {
        schema: {
          type: 'string',
        },
      },
      C: {
        schema: {
          type: 'string',
        },
      },
      A: {
        schema: {
          type: 'string',
        },
      },
    },
    examples: {
      B: {
        value: {
          B: 'https://example.com/B',
          C: {
            B: 'https://example.com/C',
            A: {
              B: 'https://example.com/A',
              A: 'A',
            },
          },
        },
      },
      C: {
        value: {
          B: 'https://example.com/C',
          A: {
            B: 'https://example.com/A',
            A: 'A',
          },
        },
      },
      A: {
        value: {
          B: 'https://example.com/A',
          A: 'A',
        },
      },
    },
    links: {
      B: {
        operationId: 'B',
      },
      C: {
        operationId: 'C',
      },
      A: {
        operationId: 'A',
      },
    },
    callbacks: {
      B: {
        '{$request.body#/B}': {
          post: {
            requestBody: {
              $ref: '#/components/requestBodies/B',
            },
            responses: {
              '200': {
                $ref: '#/components/responses/B',
              },
            },
          },
        },
      },
      C: {
        '{$request.body#/B}': {
          post: {
            requestBody: {
              $ref: '#/components/requestBodies/C',
            },
            responses: {
              '200': {
                $ref: '#/components/responses/C',
              },
            },
          },
        },
      },
      A: {
        '{$request.body#/B}': {
          post: {
            requestBody: {
              $ref: '#/components/requestBodies/A',
            },
            responses: {
              '200': {
                $ref: '#/components/responses/A',
              },
            },
          },
        },
      },
    },
  },
}

describe('zodOpenAPIHono', () => {
  it.concurrent('zodOpenAPIHono exportSchema=true, exportType=true', () => {
    expect(() =>
      zodOpenAPIHono(openapi as unknown as OpenAPI, {
        exportSchemasTypes: false,
        exportSchemas: false,
        exportParametersTypes: false,
        exportParameters: false,
        exportSecuritySchemes: false,
        exportRequestBodies: false,
        exportResponses: false,
        exportHeadersTypes: false,
        exportHeaders: false,
        exportExamples: false,
        exportLinks: false,
        exportCallbacks: false,
        exportPathItems: false,
        exportMediaTypes: false,
        exportMediaTypesTypes: false,
      }),
    ).not.toThrow()
  })

  it.concurrent('generates webhooks from OpenAPI 3.1 webhooks section', () => {
    const openapiWithWebhooks = {
      openapi: '3.1.0',
      info: { title: 'Webhook API', version: '1.0.0' },
      paths: {
        '/orders': {
          get: {
            operationId: 'getOrders',
            responses: {
              200: { description: 'OK' },
            },
          },
        },
      },
      webhooks: {
        orderStatusChanged: {
          post: {
            operationId: 'onOrderStatusChanged',
            responses: {
              200: { description: 'Webhook received' },
            },
          },
        },
      },
    } as OpenAPI

    const result = zodOpenAPIHono(openapiWithWebhooks, {
      exportSchemasTypes: false,
      exportSchemas: false,
      exportParametersTypes: false,
      exportParameters: false,
      exportSecuritySchemes: false,
      exportRequestBodies: false,
      exportResponses: false,
      exportHeadersTypes: false,
      exportHeaders: false,
      exportExamples: false,
      exportLinks: false,
      exportCallbacks: false,
      exportPathItems: false,
      exportMediaTypes: false,
      exportMediaTypesTypes: false,
    })

    expect(result).toBe(`import{createRoute,z}from'@hono/zod-openapi'

export const getOrdersRoute=createRoute({method:"get",path:"/orders",operationId:"getOrders",responses:{200:{description:"OK"}}})

export const orderStatusChangedPostWebhook={method:"post",path:"/orderStatusChanged",operationId:"onOrderStatusChanged",responses:{200:{description:"Webhook received"}}}`)
  })
})

// #394: a default beside a reference in a body is read against the component, as in a component
describe('zodOpenAPIHono bodies read the components', () => {
  it('drops a default of a body property that is not a value of the referenced component', () => {
    const spec = {
      openapi: '3.0.3',
      info: { title: 'defaults', version: '1.0.0' },
      paths: {
        '/search': {
          post: {
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      mode: { default: "'strict'", allOf: [{ $ref: '#/components/schemas/Mode' }] },
                      precision: {
                        default: '7',
                        allOf: [{ $ref: '#/components/schemas/Precision' }],
                      },
                    },
                  },
                },
              },
            },
            responses: {
              '200': {
                description: 'OK',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        mode: { default: 'strict', allOf: [{ $ref: '#/components/schemas/Mode' }] },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Mode: { type: 'string', enum: ['coerce', 'strict'] },
          Precision: { type: 'number' },
        },
      },
    } as OpenAPI
    const code = zodOpenAPIHono(spec)
    expect(code).toBe(`import{createRoute,z}from'@hono/zod-openapi'

const ModeSchema=z.enum(["coerce","strict"]).openapi('Mode')

const PrecisionSchema=z.number().openapi('Precision')

export const postSearchRoute=createRoute({method:"post",path:"/search",request:{body:{content:{'application/json':{schema:z.object({mode:ModeSchema.exactOptional().openapi({"default":"'strict'"}),precision:PrecisionSchema.default(7).exactOptional()}).openapi({"required":[]})}}}},responses:{200:{description:"OK",content:{'application/json':{schema:z.object({mode:ModeSchema.default("strict").exactOptional()}).openapi({"required":[]})}}}}})`)
  })

  it('keeps a recursive branch of a discriminated union in a body discriminable', () => {
    const spec = {
      openapi: '3.1.0',
      info: { title: 'union', version: '1.0.0' },
      paths: {
        '/shapes': {
          post: {
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    oneOf: [
                      { $ref: '#/components/schemas/Leaf' },
                      { $ref: '#/components/schemas/Node' },
                    ],
                    discriminator: { propertyName: 'kind' },
                  },
                },
              },
            },
            responses: { '200': { description: 'OK' } },
          },
        },
      },
      components: {
        schemas: {
          Leaf: {
            type: 'object',
            required: ['kind'],
            properties: { kind: { type: 'string', const: 'leaf' } },
          },
          Node: {
            type: 'object',
            required: ['kind'],
            properties: {
              kind: { type: 'string', const: 'node' },
              child: { $ref: '#/components/schemas/Node' },
            },
          },
        },
      },
    } as OpenAPI
    const code = zodOpenAPIHono(spec)
    expect(code).toBe(`import{createRoute,z}from'@hono/zod-openapi'

type NodeType={kind:'node';child?:NodeType}

const LeafSchema=z.object({kind:z.literal("leaf")}).openapi({"required":["kind"]}).openapi('Leaf')

const NodeSchema:z.ZodType<NodeType>&z.core.$ZodTypeDiscriminable=z.lazy(()=>z.object({kind:z.literal("node"),child:NodeSchema.exactOptional()}).openapi({"required":["kind"]})).openapi('Node')

export const postShapesRoute=createRoute({method:"post",path:"/shapes",request:{body:{content:{'application/json':{schema:z.discriminatedUnion('kind',[LeafSchema,NodeSchema]).openapi({"discriminator":{"propertyName":"kind"}})}}}},responses:{200:{description:"OK"}}})`)
  })
})

// #416: an `x-` key of the Paths, Responses and Callback Objects is an extension, not an entry.
// A webhook or a component is named by its key, whatever it starts with.
describe('zodOpenAPIHono with Specification Extensions', () => {
  it.concurrent('skips the x- keys of paths, responses and callbacks', () => {
    const ok = { description: 'OK' }
    const document = {
      openapi: '3.1.0',
      info: { title: 'ext', version: '1.0.0' },
      paths: {
        'x-vendor-object': { get: { responses: { default: ok } } },
        'x-vendor-string': '/apis/registry/v2',
        '/thing': {
          post: {
            responses: { '200': ok, 'x-vendor-object': { description: 'not a status code' } },
            callbacks: {
              onEvent: {
                'x-cb': { post: { responses: { '200': ok } } },
                '{$request.body#/url}': { post: { responses: { '200': ok, 'x-r': ok } } },
              },
              byRef: { $ref: '#/components/callbacks/Shared' },
            },
          },
        },
      },
      webhooks: { 'x-hook': { post: { responses: { '200': ok, 'x-r': ok } } } },
      components: {
        pathItems: { Item: { get: { responses: { '200': ok, 'x-r': ok } } } },
        callbacks: {
          Shared: {
            'x-cb': { post: { responses: { '200': ok } } },
            '{$url}': { post: { responses: { 'x-r': ok, '200': ok } } },
          },
        },
      },
    } as unknown as OpenAPI
    expect(zodOpenAPIHono(document, { exportCallbacks: true, exportPathItems: true }))
      .toBe(`import{createRoute,z}from'@hono/zod-openapi'

export const SharedCallback={"{$url}":{post:{responses:{200:{description:"OK"}}}}}

export const ItemPathItem={get:{responses:{200:{description:"OK"}}}}

export const postThingRoute=createRoute({method:"post",path:"/thing",responses:{200:{description:"OK"}},callbacks:{"onEvent":{"{$request.body#/url}":{post:{responses:{200:{description:"OK"}}}}},"byRef":SharedCallback}})

export const xHookPostWebhook={method:"post",path:"/x-hook",responses:{200:{description:"OK"}}}`)
  })
})

// #508: a path template parameter the document does not declare is still a path parameter.
describe('zodOpenAPIHono with an undeclared path template parameter', () => {
  it.concurrent('declares it after the declared ones, as a required string', () => {
    const document = {
      openapi: '3.1.0',
      info: { title: 'undeclared', version: '1.0.0' },
      paths: {
        '/users/{user_id}/messages/{message_id}': {
          parameters: [{ name: 'user_id', in: 'path', required: true, schema: { type: 'string' } }],
          get: { responses: { '200': { description: 'ok' } } },
        },
        '/plain': { get: { responses: { '200': { description: 'ok' } } } },
      },
    } as unknown as OpenAPI
    expect(zodOpenAPIHono(document)).toBe(`import{createRoute,z}from'@hono/zod-openapi'

export const getUsersUserIdMessagesMessageIdRoute=createRoute({method:"get",path:"/users/{user_id}/messages/{message_id}",request:{params:z.object({user_id:z.string().openapi({param:{"name":"user_id","in":"path","required":true,"schema":{"type":"string"}}}),message_id:z.string().openapi({param:{"name":"message_id","in":"path","required":true,"schema":{"type":"string"}}})})},responses:{200:{description:"ok"}}})

export const getPlainRoute=createRoute({method:"get",path:"/plain",responses:{200:{description:"ok"}}})`)
  })
})
