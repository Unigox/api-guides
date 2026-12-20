import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startReviewedEditor } from '../scripts/reviewed-editor.mjs'
import { editorConfig } from '../scripts/editor.mjs'

const page = { slug: 'user-guides/safety', title: 'Safety' }
const config = () => editorConfig({ space: 'guide', pages: [page] }, 'github')

function editor() {
  const calls = []
  class GitHub {
    persistEntry(entry, options) { calls.push([entry, options]) }
    persistMedia() { throw new Error('Unexpected public upload') }
    deleteFiles() { throw new Error('Unexpected public deletion') }
    publishUnpublishedEntry() { throw new Error('Unexpected merge') }
  }
  let backend, preSave
  startReviewedEditor({
    getBackend(name) { assert.equal(name, 'github'); return { BackendClass: GitHub } },
    registerBackend(name, type) { backend = new type() },
    registerPreviewStyle(css, options) { assert.equal(options.raw, true); assert.match(css, /max-width: 100%/) },
    registerEventListener({ name, handler }) { assert.equal(name, 'preSave'); preSave = handler },
    init({ config }) {
      assert.notEqual(config.backend.name, 'github')
      assert.equal(config.backend.repo, 'Unigox/api-guides')
      assert.equal(config.collections[0].format, 'yaml-frontmatter')
      assert.equal(config.collections[0].publish, false)
      assert.equal(config.collections[0].files[0].fields.some(field => field.widget === 'image'), true)
    },
  }, config(), ['/media/base.png'])
  return { calls, backend, save(data) {
    // The CMS uses an Immutable Map; use its Map-compatible data API.
    const fields = new Map(Object.entries(data))
    fields.delete = key => { Map.prototype.delete.call(fields, key); return fields }
    return Object.fromEntries(preSave({ entry: new Map([['data', fields]]) }))
  } }
}

test('standalone uploads, deletion, direct saves and merging never reach the provider', async () => {
  const { backend, calls } = editor()
  await assert.rejects(backend.persistMedia(), /article/i)
  await assert.rejects(backend.deleteFiles(), /review/i)
  await assert.rejects(backend.publishUnpublishedEntry(), /review/i)
  const entry = { dataFiles: [{ path: 'site/content/guide/user-guides/safety.md', raw: '# Safety' }], assets: [] }
  await assert.rejects(backend.persistEntry(entry, { useWorkflow: false }), /review/i)
  const options = { useWorkflow: true }
  await backend.persistEntry(entry, options)
  assert.deepEqual(calls, [[entry, options]])
})

test('the editor keeps Markdown and existing figures intact; one described upload becomes Markdown, not front matter', () => {
  const { save } = editor()
  const original = '# Safety\n\n<figure><img src="/media/original.png"></figure>\n'
  assert.deepEqual(save({ body: original }), { body: original })
  const data = { body: original, picture: '/media/help.png', description: 'Setup page' }
  const rendered = original + '\n![Setup page](/media/help.png)\n'
  assert.deepEqual(save(data), { body: rendered })
  assert.deepEqual(save({ body: rendered }), { body: rendered })
  assert.throws(() => save({ ...data, description: '' }), /description/i)
  assert.throws(() => save({ ...data, picture: 'https://external.invalid/p.png' }), /image/i)
  assert.throws(() => save({ ...data, picture: '/media/file.svg' }), /image/i)
  assert.throws(() => save({ ...data, description: '](anything)' }), /description/i)
})

test('unselected attachments or assets outside this article collection do not reach the draft', async () => {
  const { backend, calls } = editor()
  const file = { path: 'site/content/guide/user-guides/safety.md', raw: '# Safety\n\n![A](/media/a.png)' }
  const opts = { useWorkflow: true }
  const submit = path => backend.persistEntry({ dataFiles: [file], assets: [{ path }] }, opts)
  await assert.rejects(submit('site/content/guide/media/other.png'), /attachment/)
  await assert.rejects(submit('site/content/developers/media/a.png'), /attachment/)
  await assert.rejects(submit('site/content/guide/media/a.svg'), /attachment/)
  const updates = { ...file, raw: file.raw + '\n![Old draft image](/media/old.png)' }
  const assets = [{ path: 'site/content/guide/media/a.png' }]
  await assert.rejects(backend.persistEntry({ dataFiles: [updates], assets }, opts), /missing image/)
  await assert.rejects(backend.persistEntry({ dataFiles: [{ ...file, path: 'changelog.md' }], assets }, opts), /review/)
  file.raw += '\n<figure><img src="/media/base.png"></figure>'
  assert.equal(calls.length, 0)
  await submit('site/content/guide/media/a.png')
  assert.equal(calls.length, 1)
  await assert.rejects(submit('site/content/guide/media/base.png'), /attachment/)
})

test('a reopened article can edit prose and add a second draft image without dropping either file', async () => {
  const { backend, calls, save } = editor()
  const options = { useWorkflow: true }
  const draft = (raw, ...names) => ({
    dataFiles: [{ path: 'site/content/guide/user-guides/safety.md', raw }],
    assets: names.map(name => ({ path: 'site/content/guide/media/' + name })),
  })
  const first = save({ body: '# Safety', picture: '/media/a.png', description: 'First' })
  await backend.persistEntry(draft(first.body, 'a.png'), options)
  // Decap rehydrates the branch diff as draft media when the entry is reopened.
  const second = save({ ...first, picture: '/media/b.png', description: 'Second' })
  await backend.persistEntry(draft(second.body, 'a.png', 'b.png'), options)
  const edited = save({ body: second.body.replace('Safety', 'Account safety') })
  const current = draft(edited.body, 'a.png', 'b.png')
  await backend.persistEntry(current, options)
  assert.equal(calls.length, 3)
  assert.deepEqual(calls.at(-1), [current, options])
  // A referenced path alone is not proof of an attachment.
  await assert.rejects(backend.persistEntry(draft(edited.body, 'b.png'), options), /missing image/)
  assert.equal(calls.length, 3)
})

test('media paths in prose, example code and external links are not attachments', async () => {
  const { backend, calls } = editor()
  const path = 'site/content/guide/user-guides/safety.md'
  const raw = [
    '# Instructions', 'POST /media/upload', '[another site](https://example.org/media/render.png)',
    'Use /media/base.png.', '[link](/guide/media/download.png)',
    '```md', '![Sample](/media/sample.png)', '```',
    '~~~html', '<img src="/media/other-example.png">', '~~~',
    '![Original](/media/base.png)',
  ].join('\n')
  await backend.persistEntry({ dataFiles: [{ path, raw }], assets: [] }, { useWorkflow: true })
  assert.equal(calls.length, 1)
})
