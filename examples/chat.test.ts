import { test, expect } from 'vitest'
import { faultCases, withFault, type Fixture } from '../src/index.js'
import { client } from './client.js'
const matcher = { model: 'local', messages: [{ role: 'user' as const, content: 'hello' }] }
const fixture: Fixture = {
  schemaVersion: 1,
  id: 'chat',
  provider: 'openai-chat',
  steps: [
    {
      stepId: 'answer',
      matcher,
      response: { json: { choices: [{ message: { role: 'assistant', content: 'ok' } }] } },
    },
  ],
}
test('normal', async () => {
  await withFault({ fixture }, async (lab) => {
    const answer = await client(lab.baseURL).chat.completions.create(matcher)
    expect(answer.choices[0].message.content).toBe('ok')
    lab.markAssertionsPassed()
  })
})
test.each(faultCases(fixture, { kinds: ['http.rateLimit'] }))('$fault.kind', async (scenario) => {
  await withFault({ fixture, scenario }, async (lab) => {
    await expect(client(lab.baseURL).chat.completions.create(matcher)).rejects.toMatchObject({
      status: 429,
    })
    lab.expectTriggered()
    lab.markAssertionsPassed()
  })
})
test('wrong model', async () => {
  await expect(
    withFault({ fixture }, async (lab) => {
      await client(lab.baseURL).chat.completions.create({ ...matcher, model: 'other' })
    }),
  ).rejects.toMatchObject({ result: { verdict: 'REPLAY_MISMATCH' } })
})
