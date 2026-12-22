import { execFileSync } from 'node:child_process'
import { releasedContract } from './contract.mjs'

const before = process.argv[2]
if (!/^[0-9a-f]{40}$/.test(before) || /^0+$/.test(before)) {
  throw new Error('Missing published revision')
}
const show = args => execFileSync('git', args, { encoding: 'utf8' })
const baseline = JSON.parse(show(['show', before + ':site/release.json']))
process.stdout.write((await releasedContract(baseline)).json)
