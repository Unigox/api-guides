import test from 'node:test'
import assert from 'node:assert/strict'
import { releasedContract } from '../scripts/contract.mjs'
import { verifyPayloads } from '../scripts/payloads.mjs'

test('webhook test 400s document the observed API error, not the old data.error_key envelope', async () => {
  const { spec } = await releasedContract()
  const path = '/api/v1/partner/webhooks/test'
  const response = spec.paths[path].post.responses[400]
  const media = response.content['application/json']
  // Sanitized responses observed on 2026-12-20. Do not send live pings from CI.
  const observed = {
    url_not_set: { success: false, error: 'WEBHOOK_URL_NOT_SET' },
    unsupported_event: { success: false, error: 'unsupported event_type; supported: business_customer.kyb.updated, fiat_account.balance.changed, fiat_account.deposit.received, fiat_account.payment.sent, fiat_account.payment.updated, order.status.changed, ping' },
    malformed: { success: false, error: 'Invalid request body' },
    unsupported_holder: { success: false, error: 'holder_type "docs-invalid" is not supported for ping' },
  }
  for (const name of ['url_not_set', 'unsupported_event']) {
    assert.deepEqual(media.examples[name].value, observed[name])
  }
  const operation = spec.paths[path].post
  const request = operation.requestBody.content['application/json']
  const accepted = observed.unsupported_event.error.split('supported: ')[1].split(', ')
  const fields = spec.components.schemas.WebhookTestRequest.properties
  assert.deepEqual(fields.event_type.enum.toSorted(), accepted)
  const table = [...operation.description.matchAll(/^\| `([a-z_.]+)` \|/gm)]
    .map(match => match[1]).filter(name => name !== 'event_type')
  assert.deepEqual(table.sort(), accepted)
  assert.match(fields.holder_type.description, /fiat_account\.balance\.changed.*retail/)
  assert.deepEqual(request.examples.shared_balance.value, { event_type: 'fiat_account.balance.changed' })
  assert.match(operation.description, /ping`.*omits.*`test`/)
  const fixture = { paths: { [path]: { post: { operationId: 'testPingWebhook', responses: { 400: response } } } },
    components: spec.components }
  media.examples = Object.fromEntries(Object.entries(observed).map(([name, value]) => [name, { value }]))
  assert.equal(verifyPayloads(fixture), 4)
  for (const value of [{ success: false, data: { error_key: 'WEBHOOK_URL_NOT_SET' } },
    { success: true, error: 'wrong status' }, { success: false, error: 0 }]) {
    media.examples = { invalid: { value } }
    assert.throws(() => verifyPayloads(fixture), /does not match testPingWebhook:400/)
  }
})

test('release examples must conform to the declared JSON request or response schema', async () => {
  const { spec, commit } = await releasedContract()
  assert.match(commit, /^[0-9a-f]{40}$/)
  const count = verifyPayloads(spec)
  assert.ok(count > 0, 'Expected examples for the published contract')
  // The source commit stays pinned when new operations ship as overlays.
  // Preserve the original coverage floor, but validate every added payload too.
  if (commit === 'e8d2a763f5347da24df8f6c35d8b4d67749b411b') {
    assert.ok(count >= 147, 'Published example coverage fell below the pinned baseline')
  }
  const updated = structuredClone(spec)
  const media = { schema: { type: 'integer' }, example: 10 }
  updated.paths['/example-coverage-fixture'] = { get: { operationId: 'exampleCoverageFixture',
    responses: { 200: { content: { 'application/json': media } } } } }
  assert.equal(verifyPayloads(updated), count + 1)
  media.example = 'wrong type'
  assert.throws(() => verifyPayloads(updated), /does not match exampleCoverageFixture:200/)
  const example = { schema: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } },
    example: { name: 'test' } }
  const fixture = { paths: { '/test': { post: { operationId: 'ping', requestBody: {
    content: { 'application/json': example } }, responses: {} } } } }
  assert.equal(verifyPayloads(fixture), 1)
  example.example.name = 7
  assert.throws(() => verifyPayloads(fixture), /does not match/)
  delete example.schema
  assert.throws(() => verifyPayloads(fixture), /Missing schema/)
})
