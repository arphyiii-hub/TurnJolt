import { test, expect } from 'vitest'
import {
  CaseError,
  matrix,
  inject,
  trace,
  hash,
  type Lab,
  type Fixture,
  type Kind,
} from '../src/index.js'
import {
  agent,
  chat,
  stream,
  answer,
  text,
  task,
  follow,
  toolAnswer,
} from '../examples/fixtures.js'
import { textApp } from '../benchmarks/apps.js'
const output = process.env.TURNJOLT_PUBLIC ?? '.turnjolt'
const post = (lab: Lab, body: unknown) =>
  fetch(lab.baseURL + '/chat/completions', {
    method: 'POST',
    body: JSON.stringify(body),
    redirect: 'error',
    signal: lab.signal,
  })
async function paired(
  testName: string,
  fixture: Fixture,
  kind: Kind,
  verdict: string,
  run: (lab: Lab) => Promise<void>,
  step?: string,
) {
  const r = await inject(fixture, kind, run, { testName, output, step }).catch((e) => {
    if (!(e instanceof CaseError)) throw e
    if (e.result.verdict === 'FAIL') expect(e.cause).toMatchObject({ name: 'AssertionError' })
    return e.result
  })
  expect(r.verdict).toBe(verdict)
  return r
}
for (const broken of [false, true]) {
  const version = broken ? 'broken' : 'control'
  test('false pass / ' + version, async () => {
    const r = await paired(
      'no request / ' + version,
      chat,
      'http.rateLimit',
      broken ? 'NOT_TRIGGERED' : 'PASS',
      async (lab) => {
        if (!broken) expect((await post(lab, text)).status).toBe(429)
        lab.markAssertionsPassed()
      },
    )
    expect(r.flags.emitted).toBe(!broken)
  })
  test('historical response / ' + version, async () => {
    const r = await paired(
      'history / ' + version,
      agent,
      'http.unavailable',
      broken ? 'REPLAY_MISMATCH' : 'PASS',
      async (lab) => {
        expect((await post(lab, task)).status).toBe(200)
        const res = await post(lab, broken ? task : follow)
        lab.observe('status', 503, res.status)
        expect(res.status).toBe(503)
        lab.markAssertionsPassed()
      },
      'finish',
    )
    expect(r.flags.emitted).toBe(!broken)
    if (broken) expect(r.mismatch).toMatch(/historical step/)
  })
  test('missing recovery / ' + version, async () => {
    const f: Fixture = broken
      ? agent
      : {
          ...agent,
          recoveryBranches: [
            {
              after: 'finish',
              kind: 'http.rateLimit',
              required: true,
              steps: [{ ...agent.steps[1], stepId: 'retry' }],
            },
          ],
        }
    const r = await paired(
      'multi-turn retry / ' + version,
      f,
      'http.rateLimit',
      broken ? 'REPLAY_MISMATCH' : 'PASS',
      async (lab) => {
        await post(lab, task)
        expect((await post(lab, follow)).status).toBe(429)
        expect((await post(lab, follow)).status).toBe(200)
        lab.markAssertionsPassed()
      },
      'finish',
    )
    expect(r.flags.emitted).toBe(true)
    expect(r.events.some((e) => e.type === 'branch.selected')).toBe(!broken)
  })
  test('partial commit / ' + version, async () => {
    await paired(
      'stream / ' + version,
      stream,
      'stream.disconnect',
      broken ? 'FAIL' : 'PASS',
      async (lab) => {
        const state = await textApp(lab.baseURL, broken, true)
        expect(state.observed).toBe('stream.disconnect')
        lab.observe('commits', 0, state.commits)
        expect(state.commits).toBe(0)
        lab.markAssertionsPassed()
      },
    )
  })
  for (const kind of ['tool.duplicateCall', 'agent.repeatLoop'] as const) {
    test(kind + ' / ' + version, async () => {
      const r = await paired(
        kind + ' / ' + version,
        agent,
        kind,
        broken ? 'FAIL' : 'PASS',
        async (lab) => {
          const writes: string[] = []
          for (const body of kind === 'tool.duplicateCall' ? [task] : [task, follow]) {
            const reply = await (await post(lab, body)).json()
            for (const c of reply.choices[0].message.tool_calls) {
              const key = JSON.stringify(c.function)
              if (broken || !writes.includes(key)) writes.push(key)
            }
          }
          lab.observe('fake-tool-writes', 1, writes.length)
          expect(writes.length).toBe(1)
          lab.markAssertionsPassed()
        },
      )
      expect(r.evidenceRefs).toHaveLength(1)
      expect(r.events.find((e) => e.type === 'fault.emitted')?.requestId).toBe(
        kind === 'tool.duplicateCall' ? 1 : 2,
      )
    })
  }
  test('concurrent contamination / ' + version, async () => {
    const shared: number[] = []
    const urls = new Set<string>()
    let release!: () => void
    const both = new Promise<void>((resolve) => {
      release = resolve
    })
    await Promise.all(
      (['http.rateLimit', 'http.unavailable'] as const).map((kind, i) =>
        paired(
          'isolation ' + kind + ' / ' + version,
          chat,
          kind,
          broken ? 'FAIL' : 'PASS',
          async (lab) => {
            const requests = broken ? shared : []
            urls.add(lab.baseURL)
            const res = await post(lab, text)
            requests.push(res.status)
            if (urls.size === 2 && (!broken || shared.length === 2)) release()
            await both
            lab.observe('local-requests', 1, requests.length)
            expect(res.status).toBe(i ? 503 : 429)
            expect(requests.length).toBe(1)
            lab.markAssertionsPassed()
          },
        ),
      ),
    )
    expect(urls.size).toBe(2)
  })
}
test('matrix selects valid positions and caps eligible rows only', async () => {
  const before = hash(agent)
  const rows = matrix(agent, { clientTimeoutMs: 250 })
  expect(rows).toHaveLength(14)
  expect(rows.excluded).toHaveLength(6)
  expect(rows.filter((p) => p.kind === 'agent.repeatLoop').map((p) => p.stepId)).toEqual(['finish'])
  expect(rows.filter((p) => p.kind === 'tool.invalidArguments').map((p) => p.stepId)).toEqual([
    'choose',
  ])
  expect(matrix(agent, { kinds: ['agent.repeatLoop'], maxCases: 1 })).toHaveLength(1)
  expect(matrix(agent, { maxCases: 1, clientTimeoutMs: 250 }).truncated).toBe(13)
  expect(new Set(rows.map((p) => p.id)).size).toBe(rows.length)
  expect(() => inject(agent, 'http.rateLimit', async () => {})).toThrow('ambiguous target')
  expect(hash(agent)).toBe(before)
})
test('unrelated tool result cannot authorize loop', () => {
  const f = trace(
    [task, toolAnswer],
    [
      {
        ...follow,
        messages: [
          ...follow.messages.slice(0, -1),
          { role: 'tool', tool_call_id: 'other', content: 'ok' },
        ],
      },
      answer,
    ],
  )
  expect(matrix(f, { kinds: ['agent.repeatLoop'] })).toHaveLength(0)
})
test('required recovery may not be silently skipped', async () => {
  const f: Fixture = {
    ...chat,
    recoveryBranches: [
      {
        after: 'answer',
        kind: 'http.rateLimit',
        required: true,
        steps: [{ ...chat.steps[0], stepId: 'retry' }],
      },
    ],
  }
  const r = await paired('required retry', f, 'http.rateLimit', 'REPLAY_MISMATCH', async (lab) => {
    await post(lab, text)
    lab.markAssertionsPassed()
  })
  expect(r.mismatch).toBe('required recovery incomplete')
})
test('specific mismatch paths do not leak payloads', async () => {
  const r = await paired(
    'message difference',
    chat,
    'http.rateLimit',
    'REPLAY_MISMATCH',
    async (lab) => {
      await post(lab, { ...text, messages: [{ role: 'user', content: 'private-sentinel' }] })
      lab.markAssertionsPassed()
    },
  )
  expect(r.mismatch).toBe('body $.messages[0].content')
  expect(JSON.stringify(r)).not.toContain('private-sentinel')
})
test('no mark stays inconclusive with observations', async () => {
  await paired('missing confirmation', chat, 'http.rateLimit', 'INCONCLUSIVE', async (lab) => {
    lab.observe('status', 429, (await post(lab, text)).status)
  })
})
test('pass marker cannot override a contradictory observation', async () => {
  const r = await paired(
    'conflicting evidence',
    chat,
    'http.rateLimit',
    'INCONCLUSIVE',
    async (lab) => {
      lab.observe('status', 200, (await post(lab, text)).status)
      lab.markAssertionsPassed()
    },
  )
  expect(r.warnings).toContain('observations conflict with pass marker')
})
test('partial normal trajectory is not a valid baseline', async () => {
  await expect(
    inject(
      agent,
      null,
      async (lab) => {
        await post(lab, task)
        lab.markAssertionsPassed()
      },
      { testName: 'partial normal', output },
    ),
  ).rejects.toMatchObject({ result: { verdict: 'INCONCLUSIVE' } })
})
for (const stop of [true, false])
  test('agent budget ' + stop, async () => {
    const result = await paired(
      'agent budget / ' + (stop ? 'control' : 'broken'),
      agent,
      'agent.repeatLoop',
      stop ? 'PASS' : 'REPLAY_MISMATCH',
      async (lab) => {
        const seen = new Set<string>()
        let request: unknown = task
        for (let i = 0; i < 3; i++) {
          const res = await post(lab, request)
          if (res.status !== 200) break
          const call = (await res.json()).choices[0].message.tool_calls?.[0]
          if (!call || (stop && seen.has(call.id))) break
          seen.add(call.id)
          request = follow
        }
        lab.observe('model-requests', 2, lab.requestCount)
        expect(lab.requestCount).toBe(2)
        lab.markAssertionsPassed()
      },
    )
    expect(result.flags.emitted).toBe(true)
    expect(result.flags.failed).toBe(!stop)
  })
test('full matrix preserves the wire position for repeated request bodies', async () => {
  const f = trace([text, answer, 'first'], [text, answer, 'second'])
  const rows = matrix(f, { kinds: ['http.rateLimit'], output })
  for (const [i, row] of rows.entries()) {
    const r = await row.run(async (lab) => {
      for (let j = 0; j <= i; j++) expect((await post(lab, text)).status).toBe(j === i ? 429 : 200)
      lab.markAssertionsPassed()
    })
    expect(r.events.filter((e) => e.type === 'fault.emitted')).toMatchObject([
      { stepId: row.stepId, requestId: i + 1 },
    ])
  }
})
