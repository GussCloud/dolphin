import type { AccountPairRequestPrompt } from '../../shared/account-device-pairing'
import type {
  AccountDeviceRegistration,
  AccountPairAnswer,
  AccountPairRequest
} from './account-device-client'
import { sealPairingOfferForPhone } from './account-pair-offer-seal'

export type AccountCallResult<T> =
  | { status: 'ok'; value: T }
  | { status: 'signed-out' }
  | { status: 'missing' }
  | { status: 'failed' }

/** Cloud calls, already bound to the signed-in session of this process's profile. */
export type AccountDeviceApi = {
  register: (registration: AccountDeviceRegistration) => Promise<AccountCallResult<void>>
  waitForRequests: (
    relayHostId: string,
    signal: AbortSignal
  ) => Promise<AccountCallResult<AccountPairRequest[]>>
  answer: (
    requestId: string,
    relayHostId: string,
    answer: AccountPairAnswer
  ) => Promise<AccountCallResult<void>>
}

export type AccountDeviceIdentity = {
  relayHostId: string
  publicKeyB64: string
  secretKey: Uint8Array
}

export type AccountDeviceAgentDeps = {
  api: AccountDeviceApi
  identity: () => AccountDeviceIdentity | null
  label: () => string
  platform: string
  accountEmail: () => string | null
  /** Resolves true only when the user allowed this phone on this desktop. */
  askUser: (prompt: AccountPairRequestPrompt) => Promise<boolean>
  /** A fresh pairing offer URL for a new phone, or null when none can be made. */
  createOffer: (phoneLabel: string) => Promise<string | null>
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
  now?: () => number
}

const REREGISTER_EVERY_MS = 10 * 60_000
const RETRY_MIN_MS = 5_000
const RETRY_MAX_MS = 5 * 60_000
// Why long: a cloud without these routes answers 404, and asking it often would be noise.
const MISSING_ROUTE_RETRY_MS = 30 * 60_000

/**
 * Keeps this desktop listed on the account and turns account pair requests into the same pairing
 * offer a QR carries, sealed to the asking phone. Nothing is offered without the user's approval.
 */
export class AccountDeviceAgent {
  private readonly handled = new Set<string>()
  private controller: AbortController | null = null
  private wake: (() => void) | null = null
  private running: Promise<void> | null = null
  private readonly sleep: (ms: number, signal: AbortSignal) => Promise<void>
  private readonly now: () => number

  constructor(private readonly deps: AccountDeviceAgentDeps) {
    this.sleep = deps.sleep ?? defaultSleep
    this.now = deps.now ?? Date.now
  }

  start(): void {
    if (this.running) {
      return
    }
    this.controller = new AbortController()
    this.running = this.loop(this.controller.signal)
  }

  /** Called on sign-in so a backed-off loop retries now. */
  resume(): void {
    this.wake?.()
  }

  async stop(): Promise<void> {
    this.controller?.abort()
    this.wake?.()
    await this.running
    this.running = null
    this.controller = null
  }

  private async loop(signal: AbortSignal): Promise<void> {
    let retryMs = RETRY_MIN_MS
    while (!signal.aborted) {
      const identity = this.deps.identity()
      if (!identity) {
        await this.pause(RETRY_MAX_MS, signal)
        continue
      }
      const registered = await this.deps.api.register({
        relayHostId: identity.relayHostId,
        hostPublicKeyB64: identity.publicKeyB64,
        label: this.deps.label().slice(0, 80) || 'Dolphin',
        platform: this.deps.platform
      })
      if (registered.status !== 'ok') {
        await this.pause(this.retryFor(registered.status, retryMs), signal)
        retryMs = Math.min(retryMs * 2, RETRY_MAX_MS)
        continue
      }
      retryMs = RETRY_MIN_MS
      const outcome = await this.pollUntilStale(identity, signal)
      if (outcome !== 'reregister' && !signal.aborted) {
        await this.pause(this.retryFor(outcome, retryMs), signal)
        retryMs = Math.min(retryMs * 2, RETRY_MAX_MS)
      }
    }
  }

  private async pollUntilStale(
    identity: AccountDeviceIdentity,
    signal: AbortSignal
  ): Promise<'reregister' | 'signed-out' | 'missing' | 'failed'> {
    const registeredAt = this.now()
    while (!signal.aborted) {
      if (this.now() - registeredAt > REREGISTER_EVERY_MS) {
        return 'reregister'
      }
      const result = await this.deps.api.waitForRequests(identity.relayHostId, signal)
      if (result.status !== 'ok') {
        // Why re-register on missing: the account may have dropped this device (signed out elsewhere).
        return result.status === 'missing' ? 'reregister' : result.status
      }
      for (const request of result.value) {
        if (!this.handled.has(request.requestId)) {
          this.handled.add(request.requestId)
          void this.handle(identity, request)
        }
      }
    }
    return 'failed'
  }

  private async handle(
    identity: AccountDeviceIdentity,
    request: AccountPairRequest
  ): Promise<void> {
    const approved = await this.deps.askUser({
      requestId: request.requestId,
      phoneLabel: request.phoneLabel,
      accountEmail: this.deps.accountEmail(),
      expiresAt: request.expiresAt
    })
    const answer = approved ? await this.approve(identity, request) : null
    await this.deps.api.answer(
      request.requestId,
      identity.relayHostId,
      answer ?? { decision: 'decline' }
    )
  }

  private async approve(
    identity: AccountDeviceIdentity,
    request: AccountPairRequest
  ): Promise<AccountPairAnswer | null> {
    const pairingUrl = await this.deps.createOffer(request.phoneLabel).catch(() => null)
    if (!pairingUrl) {
      return null
    }
    const sealed = sealPairingOfferForPhone({
      pairingUrl,
      phonePublicKeyB64: request.phonePublicKeyB64,
      hostSecretKey: identity.secretKey
    })
    return sealed ? { decision: 'approve', ...sealed } : null
  }

  private retryFor(status: 'signed-out' | 'missing' | 'failed', retryMs: number): number {
    if (status === 'missing') {
      return MISSING_ROUTE_RETRY_MS
    }
    // Why: signed out waits for resume() on sign-in; the timer is only a safety net.
    return status === 'signed-out' ? RETRY_MAX_MS : retryMs
  }

  private async pause(ms: number, signal: AbortSignal): Promise<void> {
    const woken = new AbortController()
    this.wake = () => woken.abort()
    try {
      await this.sleep(ms, AbortSignal.any([signal, woken.signal]))
    } finally {
      this.wake = null
    }
  }
}

function defaultSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true }
    )
  })
}
