import { expect, test } from 'vitest'
import { isDeepStrictEqual } from 'node:util'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { appendFileSync, mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { LLMock } from '@copilotkit/aimock'
import { createMockLLM, faults } from 'mock-llm'
import { inject, trace, CaseError } from '../src/index.js'
import { text, answer } from '../examples/fixtures.js'

type Probe = (url: string) => Promise<void>
type Signal = {
  requests: number
  matched: number
  miss: boolean
  emitted: boolean
  reason?: string
  verdict?: string
}
const matches = (body: unknown) => isDeepStrictEqual(body, text)
const dir = '.turnjolt/measurements'
mkdirSync(dir, { recursive: true })
const file = dir + '/diagnostics-' + randomUUID() + '.ndjson'
const probes: Record<string, (run: Probe) => Promise<Signal>> = {
  async aimock(run) {
    const m = new LLMock({ host: '127.0.0.1', port: 0, strict: true })
    m.addFixture({
      match: { predicate: (_, sent) => matches(sent?.body) },
      response: { error: { message: 'limited' }, status: 429 },
    })
    try {
      await run((await m.start()) + '/v1')
      const entries = m.getRequests(),
        hits = entries.filter((e) => e.response.fixture)
      return {
        requests: entries.length,
        matched: hits.length,
        miss: hits.length !== entries.length,
        emitted: hits.some((e) => e.response.status === 429),
      }
    } finally {
      await m.stop()
    }
  },
  async mock(run) {
    const m = await createMockLLM({ host: '127.0.0.1', port: 0, strict: true })
    try {
      m.when({ where: (r) => matches(r.raw) }).fail(faults.rateLimit())
      await run(m.urls.openai)
      const entries = m.journal.all()
      return {
        requests: entries.length,
        matched: entries.filter((e) => !e.unmatched).length,
        miss: entries.some((e) => e.unmatched),
        emitted: entries.some((e) => e.status === 429),
      }
    } finally {
      await m.stop()
    }
  },
  async http(run) {
    const e = { requests: 0, matched: 0, miss: false, emitted: false }
    const server = createServer(async (req, res) => {
      let body = ''
      for await (const chunk of req) body += chunk
      e.requests++
      if (!matches(JSON.parse(body))) {
        e.miss = true
        res.writeHead(409).end()
        return
      }
      e.matched++
      res.on('finish', () => {
        e.emitted = true
      })
      res.writeHead(429).end()
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    try {
      if (address && typeof address !== 'string')
        await run('http://127.0.0.1:' + address.port + '/v1')
      return e
    } finally {
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
  },
  async turnjolt(run) {
    const r = await inject(trace([text, answer]), 'http.rateLimit', async (lab) => {
      await run(lab.baseURL)
      lab.markAssertionsPassed()
    }).catch((e) => {
      if (e instanceof CaseError) return e.result
      throw e
    })
    return {
      requests: r.events.filter((e) => e.type === 'request.received').length,
      matched: r.events.filter((e) => e.type === 'match.success').length,
      miss: r.divergence,
      emitted: r.flags.emitted,
      reason: r.mismatch,
      verdict: r.verdict,
    }
  },
}
for (const [name, driver] of Object.entries(probes)) {
  for (const mode of ['match', 'no-request', 'wrong-model', 'wrong-history']) {
    test(name + ' / ' + mode, async () => {
      for (let i = 0; i < 10; i++) {
        let status = 0
        const signal = await driver(async (url) => {
          if (mode === 'no-request') return
          const body =
            mode === 'wrong-model'
              ? { ...text, model: 'other' }
              : mode === 'wrong-history'
                ? { ...text, messages: [{ role: 'system', content: 'earlier' }, ...text.messages] }
                : text
          const r = await fetch(url + '/chat/completions', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
            redirect: 'error',
            signal: AbortSignal.timeout(1500),
          })
          status = r.status
          await r.text()
        })
        const inferred = signal.miss
          ? 'REPLAY_MISMATCH'
          : !signal.emitted
            ? 'NOT_TRIGGERED'
            : 'PASS'
        const expected =
          mode === 'match' ? 'PASS' : mode === 'no-request' ? 'NOT_TRIGGERED' : 'REPLAY_MISMATCH'
        const verdict = signal.verdict ?? inferred
        const valid =
          verdict === expected &&
          signal.emitted === (status === 429) &&
          signal.requests === Number(mode !== 'no-request')
        appendFileSync(
          file,
          JSON.stringify({
            name,
            mode,
            i,
            status,
            ...signal,
            verdict,
            source: signal.verdict ? 'SDK' : 'helper',
            valid,
          }) + '\n',
        )
        expect(valid).toBe(true)
      }
    })
  }
}
