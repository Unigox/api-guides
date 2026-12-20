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
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBody) return res.writeHead(413).end()
    parts.push(chunk)
  }
  const headers = { 'content-type': 'application/json', accept: req.headers.accept ?? '' }
  if (req.headers['mcp-protocol-version']) headers['mcp-protocol-version'] = req.headers['mcp-protocol-version']
  const result = await tools(new Request(origin + '/mcp', { method: 'POST', headers, body: Buffer.concat(parts) }))
  res.writeHead(result.status, { 'Content-Type': result.type ?? 'application/json' }).end(result.body)
}

export async function serve(root, { port, preview = true }) {
  const manifest = JSON.parse(await readFile(join(root, 'docs-manifest.json'), 'utf8'))
  const documents = await Promise.all(manifest.routes.map(async route => {
    if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(route.slug)) throw new Error('Bad route')
    return { ...route, markdown: await readFile(join(root, route.slug + '.md'), 'utf8') }
  }))
  const tools = documentationTools(manifest, documents)
  const missing = await readFile(join(root, '404.html'))
  const files = sirv(root, { extensions: ['html'], etag: true, maxAge: 0 })
  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('X-Frame-Options', 'DENY')
    if (preview) res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    if (!req.url?.startsWith('/') || /^\/[\\/]/.test(req.url)) return res.writeHead(400).end()
    const { pathname, search } = new URL(req.url, manifest.origin)
    if (pathname === '/mcp' || pathname === '/~gitbook/mcp') {
      return handleMcp(req, res, manifest.origin, tools).catch(() => {
        if (!res.headersSent) res.writeHead(400)
        res.end()
      })
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    if (Object.hasOwn(manifest.redirects, pathname)) {
      return res.writeHead(308, { Location: manifest.redirects[pathname] + search }).end()
    }
    if (pathname.endsWith('.md')) res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
    files(req, res, () => res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(missing))
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  return server
}
