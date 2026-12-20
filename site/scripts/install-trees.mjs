import { lstat, readFile, rename, rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { inspectOptionalFile } from './files.mjs'

const directories = [['public', 'docs-manifest.json'], ['generated', 'docs.json']]

// Only the ignored build outputs owned by this generator are replaced.
// Staging lives under the project so a move never crosses filesystems.
export async function installTrees(temp, root = '.', move = rename) {
  if (!/^\.site-build-[a-zA-Z0-9]{6}$/.test(basename(temp)) || !(await lstat(temp)).isDirectory()) {
    throw new Error('Invalid staging directory')
  }
  async function verifyGeneratedTree(path, marker, optional = false) {
    const dir = await lstat(path).catch(e => {
      if (optional && e.code === 'ENOENT') return null
      throw e
    })
    if (!dir) return false
    if (dir.isDirectory()) {
      const file = join(path, marker)
      const metadata = await inspectOptionalFile(file)
      if (metadata?.isFile()) {
        const { documents, routes, space } = JSON.parse(await readFile(file, 'utf8'))
        if (/^[0-9a-f]{64}$/.test(documents) && Array.isArray(routes) && ['guide', 'developers'].includes(space)) return true
      }
    }
    throw new Error('Not a generated directory: ' + path)
  }
  const plan = []
  for (const [dir, marker] of directories) {
    await verifyGeneratedTree(join(temp, dir), marker)
    const target = join(root, dir)
    const existed = await verifyGeneratedTree(target, marker, true)
    plan.push({ target, staged: join(temp, dir), backup: join(temp, 'previous-' + dir), existed })
  }
  const undo = []
  try {
    for (const { target, backup, staged, existed } of plan) {
      if (existed) {
        await move(target, backup)
        undo.push([backup, target])
      }
      await move(staged, target)
      undo.push([target, staged])
    }
  } catch (error) {
    // Preserve the staging directory for recovery if the filesystem itself fails.
    for (const args of undo.reverse()) await rename(...args)
    throw error
  }
  await rm(temp, { recursive: true })
}
