import { messageKey } from '../i18n/message-key'

/** Applies only when a password or key is created; existing boxes keep opening with shorter ones. */
export const MIN_BOX_PASSWORD_LENGTH = 8

export const PASSWORD_TOO_SHORT = messageKey('Password must be at least 8 characters')
export const PASSWORD_MISMATCH = messageKey('Password confirmation does not match')
export const KEY_TOO_SHORT = messageKey('Each key must be at least 8 characters')
export const KEY_MISMATCH = messageKey('Key confirmation does not match')

/** Trimming only rejects blank input; the password itself is used exactly as typed. */
export function isLongEnough(secret: string): boolean {
  return secret.length >= MIN_BOX_PASSWORD_LENGTH && !!secret.trim()
}

export function newPasswordProblem(password: string, confirmation: string): string | null {
  if (!isLongEnough(password)) return PASSWORD_TOO_SHORT
  return password === confirmation ? null : PASSWORD_MISMATCH
}

export function newKeyProblem(key: string, confirmation: string): string | null {
  if (!isLongEnough(key)) return KEY_TOO_SHORT
  return key === confirmation ? null : KEY_MISMATCH
}
