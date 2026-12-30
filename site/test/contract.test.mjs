import test from 'node:test'
import assert from 'node:assert/strict'
import { releasedContract, operationIndex, changeReport, applyReleaseUpdates } from '../scripts/contract.mjs'
import { readFile } from 'node:fs/promises'

const initial = {
  commit: 'e8d2a763f5347da24df8f6c35d8b4d67749b411b',
  sha256: 'c11ca247cea2627f43eb31198241705cd2b35d09de829df1cd35beb443a02f40',
  artifactSha256: 'b82c634751bf1f61b9d57ae999567917fc004d92fa2f01bc5254a7da2cc61d6a',
}

test('the first release matches the published operation set, not the draft on main', async () => {
  const { spec, digest } = await releasedContract(initial)
  const operations = operationIndex(spec)
  assert.equal(operations.length, 87)
  assert.equal(digest, initial.artifactSha256)
  assert.equal(operations.find(op => op.path.endsWith('/partner/liquidity')).id, 'getPartnerLiquidity')
  assert.equal(operations.some(op => op.path.includes('/partner/crypto/')), false)
  assert.equal(operations.find(op => op.path.endsWith('/offramp/estimate')).auth, false)
  assert.equal(operations.find(op => op.path.endsWith('/offramp/quote')).auth, true)
})

test('the release pin is immutable and the artifact validates independently', async () => {
  const release = JSON.parse(await readFile(new URL('../release.json', import.meta.url)))
  const { digest, spec } = await releasedContract()
  assert.equal(digest, release.artifactSha256)
  if (release.commit === initial.commit) {
    assert.equal(release.omitHeldT1Example, true)
    const base = await releasedContract({ ...release, updates: undefined, kycWebhookExamples: undefined,
      artifactSha256: '785e31e8c8c44a7334650f46a86a3e1ef1ee94f07b379732b3086494e3a0dbdf' })
    assert.equal(base.digest, '785e31e8c8c44a7334650f46a86a3e1ef1ee94f07b379732b3086494e3a0dbdf')
    const replies = spec.paths['/api/v1/partner/webhooks/test'].post.responses[400].content['application/json']
    assert.equal(spec.paths['/api/v1/partner/orders/{order_id}/confirm-fiat-received'].post.responses[409]
      .content['application/json'].examples.t1_order, undefined)
    assert.deepEqual(replies.examples.url_not_set.value, { success: false, error: 'WEBHOOK_URL_NOT_SET' })
    assert.equal(replies.schema.properties.error.type, 'string')
  }
  await assert.rejects(releasedContract({ ...release, sha256: '0'.repeat(64) }), /checksum/)
  await assert.rejects(releasedContract({ ...release, commit: 'main' }), /immutable/)
  await assert.rejects(releasedContract({ ...release, artifactSha256: '' }), /checksum/)
  await assert.rejects(releasedContract({ ...release, artifactSha256: '0'.repeat(64) }), /checksum/)
})

