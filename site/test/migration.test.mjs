import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { buildInventory } from '../scripts/inventory.mjs'

for (const [space, pageCount] of [['developers', 39], ['guide', 22]]) {
  test(space + ' keeps the published pages and all legacy bookmarks', async () => {
    const { pages } = await buildInventory(space)
    const legacy = JSON.parse(await readFile(new URL('../content/' + space + '/anchors.json', import.meta.url)))
    assert.equal(Object.keys(legacy).length, pageCount)
    for (const [slug, ids] of Object.entries(legacy)) {
      const page = pages.find(page => page.slug === slug)
      assert.ok(page, slug)
      for (const id of ids) {
        assert.ok(page.html.includes('id="' + id + '"') || page.endpoints?.some(op => op.anchor === id) ||
          page.schemas?.some(schema => schema.id === id), slug + '#' + id)
      }
      assert.doesNotMatch(page.markdown, /files\.gitbook\.io|\{% |\*\*Not available yet/i)
    }
  })
}
