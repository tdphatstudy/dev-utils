import { createHash } from 'crypto'
import { existsSync, realpathSync } from 'fs'
import { lstat, mkdir, open, readdir, rename, rmdir, statfs, unlink } from 'fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'path'
import { PUTL_EXT, VAULT_CONFIG, VAULT_DIR } from '@shared/secret-box/constants'
import { MAX_ENVELOPE_BYTES } from '@shared/secret-box/limits'
import type { DocPayload, StrongVaultConfig, VaultMode } from '@shared/secret-box/types'
import { readBoundedFile } from '../bounded-read'
import { atomicWriteFile } from './atomic-write'
import { authError, openDoc, parseEnvelope, sealDoc, serializeEnvelope } from './crypto'
import { parseMetadataBytes, readMetadataBytes } from './metadata'
import type { LayerKeys } from './vault-keys'

/*
 * Re-encrypts a version 1 box with version 2 keys. Everything happens in
 * `.privatebox/upgrade` until the new vault.json is renamed into place; that rename is
 * the only commit point. Before it, the box is untouched and leftovers are discarded.
 * After it, the journal lets any later sign-in finish the swap without keys. Original
 * files are deleted only after every new file has been hashed at its final path.
 */
const JOURNAL = 'journal.json', FINISHED = 'finished.json', NEXT_CONFIG = 'vault.json.new'
const MAX_ENTRIES = 50_000, MAX_DEPTH = 64, MAX_JOURNAL_BYTES = 64 * 1024 * 1024, SPACE_MARGIN = 64 * 1024 * 1024

interface Snapshot { path: string; size: number; ino: number; dev: number; mtimeMs: number }
interface Journal { version: 1; previous: string; next: string; config: string; files: { path: string; hash: string }[] }
export type UpgradeProgress = (done: number, total: number) => void

const sha256 = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex')
const upgradeDir = (root: string): string => join(root, VAULT_DIR, 'upgrade')
const missing = (e: unknown): boolean => (e as NodeJS.ErrnoException).code === 'ENOENT'
const reason = (e: unknown): string => e instanceof Error ? e.message : 'unknown error'

async function scan(root: string, check: () => void): Promise<Snapshot[]> {
  const files: Snapshot[] = []
  let seen = 0
  async function walk(path: string, depth: number): Promise<void> {
    if (depth > MAX_DEPTH) throw new Error(`The box has more than ${MAX_DEPTH} folder levels. It was not changed.`)
    for (const entry of await readdir(path, { withFileTypes: true })) {
      check()
      if (++seen > MAX_ENTRIES) throw new Error(`The box has more than ${MAX_ENTRIES} entries. It was not changed.`)
      if (entry.name.toLowerCase() === VAULT_DIR.toLowerCase()) continue
      const full = join(path, entry.name), name = relative(root, full)
      if (entry.isSymbolicLink()) throw new Error(`“${name}” is a link, so the box cannot be upgraded safely. It was not changed.`)
      if (entry.isDirectory()) { await walk(full, depth + 1); continue }
      if (!entry.name.toLowerCase().endsWith(PUTL_EXT)) continue
      const stat = await lstat(full)
      if (!stat.isFile() || stat.size > MAX_ENVELOPE_BYTES) throw new Error(`“${name}” is not a regular encrypted file up to 96 MiB. The box was not changed.`)
      files.push({ path: name.split(sep).join('/'), size: stat.size, ino: stat.ino, dev: stat.dev, mtimeMs: stat.mtimeMs })
    }
  }
  await walk(root, 0)
  return files.sort((a, b) => a.path < b.path ? -1 : 1)
}

async function writeSynced(path: string, bytes: Buffer): Promise<void> {
  const file = await open(path, 'wx', 0o600)
  try { await file.writeFile(bytes); await file.sync() }
  finally { await file.close() }
}

/** Virus scanners and sync clients briefly hold files open on Windows. */
async function renameFile(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try { await rename(from, to); return }
    catch (e) {
      if (attempt >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e
      await new Promise((done) => setTimeout(done, 50 * 2 ** attempt))
    }
  }
}

/** Persist renames where the OS supports it (Windows cannot open directories). */
async function syncDirectory(path: string): Promise<void> {
  try { const dir = await open(path, 'r'); try { await dir.sync() } finally { await dir.close() } }
  catch { /* Best effort; the journal handles a lost rename. */ }
}

