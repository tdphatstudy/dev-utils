import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const shots = process.env.UX_SCREENSHOT_DIR
if (shots) await mkdir(shots, { recursive: true })
const server = await createServer({
  configFile: false,
  root: resolve('src/renderer'),
  plugins: [react(), { name: 'fixture-development-preamble', transformIndexHtml: html => html.replace(/<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/, '') }],
  resolve: { alias: { '@renderer': resolve('src/renderer/src'), '@shared': resolve('src/shared') } },
  server: { host: '127.0.0.1', port: 0, strictPort: true }
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.UX_BROWSER_CHANNEL || undefined, headless: true })
const base = server.resolvedUrls.local[0]
const errors = []

/** Fresh page whose default box has the given stored password (null = never set). */
async function open(tool, { language = 'en', stored = null, legacy = false, mode = 'device', isDefault = true, viewport = { width: 900, height: 620 } } = {}) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(({ language, stored, legacy, mode, isDefault }) => {
    localStorage.setItem('devutils-app', JSON.stringify({ state: { theme: 'light', launchMode: 'home', language, recentToolIds: [] }, version: 0 }))
    const state = window.__vault = { stored, access: false, session: 'fixture-session', creates: [], unlocks: [], saves: [], hidePasswordState: false, legacy, upgrades: [], progress: null, finishUpgrade: null }
    const fail = (channel, code) => { throw new Error(`Error invoking remote method '${channel}': ${code}: ${code}: fixture`) }
    const create = (channel, input) => {
      state.creates.push(input)
      if (state.stored) fail(channel, 'PASSWORD_ALREADY_SET')
      state.stored = typeof input === 'string' ? input : input.keyB; state.access = true; return state.session
    }
    const unlock = (channel, input) => {
      state.unlocks.push(input)
      const value = typeof input === 'string' ? input : input.keyB
      if (!state.stored) fail(channel, 'PASSWORD_NOT_SET')
      if (state.stored !== value) fail(channel, 'INVALID_KEYS')
      state.access = true; return state.session
    }
    const upgrade = async (channel, input) => {
      state.upgrades.push(input)
      if (state.stored !== (typeof input === 'string' ? input : input.keyB)) fail(channel, 'INVALID_KEYS')
      const outcome = await new Promise(done => { state.finishUpgrade = done; setTimeout(() => state.progress?.(1, 4), 50) }) // IPC events never arrive synchronously
      if (outcome !== 'done') fail(channel, outcome)
      state.legacy = false; state.access = true; return state.session
    }
    const needsPassword = () => !state.stored && !state.hidePasswordState
    window.devutils = {
      platform: async () => 'win32',
      app: { trayAvailable: async () => true, onOpenTool: () => () => {} },
      window: { close() {}, minimize() {}, maximize() {} },
      security: { state: async () => ({ idleMinutes: 15, hasDraft: false, lastLock: null }), recoverDraft: async () => null, onVaultLocked: () => () => {} },
      privateBox: {
        ensureDefault: async () => ({ id: 'box' }),
        prepareDefaultForSave: async () => ({ boxId: 'box', boxName: 'Default Secret Box', mode: 'device', hasAccess: state.access, needsPassword: needsPassword(), needsUpgrade: state.legacy, sessionId: state.access ? state.session : undefined }),
        upgradeDefault: value => upgrade('privateBox:upgradeDefault', value),
        upgrade: value => upgrade('privateBox:upgrade', value),
        onUpgradeProgress: callback => { state.progress = callback; return () => { state.progress = null } },
        accessDefault: async value => unlock('privateBox:accessDefault', value),
        createDefaultPassword: async value => create('privateBox:createDefaultPassword', value),
        access: async value => unlock('privateBox:access', value),
        createPassword: async value => create('privateBox:createPassword', value),
        getStatus: async () => ({ configured: true, hasAccess: state.access, mode, rootPath: 'C:/fixture', activeId: 'box', sessionId: state.access ? state.session : undefined,
          vaults: [{ id: 'box', name: 'Fixture Box', rootPath: 'C:/fixture', mode, createdAt: '2026-12-01T00:00:00.000Z', isDefault, needsPassword: needsPassword(), needsUpgrade: state.legacy }] }),
        clearAccess: async () => { state.access = false; state.finishUpgrade?.('SESSION_CHANGED') },
        mkdir: async () => {}, list: async () => [], listFolders: async () => [],
        listKeepNotes: async () => ({ notes: [], unreadable: [], nextCursor: null }),
        saveDocument: async input => { state.saves.push(input); return { doc: { name: input.name }, boxId: 'box', boxName: 'Default Secret Box' } }
      }
    }
  }, { language, stored, legacy, mode, isDefault })
  await page.goto(`${base}#/tool/${tool}`)
  const field = name => page.getByLabel(name, { exact: true })
  const button = name => page.getByRole('button', { name, exact: true })
  return { page, field, button, state: () => page.evaluate(() => window.__vault), shot: name => shots && page.screenshot({ path: join(shots, `${name}.png`) }), close: () => context.close() }
}

