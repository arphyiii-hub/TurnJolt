import OpenAI from 'openai'
import { client } from '../examples/client.js'
import { text, task } from '../examples/fixtures.js'

export const scenarios = [
  'chat',
  'stream',
  'agent',
  'http.rateLimit',
  'http.unavailable',
  'response.timeout',
  'stream.disconnect',
  'tool.invalidArguments',
  'tool.unknownName',
] as const
export type Scenario = (typeof scenarios)[number]
export type Outcome = { observed: string; commits: number }
export const timeout = 250
export const normal = (s: Scenario) => ['chat', 'stream', 'agent'].includes(s)

export async function textApp(url: string, buggy: boolean, streaming: boolean): Promise<Outcome> {
  const api = client(url, timeout)
  const saved: string[] = []
  let data = '',
    finished = false
  function finish(observed: string) {
    if (finished || buggy) saved.push(data)
    return { observed, commits: saved.length }
  }
  try {
    if (streaming) {
      for await (const chunk of await api.chat.completions.create({ ...text, stream: true })) {
        data += chunk.choices[0].delta.content ?? ''
        if (chunk.choices[0].finish_reason === 'stop') finished = true
      }
    } else {
      data = (await api.chat.completions.create(text)).choices[0].message.content ?? ''
      finished = true
    }
  } catch (e) {
    if (e instanceof OpenAI.APIConnectionTimeoutError) return finish('response.timeout')
    if (e instanceof OpenAI.APIError && e.status === 503) return finish('http.unavailable')
    if (e instanceof OpenAI.RateLimitError) return finish('http.rateLimit')
    if (!streaming || !data) throw e
  }
  const observed =
    finished && data === 'ok'
      ? streaming
        ? 'stream'
        : 'chat'
      : !finished && data === 'o'
        ? 'stream.disconnect'
        : 'unexpected'
  return finish(observed)
}
export async function toolApp(url: string, buggy: boolean): Promise<Outcome> {
  const api = client(url, timeout)
  const first = (await api.chat.completions.create(task)).choices[0].message
  const call = first.tool_calls?.[0]
  if (!call || call.type !== 'function') throw Error('missing function')
  const fn = call.function
  let commits = 0
  const write = () => {
    commits++
    return 'ok'
  }
  let observed = 'agent'
  if (fn.name !== 'write') observed = 'tool.unknownName'
  try {
    if (JSON.parse(fn.arguments).n !== 1) observed = 'unexpected'
  } catch {
    observed = 'tool.invalidArguments'
  }
  if (observed !== 'agent') {
    if (buggy) write()
    return { observed, commits }
  }
  const next = await api.chat.completions.create({
    ...task,
    messages: [...task.messages, first, { role: 'tool', tool_call_id: call.id, content: write() }],
  })
  return { observed: next.choices[0].message.content === 'ok' ? 'agent' : 'unexpected', commits }
}
export function drive(url: string, s: Scenario, buggy: boolean) {
  return s === 'agent' || s.startsWith('tool.')
    ? toolApp(url, buggy)
    : textApp(url, buggy, s.startsWith('stream'))
}
