import { validateBytes } from 'gltf-validator'
import { readFile } from 'node:fs/promises'
const buffer = await readFile(process.argv[2])
const report = await validateBytes(buffer, { maxIssues: 4000 })
const { numErrors, numWarnings, numInfos, messages } = report.issues
console.log({ numErrors, numWarnings, numInfos })
console.log([...new Map(messages.map((m) => [m.code, m])).values()].slice(0, 8))
if (numErrors) process.exitCode = 1
