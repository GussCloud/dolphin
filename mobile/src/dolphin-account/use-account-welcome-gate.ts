import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { loadHostCatalog } from '../transport/host-store'
import { isAccountWelcomeDismissed } from './dolphin-account-session-store'
import { shouldShowAccountWelcome } from './account-rules'
import type { DolphinAccountState } from './dolphin-account-state'

/** Sends a first-time user to the account welcome; people who already paired by QR never see it. */
export function useAccountWelcomeGate(account: DolphinAccountState): void {
  const router = useRouter()
  useEffect(() => {
    if (account.status !== 'signed-out') {
      return
    }
    let cancelled = false
    void (async () => {
      const [dismissed, hosts] = await Promise.all([
        isAccountWelcomeDismissed().catch(() => true),
        loadHostCatalog().catch(() => null)
      ])
      // Why: an unreadable catalog must not push a paired user into the welcome flow.
      if (cancelled || hosts === null) {
        return
      }
      if (shouldShowAccountWelcome({ account, dismissed, pairedHostCount: hosts.length })) {
        router.replace('/account-welcome')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [account, router])
}
