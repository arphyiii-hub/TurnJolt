import { LLMock } from '@copilotkit/aimock'
import OpenAI from 'openai'
import { Socket } from 'node:net'
import assert from 'node:assert/strict'
const hosts = new Set()
const connect = Socket.prototype.connect
Socket.prototype.connect = function (...args) {
  const opts = Array.isArray(args[0]) ? args[0][0] : args[0]
  hosts.add(opts.host)
  assert.equal(opts.host, '127.0.0.1')
  return connect.apply(this, args)
}
const mock = new LLMock({
  port: 0,
  host: '127.0.0.1',
  strict: true,
  latency: 0,
  logLevel: 'silent',
})
mock.onMessage(/^hello$/, { content: 'ok' })
mock.onMessage(/^limited$/, {
  raw: { wire: 'openai-chat', status: 429, json: { error: { message: 'limited' } } },
})
mock.onMessage(/^stream$/, {
  raw: { wire: 'openai-chat', events: [{ choices: [{ delta: { content: 'ok' } }] }] },
})
const baseURL = (await mock.start()) + '/v1'
try {
  assert.match(baseURL, /^http:\/\/127\.0\.0\.1:\d+\/v1$/)
  const client = new OpenAI({
    apiKey: 'test-only',
    logLevel: 'off',
    webhookSecret: null,
    adminAPIKey: null,
    baseURL,
    timeout: 1500,
    maxRetries: 0,
    organization: null,
    project: null,
    fetch: (url, init) =>
      fetch(url, {
        ...init,
        redirect: 'error',
        headers: { 'content-type': 'application/json', authorization: 'Bearer test-only' },
      }),
  })
  for (const content of ['hello', 'stream', 'limited', 'miss']) {
    try {
      const result = await client.chat.completions.create({
        model: 'local',
        messages: [{ role: 'user', content }],
        stream: content === 'stream',
      })
      let value = ''
      if (content === 'stream') for await (const e of result) value += e.choices[0].delta.content
      else value = result.choices[0].message.content
      console.log(content, value)
      assert.equal(value, 'ok')
      assert.ok(['hello', 'stream'].includes(content))
    } catch (e) {
      console.log(content, e.status)
      assert.equal(e.status, content === 'limited' ? 429 : 503)
      assert.ok(['miss', 'limited'].includes(content))
    }
  }
  console.log('journal', mock.getRequests().length)
} finally {
  await mock.stop()
}
await assert.rejects(
  new Promise((resolve, reject) =>
    new Socket()
      .on('error', reject)
      .connect({ host: '127.0.0.1', port: Number(new URL(baseURL).port) }, resolve),
  ),
  (e) => e.code === 'ECONNREFUSED',
)
console.log('closed, observed TCP hosts', [...hosts])
