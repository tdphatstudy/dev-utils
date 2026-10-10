import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname, sep, join } from 'node:path'
import assert from 'node:assert/strict'
import { readCatalogRows } from '../scripts/i18n-coverage.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const languages = ['en', 'zh', 'es', 'fr', 'de', 'ja', 'ko', 'pt', 'ru', 'ar', 'hi', 'id', 'vi']
const rows = await readCatalogRows()
const translated = (language, key) => {
  if (language === 'en') return key
  const row = rows.find(row => row.values[0] === key)
  assert.ok(row, `Missing canvas interface message: ${key}`)
  return row.values[languages.indexOf(language)]
}
const root = resolve('out/renderer')
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }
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
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
page.setDefaultTimeout(15000)
const errors = [], external = [], violations = [], requests = []
page.on('pageerror', error => errors.push(error.message))
page.on('request', request => requests.push(request.url()))
await page.route('**/*', route => {
  const target = route.request().url()
  if (target.startsWith(url + '/') || /^(?:blob:|data:)/.test(target)) return route.continue()
  external.push(target)
  return route.abort()
})
await page.exposeFunction('__diagramCanvasCspViolation', value => violations.push(value))
await page.addInitScript(() => {
  if (!localStorage.getItem('devutils-app')) localStorage.setItem('devutils-app', JSON.stringify({ state: { language: 'en', theme: 'light', launchMode: 'home', sidebarCollapsed: false }, version: 0 }))
  document.addEventListener('securitypolicyviolation', event => window.__diagramCanvasCspViolation({ directive: event.violatedDirective, uri: event.blockedURI }))
  window.__diagramCanvasFixture = { saves: [], cancelSave: false }
  window.devutils = {
    platform: async () => 'win32',
    app: { trayAvailable: async () => true, onOpenTool: () => () => {} },
    security: { state: async () => ({ idleMinutes: 15, lastLock: null, hasDraft: false }), onVaultLocked: () => () => {} },
    privateBox: { ensureDefault: async () => ({ id: 'diagram-canvas-fixture' }) },
    charts: { saveProject: async payload => { window.__diagramCanvasFixture.saves.push(payload); return !window.__diagramCanvasFixture.cancelSave } }
  }
})
let language = 'en'
const studio = page.locator('[data-diagram-studio]')
const button = key => studio.getByRole('button', { name: translated(language, key), exact: true })
const label = key => studio.getByLabel(translated(language, key), { exact: true })
const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
const camera = () => page.locator('[data-diagram-viewport]').evaluate(element => ({ x: -Number(element.dataset.cameraX), y: -Number(element.dataset.cameraY) }))
const panTo = async (x, y) => {
  const at = await camera(), box = await page.locator('[data-diagram-viewport]').boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(x - at.x, y - at.y)
  await settle()
}
const download = async key => {
  const event = page.waitForEvent('download')
  await button(key).click()
  const result = await event
  assert.equal(await result.failure(), null, `${key} download failed`)
  return { name: result.suggestedFilename(), bytes: await readFile(await result.path()) }
}
const preference = async (theme, nextLanguage) => {
  language = nextLanguage
  await page.evaluate(({ theme, language }) => {
    const value = JSON.parse(localStorage.getItem('devutils-app'))
    value.state.theme = theme
    value.state.language = language
    localStorage.setItem('devutils-app', JSON.stringify(value))
  }, { theme, language })
  await page.reload()
  await studio.waitFor()
  assert.equal(await page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr')
}
const capture = async name => {
  if (!process.env.BRAND_SCREENSHOT_DIR) return
  await mkdir(process.env.BRAND_SCREENSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(process.env.BRAND_SCREENSHOT_DIR, `diagram-canvas-${name}.png`), animations: 'disabled' })
}
const assertWorkspaceBounds = async name => {
  await settle()
  const bounds = await studio.evaluate(element => {
    const available = element.getBoundingClientRect()
    const visible = [...element.querySelectorAll('button,input,select')].filter(control => {
      const box = control.getBoundingClientRect()
      return box.width > 0 && box.height > 0 && getComputedStyle(control).visibility !== 'hidden'
    })
    return {
      overflow: element.scrollWidth > element.clientWidth + 1,
      clipped: visible.filter(control => {
        if (control.closest('.diagram-palette')) return false
        const box = control.getBoundingClientRect()
        return box.left < available.left - 1 || box.right > available.right + 1
      }).map(control => control.getAttribute('aria-label') || control.textContent?.trim() || control.tagName)
    }
  })
  assert.deepEqual(bounds, { overflow: false, clipped: [] }, `${name} clipped canvas controls`)
}
const assertPaletteReachable = async name => {
  const palette = studio.locator('.diagram-palette')
  const viewport = await palette.boundingBox()
  const workspace = await studio.boundingBox()
  assert.ok(viewport && workspace && viewport.x >= workspace.x - 1 && viewport.x + viewport.width <= workspace.x + workspace.width + 1, `${name} palette viewport exceeded the workspace`)
  for (const shape of ['Rectangle', 'Rounded rectangle', 'Ellipse', 'Decision', 'Database', 'Note']) {
    const control = palette.getByRole('button', { name: translated(language, 'Add {shape}').replace('{shape}', translated(language, shape)), exact: true })
    await control.scrollIntoViewIfNeeded()
    await control.focus()
    const reachable = await control.evaluate(element => {
      const box = element.getBoundingClientRect()
      const bounds = element.closest('.diagram-palette').getBoundingClientRect()
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return box.left >= bounds.left - 1 && box.right <= bounds.right + 1 && box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1 && element.contains(hit)
    })
    assert.equal(reachable, true, `${name} ${shape} could not be reached in the palette`)
  }
  await palette.evaluate(element => { element.scrollLeft = 0; element.scrollTop = 0 })
}
const assertInspectorExportsReachable = async name => {
  for (const key of ['Export SVG', 'Export PNG']) {
    const control = button(key)
    await control.scrollIntoViewIfNeeded()
    const reachable = await control.evaluate(element => {
      const box = element.getBoundingClientRect()
      const bounds = element.closest('.diagram-workspace').getBoundingClientRect()
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return box.left >= bounds.left - 1 && box.right <= bounds.right + 1 && box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1 && element.contains(hit)
    })
    assert.equal(reachable, true, `${name} inspector ${key} could not be reached`)
  }
  await studio.locator('.diagram-properties').evaluate(element => { element.scrollTop = 0 })
  await studio.locator('.diagram-workspace').evaluate(element => { element.scrollTop = 0 })
}
const assertSvg = async result => {
  assert.match(result.name, /\.svg$/i)
  const source = result.bytes.toString('utf8')
  const decoded = await page.evaluate(async source => {
    const parsed = new DOMParser().parseFromString(source, 'image/svg+xml')
    const svg = parsed.documentElement
    const unsafe = [...parsed.querySelectorAll('*')].flatMap(element => {
      const values = []
      if (/^(script|foreignObject|image|iframe|object|embed|a)$/i.test(element.localName)) values.push(element.localName)
      for (const attribute of element.attributes) {
        if (/^on/i.test(attribute.name) || attribute.localName === 'href' && !attribute.value.startsWith('#')) values.push(attribute.name)
        if (/NaN|Infinity/.test(attribute.value)) values.push(attribute.value)
        if (/url\s*\(/i.test(attribute.value) && [...attribute.value.matchAll(/url\s*\(\s*(['"]?)(.*?)\1\s*\)/gi)].some(match => !match[2].startsWith('#'))) values.push(attribute.value)
      }
      return values
    })
    const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }))
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      return { valid: svg.localName === 'svg' && !parsed.querySelector('parsererror'), unsafe, labels: [...parsed.querySelectorAll('text')].map(element => element.textContent), dimensions: [image.naturalWidth, image.naturalHeight] }
    } finally { URL.revokeObjectURL(url) }
  }, source)
  assert.equal(decoded.valid, true, 'Canvas export was not valid SVG')
  assert.deepEqual(decoded.unsafe, [], 'Canvas SVG included an active resource or nonfinite geometry')
  assert.ok(decoded.dimensions.every(value => value > 0 && value <= 8192), 'Canvas SVG could not decode within its size limits')
  return decoded
}
const assertPng = async result => {
  assert.match(result.name, /\.png$/i)
  assert.equal(result.bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  const dimensions = [result.bytes.readUInt32BE(16), result.bytes.readUInt32BE(20)]
  assert.ok(dimensions.every(value => value > 0 && value <= 4096) && dimensions[0] * dimensions[1] <= 8 * 1024 * 1024)
  const decoded = await page.evaluate(async encoded => {
    const image = new Image()
    image.src = `data:image/png;base64,${encoded}`
    await image.decode()
    return [image.naturalWidth, image.naturalHeight]
  }, result.bytes.toString('base64'))
  assert.deepEqual(decoded, dimensions, 'Canvas PNG could not decode')
}
const project = async () => {
  const count = await page.evaluate(() => window.__diagramCanvasFixture.saves.length)
  await button('Save diagram project').click()
  await page.waitForFunction(count => window.__diagramCanvasFixture.saves.length > count, count)
  const saved = await page.evaluate(() => window.__diagramCanvasFixture.saves.at(-1))
  assert.equal(saved.kind, 'diagram')
  assert.equal(typeof saved.content, 'string')
  return JSON.parse(saved.content)
}
const node = id => page.locator(`[data-diagram-node="${id}"]`)
const clickNode = async id => {
  const box = await node(id).boundingBox()
  assert.ok(box, `Shape ${id} was unavailable on the canvas`)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}
const drag = async (target, dx, dy) => {
  const box = await target.boundingBox()
  assert.ok(box, 'A canvas drag target was absent')
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 8 })
  await page.mouse.up()
  await settle()
}
const inlineLabel = async (id, value) => {
  await node(id).dblclick()
  const input = page.locator('[data-diagram-inline-label]')
  await input.fill(value)
  await input.press('ControlOrMeta+Enter')
  await input.waitFor({ state: 'hidden' })
}
const unsaved = () => page.getByRole('dialog', { name: translated(language, 'Unsaved changes'), exact: true })

try {
  await page.goto(`${url}/#/tool/chart.diagrams`)
  await studio.waitFor()
  await page.locator('[data-diagram-canvas]').waitFor()
  await settle()
  const trackpadBounds = await page.locator('[data-diagram-viewport]').boundingBox()
  await page.locator('[data-diagram-viewport]').evaluate((element, box) => {
    for (let index = 0; index < 80; index++) element.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -.15, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 }))
  }, trackpadBounds)
  await settle()
  assert.ok(Number(await label('Zoom').inputValue()) > 101, 'Small trackpad pinch deltas were discarded instead of accumulating')
  await button('Fit').click()
  await settle()
  const fitCamera = await camera()
  await page.mouse.move(trackpadBounds.x + trackpadBounds.width / 2, trackpadBounds.y + trackpadBounds.height / 2)
  await page.mouse.wheel(-45, 30)
  await settle()
  const swiped = await camera()
  assert.ok(Math.abs(swiped.x - fitCamera.x + 45) < 2 && Math.abs(swiped.y - fitCamera.y - 30) < 2, 'Two-finger swipe could not pan when the entire canvas fit the viewport')
  await button('Fit').click()
  await settle()
  const resetFit = await camera()
  assert.ok(Math.abs(resetFit.x - fitCamera.x) < 1 && Math.abs(resetFit.y - fitCamera.y) < 1, 'Fit did not recenter after a trackpad swipe')
  await label('Zoom').selectOption('100')
  await panTo(0, 0)
  console.log('PASS small batched trackpad pinch deltas, two-axis swipe at Fit scale and Fit recentering')
  assert.equal(await page.locator('[data-diagram-node]').count(), 0, 'Canvas did not start empty')
  assert.equal(requests.some(target => /diagram-engine|mermaid(?:\.core)?|echarts|chart-engine/i.test(target)), false, 'Opening the canvas loaded an optional rendering engine')
  assert.equal(await button('Export SVG').isDisabled(), true, 'Empty canvas enabled image export')
  for (const shape of ['Rectangle', 'Rounded rectangle', 'Ellipse', 'Decision', 'Database', 'Note']) {
    await studio.getByRole('button', { name: `Add ${shape}`, exact: true }).click()
  }
  const initial = await project()
  assert.equal(initial.format, 'devfusion.diagram')
  assert.equal(initial.version, 1)
  assert.deepEqual(initial.nodes.map(node => node.shape), ['rectangle', 'rounded', 'ellipse', 'diamond', 'database', 'note'])
  assert.equal(initial.edges.length, 0)
  assert.equal(await page.locator('[data-diagram-node]').count(), 6)
  await studio.getByRole('button', { name: 'Add Rectangle', exact: true }).dragTo(page.locator('[data-diagram-canvas]'), { targetPosition: { x: 280, y: 250 } })
  await page.waitForFunction(() => document.querySelectorAll('[data-diagram-node]').length === 7)
  const dropped = await project()
  assert.equal(dropped.nodes.at(-1).shape, 'rectangle', 'Dragging from the palette did not create the requested shape')
  await button('Delete selected').click()
  assert.equal(await page.locator('[data-diagram-node]').count(), 6)
  await studio.getByRole('button', { name: 'Add Rectangle', exact: true }).click()
  const transient = (await project()).nodes.at(-1)
  await button('Connect').click()
  await clickNode(transient.id)
  assert.equal(await button('Cancel connection').count(), 1, 'Connecting did not retain the first selected shape')
  await button('Undo').click()
  await page.waitForFunction(() => document.querySelectorAll('[data-diagram-node]').length === 6)
  await button('Cancel connection').waitFor({ state: 'hidden' })
  await button('Select').click()
  console.log('PASS shape palette creates six editable canvas shapes without loading Mermaid')

  const first = initial.nodes[0], second = initial.nodes[1]
  const firstBox = await node(first.id).boundingBox()
  const scale = firstBox.width / first.width
  await drag(node(first.id), 64, 32)
  const moved = (await project()).nodes.find(item => item.id === first.id)
  assert.ok(Math.abs(moved.x - first.x - 64 / scale) < 3 && Math.abs(moved.y - first.y - 32 / scale) < 3, 'Dragging did not move the shape by the canvas distance')
  await clickNode(first.id)
  await drag(page.locator(`[data-diagram-resize="${first.id}"]`), 40, 20)
  const resized = (await project()).nodes.find(item => item.id === first.id)
  assert.ok(resized.width > moved.width && resized.height > moved.height, 'Dragging the resize handle did not resize the selected shape')
  await button('Connect').click()
  await clickNode(first.id)
  await clickNode(second.id)
  const connected = await project()
  assert.equal(connected.edges.length, 1)
  assert.equal(connected.edges[0].from, first.id)
  assert.equal(connected.edges[0].to, second.id)
  assert.equal(await page.locator('[data-diagram-edge]').count(), 1)
  const connection = page.locator(`[data-diagram-edge="${connected.edges[0].id}"]`)
  await connection.focus()
  await connection.press('Enter')
  await label('Connection label').fill('request → response')
  await label('Connection label').blur()
  const annotated = await project()
  assert.equal(annotated.edges[0].label, 'request → response', 'Connection inspector lost the edited label')
  console.log('PASS shape dragging, resize, connection creation and editable connection labels')

  const privateLabel = 'private-diagram-canvas-marker <script> literal & tiếng Việt'
  await inlineLabel(first.id, privateLabel)
  await button('Undo').click()
  assert.equal((await project()).nodes.find(item => item.id === first.id).label, resized.label, 'Undo did not restore the previous shape label')
  await button('Redo').click()
  const edited = await project()
  assert.equal(edited.nodes.find(item => item.id === first.id).label, privateLabel, 'Redo did not restore the edited shape label')
  await clickNode(first.id)
  await label('Fill color').fill('#fef3c7')
  await label('Fill color').blur()
  const styled = await project()
  assert.equal(styled.nodes.find(item => item.id === first.id).fill, '#fef3c7')
  await clickNode(first.id)
  await button('Delete selected').click()
  const deleted = await project()
  assert.ok(!deleted.nodes.some(item => item.id === first.id))
  assert.equal(deleted.edges.length, 0, 'Deleting a shape retained dangling connections')
  await button('Undo').click()
  assert.deepEqual(await project(), styled, 'Undo did not restore both the shape and its connection')
  const svg = await assertSvg(await download('Export SVG'))
  assert.ok(svg.labels.join('\n').includes('<script>') && svg.labels.join('\n').includes('Việt'), 'Canvas SVG lost literal Unicode or escaped label text')
  await assertPng(await download('Export PNG'))
  assert.equal(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('private-diagram-canvas-marker'))), false, 'Canvas content leaked into persistent preferences')
  await button('Select').click()
  await button('Fit').click()
  await capture('desktop')
  console.log('PASS label editing, undo/redo, cascading delete, safe SVG/PNG decoding and memory-only content')

  // Navigation and grouped edits use real input events, then undo to the same document.
  const beforeConvenience = await project()
  await label('Zoom').selectOption('200')
  await settle()
  const viewport = page.locator('[data-diagram-viewport]')
  const canvas = page.locator('[data-diagram-canvas]')
  await panTo(240, 180)
  const viewportBox = await viewport.boundingBox()
  const pointer = { x: viewportBox.x + viewportBox.width / 2, y: viewportBox.y + viewportBox.height / 2 }
  const canvasPoint = async () => canvas.evaluate((element, pointer) => {
    const at = new DOMPoint(pointer.x, pointer.y).matrixTransform(element.getScreenCTM().inverse())
    return { x: at.x, y: at.y }
  }, pointer)
  const anchored = await canvasPoint()
  await page.mouse.move(pointer.x, pointer.y)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -100)
  await page.keyboard.up('Control')
  await page.waitForFunction(() => Number(document.querySelector('select[aria-label="Zoom"]').value) > 200)
  await settle()
  const zoomedPoint = await canvasPoint()
  assert.ok(Math.abs(anchored.x - zoomedPoint.x) < 2 && Math.abs(anchored.y - zoomedPoint.y) < 2, 'Wheel zoom moved the diagram point beneath the pointer')
  const beforePan = await camera()
  await canvas.focus()
  await page.keyboard.down('Space')
  await page.mouse.move(pointer.x, pointer.y)
  await page.mouse.down()
  await page.mouse.move(pointer.x - 70, pointer.y - 50, { steps: 6 })
  await page.mouse.up()
  await page.keyboard.up('Space')
  await settle()
  const afterPan = await camera()
  assert.ok(Math.abs(afterPan.x - beforePan.x - 70) < 2 && Math.abs(afterPan.y - beforePan.y - 50) < 2, 'Space drag did not pan the canvas')
  assert.equal(await button('Select').getAttribute('aria-pressed'), 'true', 'Temporary Space pan changed the selected tool')
  assert.equal(await viewport.evaluate(element => element.classList.contains('mode-pan')), false, 'Space pan remained active after key release')
  await page.mouse.move(pointer.x, pointer.y)
  await page.mouse.down({ button: 'middle' })
  await page.mouse.move(pointer.x - 35, pointer.y - 25, { steps: 4 })
  await page.mouse.up({ button: 'middle' })
  const afterMiddlePan = await camera()
  assert.ok(Math.abs(afterMiddlePan.x - afterPan.x - 35) < 2 && Math.abs(afterMiddlePan.y - afterPan.y - 25) < 2, 'Middle mouse drag did not pan the canvas')
  await page.mouse.wheel(0, 60)
  await page.waitForFunction(top => -Number(document.querySelector('[data-diagram-viewport]').dataset.cameraY) > top, afterMiddlePan.y)
  await canvas.focus()
  await page.keyboard.down('Space')
  await page.mouse.move(pointer.x, pointer.y)
  await page.mouse.down()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.mouse.up()
  await page.keyboard.up('Space')
  await settle()
  assert.equal(await button('Save diagram project').isEnabled(), true, 'Losing window focus during pan left the editor locked')
  assert.equal(await viewport.evaluate(element => element.classList.contains('mode-pan')), false, 'Losing window focus left temporary pan active')
  await canvas.press('+')
  await canvas.press('-')
  await canvas.press('0')
  assert.equal(await label('Zoom').inputValue(), 'fit', 'The canvas Fit shortcut failed')
  await label('Zoom').selectOption('100')
  await panTo(0, 0)
  await settle()
  assert.deepEqual(await project(), beforeConvenience, 'Canvas navigation changed project data')

  await clickNode(first.id)
  await page.keyboard.down('Shift')
  await clickNode(second.id)
  await page.keyboard.up('Shift')
  assert.equal(await studio.locator('[data-diagram-node][aria-pressed="true"]').count(), 2, 'Shift click failed to extend the selection')
  const groupBefore = await project()
  await drag(node(first.id), 30, 20)
  const groupMoved = await project()
  for (const id of [first.id, second.id]) {
    const old = groupBefore.nodes.find(node => node.id === id), next = groupMoved.nodes.find(node => node.id === id)
    assert.ok(Math.abs(next.x - old.x - 30) < 2 && Math.abs(next.y - old.y - 20) < 2, 'Dragging a selection distorted the group')
  }
  await button('Undo').click()
  assert.deepEqual(await project(), groupBefore, 'Group dragging was not a single undo command')
  await label('Align shapes').selectOption('top')
  const aligned = await project()
  assert.equal(aligned.nodes.find(node => node.id === first.id).y, aligned.nodes.find(node => node.id === second.id).y, 'Align top failed for a selection')
  await capture('multi-selection')
  await button('Undo').click()
  await canvas.focus()
  await canvas.press('ControlOrMeta+D')
  const duplicated = await project()
  assert.equal(duplicated.nodes.length, groupBefore.nodes.length + 2)
  assert.equal(duplicated.edges.length, groupBefore.edges.length + 1, 'Group duplication did not copy its internal connection')
  const copiedIDs = duplicated.nodes.slice(-2).map(node => node.id)
  assert.ok(duplicated.edges.some(edge => copiedIDs.includes(edge.from) && copiedIDs.includes(edge.to)), 'Duplicate connection points to the original group')
  await canvas.focus()
  await canvas.press('Delete')
  assert.deepEqual(await project(), groupBefore, 'Deleting a duplicated group retained its shapes or incident connections')
  await button('Undo').click()
  assert.deepEqual(await project(), duplicated, 'Group delete was not a single undo command')
  await button('Undo').click()

  // A background marquee selects enclosed shapes without changing the document.
  await canvas.focus()
  await canvas.press('Escape')
  const selectionBox = await canvas.boundingBox()
  await page.mouse.move(selectionBox.x + 10, selectionBox.y + 10)
  await page.mouse.down()
  await page.mouse.move(selectionBox.x + 670, selectionBox.y + 365, { steps: 10 })
  await page.mouse.up()
  assert.ok(await studio.locator('[data-diagram-node][aria-pressed="true"]').count() >= 3, 'Dragging empty space failed to select enclosed shapes')
  await canvas.focus()
  await canvas.press('ControlOrMeta+A')
  assert.equal(await studio.locator('[data-diagram-node][aria-pressed="true"]').count(), groupBefore.nodes.length, 'Select all failed on the canvas')
  await label('Align shapes').selectOption('horizontal')
  await button('Undo').click()
  assert.deepEqual(await project(), groupBefore, 'Distribution undo changed the original diagram')
  await clickNode(first.id)
  await label('Snap to grid').check()
  await drag(node(first.id), 17, 13)
  const snapped = (await project()).nodes.find(node => node.id === first.id)
  assert.equal(snapped.x % 10, 0)
  assert.equal(snapped.y % 10, 0)
  await button('Undo').click()
  await label('Snap to grid').uncheck()
  assert.deepEqual(await project(), beforeConvenience, 'Convenience actions did not undo to the original diagram')
  console.log('PASS anchored wheel zoom, temporary Space pan, shortcuts, marquee/multi-selection, group move/duplicate/delete, alignment/distribution and snap')

  const touchSession = await page.context().newCDPSession(page)
  await touchSession.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  const touch = async (type, points) => { await touchSession.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(point => ({ radiusX: 3, radiusY: 3, force: 1, ...point })) }); await settle() }
  const tap = async control => {
    const box = await control.boundingBox()
    await touch('touchStart', [{ id: 0, x: box.x + box.width / 2, y: box.y + box.height / 2 }])
    await touch('touchEnd', [])
  }
  try {
    await button('Fit').click()
    await settle()
    const box = await viewport.boundingBox()
    const center = { x: box.x + box.width / 2, y: box.y + box.height * .75 }
    const worldAt = async at => canvas.evaluate((element, at) => {
      const point = new DOMPoint(at.x, at.y).matrixTransform(element.getScreenCTM().inverse())
      return { x: point.x, y: point.y }
    }, at)
    const originalPoint = await worldAt(center)
    const initialZoom = Number((await canvas.evaluate(element => element.getScreenCTM().a)))
    await touch('touchStart', [{ id: 0, x: center.x - 50, y: center.y }, { id: 1, x: center.x + 50, y: center.y }])
    await touch('touchMove', [{ id: 0, x: center.x - 50, y: center.y + 20 }, { id: 1, x: center.x + 100, y: center.y + 20 }])
    const midpoint = { x: center.x + 25, y: center.y + 20 }
    const afterPinchPoint = await worldAt(midpoint)
    assert.ok(Math.abs(Number(await label('Zoom').inputValue()) / 100 - initialZoom * 1.5) < .02, 'Two-finger touchscreen pinch did not zoom')
    assert.ok(Math.abs(afterPinchPoint.x - originalPoint.x) < 2 && Math.abs(afterPinchPoint.y - originalPoint.y) < 2, 'Pinch plus two-finger pan lost the world point under the midpoint')
    await touch('touchEnd', [{ id: 1, x: center.x + 100, y: center.y + 20 }])
    const oneFingerLeft = await camera()
    await touch('touchMove', [{ id: 1, x: center.x + 120, y: center.y + 35 }])
    assert.deepEqual(await camera(), oneFingerLeft, 'Lifting one finger resumed an unintended drag')
    await touch('touchEnd', [])
    assert.equal(await button('Save diagram project').isEnabled(), true, 'A pinch left toolbar buttons disabled')
    assert.deepEqual(await project(), beforeConvenience, 'Touchscreen navigation changed diagram content')

    await button('Fit').click()
    const beforeFingerPan = await camera()
    await touch('touchStart', [{ id: 0, ...center }])
    await touch('touchMove', [{ id: 0, x: center.x + 40, y: center.y + 20 }])
    await touch('touchEnd', [])
    const afterFingerPan = await camera()
    assert.ok(Math.abs(afterFingerPan.x - beforeFingerPan.x + 40) < 2 && Math.abs(afterFingerPan.y - beforeFingerPan.y + 20) < 2, 'One-finger dragging empty space did not pan')
    await tap(button('Zoom in'))
    assert.ok(Number(await label('Zoom').inputValue()) > initialZoom * 100, 'Finger tapping the zoom toolbar did not work')
    await tap(button('Fit'))
    assert.equal(await label('Zoom').inputValue(), 'fit', 'Finger tapping Fit did not work')

    await label('Zoom').selectOption('100')
    await panTo(0, 0)
    await canvas.press('Escape')
    const firstBounds = await node(first.id).boundingBox()
    const firstFinger = { id: 0, x: firstBounds.x + firstBounds.width / 2, y: firstBounds.y + firstBounds.height / 2 }
    await touch('touchStart', [firstFinger])
    await touch('touchMove', [{ ...firstFinger, x: firstFinger.x + 30, y: firstFinger.y + 20 }])
    await touch('touchEnd', [])
    const fingerMoved = await project()
    assert.equal(fingerMoved.nodes.find(node => node.id === first.id).x, beforeConvenience.nodes.find(node => node.id === first.id).x + 30)
    await button('Undo').click()
    assert.deepEqual(await project(), beforeConvenience, 'Finger drag did not undo as a single command')
    await touchSession.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [firstFinger] })
    await touchSession.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await touchSession.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [firstFinger] })
    await touchSession.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    const fingerEditor = page.locator('[data-diagram-inline-label]')
    await fingerEditor.waitFor()
    await fingerEditor.fill('Touch edit')
    await fingerEditor.press('Escape')
    assert.deepEqual(await project(), beforeConvenience, 'Cancelling a double-tap text edit changed diagram content')

    // The second finger takes over navigation and rolls back the unfinished shape drag.
    await touch('touchStart', [firstFinger])
    const draggedFinger = { ...firstFinger, x: firstFinger.x + 25, y: firstFinger.y + 15 }
    await touch('touchMove', [draggedFinger])
    await touch('touchStart', [draggedFinger, { id: 1, x: draggedFinger.x + 100, y: draggedFinger.y }])
    await touch('touchMove', [{ ...draggedFinger, x: draggedFinger.x - 10 }, { id: 1, x: draggedFinger.x + 120, y: draggedFinger.y }])
    await touch('touchEnd', [])
    assert.deepEqual(await project(), beforeConvenience, 'Pinching after a shape drag moved or committed the shape')
    await touch('touchStart', [{ id: 0, x: center.x - 40, y: center.y }, { id: 1, x: center.x + 40, y: center.y }])
    await touch('touchCancel', [])
    assert.equal(await button('Save diagram project').isEnabled(), true, 'Cancelling touch left the editor locked')
    assert.deepEqual(await project(), beforeConvenience, 'Cancelled touch changed diagram content')
    await button('Fit').click()
    console.log('PASS trusted touchscreen pinch/pan, finger toolbar taps, shape drag/undo, drag-to-pinch takeover and touch cancellation without content changes')
  } finally {
    await touchSession.send('Emulation.setTouchEmulationEnabled', { enabled: false })
    await touchSession.detach()
  }

  await button('Mermaid source').click()
  const advancedSource = studio.locator('[data-mermaid-editor] .cm-content[contenteditable="true"]')
  await advancedSource.click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText('flowchart LR\nA -->')
  const withSource = await project()
  assert.deepEqual(withSource.source, { kind: 'flowchart', text: 'flowchart LR\nA -->' }, 'Saving a canvas project lost its unfinished advanced source')
  await button('Canvas').click()
  const savedProject = await project()
  const saved = { name: 'roundtrip.devfusion.diagram.json', bytes: Buffer.from(JSON.stringify(savedProject)) }
  await button('New diagram').click()
  await page.waitForFunction(() => document.querySelectorAll('[data-diagram-node]').length === 0)
  assert.equal(await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented }), false, 'A new empty diagram was incorrectly marked unsaved')
  await page.locator('[data-diagram-project-import]').setInputFiles({ name: saved.name, mimeType: 'application/json', buffer: saved.bytes })
  await page.waitForFunction(() => document.querySelectorAll('[data-diagram-node]').length === 6)
  assert.deepEqual(await project(), savedProject, 'Saving and opening a diagram project changed its geometry, labels, colors or connections')
  for (const invalid of [
    { name: 'broken.diagram.json', buffer: Buffer.from('{bad') },
    { name: 'future.diagram.json', buffer: Buffer.from(JSON.stringify({ ...savedProject, version: 99 })) },
    { name: 'dangling.diagram.json', buffer: Buffer.from(JSON.stringify({ ...savedProject, edges: [{ id: 'bad-edge', from: first.id, to: 'missing-shape', label: '' }] })) },
    { name: 'oversized.diagram.json', buffer: Buffer.alloc(1024 * 1024 + 1, 65) }
  ]) {
    await page.locator('[data-diagram-project-import]').setInputFiles({ ...invalid, mimeType: 'application/json' })
    await studio.getByRole('alert').waitFor()
    assert.deepEqual(await project(), savedProject, `Failed import ${invalid.name} replaced the valid diagram`)
  }
  console.log('PASS project save/open roundtrip and malformed, future, dangling and oversized import preservation')

  await node(first.id).dblclick()
  const pendingInline = page.locator('[data-diagram-inline-label]')
  await pendingInline.fill('Private unfinished inline edit')
  assert.equal(await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented }), true, 'An unfinished inline label did not protect window closing')
  await pendingInline.press('Escape')
  await pendingInline.waitFor({ state: 'hidden' })
  assert.deepEqual(await project(), savedProject, 'Cancelling an unfinished inline label changed the saved document')

  await label('Diagram title').fill('Unsaved private canvas title')
  await label('Diagram title').blur()
  const home = page.locator('main header').getByRole('link', { name: 'All tools', exact: true })
  await home.click()
  await unsaved().waitFor()
  await unsaved().getByRole('button', { name: 'Keep editing', exact: true }).click()
  assert.equal(await label('Diagram title').inputValue(), 'Unsaved private canvas title')
  assert.equal(await page.locator('[data-diagram-node]').count(), 6, 'Cancelling navigation discarded canvas nodes')
  assert.equal(await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented }), true, 'Unsaved canvas did not protect window closing')
  await button('New diagram').click()
  await unsaved().waitFor()
  await unsaved().getByRole('button', { name: 'Keep editing', exact: true }).click()
  assert.equal(await label('Diagram title').inputValue(), 'Unsaved private canvas title', 'Cancelling New diagram changed the document')
  await page.evaluate(() => { window.__diagramCanvasFixture.cancelSave = true })
  await home.click()
  await unsaved().getByRole('button', { name: 'Save and continue', exact: true }).click()
  await unsaved().getByRole('alert').waitFor()
  assert.equal(await label('Diagram title').inputValue(), 'Unsaved private canvas title', 'Cancelled native save discarded the document')
  assert.equal(await page.locator('[data-diagram-node]').count(), 6)
  await unsaved().getByRole('button', { name: 'Keep editing', exact: true }).click()
  await page.evaluate(() => { window.__diagramCanvasFixture.cancelSave = false })
  const savesBeforeLeaving = await page.evaluate(() => window.__diagramCanvasFixture.saves.length)
  await home.click()
  await unsaved().getByRole('button', { name: 'Save and continue', exact: true }).click()
  await page.waitForFunction(count => window.__diagramCanvasFixture.saves.length > count, savesBeforeLeaving)
  const preserved = await page.evaluate(() => JSON.parse(window.__diagramCanvasFixture.saves.at(-1).content))
  assert.equal(preserved.title, 'Unsaved private canvas title')
  assert.equal(preserved.nodes.length, 6)
  await studio.waitFor({ state: 'hidden' })
  console.log('PASS cancelled route/New/native save keep edits and Save and continue preserves the document before leaving')

  await page.evaluate(() => { location.hash = '/tool/chart.diagrams' })
  await studio.waitFor()
  for (const nextLanguage of ['en', 'vi', 'ar']) {
    for (const theme of ['light', 'dark']) {
      await preference(theme, nextLanguage)
      await studio.locator('summary').filter({ hasText: translated(language, 'Options') }).click()
      await button('Load diagram example').click()
      await project()
      if (language === 'en' && theme === 'light') {
        await studio.locator('summary').filter({ hasText: translated(language, 'Options') }).click()
        await button('Fit').click()
        await capture('example-desktop')
        await studio.locator('summary').filter({ hasText: translated(language, 'Options') }).click()
      }
      for (const width of [1180, 720, 480]) {
        await page.setViewportSize({ width, height: 800 })
        await assertWorkspaceBounds(`${language} ${theme} ${width}px`)
        await assertPaletteReachable(`${language} ${theme} ${width}px`)
        await assertInspectorExportsReachable(`${language} ${theme} ${width}px`)
        await studio.locator('[data-diagram-node]').nth(0).press('Enter')
        await studio.locator('[data-diagram-node]').nth(1).press('Shift+Enter')
        assert.equal(await studio.locator('[data-diagram-node][aria-pressed="true"]').count(), 2, `${language} ${width}px keyboard multi-selection failed`)
        await label('Align shapes').scrollIntoViewIfNeeded()
        await assertWorkspaceBounds(`${language} ${theme} ${width}px multi-selection`)
        assert.equal(await label('Align shapes').evaluate(element => {
          const box = element.getBoundingClientRect()
          return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
        }), true, `${language} ${width}px alignment control was inaccessible`)
        if (language === 'en' && theme === 'light' && width === 1180) await capture('example-multi-selection')
        await page.locator('[data-diagram-canvas]').press('Escape')
        await button('Fit').click()
        const canvas = await page.locator('[data-diagram-canvas]').boundingBox()
        assert.ok(canvas && canvas.width > 100 && canvas.height > 100, `${language} ${width}px canvas was unusable`)
        assert.ok(await button('Save diagram project').isVisible())
        assert.ok(await button('Connect').isVisible())
        if (width === 480) await capture(`${language}-${theme}-${width}`)
      }
      await page.setViewportSize({ width: 1440, height: 900 })
    }
  }
  assert.deepEqual(errors, [], 'Canvas page errors')
  assert.deepEqual(external, [], 'Canvas remote requests')
  assert.deepEqual(violations, [], 'Canvas CSP violations')
  console.log('PASS canvas EN/VI/AR light/dark usability at 1180/720/480px, with no remote requests or CSP/runtime errors')
} catch (error) {
  console.error(error)
  console.error('Diagram canvas diagnostics', JSON.stringify({ errors, external, violations, state: await page.evaluate(() => ({ hash: location.hash, nodes: document.querySelectorAll('[data-diagram-node]').length, edges: document.querySelectorAll('[data-diagram-edge]').length, alerts: [...document.querySelectorAll('[role="alert"]')].map(element => element.textContent), dialogs: [...document.querySelectorAll('[role="dialog"]')].map(element => element.textContent) })).catch(() => null) }))
  await capture('failure')
  throw error
} finally {
  await page.close({ runBeforeUnload: false })
  await browser.close()
  server.closeAllConnections()
  await new Promise(done => server.close(done))
}
