import { expect, test } from 'vitest'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { report } from '../src/report.js'
import { chat, text } from '../examples/fixtures.js'
import { withFault } from '../src/index.js'
test('hostile label and fixture remain inert and raw message is absent', async () => {
  const dir = '.tmp/' + randomUUID(),
    label = '</script><img src=x onerror=alert(1)>'
  const fixture = structuredClone(chat)
  fixture.steps[0].response.json!.note = '<script>private-fixture</script>'
  await withFault({ fixture, output: dir, testName: label }, async (l) => {
    const r = await fetch(l.baseURL + '/chat/completions', {
      method: 'POST',
      body: JSON.stringify(text),
    })
    expect(r.status).toBe(200)
    l.markAssertionsPassed()
  })
  expect(await report(dir, dir + '/out.html')).toBe(1)
  const html = await readFile(dir + '/out.html', 'utf8')
  expect(html).not.toMatch(/<img|private-fixture|innerHTML|https?:\/\//)
  expect(html).toContain('&lt;/script&gt;')
  expect(html.match(/<script>/g)).toHaveLength(1)
})
test('invalid result refused without replacing report', async () => {
  const dir = '.tmp/' + randomUUID()
  await mkdir(dir, { recursive: true })
  await writeFile(dir + '/bad.json', '{"schemaVersion":2}')
  await writeFile(dir + '/out.html', 'original')
  await expect(report(dir, dir + '/out.html')).rejects.toThrow('invalid case JSON')
  expect(await readFile(dir + '/out.html', 'utf8')).toBe('original')
})
test('mismatch details and observed values are text only', async () => {
  const dir = '.tmp/' + randomUUID()
  const row = await withFault({ fixture: chat, output: dir }, async (l) => {
    await fetch(l.baseURL + '/chat/completions', { method: 'POST', body: JSON.stringify(text) })
    l.observe('count', 1, l.requestCount)
    l.markAssertionsPassed()
  })
  row.observations[0].name = '<img onerror=alert(0)>'
  row.baselineSteps = ['</script><img>']
  row.events.push({
    type: 'match.miss',
    sequence: 99,
    relativeMs: 100,
    detail: '<svg onload=alert(1)>',
  })
  await writeFile(dir + '/hostile.json', JSON.stringify(row))
  await report(dir, dir + '/output.html')
  const html = await readFile(dir + '/output.html', 'utf8')
  expect(html).not.toMatch(/<img|<svg|innerHTML/)
  expect(html).toContain('Replay divergence')
  expect(html).toContain('&lt;img')
  expect(html).toContain('Expected')
  expect(html).toContain('Matched requests')
})
