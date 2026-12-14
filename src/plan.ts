import { localError } from './locale.js'
import { createHash } from 'node:crypto'
import { Ajv } from 'ajv'
import schema from './fixture.schema.json' with { type: 'json' }
const valid = new Ajv({ ownProperties: true }).compile(schema)
export const kinds = [
  'http.rateLimit',
  'http.unavailable',
  'response.timeout',
  'connection.reset',
  'stream.disconnect',
  'response.invalidJson',
  'tool.invalidArguments',
  'tool.unknownName',
  'tool.duplicateCall',
  'agent.repeatLoop',
] as const
export type Kind = (typeof kinds)[number]
export type Body = Record<string, unknown>
export type Step = {
  stepId: string
  matcher: Body & { model: string; messages: Body[]; tools?: Body[]; stream?: boolean }
  response: { json: Body; events?: never } | { events: Body[]; json?: never }
}
export type Fixture = {
  schemaVersion: 1
  provider: 'openai-chat'
  id: string
  steps: Step[]
  recoveryBranches?: { after: string; kind: Kind; steps: Step[]; required?: boolean }[]
}
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
  if (v && typeof v === 'object')
    return (
      '{' +
      Object.keys(v)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical((v as Body)[k]))
        .join(',') +
      '}'
    )
  return JSON.stringify(v)
}
export const hash = (value: unknown) => createHash('sha256').update(canonical(value)).digest('hex')
type Call = { id: string; type: 'function'; function: { name: string; arguments: string } }
export function calls(json: Body | undefined): Call[] {
  const message = (json?.choices as { message: { tool_calls?: Call[] } }[] | undefined)?.[0]
    ?.message
  return message?.tool_calls ?? []
}
export function validate(f: Fixture) {
  const json = JSON.stringify(f, (_, v) => {
    if (
      v === undefined ||
      typeof v === 'function' ||
      typeof v === 'symbol' ||
      (typeof v === 'number' && !Number.isFinite(v))
    )
      throw localError('expected JSON')
    return v
  })
  if (Buffer.byteLength(json) > 524288 || !valid(f) || canonical(f) !== canonical(JSON.parse(json)))
    throw localError('invalid fixture')
  const ids = new Set(),
    routes = new Set()
  for (const s of [...f.steps, ...(f.recoveryBranches ?? []).flatMap((b) => b.steps)]) {
    if (ids.has(s.stepId) || !!s.matcher.stream !== !!s.response.events) throw localError('invalid step')
    ids.add(s.stepId)
    const list = calls(s.response.json)
    if (!Array.isArray(list) || new Set(list.map((c) => c.id)).size !== list.length)
      throw localError('invalid calls')
    for (const c of list) {
      if (
        c.type !== 'function' ||
        typeof c.id !== 'string' ||
        !c.id ||
        typeof c.function.name !== 'string' ||
        !c.function.name ||
        typeof c.function.arguments !== 'string'
      )
        throw localError('invalid call')
      JSON.parse(c.function.arguments)
    }
  }
  for (const b of f.recoveryBranches ?? []) {
    const key = b.after + '/' + b.kind
    if (routes.has(key) || !kinds.includes(b.kind) || !f.steps.some((s) => s.stepId === b.after))
      throw localError('invalid recovery')
    routes.add(key)
  }
}
export const toolNames = (s: Step) => (s.matcher.tools ?? []).map((t) => (t.function as Body).name)
function followsTool(previous: Step, next: Step) {
  const past = previous.matcher.messages
  const messages = next.matcher.messages
  const assistant = messages[past.length]
  const prior = calls(previous.response.json)
  const results = messages.slice(past.length + 1)
  return (
    canonical(past) === canonical(messages.slice(0, past.length)) &&
    assistant?.role === 'assistant' &&
    canonical(assistant.tool_calls) === canonical(prior) &&
    results.length === prior.length &&
    prior.every((c) => results.some((r) => r.role === 'tool' && r.tool_call_id === c.id))
  )
}
function reason(f: Fixture, i: number, k: Kind, timeout?: number) {
  const s = f.steps[i]
  if (k === 'response.timeout' && !timeout) return 'set clientTimeoutMs'
  if (k === 'stream.disconnect' && (s.response.events?.length ?? 0) < 2)
    return 'need two SSE events'
  if (k === 'response.invalidJson' && !s.response.json) return 'requires JSON'
  if (k.startsWith('tool.') && !calls(s.response.json).length) return 'requires nonstream tool call'
  if (k === 'tool.unknownName' && !toolNames(s).includes(calls(s.response.json)[0].function.name))
    return 'requires a known tool in the original request'
  if (
    k === 'agent.repeatLoop' &&
    (!i ||
      !s.response.json ||
      calls(s.response.json).length ||
      !calls(f.steps[i - 1].response.json).length ||
      !followsTool(f.steps[i - 1], s))
  )
    return 'requires tool result then final JSON'
  return null
}
export function faultCases(
  f: Fixture,
  options: {
    kinds?: readonly Kind[]
    steps?: string[]
    maxCases?: number
    clientTimeoutMs?: number
  } = {},
) {
  validate(f)
  const timeout = options.clientTimeoutMs
  if (timeout !== undefined && (!Number.isInteger(timeout) || timeout < 20 || timeout > 5000))
    throw localError('invalid timeout')
  if (
    options.kinds?.some((k) => !kinds.includes(k)) ||
    options.steps?.some((id) => !f.steps.some((s) => s.stepId === id))
  )
    throw localError('unknown filter')
  const baselineHash = hash(f)
  const plans = f.steps.flatMap((step, index) =>
    kinds
      .filter(
        (k) =>
          (!options.kinds || options.kinds.includes(k)) &&
          (!options.steps || options.steps.includes(step.stepId)),
      )
      .map((kind) => {
        const fault = {
          kind,
          stepId: step.stepId,
          occurrence: 1,
          faultId: 'FT' + String(kinds.indexOf(kind) + 1).padStart(2, '0'),
        }
        const spec = {
          ...fault,
          params: kind === 'response.timeout' ? { clientTimeoutMs: timeout ?? null } : {},
        }
        const applicabilityReason = reason(f, index, kind, timeout)
        return {
          id: hash([baselineHash, spec, 1]),
          baselineHash,
          fixtureId: f.id,
          fault: spec,
          index,
          applicabilityReason,
          plannedTrigger: step.stepId,
          requiredCapabilities: [kind],
        }
      }),
  )
  const max = options.maxCases ?? 50
  if (!Number.isInteger(max) || max < 1 || max > 320) throw localError('invalid maxCases')
  return Object.assign(plans.slice(0, max), { truncated: Math.max(0, plans.length - max) })
}
export type CasePlan = ReturnType<typeof faultCases>[number]
