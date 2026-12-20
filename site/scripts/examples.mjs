import { unified } from 'unified'
import remarkParse from 'remark-parse'
import { visit } from 'unist-util-visit'

const parser = unified().use(remarkParse)
const credential = /-----BEGIN [\w ]*PRIVATE KEY-----|(?:x-api-key|authorization|client_secret|api[_-]?key)\b["']?\s*[:=]\s*["']?(?:bearer\s+)?[\w.+/=-]{16,}|\b(?:ghp_|github_pat_|sk_live_)\w{16,}/i
export function checkExamples(slug, markdown, operations, digest) {
  if (credential.test(markdown)) throw new Error('Potential credential in ' + slug)
  visit(parser.parse(markdown), 'code', node => {
    if (node.lang?.toLowerCase() !== 'json') return
    try { JSON.parse(node.value) } catch {
      throw new Error('Invalid JSON in ' + slug + ':' + node.position.start.line)
    }
  })
  // This dated, explicitly superseded release records the old routes that were replaced.
  const active = (slug === 'changelog' ? markdown.replace(/^## 2026-09-09\n[\s\S]*?(?=^## 2026-09-08$)/m, '') : markdown)
    .replaceAll('\\_', '_')
  for (const [,method,path] of active.matchAll(/\b(GET|HEAD|PUT|POST|DELETE|PATCH) (?:https:\/\/api\.unigox\.com)?(\/api\/v1\/[\w/{}-]+|\/health\b)/g)) {
    const target = path.split('/')
    const known = operations.some(op => {
      const expected = op.path.split('/')
      return op.method === method && expected.length === target.length &&
        expected.every((part,i) => part === target[i] || (/^\{[^}]+\}$/.test(part) && target[i]))
    })
    // The pinned November contract quotes this path verbatim inside an error response.
    // Do not generate an operation for it or permit the exception in any new artifact.
    if (!known && slug === 'api-reference/operations/confirmfiatreceived' &&
        digest === 'b82c634751bf1f61b9d57ae999567917fc004d92fa2f01bc5254a7da2cc61d6a' &&
        method === 'POST' && path === '/api/v1/partner/orders/{order_id}/settlement-consent') continue
    if (!known) throw new Error('Reference to unpublished method in ' + slug + ': ' + method + ' ' + path)
  }
}
