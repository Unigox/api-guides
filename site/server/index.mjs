import { serve } from './site.mjs'
import { resolve } from 'node:path'

const directories = process.argv.slice(2)
if (!directories.length) directories.push('out')
const start = Number(process.env.PORT ?? '8787')
const preview = process.env.DOCS_PUBLISHED !== 'yes'
const servers = []
for (const [index, path] of directories.entries()) {
  const instance = await serve(resolve(path), { port: start + index, preview })
  console.log('Serving', path, 'on 127.0.0.1:' + instance.address().port, preview ? '(noindex)' : '')
  servers.push(instance)
}

function shutdown() {
  for (const server of servers) server.close()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
