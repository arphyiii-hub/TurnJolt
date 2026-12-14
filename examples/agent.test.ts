import { test, expect } from 'vitest'
import { agent } from './fixtures.js'
import { faultCases, withFault } from '../src/index.js'
import { toolApp } from '../benchmarks/apps.js'
test.each(
  faultCases(agent, { steps: ['choose'], kinds: ['tool.invalidArguments', 'tool.unknownName'] }),
)('$fault.kind', async (scenario) => {
  await withFault({ fixture: agent, scenario }, async (lab) => {
    const result = await toolApp(lab.baseURL, false)
    expect(result.observed).toBe(scenario.fault.kind)
    expect(result.commits).toBe(0)
    lab.expectTriggered()
    lab.markAssertionsPassed()
  })
})
