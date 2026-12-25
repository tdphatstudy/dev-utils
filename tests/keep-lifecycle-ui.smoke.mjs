import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const server = await createServer({
  configFile: false,
  root: resolve('src/renderer'),
  plugins: [react(), { name: 'fixture-development-preamble', transformIndexHtml: html => html.replace(/<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/, '') }],
  resolve: { alias: { '@renderer': resolve('src/renderer/src'), '@shared': resolve('src/shared') } },
  server: { host: '127.0.0.1', port: 0, strictPort: true }
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.UX_BROWSER_CHANNEL || undefined, headless: true })
const page = await browser.newPage({ viewport: { width: 900, height: 620 } })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
await page.addInitScript(() => {
  localStorage.setItem('devutils-app', JSON.stringify({ state: { theme: 'light', launchMode: 'home', language: 'en', recentToolIds: [] }, version: 0 }))
  const state = window.__keepLifecycle = {
    locked: true, session: 'fixture-current-session', ensures: 0, preparations: 0, unlocks: 0, clears: 0, lists: 0,
    subscriptions: 0, unsubscriptions: 0, handlers: [], holdEnsure: false, holdPrepare: false, holdUnlock: false, failMkdirAccess: false,
    holdList: false, ensureQueue: [], prepareQueue: [], unlockQueue: [], listQueue: [], prepareError: null
  }
  const note = token => ({ id: 'fixture-note', name: 'Fixture.keep.json', type: 'keep-note', relativePath: 'keep/fixture.putl', sessionId: token,
    content: JSON.stringify({ title: 'Lifecycle fixture', body: 'Private fixture note', color: 'default', pinned: false }) })
  const wait = queue => new Promise((resolve, reject) => queue.push({ resolve, reject }))
  state.lock = () => {
    state.locked = true
    state.handlers.slice().forEach(callback => callback({ id: crypto.randomUUID(), reason: 'suspend', canPreserveDraft: false }))
  }
  window.devutils = {
    platform: async () => 'win32',
    app: { trayAvailable: async () => true, onOpenTool: () => { state.subscriptions++; return () => { state.unsubscriptions++ } } },
    window: { close() {}, minimize() {}, maximize() {} },
    security: {
      state: async () => ({ idleMinutes: 15, hasDraft: false, lastLock: null }),
      recoverDraft: async () => null,
      onVaultLocked: callback => { state.handlers.push(callback); return () => { state.handlers = state.handlers.filter(value => value !== callback) } }
    },
    privateBox: {
      ensureDefault: async () => { state.ensures++; if (state.holdEnsure) await wait(state.ensureQueue); return { id: 'fixture-default' } },
      prepareDefaultForSave: async () => {
        state.preparations++
        if (state.prepareError) { const error = state.prepareError; state.prepareError = null; throw new Error(error) }
        const result = { boxId: 'fixture-default', hasAccess: !state.locked, sessionId: state.locked ? undefined : state.session }
        return state.holdPrepare ? wait(state.prepareQueue) : result
      },
      accessDefault: async () => {
        state.unlocks++
        if (state.holdUnlock) return wait(state.unlockQueue)
        state.locked = false; state.session = crypto.randomUUID(); return state.session
      },
      clearAccess: async () => { state.clears++; state.locked = true },
      mkdir: async (_path, token) => {
        if (state.failMkdirAccess) { state.failMkdirAccess = false; state.locked = true; throw new Error('SESSION_CHANGED') }
        if (state.locked || token !== state.session) throw new Error('SESSION_CHANGED')
      },
      listKeepNotes: async token => {
        state.lists++
        if (state.locked || token !== state.session) throw new Error('SESSION_CHANGED')
        const result = { notes: [note(token)], unreadable: [], nextCursor: null }
        return state.holdList ? wait(state.listQueue) : result
      }
    }
  }
})
const go = async id => {
  await page.evaluate(id => { window.location.hash = id ? `/tool/${id}` : '/' }, id)
  if (id) await page.locator(`[data-tool-ready="${id}"]`).waitFor()
  else await page.locator('#home-tool-search').waitFor()
}
const password = () => page.getByRole('textbox', { name: 'Keep password', exact: true })
const openedNote = () => page.getByRole('button', { name: 'Lifecycle fixture Private fixture note', exact: true })
const settle = async () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
const unlock = async () => {
  await password().fill('fixture password')
  await page.getByRole('button', { name: 'Open Keep', exact: true }).click()
}
try {
  await page.goto(server.resolvedUrls.local[0] + '#/tool/privatebox.keep')
  await password().waitFor()
  assert.deepEqual(await page.evaluate(() => ({ subscriptions: window.__keepLifecycle.subscriptions, unsubscriptions: window.__keepLifecycle.unsubscriptions })), { subscriptions: 2, unsubscriptions: 1 }, 'Fixture must exercise development React StrictMode effect replay')
  assert.deepEqual(await page.evaluate(() => ({ ensures: window.__keepLifecycle.ensures, preparations: window.__keepLifecycle.preparations, clears: window.__keepLifecycle.clears })), { ensures: 0, preparations: 1, clears: 0 }, 'StrictMode replay dispatched duplicate setup or invalidated the session')
  assert.equal(await page.getByRole('alert').count(), 0)

  await go(null)
  await page.evaluate(() => { window.__keepLifecycle.holdPrepare = true })
  await go('privatebox.keep')
  await page.waitForFunction(() => window.__keepLifecycle.prepareQueue.length === 1)
  await go(null)
  await page.evaluate(() => { window.__keepLifecycle.holdPrepare = false })
  await go('privatebox.keep')
  await password().waitFor()
  await page.evaluate(() => window.__keepLifecycle.prepareQueue.shift().resolve({ boxId: 'fixture-default', hasAccess: true, sessionId: 'late-bootstrap-session' }))
  await settle()
  assert.equal(await password().isEnabled(), true)
  assert.equal(await openedNote().count(), 0)
  assert.equal(await page.evaluate(() => window.__keepLifecycle.lists), 0)
  assert.equal(await page.getByRole('alert').count(), 0)
  console.log('PASS development StrictMode dispatches one bootstrap and late preparation cannot reopen a later Keep view')

  await page.evaluate(() => { window.__keepLifecycle.holdEnsure = true })
  await unlock()
  await page.waitForFunction(() => window.__keepLifecycle.ensureQueue.length === 1)
  await go(null)
  await page.evaluate(() => { window.__keepLifecycle.holdEnsure = false })
  await go('privatebox.keep')
  await password().waitFor()
  await page.evaluate(() => window.__keepLifecycle.ensureQueue.shift().resolve())
  await settle()
  assert.equal(await page.evaluate(() => window.__keepLifecycle.unlocks), 0, 'Cancelled unlock continued after its ensure response')
  assert.equal(await page.evaluate(() => window.__keepLifecycle.clears), 0, 'An ensure-only attempt cleared another possible session')

  await page.evaluate(() => { window.__keepLifecycle.holdUnlock = true })
  await unlock()
  await page.waitForFunction(() => window.__keepLifecycle.unlockQueue.length === 1)
  await go(null)
  await page.evaluate(() => { window.__keepLifecycle.holdUnlock = false })
  await go('privatebox.keep')
  await password().waitFor()
  await page.evaluate(() => window.__keepLifecycle.unlockQueue.shift().resolve('late-unlock-session'))
  await settle()
  assert.equal(await openedNote().count(), 0)
  assert.equal(await password().isEnabled(), true)
  assert.equal(await page.getByRole('alert').count(), 0)
  assert.equal(await page.evaluate(() => window.__keepLifecycle.clears), 1, 'Unmount must cancel pending authentication')
  console.log('PASS navigation cancels unlock before or after authentication IPC and late results cannot restore access')

  await go(null)
  await page.evaluate(() => { window.__keepLifecycle.prepareError = "Error invoking remote method 'privateBox:prepareDefaultForSave': SESSION_CHANGED: SESSION_CHANGED: Box session changed." })
  await go('privatebox.keep')
  await password().waitFor()
  assert.equal(await page.getByRole('alert').innerText(), 'The box session changed. Enter your password to open Keep again.')
  const attempts = await page.evaluate(() => window.__keepLifecycle.preparations)
  await settle()
  assert.equal(await page.evaluate(() => window.__keepLifecycle.preparations), attempts, 'Session failure automatically retried')
  await unlock()
  await openedNote().waitFor()
  assert.equal(await page.getByRole('alert').count(), 0)

  await go(null)
  await page.evaluate(() => { window.__keepLifecycle.prepareError = "Error invoking remote method 'privateBox:prepareDefaultForSave': Error: Default Secret Box metadata is corrupt; preserve the original metadata." })
  await go('privatebox.keep')
  await password().waitFor()
  assert.equal(await page.getByRole('alert').innerText(), 'Default Secret Box metadata is corrupt; preserve the original metadata.')
  console.log('PASS real session changes show actionable copy and require explicit unlock; unrelated metadata failures remain visible')

  await go(null)
  await page.evaluate(() => { window.__keepLifecycle.locked = false; window.__keepLifecycle.failMkdirAccess = true })
  await go('privatebox.keep')
  await password().waitFor()
  assert.equal(await password().isEnabled(), true, 'Access failure during note loading left the password input disabled')

  await go(null)
  await page.evaluate(() => { window.__keepLifecycle.locked = false; window.__keepLifecycle.holdList = true })
  await go('privatebox.keep')
  await page.waitForFunction(() => window.__keepLifecycle.listQueue.length === 1)
  await page.evaluate(() => { window.__keepLifecycle.holdList = false; window.__keepLifecycle.lock() })
  await password().waitFor()
  await page.evaluate(() => window.__keepLifecycle.listQueue.shift().resolve({ notes: [{ id: 'late-note', name: 'Late.keep.json', type: 'keep-note', relativePath: 'keep/late.putl', sessionId: 'old-session', content: JSON.stringify({ title: 'Late private fixture', body: 'late plaintext must never reappear' }) }], unreadable: [], nextCursor: null }))
  await settle()
  assert.equal(await openedNote().count(), 0)
  assert.doesNotMatch(await page.locator('body').innerText(), /Late private fixture|late plaintext must never reappear/)
  assert.equal(await password().isEnabled(), true)
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /fixture password|Private fixture note|late plaintext/)
  console.log('PASS lock/remount rejects late notes and keeps passwords/plaintext out of persisted preferences')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
