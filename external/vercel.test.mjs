import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { inject, trace } from '../dist/index.js'
import { randomUUID } from 'node:crypto'

const output = '.turnjolt/vercel/' + randomUUID()
console.log(output)
const request = { model: 'local', messages: [{ role: 'user', content: 'hello' }] }
const prompt = [{ role: 'user', content: [{ type: 'text', text: 'hello' }] }]
const modelFor = (lab) =>
  createOpenAICompatible({
    name: 'synthetic',
    apiKey: 'test-only',
    baseURL: lab.baseURL,
    fetch: (url, init) => {
      assert.equal(String(url), lab.baseURL + '/chat/completions')
      assert.match(String(url), /^http:\/\/127\.0\.0\.1:\d+\/v1\/chat\/completions$/)
      assert.equal(init.method, 'POST')
      if (process.env.NODE_USE_ENV_PROXY === '1') throw Error('proxy enabled')
      return fetch(url, {
        ...init,
        redirect: 'error',
        headers: { 'content-type': 'application/json', authorization: 'Bearer test-only' },
      })
    },
  }).chatModel('local')
const chat = trace([
  request,
  { choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] },
])
for (const [kind, status] of [
  [null, 200],
  ['http.rateLimit', 429],
  ['http.unavailable', 503],
]) {
  test('Vercel generate ' + status, async () => {
    await inject(
      chat,
      kind,
      async (lab) => {
        const promise = modelFor(lab).doGenerate({ prompt, abortSignal: AbortSignal.timeout(2000) })
        if (kind)
          await assert.rejects(promise, (e) => {
            lab.observe('status', status, e.statusCode)
            return e.statusCode === status && e.isRetryable === true
          })
        else assert.equal((await promise).content[0].text, 'ok')
        assert.equal(lab.requestCount, 1)
        lab.markAssertionsPassed()
      },
      { output, testName: 'Vercel / ' + status },
    )
  })
}
const events = ['o', 'k', ''].map((content, i) => ({
  choices: [{ index: 0, delta: { content }, finish_reason: i === 2 ? 'stop' : null }],
}))
for (const kind of [null, 'stream.disconnect']) {
  test('Vercel stream ' + (kind ?? 'normal'), async () => {
    await inject(
      trace([{ ...request, stream: true }, events]),
      kind,
      async (lab) => {
        const { stream } = await modelFor(lab).doStream({
          prompt,
          abortSignal: AbortSignal.timeout(2000),
        })
        let text = '',
          reason = ''
        for await (const item of stream) {
          if (item.type === 'text-delta') text += item.delta
          if (item.type === 'finish') reason = item.finishReason
          assert.notEqual(item.type, 'error')
        }
        console.log('stream', kind, text.length, reason)
        lab.observe('characters', kind ? 1 : 2, text.length)
        assert.equal(text, kind ? 'o' : 'ok')
        if (kind) assert.notEqual(reason, 'stop')
        else assert.equal(reason, 'stop')
        lab.markAssertionsPassed()
      },
      { output, testName: 'Vercel / ' + (kind ?? 'stream') },
    )
  })
}
