import { inspectOptionalFile, managedMedia } from './files.mjs'
import { initSimpleSearch } from 'fumadocs-core/search/server'
import { stringify } from 'yaml'

export const base = space => 'https://' + space + '.unigox.com'

export function redirects({ space, pages }) {
  const aliases = { ['/' + pages[0].slug]: '/' }
  if (space === 'developers') {
    aliases['/tutorials'] = '/tutorials/first-successful-off-ramp'
    aliases['/authentication'] = '/basics/authentication'
  } else {
    aliases['/integration-guide/introduction'] = '/integration-guide/partner-integration-instructions'
    aliases['/user-guides/zk-tls-supported-banks-and-wallets'] = '/user-guides/payment-verification'
  }
  return aliases
}

export function routesFor({ space, pages }) {
  return pages.map(({ slug, title }, i) => {
    const path = i === 0 ? '/' : '/' + slug
    return { slug, title, path, url: base(space) + path, markdownUrl: base(space) + '/' + slug + '.md' }
  })
}

export function localMedia({ space, pages }) {
  const paths = new Set()
  for (const { slug, links } of pages) {
    for (const link of links) {
      const { pathname, origin } = new URL(link, base(space) + '/' + slug)
      if (origin === base(space) && pathname.startsWith('/media/')) {
        if (!managedMedia(pathname)) throw new Error('Invalid media: ' + link)
        paths.add(pathname)
      }
    }
  }
  return paths
}

export async function verifyLinks(spaces) {
  const targets = new Map()
  for (const inventory of spaces) {
    const { pages, space, release } = inventory
    for (const path of localMedia(inventory)) {
      const file = new URL('../content/' + space + path, import.meta.url)
      const stats = await inspectOptionalFile(file)
      if (!stats?.isFile()) throw new Error('Missing local media: ' + path)
      targets.set(base(space) + path, {})
    }
    routesFor(inventory).forEach(({ url, markdownUrl }, i) => {
      targets.set(url, pages[i])
      targets.set(markdownUrl, pages[i])
    })
    targets.set(base(space) + '/index.md', pages[0])
    if (release) targets.set(base(space) + '/authentication.md', pages.find(p => p.slug === 'basics/authentication'))
    if (release) targets.set(base(space) + '/openapi.json', {})
    for (const [from, to] of Object.entries(redirects(inventory))) {
      const target = targets.get(base(space) + to)
      if (!target || targets.has(base(space) + from)) throw new Error('Bad alias: ' + from)
      targets.set(base(space) + from, target)
    }
  }
  for (const inventory of spaces) {
    const { pages, space } = inventory
    for (const { slug, links } of pages) {
      for (const link of links) {
        const url = new URL(link, base(space) + '/' + slug)
        if (!spaces.some(s => url.origin === base(s.space))) {
          if (url.origin === base('guide') && (url.pathname !== '/' || url.hash)) {
            throw new Error('Include the Guide inventory to verify ' + link + ' in ' + slug)
          }
          continue
        }
        const target = targets.get(url.origin + url.pathname)
        const id = decodeURIComponent(url.hash.slice(1))
        if (!target) throw new Error('Broken link in ' + slug + ': ' + link)
        if (id && !target.toc?.some(item => item.id === id) && !target.aliases?.includes(id)) {
          throw new Error('Broken bookmark in ' + slug + ': ' + link)
        }
      }
    }
  }
}

export async function artifacts(inventory) {
  const { space, pages, release } = inventory
  const files = new Map()
  const origin = base(space)
  const title = space === 'developers' ? 'Unigox API documentation' : 'Unigox guide'
  const routes = routesFor(inventory)
  const groups = new Map()
  const intro = '# ' + title + '\n\n[Read-only MCP](' + origin + '/mcp)\n\n'
  const list = route => '- [' + route.title.replace(/[\\()[\]]/g, '\\$&') + '](' + route.markdownUrl + ')'
  const indexes = []
  for (const [i, route] of routes.entries()) {
    const { markdown, text, group, endpoint } = pages[i]
    files.set(route.slug + '.md', markdown)
    indexes.push({ url: route.path, title: route.title, content: text,
      breadcrumbs: endpoint ? ['API Reference'] : group ? [group] : [] })
    const segments = route.slug.split('/')
    while (segments.length > 1) {
      segments.pop()
      const key = segments.join('/')
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(list(route))
    }
  }
  files.set('index.md', pages[0].markdown)
  if (release) {
    files.set('openapi.json', release.json)
    files.set('docs/swagger.yaml', stringify(release.spec))
    files.set('authentication.md', files.get('basics/authentication.md'))
  }
  for (const [group, entries] of groups) files.set(group + '/llms.txt', intro + entries.join('\n') + '\n')
  files.set('llms.txt', intro + (release ? '[OpenAPI](' + origin + '/openapi.json)\n\n' : '') + routes.map(list).join('\n') + '\n')
  files.set('llms-full.txt', intro + pages.map(p => p.markdown).join('\n\n---\n\n'))
  files.set('search.json', JSON.stringify(await initSimpleSearch({ indexes }).export()))
  files.set('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    routes.map(({ url }) => '  <url><loc>' + url + '</loc></url>').join('\n') + '\n</urlset>\n')
  files.set('sitemap-pages.xml', files.get('sitemap.xml'))
  files.set('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n')
  return { files, routes }
}
