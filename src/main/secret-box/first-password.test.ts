import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, writeFile, readFile, rm, unlink, readdir } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import { SCRYPT_PARAMS, VAULT_DIR } from '@shared/secret-box/constants'
import type { VaultConfig } from '@shared/secret-box/types'

const mocks = vi.hoisted(() => ({ userData: '' }))
vi.mock('electron', () => ({ app: { getPath: () => mocks.userData, isReady: () => true }, BrowserWindow: {}, dialog: {}, safeStorage: { isEncryptionAvailable: () => false } }))
vi.mock('./machine-id', () => ({ resolveHardwareDeviceSecret: async () => 'fixture-hardware' }))

import { accessDefaultBox, createDefaultBoxPassword, prepareDefaultBoxForSave } from './export-import'
import { accessVault, createVaultPassword, ensureDefaultSecretBox, getStatus, recoverVaultMetadata, setupVault } from './vault'
import { defaultSecretBoxPath, secretBoxRegistryPath } from './paths'
import { deriveLayerKeys, sealDoc, serializeEnvelope } from './crypto'
import { clearAccess, getAccess } from './session'
import { createFileWithContent, readDoc } from './fs-ops'

const PASSWORD = 'correct horse battery'
let root: string
const legacyConfig = (): VaultConfig => ({ version: 1, mode: 'portable', kdf: 'scrypt', kdfParams: { ...SCRYPT_PARAMS }, salt: Buffer.alloc(16, 7).toString('base64'), createdAt: '2026-10-04T00:00:00.000Z' })
const metadata = (box: string): string => join(box, VAULT_DIR, 'vault.json')

beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'devutils-first-password-')); mocks.userData = join(root, 'userData'); await mkdir(mocks.userData) })
afterEach(async () => { clearAccess(); vi.restoreAllMocks(); await rm(root, { recursive: true, force: true }) })

async function register(box: string): Promise<void> {
  await writeFile(secretBoxRegistryPath(), JSON.stringify({ version: 1, activeId: 'box', vaults: [{ id: 'box', name: 'Box', rootPath: box, createdAt: legacyConfig().createdAt }] }))
}
async function legacyBox(withDocument: boolean): Promise<string> {
  const box = join(root, 'legacy'), config = legacyConfig()
  await mkdir(join(box, VAULT_DIR), { recursive: true })
  await writeFile(metadata(box), JSON.stringify(config))
  if (withDocument) {
    const keys = deriveLayerKeys('old-a', 'old-b', Buffer.from(config.salt, 'base64'))
    await writeFile(join(box, 'old.putl'), serializeEnvelope(sealDoc(keys.keyA, keys.keyB, 'portable', { name: 'old.txt', type: 'text', encoding: 'utf-8', createdAt: config.createdAt, updatedAt: config.createdAt, content: 'legacy text' })))
  }
  await register(box)
  return box
}

it('never turns an ordinary unlock of an unused box into its password', async () => {
  await ensureDefaultSecretBox()
  const path = metadata(defaultSecretBoxPath()), before = await readFile(path)
  expect(await prepareDefaultBoxForSave()).toMatchObject({ hasAccess: false, needsPassword: true })
  expect((await getStatus()).vaults[0]).toMatchObject({ needsPassword: true })
  for (const attempt of ['x', PASSWORD]) await expect(accessDefaultBox(attempt)).rejects.toMatchObject({ name: 'PASSWORD_NOT_SET' })
  expect(getAccess()).toBeNull()
  expect(await readFile(path)).toEqual(before)
  await expect(createDefaultBoxPassword('short')).rejects.toThrow('at least 8 characters')
  await expect(createDefaultBoxPassword(' '.repeat(10))).rejects.toThrow()
  expect(await readFile(path)).toEqual(before)
})

