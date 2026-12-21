import { operationIndex } from './contract.mjs'

const fence = value => '\n\n```json\n' + JSON.stringify(value, null, 2) + '\n```\n'

function anchorFor({ method, path }) {
  // GitBook truncated deep links, including the business account transfer operation.
  return (method + ' ' + path).toLowerCase().replace(/[^a-z0-9_]+/g, '-').replace(/-$/, '')
}

function summaryFor(entry) {
  return entry.operation.summary || entry.method + ' ' + entry.path
}

function inheritParameters(spec, inherited, local = []) {
  const key = parameter => {
    const ref = parameter.$ref?.match(/^#\/components\/parameters\/([\w.-]+)$/)
    const resolved = ref ? spec.components?.parameters?.[ref[1]] : parameter
    if (!resolved?.in || !resolved?.name) throw new Error('Unresolved parameter: ' + parameter.$ref)
    return resolved.in + ':' + resolved.name
  }
  return [...new Map([...inherited, ...local].map(value => [key(value), value])).values()]
}

export function referenceFor(spec, navigation, releasedPaths = {}) {
  const groups = new Map()
  const details = []
  const labels = new Set()
  for (const entry of operationIndex(spec)) {
    const matches = navigation.filter(page => page.tags?.includes(entry.operation.tags?.[0]))
    // A released operation should not need a navigation change just to introduce a new tag.
    const tag = entry.operation.tags?.[0]?.trim()
    if (!matches.length && tag && !/admin|internal|private|draft|sandbox|unreleased/i.test(tag) &&
        releasedPaths[entry.path]?.[entry.method.toLowerCase()]?.operationId === entry.id) {
      matches.push(...navigation.filter(page => page.slug === 'api-reference/api-reference'))
    }
    if (matches.length !== 1) throw new Error('Expected one public reference group: ' + entry.id)
    const group = matches[0]
    const slug = 'api-reference/operations/' + entry.id.toLowerCase()
    const title = summaryFor(entry)
    const full = anchorFor(entry)
    const anchor = full.slice(0, 100)
    if (labels.has(group.slug + '#' + anchor)) throw new Error('Duplicate endpoint anchor: ' + anchor)
    labels.add(group.slug + '#' + anchor)
    const access = entry.auth ? 'Requires X-API-Key' : 'No API key required'
    const code = entry.method + ' ' + entry.path
    const text = entry.operation.description ?? ''
    const operation = { ...entry.operation }
    if (entry.parameters) operation.parameters = inheritParameters(spec, entry.parameters, operation.parameters)
    const markdown = '# ' + title + '\n\n' + code + '\n\n' + access + '\n\n' + text +
      '\n\n[Complete OpenAPI schema](/openapi.json)' + fence(operation)
    details.push({ slug, title, group: group.slug, markdown, text: title + '\n' + code + '\n' + text,
      html: '', toc: [], links: ['/openapi.json'], endpoint: { path: entry.path, method: entry.method.toLowerCase(), access } })
    if (!groups.has(group.slug)) groups.set(group.slug, [])
    groups.get(group.slug).push({ anchor, fullAnchor: full === anchor ? undefined : full, title, code, access, slug })
  }

  return function appendReferences(page) {
    const sections = groups.get(page.slug)
    if (sections) {
      page.endpoints = sections
      for (const item of sections) {
        if (item.fullAnchor) page.aliases.push(item.fullAnchor)
        const label = item.title + ' · ' + item.code
        page.markdown += '\n\n## ' + item.title + '\n\n[' + item.code + '](/' + item.slug + ') · ' + item.access + '\n'
        page.text += '\n' + label
        page.toc.push({ id: item.anchor, title: item.title, depth: 2 })
        page.links.push('/' + item.slug)
      }
    }
    if (page.models) {
      page.schemas = Object.entries(spec.components.schemas).map(([name, schema]) => ({
        name, id: name.toLowerCase(), schema: JSON.stringify(schema, null, 2),
      }))
      for (const item of page.schemas) {
        page.markdown += '\n## ' + item.name + fence(spec.components.schemas[item.name])
        page.text += '\n' + item.name
        page.toc.push({ id: item.id, title: item.name, depth: 2 })
      }
    }
    const ids = [...page.toc.map(item => item.id), ...page.aliases]
    if (new Set(ids).size !== ids.length) throw new Error('Duplicate bookmark: ' + page.slug)
    return details.filter(entry => entry.group === page.slug)
  }
}
