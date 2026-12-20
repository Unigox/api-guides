import { mkdir, rmdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const command = process.argv[2]
if (!['dev', 'build'].includes(command)) throw new Error('Choose dev or build')
// Both spaces use the same generated/, public/, .next/ and out/. One writer per checkout.
const lock = '.site-build-lock'
try { await mkdir(lock) } catch (error) {
  if (error.code !== 'EEXIST') throw error
  throw new Error('Another build owns this checkout. Only after verifying no build is active, rmdir ' + lock)
}
try {
  await import('./prepare.mjs')
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', command, ...process.argv.slice(3)],
    { stdio: 'inherit' })
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal))
  const [code] = await once(child, 'close')
  process.exitCode = code ?? 1
} finally {
  await rmdir(lock)
}
