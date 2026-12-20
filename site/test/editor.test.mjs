import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { buildInventory } from '../scripts/inventory.mjs'
import { editorConfig } from '../scripts/editor.mjs'

test('editor demo is disposable; real editing requires reviewed PRs and never includes generated pages', async () => {
  for (const space of ['guide', 'developers']) {
    const inventory = await buildInventory(space)
    assert.equal(editorConfig(inventory, 'demo').backend.name, 'test-repo')
    assert.throws(() => editorConfig(inventory, 'other'), /Unknown/)
    const cfg = editorConfig(inventory, 'github')
    assert.equal(cfg.publish_mode, 'editorial_workflow')
    assert.equal(cfg.backend.repo, 'Unigox/api-guides')
    assert.equal(cfg.backend.base_url, 'https://' + space + '.unigox.com')
    const files = cfg.collections.flatMap(c => c.files)
    assert.ok(files.length > 10)
    for (const source of files) {
      const path = new URL('../../' + source.file, import.meta.url)
      const text = await readFile(path, 'utf8')
      assert.equal(text.split('\n')[0], '# ' + source.label)
    }
    assert.ok(files.every(entry => entry.file.startsWith('site/content/' + space + '/') &&
      !entry.file.includes('/api-reference/') && !entry.file.endsWith('/changelog.md')))
  }
})
