import { canonical, type Body } from './plan.js'
const fields = new Set([
  'model',
  'messages',
  'tools',
  'stream',
  'role',
  'content',
  'tool_call_id',
  'tool_calls',
  'type',
  'id',
  'function',
  'name',
  'arguments',
  'parameters',
  'temperature',
  'max_tokens',
])
// Only schema field names and array positions can appear in a diagnostic.
export function difference(expected: unknown, actual: unknown, path = '$'): string | undefined {
  if (Object.is(expected, actual)) return
  if (Array.isArray(expected) && Array.isArray(actual)) {
    for (let i = 0; i < Math.min(expected.length, actual.length); i++) {
      const diff = difference(expected[i], actual[i], path + '[' + i + ']')
      if (diff) return diff
    }
    if (expected.length !== actual.length) return path + '.length'
    return
  }
  if (
    expected &&
    actual &&
    typeof expected === 'object' &&
    typeof actual === 'object' &&
    !Array.isArray(expected) &&
    !Array.isArray(actual)
  ) {
    for (const key of [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort()) {
      const next = path + '.' + (fields.has(key) ? key : '<field>')
      if (!Object.hasOwn(expected, key) || !Object.hasOwn(actual, key)) return next
      const diff = difference((expected as Body)[key], (actual as Body)[key], next)
      if (diff) return diff
    }
    return
  }
  if (canonical(expected) !== canonical(actual)) return path
}
