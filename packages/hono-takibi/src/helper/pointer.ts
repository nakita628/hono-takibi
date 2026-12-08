import { isRecord } from '../guard/index.js'
import type { OpenAPI } from '../openapi/index.js'
import { decodePercent } from '../utils/index.js'

/** The segments of a JSON Pointer fragment, decoded: percent-encoding, then `~1` and `~0` (RFC 6901 §6). */
function pointerSegments(ref: string): readonly string[] {
  return ref
    .slice(2)
    .split('/')
    .map((segment) => decodePercent(segment).replaceAll('~1', '/').replaceAll('~0', '~'))
}

/**
 * The value a pointer names in the document. A segment that the node does not have is read
 * through the node's own `$ref`: a bundler points at the first use of a fragment, by the path
 * it was read along, and that path may cross a node it has itself written as a reference
 * (`#/paths/.../schema/anyOf/1/properties/kzg_proofs/items`, where `anyOf/1` is
 * `{ $ref: '#/components/schemas/Fulu.SignedBlockContents' }`, Ethereum Beacon API, #499).
 * A chain of references that comes back to itself names nothing.
 */
export function resolvePointer(document: OpenAPI, ref: string): unknown {
  return locateThrough(document, ref, new Set([ref])).node
}

/** Where a pointer leads: the value, and the path it sits at, a `$ref` crossed on the way followed. */
type Located = { readonly node: unknown; readonly path: readonly string[] }

function locateThrough(document: OpenAPI, pointer: string, seen: ReadonlySet<string>): Located {
  return pointerSegments(pointer).reduce<Located>(
    (from, segment) => member(document, from, segment, seen),
    { node: document, path: [] },
  )
}

/** `node[segment]`, read through the `$ref` of a node that has no such member. */
function member(
  document: OpenAPI,
  from: Located,
  segment: string,
  seen: ReadonlySet<string>,
): Located {
  const { node } = from
  const path = [...from.path, segment]
  if (Array.isArray(node)) return { node: node[Number(segment)], path }
  if (!isRecord(node)) return { node: undefined, path }
  if (Object.hasOwn(node, segment)) return { node: node[segment], path }
  const { $ref } = node
  if (typeof $ref !== 'string' || !$ref.startsWith('#/') || seen.has($ref)) {
    return { node: undefined, path }
  }
  const through = new Set([...seen, $ref])
  return member(document, locateThrough(document, $ref, through), segment, through)
}
