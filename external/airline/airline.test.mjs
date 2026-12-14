import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { inject, trace } from '../../dist/index.js'

const run = async (url) => {
  const { SYSTEMROOT, TEMP, TMP, TURNJOLT_PYTHON } = process.env
  const { stdout } = await promisify(execFile)(
    TURNJOLT_PYTHON || 'python',
    ['-I', '-B', '-X', 'utf8', 'external/airline/run.py', url],
    { timeout: 18000, env: { SYSTEMROOT, TEMP, TMP } },
  )
  return JSON.parse(stdout)
}
const output = '.turnjolt/airline/' + randomUUID()
const manifest = JSON.parse(readFileSync('external/airline/source.json'))
for (const { path, sha, size } of manifest.filter(
  (f) => f.path.endsWith('.py') && !f.path.endsWith('main.py'),
)) {
  const bytes = readFileSync('external/airline/upstream/' + path)
  assert.equal(
    createHash('sha1')
      .update('blob ' + size + '\0')
      .update(bytes)
      .digest('hex'),
    sha,
  )
}
const source = trace(...(await run('--fixture')))
assert.deepEqual(
  source.steps.map((s) => s.stepId),
  ['transfer', 'search', 'answer'],
)
console.log('Output', output, 'fixture', source.id)
for (const [kind, error] of [
  [null, null],
  ['http.rateLimit', 429],
  ['http.unavailable', 503],
  ['tool.invalidArguments', 'JSONDecodeError'],
]) {
  const testName = 'Airline / ' + (kind ?? 'normal')
  test(testName, async () => {
    const result = await inject(
      source,
      kind,
      async (lab) => {
        const observed = await run(lab.baseURL)
        console.log(testName, observed)
        lab.observe(
          'baggageSearches',
          kind ? 0 : 1,
          observed.calls.filter((c) => c === 'initiate_baggage_search').length,
        )
        assert.deepEqual(
          observed,
          kind
            ? { attempts: 2, calls: ['transfer_to_lost_baggage'], error }
            : {
                attempts: 3,
                calls: ['transfer_to_lost_baggage', 'initiate_baggage_search'],
                agent: 'Lost baggage traversal',
                found: true,
                answer: 'Your bag was found.',
              },
        )
        lab.markAssertionsPassed()
      },
      { output, testName, step: 'search', deadlineMs: 22000 },
    )
    assert.equal(result.faultEvidence, kind ? 'emitted' : 'baseline')
    if (kind) assert.equal(result.events.find((e) => e.type === 'fault.emitted')?.requestId, 2)
  })
}
