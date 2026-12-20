'use client'

import { createOpenAPIPage } from 'fumadocs-openapi/ui'

// Documentation only: don't ask visitors to enter credentials or submit live payments.
export const Operation = createOpenAPIPage({
  playground: { enabled: false }, schemaUI: { showExample: true },
})
