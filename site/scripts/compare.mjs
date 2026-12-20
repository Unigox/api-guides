import { readFile } from 'node:fs/promises'
import { changeReport, parseContract, releasedContract } from './contract.mjs'

const released = await releasedContract()
const proposed = parseContract(await readFile(new URL('../../openapi/swagger.yaml', import.meta.url)))
console.log(JSON.stringify(changeReport(released.spec, proposed), null, 2))
