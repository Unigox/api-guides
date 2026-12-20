import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { buildInventory, verificationSpaces } from '../scripts/inventory.mjs'
import { editorConfig } from '../scripts/editor.mjs'
import { articleImages } from '../scripts/article.mjs'
import { localMedia } from '../scripts/output.mjs'

test('editor demo is disposable; real editing requires reviewed PRs and never includes generated pages', async () => {
  for (const space of verificationSpaces()) {
    const inventory = await buildInventory(space)
    assert.equal(editorConfig(inventory, 'demo').backend.name, 'test-repo')
    assert.throws(() => editorConfig(inventory, 'other'), /Unknown/)
    const cfg = editorConfig(inventory, 'github')
    assert.equal(cfg.publish_mode, 'editorial_workflow')
    assert.equal(cfg.backend.repo, space === 'guide' ? 'Unigox/guide' : 'Unigox/api-guides')
    assert.equal(cfg.backend.base_url, 'https://' + space + '.unigox.com')
    const files = cfg.collections.flatMap(c => c.files)
    assert.ok(files.length > 10)
    const editable = inventory.pages.filter(p => files.some(f => f.file === 'site/content/' + space + '/' + p.slug + '.md'))
    assert.equal(editable.length, files.length)
    assert.deepEqual(new Set(editable.flatMap(p => [...articleImages(p.markdown)])),
      localMedia({ space, pages: editable }))
    assert.deepEqual(editorConfig(inventory, 'github'), cfg)
    assert.ok(!editorConfig(inventory, 'demo').collections[0].fields.some(field => field.widget === 'image'))
    for (const source of files) {
      const path = new URL('../../' + source.file, import.meta.url)
      const text = await readFile(path, 'utf8')
      assert.equal(text.split('\n')[0], '# ' + source.label)
    }
    assert.ok(files.every(entry => entry.file.startsWith('site/content/' + space + '/') &&
      !entry.file.includes('/api-reference/') && !entry.file.endsWith('/changelog.md')))
  }
})
