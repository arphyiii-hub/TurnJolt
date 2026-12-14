import { test, expect } from 'vitest'
import { LLMock } from '@copilotkit/aimock'
import { createMockLLM, faults } from 'mock-llm'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { inject, trace, withFault, faultCases, type Fixture } from '../src/index.js'
import { text, answer } from '../examples/fixtures.js'
import { client } from '../examples/client.js'

async function check(url: string) {
  await expect(client(url).chat.completions.create(text)).rejects.toMatchObject({ status: 429 })
}

test('aimock', async () => {
  const m = new LLMock({ host: '127.0.0.1', port: 0, strict: true })
  m.onMessage('hello', { error: { message: 'limited' }, status: 429 })
  try {
    await check((await m.start()) + '/v1')
  } finally {
    await m.stop()
  }
})
test('mock', async () => {
  const m = await createMockLLM({ host: '127.0.0.1', port: 0, strict: true })
  try {
    m.when('hello').fail(faults.rateLimit())
    await check(m.urls.openai)
  } finally {
    await m.stop()
  }
})
test('http', async () => {
  const server = createServer((req, res) => {
    req.resume()
    res.writeHead(429).end('{"error":{"message":"limited"}}')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const addr = server.address()
  try {
    if (!addr || typeof addr === 'string') throw Error('listen')
    await check('http://127.0.0.1:' + addr.port + '/v1')
  } finally {
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
})
test('legacy', async () => {
  const fixture: Fixture = {
    schemaVersion: 1,
    provider: 'openai-chat',
    id: 'chat',
    steps: [{ stepId: 'answer', matcher: text, response: { json: answer } }],
  }
  const [scenario] = faultCases(fixture, { kinds: ['http.rateLimit'] })
  await withFault({ fixture, scenario }, async (lab) => {
    await check(lab.baseURL)
    lab.markAssertionsPassed()
  })
})
test('turnjolt', async () => {
  await inject(trace([text, answer]), 'http.rateLimit', async (lab) => {
    await check(lab.baseURL)
    lab.markAssertionsPassed()
  })
})
