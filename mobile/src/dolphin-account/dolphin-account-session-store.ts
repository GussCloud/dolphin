import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import { z } from 'zod'
import {
  deletePairingKeychainItem,
  readPairingKeychainItem,
  writePairingKeychainItem
} from '../transport/pairing-keychain'
import type { DolphinAccountSession } from './dolphin-account-api'

// Why: SecureStore keys must match [A-Za-z0-9._-], so dots, not colons.
const SESSION_KEY = 'dolphin.account-session'
const WEB_SESSION_KEY = 'dolphin:web-account-session'
const WELCOME_DISMISSED_KEY = 'dolphin:account-welcome-dismissed'

const StoredSession = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number(),
  userId: z.string(),
  email: z.string()
})

export async function readStoredAccountSession(): Promise<DolphinAccountSession | null> {
  const raw =
    Platform.OS === 'web'
      ? await AsyncStorage.getItem(WEB_SESSION_KEY)
      : await readPairingKeychainItem(SESSION_KEY)
  if (!raw) {
    return null
  }
  try {
    const parsed = StoredSession.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export async function writeStoredAccountSession(session: DolphinAccountSession): Promise<void> {
  const raw = JSON.stringify(session)
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(WEB_SESSION_KEY, raw)
    return
  }
  await writePairingKeychainItem(SESSION_KEY, raw)
}

export async function clearStoredAccountSession(): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(WEB_SESSION_KEY)
    return
  }
  await deletePairingKeychainItem(SESSION_KEY)
}

/** Set when the user chose QR pairing without an account, so first open does not ask again. */
export async function isAccountWelcomeDismissed(): Promise<boolean> {
  return (await AsyncStorage.getItem(WELCOME_DISMISSED_KEY)) === '1'
}

export async function setAccountWelcomeDismissed(dismissed: boolean): Promise<void> {
  if (dismissed) {
    await AsyncStorage.setItem(WELCOME_DISMISSED_KEY, '1')
  } else {
    await AsyncStorage.removeItem(WELCOME_DISMISSED_KEY)
  }
}
