import test from 'node:test'
import assert from 'node:assert/strict'
import { releasedContract, operationIndex, changeReport } from '../scripts/contract.mjs'
import { readFile } from 'node:fs/promises'

const initial = {
  commit: 'e8d2a763f5347da24df8f6c35d8b4d67749b411b',
  sha256: 'c11ca247cea2627f43eb31198241705cd2b35d09de829df1cd35beb443a02f40',
}

test('the first release matches the published operation set, not the draft on main', async () => {
  const { spec, digest } = await releasedContract(initial)
  const operations = operationIndex(spec)
  assert.equal(operations.length, 87)
  assert.match(digest, /^[a-f0-9]{64}$/)
  assert.equal(operations.find(op => op.path.endsWith('/partner/liquidity')).id, 'getPartnerLiquidity')
  assert.equal(operations.some(op => op.path.includes('/partner/crypto/')), false)
  assert.equal(operations.find(op => op.path.endsWith('/offramp/estimate')).auth, false)
  assert.equal(operations.find(op => op.path.endsWith('/offramp/quote')).auth, true)
})

test('the release pin is immutable and the artifact validates independently', async () => {
  const release = JSON.parse(await readFile(new URL('../release.json', import.meta.url)))
  const { digest } = await releasedContract()
  assert.equal(digest, release.artifactSha256)
  await assert.rejects(releasedContract({ ...release, sha256: '0'.repeat(64) }), /checksum/)
  await assert.rejects(releasedContract({ ...release, commit: 'main' }), /immutable/)
})

test('a placeholder rename is a compatibility change, not a removed endpoint', () => {
  const example = (param, required) => ({ paths: {
    ['/users/{' + param + '}']: { post: { operationId: 'saveUser', requestBody: {
      content: { 'application/json': { schema: { required } } },
    } } },
  } })
  const before = example('id', ['name'])
  const after = example('user_uuid', ['name', 'country'])
  assert.deepEqual(changeReport(before, after), {
    added: [], removed: [], changed: ['POST /users/{user_uuid}'], sharedChanged: false,
  })
  after.paths['/users/{user_uuid}'].get = { operationId: 'saveUser' }
  assert.throws(() => operationIndex(after), /duplicate/)
})

test('an unpublished schema change counts even if all paths are the same', () => {
  const spec = { paths: {}, components: { schemas: {} } }
  assert.equal(changeReport(spec, { ...spec, components: { schemas: { Status: { enum: ['pending'] } } } }).sharedChanged, true)
})
