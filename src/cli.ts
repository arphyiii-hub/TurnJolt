import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { report } from './report.js'
import { safe } from './path.js'
import { relative } from 'node:path'
import { language, localError } from './locale.js'

const argv = process.argv.slice(2)
const index = argv.indexOf('--lang')
const locale = index === -1 ? (process.env.TURNJOLT_LANG ?? 'en') : argv[index + 1]
if (!['en', 'zh-CN'].includes(locale) || argv.lastIndexOf('--lang') !== index) {
  console.error('Use --lang en or --lang zh-CN. 请选择 en 或 zh-CN。')
  process.exit(1)
}
if (index !== -1) argv.splice(index, 2)
process.env.TURNJOLT_LANG = locale
const zh = language() === 'zh-CN'
const [mode, ...args] = argv
try {
  if (mode === 'demo' && args.length === 0) {
    const input = safe('.turnjolt/demo/' + randomUUID())
    const result = spawnSync(
      process.execPath,
      [
        'node_modules/vitest/vitest.mjs',
        'run',
        'demo/demo.test.ts',
        '--pool=threads',
        '--reporter=verbose',
      ],
      { stdio: 'inherit', env: { ...process.env, TURNJOLT_DEMO: input } },
    )
    if (result.status !== 0) {
      console.error(
        zh ? '演示未完成，请查看 Vitest 输出。' : 'Demo stopped. Check the Vitest output.',
      )
      process.exit(result.status ?? 1)
    }
    const n = await report(input, safe('.turnjolt/report.html'), true)
    if (n !== 18) throw localError('incomplete demo')
    console.log(
      zh ? '检出 6 次预置故障，12 项通过。JSON' : '6 expected detections, 12 passes. JSON',
      relative(process.cwd(), input),
      'HTML .turnjolt/report.html',
    )
  } else if (
    mode === 'report' &&
    args.length === 4 &&
    args[0] === '--input' &&
    args[2] === '--output'
  ) {
    console.log(await report(safe(args[1]), safe(args[3])), zh ? '条执行记录' : 'cases')
  } else {
    console.error(zh ? '用法' : 'Usage')
    console.error(
      'npm run demo -- [--lang en|zh-CN]\nnpm run report -- --input DIR --output FILE.html [--lang en|zh-CN]',
    )
    process.exitCode = 1
  }
} catch (err) {
  console.error(zh ? '命令执行失败' : 'Command failed', err instanceof Error ? err.message : err)
  process.exitCode = 1
}
