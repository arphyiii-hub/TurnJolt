import { localError } from './locale.js'
import { calls, canonical, hash, toolNames, type Step, type Kind } from './plan.js'

export function mutate(steps: Step[], i: number, kind: Kind | undefined, wire: string) {
  const step = steps[i],
    expected = step.response
  let status = 200,
    data = wire,
    detail = 'normal'
  const stream = !!expected.events
  if (expected.events) {
    const frames = wire
      .trim()
      .split(/\r?\n\r?\n/)
      .map((line) => line.replace(/^data: */, ''))
    if (
      frames.pop() !== '[DONE]' ||
      canonical(frames.map((s) => JSON.parse(s))) !== canonical(expected.events)
    )
      throw localError('SSE drift')
    if (kind === 'stream.disconnect') {
      data = 'data: ' + frames[0] + '\n\n'
      detail = 'events=1 done=false'
    }
  } else {
    const json = JSON.parse(wire)
    if (canonical(json) !== canonical(expected.json)) throw localError('JSON drift')
    if (kind === 'response.invalidJson') {
      data = '{"choices":['
      detail = 'invalid JSON'
    }
    if (kind === 'agent.repeatLoop') {
      data = JSON.stringify(steps[i - 1].response.json)
      detail = 'repeat previous calls once, same IDs'
    }
    if (kind?.startsWith('tool.')) {
      const list = calls(json),
        first = list[0]
      if (kind === 'tool.invalidArguments') {
        first.function.arguments = '{'
        detail = 'invalid arguments at call 0'
      }
      if (kind === 'tool.unknownName') {
        let name = 'unknown'
        while (toolNames(step).includes(name)) name += '_'
        first.function.name = name
        detail = 'unlisted name at call 0'
      }
      if (kind === 'tool.duplicateCall') {
        const copy = structuredClone(first)
        while (list.some((c) => c.id === copy.id)) copy.id += '_2'
        list.push(copy)
        detail = 'distinct ID calls=' + list.length
      }
      data = JSON.stringify(json)
    }
  }
  if (kind === 'http.rateLimit' || kind === 'http.unavailable') {
    status = kind === 'http.rateLimit' ? 429 : 503
    data = JSON.stringify({ error: { message: 'simulated ' + status } })
    detail = 'HTTP ' + status
  }
  return {
    data,
    status,
    stream: stream && status === 200,
    detail: detail + ' bytes=' + Buffer.byteLength(data) + ' hash=' + hash(data).slice(0, 16),
  }
}
