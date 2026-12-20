import { articleImages, managedMedia, withPicture } from './article.mjs'

// A standalone Decap media action is not covered by editorial_workflow.
// Keep these convenience checks in addition to protected main with no bypass.
export function startReviewedEditor(cms, config, publishedMedia) {
  const name = 'reviewed-articles'
  const { BackendClass } = cms.getBackend(config.backend.name)
  const paths = new Set(config.collections[0].files.map(file => file.file))
  const prefix = config.media_folder + '/'
  class Drafts extends BackendClass {
    async persistMedia() { throw new Error('Upload the image from inside an article draft.') }
    async deleteFiles() { throw new Error('File deletions require a separate reviewed PR.') }
    async publishUnpublishedEntry() { throw new Error('Merge only through review in GitHub.') }

    async persistEntry(entry, options) {
      if (options?.useWorkflow !== true || entry.dataFiles.length !== 1 || !paths.has(entry.dataFiles[0].path)) {
        throw new Error('A reviewed article draft is required.')
      }
      // Decap deduplicates drafts by blob ID. Two names for identical bytes
      // can otherwise drop the first upload while its Markdown survives.
      const available = new Set(publishedMedia)
      const referenced = articleImages(entry.dataFiles[0].raw)
      for (const { path } of entry.assets) {
        const url = '/media/' + path.slice(prefix.length)
        if (!path.startsWith(prefix) || !managedMedia(url) || available.has(url) || !referenced.has(url)) {
          throw new Error('Remove the unused, duplicate or unsupported attachment before saving.')
        }
        available.add(url)
      }
      for (const url of referenced) {
        if (!available.has(url)) throw new Error('Draft has a missing image. Reuse its original file or restore it.')
      }
      return super.persistEntry(entry, options)
    }
  }
  cms.registerBackend(name, Drafts)
  // The Decap preview is an iframe; it does not inherit the article stylesheet.
  cms.registerPreviewStyle(`
    body { font: 16px/1.6 Inter, -apple-system, system-ui, sans-serif; color: #132926; overflow-wrap: anywhere; margin: 1.5rem; }
    h1 { line-height: 1.2; letter-spacing: -.035em; }
    a { color: #126653; }
    figure { margin-inline: 0; }
    img { display: block; max-width: 100%; height: auto; margin: 1.5rem auto; border-radius: .65rem; }
    pre, table { display: block; overflow-x: auto; max-width: 100%; }
  `, { raw: true })
  // Run only on an explicit Save; incomplete fields must not break local backup.
  cms.registerEventListener({ name: 'preSave', handler({ entry }) {
    const data = entry.get('data')
    const body = withPicture(data.get('body'), data.get('picture'), data.get('description'))
    return data.delete('picture').delete('description').set('body', body)
  } })
  cms.init({ config: { ...config, backend: { ...config.backend, name } } })
}
