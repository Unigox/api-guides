import { execFileSync } from 'node:child_process'
import { releasedContract } from './contract.mjs'

const before = process.argv[2]
if (!/^[0-9a-f]{40}$/.test(before) || /^0+$/.test(before)) throw new Error('Missing previous revision')
const show = args => execFileSync('git', args, { encoding: 'utf8' })
const pin = show(['ls-tree', '--full-tree', before, '--', 'site/release.json']).trim()
const baseline = pin ? JSON.parse(show(['show', before + ':site/release.json'])) : {
  // First migration, before site/release.json was introduced.
  commit: 'e8d2a763f5347da24df8f6c35d8b4d67749b411b',
  sha256: 'c11ca247cea2627f43eb31198241705cd2b35d09de829df1cd35beb443a02f40',
  artifactSha256: 'b82c634751bf1f61b9d57ae999567917fc004d92fa2f01bc5254a7da2cc61d6a',
}
process.stdout.write((await releasedContract(baseline)).json)
