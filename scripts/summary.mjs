import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const archived = process.argv[2] === '--archive'
const dir = archived ? 'benchmarks/archive/' : '.turnjolt/measurements/'
const read = (f) => readFileSync(f, 'utf8')
const loc = (text) =>
  text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('//')).length
const groups = ['aimock', 'mock', 'http', 'turnjolt']
const runs = []
for (const file of readdirSync(dir).filter((n) => n.endsWith('.ndjson'))) {
  const rows = read(dir + file)
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
  if (file.startsWith('diagnostics-')) {
    for (const name of groups) {
      const r = rows.filter((row) => row.name === name)
      const tally = (mode) => r.filter((x) => x.mode === mode && x.valid).length
      const misses = r.filter((x) => x.miss)
      runs.push({
        file,
        name,
        total: r.length,
        valid: r.filter((x) => x.valid).length,
        match: tally('match'),
        noRequest: tally('no-request'),
        wrongModel: tally('wrong-model'),
        wrongHistory: tally('wrong-history'),
        misses: misses.length,
        withField: misses.filter((x) => x.reason?.includes('$.')).length,
        source: r[0]?.source,
      })
    }
    continue
  }
  const name = rows[0].name
  assert(rows.every((r) => r.name === name))
  const normals = ['chat', 'agent', 'stream']
  const good = rows.filter((r) => r.valid)
  const keys = new Set(rows.map((r) => [r.s, r.repeat, r.buggy].join('/')))
  const unique = new Set(rows.map((r) => JSON.stringify([r.buggy, r.trace])))
  runs.push({
    file,
    name,
    total: rows.length,
    complete: keys.size === 180 && rows.length === 180,
    valid: good.length,
    observations: rows.filter((r) => !normals.includes(r.s) && r.s === r.observed?.observed).length,
    baseline: good.filter((r) => normals.includes(r.s)).length,
    detected: good.filter((r) => r.verdict === 'FAIL').length,
    falsePositive: rows.filter((r) => r.expected === 'PASS' && r.verdict === 'FAIL').length,
    traceVariants: unique.size,
    totalMs: +rows.reduce((a, r) => a + r.ms, 0).toFixed(2),
  })
}
const first = read('benchmarks/cost.test.ts')
const costs = {}
const diag = read('benchmarks/diagnostics.test.ts')
for (const name of [...groups, 'legacy']) {
  const code = read(
    'benchmarks/' + (name === 'turnjolt' ? 'quick' : name === 'legacy' ? 'turnjolt' : name) + '.ts',
  )
  const snippet = first.split("test('" + name + "'")[1].split('\ntest(')[0]
  const initial = loc(snippet) + (name === 'http' ? 2 : 1)
  const driver = loc(code)
  const samples = read('examples/fixtures.ts')
  const definitions = samples.slice(
    samples.indexOf('export const chat:'),
    samples.indexOf('export function target'),
  )
  const routing = samples.slice(samples.indexOf('export function target'))
  const entries = name === 'legacy' ? 1 + loc(definitions) + loc(routing) : 0
  const dedicated =
    name === 'legacy'
      ? 1 + loc(definitions)
      : name === 'turnjolt'
        ? code.split('\n').filter((line) => line.includes('= trace(')).length
        : 0
  const extra = code.match(/[^\n]*s === 'http\.unavailable'[^\n]*\n[^\n]+/)?.[0] ?? ''
  const total = driver + entries
  costs[name] = {
    initial,
    driver,
    additionalLinesOutsideDriver: entries,
    fixtureDefinitionsIncluded: dedicated,
    total,
    marginal503: loc(extra),
    diagnosticBlock:
      name === 'legacy'
        ? null
        : loc(diag.split('async ' + name + '(run)')[1].split('\n  },')[0]) + 1,
  }
}
const best = Math.min(...groups.slice(0, 3).map((name) => costs[name].total))
const metrics = {
  command: 'npm run bench',
  node: process.version,
  platform: process.platform,
  firstAuthorMinutes: null,
  costs,
  reductionVsBest: 1 - costs.turnjolt.total / best,
  reductionVsLegacy: 1 - costs.turnjolt.total / costs.legacy.total,
  runs,
}
if (archived) {
  const saved = JSON.parse(read(dir + 'summary.json'))
  assert.deepEqual(costs, saved.costs)
  const sorted = rows => rows.slice().sort((a,b) => a.file.localeCompare(b.file) || a.name.localeCompare(b.name))
  assert.deepEqual(sorted(runs), sorted(saved.runs))
  console.log('Archived costs and all complete and interrupted runs verified')
} else writeFileSync(dir + 'summary.json', JSON.stringify(metrics, null, 2) + '\n')
console.log(JSON.stringify(costs))
for (const r of runs)
  console.log(r.file.slice(0, 16), r.name, r.total, r.valid, r.totalMs ?? r.withField)
