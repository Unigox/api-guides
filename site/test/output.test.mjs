import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInventory, verificationSpaces } from '../scripts/inventory.mjs'
import { artifacts, verifyLinks } from '../scripts/output.mjs'
import { sha256 } from '../scripts/contract.mjs'
import { operationPayload } from '../scripts/payload.mjs'
import { localMedia } from '../scripts/output.mjs'

const spaces = await Promise.all(verificationSpaces().map(buildInventory))

test('a developers-only checkout never silently accepts an unchecked Guide link', async () => {
  const developers = structuredClone(spaces.find(item => item.space === 'developers'))
  developers.pages[0].links.push('https://guide.unigox.com/user-guides/missing')
  await assert.rejects(verifyLinks([developers]), /Guide inventory/)
})

test('resolve all same-site and cross-site article links, assets and anchors', async () => {
  await verifyLinks(spaces)
  const copy = structuredClone(spaces)
  copy[0].pages[0].links.push('https://developers.unigox.com/basics/authentication#missing')
  await assert.rejects(verifyLinks(copy), /Broken bookmark.*authentication#missing/)
  copy[0].pages[0].links.pop()
  copy[0].pages[0].links.push('https://developers.unigox.com/authentication.md', '/index.md')
  await verifyLinks(copy)
  for (const link of ['/index', 'https://developers.unigox.com/openapi.json.md',
    'https://developers.unigox.com/basics/authentication.md/']) {
    copy[0].pages[0].links.push(link)
    await assert.rejects(verifyLinks(copy), /Broken link/)
    copy[0].pages[0].links.pop()
  }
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
      assert.match(files.get('authentication.md'), /^# Authentication/)
      assert.equal(files.get('authentication.md'), files.get('basics/authentication.md'))
    } else {
      assert.equal(files.has('openapi.json'), false)
      assert.equal(files.has('authentication.md'), false)
    }
  })
}

test('local asset verification and copying use the same normalized paths', () => {
  const paths = localMedia({ space: 'guide', pages: [{ slug: 'x/y', links: [
    '../media/one.png', '/media/one.png?v=1', 'https://guide.unigox.com/media/two.gif',
  ] }] })
  assert.deepEqual([...paths], ['/media/one.png', '/media/two.gif'])
})

test('the renderer cannot accept an empty or missing operation', () => {
  assert.throws(() => operationPayload({ paths: { '/test': {} } }, { path: '/test', method: 'post' }), /Missing operation/)
})
