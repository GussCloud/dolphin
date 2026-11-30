import { useFocusEffect, useRouter } from 'expo-router'
import Constants from 'expo-constants'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'
import {
  loadMobileOnboardingSteps,
  mobileOnboardingDestination
} from '../onboarding/mobile-onboarding-plan'
import { useRefreshHostClient } from '../transport/host-client-hooks'
import { startPreProfilePairing } from '../transport/pre-profile-pairing-coordinator'
import { requestAccountPairingOffer } from './account-device-pairing'
import type { AccountDevice } from './dolphin-account-api'
import { dolphinAccount } from './dolphin-account-state'

// Why poll only while empty: a desktop signing in should appear without the user doing anything.
const EMPTY_ACCOUNT_POLL_MS = 15_000
const PAIRING_TIMEOUT_MS = 25_000

export type AccountDevicesState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; devices: AccountDevice[] }
  | { status: 'error' }

/** Devices on the signed-in account, refreshed on focus and polled while the account is empty. */
export function useAccountDevices(enabled: boolean): {
  state: AccountDevicesState
  refresh: () => Promise<void>
  refreshing: boolean
} {
  const [state, setState] = useState<AccountDevicesState>({ status: 'idle' })
  const [refreshing, setRefreshing] = useState(false)
  const [focused, setFocused] = useState(false)

  const refresh = useCallback(async () => {
    if (!enabled) {
      setState({ status: 'idle' })
      return
    }
    setRefreshing(true)
    setState((current) => (current.status === 'ready' ? current : { status: 'loading' }))
    try {
      const devices = await dolphinAccount.withAccessToken((token) =>
        dolphinAccount.api.listDevices(token)
      )
      setState({ status: 'ready', devices })
    } catch {
      setState({ status: 'error' })
    } finally {
      setRefreshing(false)
    }
  }, [enabled])

  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      void refresh()
      return () => setFocused(false)
    }, [refresh])
  )

  const empty = state.status === 'ready' && state.devices.length === 0
  useEffect(() => {
    if (!enabled || !focused || !empty) {
      return
    }
    const timer = setInterval(() => void refresh(), EMPTY_ACCOUNT_POLL_MS)
    return () => clearInterval(timer)
  }, [empty, enabled, focused, refresh])

  return { state, refresh, refreshing }
}

export type AccountPairingPhase =
  | { phase: 'idle' }
  | { phase: 'waiting' }
  | { phase: 'connecting' }
  | { phase: 'failed'; reason: 'declined' | 'expired' | 'invalid-offer' | 'error'; detail?: string }

function phoneLabel(): string {
  const name = Constants.deviceName?.trim()
  return name || (Platform.OS === 'ios' ? 'iPhone' : 'Android')
}

/** Connects to an account device by asking it for the same offer a QR code would carry. */
export function useAccountDevicePairing(): {
  phases: Record<string, AccountPairingPhase>
  connect: (device: AccountDevice) => void
} {
  const router = useRouter()
  const refreshHostClient = useRefreshHostClient()
  const [phases, setPhases] = useState<Record<string, AccountPairingPhase>>({})
  const controllers = useRef(new Map<string, AbortController>())

  useEffect(
    () => () => {
      for (const controller of controllers.current.values()) {
        controller.abort()
      }
    },
    []
  )

  const connect = useCallback(
    (device: AccountDevice) => {
      if (controllers.current.has(device.relayHostId)) {
        return
      }
      const controller = new AbortController()
      controllers.current.set(device.relayHostId, controller)
      const set = (phase: AccountPairingPhase) =>
        setPhases((current) => ({ ...current, [device.relayHostId]: phase }))
      set({ phase: 'waiting' })
      void (async () => {
        try {
          const outcome = await requestAccountPairingOffer({
            device,
            phoneLabel: phoneLabel(),
            signal: controller.signal,
            deps: {
              createPairRequest: (relayHostId, input) =>
                dolphinAccount.withAccessToken((token) =>
                  dolphinAccount.api.createPairRequest(token, relayHostId, input)
                ),
              readPairRequest: (requestId, signal) =>
                dolphinAccount.withAccessToken((token) =>
                  dolphinAccount.api.readPairRequest(token, requestId, signal)
                )
            }
          })
          if (outcome.status !== 'paired') {
            set({ phase: 'failed', reason: outcome.status })
            return
          }
          set({ phase: 'connecting' })
          const attempt = startPreProfilePairing({
            offer: outcome.offer,
            timeoutMs: PAIRING_TIMEOUT_MS
          })
          try {
            const { hostId } = await attempt.result
            refreshHostClient(hostId)
            set({ phase: 'idle' })
            router.push(mobileOnboardingDestination(await loadMobileOnboardingSteps(), hostId))
          } finally {
            attempt.dispose()
          }
        } catch (error) {
          if (!controller.signal.aborted) {
            set({
              phase: 'failed',
              reason: 'error',
              detail: error instanceof Error ? error.message : String(error)
            })
          }
        } finally {
          controllers.current.delete(device.relayHostId)
        }
      })()
    },
    [refreshHostClient, router]
  )

  return { phases, connect }
}
