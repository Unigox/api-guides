import Ajv from 'ajv'
import { operationIndex } from './contract.mjs'

// The reviewed OpenAPI 3.0 source uses nullable with allOf and refs. For the validator
// only, express null as an alternative to those schemas. Never rewrite a sample value.
function validationSchema(schema) {
  return JSON.parse(JSON.stringify(schema), (_, value) => {
    if (value?.nullable !== true || value.type) return value
    const { nullable, ...rest } = value
    return { anyOf: [rest, { type: 'null' }] }
  })
}

export function verifyPayloads(spec) {
  // Check structural contract (including enums, required fields and numeric bounds);
  // opaque OpenAPI-specific formats are left to the service's own fixture tests.
  const ajv = new Ajv({ strict: false, validateFormats: false })
  const components = validationSchema(spec.components ?? {})
  let count = 0
  for (const { id, operation } of operationIndex(spec)) {
    const messages = { request: operation.requestBody, ...operation.responses }
    for (const [status, message] of Object.entries(messages)) {
      for (const [media, content] of Object.entries(message?.content ?? {})) {
        if (!/^(?:application\/json|[^;]+\+json)(?:;|$)/i.test(media)) continue
        const values = Object.values(content.examples ?? {}).map(item => item.value)
        if (Object.hasOwn(content, 'example')) values.push(content.example)
        if (!values.length) continue
        const label = id + ':' + status
        if (!content.schema) throw new Error('Missing schema for ' + label)
        const validate = ajv.compile({ ...validationSchema(content.schema), components })
        for (const value of values) {
          if (value === undefined || !validate(value)) throw new Error('Example does not match ' + label)
          count++
        }
      }
    }
  }
  return count
}
