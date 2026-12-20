import { readFile } from 'node:fs/promises'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import { DocsPage, DocsTitle, DocsBody } from 'fumadocs-ui/layouts/docs/page'
import type { OpenAPIPageProps_Spec } from 'fumadocs-openapi/ui'
import { Operation } from '../operation'
import data from '../../generated/docs.json'
import type { Metadata } from 'next'
import { ArrowUpRight, FileText, Download } from 'lucide-react'

interface Page {
  slug: string
  title: string
  text: string
  html: string
  toc: { title: string; id: string; depth: number }[]
  endpoints?: { anchor: string; fullAnchor?: string; title: string; code: string; access: string; slug: string }[]
  endpoint?: { path: string; method: 'get' | 'put' | 'post' | 'patch' | 'delete'; access: string }
  schemas?: { name: string; id: string; schema: string }[]
  payload?: OpenAPIPageProps_Spec['payload']
}
type Props = { params: Promise<{ slug?: string[] }> }

export const dynamicParams = false
export function generateStaticParams() {
  return data.routes.map(({ path }) => ({ slug: path.split('/').filter(Boolean) }))
}

const load = cache(async (path: string) => {
  const route = data.routes.find(item => item.path === path)
  if (!route) notFound()
  const file = 'generated/pages/' + route.slug + '.json'
  const page: Page = JSON.parse(await readFile(file, 'utf8'))
  return { page, route }
})
const getPage = async (props: Props) => load('/' + ((await props.params).slug ?? []).join('/'))

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { page, route } = await getPage(props)
  const description = page.text.trim().replace(/\s+/g, ' ').slice(0, 160) || page.title
  return {
    title: page.title, description,
    alternates: { canonical: route.url, types: { 'text/markdown': route.markdownUrl } },
    openGraph: { title: page.title, description, url: route.url, siteName: data.title, type: 'article' },
  }
}

export default async function Document(props: Props) {
  const { page, route } = await getPage(props)
  const { endpoint } = page
  const toc = page.toc.map(({ id, title, depth }) => ({ title, depth, url: '#' + id }))
  return <DocsPage toc={toc} full={route.detail} tableOfContent={{ enabled: !!toc.length }}>
    <div className="page-tools">
      <a href={'/' + page.slug + '.md'}><FileText size={15} /> Markdown</a>
      {data.contract && <a href="/openapi.json" download><Download size={15} /> OpenAPI</a>}
    </div>
    <DocsTitle>{page.title}</DocsTitle>
    <DocsBody>
      {page.html && <div className={route.path === '/' ? 'article intro' : 'article'} dangerouslySetInnerHTML={{ __html: page.html }} />}
      {page.endpoints?.map(item => <section key={item.anchor} className="operation-row">
        {item.fullAnchor && <span id={item.fullAnchor} />}
        <h2 id={item.anchor}><a href={'/' + item.slug}>{item.title} <ArrowUpRight size={18}/></a></h2>
        <code>{item.code}</code> <small>{item.access}</small>
      </section>)}
      {page.schemas?.map(item => <section key={item.id}>
        <h2 id={item.id}>{item.name}</h2><pre><code>{item.schema}</code></pre>
      </section>)}
      {endpoint && page.payload && <>
        <p className="method"><code>{endpoint.method.toUpperCase()} {endpoint.path}</code> · {endpoint.access}</p>
        <Operation payload={page.payload} operations={[{ path: endpoint.path, method: endpoint.method }]} showTitle={false} />
      </>}
    </DocsBody>
  </DocsPage>
}