test('downloaded KYC webhook examples match the article and use the public customer identifier', async () => {
  const { spec } = await releasedContract()
  const article = await readFile(new URL('../content/developers/api-reference/webhooks.md', import.meta.url), 'utf8')
  const samples = text => {
    const part = text.split('**Payload shape — `user.kyc.updated`**')[1].split('**Signature verification**')[0]
    return [...part.matchAll(/```json\s*([^`]+)```/g)].map(match => JSON.parse(match[1]))
  }
  const events = samples(spec.tags.find(tag => tag.name === 'Webhooks').description)
  assert.deepEqual(events, samples(article))
  assert.deepEqual(events.map(event => event.data.kyc_status).sort(), ['REJECTED', 'UNDER_REVIEW', 'VERIFIED'])
  for (const { event_type, data } of events) {
    assert.equal(event_type, 'user.kyc.updated')
    assert.match(data.user_id, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/)
    assert.equal(Object.hasOwn(data, 'user_uuid'), false)
  }
})

test('public operations must explain their purpose, even in machine-readable output', async () => {
  const { spec } = await releasedContract()
  for (const { id, operation } of operationIndex(spec)) {
    assert.ok(operation.summary?.trim(), id)
    assert.ok(operation.description?.trim(), id)
  }
})

test('apply a released operation and schema without copying other work in progress', () => {
  const read = { operationId: 'readStatus', summary: 'Read status', description: 'Read the current status.' }
  const source = () => ({ paths: { '/status': { get: { ...read, description: '' } } }, components: { schemas: {} } })
  const spec = source()
  const updated = { ...read, operationId: 'readReport' }
  const updates = { paths: { '/report': { get: updated } }, schemas: { Report: { type: 'string' } },
    descriptions: { readStatus: 'Check the status before continuing.' } }
  applyReleaseUpdates(spec, updates)
  assert.deepEqual(spec.paths['/report'].get, updated)
  assert.equal(spec.paths['/status'].get.description, updates.descriptions.readStatus)
  assert.equal(spec.components.schemas.Report.type, 'string')
  for (const invalid of [{ descriptions: { missing: 'Unknown' } }, { paths: { '/status': { get: updated } } },
    { paths: { '/status': { get: null } } }, { paths: { '/status': { parameters: [] } } },
    { paths: { '/status': { post: read } } }, { paths: { '/incomplete': { post: { operationId: 'short' } } } },
    { schemas: { Report: { $ref: './draft.yaml' } } }, { paths: { '/status': {
      post: { ...updated, responses: { 200: { $ref: 'https://example.test/other' } } } } } },
    { servers: [] }, { schemas: JSON.parse('{"__proto__":{}}') }]) {
    assert.throws(() => applyReleaseUpdates(source(), invalid))
  }
})

test('the November migration drops only the held example, not its 409 schema or supported examples', async () => {
  const { spec } = await releasedContract(initial)
  const examples = spec.paths['/api/v1/partner/orders/{order_id}/confirm-fiat-received']
    .post.responses['409'].content['application/json'].examples
  assert.ok(examples.t1_order && examples.status)
  delete examples.t1_order
  const migrated = await releasedContract({ ...initial, omitHeldT1Example: true, artifactSha256: '2e7e0770bcd5ff30a4e96bdee84ff62333d9691ab2c629355f9f252ab0376fc8' })
  assert.ok(!migrated.json.includes('/orders/{order_id}/settlement-consent'))
  assert.deepEqual(migrated.spec, spec)
})

test('a placeholder rename is a compatibility change, not a removed endpoint', () => {
  const example = (param, required) => ({ paths: {
    ['/users/{' + param + '}']: { post: { operationId: 'saveUser', requestBody: {
      content: { 'application/json': { schema: { required } } },
    } } },
  } })
  const before = example('id', ['name'])
  assert.deepEqual(changeReport(before, example('user_uuid', ['name'])), {
    added: [], removed: [], changed: ['POST /users/{user_uuid}'], sharedChanged: false,
  })
  assert.deepEqual(changeReport(before, structuredClone(before)).changed, [])
  assert.deepEqual(changeReport(before, example('id', ['name', 'country'])).changed, ['POST /users/{id}'])
  for (const override of [{ servers: [{ url: '/v2' }] }, { parameters: [{ name: 'ref', in: 'query' }] }]) {
    const changed = structuredClone(before)
    Object.assign(changed.paths['/users/{id}'], override)
    assert.deepEqual(changeReport(before, changed).changed, ['POST /users/{id}'])
  }
  const after = example('user_uuid', ['name', 'country'])
  assert.deepEqual(changeReport(before, after), {
    added: [], removed: [], changed: ['POST /users/{user_uuid}'], sharedChanged: false,
  })
  after.paths['/users/{user_uuid}'].get = { operationId: 'saveUser' }
  assert.throws(() => operationIndex(after), /duplicate/)
  const extra = structuredClone(before)
  extra.paths['/users/{id}'].get = { operationId: 'getUser' }
  assert.deepEqual(changeReport(before, extra), {
    added: ['GET /users/{id}'], removed: [], changed: [], sharedChanged: false,
  })
})

test('an unpublished schema change counts even if all paths are the same', () => {
  assert.throws(() => operationIndex({ paths: { '/test': { $ref: '#/components/pathItems/A' } } }), /Bundle/)
  assert.throws(() => operationIndex({ paths: { '/test': {} } }), /empty path/)
  const spec = { paths: { '/status': { get: { operationId: 'status' } } }, components: { schemas: {} } }
  const next = structuredClone(spec)
  assert.equal(changeReport(spec, next).sharedChanged, false)
  next.components.schemas.Status = { enum: ['pending'] }
  assert.deepEqual(changeReport(spec, next), { added: [], removed: [], changed: [], sharedChanged: true })
})
