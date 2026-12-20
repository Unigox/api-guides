import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { RootProvider } from 'fumadocs-ui/provider/next'
import { DocsLayout } from 'fumadocs-ui/layouts/docs'
import type * as PageTree from 'fumadocs-core/page-tree'
import data from '../generated/docs.json'
import './styles.css'

export const metadata: Metadata = {
  title: { template: '%s | ' + data.title, default: data.title },
  metadataBase: new URL(data.origin),
  icons: { icon: '/favicon.ico' },
}

function navigation(): PageTree.Root {
  const tree: PageTree.Root = { name: data.title, children: [] }
  const groups = new Map<string, PageTree.Folder>()
  const categories = new Map<string, PageTree.Folder>()
  const parentSlugs = new Set(data.routes.filter(p => p.detail).map(p => p.group))
  for (const route of data.routes) {
    const { slug, title: name, path: url, group, detail } = route
    const page: PageTree.Item = { type: 'page', name, url }
    if (detail) {
      const parent = categories.get(group!)
      if (!parent) throw new Error('Missing API category for ' + slug)
      parent.children.push(page)
      continue
    }
    if (group && !groups.has(group)) {
      const folder: PageTree.Folder = { type: 'folder', name: group, children: [], defaultOpen: true }
      tree.children.push(folder)
      groups.set(group, folder)
    }
    const items = (group ? groups.get(group)! : tree).children
    if (parentSlugs.has(slug)) {
      const folder: PageTree.Folder = { type: 'folder', name, index: page, children: [] }
      categories.set(slug, folder)
      items.push(folder)
    } else {
      items.push(page)
    }
  }
  return tree
}

export default function Layout({ children }: { children: ReactNode }) {
  const dev = data.space === 'developers'
  const other = dev ? 'https://guide.unigox.com' : 'https://developers.unigox.com'
  return <html lang="en" suppressHydrationWarning>
    <body>
      <RootProvider theme={{ defaultTheme: 'light' }} search={{
        options: { type: 'static', api: '/search.json' },
        links: dev ? [['Authentication', '/basics/authentication'], ['Crypto payments', '/tutorials/crypto-payments']] :
          [['Buy crypto', '/user-guides/buy-crypto'], ['Sell crypto', '/user-guides/sell-crypto']],
      }}>
        <DocsLayout tree={navigation()} nav={{
          title: <span className="brand"><img src="/logo.svg" width={104} height={25} alt="Unigox" />
            <span>{dev ? 'Developers' : 'Guide'}</span></span>,
          url: '/',
        }} links={[
          { text: dev ? 'Product guide' : 'Developer docs', url: other, external: true },
          { text: 'Open Unigox', url: 'https://www.unigox.com', external: true },
        ]}>
          {children}
        </DocsLayout>
      </RootProvider>
    </body>
  </html>
}