const scenarios = {
  async 'Keep requires a confirmed password on first use, then opens'() {
    const view = await open('privatebox.keep')
    await view.field('Password').waitFor()
    assert.equal(await view.button('Open Keep').count(), 0)
    const submit = view.button('Create password')
    await view.field('Password').fill('x'); await view.field('Confirm password').fill('x')
    assert.equal(await submit.isDisabled(), true)
    await view.page.getByText('Password must be at least 8 characters', { exact: true }).waitFor()
    await view.field('Confirm password').press('Enter')
    await view.field('Password').fill('correct horse'); await view.field('Confirm password').fill('correct house')
    await view.page.getByText('Password confirmation does not match', { exact: true }).waitFor()
    assert.equal(await submit.isDisabled(), true)
    await view.field('Confirm password').press('Enter')
    assert.deepEqual((await view.state()).creates, [])
    await view.field('Confirm password').fill('correct horse')
    await submit.click()
    await view.page.getByPlaceholder('Search').first().waitFor()
    const state = await view.state()
    assert.deepEqual([state.creates, state.unlocks], [['correct horse'], []])
    await view.close()
  },
  async 'Keep switches to creation when the box turns out to have no password, and back when it has one'() {
    const view = await open('privatebox.keep')
    await view.field('Password').waitFor()
    await view.page.evaluate(() => { window.__vault.stored = 'set elsewhere' })
    await view.field('Password').fill('correct horse'); await view.field('Confirm password').fill('correct horse')
    await view.button('Create password').click()
    await view.page.getByText('This box already has a password. Enter it to continue.', { exact: true }).waitFor()
    assert.equal(await view.field('Keep password').inputValue(), '')
    await view.page.evaluate(() => { window.__vault.stored = null })
    await view.field('Keep password').fill('correct horse'); await view.button('Open Keep').click()
    await view.field('Confirm password').waitFor()
    assert.equal((await view.state()).stored, null)
    await view.close()
  },
  async 'Keep still unlocks an existing box, even with a short password'() {
    const view = await open('privatebox.keep', { stored: 'x' })
    await view.field('Keep password').fill('x')
    assert.equal(await view.field('Confirm password').count(), 0)
    await view.button('Open Keep').click()
    await view.page.getByPlaceholder('Search').first().waitFor()
    const state = await view.state()
    assert.deepEqual([state.creates, state.unlocks], [[], ['x']])
    await view.close()
  },
  async 'Save to Box creates a confirmed password, saves, and Escape discards what was typed'() {
    const view = await open('security.hash')
    await view.button('Save to Box').click()
    const dialog = view.page.getByRole('dialog', { name: 'Create a password for this box', exact: true })
    await dialog.waitFor()
    await view.field('Password').fill('correct horse')
    await view.field('Password').press('Escape')
    await dialog.waitFor({ state: 'detached' })
    await view.button('Save to Box').click()
    await dialog.waitFor()
    assert.equal(await view.field('Password').inputValue(), '')
    await view.shot('save-to-box-create')
    await view.field('Password').fill('correct horse'); await view.field('Confirm password').fill('correct horsE')
    assert.equal(await view.button('Create password & save').isDisabled(), true)
    await view.field('Confirm password').fill('correct horse')
    await view.field('Confirm password').press('Enter')
    await dialog.waitFor({ state: 'detached' })
    const state = await view.state()
    assert.deepEqual([state.creates, state.saves.length], [['correct horse'], 1])
    await view.close()
  },
  async 'Private Box confirms both keys of an unused portable box'() {
    const view = await open('privatebox.home', { mode: 'portable', isDefault: false })
    await view.field('Key A').fill('portable key a'); await view.field('Confirm Key A').fill('portable key a')
    await view.field('Key B').fill('portable key b'); await view.field('Confirm Key B').fill('portable key X')
    assert.equal(await view.button('Create password').isDisabled(), true)
    const backdrop = await view.page.locator('.bg-gradient-to-b.pointer-events-none').boundingBox()
    assert.ok(backdrop && backdrop.y + backdrop.height >= 619, 'Scrolling the sign-in panel exposed the page behind its dark backdrop')
    await view.shot('private-box-portable')
    await view.field('Confirm Key B').fill('portable key b')
    await view.button('Create password').click()
    await view.button('Create password').waitFor({ state: 'detached' })
    assert.deepEqual((await view.state()).creates, [{ keyA: 'portable key a', keyB: 'portable key b' }])
    await view.close()
  },
  async 'Private Box refreshes from sign-in to creation when the box has no password'() {
    const view = await open('privatebox.home')
    await view.field('Confirm password').waitFor()
    await view.close()
    const stale = await open('privatebox.home', { stored: 'set elsewhere' })
    await stale.button('Sign in').waitFor()
    await stale.page.evaluate(() => { window.__vault.stored = null })
    await stale.field('Password').fill('correct horse'); await stale.button('Sign in').click()
    await stale.field('Confirm password').waitFor()
    assert.equal((await stale.state()).stored, null)
    await stale.close()
  },
  async 'Keep opens an older box without upgrading unless the option is ticked'() {
    const view = await open('privatebox.keep', { stored: 'old password', legacy: true })
    await view.field('Keep password').fill('old password')
    assert.equal(await view.page.getByRole('checkbox').isChecked(), false)
    await view.shot('keep-upgrade-offer')
    await view.button('Open Keep').click()
    await view.page.getByPlaceholder('Search').first().waitFor()
    const state = await view.state()
    assert.deepEqual([state.unlocks, state.upgrades, state.legacy], [['old password'], [], true])
    await view.close()
  },
  async 'Keep upgrade shows progress, can be cancelled, then completes'() {
    const view = await open('privatebox.keep', { stored: 'old password', legacy: true })
    await view.field('Keep password').fill('old password')
    await view.page.getByRole('checkbox').check()
    await view.page.getByText('Older DevFusion versions cannot open the box afterwards.', { exact: false }).waitFor()
    await view.button('Upgrade & open').click()
    await view.page.getByText('Re-encrypting files: 1 of 4', { exact: true }).waitFor()
    await view.shot('keep-upgrade-progress')
    await view.button('Cancel upgrade').click()
    await view.page.getByText('The upgrade was stopped. No data was lost. Sign in again.', { exact: true }).waitFor()
    await view.field('Keep password').fill('old password')
    await view.button('Upgrade & open').click()
    await view.page.getByText('Re-encrypting files: 1 of 4', { exact: true }).waitFor()
    await view.page.evaluate(() => window.__vault.progress(4, 4))
    await view.page.getByText('Switching to the new files…', { exact: true }).waitFor()
    assert.equal(await view.button('Cancel upgrade').isDisabled(), true)
    await view.page.evaluate(() => window.__vault.finishUpgrade('done'))
    await view.page.getByPlaceholder('Search').first().waitFor()
    const state = await view.state()
    assert.deepEqual([state.unlocks, state.upgrades.length], [[], 2])
    await view.close()
  },
  async 'Private Box upgrades a portable box with both keys and keeps the offer reachable in a small window'() {
    const view = await open('privatebox.home', { language: 'vi', stored: 'khóa b', legacy: true, mode: 'portable', isDefault: false, viewport: { width: 720, height: 500 } })
    await view.page.getByRole('checkbox').check()
    await view.field('Khóa A').fill('khóa a'); await view.field('Khóa B').fill('sai')
    await view.button('Nâng cấp và mở').click()
    await view.page.getByText('INVALID_KEYS', { exact: false }).waitFor()
    await view.field('Khóa B').fill('khóa b')
    const submit = view.button('Nâng cấp và mở')
    await submit.scrollIntoViewIfNeeded()
    const box = await submit.boundingBox()
    assert.ok(box && box.y >= 0 && box.y + box.height <= 501, `Upgrade button is not reachable (${JSON.stringify(box)})`)
    await view.shot('private-box-upgrade-vi-small')
    await submit.click()
    await view.page.getByText('Đang mã hóa lại tệp: 1/4', { exact: true }).waitFor()
    await view.shot('private-box-upgrade-progress-vi')
    await view.page.evaluate(() => window.__vault.finishUpgrade('done'))
    await submit.waitFor({ state: 'detached' })
    assert.deepEqual((await view.state()).upgrades, [{ keyA: 'khóa a', keyB: 'sai' }, { keyA: 'khóa a', keyB: 'khóa b' }])
    await view.close()
  },
  async 'Vietnamese creation screens fit a small window'() {
    for (const [tool, name] of [['privatebox.keep', 'keep-vi-small'], ['privatebox.home', 'private-box-vi-small']]) {
      const view = await open(tool, { language: 'vi', viewport: { width: 720, height: 500 } })
      await view.field('Xác nhận mật khẩu').waitFor()
      await view.field('Mật khẩu').fill('mật khẩu dài'); await view.field('Xác nhận mật khẩu').fill('khác')
      await view.page.getByText('Mật khẩu xác nhận không khớp', { exact: true }).waitFor()
      const submit = view.button('Tạo mật khẩu')
      await submit.scrollIntoViewIfNeeded()
      const box = await submit.boundingBox()
      assert.ok(box && box.y >= 0 && box.y + box.height <= 501, `${tool}: submit button is not reachable (${JSON.stringify(box)})`)
      await view.shot(name)
      await view.close()
    }
  }
}

let failed = 0
try {
  // Isolated contexts, so scenarios can share the browser; three at a time keeps timing stable.
  const queue = Object.entries(scenarios)
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, run] = next
      try { await run(); console.log(`PASS ${name}`) }
      catch (error) { failed++; console.error(`FAIL ${name}\n${error.stack}`) }
    }
  }))
  assert.deepEqual(errors, [], 'Renderer page errors')
} finally { await browser.close(); await server.close() }
if (failed) process.exitCode = 1
