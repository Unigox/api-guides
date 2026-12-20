import { lstat } from 'node:fs/promises'

export const managedMedia = path => /^\/media\/[a-zA-Z0-9_-]+\.(png|jpe?g|gif|webp)$/i.test(path)

export async function inspectOptionalFile(path) {
  try {
    return await lstat(path)
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}
