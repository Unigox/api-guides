// Shared by the build and the optional editor. Keep this module browser-compatible.
export const managedMedia = path => /^\/media\/[a-zA-Z0-9_-]+\.(png|jpe?g|gif|webp)$/i.test(path)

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
