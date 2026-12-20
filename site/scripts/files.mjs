import { lstat } from 'node:fs/promises'

export { managedMedia } from './article.mjs'

export async function inspectOptionalFile(path) {
  try {
    return await lstat(path)
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}
