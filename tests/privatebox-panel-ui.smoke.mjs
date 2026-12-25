import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname, sep, join } from 'node:path'
import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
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
const page = await browser.newPage({ viewport: { width: 1180, height: 760 } })
page.setDefaultTimeout(12000)
const errors = [], external = [], nativeDialogs = []
page.on('pageerror', error => errors.push(error.message))
page.on('dialog', async dialog => { nativeDialogs.push(dialog.message()); await dialog.dismiss() })
await page.route('**/*', route => {
  if (new URL(route.request().url()).origin === url) return route.continue()
  external.push(route.request().url())
  return route.abort()
})
await page.addInitScript(() => {
  if (!localStorage.getItem('devutils-app')) localStorage.setItem('devutils-app', JSON.stringify({ state: { theme: 'light', language: 'en', launchMode: 'home', sidebarCollapsed: false }, version: 0 }))
  const createdAt = '2026-10-09T00:00:00Z', sessionId = 'panel-fixture-session'
  const vault = { id: 'panel-fixture-box', name: 'Project workspace', mode: 'device', rootPath: 'fixture-only', createdAt }
  const text = (id, name, type, content, directory = '') => ({ id, name, type, content, encoding: 'utf-8', relativePath: `${directory}${id}.putl`, updatedAt: createdAt, sessionId })
  const docs = [
    text('text', 'Draft notes.txt', 'text', 'Saved original fixture'),
    text('json', 'App config.json', 'json', '{"app":"Panel fixture","local":true,"features":["editor","files"]}'),
    text('markdown', 'Readme.md', 'markdown', '# Project workspace\nA local fixture document.'),
    text('note', 'Sprint.keep.json', 'keep-note', '{"title":"Sprint fixture","body":"Local note","pinned":false}'),
    ...[['image', 'Product sketch.png'], ['video', 'Walkthrough.webm'], ['audio', 'Soundtrack.wav'], ['binary', 'Archive.zip']].map(([type, name]) => ({ ...text(type, name, type, 'AA=='), encoding: 'base64' })),
    text('nested', 'Folder document.txt', 'text', 'Saved nested fixture', 'design/')
  ]
  const folder = { id: 'design', kind: 'dir', name: 'Design system', relativePath: 'design' }
  const state = window.__panelFixture = { docs, reads: [], writes: [], failNextSave: false, clears: 0 }
  window.devutils = {
    platform: async () => 'win32',
    window: { close() {}, minimize() {}, maximize() {} },
    app: { trayAvailable: async () => true, onOpenTool: () => () => {}, language: async () => ({ language: 'en', resolved: 'en' }) },
    privateBox: {
      getStatus: async () => ({ configured: true, hasAccess: true, mode: 'device', rootPath: vault.rootPath, activeId: vault.id, vaults: [vault], sessionId }),
      list: async (directory, token) => {
        if (token !== sessionId) throw new Error('SESSION_CHANGED')
        const entries = docs.filter(doc => doc.relativePath.split('/').slice(0, -1).join('/') === directory).map(doc => ({ ...doc, kind: 'file' }))
        return directory ? entries : [folder, ...entries]
      },
      readFile: async (path, token) => {
        if (token !== sessionId) throw new Error('SESSION_CHANGED')
        const doc = docs.find(doc => doc.relativePath === path)
        if (!doc) throw new Error('Fixture document missing')
        state.reads.push(path)
        return { ...doc }
      },
      writeFile: async (path, content, token) => {
        if (token !== sessionId) throw new Error('SESSION_CHANGED')
        if (state.failNextSave) { state.failNextSave = false; throw new Error('Fixture save failed') }
        const doc = docs.find(doc => doc.relativePath === path)
        if (!doc) throw new Error('Fixture document missing')
        doc.content = content
        state.writes.push({ path, content })
        return { ...doc }
      },
      clearAccess: async () => { state.clears++ }
    }
  }
})

