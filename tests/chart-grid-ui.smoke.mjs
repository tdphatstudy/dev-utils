import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const root = resolve('out/renderer')
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
    if (!path.startsWith(root + sep)) { response.writeHead(403).end(); return }
    response.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream' }).end(await readFile(path))
  } catch { response.writeHead(404).end() }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const url = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ channel: process.env.UX_BROWSER_CHANNEL || undefined, headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })
page.setDefaultTimeout(15000)
const errors = [], external = [], requests = []
page.on('pageerror', error => errors.push(error.message))
page.on('request', request => requests.push(request.url()))
await page.route('**/*', route => {
  const target = route.request().url()
  if (target.startsWith(url + '/') || /^(?:blob:|data:)/.test(target)) return route.continue()
  external.push(target)
  return route.abort()
})
await page.addInitScript(() => {
  localStorage.setItem('devutils-app', JSON.stringify({ state: { language: 'en', theme: 'light', launchMode: 'home', sidebarCollapsed: false }, version: 0 }))
  window.devutils = {
    platform: async () => 'win32', app: { trayAvailable: async () => true, onOpenTool: () => () => {} },
    security: { state: async () => ({ idleMinutes: 15, lastLock: null, hasDraft: false }), onVaultLocked: () => () => {} },
    privateBox: { ensureDefault: async () => ({ id: 'chart-grid-fixture' }) }
  }
})
const chart = page.locator('[data-chart-studio]')
const action = name => chart.getByRole('button', { name, exact: true })
const ready = () => page.waitForFunction(() => [...document.querySelectorAll('[data-chart-studio] button')].some(button => button.textContent.trim() === 'Export SVG' && !button.disabled))
const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
const cell = (row, column) => chart.locator(`[data-chart-cell="${row}:${column}"] input`)
const edit = async (row, column, value) => { await cell(row, column).fill(value); await cell(row, column).press('Enter'); await ready() }
const download = async name => {
  const pending = page.waitForEvent('download')
  await action(name).click()
  const file = await pending
  assert.equal(await file.failure(), null)
  return readFile(await file.path())
}
const discard = async () => {
  const dialog = page.getByRole('dialog', { name: 'Unsaved changes', exact: true })
  if (await dialog.count()) await dialog.getByRole('button', { name: 'Discard changes', exact: true }).click()
}
const importProject = async project => {
  await page.locator('[data-chart-import]').setInputFiles({ name: 'fixture.devfusion.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) })
  await settle(); await discard(); await ready()
}
const chartConfig = y => ({ kind: 'line', title: '', x: 'Category', y, group: '', size: '', bins: 10, xLabel: '', yLabel: '' })
const plottedGreen = svg => page.evaluate(source => [...new DOMParser().parseFromString(source, 'image/svg+xml').querySelectorAll('path')].filter(path => path.getAttribute('stroke') === '#12a17b' && (path.getAttribute('d') || '').length > 100).length, svg)
const normalizedSvg = source => {
  const names = new Map()
  return source.replace(/zr\d+-(?:c|cls-)\d+/g, name => { if (!names.has(name)) names.set(name, `chart-ref-${names.size}`); return names.get(name) })
}
const sourceEditor = () => chart.locator('.cm-content[contenteditable="true"]').first()
const sourceText = () => sourceEditor().evaluate(element => [...element.querySelectorAll('.cm-line')].map(line => line.textContent).join('\n'))
const fillSource = async value => {
  await sourceEditor().click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.insertText(value)
}

try {
  await page.goto(url + '/#/tool/chart.data')
  await chart.waitFor()
  assert.equal(await chart.locator('[data-chart-advanced]').evaluate(element => element.open), false)
  assert.deepEqual(requests.filter(target => /chart-engine|echarts/i.test(target)), [], 'Opening an empty chart loaded ECharts')
  await action('New table').click(); await ready()
  assert.equal(await chart.locator('[data-chart-grid] tbody tr').count(), 3)
  await edit(0, 'Value', '42')
  let project = JSON.parse((await download('Export project')).toString('utf8'))
  assert.equal(project.table.rows[0][1], 42)
  await action('Undo').click(); await ready(); assert.equal(await cell(0, 'Value').inputValue(), '10')
  await action('Redo').click(); await ready(); assert.equal(await cell(0, 'Value').inputValue(), '42')
  await cell(0, 'Value').fill('-'); await cell(0, 'Value').press('Enter')
  assert.equal(await cell(0, 'Value').getAttribute('aria-invalid'), 'true')
  assert.equal(await action('Export SVG').isDisabled(), true)
  await cell(0, 'Value').press('Escape'); await ready(); assert.equal(await cell(0, 'Value').inputValue(), '42')
  await chart.getByRole('textbox', { name: 'New column name', exact: true }).fill('Literal')
  await chart.getByRole('combobox', { name: 'New column type', exact: true }).selectOption('text')
  await action('Add column').click(); await ready()
  await edit(0, 'Literal', '001')
  await chart.locator('[data-chart-cell="1:Literal"] select').selectOption('null'); await ready()
  project = JSON.parse((await download('Export project')).toString('utf8'))
  assert.equal(project.table.rows[0][2], '001'); assert.equal(project.table.rows[1][2], null)
  await chart.getByRole('textbox', { name: 'Column 2 name', exact: true }).fill('Revenue')
  await chart.getByRole('textbox', { name: 'Column 2 name', exact: true }).press('Enter'); await ready()
  await chart.getByRole('combobox', { name: 'Chart type', exact: true }).selectOption('bar'); await ready()
  project = JSON.parse((await download('Export project')).toString('utf8'))
  assert.equal(project.config.x, 'Category'); assert.deepEqual(project.config.y, ['Revenue'])
  await action('Add row').click(); await ready(); assert.equal(await chart.locator('[data-chart-grid] tbody tr').count(), 4)
  await chart.getByRole('button', { name: 'Remove row 4', exact: true }).click(); await ready()
  await chart.getByRole('button', { name: 'Remove column Literal', exact: true }).click(); await ready()
  assert.equal(await chart.locator('[data-chart-grid] thead th').count(), 4)

  // External replacements must bypass CodeMirror's brief typing latch, rather than leave stale visible text.
  await chart.locator('[data-chart-advanced] summary').click()
  await sourceEditor().waitFor()
  const originalSource = await sourceText()
  await fillSource('[{"Category":"Source A","Revenue":')
  await action('Revert source').evaluate(button => button.click())
  await settle()
  assert.equal(await sourceText(), originalSource, 'Immediate Revert source left the typed draft visible')
  await page.waitForTimeout(350)
  assert.equal(await sourceText(), originalSource, 'A delayed editor update clobbered the reverted source')
  const replacement = { format: 'devfusion.chart', version: 1, table: { columns: ['Category', 'Value'], rows: [['Imported B', 7], ['Imported C', 9]] }, config: chartConfig(['Value']) }
  await fillSource('[{"Category":"Source A","Revenue":')
  await page.locator('[data-chart-import]').setInputFiles({ name: 'replacement.devfusion.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(replacement)) })
  await page.getByRole('dialog', { name: 'Unsaved changes', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Discard changes', exact: true }).evaluate(button => button.click())
  await ready()
  const importedSource = await sourceText()
  assert.deepEqual(JSON.parse(importedSource), [{ Category: 'Imported B', Value: 7 }, { Category: 'Imported C', Value: 9 }], 'Rapid import left stale source text visible')
  await page.waitForTimeout(350)
  assert.equal(await sourceText(), importedSource, 'A delayed typing update overwrote the imported source')
  assert.equal(await cell(0, 'Category').inputValue(), 'Imported B')

  // The table renders a bounded page; all remaining rows stay editable through paging.
  const table = { columns: ['Category', 'First', 'Second'], rows: Array.from({ length: 60 }, (_, index) => [`Item ${index + 1}`, index + 1, 1000 + index * 10]) }
  await importProject({ format: 'devfusion.chart', version: 1, table, config: chartConfig(['First', 'Second']) })
  assert.equal(await chart.locator('[data-chart-grid] tbody tr').count(), 25)
  await action('Next').click(); assert.equal(await cell(25, 'First').inputValue(), '26')
  await action('Next').click(); assert.equal(await chart.locator('[data-chart-grid] tbody tr').count(), 10)
  await edit(59, 'First', '61')
  await action('Previous').click(); await action('Previous').click()
  const fullSvg = (await download('Export SVG')).toString('utf8')
  assert.ok(await plottedGreen(fullSvg) > 0, 'The second series was not plotted before legend interaction')
  const legend = await page.evaluate(source => {
    const holder = document.createElement('div'); holder.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none'
    holder.innerHTML = source; document.body.append(holder)
    try {
      const svg = holder.querySelector('svg'), text = [...svg.querySelectorAll('text')].find(node => node.textContent === 'Second')
      if (!text) throw new Error('Legend label missing')
      const box = text.getBoundingClientRect()
      return { offsetX: box.x + box.width / 2 - Number(svg.getAttribute('width')) / 2, y: box.y + box.height / 2 }
    } finally { holder.remove() }
  }, fullSvg)
  await page.locator('[data-chart-canvas]').scrollIntoViewIfNeeded()
  const canvasBox = await page.locator('[data-chart-canvas]').boundingBox()
  await page.mouse.click(canvasBox.x + canvasBox.width / 2 + legend.offsetX, canvasBox.y + legend.y)
  await settle()
  const hiddenSvg = (await download('Export SVG')).toString('utf8')
  assert.equal(await plottedGreen(hiddenSvg), 0, 'SVG export ignored the hidden legend series')
  const hiddenPng = await download('Export PNG'); assert.equal(hiddenPng.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  await page.locator('[data-chart-canvas]').scrollIntoViewIfNeeded()
  const zoomBox = await page.locator('[data-chart-canvas]').boundingBox()
  await page.mouse.move(zoomBox.x + zoomBox.width / 2, zoomBox.y + zoomBox.height / 2)
  await page.mouse.wheel(0, -600); await settle()
  const zoomSvg = (await download('Export SVG')).toString('utf8')
  assert.ok(normalizedSvg(zoomSvg) !== normalizedSvg(hiddenSvg), 'SVG export ignored the preview zoom range')
  assert.equal(await plottedGreen(zoomSvg), 0)
  await page.getByRole('button', { name: 'Switch to dark theme', exact: true }).click(); await settle(); await ready()
  const darkSvg = (await download('Export SVG')).toString('utf8')
  assert.notEqual(darkSvg, zoomSvg); assert.equal(await plottedGreen(darkSvg), 0, 'Theme change reset legend state')
  await page.setViewportSize({ width: 960, height: 900 }); await settle()
  const resizedSvg = (await download('Export SVG')).toString('utf8')
  assert.ok(normalizedSvg(resizedSvg) === normalizedSvg(darkSvg), 'Responsive resize changed the exported zoom/legend view')
  await page.setViewportSize({ width: 1280, height: 900 }); await settle()
  // A replacement document starts with its own default view even when the kind is unchanged.
  await importProject({ format: 'devfusion.chart', version: 1, table, config: chartConfig(['First', 'Second']) })
  assert.ok(await plottedGreen((await download('Export SVG')).toString('utf8')) > 0, 'Import inherited the prior document legend state')

  await edit(0, 'First', '99')
  await page.evaluate(() => {
    window.__chartSaveResult = false; window.__chartSaved = []
    window.devutils.charts = { saveProject: async request => { window.__chartSaved.push(request); return window.__chartSaveResult } }
  })
  await page.getByRole('link', { name: 'Home', exact: true }).first().click()
  const unsaved = page.getByRole('dialog', { name: 'Unsaved changes', exact: true })
  await unsaved.waitFor(); await unsaved.getByRole('button', { name: 'Keep editing', exact: true }).click()
  assert.equal(await cell(0, 'First').inputValue(), '99')
  await page.getByRole('link', { name: 'Home', exact: true }).first().click(); await unsaved.waitFor()
  await unsaved.getByRole('button', { name: 'Save and continue', exact: true }).click()
  await unsaved.getByRole('alert').waitFor(); assert.equal(await chart.count(), 1, 'Cancelled native save discarded chart changes')
  await page.evaluate(() => { window.__chartSaveResult = true })
  await unsaved.getByRole('button', { name: 'Save and continue', exact: true }).click()
  await chart.waitFor({ state: 'detached' })
  const saved = await page.evaluate(() => window.__chartSaved)
  assert.equal(saved.length, 2); assert.equal(saved[1].kind, 'chart'); assert.equal(JSON.parse(saved[1].content).table.rows[0][1], 99)

  // A rejected edit must remain visibly pending; saving must never acknowledge the old cell value.
  await page.evaluate(() => { delete window.devutils.charts })
  await page.goto(url + '/#/tool/chart.data'); await chart.waitFor()
  const wideTable = { columns: ['Category', 'Value', 'PadA', 'PadB', 'PadC'], rows: Array.from({ length: 1900 }, (_, index) => [`Row ${index + 1}`, index, '你'.repeat(100), 'x'.repeat(100), '']) }
  const wideProject = { format: 'devfusion.chart', version: 1, table: wideTable, config: { ...chartConfig(['Value']), kind: 'histogram' } }
  const targetBytes = 1024 * 1024 - 400
  let remaining = targetBytes - Buffer.byteLength(JSON.stringify(wideProject))
  for (let index = 1; index < wideTable.rows.length && remaining > 0; index++) {
    const length = Math.min(200, remaining); wideTable.rows[index][4] = 'x'.repeat(length); remaining -= length
  }
  assert.equal(remaining, 0); assert.equal(Buffer.byteLength(JSON.stringify(wideProject)), targetBytes)
  await importProject(wideProject)
  const rejected = '你'.repeat(200)
  await cell(0, 'PadC').fill(rejected); await cell(0, 'PadC').press('Enter')
  await chart.getByRole('alert').waitFor()
  assert.equal(await cell(0, 'PadC').inputValue(), rejected, 'Rejected cell text vanished')
  assert.equal(await cell(0, 'PadC').getAttribute('aria-invalid'), 'true')
  assert.equal(await action('Export project').isDisabled(), true, 'Rejected cell edit allowed saving the old project')
  assert.equal(await action('Export CSV').isDisabled(), true)
  await cell(0, 'PadC').press('Escape'); await ready()
  assert.equal(await cell(0, 'PadC').inputValue(), '')
  const unchanged = JSON.parse((await download('Export project')).toString('utf8'))
  assert.equal(unchanged.table.rows[0][4], '', 'Rejected edit altered the committed table')
  assert.equal(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('Revenue') || value.includes('Item 60'))), false, 'Chart data entered persistent preferences')
  assert.deepEqual(errors, []); assert.deepEqual(external, [])
  console.log('Chart grid UI smoke passed: typed table edits, paging, undo/redo, preserved mappings, automatic preview, legend/zoom/theme exports, replacement view reset, confirmed/cancelled save guards and rejected UTF-8 project-capacity edits.')
} finally {
  await page.close({ runBeforeUnload: false }).catch(() => {})
  await browser.close()
  server.closeAllConnections()
  await new Promise(done => server.close(done))
}
