import { test, expect } from 'vitest'
import { appendFileSync, mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { drive, scenarios, normal, type Outcome } from './apps.js'
import { check, type Driver } from './shared.js'
export function compare(name: string, driver: Driver) {
  const dir = '.turnjolt/measurements'
  const file = dir + '/' + name + '-' + randomUUID() + '.ndjson'
  mkdirSync(dir, { recursive: true })
  for (const s of scenarios)
    test(
      name + ' / ' + s,
      async () => {
        const invalid = []
        for (let repeat = 1; repeat <= 10; repeat++)
          for (const buggy of [false, true]) {
            let observed: Outcome | undefined
            let verdict = 'PASS',
              diagnosis = ''
            const start = performance.now()
            try {
              await driver(s, async (url) => {
                observed = await drive(url, s, buggy)
                check(observed, s)
              })
            } catch (e) {
              const result = (e as { result?: { verdict: string } })?.result
              const original = result ? (e as Error).cause : e
              verdict =
                result?.verdict ??
                (original instanceof Error && original.name === 'AssertionError' ? 'FAIL' : 'ERROR')
              diagnosis = original instanceof Error ? original.constructor.name : 'unknown'
            }
            const ms = +(performance.now() - start).toFixed(2)
            const expected = buggy && !normal(s) ? 'FAIL' : 'PASS'
            const valid = observed?.observed === s && verdict === expected
            const trace = [s, observed?.observed, observed?.commits, verdict, diagnosis]
            const row = {
              name,
              s,
              repeat,
              buggy,
              observed,
              verdict,
              expected,
              valid,
              diagnosis,
              trace,
              ms,
            }
            appendFileSync(file, JSON.stringify(row) + '\n')
            if (!valid) invalid.push(row)
          }
        expect(invalid).toEqual([])
      },
      20000,
    )
}
