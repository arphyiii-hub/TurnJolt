import { LLMock } from '@copilotkit/aimock'
import { events, answer } from '../examples/fixtures.js'
import { timeout } from './apps.js'
import { setTimeout as delay } from 'node:timers/promises'
import type { Driver } from './shared.js'
export const aimock: Driver = async (s, run) => {
  const m = new LLMock({ host: '127.0.0.1', port: 0, strict: true, latency: 0 })
  if (s === 'http.rateLimit') m.onMessage('hello', { error: { message: 'limited' }, status: 429 })
  else if (s === 'http.unavailable')
    m.onMessage('hello', { error: { message: 'unavailable' }, status: 503 })
  else if (s === 'response.timeout')
    m.onMessage('hello', async () => {
      await delay(timeout + 150)
      return { content: 'ok' }
    })
  else if (s.startsWith('stream'))
    m.onMessage(
      'hello',
      { raw: { wire: 'openai-chat', events } },
      s === 'stream' ? {} : { truncateAfterChunks: 1 },
    )
  else if (s === 'chat') m.onMessage('hello', { content: 'ok' })
  else {
    m.addFixture({
      match: { toolCallId: 'call_1' },
      response: { raw: { wire: 'openai-chat', json: answer } },
    })
    m.onMessage('hello', {
      toolCalls: [
        {
          id: 'call_1',
          name: s === 'tool.unknownName' ? 'unknown' : 'write',
          arguments: s === 'tool.invalidArguments' ? '{' : '{"n":1}',
        },
      ],
    })
  }
  try {
    await run((await m.start()) + '/v1')
  } finally {
    await m.stop()
  }
}
