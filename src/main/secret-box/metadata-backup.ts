import { join } from 'path'
import { VAULT_CONFIG, VAULT_DIR } from '@shared/secret-box/constants'
import type { VaultConfig } from '@shared/secret-box/types'
import { atomicWriteFile } from './atomic-write'
import { parseMetadataBytes, readMetadataBytes } from './metadata'

/**
 * Copy the exact bytes of vault.json to vault.json.bak once `verified` is known good.
 * An existing backup is replaced only when it is this box's older copy without key
 * verifiers. Anything else may be recovery material and is left untouched.
 */
export async function ensureMetadataBackup(root: string, verified: VaultConfig, check: () => void = () => {}): Promise<void> {
  const path = join(root, VAULT_DIR, VAULT_CONFIG), backupPath = `${path}.bak`
  const bytes = await readMetadataBytes(root); check()
  if (!bytes) return
  const current = parseMetadataBytes(bytes, path)
  if (current.salt !== verified.salt || current.mode !== verified.mode || JSON.stringify(current.auth) !== JSON.stringify(verified.auth)) return
  const existing = await readMetadataBytes(root, true); check()
  if (existing) {
    if (existing.equals(bytes)) return
    const backup = parseMetadataBytes(existing, backupPath)
    if (backup.auth || !current.auth || backup.salt !== current.salt || backup.mode !== current.mode) return
  }
  await atomicWriteFile(backupPath, bytes, 'utf8', 0o600, check)
}
