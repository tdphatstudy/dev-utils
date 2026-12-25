import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname, sep, join } from 'node:path'
import assert from 'node:assert/strict'
import { readCatalogRows } from '../scripts/i18n-coverage.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const languages = ['en', 'zh', 'es', 'fr', 'de', 'ja', 'ko', 'pt', 'ru', 'ar', 'hi', 'id', 'vi']
const rows = await readCatalogRows()
const text = (language, key) => {
  const row = rows.find(row => row.values[0] === key)
  assert.ok(row, `Missing interface message: ${key}`)
  return row.values[languages.indexOf(language)]
}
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
const page = await browser.newPage({ viewport: { width: 1180, height: 760 } })
const errors = [], external = []
page.setDefaultTimeout(12000)
page.on('pageerror', error => errors.push(error.message))
await page.route('**/*', route => {
  if (new URL(route.request().url()).origin === url) return route.continue()
  external.push(route.request().url())
  return route.abort()
})
await page.addInitScript(() => {
  if (!localStorage.getItem('devutils-app')) localStorage.setItem('devutils-app', JSON.stringify({ state: { language: 'en', theme: 'light', launchMode: 'home', sidebarCollapsed: false }, version: 0 }))
  window.devutils = {
    platform: async () => 'win32',
    app: { trayAvailable: async () => true, onOpenTool: () => () => {} },
    security: { state: async () => ({ idleMinutes: 15, lastLock: null, hasDraft: false }), onVaultLocked: () => () => {} },
    privateBox: { ensureDefault: async () => ({ id: 'fixture' }) }
  }
})
const settings = page.locator('[data-tool-ready="app.settings"]')
const launch = page.locator('section[aria-labelledby="launch-heading"]')
const preference = () => page.evaluate(() => JSON.parse(localStorage.getItem('devutils-app')).state.launchMode)
const capture = async name => {
  if (!process.env.BRAND_SCREENSHOT_DIR) return
  await mkdir(process.env.BRAND_SCREENSHOT_DIR, { recursive: true })
  await launch.screenshot({ path: join(process.env.BRAND_SCREENSHOT_DIR, `settings-launch-${name}.png`), animations: 'disabled' })
}

try {
  await page.goto(`${url}/#/tool/app.settings`)
  await settings.waitFor()
  await launch.waitFor()
  for (const language of languages) {
    await page.locator('[data-language-select]').selectOption(language)
    await page.locator('[data-language-select]:enabled').waitFor()
    assert.equal(await page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr')
    const group = launch.getByRole('group', { name: text(language, 'Start at'), exact: true })
    const home = group.getByRole('button', { name: text(language, 'Home'), exact: true })
    const last = group.getByRole('button', { name: text(language, 'Last tool'), exact: true })
    for (const width of [1180, 900, 720, 480]) {
      await page.setViewportSize({ width, height: 760 })
      await group.scrollIntoViewIfNeeded()
      const boxes = await Promise.all([launch.boundingBox(), group.boundingBox(), home.boundingBox(), last.boundingBox()])
      assert.ok(boxes.every(Boolean), `${language} launch controls were hidden at ${width}px`)
      const [section, control, first, second] = boxes
      assert.ok(Math.abs(first.y - second.y) < 1, `${language} launch options stacked at ${width}px`)
      assert.ok(Math.abs(first.height - second.height) < 1, `${language} launch options have unequal heights at ${width}px`)
      assert.ok(first.width >= 32 && second.width >= 32 && first.height >= 32, `${language} launch targets were squeezed at ${width}px`)
      assert.ok(control.x >= section.x && control.x + control.width <= section.x + section.width + 1, `${language} launch group exceeded its panel at ${width}px`)
      for (const target of [launch, group, home, last]) assert.equal(await target.evaluate(element => element.scrollWidth <= element.clientWidth + 1), true, `${language} launch content was clipped at ${width}px`)
      assert.equal(await page.locator('#workspace').evaluate(element => element.scrollWidth <= element.clientWidth), true, `${language} settings workspace overflowed at ${width}px`)
      if (width === 720 && ['en', 'vi', 'ar', 'ru'].includes(language)) await capture(`${language}-${width}`)
    }
    await home.click()
    assert.equal(await preference(), 'home')
    assert.equal(await home.getAttribute('aria-pressed'), 'true')
    await home.focus()
    await page.keyboard.press('End')
    assert.equal(await preference(), 'last')
    assert.equal(await last.getAttribute('aria-pressed'), 'true')
    assert.equal(await last.evaluate(element => element === document.activeElement), true)
    await page.keyboard.press('ArrowRight')
    assert.equal(await home.getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('ArrowLeft')
    assert.equal(await last.getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('Home')
    assert.equal(await home.getAttribute('aria-pressed'), 'true')
    await last.click()
    assert.equal(await preference(), 'last')
    assert.equal(await group.locator('[tabindex="0"]').count(), 1)
    await page.reload()
    await settings.waitFor()
    assert.equal(await page.locator('[data-language-select]').inputValue(), language)
    assert.equal(await last.getAttribute('aria-pressed'), 'true', `${language} launch selection did not persist on reload`)
    await home.click()
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log('PASS launch options remain in one row in 13 languages at 1180/900/720/480px; pointer, keyboard/RTL and persisted selection remain intact')
} finally {
  await browser.close()
  await new Promise(done => server.close(done))
}
