import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as fs from 'node:fs/promises'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { SCRYPT_PARAMS, STRONG_SCRYPT_PARAMS } from '@shared/secret-box/constants'
import type { DocPayload, StrongVaultConfig, VaultConfig } from '@shared/secret-box/types'

const hooks = vi.hoisted(() => ({ userData: '', hardware: 'fixture-hardware', rename: undefined as undefined | ((from: string, to: string) => void) }))
vi.mock('electron', () => ({ app: { getPath: () => hooks.userData, isReady: () => true }, BrowserWindow: {}, dialog: {}, safeStorage: { isEncryptionAvailable: () => false } }))
vi.mock('./machine-id', () => ({ resolveHardwareDeviceSecret: async () => hooks.hardware }))
vi.mock('fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('fs/promises')>()
  return { ...real,
    rename: async (from: string, to: string) => { hooks.rename?.(String(from), String(to)); return real.rename(from, to) }
  }
})

import { accessVault, getStatus, recoverVaultMetadata, setupVault, upgradeVault } from './vault'
import { createKeyVerifiers, deriveLayerKeys, openDoc, parseEnvelope, sealDoc, serializeEnvelope } from './crypto'
import { clearAccess, getAccess } from './session'
import { createFileWithContent, readDoc, writeDoc } from './fs-ops'

const input = { keyA: 'fixture A', keyB: 'pw' } // Older boxes may have keys below today's minimum.
let root: string, box: string, meta: string, metadata: string, config: VaultConfig
const documents: Record<string, DocPayload> = {}

const register = (path: string): Promise<void> => fs.writeFile(join(hooks.userData, 'privatebox-registry.json'), JSON.stringify({ version: 1, activeId: 'box', vaults: [{ id: 'box', name: 'Box', rootPath: path, createdAt: '2026-10-04T00:00:00.000Z' }] }))

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'devutils-upgrade-')); hooks.userData = join(root, 'userData'); hooks.hardware = 'fixture-hardware'
  box = join(root, 'box'); meta = join(box, '.privatebox'); metadata = join(meta, 'vault.json')
  await fs.mkdir(hooks.userData); await fs.mkdir(meta, { recursive: true }); await fs.mkdir(join(box, 'sub', '.hidden'), { recursive: true })
  const salt = Buffer.alloc(16, 9), keys = deriveLayerKeys(input.keyA, input.keyB, salt), createdAt = '2026-10-04T00:00:00.000Z'
  config = { version: 1, mode: 'portable', kdf: 'scrypt', kdfParams: { ...SCRYPT_PARAMS }, salt: salt.toString('base64'), createdAt, auth: createKeyVerifiers(keys.keyA, keys.keyB) }
  await fs.writeFile(metadata, JSON.stringify(config)); await fs.writeFile(`${metadata}.bak`, JSON.stringify(config))
  const base = { createdAt, updatedAt: createdAt }
  Object.assign(documents, {
    'a.putl': { ...base, name: 'a.txt', type: 'text', encoding: 'utf-8', content: 'Tiếng Việt \u0000 text' },
    'sub/b.putl': { ...base, name: 'b.png', type: 'image', encoding: 'base64', mimeType: 'image/png', content: Buffer.from([0, 255, 1, 127]).toString('base64') },
    'sub/.hidden/c.PUTL': { ...base, name: 'c.md', type: 'markdown', encoding: 'utf-8', content: '# hidden' }
  })
  for (const [path, payload] of Object.entries(documents)) await fs.writeFile(join(box, path), serializeEnvelope(sealDoc(keys.keyA, keys.keyB, 'portable', payload)))
  await register(box)
})
afterEach(async () => { hooks.rename = undefined; clearAccess(); vi.restoreAllMocks(); await fs.rm(root, { recursive: true, force: true }) })

const read = async (path: string): Promise<VaultConfig> => JSON.parse(await fs.readFile(path, 'utf8')) as VaultConfig
async function snapshot(): Promise<string> {
  const names = [...Object.keys(documents), '.privatebox/vault.json', '.privatebox/vault.json.bak']
  return JSON.stringify(await Promise.all(names.map(async (name) => [name, (await fs.readFile(join(box, name))).toString('base64')])))
}
async function expectUpgraded(): Promise<void> {
  expect((await read(metadata)).version).toBe(2)
  expect(await fs.readFile(`${metadata}.bak`)).toEqual(await fs.readFile(metadata))
  expect(existsSync(join(meta, 'upgrade'))).toBe(false)
  const access = getAccess()!
  for (const [path, payload] of Object.entries(documents)) expect(openDoc(access.keyA, access.keyB, parseEnvelope(await fs.readFile(join(box, path), 'utf8')))).toEqual(payload)
}

