import { createServer } from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const { chromium } = await import('playwright')
const root = resolve('out/renderer')
const artifacts = resolve(process.env.EDITOR_ARTIFACTS || resolve(tmpdir(), 'devfusion-editor-review'))
await mkdir(artifacts, { recursive: true })
const server = createServer(async (request, response) => {
  try {
    const path = resolve(root, '.' + new URL(request.url, 'http://localhost').pathname)
    if (!path.startsWith(root + sep)) { response.writeHead(403).end(); return }
    response.writeHead(200, { 'Content-Type': ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' })[extname(path)] || 'application/octet-stream' })
    response.end(await readFile(path))
  } catch { response.writeHead(404).end() }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
const errors = [], metrics = []
page.on('pageerror', error => errors.push(error.message))
await page.addInitScript(() => {
  const sessionId = 'editor-fixture-session'
  const vault = { id: 'editor-fixture', name: 'Editor fixture', mode: 'device', rootPath: 'fixture-only', createdAt: '2026-10-27T00:00:00Z' }
  const invalid = { id: 'invalid', name: 'Invalid.json', type: 'json', encoding: 'utf-8', content: '{"name":}', relativePath: 'invalid.putl', updatedAt: vault.createdAt, sessionId }
  window.devutils = {
    platform: async () => 'win32', window: { minimize() {}, maximize() {}, close() {}, isMaximized: async () => false },
    app: { trayAvailable: async () => true, onOpenTool: () => () => {} },
    privateBox: {
      ensureDefault: async () => ({ id: 'fixture' }),
      getStatus: async () => ({ configured: true, hasAccess: true, mode: 'device', rootPath: vault.rootPath, activeId: vault.id, vaults: [vault], sessionId }),
      list: async () => [{ ...invalid, kind: 'file' }], readFile: async () => ({ ...invalid }), clearAccess: async () => {}
    }
  }
})
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html#/tool/json.studio`)
  const editor = page.getByRole('textbox', { name: 'JSON input', exact: true })
  await editor.fill('{"name":"alpha", "other":"alpha"}')
  await page.waitForTimeout(300)
  await page.evaluate(() => {
    const view = document.querySelector('.cm-content').cmTile.root.view
    window.__editorMetrics = { reconfigured: 0, transactions: 0 }
    const dispatch = view.dispatchTransactions
    view.dispatchTransactions = (transactions, current) => {
      window.__editorMetrics.transactions += transactions.length
      window.__editorMetrics.reconfigured += transactions.filter(transaction => transaction.reconfigured).length
      dispatch(transactions, current)
    }
  })
  await editor.press('Control+End')
  const start = performance.now()
  await editor.pressSequentially(' '.repeat(40), { delay: 12 })
  await page.waitForTimeout(300)
  const typing = await page.evaluate(() => window.__editorMetrics)
  metrics.push({ ...typing, elapsedMs: Math.round(performance.now() - start), typedCharacters: 40 })
  if (!process.env.EDITOR_BASELINE) assert.ok(typing.reconfigured <= 2, `Typing rebuilt editor configuration ${typing.reconfigured} times`)
  await editor.press('Control+f')
  const panel = page.locator('.cm-search')
  await panel.locator('input[name="search"]').fill('alpha')
  for (const option of ['case', 're', 'word']) {
    await panel.locator(`input[name="${option}"]`).check()
    await panel.locator(`input[name="${option}"]`).uncheck()
  }
  await panel.locator('input[name="search"]').press('Enter')
  await panel.locator('input[name="replace"]').fill('beta')
  await panel.locator('input[name="replace"]').press('Enter')
  await panel.locator('button[name="replaceAll"]').click()
  assert.match(await editor.innerText(), /"beta".*"beta"/)
  await editor.press('Control+z')
  assert.match(await editor.innerText(), /alpha/, 'Replacement must stay undoable')
  await editor.press('Control+f')
  for (const [width, theme] of [[1280, 'light'], [820, 'light'], [1280, 'dark']]) {
    await page.setViewportSize({ width, height: 850 })
    await page.evaluate(theme => document.documentElement.classList.toggle('dark', theme === 'dark'), theme)
    await panel.screenshot({ path: resolve(artifacts, `search-${width}-${theme}.png`) })
    assert.equal(await panel.evaluate(element => element.scrollWidth <= element.clientWidth + 1), true, 'Search panel overflows')
    if (!process.env.EDITOR_BASELINE) assert.equal(await panel.locator('input[name="search"]').evaluate(element => parseFloat(getComputedStyle(element).height) >= 30), true)
  }
  await panel.locator('button[name="close"]').click()
  await panel.waitFor({ state: 'detached' })
  assert.equal(await editor.evaluate(element => element === document.activeElement), true, 'Closing search must restore editor focus')
  await editor.fill('{"name":}')
  await page.locator('.cm-error-line').waitFor()
  await editor.fill('{"name":"restored"}')
  await page.locator('.cm-error-line').waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Raw', exact: true }).click()
  const output = page.getByRole('textbox', { name: 'Formatted output', exact: true })
  await output.click()
  await output.press('Control+f')
  const outputPanel = page.locator('.cm-editor').filter({ has: output }).locator('.cm-search')
  if (!process.env.EDITOR_BASELINE) assert.equal(await outputPanel.locator('input[name="replace"]').count(), 0, 'Read-only editor exposes Replace')
  const originalOutput = await output.innerText()
  await output.click()
  await output.press('x')
  assert.equal(await output.innerText(), originalOutput)
  if (!process.env.EDITOR_BASELINE) {
    await page.evaluate(() => { location.hash = '#/tool/privatebox.home' })
    await page.getByRole('button', { name: 'Invalid.json', exact: true }).dblclick()
    await page.locator('[data-box-editor] .cm-error-line').waitFor()
    assert.equal(await page.locator('[data-box-editor] .cm-content').first().innerText(), '{"name":}', 'Opening an invalid file changed its data')
    await page.evaluate(() => { location.hash = '#/tool/json.studio' })
    await page.getByRole('textbox', { name: 'JSON input', exact: true }).waitFor()
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('devutils-app'))
      saved.state.language = 'vi'
      saved.state.theme = 'light'
      localStorage.setItem('devutils-app', JSON.stringify(saved))
    })
    await page.reload()
    await page.locator('.cm-content').first().click()
    await page.locator('.cm-content').first().press('Control+f')
    await page.getByRole('textbox', { name: 'Tìm kiếm', exact: true }).waitFor()
    await page.locator('.cm-search').screenshot({ path: resolve(artifacts, 'search-vi.png') })
    await page.screenshot({ path: resolve(artifacts, 'workspace-vi.png') })
  }
  assert.deepEqual(errors, [])
  await writeFile(resolve(artifacts, 'metrics.json'), JSON.stringify(metrics, null, 2))
  console.log('PASS search/replace, undo, output read-only, responsive light/dark panel and focus restoration', metrics)
} finally {
  await browser.close()
  server.closeAllConnections()
  await new Promise(done => server.close(done))
}
