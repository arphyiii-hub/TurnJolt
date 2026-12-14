import { createMockLLM, faults } from 'mock-llm'
import { timeout } from './apps.js'
import type { Driver } from './shared.js'
export const mock: Driver = async (s, run) => {
  const m = await createMockLLM({ host: '127.0.0.1', port: 0, strict: true })
  try {
    const rule = m.when('hello')
    if (s === 'http.rateLimit') rule.fail(faults.rateLimit())
    else if (s === 'http.unavailable')
      rule.fail(faults.raw(503, { error: { message: 'unavailable' } }))
    else if (s === 'response.timeout') rule.fail(faults.timeout({ ms: timeout + 150 }))
    else if (s === 'stream.disconnect')
      rule.fail(
        faults.streamCut({
          afterChunks: 2,
          response: { content: [{ type: 'text', text: 'ok', chunks: ['o', 'k'] }] },
        }),
      )
    else if (s === 'agent' || s.startsWith('tool.'))
      rule
        .replyToolCall(
          s === 'tool.unknownName' ? 'unknown' : 'write',
          s === 'tool.invalidArguments' ? '{' : { n: 1 },
        )
        .then.reply('ok')
    else rule.reply({ chunks: ['o', 'k'] })
    await run(m.urls.openai)
  } finally {
    await m.stop()
  }
}
