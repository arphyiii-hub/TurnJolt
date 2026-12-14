import { localError, describe } from './locale.js'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { once } from 'node:events'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { Aimock, type Replay } from './adapter.js'
import { mutate } from './mutation.js'
import { safe } from './path.js'
import { setTimeout as delay } from 'node:timers/promises'
import { canonical, hash, validate, faultCases, type CasePlan, type Fixture } from './plan.js'
import { difference } from './diagnostics.js'
export * from './quick.js'
export * from './plan.js'
export * from './adapter.js'
export type Options = {
  fixture: Fixture
  scenario?: CasePlan
  output?: string
  testName?: string
  adapter?: Replay
  deadlineMs?: number
  maxRequests?: number
}
type Event = {
  requestId?: number
  sequence: number
  relativeMs: number
  type: string
  stepId?: string
  detail?: string
}
export interface Lab {
  baseURL: string
  caseId: string
  readonly requestCount: number
  readonly journal: Event[]
  expectTriggered(): void
  observe(name: string, expected: number | boolean, actual: number | boolean): void
  markAssertionsPassed(): void
  signal: AbortSignal
}
export class CaseError extends Error {
  constructor(
    readonly result: CaseResult,
    cause: unknown,
  ) {
    super(describe(result.verdict) + ' ' + result.caseId, { cause })
  }
}
export type CaseResult = Awaited<ReturnType<typeof withFault>>
export async function withFault(opts: Options, run: (lab: Lab) => Promise<void>) {
  if (
    opts.testName !== undefined &&
    (typeof opts.testName !== 'string' || opts.testName.length > 160)
  )
    throw localError('invalid test name')
  const dir = safe(opts.output ?? '.turnjolt')
  const f = structuredClone(opts.fixture),
    supplied = opts.scenario
  validate(f)
  if (supplied && supplied.baselineHash !== hash(f)) throw localError('stale scenario')
  const plan =
    supplied &&
    faultCases(f, {
      steps: [supplied.fault.stepId],
      kinds: [supplied.fault.kind],
      clientTimeoutMs: supplied.fault.params.clientTimeoutMs ?? undefined,
    })[0]
  if (supplied && (!plan || canonical(supplied) !== canonical(plan))) throw localError('stale scenario')
  const deadline = opts.deadlineMs ?? 10000,
    max = opts.maxRequests ?? 32
  if (
    !Number.isInteger(deadline) ||
    deadline < 20 ||
    deadline > 60000 ||
    !Number.isInteger(max) ||
    max < 1 ||
    max > 128
  )
    throw localError('invalid limits')
  const branch = f.recoveryBranches?.find(
    (b) => b.after === plan?.fault.stepId && b.kind === plan.fault.kind,
  )
  const steps = branch && plan ? [...f.steps.slice(0, plan.index + 1), ...branch.steps] : f.steps
  const fixtureHash = hash(f),
    caseId = plan?.id ?? hash([fixtureHash, 'normal'])
  const engine = opts.adapter ?? new Aimock()
  const start = performance.now(),
    events: Event[] = []
  const observations: { name: string; expected: number | boolean; actual: number | boolean }[] = []
  const log = (type: string, stepId?: string, detail?: string, requestId?: number) =>
    events.push({
      requestId,
      sequence: events.length + 1,
      relativeMs: Math.round(performance.now() - start),
      type,
      stepId,
      detail,
    })
  const controller = new AbortController(),
    signal = controller.signal
  let cursor = 0,
    count = 0,
    emitted = false,
    marked = false,
    failed = false,
    infra = false,
    miss = false,
    cause: unknown
  let baseURL = '',
    bytes = 0,
    completed = 0,
    armed = false
  const warnings: string[] = []
  let rejectSession: (e: Error) => void
  const stopped = new Promise<never>((_, reject) => {
    rejectSession = reject
  })
  const stop = (reason: string, error?: unknown) => {
    if (signal.aborted) return
    infra = true
    warnings.push(reason)
    cause ??= error
    controller.abort()
    rejectSession(localError(reason))
  }
  const pending = new Set<Promise<void>>()
  const timer = setTimeout(() => stop('deadline exceeded, callback may still run'), deadline)
  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const n = ++count
    if (n > max) {
      stop('request limit')
      res.destroy()
      return
    }
    const record = (type: string, stepId?: string, detail?: string) => log(type, stepId, detail, n)
    record('request.received', undefined, String(n))
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (Buffer.byteLength(body) > 131072) {
        stop('request size')
        return
      }
    }
    const step = steps[cursor]
    let parsed: unknown
    try {
      parsed = JSON.parse(body)
    } catch {}
    let mismatch: string | undefined
    if (req.method !== 'POST') mismatch = 'method'
    else if (req.url !== '/v1/chat/completions') mismatch = 'path'
    else if (req.headers.host !== new URL(baseURL).host || req.headers.origin !== undefined)
      mismatch = 'headers'
    else if (!step)
      mismatch = emitted ? 'undeclared recovery or extra request' : 'unexpected extra request'
    else if (parsed === undefined) mismatch = 'invalid request JSON'
    else if (canonical(parsed) !== canonical(step.matcher)) {
      const prior = steps.findIndex((s) => canonical(s.matcher) === canonical(parsed))
      const reason = prior < 0 ? 'body' : prior < cursor ? 'historical step' : 'out of order'
      mismatch = reason + ' ' + (difference(step.matcher, parsed) ?? '$')
    }
    if (mismatch) {
      miss = true
      record('match.miss', step?.stepId, mismatch)
      res.writeHead(409).end('{"error":{"message":"REPLAY_MISMATCH"}}')
      return
    }
    const index = cursor++,
      target = plan?.index === index
    record('match.success', step.stepId)
    if (branch && plan && index === plan.index + 1) record('branch.selected', step.stepId)
    const kind = target ? plan.fault.kind : undefined
    const emit = (detail: string) => {
      emitted = true
      record('fault.emitted', step.stepId, detail)
    }
    if (target) {
      armed = true
      record('fault.armed', step.stepId)
    }
    if (kind === 'connection.reset') {
      if (res.destroyed) return
      const closed = once(res, 'close')
      res.destroy()
      await closed
      emit('destroyed before headers')
      record('response.aborted', step.stepId)
      return
    }
    if (kind === 'response.timeout') {
      const clientTimeout = plan!.fault.params.clientTimeoutMs!
      const wait = clientTimeout + 150
      const begin = performance.now()
      const cancel = new AbortController()
      res.once('close', () => cancel.abort())
      await delay(wait, undefined, { signal: AbortSignal.any([signal, cancel.signal]) }).catch(
        () => {},
      )
      if (signal.aborted) return
      const ms = Math.round(performance.now() - begin)
      // Client timers start before request parsing. Allow up to 5 ms for loopback transit.
      if (ms >= clientTimeout - 5) emit('withheld ' + ms + 'ms, peer closed=' + res.destroyed)
      if (res.destroyed) {
        record('response.aborted', step.stepId)
        return
      }
    }
    const wire = await engine.read(index, !!step.matcher.stream, signal)
    record(
      'engine.completed',
      step.stepId,
      'journal=' + engine.getJournal() + ' baseline=' + hash(wire).slice(0, 16),
    )
    const { data, status, stream, detail } = mutate(steps, index, kind, wire)
    bytes += Buffer.byteLength(data)
    if (bytes > 1048576) {
      stop('response size')
      return
    }
    if (res.destroyed) {
      record('response.aborted', step.stepId)
      return
    }
    if (kind === 'stream.disconnect') res.setHeader('Connection', 'close')
    res.on('close', () => {
      if (!res.writableFinished) record('response.aborted', step.stepId)
    })
    res.on('finish', () => {
      if (signal.aborted) return
      completed++
      if (target && kind !== 'response.timeout') emit(detail)
      record('response.completed', step.stepId, String(status))
    })
    res
      .writeHead(status, { 'content-type': stream ? 'text/event-stream' : 'application/json' })
      .end(data)
  }
  const server = createServer((req, res) => {
    const p = handle(req, res).catch((e) => {
      stop('handler error', e)
      res.destroy()
    })
    pending.add(p)
    void p.finally(() => pending.delete(p))
  })
  const expectTriggered = () => {
    if (!emitted) throw localError('NOT_TRIGGERED')
  }
  const unsupported =
    plan?.applicabilityReason ??
    (plan && engine.capabilities && !engine.capabilities().includes(plan.fault.kind)
      ? 'adapter does not support this fault'
      : null)
  async function session() {
    if (unsupported) {
      warnings.push(unsupported)
      return
    }
    await engine.start(steps)
    if (signal.aborted) {
      await engine.stop()
      return
    }
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const addr = server.address()
    if (!addr || typeof addr === 'string') throw localError('bind')
    baseURL = 'http://127.0.0.1:' + addr.port + '/v1'
    log('session.start')
    if (plan) log('fault.planned', plan.fault.stepId, plan.fault.kind)
    try {
      await run({
        baseURL,
        caseId,
        signal,
        get requestCount() {
          return count
        },
        get journal() {
          return structuredClone(events)
        },
        expectTriggered,
        observe(name, expected, actual) {
          if (
            !/^[A-Za-z0-9_.-]{1,40}$/.test(name) ||
            observations.length >= 32 ||
            ![expected, actual].every((v) => typeof v === 'boolean' || Number.isFinite(v))
          )
            throw localError('invalid observation')
          observations.push({ name, expected, actual })
          log('client.observed', undefined, name)
        },
        markAssertionsPassed() {
          marked = true
        },
      })
    } catch (e) {
      failed = true
      cause ??= e
    }
    await Promise.all(pending)
  }
  try {
    await Promise.race([session(), stopped])
  } catch (e) {
    infra = true
    cause ??= e
  } finally {
    clearTimeout(timer)
    controller.abort()
    let guard: NodeJS.Timeout | undefined
    try {
      const cleanup = async () => {
        if (server.listening) {
          const closed = once(server, 'close')
          server.close()
          server.closeAllConnections()
          await closed
        }
        await Promise.all(pending)
        if (!unsupported) await engine.stop()
      }
      await Promise.race([
        cleanup(),
        new Promise((_, reject) => {
          guard = setTimeout(() => reject(localError('cleanup')), 1500)
        }),
      ])
    } catch (e) {
      infra = true
      cause ??= e
      warnings.push('cleanup failed')
    } finally {
      clearTimeout(guard)
    }
  }
  if (
    branch?.required &&
    emitted &&
    !miss &&
    (cursor < steps.length ||
      !events.some((e) => e.type === 'response.completed' && e.stepId === steps.at(-1)?.stepId))
  ) {
    miss = true
    log('match.miss', steps[cursor]?.stepId ?? steps.at(-1)?.stepId, 'required recovery incomplete')
  }
  const incomplete = !plan && completed > 0 && completed < steps.length
  const conflict = marked && !failed && observations.some((o) => o.actual !== o.expected)
  if (incomplete) warnings.push('baseline trace incomplete')
  if (conflict) warnings.push('observations conflict with pass marker')
  const assertionOutcome = failed ? 'failed' : marked ? 'passed' : 'not_observed'
  log('assertion.observed', undefined, assertionOutcome)
  log('session.closed')
  const verdict = infra
    ? 'ERROR'
    : unsupported
      ? 'UNSUPPORTED'
      : miss
        ? 'REPLAY_MISMATCH'
        : (plan ? !emitted : completed === 0)
          ? 'NOT_TRIGGERED'
          : failed
            ? 'FAIL'
            : !marked || incomplete || conflict
              ? 'INCONCLUSIVE'
              : 'PASS'
  const result = {
    schemaVersion: 1,
    caseId,
    fixtureHash,
    engine: engine.name,
    sdkVersion: '0.1.0-beta.1',
    baselineSteps: f.steps.map((s) => s.stepId),
    observations,
    mismatch: events.find((e) => e.type === 'match.miss')?.detail,
    testName: opts.testName ?? 'case',
    verdict,
    fault: plan?.fault,
    faultEvidence: unsupported
      ? 'unsupported'
      : plan
        ? emitted
          ? 'emitted'
          : 'not_triggered'
        : 'baseline',
    flags: { infra, miss, failed, marked, armed, emitted },
    assertionOutcome,
    divergence: miss,
    durationMs: Math.round(performance.now() - start),
    limits: { deadline, maxRequests: max, requestBytes: 131072, responseBytes: 1048576 },
    warnings,
    assertionError: failed
      ? cause instanceof Error && cause.name === 'AssertionError'
        ? 'AssertionError'
        : 'callback threw'
      : undefined,
    evidenceRefs: events.filter((e) => e.type === 'fault.emitted').map((e) => e.sequence),
    events,
  }
  try {
    await mkdir(dir, { recursive: true })
    const path = join(dir, caseId + '-' + randomUUID() + '.json')
    await writeFile(path + '.tmp', JSON.stringify(result, null, 2), { flag: 'wx' })
    await rename(path + '.tmp', path)
  } catch (error) {
    result.flags.infra = true
    result.verdict = 'ERROR'
    result.warnings.push('could not persist JSON')
    throw new CaseError(result, cause === undefined ? error : new AggregateError([cause, error]))
  }
  if (verdict !== 'PASS') throw new CaseError(result, cause)
  return result
}
