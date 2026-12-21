// Check the actual static HTML served over HTTP, not just the generator's in-memory data.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parse } from 'parse5'
import { parse as yaml } from 'yaml'
import assert from 'node:assert/strict'
import { buildInventory } from './inventory.mjs'
import { renderMarkdown } from './markdown.mjs'
import { artifacts, base, localMedia, redirects, routesFor } from './output.mjs'
import { sha256 } from './contract.mjs'
import { serve } from '../server/site.mjs'

const [space, root = 'out'] = process.argv.slice(2)
const inventory = await buildInventory(space)
const legacy = JSON.parse(await readFile(new URL('../content/' + space + '/anchors.json', import.meta.url)))
const source = /^http:\/\/127\.0\.0\.1:\d+$/.test(root) ? null : await serve(resolve(root), { port: 0 })
const origin = source ? 'http://127.0.0.1:' + source.address().port : root

async function request(path, status = 200, options = {}) {
  const local = new URL(path, origin)
  assert.equal(local.origin, origin)
  const result = await fetch(local, { ...options, signal: AbortSignal.timeout(15000), redirect: 'manual' })
  assert.equal(result.status, status, 'Expected ' + status + ' at ' + path + ', got ' + result.status)
  assert.equal(result.headers.get('x-robots-tag'), 'noindex, nofollow')
  return result
}
async function text(path) { return (await request(path)).text() }
function walk(node, visit) {
  if (node.tagName) visit(node.tagName, Object.fromEntries(node.attrs.map(a => [a.name, a.value])))
  for (const child of node.childNodes ?? []) walk(child, visit)
}

// Next also serializes the whole operation inside a script. Finding a
// description in the raw bytes does not mean a developer can read it.
function articleText(node, inArticle = false) {
  // Buttons add unrelated copy-to-clipboard labels inside Markdown code blocks.
  if (['script', 'style', 'template', 'noscript', 'button'].includes(node.tagName) ||
      node.attrs?.some(attr => attr.name === 'hidden')) return ''
  if (node.nodeName === '#text') return inArticle ? node.value : ''
  return (node.childNodes ?? []).map(child => articleText(child, inArticle || node.tagName === 'article')).join(' ')
}
const withoutWhitespace = text => text.replace(/\s+/g, '')

try {
  const routes = routesFor(inventory)
  const manifest = JSON.parse(await text('/docs-manifest.json'))
  assert.equal(manifest.origin, base(space))
  assert.equal(manifest.space, space)
  assert.deepEqual(manifest.routes.map(r => r.url), routes.map(r => r.url))
  const xml = await text('/sitemap.xml')
  assert.deepEqual([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]), routes.map(r => r.url))
  assert.equal(xml, await text('/sitemap-pages.xml'))
  const llms = await text('/llms.txt')
  const expected = await artifacts(inventory)
  function verifyNovemberScope(bytes) {
    if (inventory.release?.commit !== 'e8d2a763f5347da24df8f6c35d8b4d67749b411b') return
    for (const draft of ['/settlement-consent', '/api/v1/partner/crypto/orders', '/api/v1/partner/crypto/customers']) {
      assert.ok(!bytes.includes(draft), 'Held method in release: ' + draft)
    }
  }
  verifyNovemberScope(expected.files.get('llms-full.txt'))
  assert.equal(sha256(expected.files.get('llms-full.txt')), manifest.documents)
  assert.equal(sha256(await text('/llms-full.txt')), manifest.documents)
  const index = JSON.parse(await text('/search.json'))
  verifyNovemberScope(JSON.stringify(index))
  assert.equal(index.docs.count, routes.length)
  assert.deepEqual(Object.values(index.docs.docs).map(row => row.url).sort(), routes.map(r => r.path).sort())
  for (const slug of Object.keys(legacy)) assert.ok(routes.some(r => r.slug === slug), 'Missing legacy page: ' + slug)
  const assets = new Set(localMedia(inventory))
  let bookmarks = 0
  for (const [i, route] of routes.entries()) {
    const page = inventory.pages[i]
    const html = await text(route.path)
    verifyNovemberScope(html)
    verifyNovemberScope(page.markdown)
    let headings = 0
    const canonicals = [], ids = []
    const document = parse(html)
    if (page.endpoint) {
      const { path, method } = page.endpoint
      const description = inventory.release.spec.paths[path][method].description
      const expected = withoutWhitespace(renderMarkdown(description ?? '').text)
      assert.ok(expected && withoutWhitespace(articleText(document)).includes(expected),
        'Missing rendered operation description: ' + route.path)
    }
    walk(document, (name, attr) => {
      if (name === 'link' && attr.rel === 'canonical') canonicals.push(new URL(attr.href).href)
      if (name === 'h1') headings++
      if (attr.id) ids.push(attr.id)
      if (name === 'img' || name === 'script') {
        if (attr.src?.startsWith('/')) assets.add(attr.src)
      }
      if (name === 'link' && attr.rel === 'stylesheet') assets.add(attr.href)
    })
    assert.deepEqual(canonicals, [route.url])
    assert.equal(headings, 1, 'Expected one h1 at ' + route.path + ', saw ' + headings)
    for (const key of new Set([...(legacy[route.slug] ?? []), ...page.toc.map(h => h.id), ...(page.aliases ?? [])])) {
      assert.equal(ids.filter(id => id === key).length, 1, 'Missing or duplicate: ' + route.path + '#' + key)
      bookmarks++
    }
    assert.ok(llms.includes('(' + route.markdownUrl + ')'))
    assert.equal(sha256(await text('/' + route.slug + '.md')), sha256(page.markdown), 'Markdown mismatch in ' + route.slug)
  }
  for (const path of assets) await request(path, 200, { method: 'HEAD' })
  for (const [from, to] of Object.entries(redirects(inventory))) {
    const result = await request(from, 308)
    assert.equal(result.headers.get('location'), to)
    await request(to, 200, { method: 'HEAD' })
  }
  await request('/definitely-not-a-page', 404, { method: 'HEAD' })
  if (inventory.release) {
    const json = await text('/openapi.json')
    verifyNovemberScope(json)
    assert.equal(sha256(json), inventory.release.digest)
    assert.equal(manifest.contract, inventory.release.digest)
    assert.deepEqual(JSON.parse(json), yaml(await text('/docs/swagger.yaml')))
  } else {
    await request('/openapi.json', 404, { method: 'HEAD' })
  }
  const list = await request('/mcp', 200, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) })
  const tools = (await list.json()).result.tools
  assert.deepEqual(tools.map(t => t.name).sort(), ['get_page', 'search_docs'])
  assert.ok(tools.every(t => t.annotations.readOnlyHint && !t.annotations.openWorldHint))
  const mcp = await request('/mcp', 200, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'get_page', arguments: { path: '/' } } }) })
  assert.ok((await mcp.json()).result.content[0].text.includes(inventory.pages[0].title))
  console.log(JSON.stringify({ space, pages: routes.length, bookmarks, assets: assets.size,
    oldPages: Object.keys(legacy).length, contract: manifest.contract, documents: manifest.documents }))
} finally {
  source?.close()
}
