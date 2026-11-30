import { DolphinAccountHttpError, type AccountDevice } from './dolphin-account-api'
import type { DolphinAccountState } from './dolphin-account-state'

/** Only a first open with no account, no paired desktop and no earlier choice asks. */
export function shouldShowAccountWelcome(args: {
  account: DolphinAccountState
  dismissed: boolean
  pairedHostCount: number
}): boolean {
  return args.account.status === 'signed-out' && !args.dismissed && args.pairedHostCount === 0
}

/** A device already paired (same pinned desktop key) shows as a host card instead. */
export function unpairedAccountDevices(
  devices: AccountDevice[],
  pairedPublicKeys: readonly string[]
): AccountDevice[] {
  const paired = new Set(pairedPublicKeys)
  return devices.filter((device) => !paired.has(device.hostPublicKeyB64))
}

export type AccountErrorKey =
  | 'errorEmailTaken'
  | 'errorInvalidCredentials'
  | 'errorRateLimited'
  | 'errorInvalidInput'
  | 'errorNetwork'

export function accountErrorKey(error: unknown): AccountErrorKey {
  if (!(error instanceof DolphinAccountHttpError)) {
    return 'errorNetwork'
  }
  switch (error.status) {
    case 409:
      return 'errorEmailTaken'
    case 401:
      return 'errorInvalidCredentials'
    case 429:
      return 'errorRateLimited'
    case 400:
      return 'errorInvalidInput'
    default:
      return 'errorNetwork'
  }
}
