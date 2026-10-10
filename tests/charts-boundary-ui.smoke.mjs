import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const root = resolve('out/renderer')
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
    if (!path.startsWith(root + sep)) { response.writeHead(403).end(); return }
    const bytes = await readFile(path)
    response.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream' }).end(bytes)
  } catch { response.writeHead(404).end() }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const url = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ channel: process.env.UX_BROWSER_CHANNEL || undefined, headless: true })
const watchdog = setTimeout(() => {
  console.error('Chart boundary smoke exceeded its 60-second harness budget; this is not a production renderer deadline.')
  void browser.close().finally(() => process.exit(1))
  setTimeout(() => process.exit(1), 3000).unref()
}, 60000)
const page = await browser.newPage({ viewport: { width: 1180, height: 800 }, acceptDownloads: true })
page.setDefaultTimeout(15000)
const errors = [], external = [], violations = [], timings = []
page.on('pageerror', error => errors.push(error.message))
await page.route('**/*', route => {
  const target = route.request().url()
  if (target.startsWith(url + '/') || /^(?:blob:|data:)/.test(target)) return route.continue()
  external.push(target)
  return route.abort()
})
await page.exposeFunction('__boundaryCspViolation', value => violations.push(value))
await page.addInitScript(() => {
  localStorage.setItem('devutils-app', JSON.stringify({ state: { language: 'en', theme: 'light', launchMode: 'home', sidebarCollapsed: false }, version: 0 }))
  document.addEventListener('securitypolicyviolation', event => window.__boundaryCspViolation({ directive: event.violatedDirective, uri: event.blockedURI }))
  const liveUrls = new Set()
  const createUrl = URL.createObjectURL.bind(URL)
  const revokeUrl = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = blob => { const value = createUrl(blob); liveUrls.add(value); return value }
  URL.revokeObjectURL = value => { liveUrls.delete(value); return revokeUrl(value) }
  const observers = new Set()
  const OriginalResizeObserver = ResizeObserver
  window.ResizeObserver = class extends OriginalResizeObserver {
    targets = new Set()
    observe(element, options) { this.targets.add(element); observers.add(this); super.observe(element, options) }
    unobserve(element) { this.targets.delete(element); if (!this.targets.size) observers.delete(this); super.unobserve(element) }
    disconnect() { this.targets.clear(); observers.delete(this); super.disconnect() }
  }
  window.__chartBoundary = { liveUrls: () => liveUrls.size, resizeObservers: () => observers.size }
  window.devutils = {
    platform: async () => 'win32',
    app: { trayAvailable: async () => true, onOpenTool: () => () => {} },
    security: { state: async () => ({ idleMinutes: 15, lastLock: null, hasDraft: false }), onVaultLocked: () => () => {} },
    privateBox: { ensureDefault: async () => ({ id: 'chart-boundary-fixture' }) }
  }
})
const chart = page.locator('[data-chart-studio]')
const diagram = page.locator('[data-mermaid-editor]')
const button = (studio, name) => studio.getByRole('button', { name, exact: true })
const waitEnabled = (selector, name) => page.waitForFunction(({ selector, name }) => [...document.querySelectorAll(`${selector} button`)].some(element => element.textContent.trim() === name && !element.disabled), { selector, name }, { timeout: 15000 })
const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
const discardFixtureChanges = async () => {
  await settle()
  const dialog = page.getByRole('dialog', { name: 'Unsaved changes', exact: true })
  if (await dialog.count()) await dialog.getByRole('button', { name: 'Discard changes', exact: true }).click()
}
const navigate = async kind => {
  await page.evaluate(kind => { location.hash = kind === 'home' ? '/' : `/tool/chart.${kind}` }, kind)
  await discardFixtureChanges()
  if (kind !== 'home') await page.locator(kind === 'data' ? '[data-chart-studio]' : '[data-diagram-studio]').waitFor()
  if (kind === 'diagrams') await button(page.locator('[data-diagram-studio]'), 'Mermaid source').click()
  await settle()
}
const download = async (studio, name) => {
  const event = page.waitForEvent('download')
  await button(studio, name).click()
  const file = await event
  assert.equal(await file.failure(), null)
  return readFile(await file.path())
}
const config = (kind, x, y, changes = {}) => ({ kind, title: '', x, y, group: '', size: '', bins: 20, xLabel: '', yLabel: '', ...changes })
const importProject = async (kind, table, mapping) => {
  const project = { format: 'devfusion.chart', version: 1, table, config: mapping }
  await page.locator('[data-chart-import]').setInputFiles({ name: `${kind}.chart.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) })
  await discardFixtureChanges()
  await page.waitForFunction(() => !document.querySelector('[data-chart-import]')?.disabled)
  assert.equal(await chart.getByRole('alert').count(), 0, `${kind} project import failed`)
  await waitEnabled('[data-chart-studio]', 'Draw chart')
}
const drawChart = async label => {
  const started = performance.now()
  await button(chart, 'Draw chart').click()
  await waitEnabled('[data-chart-studio]', 'Export SVG')
  await page.locator('[data-chart-canvas] canvas').first().waitFor()
  timings.push({ fixture: label, drawMs: Math.round(performance.now() - started) })
  assert.equal(await chart.getByRole('alert').count(), 0, `${label} chart draw failed`)
  const surface = await page.locator('[data-chart-canvas]').evaluate(element => ({
    width: element.clientWidth, height: element.clientHeight,
    canvases: [...element.querySelectorAll('canvas')].map(canvas => ({ width: canvas.width, height: canvas.height }))
  }))
  assert.ok(surface.width > 0 && surface.height > 0 && surface.canvases.length > 0 && surface.canvases.length <= 3, `${label} canvas surface was absent or accumulated layers`)
  assert.ok(surface.canvases.every(canvas => canvas.width > 0 && canvas.width <= Math.ceil(surface.width * 2) + 2 && canvas.height > 0 && canvas.height <= Math.ceil(surface.height * 2) + 2), `${label} exceeded the bounded canvas pixel ratio`)
}
const svgDetails = source => page.evaluate(source => {
  const document = new DOMParser().parseFromString(source, 'image/svg+xml')
  const svg = document.documentElement
  const width = Number(svg.getAttribute('width')), height = Number(svg.getAttribute('height'))
  const invalid = [...document.querySelectorAll('*')].some(element => [...element.attributes].some(attribute => /^(?:d|points|transform|x|y|cx|cy|r|width|height|viewBox)$/.test(attribute.localName) && /NaN|Infinity/.test(attribute.value)))
  return { valid: svg.localName === 'svg' && !document.querySelector('parsererror'), width, height, invalid, paths: document.querySelectorAll('path').length, text: [...document.querySelectorAll('text')].map(element => element.textContent) }
}, source)
const clippedSvgText = source => page.evaluate(source => {
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml')
  const container = document.createElement('div')
  container.inert = true
  container.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none'
  const svg = document.importNode(parsed.documentElement, true)
  container.append(svg)
  document.body.append(container)
  try {
    const bounds = svg.getBoundingClientRect()
    return [...svg.querySelectorAll('text')].filter(element => {
      const rect = element.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0 && (rect.left < bounds.left - 1 || rect.top < bounds.top - 1 || rect.right > bounds.right + 1 || rect.bottom > bounds.bottom + 1)
    }).map(element => element.textContent)
  } finally { container.remove() }
}, source)
const assertNoTemporaryDom = async label => {
  assert.equal(await page.locator('[inert]').count(), 0, `${label} leaked Mermaid layout containers`)
  assert.equal(await page.locator('body > div[aria-hidden="true"]').count(), 0, `${label} leaked hidden layout DOM`)
}
const loadDiagramExample = async () => {
  await button(diagram, 'Load diagram example').click()
  await discardFixtureChanges()
  await button(diagram, 'Draw diagram').click()
  await waitEnabled('[data-diagram-studio]', 'Export SVG')
  await page.locator('[data-diagram-image]').evaluate(async image => { await image.decode() })
  await assertNoTemporaryDom('Diagram recovery')
}
const importDiagram = async source => {
  await page.locator('[data-diagram-import]').setInputFiles({ name: 'boundary.mmd', mimeType: 'text/plain', buffer: Buffer.from(source) })
  await discardFixtureChanges()
  await page.waitForFunction(() => !document.querySelector('[data-diagram-import]')?.disabled)
}
const stressDiagram = async (label, source) => {
  const previousImage = await page.locator('[data-diagram-image]').getAttribute('src')
  const previousSource = (await download(diagram, 'Export source')).toString('utf8')
  const started = performance.now()
  await importDiagram(source)
  if (await diagram.getByRole('alert').count()) {
    assert.match(await diagram.getByRole('alert').innerText(), /dimension|8192|large|render|simplify/i, `${label} import refusal lacked a useful explanation`)
    assert.equal(await page.locator('[data-diagram-image]').getAttribute('src'), previousImage, `${label} refused import discarded the last valid preview`)
    assert.equal((await download(diagram, 'Export source')).toString('utf8'), previousSource, `${label} refused import replaced editable source`)
    assert.ok(await button(diagram, 'Export SVG').isEnabled(), `${label} refused import invalidated the prior valid image`)
    timings.push({ fixture: label, drawMs: Math.round(performance.now() - started), outcome: 'bounded import refusal' })
    await assertNoTemporaryDom(label)
    await loadDiagramExample()
    return
  }
  await button(diagram, 'Draw diagram').click()
  await waitEnabled('[data-diagram-studio]', 'Draw diagram')
  await settle()
  const refused = await diagram.getByRole('alert').count() > 0
  timings.push({ fixture: label, drawMs: Math.round(performance.now() - started), outcome: refused ? 'bounded refusal' : 'rendered' })
  if (refused) {
    assert.match(await diagram.getByRole('alert').innerText(), /dimension|8192|large|render|simplify/i, `${label} refusal lacked a useful explanation`)
    assert.equal(await page.locator('[data-diagram-image]').getAttribute('src'), previousImage, `${label} discarded the last valid preview`)
    assert.ok(await button(diagram, 'Export SVG').isDisabled(), `${label} allowed stale image export`)
  } else {
    await waitEnabled('[data-diagram-studio]', 'Export SVG')
    await page.locator('[data-diagram-image]').evaluate(async image => { await image.decode() })
    const details = await svgDetails((await download(diagram, 'Export SVG')).toString('utf8'))
    assert.equal(details.valid, true)
    assert.equal(details.invalid, false)
    assert.ok(details.width > 0 && details.width <= 8192 && details.height > 0 && details.height <= 8192)
  }
  assert.equal((await download(diagram, 'Export source')).toString('utf8'), source, `${label} changed editable source`)
  await assertNoTemporaryDom(label)
  await loadDiagramExample()
}

try {
  await page.goto(`${url}/#/`)
  await page.locator('#workspace').waitFor()
  await settle()
  const baselineObservers = await page.evaluate(() => window.__chartBoundary.resizeObservers())
  await navigate('data')
  const lineTable = { columns: ['label', 'first', 'second'], rows: Array.from({ length: 5000 }, (_, index) => [`boundary-point-${index}`, index % 101, (index * 7) % 97]) }
  await importProject('line', lineTable, config('line', 'label', ['first', 'second']))
  await drawChart('line 5,000 rows × 2 series / 10,000 values')
  const storedLine = JSON.parse((await download(chart, 'Export project')).toString('utf8'))
  assert.deepEqual(storedLine.table, lineTable, 'Maximum line draw skipped or changed data')
  for (const width of [720, 1180]) {
    await page.setViewportSize({ width, height: 800 })
    await settle()
    assert.equal(await chart.getByRole('alert').count(), 0, 'Large chart resize failed')
    assert.equal(await page.locator('[data-chart-canvas]').count(), 1, 'Large chart resize accumulated previews')
  }
  const xy = { columns: ['x', 'y'], rows: Array.from({ length: 5000 }, (_, index) => [index, (index * 17) % 997]) }
  await importProject('scatter', xy, config('scatter', 'x', ['y']))
  await drawChart('scatter 5,000 points')
  const histogram = { columns: ['sample'], rows: Array.from({ length: 5000 }, (_, index) => [index % 251]) }
  await importProject('histogram', histogram, config('histogram', 'sample', ['sample'], { bins: 100 }))
  await drawChart('histogram 5,000 samples / 100 bins')
  const close = { columns: ['sample'], rows: [[1e12 - 1], [1e12 - 0.5], [1e12]] }
  await importProject('histogram-close', close, config('histogram', 'sample', ['sample'], { bins: 10 }))
  await drawChart('histogram close to 10¹²')
  timings[timings.length - 1].exportedIntervals = []
  for (const size of ['600', '1200']) {
    await chart.getByLabel('PNG size', { exact: true }).selectOption(size)
    const closeSvgSource = (await download(chart, 'Export SVG')).toString('utf8')
    const closeSvg = await svgDetails(closeSvgSource)
    assert.equal(closeSvg.valid, true)
    assert.equal(closeSvg.invalid, false)
    assert.ok(closeSvg.paths >= 10, 'Close-magnitude histogram export was blank')
    const labels = closeSvg.text.filter(value => value.startsWith('['))
    timings[timings.length - 1].exportedIntervals.push({ width: Number(size), labels })
    assert.ok(labels.length >= 2, 'Close-magnitude histogram lost interval labels')
    assert.ok(labels.every(value => !/\.\.\.|…/.test(value)), 'Close-magnitude histogram truncated interval boundaries')
    assert.ok(closeSvg.text.includes('[999999999999,') && closeSvg.text.includes('999999999999.1)') && closeSvg.text.includes('[999999999999.9,') && closeSvg.text.includes('1000000000000]'), 'Close-magnitude histogram lost full first/last ranges')
    assert.deepEqual(await clippedSvgText(closeSvgSource), [], 'Close-magnitude histogram export clipped its full-range labels')
  }
  const narrowHistogramSvg = await page.evaluate(async mapping => {
    const entry = performance.getEntriesByType('resource').find(resource => resource.name.includes('/chart-engine-'))
    if (!entry) throw new Error('The chart engine did not load for preview geometry verification')
    const engine = await import(entry.name)
    const bins = Array.from({ length: 10 }, (_, index) => ({ start: 1e12 - 1 + index * 0.1, end: index === 9 ? 1e12 : 1e12 - 1 + (index + 1) * 0.1, count: index === 0 || index === 5 || index === 9 ? 1 : 0 }))
    return engine.chartSvg({ kind: 'histogram', series: [{ name: 'sample', bins }] }, mapping, false, 400, 400)
  }, config('histogram', 'sample', ['sample'], { bins: 10 }))
  assert.deepEqual(await clippedSvgText(narrowHistogramSvg), [], '400-pixel histogram preview geometry clipped full-range labels')
  await navigate('home')
  await page.waitForFunction(baseline => window.__chartBoundary.resizeObservers() === baseline && window.__chartBoundary.liveUrls() === 0, baselineObservers)
  assert.equal(await page.locator('[data-chart-canvas] canvas').count(), 0, 'Chart canvas survived unmount')
  assert.equal(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('boundary-point-'))), false, 'Stress data leaked into persistent preferences')
  await navigate('data')
  assert.equal(await page.locator('[data-chart-canvas]').count(), 0, 'Chart preview survived route recreation')
  await navigate('diagrams')
  await loadDiagramExample()
  const chain = 'flowchart LR\n' + Array.from({ length: 100 }, (_, index) => `N${index}-->N${index + 1}`).join('\n')
  await stressDiagram('flowchain 100 edges', chain)
  const dense = 'flowchart TD\n' + Array.from({ length: 16 }, (_, from) => Array.from({ length: 15 - from }, (_, offset) => `N${from}-->N${from + offset + 1}`)).flat().join('\n')
  assert.equal(dense.split('\n').length - 1, 120)
  await stressDiagram('DAG 16 nodes / 120 edges', dense)
  const preservedImage = await page.locator('[data-diagram-image]').getAttribute('src')
  const preservedSource = (await download(diagram, 'Export source')).toString('utf8')
  for (const malicious of [
    '%%{init:{"securityLevel":"loose"}}%%\nflowchart LR\nA-->B',
    'flowchart LR\nA-->B\nclick A "https://example.invalid/click"',
    'flowchart LR\nA@{img:"https://example.invalid/image.png"}-->B'
  ]) {
    await importDiagram(malicious)
    await diagram.getByRole('alert').waitFor()
    assert.equal(await page.locator('[data-diagram-image]').getAttribute('src'), preservedImage, 'Rejected source replaced a valid preview')
    assert.equal((await download(diagram, 'Export source')).toString('utf8'), preservedSource, 'Rejected source replaced editable text')
    assert.equal(await button(diagram, 'Export SVG').isEnabled(), true, 'Rejected import invalidated a current valid preview')
    await assertNoTemporaryDom('Rejected diagram import')
  }
  await navigate('home')
  await page.waitForFunction(baseline => window.__chartBoundary.liveUrls() === 0 && window.__chartBoundary.resizeObservers() === baseline, baselineObservers)
  assert.equal(await page.locator('[data-diagram-image]').count(), 0, 'Diagram image survived unmount')
  await assertNoTemporaryDom('Final cleanup')
  assert.deepEqual(errors, [], 'Page errors')
  assert.deepEqual(external, [], 'Remote requests')
  assert.deepEqual(violations, [], 'CSP violations')
  console.log('PASS chart boundary stress/security and route cleanup', JSON.stringify({ timings, errors, external, violations }))
} catch (error) {
  console.error('Chart boundary diagnostics', JSON.stringify({ timings, errors, external, violations, state: await page.evaluate(() => ({ hash: location.hash, alerts: [...document.querySelectorAll('[role="alert"]')].map(element => element.textContent), canvases: document.querySelectorAll('[data-chart-canvas] canvas').length, inert: document.querySelectorAll('[inert]').length, urls: window.__chartBoundary?.liveUrls(), resizeObservers: window.__chartBoundary?.resizeObservers() })).catch(() => null) }))
  throw error
} finally {
  clearTimeout(watchdog)
  await browser.close()
  await new Promise(done => server.close(done))
}
