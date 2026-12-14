import { expect, test } from 'vitest'
import { trace, inject, matrix } from 'turnjolt'
import { text, answer } from './fixtures.js'
import { client } from './client.js'

const chat = trace([text, answer])
test('single rate limit', async () => {
  await inject(chat, 'http.rateLimit', async (lab) => {
    await expect(client(lab.baseURL).chat.completions.create(text)).rejects.toMatchObject({
      status: 429,
    })
    lab.markAssertionsPassed()
  })
})
test.each(matrix(chat, { kinds: ['http.rateLimit', 'http.unavailable'] }))(
  '$stepId / $kind',
  async (row) => {
    await row.run(async (lab) => {
      const status = row.kind === 'http.rateLimit' ? 429 : 503
      await expect(client(lab.baseURL).chat.completions.create(text)).rejects.toMatchObject({
        status,
      })
      lab.markAssertionsPassed()
    })
  },
)
