import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname, sep, join } from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readCatalogRows } from '../scripts/i18n-coverage.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const languages = ['en', 'zh', 'es', 'fr', 'de', 'ja', 'ko', 'pt', 'ru', 'ar', 'hi', 'id', 'vi']
const rows = await readCatalogRows()
const text = (language, key) => {
  if (language === 'en') return key
  const row = rows.find(row => row.values[0] === key)
  assert.ok(row, `Missing chart interface message: ${key}`)
  return row.values[languages.indexOf(language)]
}
const chartKinds = ['line', 'area', 'bar', 'stacked-bar', 'pie', 'donut', 'scatter', 'bubble', 'histogram', 'boxplot', 'heatmap', 'radar']
const diagramKinds = ['flowchart', 'sequence', 'class', 'er', 'state', 'gantt']
const root = resolve('out/renderer')
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
    if (!path.startsWith(root + sep)) { response.writeHead(403).end(); return }
    const content = await readFile(path)
    response.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream' }).end(content)
  } catch { response.writeHead(404).end() }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const url = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ channel: process.env.UX_BROWSER_CHANNEL || undefined, headless: true })
const page = await browser.newPage({ viewport: { width: 1180, height: 800 }, acceptDownloads: true })
page.setDefaultTimeout(15000)
const errors = [], external = [], violations = [], requests = []
const engineAsset = target => !/MermaidDiagramEditor/i.test(target) && /chart-engine|diagram-engine|mermaid(?:\.core)?|echarts|flowDiagram|sequenceDiagram/i.test(target)
page.on('pageerror', error => errors.push(error.message))
page.on('request', request => requests.push(request.url()))
await page.route('**/*', route => {
  const target = route.request().url()
  if (target.startsWith(url + '/') || /^(?:blob:|data:)/.test(target)) return route.continue()
  external.push(target)
  return route.abort()
})
await page.exposeFunction('__chartCspViolation', value => violations.push(value))
await page.addInitScript(() => {
  if (!localStorage.getItem('devutils-app')) localStorage.setItem('devutils-app', JSON.stringify({ state: { language: 'en', theme: 'light', launchMode: 'home', sidebarCollapsed: false }, version: 0 }))
  document.addEventListener('securitypolicyviolation', event => window.__chartCspViolation({ directive: event.violatedDirective, uri: event.blockedURI }))
  window.devutils = {
    platform: async () => 'win32',
    app: { trayAvailable: async () => true, onOpenTool: () => () => {} },
    security: { state: async () => ({ idleMinutes: 15, lastLock: null, hasDraft: false }), onVaultLocked: () => () => {} },
    privateBox: { ensureDefault: async () => ({ id: 'chart-fixture' }) }
  }
})
let language = 'en'
const charts = page.locator('[data-chart-studio]')
const diagrams = page.locator('[data-mermaid-editor]')
const studio = type => type === 'chart' ? charts : diagrams
const editor = type => studio(type).locator('.cm-content[contenteditable="true"]').first()
const button = (type, key) => studio(type).getByRole('button', { name: text(language, key), exact: true })
const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
const sourceText = type => editor(type).evaluate(element => [...element.querySelectorAll('.cm-line')].map(line => line.textContent).join('\n'))
const assertImageUnavailable = async (type, label) => {
  for (const key of ['Export SVG', 'Export PNG']) {
    const control = button(type, key)
    assert.ok(await control.count() === 0 || await control.isDisabled(), `${label} enabled ${key}`)
  }
}
const fillSource = async (type, value) => {
  await editor(type).click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText(value)
}
// Historical engine/export fixtures deliberately replace prior documents.
// Navigation cancellation and successful/cancelled saves are exercised separately.
const discardFixtureChanges = async () => {
  await settle()
  const dialog = page.getByRole('dialog', { name: text(language, 'Unsaved changes'), exact: true })
  if (await dialog.count()) await dialog.getByRole('button', { name: text(language, 'Discard changes'), exact: true }).click()
}
const advancedEditor = async type => {
  if (type === 'diagram') {
    await page.locator('[data-diagram-studio]').getByRole('button', { name: text(language, 'Mermaid source'), exact: true }).click()
  } else {
    const source = charts.locator('[data-chart-advanced]')
    if (await source.count() && !await source.evaluate(element => element.open)) await source.locator('summary').click()
  }
  await editor(type).waitFor()
}
const loadExample = async type => {
  await button(type, type === 'chart' ? 'Load chart example' : 'Load diagram example').click()
  await discardFixtureChanges()
}
const importFile = async (type, payload) => {
  await page.locator(type === 'chart' ? '[data-chart-import]' : '[data-diagram-import]').setInputFiles(payload)
  await discardFixtureChanges()
}
const navigate = async type => {
  const before = requests.length
  await page.evaluate(type => { location.hash = `/tool/chart.${type === 'chart' ? 'data' : 'diagrams'}` }, type)
  await discardFixtureChanges()
  await page.locator(type === 'chart' ? '[data-chart-studio]' : '[data-diagram-studio]').waitFor()
  await advancedEditor(type)
  assert.deepEqual(requests.slice(before).filter(engineAsset), [], 'Opening a chart tool loaded a rendering engine before Draw')
}
const preference = async (theme, nextLanguage = 'en') => {
  language = nextLanguage
  await page.evaluate(({ theme, language }) => {
    const value = JSON.parse(localStorage.getItem('devutils-app'))
    value.state.theme = theme
    value.state.language = language
    localStorage.setItem('devutils-app', JSON.stringify(value))
  }, { theme, language })
  await page.reload()
  await page.locator('[data-tool-ready]').waitFor()
  if (await charts.count()) await advancedEditor('chart')
  if (await page.locator('[data-diagram-studio]').count()) await advancedEditor('diagram')
  assert.equal(await page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr')
  assert.equal(await page.locator('html').evaluate(element => element.classList.contains('dark')), theme === 'dark')
}
const download = async (type, key) => {
  const event = page.waitForEvent('download')
  await button(type, key).click()
  const result = await event
  assert.equal(await result.failure(), null, `${key} download failed`)
  return { name: result.suggestedFilename(), bytes: await readFile(await result.path()) }
}
const assertSvg = async (result, label) => {
  assert.match(result.name, /\.svg$/i)
  const details = await page.evaluate(async source => {
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
    const svg = doc.documentElement
    const viewBox = svg.getAttribute('viewBox')?.split(/[\s,]+/).map(Number)
    const dimensions = [parseFloat(svg.getAttribute('width')), parseFloat(svg.getAttribute('height'))]
    const externalUrl = value => [...value.matchAll(/url\s*\(\s*(['"]?)(.*?)\1\s*\)/gi)].some(match => !match[2].trim().startsWith('#'))
    const unsafe = [...doc.querySelectorAll('*')].flatMap(element => {
      const issues = []
      if (/^(script|foreignObject|image|iframe|object|embed|a)$/i.test(element.localName)) issues.push(element.localName)
      for (const attribute of element.attributes) {
        if (/^on/i.test(attribute.localName)) issues.push(attribute.name)
        if (attribute.localName === 'href' && !attribute.value.startsWith('#')) issues.push(attribute.value)
        if (/^(d|points|transform|x|y|cx|cy|r|width|height|viewBox)$/.test(attribute.localName) && /NaN|Infinity/.test(attribute.value)) issues.push(attribute.value)
        if (externalUrl(attribute.value)) issues.push(attribute.value)
      }
      if (element.localName === 'style' && (/@import|@font-face/i.test(element.textContent) || externalUrl(element.textContent))) issues.push('external CSS')
      return issues
    })
    const clipped = []
    if (!unsafe.length && svg.localName === 'svg') {
      const container = document.createElement('div')
      container.inert = true
      container.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none'
      const mounted = document.importNode(svg, true)
      container.append(mounted)
      document.body.append(container)
      try {
        const available = mounted.getBoundingClientRect()
        for (const text of mounted.querySelectorAll('text')) {
          const rect = text.getBoundingClientRect()
          if (rect.width && rect.height && (rect.left < available.left - 1 || rect.top < available.top - 1 || rect.right > available.right + 1 || rect.bottom > available.bottom + 1)) clipped.push(text.textContent)
        }
      } finally { container.remove() }
    }
    const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }))
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = Math.min(image.naturalWidth, 600)
      canvas.height = Math.min(image.naturalHeight, 600)
      const context = canvas.getContext('2d')
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
      const colors = new Set()
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3] > 0) colors.add(`${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`)
      return { parsed: svg.localName === 'svg' && !doc.querySelector('parsererror'), dimensions, viewBox, unsafe, clipped, colors: colors.size, decoded: [image.naturalWidth, image.naturalHeight] }
    } finally { URL.revokeObjectURL(url) }
  }, result.bytes.toString('utf8'))
  assert.equal(details.parsed, true, `${label} export was invalid SVG`)
  assert.deepEqual(details.unsafe, [], `${label} SVG contained unsafe resources or geometry`)
  assert.deepEqual(details.clipped, [], `${label} SVG text extended outside the exported image`)
  assert.ok(details.dimensions.every(value => Number.isFinite(value) && value > 0 && value <= 8192), `${label} SVG had invalid dimensions`)
  if (details.viewBox) assert.ok(details.viewBox.every(Number.isFinite), `${label} SVG viewBox was nonfinite`)
  assert.ok(details.decoded.every(value => value > 0 && value <= 8192), `${label} SVG could not decode`)
  assert.ok(details.colors >= 8, `${label} SVG was blank`)
  return details
}
const assertPng = async (result, label) => {
  assert.match(result.name, /\.png$/i)
  assert.equal(result.bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${label} export was not PNG`)
  const dimensions = [result.bytes.readUInt32BE(16), result.bytes.readUInt32BE(20)]
  assert.ok(dimensions.every(value => value > 0 && value <= 8192), `${label} PNG dimensions exceeded limits`)
  assert.ok(result.bytes.length > 500, `${label} PNG was empty`)
  const decoded = await page.evaluate(async encoded => {
    const image = new Image()
    image.src = `data:image/png;base64,${encoded}`
    await image.decode()
    return [image.naturalWidth, image.naturalHeight]
  }, result.bytes.toString('base64'))
  assert.deepEqual(decoded, dimensions, `${label} PNG failed to decode`)
}
const draw = async type => {
  await button(type, type === 'chart' ? 'Draw chart' : 'Draw diagram').click()
  await button(type, 'Export SVG').waitFor({ state: 'visible' })
  await page.waitForFunction(({ selector, name }) => [...document.querySelectorAll(`${selector} button`)].some(element => element.textContent.trim() === name && !element.disabled), { selector: type === 'chart' ? '[data-chart-studio]' : '[data-diagram-studio]', name: text(language, 'Export SVG') })
}
const applyData = async () => {
  await button('chart', 'Apply data').click()
  await button('chart', 'Draw chart').waitFor({ state: 'visible' })
  await page.waitForFunction(name => [...document.querySelectorAll('[data-chart-studio] button')].some(element => element.textContent.trim() === name && !element.disabled), text(language, 'Draw chart'))
}
const capture = async name => {
  if (!process.env.BRAND_SCREENSHOT_DIR) return
  await mkdir(process.env.BRAND_SCREENSHOT_DIR, { recursive: true })
  await page.locator('[data-chart-studio],[data-diagram-studio]').evaluate(element => {
    for (const panel of element.querySelectorAll('[class*="overflow-auto"]')) { panel.scrollTop = 0; panel.scrollLeft = 0 }
  })
  await settle()
  await page.screenshot({ path: join(process.env.BRAND_SCREENSHOT_DIR, `charts-${name}.png`), animations: 'disabled' })
}
const boundedWorkspace = async (type, label) => {
  await settle()
  const result = await studio(type).evaluate(element => {
    const bounds = element.getBoundingClientRect()
    return {
      overflow: element.scrollWidth > element.clientWidth + 1,
      controls: [...element.querySelectorAll('button,input,select,[role="group"]')].filter(control => {
        const rect = control.getBoundingClientRect()
        const grid = control.closest('.chart-grid-scroll')
        if (grid && grid.scrollWidth > grid.clientWidth) {
          const scroll = grid.getBoundingClientRect()
          if (scroll.left >= bounds.left - 1 && scroll.right <= bounds.right + 1) return false
        }
        return rect.width > 0 && rect.height > 0 && getComputedStyle(control).visibility !== 'hidden' && (rect.left < bounds.left - 1 || rect.right > bounds.right + 1)
      }).map(control => control.getAttribute('aria-label') || control.textContent?.trim() || control.tagName)
    }
  })
  assert.deepEqual(result, { overflow: false, controls: [] }, `${label} clipped controls or overflowed`)
}
const assertDiagramFit = async label => {
  await settle()
  const image = page.locator('[data-diagram-image]')
  const viewport = diagrams.locator('.diagram-preview')
  const [fitted, available] = await Promise.all([image.boundingBox(), viewport.boundingBox()])
  assert.ok(fitted && available && fitted.width < available.width && fitted.height < available.height, `${label} Fit exceeded the preview width or height`)
  assert.equal(await viewport.evaluate(element => element.scrollWidth <= element.clientWidth + 1 && element.scrollHeight <= element.clientHeight + 1), true, `${label} Fit left clipped diagram content`)
}

try {
  await page.goto(`${url}/#/`)
  await page.locator('#workspace').waitFor()
  assert.equal(requests.some(engineAsset), false, 'Chart engines loaded before a chart action')
  await navigate('chart')
  await assertImageUnavailable('chart', 'Empty chart')
  for (const theme of ['light', 'dark']) {
    await preference(theme)
    for (const kind of chartKinds) {
      await charts.getByLabel('Chart type', { exact: true }).selectOption(kind)
      await loadExample('chart')
      await draw('chart')
      await page.locator('[data-chart-canvas] canvas').first().waitFor()
      await assertSvg(await download('chart', 'Export SVG'), `${theme} ${kind}`)
      await assertPng(await download('chart', 'Export PNG'), `${theme} ${kind}`)
      await boundedWorkspace('chart', `${theme} ${kind}`)
      if (['line', 'scatter', 'boxplot', 'histogram', 'heatmap', 'radar'].includes(kind)) await capture(`${kind}-${theme}`)
    }
  }
  console.log('PASS all 12 data charts in light/dark render finite, nonblank SVG and valid PNG')

  await charts.getByLabel('Chart type', { exact: true }).selectOption('line')
  await loadExample('chart')
  const numericCell = charts.locator('[data-chart-cell="0:api_ms"] input')
  await numericCell.fill('121')
  await numericCell.press('Enter')
  await page.waitForFunction(() => [...document.querySelectorAll('[data-chart-studio] button')].some(element => element.textContent.trim() === 'Export SVG' && !element.disabled))
  const gridEdited = JSON.parse((await download('chart', 'Export project')).bytes.toString('utf8'))
  assert.equal(gridEdited.table.rows[0][gridEdited.table.columns.indexOf('api_ms')], 121, 'Direct grid editing did not update chart data')
  assert.equal(await charts.getByRole('alert').count(), 0, 'A valid cell edit did not render automatically')
  await numericCell.fill('not-a-number')
  await numericCell.press('Enter')
  assert.equal(await numericCell.getAttribute('aria-invalid'), 'true', 'Invalid numeric cell was silently accepted')
  assert.equal(await button('chart', 'Export SVG').isDisabled(), true, 'An uncommitted invalid cell allowed image export')
  await numericCell.press('Escape')
  assert.equal(await numericCell.inputValue(), '121', 'Escape did not restore the previous valid cell')
  await charts.getByLabel('Category / X column', { exact: true }).selectOption('release')
  await charts.getByLabel('worker_ms', { exact: true }).uncheck()
  await charts.getByLabel('Chart title', { exact: true }).fill('Mapping persistence fixture')
  await charts.getByLabel('Chart type', { exact: true }).selectOption('bar')
  const asBar = JSON.parse((await download('chart', 'Export project')).bytes.toString('utf8'))
  assert.equal(asBar.config.x, 'release', 'Line to Bar reset a compatible X mapping')
  assert.deepEqual(asBar.config.y, ['api_ms'], 'Line to Bar reset compatible value columns')
  assert.equal(asBar.config.title, 'Mapping persistence fixture')
  await charts.getByLabel('Chart type', { exact: true }).selectOption('line')
  const asLine = JSON.parse((await download('chart', 'Export project')).bytes.toString('utf8'))
  assert.equal(asLine.config.x, 'release')
  assert.deepEqual(asLine.config.y, ['api_ms'])
  console.log('PASS direct cell editing auto-renders, invalid numeric input preserves data, and compatible mappings survive Line/Bar changes')

  await charts.getByLabel('Chart type', { exact: true }).selectOption('line')
  await loadExample('chart')
  await draw('chart')
  await charts.getByLabel('Chart image background', { exact: true }).selectOption('#ffffff')
  const whiteSvg = await download('chart', 'Export SVG')
  const whiteContrast = await page.evaluate(source => {
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
    const fills = [...doc.querySelectorAll('text')].filter(element => element.textContent.trim()).map(element => element.getAttribute('fill') ?? element.style.fill).filter(value => /^#[\da-f]{6}$/i.test(value))
    const contrast = value => {
      const channels = [1, 3, 5].map(start => parseInt(value.slice(start, start + 2), 16) / 255).map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
      return 1.05 / (.05 + channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722)
    }
    return { labels: fills.length, minimum: Math.min(...fills.map(contrast)) }
  }, whiteSvg.bytes.toString('utf8'))
  assert.ok(whiteContrast.labels >= 5 && whiteContrast.minimum >= 4.5, 'White-background export retained pale dark-theme text')
  await assertPng(await download('chart', 'Export PNG'), 'Dark theme with white export background')
  await charts.getByLabel('Chart image background', { exact: true }).selectOption('transparent')
  const original = await sourceText('chart')
  const projectDownload = await download('chart', 'Export project')
  const project = JSON.parse(projectDownload.bytes.toString('utf8'))
  assert.equal(project.format, 'devfusion.chart')
  assert.equal(project.version, 1)
  assert.equal(project.config.kind, 'line')
  assert.ok(project.table.rows.length > 0 && project.table.columns.includes(project.config.x))
  const csvDownload = await download('chart', 'Export CSV')
  assert.match(csvDownload.name, /\.csv$/i)
  assert.ok(csvDownload.bytes.toString('utf8').includes(project.table.columns[0]))
  await importFile('chart', { name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{bad') })
  await charts.getByRole('alert').waitFor()
  assert.equal(await sourceText('chart'), original, 'Failed chart import replaced existing data')
  await importFile('chart', { name: 'future.chart.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...project, version: 99 })) })
  await charts.getByRole('alert').waitFor()
  assert.equal(await sourceText('chart'), original, 'Unsupported project replaced existing data')
  await fillSource('chart', 'label,value\nchanged,42\nother,24')
  assert.equal(await button('chart', 'Export SVG').isDisabled(), true, 'Stale data chart could still export an image')
  assert.equal(await button('chart', 'Export PNG').isDisabled(), true)
  await importFile('chart', { name: projectDownload.name, mimeType: 'application/json', buffer: projectDownload.bytes })
  await draw('chart')
  const roundtrip = JSON.parse((await download('chart', 'Export project')).bytes.toString('utf8'))
  assert.deepEqual(roundtrip, project, 'Chart project import/export changed table or mappings')
  await importFile('chart', { name: csvDownload.name, mimeType: 'text/csv', buffer: csvDownload.bytes })
  await draw('chart')
  const csvRoundtrip = JSON.parse((await download('chart', 'Export project')).bytes.toString('utf8'))
  assert.deepEqual(csvRoundtrip.table, project.table, 'CSV import/export changed data values or types')
  await charts.getByLabel('Chart title', { exact: true }).fill('Latency regression fixture')
  await charts.getByLabel('X axis title', { exact: true }).fill('Release version')
  await charts.getByLabel('Y axis title', { exact: true }).fill('Duration in milliseconds')
  await charts.getByLabel('Category / X column', { exact: true }).selectOption('release')
  await charts.getByLabel('worker_ms', { exact: true }).uncheck()
  const editedCsv = csvDownload.bytes.toString('utf8').replace('120', '121')
  await fillSource('chart', editedCsv)
  await applyData()
  const applied = JSON.parse((await download('chart', 'Export project')).bytes.toString('utf8'))
  assert.equal(applied.config.title, 'Latency regression fixture', 'Apply discarded a custom chart title')
  assert.equal(applied.config.xLabel, 'Release version', 'Apply discarded the X axis label')
  assert.equal(applied.config.yLabel, 'Duration in milliseconds', 'Apply discarded the Y axis label')
  assert.equal(applied.config.x, 'release')
  assert.deepEqual(applied.config.y, ['api_ms'], 'Apply discarded custom series selection')
  assert.equal(applied.table.rows[0][applied.table.columns.indexOf('api_ms')], 121, 'Apply ignored edited data')
  await draw('chart')
  await charts.getByLabel('Chart type', { exact: true }).selectOption('scatter')
  await loadExample('chart')
  const valueInputs = charts.locator('fieldset input')
  assert.equal(await valueInputs.count(), 4)
  assert.ok((await valueInputs.evaluateAll(inputs => inputs.map(input => input.type))).every(type => type === 'radio'), 'Scatter allowed multiple Y value series')
  await charts.getByLabel('requests', { exact: true }).check()
  const scatterProject = JSON.parse((await download('chart', 'Export project')).bytes.toString('utf8'))
  assert.deepEqual(scatterProject.config.y, ['requests'])
  await fillSource('chart', 'label,value\nprivate-chart-session-marker,42')
  await navigate('diagram')
  await navigate('chart')
  assert.ok(!(await sourceText('chart')).includes('private-chart-session-marker'), 'Chart source survived route unmount')
  assert.equal(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('private-chart-session-marker'))), false, 'Chart data leaked into persistent preferences')
  console.log('PASS project/CSV roundtrip, Apply preserves mapping, scatter selection, failed import preservation, stale image guard and memory-only lifecycle')

  await navigate('diagram')
  await assertImageUnavailable('diagram', 'Empty diagram')
  for (const theme of ['light', 'dark']) {
    await preference(theme)
    for (const kind of diagramKinds) {
      await diagrams.getByLabel('Diagram type', { exact: true }).selectOption(kind)
      await loadExample('diagram')
      await draw('diagram')
      await page.locator('[data-diagram-image]').evaluate(async image => { await image.decode() })
      await assertDiagramFit(`${theme} ${kind}`)
      const diagramSvg = await assertSvg(await download('diagram', 'Export SVG'), `${theme} ${kind}`)
      await assertPng(await download('diagram', 'Export PNG'), `${theme} ${kind}`)
      await boundedWorkspace('diagram', `${theme} ${kind}`)
      assert.equal(await page.locator('[inert]').count(), 0, `${kind} leaked a temporary render container`)
      if (['flowchart', 'sequence', 'class', 'er'].includes(kind)) await capture(`${kind}-${theme}`)
      if (kind === 'gantt' || kind === 'sequence') {
        const zoom = diagrams.getByLabel('Zoom', { exact: true })
        const image = page.locator('[data-diagram-image]')
        const viewport = diagrams.locator('.diagram-preview')
        await zoom.selectOption('100')
        await settle()
        const box = await image.boundingBox()
        assert.ok(box && Math.abs(box.width - diagramSvg.dimensions[0]) <= 1, '100% diagram zoom did not use native SVG dimensions')
        const pan = await viewport.evaluate(element => {
          element.scrollLeft = element.scrollWidth - element.clientWidth
          return { scrolled: element.scrollLeft, overflow: element.scrollWidth > element.clientWidth }
        })
        assert.ok(pan.overflow && pan.scrolled > 0, 'A wide native diagram could not be panned')
        await zoom.selectOption('150')
        await settle()
        const enlarged = await image.boundingBox()
        assert.ok(enlarged && Math.abs(enlarged.width - diagramSvg.dimensions[0] * 1.5) <= 2, 'Diagram zoom was not proportional')
        await button('diagram', 'Fit').click()
        await settle()
        assert.equal(await zoom.inputValue(), 'fit')
        await assertDiagramFit(`${theme} ${kind} after zoom`)
      }
    }
  }
  console.log('PASS all six developer diagrams in light/dark decode with bounded safe SVG and valid PNG')

  await diagrams.getByLabel('Diagram type', { exact: true }).selectOption('flowchart')
  await loadExample('diagram')
  await draw('diagram')
  const diagramSource = await sourceText('diagram')
  const sourceDownload = await download('diagram', 'Export source')
  assert.equal(sourceDownload.bytes.toString('utf8'), diagramSource)
  await importFile('diagram', { name: 'malicious.mmd', mimeType: 'text/plain', buffer: Buffer.from('%%{init:{"securityLevel":"loose"}}%%\nflowchart LR\nA-->B') })
  await diagrams.getByRole('alert').waitFor()
  assert.equal(await sourceText('diagram'), diagramSource, 'Rejected diagram import replaced the existing source')
  await fillSource('diagram', 'flowchart LR\nA -->')
  assert.equal(await button('diagram', 'Export SVG').isDisabled(), true)
  assert.equal(await button('diagram', 'Export PNG').isDisabled(), true)
  await button('diagram', 'Draw diagram').click()
  await diagrams.getByRole('alert').waitFor()
  assert.equal(await button('diagram', 'Export SVG').isDisabled(), true, 'Invalid syntax enabled export')
  await importFile('diagram', { name: sourceDownload.name, mimeType: 'text/plain', buffer: sourceDownload.bytes })
  await draw('diagram')
  assert.equal((await download('diagram', 'Export source')).bytes.toString('utf8'), diagramSource, 'Diagram source roundtrip changed labels or syntax')
  await fillSource('diagram', 'flowchart LR\nA-->B\n%% ' + '界'.repeat(6000))
  await diagrams.getByRole('alert').filter({ hasText: '16 KiB' }).waitFor()
  assert.equal(await sourceText('diagram'), diagramSource, 'An oversized UTF-8 editor transaction replaced the previous source')
  assert.ok(Buffer.byteLength(await sourceText('diagram'), 'utf8') <= 16 * 1024, 'Editor retained source beyond the supported reimport byte limit')
  assert.equal((await download('diagram', 'Export source')).bytes.toString('utf8'), diagramSource, 'Rejected UTF-8 edit changed the safely exportable source')
  await fillSource('diagram', 'flowchart LR\nA[private-diagram-session-marker]-->B')
  await navigate('chart')
  await navigate('diagram')
  assert.ok(!(await sourceText('diagram')).includes('private-diagram-session-marker'), 'Diagram source survived route unmount')
  assert.equal(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('private-diagram-session-marker'))), false, 'Diagram source leaked into persistent preferences')
  console.log('PASS source roundtrip, unsafe import preservation, syntax recovery and memory-only diagram lifecycle')

  for (const nextLanguage of ['en', 'vi', 'ar']) {
    for (const theme of ['light', 'dark']) {
      await preference(theme, nextLanguage)
      for (const type of ['chart', 'diagram']) {
        await navigate(type)
        const select = studio(type).getByLabel(text(language, type === 'chart' ? 'Chart type' : 'Diagram type'), { exact: true })
        await select.selectOption(type === 'chart' ? 'bar' : 'sequence')
        await loadExample(type)
        await draw(type)
        for (const width of [1180, 720, 480]) {
          await page.setViewportSize({ width, height: 800 })
          await boundedWorkspace(type, `${language} ${theme} ${type} ${width}px`)
          assert.ok(await button(type, type === 'chart' ? 'Draw chart' : 'Draw diagram').isVisible())
          const inputTab = studio(type).getByRole('tab', { name: text(language, 'Input'), exact: true })
          if (await inputTab.count()) {
            await inputTab.click()
            assert.ok(await select.isVisible(), `${language} ${width}px input mapping was unreachable`)
            if (width === 480) {
              await draw(type)
              const afterDraw = studio(type).getByRole('tab', { name: text(language, 'Results'), exact: true })
              assert.equal(await afterDraw.getAttribute('aria-selected'), 'true', `${language} drawing again from Input did not reveal Results`)
              await inputTab.click()
            }
            await inputTab.focus()
            await page.keyboard.press('End')
            const resultsTab = studio(type).getByRole('tab', { name: text(language, 'Results'), exact: true })
            assert.equal(await resultsTab.getAttribute('aria-selected'), 'true')
            assert.ok(await button(type, 'Export SVG').isVisible())
          }
          assert.ok(await button(type, 'Export SVG').isEnabled())
          if (type === 'diagram') await assertDiagramFit(`${language} ${theme} ${width}px`)
          if (width === 720 || width === 480) await capture(`${type}-${language}-${theme}-${width}`)
        }
        await page.setViewportSize({ width: 1180, height: 800 })
      }
    }
  }
  console.log('PASS responsive chart/diagram EN/VI/AR light/dark pane access and keyboard at 1180/720/480px')
  await page.setViewportSize({ width: 1180, height: 800 })
  await preference('light', 'en')
  await navigate('chart')
  const longColumns = Array.from({ length: 24 }, (_, index) => `metric_${index}_`.padEnd(80, 'x'))
  const compactProject = { format: 'devfusion.chart', version: 1, table: { columns: longColumns, rows: Array.from({ length: 5000 }, () => Array(24).fill(1)) }, config: { kind: 'histogram', title: '', x: longColumns[0], y: [longColumns[1]], group: '', size: '', bins: 10, xLabel: '', yLabel: '' } }
  await importFile('chart', { name: 'compact.devfusion.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(compactProject)) })
  await button('chart', 'Draw chart').waitFor({ state: 'visible' })
  await page.waitForFunction(() => !document.querySelector('[data-chart-import]')?.disabled)
  assert.equal(await charts.getByLabel('Data format', { exact: true }).inputValue(), 'csv', 'Valid compact project expanded beyond the editor budget instead of using exact CSV')
  const compactDownload = await download('chart', 'Export project')
  const importedCompact = JSON.parse(compactDownload.bytes.toString('utf8'))
  assert.deepEqual(importedCompact.config, compactProject.config)
  const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
  assert.equal(digest(importedCompact.table), digest(compactProject.table), 'Compact project import changed any table cell')
  await importFile('chart', { name: compactDownload.name, mimeType: 'application/json', buffer: compactDownload.bytes })
  await page.waitForFunction(() => !document.querySelector('[data-chart-import]')?.disabled)
  const compactAgain = JSON.parse((await download('chart', 'Export project')).bytes.toString('utf8'))
  assert.equal(digest(compactAgain), digest(importedCompact), 'Compact project did not round-trip exactly')
  const beforeLargeFailure = await sourceText('chart')
  for (const invalid of [{ name: 'oversized.csv', mimeType: 'text/csv', buffer: Buffer.alloc(1024 * 1024 + 1, 65) }, { name: 'invalid-utf8.csv', mimeType: 'text/csv', buffer: Buffer.from([0xff]) }]) {
    await importFile('chart', invalid)
    await charts.getByRole('alert').waitFor()
    await page.waitForFunction(() => !document.querySelector('[data-chart-import]')?.disabled)
    assert.equal(await sourceText('chart'), beforeLargeFailure, 'Failed oversized or invalid UTF-8 import replaced prior project data')
    const preserved = JSON.parse((await download('chart', 'Export project')).bytes.toString('utf8'))
    assert.equal(digest(preserved), digest(importedCompact), 'Failed import changed a valid compact project')
  }
  console.log('PASS bounded compact project source/export roundtrip and oversized/invalid-UTF8 import preservation')
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  assert.deepEqual(violations, [])
  assert.equal(await page.locator('[inert]').count(), 0)
  console.log('PASS responsive EN/VI/AR light/dark at 1180/720/480px; unchanged CSP; no remote requests, page errors or leaked diagram containers')
} catch (error) {
  console.error(error)
  console.error('Chart UI diagnostics', JSON.stringify(await page.evaluate(() => ({ url: location.href, selects: [...document.querySelectorAll('[data-chart-studio] select,[data-diagram-studio] select')].map(select => ({ label: select.labels?.[0]?.textContent, value: select.value, visible: select.getBoundingClientRect().width > 0 })), alerts: [...document.querySelectorAll('[role="alert"]')].map(alert => alert.textContent) }))))
  await capture('failure')
  throw error
} finally {
  await page.close({ runBeforeUnload: false })
  await browser.close()
  await new Promise(done => server.close(done))
}
