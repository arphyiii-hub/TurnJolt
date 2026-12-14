import assert from 'node:assert/strict'
import { faultCases, withFault } from 'turnjolt'
const matcher = { model: 'local', messages: [{ role: 'user', content: 'hello' }] }
const fixture = {
  schemaVersion: 1,
  provider: 'openai-chat',
  id: 'smoke',
  steps: [
    {
      stepId: 'reply',
      matcher,
      response: { json: { choices: [{ message: { role: 'assistant', content: 'ok' } }] } },
    },
  ],
}
const plans = faultCases(fixture, { clientTimeoutMs: 200 })
assert.equal(plans.filter((p) => !p.applicabilityReason).length, 5)
for (const scenario of [undefined, plans[0], plans[1]]) {
  const r = await withFault({ fixture, scenario }, async (lab) => {
    const response = await fetch(lab.baseURL + '/chat/completions', {
      method: 'POST',
      body: JSON.stringify(matcher),
      redirect: 'error',
    })
    assert.equal(response.status, !scenario ? 200 : scenario === plans[0] ? 429 : 503)
    await response.json()
    lab.markAssertionsPassed()
  })
  console.log(r.caseId, r.fault?.kind ?? 'baseline', r.verdict)
}
