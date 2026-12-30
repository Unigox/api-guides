import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import SwaggerParser from '@apidevtools/swagger-parser'
import { parse } from 'yaml'

export const sha256 = value => createHash('sha256').update(value).digest('hex')
const methods = new Set(['get', 'put', 'post', 'patch', 'delete', 'options', 'head', 'trace'])

export function operationIndex(spec) {
  const seen = new Set()
  const operations = []
  for (const [path, item] of Object.entries(spec.paths)) {
    if (item.$ref) throw new Error('Bundle path item before indexing: ' + path)
    if (!Object.keys(item).some(key => methods.has(key))) throw new Error('Unsupported empty path: ' + path)
    const shared = Object.fromEntries(Object.entries(item).filter(([key]) => !methods.has(key)))
    for (const [verb, operation] of Object.entries(item)) {
      if (!methods.has(verb)) continue
      const id = operation.operationId
      if (typeof id !== 'string' || !/^[a-zA-Z][a-zA-Z0-9-]*$/.test(id) || seen.has(id.toLowerCase())) {
        throw new Error('Missing, invalid or duplicate operationId: ' + verb + ' ' + path)
      }
      seen.add(id.toLowerCase())
      const security = operation.security ?? spec.security ?? []
      const auth = security.length > 0 && !security.some(entry => Object.keys(entry).length === 0)
      operations.push({ id, path, method: verb.toUpperCase(), auth, operation, shared, parameters: item.parameters })
    }
  }
  return operations
}

function routeMap(spec) {
  const routes = new Map()
  for (const entry of operationIndex(spec)) {
    const key = entry.method + ' ' + entry.path.replace(/\{[^/{}]+\}/g, '{}')
    if (routes.has(key)) throw new Error('Ambiguous route: ' + key)
    routes.set(key, entry)
  }
  return routes
}

// Keep shared models and path-level params in the review even when the operation names didn't change.
export function changeReport(previous, next) {
  const before = routeMap(previous)
  const after = routeMap(next)
  const label = item => item.method + ' ' + item.path
  const missing = (left, right) => [...left].filter(([key]) => !right.has(key)).map(([, item]) => label(item))
  const { paths: oldPaths, ...oldShared } = previous
  const { paths: newPaths, ...newShared } = next
  return {
    added: missing(after, before),
    removed: missing(before, after),
    changed: [...after].filter(([key, item]) => before.has(key) && !isDeepStrictEqual(before.get(key), item))
      .map(([, item]) => label(item)),
    sharedChanged: !isDeepStrictEqual(oldShared, newShared),
  }
}

async function sourceBytes(commit) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('An immutable release commit is required')
  try {
    return execFileSync('git', ['show', commit + ':openapi/swagger.yaml'], {
      cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 8 * 1024 * 1024,
    })
  } catch (error) {
    if (error.code !== 'ENOENT' && error.status !== 128) throw error
    // Shallow CI and Docker contexts need only the exact public artifact, never a branch tip.
    const response = await fetch('https://raw.githubusercontent.com/Unigox/api-guides/' + commit + '/openapi/swagger.yaml',
      { signal: AbortSignal.timeout(20000), redirect: 'error' })
    if (!response.ok) throw new Error('Cannot fetch pinned OpenAPI: ' + response.status)
    const chunks = []
    let bytes = 0
    for await (const chunk of response.body) {
      bytes += chunk.length
      if (bytes > 8 * 1024 * 1024) throw new Error('Public spec exceeds 8 MiB')
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  }
}

export function parseContract(source) {
  const spec = parse(source.toString())
  // The November release shipped one unnamed operation. Preserve its URL on later imports.
  const liquidity = spec.paths['/api/v1/partner/liquidity']?.get
  if (liquidity) liquidity.operationId ??= 'getPartnerLiquidity'
  operationIndex(spec)
  return spec
}

