import { labels } from './report-labels.js'
import { localError, language, explanation } from './locale.js'
import { Ajv } from 'ajv'
import { readdir, readFile, stat, mkdir, writeFile, rename } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import schema from './result.schema.json' with { type: 'json' }
import type { CaseResult } from './index.js'
import { kinds } from './plan.js'
const valid = new Ajv().compile(schema)
const esc = (v: unknown) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const label = (key: keyof typeof labels) => `<span data-label="${esc(key)}">${esc(key)}</span>`
// Keep diagnostics verbatim and add context only for known system reasons.
function hint(reason?: string) {
  const help = explanation(reason?.split(' $')[0] ?? '')
  return help ? `<span class="hint" lang="zh-CN"> ${esc(help)}</span>` : ''
}
const states = schema.properties.verdict.enum
export async function report(input: string, output: string, demo = false) {
  if (!output.endsWith('.html')) throw localError('expected .html')
  const files = (await readdir(input, { withFileTypes: true })).filter(
    (e) => e.isFile() && e.name.endsWith('.json'),
  )
  if (!files.length || files.length > 2000) throw localError('expected 1–2000 case files')
  const rows: CaseResult[] = []
  let total = 0
  for (const file of files) {
    const path = join(input, file.name)
    const size = (await stat(path)).size
    total += size
    if (size > 524288 || total > 33554432) throw localError('report size limit')
    const r = JSON.parse(await readFile(path, 'utf8'))
    if (!valid(r)) throw localError('invalid case JSON')
    rows.push(r as unknown as CaseResult)
  }
  rows.sort(
    (a, b) =>
      Number(b.verdict === 'FAIL') - Number(a.verdict === 'FAIL') ||
      Number(b.fault?.kind === 'stream.disconnect') -
        Number(a.fault?.kind === 'stream.disconnect') ||
      a.testName.localeCompare(b.testName) ||
      a.caseId.localeCompare(b.caseId),
  )
  const faults = rows.filter((r) => r.fault)
  const sent = faults.filter((r) => r.faultEvidence === 'emitted')
  const covered = new Set(sent.map((r) => r.fault!.kind))
  const count = (state: string) => rows.filter((r) => r.verdict === state).length
  const replay = (r: CaseResult, i: number) => {
    const baseline = demo
      ? rows.find(
          (row) =>
            !row.fault &&
            row.verdict === 'PASS' &&
            row.fixtureHash === r.fixtureHash &&
            row.testName.split(' / ')[0] === r.testName.split(' / ')[0],
        )
      : undefined
    const path = (row: CaseResult) =>
      row.events.filter((e) => e.type === 'match.success').map((e) => e.stepId ?? '?')
    const strip = (ids: string[], actual = false) =>
      ids.length
        ? ids
            .map(
              (id) =>
                `<span class="step ${actual && id === r.fault?.stepId ? 'target' : ''}">${esc(id)}</span>`,
            )
            .join(' → ')
        : '—'
    const emitted = r.events.find((e) => e.type === 'fault.emitted')
    const mismatch = r.events.find((e) => e.type === 'match.miss')
    const observations = r.observations ?? []
    return `<div class="compare">
    <div><small>${baseline ? label('Normal replay') : label('Fixture plan')}</small><div>${strip(baseline ? path(baseline) : (r.baselineSteps ?? []))}</div></div>
    <div><small>${label('Matched requests')}</small><div>${strip(path(r), true)}</div></div>
    </div>
    ${
      r.fault
        ? `<div class="proof ${emitted ? 'sent' : ''}"><b>${esc(r.fault.kind)} @ ${esc(r.fault.stepId)}</b>
    <br><code>${emitted ? `${label('Emitted · Request')} #${esc(emitted.requestId ?? '?')} · +${esc(emitted.relativeMs)} ms · ${esc(emitted.detail)}` : label('No emission recorded')}</code></div>`
        : ''
    }
    ${mismatch ? `<div class="proof">${label('Replay divergence')} · ${mismatch.stepId ? esc(mismatch.stepId) : label('end of trace')} · ${esc(mismatch.detail)}${hint(mismatch.detail)}</div>` : ''}
    ${
      observations.length
        ? `<table><thead><tr><th>${label('Observation')}</th><th>${label('Expected')}</th><th>${label('Actual')}</th></tr></thead>
    <tbody>${observations.map((o) => `<tr><td>${esc(o.name)}</td><td>${esc(o.expected)}</td><td class="${o.actual === o.expected ? 'PASS' : 'FAIL'}">${esc(o.actual)}</td></tr>`).join('')}</tbody></table>`
        : ''
    }
    <p>${label('Assertions')} · ${esc(r.assertionOutcome)} ${esc(r.assertionError)} · <a href="#case-${i}">${label('Link to execution')}</a></p>
    <small>${label('Case')} ${r.caseId}<br>${label('Fixture')} ${r.fixtureHash}<br>${esc(r.engine)} · TurnJolt ${esc(r.sdkVersion)}</small>`
  }
  const failures = rows.filter((r) => r.verdict === 'FAIL')
  const pairTable = demo
    ? failures
        .map((r) => {
          const fixed = rows.find(
            (f) =>
              f.caseId === r.caseId &&
              f.fixtureHash === r.fixtureHash &&
              f.testName === r.testName.replace(/^buggy /, 'fixed '),
          )
          const cell = (x?: CaseResult) => {
            if (!x) return label('Missing')
            const commits = x.observations?.find((o) => o.name === 'commits')
            return `<a href="#case-${rows.indexOf(x)}" class="${esc(x.verdict)}">${esc(x.verdict)} · ${esc(commits?.actual)} ${label('saved')}</a>`
          }
          const emission = r.events.find((e) => e.type === 'fault.emitted')
          return `<tr><td><code>${esc(r.fault?.kind)}</code></td><td>${esc(r.fault?.stepId)}</td><td>${emission ? '#' + esc(emission.requestId) + ' · ' + esc(emission.detail) : label('No event')}</td><td>${cell(r)}</td><td>${cell(fixed)}</td></tr>`
        })
        .join('')
    : ''
  const doc = `<!doctype html><html lang="${language()}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title data-label="TurnJolt · Replay report">TurnJolt · Replay report</title>
<style>
*{box-sizing:border-box}
body{margin:auto;padding:28px 5vw 64px;max-width:1280px;background:#f6f8f8;color:#172e35;font:15px/1.5 "Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums}
header,nav,section,.title{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
header,.title{justify-content:space-between}header{border-bottom:1px solid #cdd9d9;padding-bottom:18px}
strong{display:flex;align-items:center;gap:12px;letter-spacing:-.8px;font-size:22px}
strong:before{content:"";display:inline-block;width:25px;height:24px;transform:skew(-15deg);background:linear-gradient(90deg,#0c7467 24%,transparent 24% 38%,#0c7467 38% 62%,transparent 62% 76%,#0c7467 76%);clip-path:polygon(0 26%,38% 26%,38% 0,62% 0,62% 42%,100% 42%,100% 85%,62% 85%,62% 100%,38% 100%,38% 74%,0 74%)}
small,code{font:14px/1.5 Consolas,monospace;overflow-wrap:anywhere}
header small,th{font:600 12px/1.5 "Segoe UI",sans-serif;text-transform:uppercase;letter-spacing:1px;color:#50696c}
h1,h2{line-height:1.16;margin:0;font-weight:650;letter-spacing:-.04em}
h1{font-size:clamp(30px,4vw,44px)}h2{font-size:23px}
.title{margin-top:32px}.cmd{background:white;border:1px solid #c8d6d6;padding:8px 14px;border-radius:6px;user-select:all}
p{color:#486065;margin:10px 0 20px}
section{gap:0;background:#102f35;color:#fff;border-radius:10px;padding:21px 0;margin:24px 0 30px}
section div{padding:0 24px;flex:1;border-left:1px solid #3d555a;font-size:13px;color:#d2dfe0;white-space:nowrap}
section div:first-child{border:0}section b{display:block;font-size:31px;letter-spacing:-1px;color:white;line-height:1.25}
section div:nth-child(2) b{color:#85edcb}section div.alert b{color:#ffab92}
nav{margin:32px 0 14px}nav h2{margin-right:auto}select,input{color:inherit;background:white;font:inherit;padding:8px 12px;border:1px solid #bccccc;border-radius:6px;max-width:100%}
input{width:290px}#count{min-width:68px;color:#53696d;font-size:14px}
summary{display:grid;align-items:center;grid-template-columns:164px 2fr 1fr 75px;gap:12px;cursor:pointer;padding:16px;overflow-wrap:anywhere}
summary:hover,tr:hover{background:#f0f7f6}:focus-visible{outline:3px solid #077c71;outline-offset:2px}
details,.grid{background:white;border-radius:9px;margin:8px 0;border:1px solid #d2dddd}
summary b{font-size:12px;color:#725200}summary b:before{content:'▸  '}details[open] summary b:before{content:'▾  '}
.FAIL{color:#ab351e}.PASS{color:#00654d}
article{padding:2px 18px 18px;overflow-wrap:anywhere;border-top:1px solid #dde5e8}
ol{list-style:none;margin:14px 0;padding:0;border-left:2px solid #bcc9d3}
li{padding:5px 12px}li code{display:inline-block;min-width:68px}.signal{background:#e0f6ef;color:#075445}footer{margin-top:28px}
a{color:#056953;text-underline-offset:3px}
.compare{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px;margin:16px 0}
.compare>div{padding:14px;background:#f2f5f8;border-radius:8px}.compare small{display:block;color:#536476;margin-bottom:8px}
.step{display:inline-block;background:white;padding:3px 9px;border:1px solid #bac9d4;border-radius:5px}.target{background:#15394d;color:white}
.proof{border-left:4px solid #be5c1a;padding:10px 15px;background:#fff6ed;margin:10px 0}.sent{background:#e6f7f1;border-color:#157657}
.grid{overflow:auto;margin-top:16px}.grid table{margin:0;white-space:nowrap}.grid a{display:inline-block;font-size:14px;font-weight:600;text-decoration:none;border-bottom:1px dotted currentColor}
.grid a:hover{border-bottom-style:solid}.grid th{background:#eaf0f0}.grid tr:last-child td{border:0}
table{border-collapse:collapse;width:100%;margin:18px 0}td,th{border-bottom:1px solid #e0e8e8;text-align:left;padding:11px 17px}td:last-child{font-weight:bold}
details:target{border-color:#157657;scroll-margin-top:12px}
@media(max-width:740px){summary{grid-template-columns:1fr 1fr;font-size:13px}section div{min-width:45%;margin:6px 0;padding:0 14px}body{padding:18px}nav h2{width:100%}td,th{padding:8px}article{padding:0 10px 12px}}
html[lang="en"] .hint{display:none}.hint{color:#815523}.languages{display:flex;gap:3px;padding:3px;background:#e1eaea;border-radius:8px}.languages button{border:0;background:none;color:#294c50;cursor:pointer;border-radius:6px;padding:7px 12px;font:600 14px system-ui}.languages [aria-pressed=true]{background:white;color:#006554;box-shadow:0 1px 3px #113d3820}header small{margin-right:auto}html:lang(zh-CN) h1,html:lang(zh-CN) h2{letter-spacing:0}html:lang(zh-CN) small{font-family:system-ui,sans-serif}
</style>
<header><strong>TurnJolt</strong><small>${label('OPENAI CHAT / LOCAL REPLAY')}</small><div class="languages" role="group" aria-label="Language / 语言"><button lang="en" data-locale="en" aria-pressed="true">English</button><button lang="zh-CN" data-locale="zh-CN" aria-pressed="false">简体中文</button></div></header>
<div class="title"><h1>${demo ? label('Can partial replies slip through?') : label('Replay results')}</h1>${demo ? '<code class="cmd">npm run demo</code>' : ''}</div>
<p>${demo ? label('The buggy app saves unfinished replies or accepts invalid tool calls. The same checks run again after the fix.') : label('Inspect matched steps, server events and application assertions for each saved execution.')}</p>
<section><div>${label('Executions')}<b>${rows.length}</b></div><div>${label('Passed')}<b>${count('PASS')}</b></div><div class="${failures.length ? 'alert' : ''}">${demo ? label('Seeded failures') : label('Failed')}<b>${failures.length}</b></div><div>${label('Emitted / planned')}<b>${sent.length} / ${faults.length}</b></div><div>${label('Other verdicts')}<b>${rows.length - count('PASS') - failures.length}</b></div></section>
${
  demo
    ? `<h2>${label('Before and after the fix')}</h2>
<p>${label('Each fault should leave zero saved results. Select a verdict to see the replay and assertion.')}</p>
<div class="grid"><table><thead><tr><th>${label('Fault')}</th><th>${label('Step')}</th><th>${label('First run · server event')}</th><th>${label('Before')}</th><th>${label('After')}</th></tr></thead><tbody>${pairTable}</tbody></table></div>`
    : `<p>${rows.length - faults.length} ${label('baselines')} · ${covered.size} ${label('of')} ${kinds.length} ${label('fault types emitted')} · ${rows.filter((r) => r.divergence).length} ${label('replay divergences')}</p>`
}
<nav><h2>${label('Execution details')}</h2><select aria-label="Verdict"><option value="" data-label="All verdicts">All verdicts</option>${states.map((s) => `<option value="${s}">${s} (${count(s)})</option>`).join('')}</select>
<input aria-label="Filter" type="search" placeholder="Find a test, step or case ID"><span id="count" aria-live="polite"></span></nav><p id="empty" hidden>${label('No executions match these filters.')}</p>
${rows
  .map(
    (
      r,
      i,
    ) => `<details id="case-${i}" ${i === 0 ? 'open' : ''} data-state="${esc(r.verdict)}"><summary><b class="${esc(r.verdict)}">${esc(r.verdict)}</b><span>${esc(r.testName)} ${r.fault ? ' · ' + esc(r.fault.kind) : ''}</span><small>${esc(r.fault?.faultId ?? 'BASE')} / ${r.fault ? esc(r.fault.stepId) : label('normal')}</small><small>${r.durationMs} ms</small></summary>
<article>${r.verdict === 'PASS' ? '' : hint(r.verdict)}${replay(r, i)}
<ol>${r.events.map((e) => `<li class="${e.type === 'fault.emitted' ? 'signal' : ''}"><code>+${esc(e.relativeMs)} ms</code> ${e.requestId ? '#' + esc(e.requestId) + ' · ' : ''}${esc(e.type)} &nbsp; ${esc(e.stepId)} <small>${esc(e.detail)}</small></li>`).join('')}</ol>
<small>${r.warnings.map((w) => esc(w) + hint(w)).join(' · ')} ${esc(JSON.stringify(r.limits))}</small></article></details>`,
  )
  .join('')}
<footer>${demo ? label('Reproduce with') + ' <code>npm run demo</code>' : label('Rebuild with') + ' <code>npm run report -- --input DIR --output report.html</code>. ' + label('Rerun the originating Vitest file to replay.')}
<p>${label('Server emission does not prove client processing. Assertions are supplied by the test. These counts only describe saved cases.')}</p></footer>
<script>
const select=document.querySelector('select'),search=document.querySelector('input');
function filter(){
 let n=0;
 for(const d of document.querySelectorAll('details')){
   d.hidden=!!(select.value&&select.value!==d.dataset.state)||!d.textContent.toLowerCase().includes(search.value.toLowerCase());
   if(!d.hidden)n++;
 }
 document.getElementById('empty').hidden=n!==0;
 shown=n; showCount();
}
function locate(){
 if(!/^#case-[0-9]+$/.test(location.hash))return;
 const d=document.getElementById(location.hash.slice(1));
 if(d){search.value=select.value='';filter();d.open=true;d.scrollIntoView()}
}
let shown=0;
const zh=${JSON.stringify(labels)};
const translate=key=>document.documentElement.lang==='zh-CN'?zh[key]:key;
function showCount(){document.getElementById('count').textContent=shown+' '+translate('shown')}
function setLanguage(lang){
 document.documentElement.lang=lang;
 for(const node of document.querySelectorAll('[data-label]')) node.textContent=translate(node.dataset.label);
 select.setAttribute('aria-label',translate('Verdict'));
 search.setAttribute('aria-label',translate('Filter'));
 search.placeholder=translate('Find a test, step or case ID');
 for(const button of document.querySelectorAll('[data-locale]'))button.setAttribute('aria-pressed',String(button.dataset.locale===lang));
 showCount();
}
for(const button of document.querySelectorAll('[data-locale]'))button.onclick=()=>setLanguage(button.dataset.locale);
select.onchange=search.oninput=filter;setLanguage(document.documentElement.lang);filter();locate();window.addEventListener('hashchange',locate)
</script></html>`
  await mkdir(dirname(output), { recursive: true })
  const tmp = output + '.' + randomUUID() + '.tmp'
  await writeFile(tmp, doc, { flag: 'wx' })
  await rename(tmp, output)
  return rows.length
}
