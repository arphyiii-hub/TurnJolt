import { test, expect } from 'vitest'
import { drive, normal, timeout, type Scenario } from '../benchmarks/apps.js'
import { check } from '../benchmarks/shared.js'
import { agent, chat, stream } from '../examples/fixtures.js'
import { inject, matrix, CaseError, type Lab } from '../src/index.js'

const flows = [
  ['stream', stream, ['stream.disconnect']],
  ['chat', chat, ['http.rateLimit', 'http.unavailable', 'response.timeout']],
  ['agent', agent, ['tool.invalidArguments', 'tool.unknownName']],
] as const

for (const buggy of [true, false]) {
  for (const [name, fixture, kinds] of flows) {
    const options = {
      output: process.env.TURNJOLT_DEMO,
      clientTimeoutMs: timeout,
      testName: (buggy ? 'buggy' : 'fixed') + ' / ' + name,
    }
    const rows = matrix(fixture, { ...options, kinds })
    for (const row of [null, ...rows]) {
      const s = (row?.kind ?? name) as Scenario
      test(options.testName + (row ? ' / ' + s : ''), async () => {
        let observed = ''
        const exercise = async (lab: Lab) => {
          const outcome = await drive(lab.baseURL, s, buggy)
          lab.observe('commits', normal(s) ? 1 : 0, outcome.commits)
          observed = outcome.observed
          check(outcome, s)
          lab.markAssertionsPassed()
        }
        const result = await (
          row ? row.run(exercise) : inject(fixture, null, exercise, options)
        ).catch((e) => {
          if (
            e instanceof CaseError &&
            e.result.verdict === 'FAIL' &&
            e.cause instanceof Error &&
            e.cause.name === 'AssertionError'
          )
            return e.result
          throw e
        })
        expect(observed).toBe(s)
        expect(result.verdict).toBe(buggy && row ? 'FAIL' : 'PASS')
        expect(result.faultEvidence).toBe(row ? 'emitted' : 'baseline')
        expect(result.observations[0]?.actual).toBe(buggy || !row ? 1 : 0)
      })
    }
  }
}
