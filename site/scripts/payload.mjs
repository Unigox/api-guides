// Pass just the operation and its transitive component references to the browser.
export function operationPayload(spec, { path, method }) {
  const { paths, components: all, ...root } = spec
  if (!paths[path]?.[method] || typeof paths[path][method] !== 'object') {
    throw new Error('Missing operation: ' + method + ' ' + path)
  }
  const { parameters, servers } = paths[path]
  const item = { parameters, servers, [method]: paths[path][method] }
  const components = { securitySchemes: all?.securitySchemes }
  const seen = new Set()
  function collect(value) {
    if (!value || typeof value !== 'object') return
    if (typeof value.$ref === 'string') {
      const match = value.$ref.match(/^#\/components\/([\w-]+)\/([\w.-]+)(?:\/|$)/)
      if (!match) throw new Error('Unsupported operation reference: ' + value.$ref)
      const [, type, name] = match
      if (!Object.hasOwn(all?.[type] ?? {}, name)) throw new Error('Unknown component: ' + value.$ref)
      const key = type + '/' + name
      if (!seen.has(key)) {
        seen.add(key)
        if (!Object.hasOwn(components, type)) Object.defineProperty(components, type, { value: Object.create(null), enumerable: true })
        const target = all[type][name]
        components[type][name] = target
        collect(target)
      }
    }
    for (const member of Object.values(value)) collect(member)
  }
  collect(item)
  return { bundled: { ...root, paths: { [path]: item }, components } }
}
