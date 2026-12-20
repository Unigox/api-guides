import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkRehype from 'remark-rehype'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import rehypeStringify from 'rehype-stringify'
import { visit } from 'unist-util-visit'
import GithubSlugger from 'github-slugger'

const safeMarkdown = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeSanitize, {
    ...defaultSchema, tagNames: [...defaultSchema.tagNames, 'figure', 'figcaption'],
  })
  .use(rehypeStringify)

function plain(node) {
  return node.value ?? node.children?.map(plain).join('') ?? ''
}

export function renderMarkdown(markdown, legacy = []) {
  const tree = safeMarkdown.runSync(safeMarkdown.parse(markdown))
  const slugger = new GithubSlugger()
  const toc = []
  const aliases = []
  const links = []
  visit(tree, 'element', node => {
    const { properties, tagName } = node
    if (/^h[2-6]$/.test(tagName)) {
      const title = plain(node).trim()
      const slug = slugger.slug(title).replace(/-+/g, '-')
      const normalized = title.toLowerCase().replaceAll('&', ' and ').replace(/['’]/g, '').replace(/[^\p{L}\d_.]+/gu, '-').replace(/^-|-$/g, '')
      const id = [slug, normalized, 'id-' + normalized].find(key => legacy.includes(key)) ?? slug
      if (!id || aliases.includes(id) || toc.some(item => item.id === id)) throw new Error('Empty or repeated heading: ' + title)
      properties.id = id
      if (legacy.includes('tab-' + id)) {
        if (toc.some(item => item.id === 'tab-' + id)) throw new Error('Duplicate tab: ' + title)
        aliases.push('tab-' + id)
        node.children.unshift({ type: 'element', tagName: 'span', properties: { id: 'tab-' + id }, children: [] })
      }
      toc.push({ id, title, depth: Number(tagName.slice(1)) })
    }
    if (tagName === 'img') {
      if (!/^\/media\/[a-zA-Z0-9_-]+\.(png|jpe?g|gif|webp)$/i.test(properties.src)) throw new Error('Unmanaged image in article')
      properties.loading = 'lazy'
      properties.decoding = 'async'
      links.push(properties.src)
    }
    if (tagName === 'a' && properties.href) {
      properties.href = properties.href.replace(/^(\/[^?#]+)\.md(?=#|$)/, '$1')
      links.push(properties.href)
    }
  })
  return { html: safeMarkdown.stringify(tree), toc, links, aliases, text: plain(tree) }
}