it('leaves an older box on its format until an upgrade is requested, then re-encrypts every file', async () => {
  const before = await snapshot()
  expect((await getStatus()).vaults[0]).toMatchObject({ needsUpgrade: true, needsPassword: false })
  await accessVault(input)
  expect((await readDoc('a.putl')).content).toBe(documents['a.putl'].content)
  expect(await snapshot()).toBe(before)
  clearAccess()

  const progress: [number, number][] = []
  await upgradeVault(input, (done, total) => progress.push([done, total]))
  await expectUpgraded()
  expect(progress).toEqual([[0, 3], [1, 3], [2, 3], [3, 3]])
  expect((await getStatus()).vaults[0]).toMatchObject({ needsUpgrade: false })
  const old = deriveLayerKeys(input.keyA, input.keyB, Buffer.from(config.salt, 'base64'))
  for (const path of Object.keys(documents)) expect(() => openDoc(old.keyA, old.keyB, parseEnvelope(readFileSync(join(box, path), 'utf8')))).toThrow()

  await writeDoc('a.putl', 'edited after upgrade'); clearAccess()
  await accessVault(input)
  expect((await readDoc('a.putl')).content).toBe('edited after upgrade')
}, 30_000)

it('changes nothing for wrong keys, an unreadable document, a link or a cancelled upgrade', async () => {
  const before = await snapshot()
  await expect(upgradeVault({ ...input, keyB: 'wrong' })).rejects.toMatchObject({ name: 'INVALID_KEYS' })
  await fs.writeFile(join(box, 'sub', 'damaged.putl'), 'not encrypted')
  await expect(upgradeVault(input)).rejects.toThrow('sub/damaged.putl')
  await fs.rm(join(box, 'sub', 'damaged.putl'))
  await fs.mkdir(join(root, 'outside'))
  await fs.symlink(join(root, 'outside'), join(box, 'link'), process.platform === 'win32' ? 'junction' : 'dir')
  await expect(upgradeVault(input)).rejects.toThrow('is a link')
  await fs.rm(join(box, 'link'), { recursive: true })
  await expect(upgradeVault(input, (done) => { if (done === 2) clearAccess() })).rejects.toMatchObject({ name: 'SESSION_CHANGED' })
  await expect(upgradeVault(input, (done) => { if (done === 3) writeFileSync(join(box, 'new.putl'), 'added meanwhile') })).rejects.toThrow('changed during the upgrade')
  await fs.rm(join(box, 'new.putl'))
  expect(getAccess()).toBeNull()
  expect(await snapshot()).toBe(before)
  expect(existsSync(join(meta, 'upgrade'))).toBe(false)
}, 60_000)

it('survives a crash at every rename: before the switch nothing changes, after it the next sign-in finishes', async () => {
  // The oldest metadata has no verifier, which also keeps this many-unlock test fast.
  const { auth: _auth, ...oldest } = config
  await fs.writeFile(metadata, JSON.stringify(oldest)); await fs.writeFile(`${metadata}.bak`, JSON.stringify(oldest))
  const pristine = join(root, 'pristine'); await fs.cp(box, pristine, { recursive: true })
  let committed = 0
  for (let crashAt = 1; ; crashAt++) {
    clearAccess(); await fs.rm(box, { recursive: true }); await fs.cp(pristine, box, { recursive: true })
    const before = await snapshot()
    let count = 0, crashed = false
    hooks.rename = (from) => {
      if (!from.includes('.privatebox') && !from.endsWith('.putl') && !from.endsWith('.PUTL')) return
      if (crashed || ++count === crashAt) { crashed = true; throw Object.assign(new Error('power lost'), { code: 'EIO' }) }
    }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const result = await upgradeVault(input).then(() => 'done', (e: Error) => e.name)
    hooks.rename = undefined; clearAccess()
    if (!crashed) { expect(result).toBe('done'); break }
    if ((await read(metadata)).version === 1) {
      expect(await snapshot()).toBe(before)
      await accessVault(input)
      expect((await readDoc('sub/b.putl')).content).toBe(documents['sub/b.putl'].content)
      expect(existsSync(join(meta, 'upgrade'))).toBe(false)
    } else {
      committed++
      await accessVault(input)
      await expectUpgraded()
    }
  }
  // Two moves per document, then the journal marker.
  expect(committed).toBeGreaterThanOrEqual(7)
}, 120_000)

