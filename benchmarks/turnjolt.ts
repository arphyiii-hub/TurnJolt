import { withFault, faultCases, type Kind } from '../src/index.js'
import { agent, chat, stream, target } from '../examples/fixtures.js'
import { normal, timeout, type Scenario } from './apps.js'
import type { Exercise } from './shared.js'
export function turnjolt(s: Scenario, run: Exercise, testName = 'benchmark', output = '.turnjolt') {
  const fixture = normal(s)
    ? ({ chat, stream, agent } as const)[s as 'chat' | 'stream' | 'agent']
    : target(s as Kind).fixture
  const scenario = normal(s)
    ? undefined
    : faultCases(fixture, { kinds: [s as Kind], clientTimeoutMs: timeout })[0]
  return withFault({ fixture, scenario, testName, output }, async (lab) => {
    await run(lab.baseURL)
    lab.markAssertionsPassed()
  })
}
