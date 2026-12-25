import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { join } from 'path'
import { tmpdir } from 'os'
import * as fs from 'node:fs/promises'
import { SCRYPT_PARAMS } from '@shared/secret-box/constants'
import type { VaultConfig } from '@shared/secret-box/types'

const hooks = vi.hoisted(() => ({ userData: '', read: undefined as undefined | ((path: string) => Promise<void>) }))
vi.mock('electron', () => ({ app: { getPath: () => hooks.userData }, BrowserWindow: {}, dialog: {} }))
vi.mock('./device-secret', () => ({ loadOrCreateDeviceSecret: async () => 'fixture-device-key', listDeviceKeyCandidates: async () => [] }))
vi.mock('fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('fs/promises')>()
  return { ...real, open: async (...args: Parameters<typeof real.open>) => {
    const file = await real.open(...args)
    return new Proxy(file, { get(target, key) {
      if (key === 'read') return async (buffer: Buffer, offset: number, length: number, position: number) => {
        const result = await file.read(buffer, offset, length, position)
        await hooks.read?.(String(args[0]))
        return result
      }
      const value = Reflect.get(target, key)
      return typeof value === 'function' ? value.bind(target) : value
    } })
  } }
})

import { prepareDefaultBoxForSave } from './export-import'
import { defaultSecretBoxPath, secretBoxRegistryPath } from './paths'
import { getAccess, clearAccess, setAccess, getAccessRevision, getSessionId, bindSessionOwner, getSessionOwner } from './session'
import { setActiveVault } from './vault'

let root: string
const config: VaultConfig = { version: 1, mode: 'device', kdf: 'scrypt', kdfParams: { ...SCRYPT_PARAMS }, salt: Buffer.alloc(16, 7).toString('base64'), createdAt: '2026-10-04T00:00:00.000Z' }

function barrier() {
  let entered!: () => void, release!: () => void
  const reached = new Promise<void>(resolve => { entered = resolve })
  const paused = new Promise<void>(resolve => { release = resolve })
  return { reached, release, wait: async () => { entered(); await paused } }
}

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'devutils-default-preparation-'))
  hooks.userData = join(root, 'userData')
  await fs.mkdir(join(defaultSecretBoxPath(), '.privatebox'), { recursive: true })
  await fs.mkdir(join(root, 'other'))
  await fs.writeFile(join(defaultSecretBoxPath(), '.privatebox', 'vault.json'), JSON.stringify(config))
  await fs.writeFile(secretBoxRegistryPath(), JSON.stringify({ version: 1, activeId: 'default', vaults: [
    { id: 'default', name: 'Default Secret Box', isDefault: true, rootPath: defaultSecretBoxPath(), createdAt: config.createdAt },
    { id: 'other', name: 'Other', rootPath: join(root, 'other'), createdAt: config.createdAt }
  ] }))
  clearAccess()
})

afterEach(async () => { hooks.read = undefined; clearAccess(); await fs.rm(root, { recursive: true, force: true }) })

it('allows overlapping locked preparations without changing revision, registry or vault metadata', async () => {
  const before = await fs.readFile(secretBoxRegistryPath()), metadata = await fs.readFile(join(defaultSecretBoxPath(), '.privatebox', 'vault.json'))
  const revision = getAccessRevision()
  const paused = barrier()
  let firstRead = true
  hooks.read = async path => { if (firstRead && path === secretBoxRegistryPath()) { firstRead = false; await paused.wait() } }
  const first = prepareDefaultBoxForSave()
  await paused.reached
  const second = prepareDefaultBoxForSave()
  paused.release()
  const prepared = await Promise.all([first, second])
  expect(prepared).toEqual([0, 1].map(() => ({ boxId: 'default', boxName: 'Default Secret Box', mode: 'device', hasAccess: false, needsPassword: true, needsUpgrade: false, sessionId: undefined })))
  expect(getAccess()).toBeNull()
  expect(getAccessRevision()).toBe(revision)
  expect(await fs.readFile(secretBoxRegistryPath())).toEqual(before)
  expect(await fs.readFile(join(defaultSecretBoxPath(), '.privatebox', 'vault.json'))).toEqual(metadata)
})

it.each([true, false])('preserves an existing session and its owner when the selected box is default: %s', async isDefault => {
  const rootPath = isDefault ? defaultSecretBoxPath() : join(root, 'other')
  if (!isDefault) {
    const registry = JSON.parse(await fs.readFile(secretBoxRegistryPath(), 'utf8'))
    registry.activeId = 'other'
    await fs.writeFile(secretBoxRegistryPath(), JSON.stringify(registry))
  }
  const access = { rootPath, mode: config.mode, config, keyA: Buffer.alloc(32, 3), keyB: Buffer.alloc(32, 4) }
  setAccess(access); bindSessionOwner(21)
  const revision = getAccessRevision(), sessionId = getSessionId(), registry = await fs.readFile(secretBoxRegistryPath())
  const result = await prepareDefaultBoxForSave()
  expect(result.hasAccess).toBe(isDefault)
  expect(result.sessionId).toBe(isDefault ? sessionId : undefined)
  expect(getAccess()).toBe(access)
  expect(getAccessRevision()).toBe(revision)
  expect(getSessionOwner()).toBe(21)
  expect(getSessionId()).toBe(sessionId)
  expect(access.keyA).toEqual(Buffer.alloc(32, 3))
  expect(access.keyB).toEqual(Buffer.alloc(32, 4))
  expect(await fs.readFile(secretBoxRegistryPath())).toEqual(registry)
})

it.each(['registry', 'metadata'])('refuses preparation after locking during %s IO without restoring access', async stage => {
  const access = { rootPath: defaultSecretBoxPath(), mode: config.mode, config, keyA: Buffer.alloc(32, 3), keyB: Buffer.alloc(32, 4) }
  setAccess(access); bindSessionOwner(21)
  const paused = barrier()
  let metadataReads = 0
  hooks.read = async path => {
    if (stage === 'registry' && path === secretBoxRegistryPath()) await paused.wait()
    if (path.endsWith('vault.json') && ++metadataReads === 2 && stage === 'metadata') await paused.wait()
  }
  const result = prepareDefaultBoxForSave().then(value => ({ value }), (error: Error) => ({ error }))
  await paused.reached
  clearAccess(); paused.release()
  expect(await result).toMatchObject({ error: { name: 'SESSION_CHANGED' } })
  expect(getAccess()).toBeNull()
  expect(getSessionId()).toBeUndefined()
  expect(getSessionOwner()).toBeUndefined()
  expect(access.keyA).toEqual(Buffer.alloc(32))
  expect(access.keyB).toEqual(Buffer.alloc(32))
})

it('refuses a stale preparation during explicit box selection while preserving the new selection', async () => {
  const paused = barrier()
  let firstRead = true
  hooks.read = async path => { if (firstRead && path === secretBoxRegistryPath()) { firstRead = false; await paused.wait() } }
  const result = prepareDefaultBoxForSave().then(value => ({ value }), (error: Error) => ({ error }))
  await paused.reached
  const selection = setActiveVault('other')
  paused.release()
  expect(await result).toMatchObject({ error: { name: 'SESSION_CHANGED' } })
  await selection
  expect(JSON.parse(await fs.readFile(secretBoxRegistryPath(), 'utf8')).activeId).toBe('other')
  expect(getAccess()).toBeNull()
})
