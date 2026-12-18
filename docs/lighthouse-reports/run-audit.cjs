// Executor da auditoria Lighthouse (Task 9.5). Uso:
//   node audit.cjs <pasta-de-saida> <public|perfil> <paginas separadas por virgula> [execucoes] [token]
const { spawnSync, spawn, execSync } = require('child_process'); const fs = require('fs'); const path = require('path')
const T = process.env.TEMP
const [, , OUT, MODE, PAGES, RUNS_ARG, TOKEN] = process.argv
const RUNS = Number(RUNS_ARG || 3); const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:4173'
const LH = process.env.LIGHTHOUSE_CLI || path.join(T, 'ft-lighthouse/node_modules/lighthouse/cli/index.js')
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const PORT = 9334
fs.mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const med = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]

function summarize(j) {
  const a = j.audits, c = j.categories
  const reqs = a['network-requests'].details.items.filter(i => i.url.startsWith(BASE))
  const kb = t => Math.round(reqs.filter(i => i.resourceType === t).reduce((s, i) => s + (i.transferSize || 0), 0) / 1024)
  const failing = {}
  for (const [cat, v] of Object.entries(c)) failing[cat] = v.auditRefs.filter(r => r.weight > 0 && a[r.id].score !== null && a[r.id].score < 0.9).map(r => ({ id: r.id, title: a[r.id].title, score: a[r.id].score, weight: r.weight }))
  // Nota de Best Practices SEM a auditoria "is-on-https": o antivírus desta máquina injeta um script HTTP
  // (kaspersky-labs.com) nas páginas, e essa é a única requisição insegura. Mesma conta do Lighthouse:
  // média ponderada das auditorias aplicáveis.
  const bpRefs = c['best-practices'].auditRefs.filter(r => r.weight > 0 && a[r.id].score !== null && a[r.id].scoreDisplayMode !== 'notApplicable' && a[r.id].scoreDisplayMode !== 'manual' && a[r.id].scoreDisplayMode !== 'informative')
  const bpAdj = (refs) => Math.round(100 * refs.reduce((s, r) => s + r.weight * a[r.id].score, 0) / refs.reduce((s, r) => s + r.weight, 0))
  const insecure = (a['is-on-https'].details?.items || []).map(i => i.url)
  const antivirusOnly = insecure.length > 0 && insecure.every(u => /kaspersky/i.test(u))
  const num = id => a[id]?.numericValue !== undefined ? Math.round(a[id].numericValue) : null
  return {
    scores: { performance: Math.round(c.performance.score * 100), accessibility: Math.round(c.accessibility.score * 100), 'best-practices': Math.round(c['best-practices'].score * 100), seo: Math.round(c.seo.score * 100) },
    best_practices_without_antivirus_script: antivirusOnly ? bpAdj(bpRefs.filter(r => r.id !== 'is-on-https')) : null, insecure_requests: insecure,
    metrics: { fcp_ms: num('first-contentful-paint'), lcp_ms: num('largest-contentful-paint'), tbt_ms: num('total-blocking-time'), cls: Number((a['cumulative-layout-shift']?.numericValue ?? 0).toFixed(3)), speed_index_ms: num('speed-index') },
    transfer_kb: { javascript: kb('Script'), document: kb('Document'), total: Math.round(reqs.reduce((s, i) => s + (i.transferSize || 0), 0) / 1024) },
    final_url: j.finalDisplayedUrl || j.finalUrl, api_users_me: reqs.concat(a['network-requests'].details.items).filter(i => /\/api\/v1\/users\/me/.test(i.url)).map(i => i.statusCode),
    failing
  }
}

async function main() {
  let edge = null
  const extra = ['--blocked-url-patterns=*kaspersky*', '--only-categories=performance,accessibility,best-practices,seo', '--output=json', '--quiet']
  if (MODE === 'perfil') {
    // Edge próprio, já com a sessão guardada no localStorage; o Lighthouse se conecta a ele sem apagar o armazenamento
    edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${T}\\ft-edge-audit`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
    let list; for (let i = 0; i < 60; i++) { try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); break } catch { await sleep(300) } }
    const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r)
    let id = 1; const pend = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id) } }
    const send = (method, params = {}) => new Promise(r => { const i = id++; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
    await send('Page.enable'); await send('Page.navigate', { url: BASE + '/robots.txt' }); await sleep(800)
    await send('Runtime.evaluate', { expression: `localStorage.setItem('fittools_auth_token', ${JSON.stringify(TOKEN)}); true` })
    ws.close()
  }
  const rows = []
  for (const p of PAGES.split(',')) {
    const name = p === '/' ? 'home' : p.replace(/^\//, '')
    const runs = []
    for (let i = 1; i <= RUNS; i++) {
      const file = path.join(OUT, `${name}.run${i}.json`)
      const args = MODE === 'perfil' ? [`--port=${PORT}`, '--disable-storage-reset'] : [`--chrome-path=${EDGE}`, '--chrome-flags=--headless=new --no-sandbox']
      spawnSync('node', [LH, BASE + p, ...args, ...extra, '--output-path=' + file], { encoding: 'utf8', timeout: 240000 })
      if (!fs.existsSync(file)) continue
      const j = JSON.parse(fs.readFileSync(file, 'utf8')); runs.push({ summary: summarize(j), version: j.lighthouseVersion, settings: j.configSettings }); fs.unlinkSync(file)
    }
    if (!runs.length) { rows.push(`${p}: SEM EXECUCOES`); continue }
    const perf = runs.map(r => r.summary.scores.performance); const m = runs.find(r => r.summary.scores.performance === med(perf))
    const doc = { page: p, base_url_tested: BASE, lighthouse_version: m.version, form_factor: m.settings.formFactor, throttling: m.settings.throttlingMethod + ' (4G lenta simulada)', runs: runs.length, performance_all_runs: perf, performance_median: med(perf), median_run: m.summary }
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(doc, null, 2) + '\n')
    const s = m.summary.scores
    rows.push(`${p.padEnd(36)} perf=${perf.join('/')} (mediana ${med(perf)}) a11y=${s.accessibility} bp=${s['best-practices']} (sem o script do antivirus: ${m.summary.best_practices_without_antivirus_script}) seo=${s.seo} | TBT=${m.summary.metrics.tbt_ms}ms FCP=${m.summary.metrics.fcp_ms}ms LCP=${m.summary.metrics.lcp_ms}ms | JS=${m.summary.transfer_kb.javascript}KB | final=${m.summary.final_url.replace(BASE, '')} users/me=${JSON.stringify(m.summary.api_users_me)}`)
    fs.writeFileSync(path.join(T, 'zz-audit-rows.txt'), rows.join('\n'))
  }
  fs.writeFileSync(path.join(T, 'zz-audit-rows.txt'), rows.join('\n') + '\nDONE')
  if (edge) try { execSync(`taskkill /PID ${edge.pid} /T /F`, { stdio: 'ignore' }) } catch {}
  process.exit(0)
}
main()