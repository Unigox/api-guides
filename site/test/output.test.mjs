import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInventory } from '../scripts/inventory.mjs'
import { artifacts, verifyLinks } from '../scripts/output.mjs'
import { sha256 } from '../scripts/contract.mjs'

const spaces = await Promise.all(['guide', 'developers'].map(buildInventory))

test('resolve all same-site and cross-site article links, assets and anchors', async () => {
  await verifyLinks(spaces)
  const copy = structuredClone(spaces)
  copy[0].pages[0].links.push('https://developers.unigox.com/basics/authentication#missing')
  await assert.rejects(verifyLinks(copy), /missing/)
})

for (const inventory of spaces) {
  test(inventory.space + ' outputs contain the same public inventory, scoped to this domain', async () => {
    const { files, routes } = await artifacts(inventory)
    assert.equal(routes.length, inventory.pages.length)
    for (const route of routes) {
      assert.ok(files.get('sitemap.xml').includes('<loc>' + route.url + '</loc>'), route.url)
      assert.ok(files.get('llms.txt').includes('(' + route.markdownUrl + ')'))
      assert.ok(files.get('llms-full.txt').includes(files.get(route.slug + '.md')))
    }
    assert.equal(new Set(routes.map(route => route.url)).size, routes.length)
    assert.doesNotMatch(files.get('llms-full.txt'), /\/api\/v1\/partner\/crypto\/(orders|customers)/)
    if (inventory.release) {
      assert.equal(sha256(files.get('openapi.json')), inventory.release.digest)
      assert.equal(files.get('authentication.md'), files.get('basics/authentication.md'))
    } else {
      assert.equal(files.has('openapi.json'), false)
      assert.equal(files.has('authentication.md'), false)
    }
  })
}
