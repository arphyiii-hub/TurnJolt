import OpenAI from 'openai'
import { test, expect } from 'vitest'
import { faultCases, withFault, kinds, type Lab, type Fixture } from '../src/index.js'
import { target, chat, stream, agent } from '../examples/fixtures.js'
import { client } from '../examples/client.js'
const output = process.env.TURNJOLT_MATRIX || '.turnjolt'
const post = (lab: Lab, body: unknown) =>
  fetch(lab.baseURL + '/chat/completions', {
    method: 'POST',
    body: JSON.stringify(body),
    redirect: 'error',
  })
for (const fixture of [chat, stream, agent]) {
  test('baseline ' + fixture.id, async () => {
    await withFault({ fixture, output, testName: 'normal-' + fixture.id }, async (lab) => {
      for (const step of fixture.steps) {
        const response = await post(lab, step.matcher)
        if (step.response.json) expect(await response.json()).toEqual(step.response.json)
        else
          expect(
            (await response.text())
              .trim()
              .split(/\r?\n\r?\n/)
              .map((s) => s.slice(6)),
          ).toEqual([...step.response.events.map((e) => JSON.stringify(e)), '[DONE]'])
      }
      lab.markAssertionsPassed()
    })
  })
}
for (const kind of kinds) {
  const { fixture, step } = target(kind)
  const [scenario] = faultCases(fixture, {
    kinds: [kind],
    steps: [step.stepId],
    clientTimeoutMs: 200,
  })
  const opts = { fixture, scenario, output, testName: kind }
  test(kind + ' wire', async () => {
    const r = await withFault(opts, async (lab) => {
      if (kind === 'agent.repeatLoop') await (await post(lab, fixture.steps[0].matcher)).json()
      if (kind === 'response.timeout' || kind === 'connection.reset') {
        await expect(
          // The client clock starts before the gateway arms the fault. Give transit
          // 75 ms while still requiring 200 ms withheld and an actual client timeout.
          client(lab.baseURL, kind === 'response.timeout' ? 275 : 200).chat.completions.create({
            model: 'local',
            messages: [{ role: 'user', content: 'hello' }],
          }),
        ).rejects.toBeInstanceOf(
          kind === 'response.timeout'
            ? OpenAI.APIConnectionTimeoutError
            : OpenAI.APIConnectionError,
        )
      } else {
        const res = await post(lab, step.matcher)
        if (kind === 'http.rateLimit' || kind === 'http.unavailable')
          expect(res.status).toBe(kind === 'http.rateLimit' ? 429 : 503)
        else if (kind === 'response.invalidJson') await expect(res.json()).rejects.toThrow()
        else if (kind === 'stream.disconnect')
          expect(await res.text()).toBe(
            'data: ' + JSON.stringify(step.response.events![0]) + '\n\n',
          )
        else {
          const calls = (await res.json()).choices[0].message.tool_calls
          if (kind === 'tool.invalidArguments')
            expect(() => JSON.parse(calls[0].function.arguments)).toThrow()
          if (kind === 'tool.unknownName') expect(calls[0].function.name).not.toBe('write')
          if (kind === 'tool.duplicateCall') {
            expect(calls).toHaveLength(2)
            expect(calls[1].function).toEqual(calls[0].function)
            expect(calls[1].id).not.toBe(calls[0].id)
          }
          if (kind === 'agent.repeatLoop') expect(calls[0].id).toBe('call_1')
        }
      }
      lab.markAssertionsPassed()
    })
    expect(r.evidenceRefs).toHaveLength(1)
    if (kind === 'response.timeout') {
      const event = r.events[r.evidenceRefs[0] - 1]
      expect(event.type).toBe('fault.emitted')
      const held = /^withheld (\d+)ms, peer closed=true$/.exec(event.detail ?? '')
      expect(Number(held?.[1])).toBeGreaterThanOrEqual(200)
    }
  })
  test(kind + ' missed', async () => {
    await expect(
      withFault(opts, async (lab) => {
        lab.markAssertionsPassed()
      }),
    ).rejects.toMatchObject({ result: { verdict: 'NOT_TRIGGERED' } })
  })
}
test('unsupported reasons are preserved', async () => {
  const plans = faultCases(chat)
  expect(plans.filter((p) => p.applicabilityReason)).toHaveLength(6)
  await expect(
    withFault({ fixture: chat, scenario: plans[4], output }, async () => {}),
  ).rejects.toMatchObject({ result: { verdict: 'UNSUPPORTED' } })
})
test('explicit recovery only', async () => {
  const fixture: Fixture = {
    ...chat,
    recoveryBranches: [
      { after: 'answer', kind: 'http.rateLimit', steps: [{ ...chat.steps[0], stepId: 'retry' }] },
    ],
  }
  for (const f of [fixture, chat]) {
    const run = withFault({ fixture: f, scenario: faultCases(f)[0] }, async (lab) => {
      expect((await post(lab, chat.steps[0].matcher)).status).toBe(429)
      expect((await post(lab, chat.steps[0].matcher)).status).toBe(200)
      lab.markAssertionsPassed()
    })
    if (f === fixture)
      expect((await run).events.some((e) => e.type === 'branch.selected')).toBe(true)
    else
      await expect(run).rejects.toMatchObject({
        result: { verdict: 'REPLAY_MISMATCH', flags: { failed: true, emitted: true } },
      })
  }
})
