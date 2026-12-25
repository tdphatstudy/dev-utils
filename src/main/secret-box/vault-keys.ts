import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto'
import { AES_256_KEY_BYTES, AES_GCM_IV_BYTES, AES_GCM_TAG_BYTES, KDF_DOMAIN_STRETCH_A, KDF_DOMAIN_STRETCH_B, KDF_DOMAIN_WRAP, STRONG_SCRYPT_MAXMEM, VAULT_CONFIG_VERSION } from '@shared/core/constants'
import { STRONG_SCRYPT_PARAMS } from '@shared/secret-box/constants'
import type { StrongVaultConfig, VaultConfig, VaultMode } from '@shared/secret-box/types'
import { deriveLayerKeysAsync, deriveScrypt, verifyKeyVerifiersAsync } from './async-kdf'
import { generateSalt, normalizeKeyPart } from './crypto'

export interface LayerKeys { keyA: Buffer; keyB: Buffer }
export interface OpenedKeys extends LayerKeys {
  /** The key A text that matched; needed only to re-wrap keys during an upgrade. */
  matchedKeyA: string
}

const stretch = (secret: string, domain: string, salt: Buffer): Promise<Buffer> =>
  deriveScrypt(Buffer.from(`${normalizeKeyPart(secret)}\0${domain}`, 'utf8'), salt, STRONG_SCRYPT_PARAMS.keyLen, { ...STRONG_SCRYPT_PARAMS, maxmem: STRONG_SCRYPT_MAXMEM })

/** Both stretched secrets feed one key, so neither can be tested without the other. */
function wrappingKey(stretchedA: Buffer, stretchedB: Buffer, salt: Buffer): Buffer {
  const material = Buffer.concat([stretchedA, stretchedB])
  try { return Buffer.from(hkdfSync('sha256', material, salt, KDF_DOMAIN_WRAP, AES_256_KEY_BYTES)) }
  finally { material.fill(0) }
}

/** Bind the wrapped keys to the parameters that open them. */
function associatedData(config: Pick<StrongVaultConfig, 'version' | 'mode' | 'kdfParams' | 'salt'>): Buffer {
  const { N, r, p, keyLen } = config.kdfParams
  return Buffer.from(JSON.stringify([config.version, config.mode, N, r, p, keyLen, config.salt]), 'utf8')
}

/** Metadata for a new box. Without `auth` it has no password and no usable keys yet. */
export function strongConfig(mode: VaultMode, salt = generateSalt().toString('base64'), createdAt = new Date().toISOString()): StrongVaultConfig {
  return { version: VAULT_CONFIG_VERSION, mode, kdf: 'scrypt', kdfParams: { ...STRONG_SCRYPT_PARAMS }, salt, createdAt }
}

/** Create random document keys and wrap them with the secrets. The caller owns the returned buffers. */
export async function sealNewKeys(base: StrongVaultConfig, keyA: string, keyB: string): Promise<{ config: StrongVaultConfig; keys: LayerKeys }> {
  const salt = Buffer.from(base.salt, 'base64')
  const secrets: Buffer[] = []
  try {
    secrets.push(await stretch(keyA, KDF_DOMAIN_STRETCH_A, salt))
    secrets.push(await stretch(keyB, KDF_DOMAIN_STRETCH_B, salt))
    const wrap = wrappingKey(secrets[0], secrets[1], salt), documentKeys = randomBytes(2 * AES_256_KEY_BYTES)
    secrets.push(wrap, documentKeys)
    const iv = randomBytes(AES_GCM_IV_BYTES), cipher = createCipheriv('aes-256-gcm', wrap, iv)
    cipher.setAAD(associatedData(base))
    const ct = Buffer.concat([cipher.update(documentKeys), cipher.final(), cipher.getAuthTag()])
    return {
      config: { ...base, auth: { wrap: 'aes-256-gcm', iv: iv.toString('base64'), ct: ct.toString('base64') } },
      keys: { keyA: Buffer.from(documentKeys.subarray(0, AES_256_KEY_BYTES)), keyB: Buffer.from(documentKeys.subarray(AES_256_KEY_BYTES)) }
    }
  } finally { for (const secret of secrets) secret.fill(0) }
}

function unwrap(config: StrongVaultConfig, wrap: Buffer): LayerKeys | null {
  const sealed = Buffer.from(config.auth!.ct, 'base64'), end = sealed.length - AES_GCM_TAG_BYTES
  const decipher = createDecipheriv('aes-256-gcm', wrap, Buffer.from(config.auth!.iv, 'base64'), { authTagLength: AES_GCM_TAG_BYTES })
  decipher.setAAD(associatedData(config)); decipher.setAuthTag(sealed.subarray(end))
  const plain = decipher.update(sealed.subarray(0, end))
  try { decipher.final() }
  catch { plain.fill(0); return null }
  const keys = { keyA: Buffer.from(plain.subarray(0, AES_256_KEY_BYTES)), keyB: Buffer.from(plain.subarray(AES_256_KEY_BYTES)) }
  plain.fill(0)
  return keys
}

/**
 * Open an existing box with the first matching key A. Returns null when nothing matches.
 * `prove` is asked only for version 1 metadata that has no stored verifier.
 */
export async function openKeys(config: VaultConfig, candidates: string[], keyB: string, prove: (keys: LayerKeys) => Promise<boolean>, check: () => void): Promise<OpenedKeys | null> {
  const salt = Buffer.from(config.salt, 'base64')
  if (config.version === 1) {
    for (const matchedKeyA of candidates) {
      const keys = await deriveLayerKeysAsync(matchedKeyA, keyB, salt)
      let accepted = false
      try {
        check()
        accepted = config.auth ? await verifyKeyVerifiersAsync(keys.keyA, keys.keyB, config.auth) : await prove(keys)
        check()
        if (accepted) return { ...keys, matchedKeyA }
      } catch (e) { accepted = false; throw e }
      finally { if (!accepted) { keys.keyA.fill(0); keys.keyB.fill(0) } }
    }
    return null
  }
  if (!config.auth) return null
  const stretchedB = await stretch(keyB, KDF_DOMAIN_STRETCH_B, salt)
  try {
    for (const matchedKeyA of candidates) {
      check()
      const stretchedA = await stretch(matchedKeyA, KDF_DOMAIN_STRETCH_A, salt)
      const wrap = wrappingKey(stretchedA, stretchedB, salt)
      stretchedA.fill(0)
      const keys = unwrap(config, wrap)
      wrap.fill(0)
      if (!keys) continue
      try { check() } catch (e) { keys.keyA.fill(0); keys.keyB.fill(0); throw e }
      return { ...keys, matchedKeyA }
    }
    return null
  } finally { stretchedB.fill(0) }
}
