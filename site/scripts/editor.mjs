// Optional static distribution. No GitHub token, remote editing proxy or secret belongs in the site.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { base } from './output.mjs'

const source = 'https://registry.npmjs.org/decap-cms/-/decap-cms-3.19.0.tgz'
const integrity = 'YEoz7xv9WPxM+T6ZAeV2/3axyChLyZQn9/od1HC1EFV2PtGI+uSfC995VVZmhd3RD+xV00CxEB8QO2T3VUgRXQ=='

export function editorConfig({ space, pages }, mode) {
  const common = { load_config_file: false, site_url: base(space), local_backend: false,
    media_folder: 'site/content/' + space + '/media', public_folder: '/media' }
  const fields = [{ name: 'body', label: 'Article (keep the first heading)', widget: 'markdown', modes: ['raw'] }]
  if (mode === 'demo') return { ...common, backend: { name: 'test-repo' },
    collections: [{ name: 'demo', label: 'Practice only · resets on reload', folder: 'demo', create: true,
      fields: [{ name: 'title', label: 'Practice title', widget: 'string' }, ...fields] }] }
  if (mode !== 'github') throw new Error('Unknown editor mode')
  const files = pages.filter(p => !p.endpoint && !p.models && !p.tags && p.slug !== 'changelog' &&
    !p.slug.startsWith('api-reference/')).map(p => ({
    name: p.slug.replaceAll('/', '__'), label: p.title,
    file: 'site/content/' + space + '/' + p.slug + '.md', fields,
  }))
  return { ...common, publish_mode: 'editorial_workflow',
    backend: { name: 'github', repo: 'Unigox/api-guides', branch: 'main',
      base_url: base(space), auth_endpoint: 'editor-auth', auth_scope: 'public_repo' },
    collections: [{ name: 'articles', label: 'Articles', delete: false, files }] }
}

export async function buildEditor(inventory, target, mode) {
  const config = editorConfig(inventory, mode)
  const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error('Could not load pinned editor')
  const parts = []
  let bytes = 0
  for await (const part of response.body) {
    bytes += part.length
    if (bytes > 28 * 1024 * 1024) throw new Error('Unexpected editor bundle')
    parts.push(part)
  }
  const input = Buffer.concat(parts)
  if (createHash('sha512').update(input).digest('base64') !== integrity) throw new Error('Editor digest mismatch')
  await mkdir(target)
  const members = execFileSync('tar', ['-tzf', '-'], { input, encoding: 'utf8' }).split('\n')
    .filter(name => /^package\/dist\/(?:(?:\d+\.)?decap-cms\.js(?:\.LICENSE\.txt)?|cms\.css)$/.test(name))
  if (!members.includes('package/dist/decap-cms.js')) throw new Error('Missing editor')
  execFileSync('tar', ['-xzf', '-', '-C', target, '--strip-components', '2', ...members], { input })
  await writeFile(join(target, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">' +
    '<title>Unigox documentation editor</title></head><body><script>window.CMS_MANUAL_INIT=true</script>' +
    '<script src="/admin/decap-cms.js"></script><script src="/admin/init.js"></script></body></html>')
  await writeFile(join(target, 'init.js'), 'window.CMS.init({config:' + JSON.stringify(config) + '});\n')
}
