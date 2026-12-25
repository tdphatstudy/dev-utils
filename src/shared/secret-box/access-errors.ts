/** Electron invoke errors may prefix the service message and lose its custom name. */
export function isVaultAccessError(error: unknown): boolean {
  return error instanceof Error && (['NEEDS_ACCESS', 'SESSION_CHANGED'].includes(error.name) || /\b(?:NEEDS_ACCESS|SESSION_CHANGED)\b/.test(error.message))
}

const mentions = (error: unknown, code: string): boolean => error instanceof Error && (error.name === code || error.message.includes(code))

/** The box has never had a password: create one explicitly instead of unlocking. */
export function isPasswordNotSetError(error: unknown): boolean { return mentions(error, 'PASSWORD_NOT_SET') }

/** A create request reached a box that already has a password. */
export function isPasswordAlreadySetError(error: unknown): boolean { return mentions(error, 'PASSWORD_ALREADY_SET') }
