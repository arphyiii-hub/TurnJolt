import { existsSync, realpathSync } from 'node:fs'
import { relative, resolve, isAbsolute, dirname } from 'node:path'

export function safe(path: string) {
  const full = resolve(path)
  function check(p: string) {
    const rel = relative(process.cwd(), p)
    if (
      rel.startsWith('..') ||
      isAbsolute(rel) ||
      /(^|[\\/])(\.git|node_modules)([\\/]|$)/i.test(rel)
    )
      throw Error('project paths only')
  }
  check(full)
  let existing = full
  while (!existsSync(existing)) {
    if (dirname(existing) === existing) throw Error('invalid directory')
    existing = dirname(existing)
  }
  check(realpathSync(existing))
  return full
}
