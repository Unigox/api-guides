import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { buildInventory, verificationSpaces } from '../scripts/inventory.mjs'
import { referenceFor } from '../scripts/reference.mjs'
import { renderMarkdown } from '../scripts/markdown.mjs'

test('a newly released category links from the reference index without making drafts visible', () => {
  const index = { slug: 'api-reference/api-reference' }
  const operation = { tags: ['Reports'], operationId: 'readReport', summary: 'Read report' }
  const page = { ...renderMarkdown(''), ...index }
  const paths = { '/reports': { get: operation } }
  const details = referenceFor({ paths }, [index], paths)(page)
  assert.equal(details[0].slug, 'api-reference/operations/readreport')
  assert.ok(page.links.includes('/' + details[0].slug))
  assert.throws(() => referenceFor({ paths }, [index]))
  const internal = { '/reports': { get: { ...operation, tags: ['Internal'] } } }
  assert.throws(() => referenceFor({ paths: internal }, [index], internal))
  assert.throws(() => referenceFor({ paths: { '/reports': { get: { ...operation, tags: [] } } } }, [index]))
})

test('only the Guide checkout requires product articles and checks both sites', () => {
  assert.deepEqual(verificationSpaces('developers'), ['developers'])
  assert.deepEqual(verificationSpaces('guide'), ['guide', 'developers'])
  assert.throws(() => verificationSpaces('other'), /DOCS_SPACE/)
})

for (const space of verificationSpaces()) {
  const pageCount = space === 'developers' ? 39 : 22
  test(space + ' keeps the published pages and all legacy bookmarks', async () => {
    const { pages } = await buildInventory(space)
    const legacy = JSON.parse(await readFile(new URL('../content/' + space + '/anchors.json', import.meta.url)))
    assert.equal(Object.keys(legacy).length, pageCount)
    for (const [slug, ids] of Object.entries(legacy)) {
      const page = pages.find(page => page.slug === slug)
      assert.ok(page, slug)
      const actual = [...page.toc.map(item => item.id), ...page.aliases]
      assert.equal(new Set(actual).size, actual.length)
      for (const id of ids) assert.ok(actual.includes(id), slug + '#' + id)
      assert.doesNotMatch(page.markdown, /files\.gitbook\.io|\{% |\*\*Not available yet/i)
    }
  })
}

test('a generated schema cannot steal a prose bookmark', () => {
  const add = referenceFor({ paths: {}, components: { schemas: { Order: {} } } }, [])
  assert.throws(() => add({ ...renderMarkdown('## Order'), models: true }), /Duplicate/)
})

test('the per-operation Markdown honors overrides and new methods appear automatically', () => {
  const parameter = { in: 'path', name: 'id' }
  const spec = { paths: { '/test/{id}': {
    parameters: [{ ...parameter, description: 'discarded' }],
    get: { tags: ['Test'], operationId: 'getTest', parameters: [{ ...parameter, description: 'specific' }] },
    post: { tags: ['Test'], operationId: 'createTest' },
  } } }
  const group = { slug: 'testing', tags: ['Test'] }
  const details = referenceFor(spec, [group])({ ...renderMarkdown(''), ...group })
  assert.deepEqual(details.map(d => d.slug), ['api-reference/operations/gettest', 'api-reference/operations/createtest'])
  const [detail] = details
  assert.match(detail.markdown, /specific/)
  assert.doesNotMatch(detail.markdown, /discarded/)
  assert.equal(detail.slug, 'api-reference/operations/gettest')
})

test('rendering cannot execute embedded code or introduce remote images in srcset', () => {
  const { html } = renderMarkdown('<script>alert(1)</script>\n\n<img src="/media/example.png" srcset="https://invalid.test/x 2x">')
  assert.match(html, /<img[^>]*src="\/media\/example\.png"/)
  assert.doesNotMatch(html, /<script|srcset|onerror|javascript:|https?:/i)
  assert.throws(() => renderMarkdown('![unmanaged](/media/%2e%2e/unmanaged.png)'), /Unmanaged/)
  assert.throws(() => renderMarkdown('## One\n\n## Tab One', ['one','tab-one']), /repeated heading/)
})
