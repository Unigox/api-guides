import { readFile } from 'node:fs/promises'
import { releasedContract, operationIndex } from './contract.mjs'
import { checkExamples } from './examples.mjs'
import { verifyPayloads } from './payloads.mjs'
import { renderMarkdown } from './markdown.mjs'
import { referenceFor } from './reference.mjs'

const read = (root, file) => readFile(new URL(file, root), 'utf8')

function requireSpace(space) {
  if (space !== 'guide' && space !== 'developers') throw new Error('Set DOCS_SPACE to developers or guide')
}

// Guide checks out this renderer with its own articles. The developer build stands alone.
export function verificationSpaces(space = process.env.DOCS_SPACE ?? (process.env.CI ? undefined : 'developers')) {
  requireSpace(space)
  return space === 'guide' ? ['guide', 'developers'] : ['developers']
}

export async function buildInventory(space) {
  requireSpace(space)
  const root = new URL('../content/' + space + '/', import.meta.url)
  const navigation = JSON.parse(await read(root, 'navigation.json'))
  const legacy = JSON.parse(await read(root, 'anchors.json'))
  const release = space === 'developers' ? await releasedContract() : null
  if (release) verifyPayloads(release.spec)
  const include = release ? referenceFor(release.spec, navigation, release.releasedPaths) : () => []
  const pages = []
  for (const article of navigation) {
    const { slug } = article
    if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(slug)) throw new Error('Invalid slug: ' + slug)
    const markdown = await read(root, slug + '.md')
    const heading = markdown.match(/^# ([^\n]+)\n/)
    if (!heading || /\{% |files\.gitbook\.io|\*\*Not available yet|^#{1,6}\s+Unreleased\b/im.test(markdown)) {
      throw new Error('Missing title, GitBook markup or unreleased material: ' + slug)
    }
    const title = heading[1].trim()
    const content = renderMarkdown(markdown.slice(heading[0].length), legacy[slug])
    const page = { ...article, ...content, title, markdown }
    pages.push(page, ...include(page))
  }
  if (new Set(pages.map(page => page.slug)).size !== pages.length) throw new Error('Duplicate public URL')
  const operations = release ? operationIndex(release.spec) : []
  for (const page of pages) checkExamples(page.slug, page.markdown, operations)
  return { pages, space, release }
}
