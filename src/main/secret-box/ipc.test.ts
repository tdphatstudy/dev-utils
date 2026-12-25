import { afterEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ handle: vi.fn(), trust: vi.fn(), service: vi.fn(), session: vi.fn(), bind: vi.fn() }))
vi.mock('./session', () => ({ assertSessionId: mocks.session, bindSessionOwner: mocks.bind, getSessionId: () => 'fixture-session' }))
vi.mock('electron', () => ({ ipcMain: { handle: mocks.handle }, dialog: {}, BrowserWindow: {} }))
vi.mock('../ipc-trust', () => ({ assertTrustedIpc: mocks.trust }))
vi.mock('./vault', () => Object.fromEntries(['accessVault', 'createVaultPassword', 'upgradeVault', 'recoverVaultMetadata', 'clearVaultAccess', 'ensureDefaultSecretBox', 'getStatus', 'isDirectoryEmpty', 'openExistingVaultPath', 'removeVaultFromList', 'renameVault', 'setActiveVault', 'setupVault'].map((name) => [name, mocks.service])))
vi.mock('./fs-ops', () => Object.fromEntries(['listDir', 'listKeepNotes', 'listFoldersRecursive', 'mkdirPath', 'createFile', 'readDoc', 'writeDoc', 'renameEntry', 'removeEntry'].map((name) => [name, mocks.service])))
vi.mock('./export-import', () => Object.fromEntries(['exportDocPlain', 'exportDocToDisk', 'importPlainToActiveBox', 'importPlainFromDisk', 'saveDocument', 'prepareDefaultBoxForSave', 'accessDefaultBox', 'createDefaultBoxPassword', 'upgradeDefaultBox'].map((name) => [name, mocks.service])))
import { registerSecretBoxIpc } from './ipc'
afterEach(() => vi.resetAllMocks())
function handlers(): Map<string, (event: unknown, payload?: unknown) => Promise<unknown>> {
  registerSecretBoxIpc()
  return new Map(mocks.handle.mock.calls.map(([name, handler]) => [name, handler]))
}
it('keeps registered portable boxes visible when the default device box cannot initialize', async () => {
  const status = { configured: true, hasAccess: false, activeId: 'portable', mode: 'portable', vaults: [{ id: 'portable' }] }
  mocks.service.mockRejectedValueOnce(new Error('Hardware key unavailable')).mockResolvedValueOnce(status)
  await expect(handlers().get('privateBox:getStatus')!({})).resolves.toEqual({ ...status, initializationError: 'Hardware key unavailable' })
})
it('rejects untrusted callers before all box services or native dialogs', async () => {
  mocks.trust.mockImplementation(() => { throw new Error('Untrusted') })
  const registered = handlers()
  expect(registered.size).toBeGreaterThan(20)
  for (const handler of registered.values()) await expect(handler({}, {})).rejects.toThrow('Untrusted')
  expect(mocks.service).not.toHaveBeenCalled()
})
it('rejects malformed mutations and keeps exact password/content characters for valid calls', async () => {
  const registered = handlers()
  for (const [name, payload] of [
    ['privateBox:remove', null], ['privateBox:rename', { relativePath: 'file', newName: 42 }],
    ['privateBox:recoverMetadata', { boxId: 42, keyB: 'fixture' }],
    ['privateBox:setup', { rootPath: 'root', keyA: '', keyB: 'pwd', mode: 'invalid' }],
    ['privateBox:createFile', { relativeDir: '', name: 'file', type: 'unknown' }],
    ['privateBox:importPlain', { name: 'media', content: '', encoding: 'invalid' }],
    ['privateBox:writeFile', { relativePath: 'file\0bad', content: 'text' }]
  ] as const) await expect(registered.get(name)!({}, payload)).rejects.toThrow('Invalid')
  expect(mocks.service).not.toHaveBeenCalled()
  const password = ' password\nwith whitespace '
  await registered.get('privateBox:access')!({ sender: { id: 1 } }, { keyB: password })
  expect(mocks.service).toHaveBeenLastCalledWith({ keyB: password })
  await registered.get('privateBox:writeFile')!({ sender: { id: 1 } }, { relativePath: 'sample.putl', content: ' a\n\0b ', sessionId: 'fixture-session' })
  expect(mocks.service).toHaveBeenLastCalledWith('sample.putl', ' a\n\0b ')
})
it('creates passwords only through their own validated channels and returns the new session', async () => {
  const registered = handlers(), event = { sender: { id: 1 } }
  await expect(registered.get('privateBox:createPassword')!(event, { keyB: 42 })).rejects.toThrow('Invalid')
  await expect(registered.get('privateBox:createDefaultPassword')!(event, { keyB: 'fixture' })).rejects.toThrow('Invalid')
  expect(mocks.service).not.toHaveBeenCalled()
  await expect(registered.get('privateBox:createPassword')!(event, { keyB: 'fixture password' })).resolves.toBe('fixture-session')
  await expect(registered.get('privateBox:createDefaultPassword')!(event, 'fixture password')).resolves.toBe('fixture-session')
  expect(mocks.bind).toHaveBeenCalledTimes(2)
})
it('refuses a stale session before dispatching a new mutation', async () => {
  mocks.session.mockImplementation(() => { throw new Error('SESSION_CHANGED') })
  await expect(handlers().get('privateBox:remove')!({ sender: { id: 1 } }, { relativePath: 'same.putl', sessionId: 'old-session' })).rejects.toThrow('SESSION_CHANGED')
  expect(mocks.service).not.toHaveBeenCalled()
})
it('rejects overlapping authentication without queuing KDF work', async () => {
  let finish!: () => void
  mocks.service.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve }))
  const registered = handlers(), event = { sender: { id: 1 } }
  const first = registered.get('privateBox:access')!(event, { keyB: 'fixture' })
  await expect(registered.get('privateBox:accessDefault')!(event, 'fixture')).rejects.toThrow('already running')
  finish(); await first
  expect(mocks.service).toHaveBeenCalledTimes(1)
})

it('refuses bursts before dispatch and keeps Lock available while the task budget is occupied', async () => {
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  mocks.service.mockImplementation(() => pending)
  const registered = handlers(), event = { sender: { id: 1 } }
  const request = { relativePath: 'fixture.putl', sessionId: 'fixture-session' }
  const active = Array.from({ length: 4 }, () => registered.get('privateBox:readFile')!(event, request))
  const burst = await Promise.allSettled(Array.from({ length: 100 }, () => registered.get('privateBox:readFile')!(event, request)))
  expect(burst.every(result => result.status === 'rejected')).toBe(true)
  expect(mocks.service).toHaveBeenCalledTimes(4)
  mocks.service.mockResolvedValueOnce(undefined)
  await registered.get('privateBox:clearAccess')!(event)
  release(); await Promise.all(active)
  await registered.get('privateBox:readFile')!(event, request)
  expect(mocks.service).toHaveBeenCalledTimes(6)
})