const workspace = page.locator('[data-tool-ready="privatebox.home"]')
const files = page.locator('[data-box-browser]')
const panel = page.locator('[data-box-editor]')
const tile = name => files.getByRole('button', { name, exact: true })
const back = () => panel.getByRole('button', { name: 'Back to files', exact: true })
const code = () => panel.locator('.cm-content[contenteditable="true"]').first()
const unsaved = () => page.getByRole('dialog', { name: 'Unsaved changes', exact: true })
const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
const capture = async name => {
  if (!process.env.BRAND_SCREENSHOT_DIR) return
  await mkdir(process.env.BRAND_SCREENSHOT_DIR, { recursive: true })
  await page.screenshot({ path: join(process.env.BRAND_SCREENSHOT_DIR, `secret-box-${name}.png`), animations: 'disabled' })
}
const noHorizontalOverflow = async label => {
  const result = await workspace.evaluate(element => {
    const bounds = element.getBoundingClientRect()
    return {
      scroll: element.scrollWidth > element.clientWidth + 1,
      controls: [...element.querySelectorAll('button,input,select,textarea,[role="group"]')].filter(control => {
        const rect = control.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && getComputedStyle(control).visibility !== 'hidden' && (rect.left < bounds.left - 1 || rect.right > bounds.right + 1)
      }).map(control => control.getAttribute('aria-label') || control.textContent?.trim() || control.tagName)
    }
  })
  assert.deepEqual(result, { scroll: false, controls: [] }, `${label} controls exceeded the workspace`)
}
const fullPanel = async label => {
  await settle()
  const [available, editor, body] = await Promise.all([workspace.boundingBox(), panel.boundingBox(), panel.locator('.secret-box-editor-body').boundingBox()])
  assert.ok(available && editor && body, `${label} workspace was not visible`)
  for (const property of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(available[property] - editor[property]) <= 1, `${label} editor left unused workspace ${property}: ${JSON.stringify({ available, editor })}`)
  assert.ok(body.width >= editor.width - 1 && body.height >= editor.height * .5, `${label} editor body was squeezed`)
  assert.equal(await files.isVisible(), false, `${label} file browser remained visible behind the editor`)
  assert.equal(await files.getByRole('button').count(), 0, `${label} hidden file browser remained accessible`)
  const ids = await workspace.locator('svg [id]').evaluateAll(elements => elements.map(element => element.id))
  assert.equal(new Set(ids).size, ids.length, `${label} SVG resource IDs collided`)
  await noHorizontalOverflow(label)
}
const returnToFiles = async name => {
  await back().click()
  await panel.waitFor({ state: 'hidden' })
  await tile(name).waitFor()
  await page.waitForFunction(name => document.activeElement?.getAttribute('data-box-entry') && document.activeElement.getAttribute('aria-label') === name, name)
  assert.equal(await tile(name).getAttribute('aria-pressed'), 'true', 'Returning from the editor lost the selected file')
}
const open = async name => {
  await tile(name).dblclick()
  await panel.waitFor()
}

