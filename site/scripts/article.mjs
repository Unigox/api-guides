// Shared by the build and the optional editor. Keep this module browser-compatible.
export const managedMedia = path => /^\/media\/[a-zA-Z0-9_-]+\.(png|jpe?g|gif|webp)$/i.test(path)

// Check the inline image forms used by our articles and the screenshot field.
// The preview build's Markdown renderer is authoritative for all links.
export function articleImages(body) {
  const sources = new Set()
  let fence
  for (const line of body.split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (marker && !marker[2].trim() && marker[1].startsWith(fence)) fence = undefined
      continue
    }
    if (marker) { fence = marker[1]; continue }
    const images = /(?:!\[[^\]]*\]\(\s*|<img\b[^>]*?\ssrc\s*=\s*["'])(\/media\/[a-z0-9_-]+\.[a-z]+)(?=["')\s#?])/gi
    for (const [, url] of line.matchAll(images)) {
      if (managedMedia(url)) sources.add(url)
    }
  }
  return sources
}

// Keep existing Markdown, inline HTML, anchors and example fences verbatim.
// Only the optional new screenshot becomes another ordinary Markdown image.
export function withPicture(body, picture, description) {
  if (!picture && !description?.trim()) return body
  if (typeof picture !== 'string' || !managedMedia(picture)) {
    throw new Error('Choose a local PNG, JPEG, GIF or WebP image from this article.')
  }
  const label = description?.trim()
  if (!label || /[[\]\\<>\r\n]/.test(label)) throw new Error('Add a plain-text image description without brackets.')
  return body.trimEnd() + '\n\n![' + label + '](' + picture + ')\n'
}
