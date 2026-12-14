import { test, expect, vi, afterEach } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { withFault, faultCases, matrix } from '../src/index.js'
import { report } from '../src/report.js'
import { chat } from '../examples/fixtures.js'

afterEach(() => vi.unstubAllEnvs())
const read = (file: string) => readFileSync(file, 'utf8')
async function missed() {
  const output = '.tmp/' + randomUUID()
  const scenario = faultCases(chat)[0]
  const testName = '业务 Expected </script><img src=x> PASS'
  await expect(
    withFault({ fixture: chat, scenario, output, testName }, async (lab) => {
      lab.observe('Expected', 1, 1)
      lab.markAssertionsPassed()
    }),
  ).rejects.toMatchObject({
    result: { verdict: 'NOT_TRIGGERED', testName, faultEvidence: 'not_triggered' },
  })
  return output
}
test('default English and opt-in Chinese preserve the SDK contract', async () => {
  vi.stubEnv('TURNJOLT_LANG', undefined)
  const original = faultCases(chat)
  expect(() => matrix(chat, { maxCases: 0 })).toThrow(/^invalid maxCases$/)
  vi.stubEnv('TURNJOLT_LANG', 'zh-CN')
  expect(() => matrix(chat, { maxCases: 0 })).toThrow(/invalid maxCases · maxCases 必须/)
  expect(faultCases(chat)).toEqual(original)
  const dir = await missed()
  const raw = read(dir + '/' + readdirSync(dir)[0])
  expect(raw).toContain('业务 Expected')
  expect(raw).not.toContain('故障未触发')
})
test('offline language controls update only interface labels', async () => {
  vi.stubEnv('TURNJOLT_LANG', 'en')
  const dir = await missed()
  await report(dir, dir + '/index.html')
  const html = read(dir + '/index.html')
  expect(html).toContain('业务 Expected &lt;/script&gt;&lt;img src=x&gt; PASS')
  expect(html).not.toMatch(/innerHTML|<img|https?:\/\//)
  expect(html.match(/<script>/g)).toHaveLength(1)
  const label = { dataset: { label: 'Replay results' }, textContent: '' }
  const input = { value: '', placeholder: '', setAttribute: () => {} }
  const button = (locale: string) => ({
    dataset: { locale },
    setAttribute: () => {},
    onclick: () => {},
  })
  const buttons = [button('en'), button('zh-CN')]
  const row = {
    dataset: { state: 'NOT_TRIGGERED' },
    textContent: 'Expected 业务',
    hidden: false,
    open: true,
  }
  const elements: Record<string, unknown[]> = {
    '[data-label]': [label],
    '[data-locale]': buttons,
    details: [row],
  }
  const document = {
    documentElement: { lang: 'en' },
    querySelector: () => input,
    querySelectorAll: (s: string) => elements[s],
    getElementById: () => ({}),
  }
  runInNewContext(html.split('<script>')[1].split('</script>')[0], {
    document,
    window: { addEventListener: () => {} },
    location: { hash: '' },
  })
  expect(label.textContent).toBe('Replay results')
  const before = structuredClone(row)
  buttons[1].onclick()
  expect(document.documentElement.lang).toBe('zh-CN')
  expect(label.textContent).toBe('回放结果')
  expect(input.placeholder).toContain('搜索')
  expect(row).toEqual(before)
  buttons[0].onclick()
  expect(label.textContent).toBe('Replay results')
  expect(row).toEqual(before)
})
test('CLI flag overrides environment and never rewrites JSON', async () => {
  const dir = await missed(),
    file = dir + '/' + readdirSync(dir)[0],
    raw = read(file)
  const options = { env: { ...process.env, TURNJOLT_LANG: 'zh-CN' }, encoding: 'utf8' as const }
  const args = ['dist/cli.js', 'report', '--input', dir, '--output', dir + '/out.html']
  expect(execFileSync(process.execPath, args, options)).toContain('条执行记录')
  const zh = read(dir + '/out.html')
  expect(zh).toContain('<html lang="zh-CN">')
  expect(execFileSync(process.execPath, [...args, '--lang', 'en'], options)).toContain('1 cases')
  expect(read(dir + '/out.html')).toBe(zh.replace('<html lang="zh-CN">', '<html lang="en">'))
  const error = spawnSync(process.execPath, [...args, '--lang', 'invalid'], options)
  expect(error.status).toBe(1)
  expect(error.stderr).toContain('请选择')
  expect(read(file)).toBe(raw)
}, 15000)