it('creates the first password once, backs up its metadata and recovers from that backup', async () => {
  await createDefaultBoxPassword(PASSWORD)
  const box = defaultSecretBoxPath(), path = metadata(box), created = await readFile(path)
  expect(await readFile(`${path}.bak`)).toEqual(created)
  expect(await prepareDefaultBoxForSave()).toMatchObject({ hasAccess: true, needsPassword: false })
  const note = await createFileWithContent('saves', 'note.txt', 'text', 'must survive')
  clearAccess()

  await expect(createDefaultBoxPassword('another password')).rejects.toMatchObject({ name: 'PASSWORD_ALREADY_SET' })
  await expect(accessDefaultBox('another password')).rejects.toMatchObject({ name: 'INVALID_KEYS' })
  expect(await readFile(path)).toEqual(created)

  await unlink(path)
  const id = (await getStatus()).vaults[0].id
  await recoverVaultMetadata({ boxId: id, keyB: PASSWORD })
  expect(await readFile(path)).toEqual(created)
  expect((await readDoc(note.relativePath)).content).toBe('must survive')
}, 30_000)

it('backs up a box made in the setup wizard and rejects short keys before writing', async () => {
  const box = join(root, 'portable'); await mkdir(box)
  await expect(setupVault({ rootPath: box, mode: 'portable', keyA: 'short', keyB: PASSWORD })).rejects.toThrow('at least 8 characters')
  expect(await readdir(box)).toEqual([])
  await setupVault({ rootPath: box, mode: 'portable', keyA: 'portable key a', keyB: PASSWORD })
  expect(await readFile(`${metadata(box)}.bak`)).toEqual(await readFile(metadata(box)))
}, 15_000)

it('adds a missing backup on unlock but never replaces foreign or damaged recovery material', async () => {
  const box = join(root, 'portable'); await mkdir(box)
  const keys = { keyA: 'portable key a', keyB: PASSWORD }
  await setupVault({ rootPath: box, mode: 'portable', ...keys })
  const backup = `${metadata(box)}.bak`, current = await readFile(metadata(box))
  await unlink(backup); clearAccess()
  await expect(accessVault({ ...keys, keyB: 'wrong password' })).rejects.toMatchObject({ name: 'INVALID_KEYS' })
  await expect(readFile(backup)).rejects.toMatchObject({ code: 'ENOENT' })
  await accessVault(keys)
  expect(await readFile(backup)).toEqual(current)

  vi.spyOn(console, 'warn').mockImplementation(() => {})
  for (const kept of ['{"salt":', JSON.stringify(legacyConfig())]) {
    await writeFile(backup, kept); clearAccess()
    await accessVault(keys)
    expect(getAccess()?.rootPath).toBe(box)
    expect(await readFile(backup, 'utf8')).toBe(kept)
  }
  await unlink(backup); await mkdir(backup); clearAccess()
  await accessVault(keys)
  expect(getAccess()?.rootPath).toBe(box)
}, 30_000)

it('still migrates a legacy box that has documents, and upgrades its older backup', async () => {
  const box = await legacyBox(true), path = metadata(box)
  await writeFile(`${path}.bak`, await readFile(path))
  expect((await getStatus()).vaults[0]).toMatchObject({ needsPassword: false })
  await expect(createVaultPassword({ keyA: 'replacement a', keyB: PASSWORD })).rejects.toMatchObject({ name: 'PASSWORD_ALREADY_SET' })
  await expect(accessVault({ keyA: 'old-a', keyB: 'wrong' })).rejects.toMatchObject({ name: 'INVALID_KEYS' })
  // Existing keys shorter than the creation minimum must keep working.
  await accessVault({ keyA: 'old-a', keyB: 'old-b' })
  expect((await readDoc('old.putl')).content).toBe('legacy text')
  const migrated = JSON.parse(await readFile(path, 'utf8')) as VaultConfig
  expect(migrated.auth).toBeDefined()
  expect(migrated.salt).toBe(legacyConfig().salt)
  expect(await readFile(`${path}.bak`)).toEqual(await readFile(path))
}, 30_000)

it('requires both keys when creating keys for an unused portable box', async () => {
  const box = await legacyBox(false), before = await readFile(metadata(box))
  expect((await getStatus()).vaults[0]).toMatchObject({ needsPassword: true, mode: 'portable' })
  await expect(createVaultPassword({ keyB: PASSWORD })).rejects.toThrow('Each key')
  expect(await readFile(metadata(box))).toEqual(before)
  await createVaultPassword({ keyA: 'portable key a', keyB: PASSWORD })
  expect(getAccess()?.rootPath).toBe(box)
}, 15_000)
