import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { installTrees } from '../scripts/install-trees.mjs'

test('a failed last move restores both prior build outputs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'site-test-'))
  const temp = await mkdtemp(join(root, '.site-build-'))
  for (const [scope, space] of [[root, 'guide'], [temp, 'developers']]) {
    const content = JSON.stringify({ space, documents: '1'.repeat(64), routes: [] })
    for (const [dir, file] of [['generated','docs.json'], ['public','docs-manifest.json']]) {
      await mkdir(join(scope, dir))
      await writeFile(join(scope, dir, file), content)
    }
  }
  await assert.rejects(installTrees(temp, root, (from, to) => {
    if (from === join(temp, 'generated')) throw new Error('move failed')
    return rename(from, to)
  }), /move failed/)
  for (const marker of ['public/docs-manifest.json', 'generated/docs.json']) {
    assert.equal(JSON.parse(await readFile(join(root, marker))).space, 'guide')
  }
  await installTrees(temp, root)
  assert.equal(JSON.parse(await readFile(join(root, 'generated/docs.json'))).space, 'developers')
})
