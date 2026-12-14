import type { Fixture, Kind } from '../src/index.js'
export const messages = [{ role: 'user' as const, content: 'hello' }]
export const text = { model: 'local', messages }
export const tools = [
  {
    type: 'function' as const,
    function: {
      name: 'write',
      parameters: { type: 'object', properties: { n: { type: 'integer' } } },
    },
  },
]
export const task = { ...text, tools }
export const call = {
  id: 'call_1',
  type: 'function' as const,
  function: { name: 'write', arguments: '{"n":1}' },
}
export const assistant = { role: 'assistant' as const, content: null, tool_calls: [call] }
export const follow = {
  ...task,
  messages: [
    ...messages,
    assistant,
    { role: 'tool' as const, tool_call_id: call.id, content: 'ok' },
  ],
}
export const answer = {
  choices: [{ index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }],
}
export const toolAnswer = {
  choices: [{ index: 0, message: assistant, finish_reason: 'tool_calls' }],
}
export const events = ['o', 'k', ''].map((content, i) => ({
  choices: [{ index: 0, delta: { content }, finish_reason: i === 2 ? 'stop' : null }],
}))
export const chat: Fixture = {
  schemaVersion: 1,
  provider: 'openai-chat',
  id: 'chat',
  steps: [{ stepId: 'answer', matcher: text, response: { json: answer } }],
}
export const stream: Fixture = {
  ...chat,
  id: 'stream',
  steps: [{ stepId: 'tokens', matcher: { ...text, stream: true }, response: { events } }],
}
export const agent: Fixture = {
  ...chat,
  id: 'agent',
  steps: [
    { stepId: 'choose', matcher: task, response: { json: toolAnswer } },
    { stepId: 'finish', matcher: follow, response: { json: answer } },
  ],
}
export function target(kind: Kind) {
  const fixture =
    kind.startsWith('tool.') || kind.startsWith('agent.')
      ? agent
      : kind === 'stream.disconnect'
        ? stream
        : chat
  return { fixture, step: fixture.steps[kind === 'agent.repeatLoop' ? 1 : 0] }
}
