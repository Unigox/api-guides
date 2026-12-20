import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../server/site.mjs'

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'docs-fixture-'))
  const routes = [{ title: 'Welcome', slug: 'intro', path: '/', url: 'https://guide.unigox.com/' }]
  const manifest = { routes, space: 'guide', title: 'Test Guide', origin: 'https://guide.unigox.com',
    redirects: { '/intro': '/' } }
  await Promise.all(Object.entries({
    'docs-manifest.json': JSON.stringify(manifest), 'intro.md': '# Welcome\n\nPartner help', 'index.html': '<h1>Welcome</h1>',
    '404.html': 'No page', 'llms.txt': 'Welcome',
  }).map(([name, text]) => writeFile(join(dir, name), text)))
  const server = await serve(dir, { port: 0 })
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port
}

test('site serves static content, old bookmarks redirect once and unknown pages stay 404', async t => {
  const origin = await fixture(t)
  const redirect = await fetch(origin + '/intro?from=link', { redirect: 'manual' })
  assert.equal(redirect.status, 308)
  assert.equal(redirect.headers.get('location'), '/?from=link')
  assert.match(await (await fetch(origin)).text(), /<h1>Welcome/)
  assert.match((await fetch(origin + '/intro.md')).headers.get('content-type'), /text\/markdown/)
  assert.equal((await fetch(origin + '/does-not-exist')).status, 404)
  assert.equal((await fetch(origin + '/auth')).status, 404)
  assert.equal((await fetch(origin + '/llms.txt')).headers.get('x-robots-tag'), 'noindex, nofollow')
})

test('MCP lists only public documentation tools on both paths and can only read the published index', async t => {
  const origin = await fixture(t)
  async function rpc(method, params, path = '/mcp') {
    const reply = await fetch(origin + path, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    assert.equal(reply.status, 200)
    return (await reply.json()).result
  }
  for (const path of ['/mcp', '/~gitbook/mcp']) {
    const { tools } = await rpc('tools/list', {}, path)
    assert.deepEqual(tools.map(tool => tool.name).sort(), ['get_page', 'search_docs'])
    assert.ok(tools.every(tool => tool.annotations.readOnlyHint))
    const result = await rpc('tools/call', { name: 'search_docs', arguments: { query: 'partner help' } }, path)
    assert.match(result.content[0].text, /Welcome/)
  }
  const get = path => rpc('tools/call', { name: 'get_page', arguments: { path } })
  assert.match((await get('/')).content[0].text, /Partner help/)
  assert.ok((await get('/not-published')).isError)
  const pastEnd = await rpc('tools/call', { name: 'get_page', arguments: { path: '/', offset: 500 } })
  assert.ok(pastEnd.isError)
  assert.match(pastEnd.content[0].text, /Offset past end/)
  assert.equal((await fetch(origin + '/mcp')).status, 405)
  assert.equal((await fetch(origin + '/mcp', { method: 'POST', body: 'not JSON' })).status, 415)
  const tooLarge = await fetch(origin + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'a'.repeat(65000) }) })
  assert.equal(tooLarge.status, 413)
  const streamed = await fetch(origin + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: (async function* () {
      yield 'a'.repeat(16000)
      yield 'b'.repeat(18000)
    })(), duplex: 'half' })
  assert.equal(streamed.status, 413)
  assert.equal((await fetch(origin)).status, 200)
  assert.equal((await fetch(origin + '/mcp', { method: 'POST', headers: { origin: 'https://other.invalid' } })).status, 403)
})