function decrypt(keys: LayerKeys, bytes: Buffer): DocPayload {
  return openDoc(keys.keyA, keys.keyB, parseEnvelope(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
}

/** Remove only files this module creates, keeping the marker until the copies are gone. */
async function cleanUp(dir: string): Promise<void> {
  const names = await readdir(dir)
  for (const name of names) if (/^\d+\.(?:new|old)$/.test(name) || name === NEXT_CONFIG) await unlink(join(dir, name))
  for (const name of [JOURNAL, FINISHED]) if (names.includes(name)) await unlink(join(dir, name))
  await rmdir(dir)
}

export async function upgradeDocuments(options: {
  root: string; mode: VaultMode; config: StrongVaultConfig; previous: Buffer
  oldKeys: LayerKeys; newKeys: LayerKeys; check: () => void; progress: UpgradeProgress
}): Promise<void> {
  const { root, mode, config, previous, oldKeys, newKeys, check, progress } = options
  const dir = upgradeDir(root), target = join(root, VAULT_DIR, VAULT_CONFIG)
  const files = await scan(root, check)
  const device = (await lstat(join(root, VAULT_DIR))).dev
  const foreign = files.find((file) => file.dev !== device)
  if (foreign) throw new Error(`“${foreign.path}” is on a different disk from the box metadata. The box was not changed.`)
  const needed = files.reduce((total, file) => total + file.size, SPACE_MARGIN), disk = await statfs(root)
  if (disk.bavail * disk.bsize < needed) throw new Error(`The upgrade needs ${Math.ceil(needed / 1024 / 1024)} MiB of free disk space. The box was not changed.`)
  check()

  await mkdir(dir, { mode: 0o700 })
  try {
    const journal: Journal = { version: 1, previous: sha256(previous), next: '', config: '', files: [] }
    progress(0, files.length)
    for (const [index, file] of files.entries()) {
      let payload: DocPayload
      try { payload = decrypt(oldKeys, await readBoundedFile(join(root, file.path), MAX_ENVELOPE_BYTES, check)) }
      catch (e) { check(); throw new Error(`“${file.path}” could not be read (${reason(e)}). Move or restore that file, then try again. The box was not changed.`) }
      const sealed = Buffer.from(serializeEnvelope(sealDoc(newKeys.keyA, newKeys.keyB, mode, payload)), 'utf8')
      const staged = join(dir, `${index}.new`)
      await writeSynced(staged, sealed)
      const stored = await readBoundedFile(staged, MAX_ENVELOPE_BYTES, check)
      if (!stored.equals(sealed) || JSON.stringify(decrypt(newKeys, stored)) !== JSON.stringify(payload)) throw new Error(`The new copy of “${file.path}” failed verification. The box was not changed.`)
      journal.files.push({ path: file.path, hash: sha256(stored) })
      progress(index + 1, files.length)
      await new Promise<void>((done) => setImmediate(done)); check()
    }
    const again = await scan(root, check)
    if (JSON.stringify(again) !== JSON.stringify(files)) throw new Error('Files in the box changed during the upgrade. The box was not changed; close other programs using it and try again.')

    const next = Buffer.from(JSON.stringify(config, null, 2), 'utf8')
    journal.next = sha256(next); journal.config = next.toString('base64')
    await writeSynced(join(dir, NEXT_CONFIG), next)
    await writeSynced(join(dir, JOURNAL), Buffer.from(JSON.stringify(journal), 'utf8'))
    await syncDirectory(dir)
    if (!(await readMetadataBytes(root))?.equals(previous)) throw new Error('vault.json changed during the upgrade. The box was not changed.')
    check()
    await renameFile(join(dir, NEXT_CONFIG), target)
  } catch (e) {
    await cleanUp(dir).catch(() => undefined) // The next sign-in discards anything left behind.
    throw e
  }
  await syncDirectory(join(root, VAULT_DIR))
  await finishPendingUpgrade(root)
}

async function readJournal(dir: string): Promise<Journal | null> {
  let bytes: Buffer
  try { bytes = await readBoundedFile(join(dir, JOURNAL), MAX_JOURNAL_BYTES) }
  catch (e) { if (missing(e)) return null; throw e }
  let data: Journal
  try { data = JSON.parse(bytes.toString('utf8')) as Journal }
  catch { return null } // Written and synced before the commit, so a torn journal was never used.
  const valid = data?.version === 1 && typeof data.previous === 'string' && typeof data.next === 'string' && typeof data.config === 'string' &&
    Array.isArray(data.files) && data.files.every((file) => typeof file?.path === 'string' && typeof file.hash === 'string') &&
    sha256(Buffer.from(data.config, 'base64')) === data.next
  if (!valid) throw new Error('its journal is not valid')
  return data
}

/** The journal sits in a folder other programs can edit; never follow it outside the box. */
function documentPath(root: string, path: string): string {
  const full = resolve(root, path), parts = path.split('/')
  const parent = relative(realpathSync(root), realpathSync(dirname(full)))
  if (isAbsolute(path) || !path.toLowerCase().endsWith(PUTL_EXT) || parts.some((part) => !part || part === '.' || part === '..' || part.toLowerCase() === VAULT_DIR.toLowerCase() || /[\\:\x00-\x1f]/.test(part) && process.platform === 'win32') ||
      isAbsolute(parent) || parent === '..' || parent.startsWith(`..${sep}`)) throw new Error('its journal names a file outside the box')
  return full
}

/**
 * Finish a committed upgrade or discard one that never committed. Needs no keys and is
 * safe to repeat. Throws UPGRADE_PENDING, keeping every copy, when it cannot finish.
 */
export async function finishPendingUpgrade(root: string): Promise<void> {
  const dir = upgradeDir(root)
  try {
    const stat = await lstat(dir)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('its folder is not a real directory')
    const names = await readdir(dir)
    if (names.includes(FINISHED)) { await cleanUp(dir).catch(() => undefined); return }
    const journal = await readJournal(dir), moved = names.some((name) => name.endsWith('.old'))
    const current = await readMetadataBytes(root), hash = current && sha256(current)
    if (!moved && (!journal || hash === journal.previous)) { await cleanUp(dir).catch(() => undefined); return }
    if (!journal) throw new Error('its journal is missing')
    if (hash !== journal.next) {
      // Nothing was swapped yet: the original files still match the older metadata backup.
      if (!moved) return
      // A lost or reverted rename after files were already swapped: only the new metadata fits.
      if (hash !== null && hash !== journal.previous) throw new Error('vault.json was changed by something else')
      await atomicWriteFile(join(root, VAULT_DIR, VAULT_CONFIG), Buffer.from(journal.config, 'base64'))
    }

    for (const [index, file] of journal.files.entries()) {
      const staged = join(dir, `${index}.new`), kept = join(dir, `${index}.old`), target = documentPath(root, file.path)
      if (!existsSync(staged)) continue
      if (existsSync(target)) {
        if (existsSync(kept)) throw new Error(`“${file.path}” exists twice`)
        await renameFile(target, kept)
      }
      await renameFile(staged, target)
    }
    for (const file of journal.files) {
      if (sha256(await readBoundedFile(documentPath(root, file.path), MAX_ENVELOPE_BYTES)) !== file.hash) throw new Error(`“${file.path}” does not match its verified copy`)
    }
    await replaceBackup(root, Buffer.from(journal.config, 'base64'))
    // From here the box may be edited, so the hashes above must never be checked again.
    await renameFile(join(dir, JOURNAL), join(dir, FINISHED))
    await cleanUp(dir).catch(() => undefined)
  } catch (e) {
    if (missing(e) && !existsSync(dir)) return
    throw authError('UPGRADE_PENDING', `UPGRADE_PENDING: The box upgrade could not finish: ${reason(e)}. All copies were kept in “${dir}”. Close other programs using the box and sign in again.`)
  }
}

/** The old backup describes keys that no longer open anything. Unrelated backups stay. */
async function replaceBackup(root: string, next: Buffer): Promise<void> {
  const path = join(root, VAULT_DIR, `${VAULT_CONFIG}.bak`)
  try {
    const existing = await readMetadataBytes(root, true)
    if (existing && parseMetadataBytes(existing, path).salt !== parseMetadataBytes(next, path).salt) return
    await atomicWriteFile(path, next, 'utf8', 0o600)
  } catch (e) { console.warn('[DevFusion] Could not refresh vault.json.bak:', reason(e)) }
}
