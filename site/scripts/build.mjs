import { mkdir, rmdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const command = process.argv[2]
if (!['dev', 'build'].includes(command)) throw new Error('Choose dev or build')
// Both spaces use the same generated/, public/, .next/ and out/. One writer per checkout.
const lock = '.site-build-lock'
let child
let interrupted = false
// Let preparation finish/roll back before releasing the checkout.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => {
  interrupted = true
  child?.kill(signal)
})
try { await mkdir(lock) } catch (error) {
  if (error.code !== 'EEXIST') throw error
  throw new Error('Another build owns this checkout. Only after verifying no build is active, rmdir ' + lock)
}
try {
  await import('./prepare.mjs')
  if (!interrupted) {
    child = spawn(process.execPath, ['node_modules/next/dist/bin/next', command, ...process.argv.slice(3)],
      { stdio: 'inherit' })
    const [code] = await once(child, 'close')
    process.exitCode = code ?? 1
  }
} finally {
  await rmdir(lock)
  if (interrupted) process.exitCode = 1
}
