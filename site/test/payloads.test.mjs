import test from 'node:test'
import assert from 'node:assert/strict'
import { releasedContract } from '../scripts/contract.mjs'
import { verifyPayloads } from '../scripts/payloads.mjs'

test('release examples must conform to the declared JSON request or response schema', async () => {
  const { spec, commit } = await releasedContract()
  assert.match(commit, /^[0-9a-f]{40}$/)
  const count = verifyPayloads(spec)
  assert.ok(count > 0, 'Expected examples for the published contract')
  if (commit === 'e8d2a763f5347da24df8f6c35d8b4d67749b411b') assert.equal(count, 146)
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
