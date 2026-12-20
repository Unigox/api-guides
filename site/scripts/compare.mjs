import { writeFile, readFile } from 'node:fs/promises'
import { parse } from 'yaml'
import { changeReport, releasedContract } from './contract.mjs'

const released = await releasedContract()
const proposed = parse(await readFile(new URL('../../openapi/swagger.yaml', import.meta.url), 'utf8'))
const liquidity = proposed.paths['/api/v1/partner/liquidity']?.get
if (liquidity) liquidity.operationId ??= 'getPartnerLiquidity'
console.log(JSON.stringify(changeReport(released.spec, proposed), null, 2))
if (process.argv[2]) await writeFile(process.argv[2], released.json, { flag: 'wx' })