// The base revision is immutable. Carry forward only the public operations and
// schemas that actually shipped; the working spec can contain unrelated drafts.
export function applyReleaseUpdates(spec, updates) {
  const validateReferences = node => {
    if (!node || typeof node !== 'object') return
    if (Object.hasOwn(node, '$ref') && !/^#\/components\/[\w-]+\/[\w.-]+$/.test(node.$ref)) {
      throw new Error('Release references must point to a bundled component')
    }
    for (const child of Object.values(node)) validateReferences(child)
  }
  validateReferences(updates)
  const entries = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected release map')
    return Object.entries(value)
  }
  for (const [part] of entries(updates)) {
    if (!['paths', 'schemas', 'descriptions'].includes(part)) throw new Error('Unknown release field')
  }
  for (const [name, schema] of entries(updates.schemas ?? {})) {
    if (!/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(name) || Object.hasOwn(Object.prototype, name)) {
      throw new Error('Invalid public schema name')
    }
    spec.components.schemas[name] = schema
  }
  for (const [path, methodsByPath] of entries(updates.paths ?? {})) {
    if (!/^\/[\w/{}-]+$/.test(path)) throw new Error('Invalid public path')
    for (const [verb, operation] of entries(methodsByPath)) {
      if (!methods.has(verb) || !operation?.summary?.trim() || !operation.description?.trim()) {
        throw new Error('Expected a described API operation')
      }
      const current = spec.paths[path]?.[verb]
      if (current && current.operationId !== operation.operationId) throw new Error('Preserve operation URLs')
      spec.paths[path] ??= {}
      spec.paths[path][verb] = operation
    }
  }
  const byId = new Map([...routeMap(spec).values()].map(({ id, operation }) => [id, operation]))
  for (const [id, description] of entries(updates.descriptions ?? {})) {
    if (!byId.has(id) || byId.get(id).description?.trim() || !description.trim()) {
      throw new Error('A fallback description must fill an existing gap')
    }
    byId.get(id).description = description
  }
}

export async function releasedContract(pin) {
  pin ??= JSON.parse(await readFile(new URL('../release.json', import.meta.url), 'utf8'))
  const source = await sourceBytes(pin.commit)
  if (sha256(source) !== pin.sha256) throw new Error('OpenAPI checksum mismatch')
  const spec = parseContract(source)
  if (pin.updates) applyReleaseUpdates(spec, pin.updates)
  // Only the KYC examples in the historical Webhooks tag are stale. A working
  // spec may contain unreleased operations, so never import the whole document.
  if (pin.kycWebhookExamples) {
    const tag = spec.tags.find(t => t.name === 'Webhooks')
    const start = tag.description.indexOf('**Payload shape — `user.kyc.updated`**')
    const end = tag.description.indexOf('**Signature verification**', start)
    if (start < 0 || end <= start || sha256(tag.description.slice(start, end)) !== pin.kycWebhookExamples.previous) {
      throw new Error('Review the KYC webhook example override')
    }
    tag.description = tag.description.slice(0, start) + pin.kycWebhookExamples.lines.join('\n') + '\n\n' +
      tag.description.slice(end)
  }
  // The November 6 artifact contains an example directing partners to an unpublished operation.
  // Drop only that example, never the 409 response, its schema or the documented status rules.
  if (pin.omitHeldT1Example) {
    if (pin.sha256 !== 'c11ca247cea2627f43eb31198241705cd2b35d09de829df1cd35beb443a02f40') {
      throw new Error('Review obsolete November example override')
    }
    const operation = spec.paths['/api/v1/partner/orders/{order_id}/confirm-fiat-received'].post
    delete operation.responses[409].content['application/json'].examples.t1_order
  }
  // Public response corrections are part of the reviewed release pin, not edits to the source file.
  if (pin.responses) {
    if (!pin.omitHeldT1Example) throw new Error('Review historical response overlays')
    if (pin.webhookTest) {
      const sample = pin.webhookTest
      const operation = spec.paths['/api/v1/partner/webhooks/test'].post
      operation.description = sample.description.join('\n')
      operation.requestBody.content['application/json'].examples.shared_balance = sample.sharedBalance
      operation.responses[400].description = sample.badRequest
      const request = spec.components.schemas.WebhookTestRequest.properties
      request.event_type.enum = sample.events
      request.holder_type.description = sample.holderRule
    }
    const operations = Object.values(spec.paths).flatMap(item => Object.values(item))
    for (const [id, patch] of Object.entries(pin.responses)) {
      const operation = operations.find(o => o.operationId === id)
      const media = operation.responses[patch.status].content['application/json']
      media.schema = patch.schema
      if (patch.data) Object.assign(media.example.data, patch.data)
      for (const [name, value] of Object.entries(patch.values ?? {})) media.examples[name].value = value
    }
  }
  await SwaggerParser.validate(structuredClone(spec), { resolve: { external: false } })
  const json = JSON.stringify(spec, null, 2) + '\n'
  const digest = sha256(json)
  if (!pin.artifactSha256) throw new Error('Public contract checksum missing; calculated ' + digest)
  if (digest !== pin.artifactSha256) throw new Error('Public contract checksum mismatch')
  return { spec, json, digest, commit: pin.commit, releasedPaths: pin.updates?.paths }
}
