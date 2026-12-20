import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkExamples } from '../scripts/examples.mjs'
import { buildInventory } from '../scripts/inventory.mjs'

test('reject malformed JSON, unpublished methods and dummy credentials without logging their content', () => {
  for (const [source, cause] of [
    ['~~~json\n{"ok":yes}\n~~~', /Invalid JSON/],
    ['Authorization: Bearer ' + 'dummy'.repeat(12), /credential/],
    ['X-API-Key: ' + 'dummy'.repeat(10), /credential/],
    ['POST /api/v1/partner/new/hidden', /unpublished/],
  ]) assert.throws(() => checkExamples('test', source, []), cause)
  const ops = [{ method: 'GET', path: '/health' }, { method: 'GET', path: '/api/v1/partner/users/{id}' }]
  for (const bad of ['GET /health/live', 'GET /health-test', 'GET /health.internal',
    'GET /api/v1/partner/users/search', 'POST   "/api/v1/partner/users/{id}"',
    'https://api.unigox.com/api/v1/secret']) {
    assert.throws(() => checkExamples('test', bad, ops), /unpublished/)
  }
  assert.throws(() => checkExamples('test', 'ghp\\_' + 'dummy'.repeat(10), ops), /credential/)
  checkExamples('test', 'GET /health. GET /health: probe. GET /api/v1/partner/users/{user_uuid}', ops)
})

test('published examples and generated code fences are safe to display', async () => {
  const { pages } = await buildInventory('developers')
  assert.ok(pages.length > 39)
})
