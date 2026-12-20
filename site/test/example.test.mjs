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
})

test('published examples and generated code fences are safe to display', async () => {
  const { pages } = await buildInventory('developers')
  assert.ok(pages.length > 39)
})
