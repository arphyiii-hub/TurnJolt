import { localError } from './locale.js'
import {
  faultCases,
  hash,
  validate,
  type Body,
  type Fixture,
  type Kind,
  type Step,
} from './plan.js'
import { withFault, type Lab, type Options } from './index.js'

type Pair = readonly [Step['matcher'], Body | Body[], string?]
export function trace(...pairs: Pair[]): Fixture {
  const steps = pairs.map(
    ([matcher, reply, stepId], i): Step => ({
      matcher,
      stepId: stepId ?? 'turn-' + (i + 1),
      response: Array.isArray(reply) ? { events: reply } : { json: reply },
    }),
  )
  const fixture: Fixture = {
    schemaVersion: 1,
    provider: 'openai-chat',
    id: 'trace-' + hash(steps).slice(0, 12),
    steps,
  }
  validate(fixture)
  return structuredClone(fixture)
}

type Planner = NonNullable<Parameters<typeof faultCases>[1]>
type Run = (lab: Lab) => Promise<void>
type Session = Omit<Options, 'fixture' | 'scenario' | 'adapter'>
export function matrix(source: Fixture, options: Planner & Session = {}) {
  const fixture = structuredClone(source)
  const { kinds, steps, clientTimeoutMs, maxCases = 50, ...settings } = options
  if (!Number.isInteger(maxCases) || maxCases < 1 || maxCases > 320) throw localError('invalid maxCases')
  const plans = faultCases(fixture, { kinds, steps, clientTimeoutMs, maxCases: 320 })
  const eligible = plans.filter((p) => !p.applicabilityReason)
  const cases = eligible.slice(0, maxCases).map((scenario) => ({
    id: scenario.id,
    kind: scenario.fault.kind,
    stepId: scenario.fault.stepId,
    run: (callback: Run) => withFault({ ...settings, fixture, scenario }, callback),
  }))
  return Object.assign(cases, {
    excluded: plans.filter((p) => p.applicabilityReason),
    truncated: eligible.length - cases.length,
  })
}

export function inject(
  fixture: Fixture,
  kind: Kind | null,
  run: Run,
  options: Session & { step?: string; clientTimeoutMs?: number } = {},
) {
  const { step, clientTimeoutMs, ...settings } = options
  if (kind === null) return withFault({ ...settings, fixture }, run)
  const plans = faultCases(fixture, {
    kinds: [kind],
    steps: step !== undefined ? [step] : undefined,
    clientTimeoutMs,
  })
  const eligible = plans.filter((p) => !p.applicabilityReason)
  if (eligible.length > 1) throw localError('ambiguous target: specify step or use matrix')
  return withFault({ ...settings, fixture, scenario: eligible[0] ?? plans[0] }, run)
}
