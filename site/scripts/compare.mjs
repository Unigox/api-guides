import { readFile } from 'node:fs/promises'
import { changeReport, parseContract, releasedContract } from './contract.mjs'

if (process.argv.length !== 2) throw new Error('Usage: node scripts/compare.mjs (read-only; build to export files)')
const released = await releasedContract()
const proposed = parseContract(await readFile(new URL('../../openapi/swagger.yaml', import.meta.url)))
console.log(JSON.stringify(changeReport(released.spec, proposed), null, 2))
