import { test, expect } from 'vitest'
import { Socket } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { CaseError, withFault, faultCases, hash, type Lab, type Fixture } from '../src/index.js'
import { chat, agent, text, follow } from '../examples/fixtures.js'
const fixture = chat
const scenario = faultCases(chat)[0]
const options = { fixture, scenario }
async function send(
  l: Lab,
  body: unknown = text,
  path = '/chat/completions',
  headers: Record<string, string> = {},
) {
  return fetch(l.baseURL + path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers,
    redirect: 'error',
  })
}
test('stable IDs, strict order, explicit cap', () => {
  expect(hash({ b: 2, a: 1 })).toBe(hash({ a: 1, b: 2 }))
  expect(hash([1, 2])).not.toBe(hash([2, 1]))
  expect(faultCases(agent, { maxCases: 1 }).truncated).toBe(19)
  expect(faultCases(chat)[0]).toEqual(scenario)
  expect(() => faultCases(chat, { maxCases: 0 })).toThrow()
})
test('invalid version, redirect, origin and sizes rejected before serving', () => {
  for (const patch of [
    { schemaVersion: 2 },
    { upstream: 'https://invalid.invalid' },
    { id: 'a'.repeat(530000) },
    {
      steps: [
        {
          ...chat.steps[0],
          response: {
            ...chat.steps[0].response,
            status: 302,
            headers: { location: 'https://invalid.invalid' },
          },
        },
      ],
    },
  ]) {
    expect(() => faultCases({ ...chat, ...patch } as Fixture)).toThrow()
  }
})
test('callback cause retained before trigger', async () => {
  const problem = Error('synthetic-secret')
  const e = await withFault(options, async () => {
    throw problem
  }).catch((e) => e)
  expect(e).toBeInstanceOf(CaseError)
  expect(e.cause).toBe(problem)
  expect(e.result.verdict).toBe('NOT_TRIGGERED')
  expect(JSON.stringify(e.result)).not.toContain('synthetic-secret')
})
test('explicit assertion required', async () => {
  await expect(
    withFault(options, async (l) => {
      await send(l)
    }),
  ).rejects.toMatchObject({ result: { verdict: 'INCONCLUSIVE' } })
})
test('business failure after emission', async () => {
  await expect(
    withFault(options, async (l) => {
      await send(l)
      throw Error('bad')
    }),
  ).rejects.toMatchObject({ result: { verdict: 'FAIL' } })
})
test('out of order and wrong call ID rejected', async () => {
  const wrong = structuredClone(follow)
  Object.assign(wrong.messages[2], { tool_call_id: 'unexpected' })
  await expect(
    withFault({ fixture: agent }, async (l) => {
      await send(l, agent.steps[0].matcher)
      await send(l, wrong)
    }),
  ).rejects.toMatchObject({ result: { verdict: 'REPLAY_MISMATCH' } })
  for (const body of [follow, { ...follow, messages: [...follow.messages].reverse() }]) {
    await expect(
      withFault({ fixture: agent }, async (l) => {
        await send(l, body)
      }),
    ).rejects.toMatchObject({ result: { verdict: 'REPLAY_MISMATCH' } })
  }
})
test('no credential, query or body persisted, override headers not forwarded', async () => {
  const headers = {
    authorization: 'Bearer synthetic-secret',
    cookie: 'synthetic-secret',
    'x-forwarded-host': 'invalid.invalid',
    'x-aimock-strict': 'false',
  }
  const r = await withFault(options, async (l) => {
    expect((await send(l, text, undefined, headers)).status).toBe(429)
    l.markAssertionsPassed()
  })
  expect(JSON.stringify(r)).not.toMatch(/synthetic-secret|hello|Bearer|cookie/)
  const e = await withFault(options, async (l) => {
    await send(l, text, '/chat/completions?token=synthetic-secret', headers)
  }).catch((e) => e)
  expect(e.result.verdict).toBe('REPLAY_MISMATCH')
  expect(JSON.stringify(e.result)).not.toContain('synthetic-secret')
})
test('ports distinct, immutable fixture, journal isolated and ports closed', async () => {
  const urls = new Set<string>(),
    before = JSON.stringify(chat)
  await Promise.all(
    [0, 1].map(async (i) =>
      withFault({ fixture, scenario: faultCases(chat)[i] }, async (l) => {
        urls.add(l.baseURL)
        expect((await send(l)).status).toBe(i ? 503 : 429)
        l.journal.splice(0)
        expect(l.requestCount).toBe(1)
        expect(l.journal.length).toBeGreaterThan(1)
        l.markAssertionsPassed()
      }),
    ),
  )
  expect(urls.size).toBe(2)
  expect(JSON.stringify(chat)).toBe(before)
  for (const url of urls)
    await expect(
      new Promise((resolve, reject) =>
        new Socket()
          .on('error', reject)
          .connect(Number(new URL(url).port), '127.0.0.1', () => resolve(true)),
      ),
    ).rejects.toMatchObject({ code: 'ECONNREFUSED' })
})
test('deadline signals callback and stops server', async () => {
  let signal: AbortSignal | undefined
  await expect(
    withFault({ ...options, deadlineMs: 100 }, async (l) => {
      signal = l.signal
      await delay(200)
    }),
  ).rejects.toMatchObject({ result: { verdict: 'ERROR' } })
  expect(signal?.aborted).toBe(true)
})
test('failed startup still stopped', async () => {
  let stopped = false
  const adapter = {
    name: 'broken',
    async start() {
      throw Error('start')
    },
    async stop() {
      stopped = true
    },
    async read() {
      return ''
    },
    getJournal() {
      return 0
    },
  }
  await expect(withFault({ ...options, adapter }, async () => {})).rejects.toMatchObject({
    result: { verdict: 'ERROR' },
  })
  expect(stopped).toBe(true)
})
test('request count and body caps', async () => {
  for (const big of [true, false])
    await expect(
      withFault({ ...options, maxRequests: 1 }, async (l) => {
        if (big) await send(l, 'x'.repeat(140000))
        else {
          await send(l)
          await send(l)
        }
      }),
    ).rejects.toMatchObject({ result: { verdict: 'ERROR' } })
})
test('stale scenario refused', async () => {
  await expect(withFault({ fixture: agent, scenario }, async () => {})).rejects.toThrow(
    'stale scenario',
  )
})

test('output must remain in project', async () => {
  await expect(withFault({ ...options, output: '../escape' }, async () => {})).rejects.toThrow(
    'project paths only',
  )
})
test('adapter can decline a fault before startup', async () => {
  const adapter = {
    name: 'limited',
    capabilities: () => [],
    async start() {
      throw Error('must not start')
    },
    async stop() {},
    async read() {
      return ''
    },
    getJournal() {
      return 0
    },
  }
  await expect(withFault({ ...options, adapter }, async () => {})).rejects.toMatchObject({
    result: { verdict: 'UNSUPPORTED' },
  })
})
test('cleanup failures override a completed assertion', async () => {
  const adapter = {
    name: 'broken',
    async start() {},
    async stop() {
      throw Error('cleanup')
    },
    async read() {
      return JSON.stringify(chat.steps[0].response.json)
    },
    getJournal() {
      return 1
    },
  }
  await expect(
    withFault({ ...options, adapter }, async (lab) => {
      expect((await send(lab)).status).toBe(429)
      lab.markAssertionsPassed()
    }),
  ).rejects.toMatchObject({ result: { verdict: 'ERROR', flags: { emitted: true, marked: true } } })
})
