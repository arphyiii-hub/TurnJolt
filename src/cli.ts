import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { report } from './report.js'
import { safe } from './path.js'
import { relative } from 'node:path'
const [mode, ...args] = process.argv.slice(2)
if (mode === 'demo') {
  const input = safe('.turnjolt/demo/' + randomUUID())
  const result = spawnSync(
    process.execPath,
    ['node_modules/vitest/vitest.mjs', 'run', 'demo/demo.test.ts', '--pool=threads', '--reporter=verbose'],
    { stdio: 'inherit', env: { ...process.env, TURNJOLT_DEMO: input } },
  )
  if (result.status !== 0) process.exit(result.status ?? 1)
  const n = await report(input, safe('.turnjolt/report.html'), true)
  if (n !== 18) throw Error('incomplete demo')
  console.log(
    '6 expected detections, 12 passes. JSON',
    relative(process.cwd(), input),
    'HTML .turnjolt/report.html',
  )
} else if (
  mode === 'report' &&
  args.length === 4 &&
  args[0] === '--input' &&
  args[2] === '--output'
) {
  console.log(await report(safe(args[1]), safe(args[3])), 'cases')
} else throw Error('Use npm run demo or npm run report -- --input DIR --output FILE.html')
