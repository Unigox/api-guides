import { createServer } from 'node:http'
import { once } from 'node:events'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import sirv from 'sirv'
import { documentationTools } from './mcp.mjs'

const maxBody = 32 * 1024
async function handleMcp(req, res, origin, tools) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.writeHead(405, { Allow: 'POST' }).end()
  if (req.headers.origin && req.headers.origin !== origin) return res.writeHead(403).end()
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return res.writeHead(415).end()
  let size = 0
  const parts = []
  function rejectSize() {
    // Consume a short, bounded tail for clients already finishing an upload.
    // A disconnected client must not throw from a later stream error.
    if (res.destroyed || res.writableEnded) return
    const timer = setTimeout(finish, 200)
    function finish() {
      clearTimeout(timer)
      if (!res.destroyed && !res.writableEnded) res.writeHead(413, { Connection: 'close' }).end()
    }
    if (req.readableEnded || req.destroyed) return finish()
    req.once('close', finish)
    req.once('end', finish)
    req.resume()
  }
  if (Number(req.headers['content-length']) > maxBody) return rejectSize()
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > maxBody) return rejectSize()
    parts.push(chunk)
  }
  const headers = { 'content-type': 'application/json', accept: req.headers.accept ?? '' }
  if (req.headers['mcp-protocol-version']) headers['mcp-protocol-version'] = req.headers['mcp-protocol-version']
  const result = await tools(new Request(origin + '/mcp', { method: 'POST', headers, body: Buffer.concat(parts) }))
  res.writeHead(result.status, { 'Content-Type': result.type ?? 'application/json' }).end(result.body)
}

export async function serve(root, { port, preview = true }) {
  const manifest = JSON.parse(await readFile(join(root, 'docs-manifest.json'), 'utf8'))
  if (!['guide', 'developers'].includes(manifest.space) ||
      manifest.origin !== 'https://' + manifest.space + '.unigox.com' || !manifest.redirects ||
      Object.values(manifest.redirects).some(path => !/^\/[a-z\d/-]*$/.test(path) || path.includes('//'))) {
    throw new Error('Invalid public documentation manifest')
  }
  const documents = await Promise.all(manifest.routes.map(async route => {
    if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(route.slug)) throw new Error('Bad route')
    return { ...route, markdown: await readFile(join(root, route.slug + '.md'), 'utf8') }
  }))
  const tools = documentationTools(manifest, documents)
  const missing = await readFile(join(root, '404.html'))
  const files = sirv(root, { extensions: ['html'], etag: true, maxAge: 0 })
  function respond(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('X-Frame-Options', 'DENY')
    if (preview) res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    if (!req.url?.startsWith('/') || /^\/[\\/]/.test(req.url)) return res.writeHead(400).end()
    const url = URL.parse(req.url, manifest.origin)
    if (!url || url.origin !== manifest.origin) return res.writeHead(400).end()
    const { pathname, search } = url
    if (pathname === '/mcp' || pathname === '/~gitbook/mcp') {
      return handleMcp(req, res, manifest.origin, tools)
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    if (Object.hasOwn(manifest.redirects, pathname)) {
      return res.writeHead(308, { Location: manifest.redirects[pathname] + search }).end()
    }
    if (pathname.endsWith('.md')) res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
    if (manifest.space === 'developers' && ['/openapi.json', '/docs/swagger.yaml'].includes(pathname)) {
      res.setHeader('Access-Control-Allow-Origin', '*')
    }
    files(req, res, () => res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(missing))
  }
  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    req.on('error', () => res.destroy())
    res.on('error', () => res.destroy())
    function fail(error) {
      if (res.destroyed || res.writableEnded) return
      // Do not log request content, headers, query strings or SDK messages.
      const badRequest = error instanceof URIError || error?.code === 'ERR_INVALID_URL'
      if (!badRequest) {
        const category = error instanceof TypeError ? 'type' : error instanceof SyntaxError ? 'syntax' : 'handler'
        console.error('Documentation request failed', { site: manifest.space, category })
      }
      try {
        if (!res.headersSent) res.writeHead(badRequest ? 400 : 500)
        res.end()
      } catch {
        // The socket may have closed while we were sending the error response.
        res.destroy()
      }
    }
    try { Promise.resolve(respond(req, res)).catch(fail) } catch (error) { fail(error) }
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  return server
}
