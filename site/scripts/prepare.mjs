import { copyFile, mkdir, writeFile, mkdtemp } from 'node:fs/promises'
import { installTrees } from './install-trees.mjs'
import { join, dirname } from 'node:path'
import { buildInventory, verificationSpaces } from './inventory.mjs'
import { artifacts, base, localMedia, redirects, verifyLinks } from './output.mjs'
import { sha256 } from './contract.mjs'
import { operationPayload } from './payload.mjs'

const space = process.env.DOCS_SPACE
const inventories = await Promise.all(verificationSpaces(space).map(buildInventory))
const inventory = inventories.find(item => item.space === space)
if (!inventory) throw new Error('Set DOCS_SPACE to developers or guide')
await verifyLinks(inventories)
const { pages, release } = inventory
const { files, routes } = await artifacts(inventory)
const temp = await mkdtemp('.site-build-')
async function save(name, value) {
  const path = join(temp, name)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, value, { flag: 'wx' })
}

for (const [file, contents] of files) {
  if (typeof contents !== 'string') throw new Error('Missing output: ' + file)
  await save('public/' + file, contents)
}
for (const asset of ['logo.svg', 'favicon.ico']) {
  await copyFile('assets/' + asset, join(temp, 'public', asset))
}
await mkdir(join(temp, 'public/media'))
for (const src of localMedia(inventory)) {
  await copyFile('content/' + space + src, join(temp, 'public', src))
}

const root = {
  space, origin: base(space), redirects: redirects(inventory),
  title: space === 'guide' ? 'Unigox Guide' : 'Unigox Developers',
  contract: release?.digest ?? null, documents: sha256(files.get('llms-full.txt')),
  routes: routes.map((route, i) => ({ ...route, group: pages[i].group, detail: !!pages[i].endpoint })),
}
await save('public/docs-manifest.json', JSON.stringify(root))
await save('generated/docs.json', JSON.stringify(root))
for (const page of pages) {
  if (page.endpoint) page.payload = operationPayload(release.spec, page.endpoint)
  await save('generated/pages/' + page.slug + '.json', JSON.stringify(page))
}

if (process.env.DOCS_EDITOR) {
  const { buildEditor } = await import('./editor.mjs')
  await buildEditor(inventory, join(temp, 'public/admin'), process.env.DOCS_EDITOR)
}
await installTrees(temp)
console.log(space, routes.length, 'pages, content digest', root.documents)