try {
  await page.goto(`${url}/index.html#/tool/privatebox.home`)
  await tile('Draft notes.txt').waitFor()
  const kinds = [
    ['Design system', 'Folder'], ['Draft notes.txt', 'Text'], ['App config.json', 'JSON'], ['Readme.md', 'Markdown'],
    ['Sprint.keep.json', 'Keep note'], ['Product sketch.png', 'Image'], ['Walkthrough.webm', 'Video'], ['Soundtrack.wav', 'Audio'], ['Archive.zip', 'File']
  ]
  for (const [name, kind] of kinds) {
    assert.equal(await tile(name).locator('span').filter({ hasText: new RegExp(`^${kind}$`) }).isVisible(), true, `${name} file type was unclear`)
    assert.equal(await tile(name).locator('svg[aria-hidden="true"][focusable="false"]').count(), 1, `${name} decorative glyph exposed extra accessibility content`)
  }
  assert.equal(await files.locator('[data-box-entry]').count(), kinds.length)
  await noHorizontalOverflow('Light file browser')
  await capture('browser-light')
  console.log('PASS accessible folder and 8 document types, consistent decorative glyphs, bounded Finder tiles')

  for (const viewport of [{ width: 1180, height: 760 }, { width: 720, height: 500 }, { width: 480, height: 500 }]) {
    await page.setViewportSize(viewport)
    await settle()
    await noHorizontalOverflow(`${viewport.width}px file browser`)
    await tile('Draft notes.txt').focus()
    await page.keyboard.press('Enter')
    await code().waitFor()
    await fullPanel(`${viewport.width}px text`)
    await page.waitForFunction(() => document.activeElement?.matches('.cm-content[contenteditable="true"]'))
    const textGeometry = await page.waitForFunction(() => {
      const editor = document.querySelector('[data-box-editor] .cm-editor')?.getBoundingClientRect()
      const body = document.querySelector('.secret-box-editor-body')?.getBoundingClientRect()
      if (!editor || !body || editor.width < body.width - 1 || editor.height < body.height * .6) return null
      return { codeBox: { width: editor.width, height: editor.height }, textBody: { width: body.width, height: body.height } }
    })
    const { codeBox, textBody } = await textGeometry.jsonValue()
    await textGeometry.dispose()
    assert.ok(codeBox.width >= textBody.width - 1 && codeBox.height >= textBody.height * .6, 'Text editor left unused panel space')
    if (viewport.width === 1180) await capture('editor-text-light')
    await returnToFiles('Draft notes.txt')

    await open('App config.json')
    await code().waitFor()
    await fullPanel(`${viewport.width}px JSON`)
    const panes = panel.locator('.secret-box-json-panes')
    const [jsonBody, left, right, area] = await Promise.all([panel.locator('.secret-box-editor-body').boundingBox(), panes.locator('.secret-box-code-pane').boundingBox(), panes.locator('.secret-box-tree-pane').boundingBox(), panes.boundingBox()])
    assert.ok(left && right && area && jsonBody && area.height >= jsonBody.height * .55, 'JSON panes were squeezed')
    if (area.width >= 600) {
      assert.ok(Math.abs(left.y - right.y) <= 1 && right.x >= left.x + left.width, 'Wide JSON split should use side-by-side panes')
      assert.ok(left.height >= area.height - 1 && right.height >= area.height - 1, 'Wide JSON panes left unused height')
    } else {
      assert.ok(Math.abs(left.x - right.x) <= 1 && right.y >= left.y + left.height, 'Narrow JSON split should stack without clipping')
      assert.ok(left.width >= area.width - 1 && right.width >= area.width - 1, 'Narrow JSON panes left unused width')
    }
    if (viewport.width === 1180) await capture('editor-json-light')
    await returnToFiles('App config.json')

    await open('Readme.md')
    await panel.locator('[contenteditable="true"][data-block-id]').first().waitFor()
    await fullPanel(`${viewport.width}px Markdown`)
    const [markdownBody, markdownScroller] = await Promise.all([panel.locator('.secret-box-editor-body').boundingBox(), panel.locator('.secret-box-editor-body > div').boundingBox()])
    assert.ok(markdownScroller.width >= markdownBody.width - 1 && markdownScroller.height >= markdownBody.height - 1, 'Markdown workspace left unused outer panel space')
    await page.waitForFunction(() => document.activeElement?.hasAttribute('data-block-id'))
    if (viewport.width === 1180) await capture('editor-markdown-light')
    await returnToFiles('Readme.md')
  }
  console.log('PASS text, JSON and Markdown fill the available workspace at 1180/720/480px; JSON adapts its split; hidden files cannot receive keyboard focus')

  await page.setViewportSize({ width: 1180, height: 760 })
  await open('Draft notes.txt')
  await code().fill('Unsaved private panel fixture')
  await back().click()
  await unsaved().waitFor()
  await unsaved().getByRole('button', { name: 'Keep editing', exact: true }).click()
  assert.equal(await code().innerText(), 'Unsaved private panel fixture')
  assert.equal(await files.isVisible(), false)
  await page.evaluate(() => { window.__panelFixture.failNextSave = true })
  await back().click()
  await unsaved().getByRole('button', { name: 'Save and continue', exact: true }).click()
  await unsaved().getByRole('alert').waitFor()
  assert.equal(await code().innerText(), 'Unsaved private panel fixture')
  assert.deepEqual(await page.evaluate(() => window.__panelFixture.writes), [])
  await unsaved().getByRole('button', { name: 'Save and continue', exact: true }).click()
  await panel.waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.activeElement?.getAttribute('data-box-entry') === 'text')
  assert.deepEqual(await page.evaluate(() => window.__panelFixture.writes), [{ path: 'text.putl', content: 'Unsaved private panel fixture' }])
  await open('Draft notes.txt')
  assert.equal(await code().innerText(), 'Unsaved private panel fixture')
  await code().fill('Discarded private panel fixture')
  await back().click()
  await unsaved().getByRole('button', { name: 'Discard changes', exact: true }).click()
  await panel.waitFor({ state: 'hidden' })
  await open('Draft notes.txt')
  assert.equal(await code().innerText(), 'Unsaved private panel fixture')
  await returnToFiles('Draft notes.txt')
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /Unsaved private|Discarded private/)
  console.log('PASS Back to files preserves dirty drafts, failed save remains open, explicit save/discard and selected-file focus work')

  await tile('Design system').dblclick()
  await tile('Folder document.txt').waitFor()
  await open('Folder document.txt')
  await fullPanel('Nested document')
  await returnToFiles('Folder document.txt')
  assert.equal(await files.getByRole('button', { name: 'design', exact: true }).count(), 1, 'Returning from the editor lost the folder breadcrumb')
  await files.getByRole('button', { name: 'Home', exact: true }).click()
  await tile('Draft notes.txt').waitFor()
  assert.equal(await files.locator('[data-box-entry]').count(), kinds.length)

  await page.evaluate(() => {
    const preferences = JSON.parse(localStorage.getItem('devutils-app'))
    preferences.state.theme = 'dark'
    localStorage.setItem('devutils-app', JSON.stringify(preferences))
  })
  await page.reload()
  await tile('Draft notes.txt').waitFor()
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), 'dark')
  await noHorizontalOverflow('Dark file browser')
  await capture('browser-dark')
  await tile('Draft notes.txt').click()
  assert.equal(await tile('Draft notes.txt').getAttribute('aria-pressed'), 'true')
  await open('Draft notes.txt')
  await fullPanel('Dark text')
  await returnToFiles('Draft notes.txt')
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  assert.deepEqual(nativeDialogs, [])
  console.log('PASS folder navigation and dark selected surfaces retain behavior; no renderer errors, native file access or external requests')
} catch (error) {
  await capture('panel-failure').catch(() => {})
  throw error
} finally {
  await browser.close()
  await new Promise(done => server.close(done))
}
