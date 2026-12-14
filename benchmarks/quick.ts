import { inject, trace } from '../src/index.js'
import { text, answer, task, toolAnswer, follow, events } from '../examples/fixtures.js'
import { timeout } from './apps.js'
import type { Driver } from './shared.js'

const chat = trace([text, answer])
const stream = trace([{ ...text, stream: true }, events])
const agent = trace([task, toolAnswer], [follow, answer])
export const quick: Driver = async (s, run) => {
  const fixture = s.startsWith('stream')
    ? stream
    : s === 'agent' || s.startsWith('tool.')
      ? agent
      : chat
  await inject(
    fixture,
    s === 'agent' || s === 'chat' || s === 'stream' ? null : s,
    async (lab) => {
      await run(lab.baseURL)
      lab.markAssertionsPassed()
    },
    { clientTimeoutMs: timeout },
  )
}