it('keeps every copy and refuses to open while a switched file cannot be replaced', async () => {
  hooks.rename = (from) => { if (from.endsWith('b.putl')) throw Object.assign(new Error('file is in use'), { code: 'EIO' }) }
  await expect(upgradeVault(input)).rejects.toMatchObject({ name: 'UPGRADE_PENDING' })
  await expect(accessVault(input)).rejects.toMatchObject({ name: 'UPGRADE_PENDING' })
  expect(getAccess()).toBeNull()
  hooks.rename = undefined
  await accessVault(input)
  await expectUpgraded()
}, 30_000)

it('completes the switch when the renamed metadata was lost after files moved', async () => {
  const original = await fs.readFile(metadata)
  hooks.rename = (from) => { if (from.endsWith('c.PUTL')) throw Object.assign(new Error('power lost'), { code: 'EIO' }) }
  await expect(upgradeVault(input)).rejects.toMatchObject({ name: 'UPGRADE_PENDING' })
  hooks.rename = undefined
  await fs.writeFile(metadata, original)
  await accessVault(input)
  await expectUpgraded()
}, 30_000)

it('never checks old hashes again once the box can be edited, even if leftovers remain', async () => {
  await upgradeVault(input)
  await writeDoc('a.putl', 'newer content')
  const dir = join(meta, 'upgrade')
  await fs.mkdir(dir); await fs.writeFile(join(dir, 'finished.json'), '{}'); await fs.writeFile(join(dir, '0.old'), 'leftover')
  clearAccess()
  await accessVault(input)
  expect((await readDoc('a.putl')).content).toBe('newer content')
  expect(existsSync(dir)).toBe(false)
}, 30_000)

it('refuses a tampered journal that points outside the box', async () => {
  hooks.rename = (from) => { if (from.endsWith('a.putl')) throw Object.assign(new Error('power lost'), { code: 'EIO' }) }
  await expect(upgradeVault(input)).rejects.toMatchObject({ name: 'UPGRADE_PENDING' })
  hooks.rename = undefined
  const path = join(meta, 'upgrade', 'journal.json'), victim = join(root, 'victim.putl')
  await fs.writeFile(victim, 'outside data')
  const journal = await fs.readFile(path, 'utf8')
  for (const target of ['../victim.putl', victim, '.privatebox/vault.json', 'sub/../../victim.putl']) {
    const data = JSON.parse(journal) as { files: { path: string }[] }; data.files[0].path = target
    await fs.writeFile(path, JSON.stringify(data))
    await expect(accessVault(input)).rejects.toMatchObject({ name: 'UPGRADE_PENDING' })
  }
  expect(await fs.readFile(victim, 'utf8')).toBe('outside data')
  await fs.writeFile(path, journal)
  await accessVault(input)
  await expectUpgraded()
}, 60_000)

it('creates new boxes on the strong format and recovers them from their backup', async () => {
  const path = join(root, 'new-box'); await fs.mkdir(path)
  const keys = { keyA: 'portable key a', keyB: 'portable key b' }
  await setupVault({ rootPath: path, mode: 'portable', ...keys })
  const doc = await createFileWithContent('', 'note.txt', 'text', 'strong')
  const file = join(path, '.privatebox', 'vault.json'), created = await read(file) as StrongVaultConfig
  expect(created).toMatchObject({ version: 2, kdfParams: { ...STRONG_SCRYPT_PARAMS } })
  expect(STRONG_SCRYPT_PARAMS.N).toBe(131_072)
  clearAccess()
  for (const wrong of [{ ...keys, keyA: 'portable key x' }, { ...keys, keyB: 'portable key x' }]) await expect(accessVault(wrong)).rejects.toMatchObject({ name: 'INVALID_KEYS' })
  // Changing the parameters that protect the keys must not open the box.
  await fs.writeFile(file, JSON.stringify({ ...created, mode: 'device' }))
  hooks.hardware = keys.keyA
  await expect(accessVault({ keyB: keys.keyB })).rejects.toMatchObject({ name: 'INVALID_KEYS' })

  await fs.writeFile(file, '{"version":')
  const id = (await getStatus()).activeId!
  await expect(recoverVaultMetadata({ boxId: id, ...keys, keyB: 'portable key x' })).rejects.toThrow('Wrong keys')
  await recoverVaultMetadata({ boxId: id, ...keys })
  expect((await readDoc(doc.relativePath)).content).toBe('strong')
  expect(await read(file)).toEqual(created)
}, 60_000)
