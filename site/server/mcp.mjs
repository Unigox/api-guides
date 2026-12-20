import { McpServer, WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server'
import { z } from 'zod'

const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const text = (value, isError = false) => ({ content: [{ type: 'text', text: value }], isError })

// All material is read from the immutable, public release at startup.
// There is no file lookup, HTTP client, partner key, or user session in a tool.
export function documentationTools(manifest, documents) {
  const searchable = documents.map(doc => ({
    ...doc, haystack: (doc.title + '\n' + doc.markdown).toLowerCase(),
  }))
  return async request => {
    const mcp = new McpServer({ name: 'unigox-' + manifest.space, version: '1.0.0' })
    mcp.registerTool('search_docs', {
      description: 'Find published ' + manifest.title + ' pages. Returns links and matching snippets.',
      annotations, inputSchema: z.object({ query: z.string().trim().min(1).max(160) }).strict(),
    }, ({ query }) => {
      const terms = query.toLowerCase().split(/\s+/).slice(0, 10)
      const ranked = searchable.filter(doc => terms.every(term => doc.haystack.includes(term)))
        .map(doc => ({ doc, score: terms.filter(term => doc.title.toLowerCase().includes(term)).length }))
        .sort((a, b) => b.score - a.score).slice(0, 8)
      return text(ranked.map(({ doc }) => {
        const match = new RegExp(terms[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu').exec(doc.markdown)
        const start = Math.max(0, (match?.index ?? 0) - 80)
        return doc.title + '\n' + doc.url + '\n' + doc.markdown.slice(start, start + 320)
      }).join('\n\n') || 'No published pages found.')
    })
    mcp.registerTool('get_page', {
      description: 'Read published Markdown by page path or returned URL. Pass offset for the next chunk.',
      annotations, inputSchema: z.object({
        path: z.string().min(1).max(512), offset: z.number().int().min(0).max(2000000).default(0),
      }).strict(),
    }, ({ path, offset }) => {
      const doc = documents.find(entry => [entry.path, entry.url, '/' + entry.slug + '.md', entry.markdownUrl].includes(path))
      if (!doc) return text('Unknown published page.', true)
      if (offset >= doc.markdown.length) return text('Offset past end of page.', true)
      const end = offset + 24000
      return text(doc.markdown.slice(offset, end) + (doc.markdown.length > end ? '\n\nNext offset: ' + end : ''))
    })
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    try {
      await mcp.connect(transport)
      const response = await transport.handleRequest(request)
      return { status: response.status, type: response.headers.get('content-type'), body: await response.text() }
    } finally {
      await mcp.close()
    }
  }
}
