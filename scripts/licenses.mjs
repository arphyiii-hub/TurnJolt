import { readdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const packages = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages
const runtime = new Set()
function visit(p) {
  for (const name of Object.keys(packages[p].dependencies ?? {})) {
    const key = 'node_modules/' + name
    if (!runtime.has(key)) {
      runtime.add(key)
      visit(key)
    }
  }
}
visit('')
const rows = []
let notices =
  'TurnJolt — third-party dependencies\n\nDependency packages retain their own terms. Runtime license texts follow.\nDevelopment dependencies are not bundled. See docs/licenses/licenses.json for the lockfile inventory.\n'
for (const [path, meta] of Object.entries(packages)) {
  if (!path) continue
  const files = existsSync(path) ? readdirSync(path).filter((s) => /license|notice/i.test(s)) : []
  const name = path.split('node_modules/').pop()
  const item = {
    name,
    version: meta.version,
    license: meta.license,
    runtime: runtime.has(path),
    dev: !!meta.dev,
    peer: !!meta.peer,
    installed: existsSync(path),
    installScript: !!meta.hasInstallScript,
    files: {},
  }
  if (!meta.license || !meta.resolved.startsWith('https://registry.npmjs.org/')) throw Error(name)
  if (runtime.has(path)) notices += '\n' + name + ' ' + meta.version + ' (' + meta.license + ')\n'
  for (const file of files) {
    const text = readFileSync(path + '/' + file, 'utf8')
    item.files[file] = createHash('sha256').update(text).digest('hex')
    if (runtime.has(path)) notices += '\n' + text + '\n'
  }
  if (runtime.has(path) && !files.length) throw Error(name)
  rows.push(item)
}
const missing = rows.filter((r) => r.installed && !Object.keys(r.files).length)
for (const row of missing) {
  const path =
    row.name === 'std-env' && row.version === '4.3.0'
      ? 'docs/licenses/std-LICENSE.txt'
      : row.name === '@rolldown/binding-win32-x64-msvc' && row.version === '1.4.0'
        ? 'docs/licenses/rolldown-LICENSE.txt'
        : null
  if (!path) throw Error('Review new missing text ' + row.name)
  const bytes = readFileSync(path)
  row.supplement = { path, sha256: createHash('sha256').update(bytes).digest('hex') }
  notices += '\nDevelopment only · ' + row.name + ' ' + row.version + '\n' + bytes + '\n'
}
notices +=
  '\nSource checkout only · OpenAI Swarm (selected airline and framework files under external/airline/upstream, commit 6af0b4caf37dca4526dfd98e9fbd8ce36e7eeb22). Excluded from npm.\n' +
  readFileSync('external/airline/upstream/LICENSE', 'utf8') +
  '\n'
const extra = Object.entries(JSON.parse(readFileSync('external/package-lock.json')).packages)
  .filter(([p]) => p)
  .map(([p, m]) => {
    const files = Object.fromEntries(
      readdirSync('external/' + p)
        .filter((n) => /licen[sc]e|notice/i.test(n))
        .map((n) => [
          n,
          createHash('sha256')
            .update(readFileSync('external/' + p + '/' + n))
            .digest('hex'),
        ]),
    )
    if (!m.license) throw Error(p)
    return { path: p, version: m.version, license: m.license, files }
  })
writeFileSync('docs/licenses/vercel-licenses.json', JSON.stringify(extra, null, 2) + '\n')
console.log(
  'Vercel separate',
  extra.length,
  'missing texts',
  extra.filter((x) => !Object.keys(x.files).length).map((x) => x.path),
)
writeFileSync('THIRD_PARTY_NOTICES', notices)
writeFileSync('docs/licenses/licenses.json', JSON.stringify(rows, null, 2) + '\n')
console.log('lock entries', rows.length, 'installed', rows.filter((r) => r.installed).length)
for (const [id, items] of Object.entries(Object.groupBy(rows, (x) => x.license)))
  console.log(id, items.length)
console.log(
  'no separate license file',
  rows.filter((r) => r.installed && !Object.keys(r.files).length).map((r) => r.name),
)
