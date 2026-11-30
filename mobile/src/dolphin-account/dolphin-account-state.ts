import { useSyncExternalStore } from 'react'
import {
  createDolphinAccountApi,
  DolphinAccountHttpError,
  type DolphinAccountApi,
  type DolphinAccountSession
} from './dolphin-account-api'
import {
  clearStoredAccountSession,
  readStoredAccountSession,
  setAccountWelcomeDismissed,
  writeStoredAccountSession
} from './dolphin-account-session-store'

export type DolphinAccountState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; email: string; userId: string }

// Why: refresh a little early so a request never starts with a token about to lapse.
const REFRESH_SKEW_MS = 60_000

type Storage = {
  read: () => Promise<DolphinAccountSession | null>
  write: (session: DolphinAccountSession) => Promise<void>
  clear: () => Promise<void>
}

/** The phone's Dolphin account: one session, refreshed on demand, shared by every screen. */
export class DolphinAccountStore {
  private state: DolphinAccountState = { status: 'loading' }
  private session: DolphinAccountSession | null = null
  private readonly listeners = new Set<() => void>()
  private loaded: Promise<void> | null = null
  private refreshing: Promise<DolphinAccountSession | null> | null = null

  constructor(
    readonly api: DolphinAccountApi,
    private readonly storage: Storage,
    private readonly now: () => number = Date.now
  ) {}

  getState = (): DolphinAccountState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  load(): Promise<void> {
    this.loaded ??= this.storage
      .read()
      .catch(() => null)
      .then((session) => this.adopt(session))
    return this.loaded
  }

  async signUp(input: { email: string; password: string }): Promise<void> {
    await this.adopt(await this.api.signUp(input), true)
  }

  async signIn(input: { email: string; password: string }): Promise<void> {
    await this.adopt(await this.api.signIn(input), true)
  }

  async signOut(): Promise<void> {
    const session = this.session
    await this.adopt(null, true)
    if (session) {
      // Why after clearing: the phone is signed out even if the server cannot be told.
      await this.api.logout(session).catch(() => undefined)
    }
  }

  /**
   * Runs `call` with a fresh access token, refreshing once on 401. A refresh the server refuses
   * signs the phone out; network errors pass through and leave the session alone.
   */
  async withAccessToken<T>(call: (accessToken: string) => Promise<T>): Promise<T> {
    await this.load()
    let session = this.session
    if (!session) {
      throw new DolphinAccountHttpError(401, 'signed_out')
    }
    if (session.expiresAt - this.now() < REFRESH_SKEW_MS) {
      session = await this.refresh(session)
    }
    try {
      return await call(session.accessToken)
    } catch (error) {
      if (!(error instanceof DolphinAccountHttpError) || error.status !== 401) {
        throw error
      }
      return call((await this.refresh(session)).accessToken)
    }
  }

  private async refresh(current: DolphinAccountSession): Promise<DolphinAccountSession> {
    this.refreshing ??= this.api
      .refresh(current.refreshToken)
      .then(async (next) => {
        await this.adopt(next, true)
        return next
      })
      .catch(async (error: unknown) => {
        if (
          error instanceof DolphinAccountHttpError &&
          (error.status === 401 || error.status === 400)
        ) {
          await this.adopt(null, true)
          return null
        }
        throw error
      })
      .finally(() => {
        this.refreshing = null
      })
    const next = await this.refreshing
    if (!next) {
      throw new DolphinAccountHttpError(401, 'signed_out')
    }
    return next
  }

  private async adopt(session: DolphinAccountSession | null, persist = false): Promise<void> {
    if (persist) {
      await (session ? this.storage.write(session) : this.storage.clear())
    }
    this.session = session
    this.state = session
      ? { status: 'signed-in', email: session.email, userId: session.userId }
      : { status: 'signed-out' }
    for (const listener of this.listeners) {
      listener()
    }
  }
}

export const dolphinAccount = new DolphinAccountStore(createDolphinAccountApi(), {
  read: readStoredAccountSession,
  write: writeStoredAccountSession,
  clear: clearStoredAccountSession
})

export function useDolphinAccountState(): DolphinAccountState {
  void dolphinAccount.load()
  return useSyncExternalStore(
    dolphinAccount.subscribe,
    dolphinAccount.getState,
    dolphinAccount.getState
  )
}

/** After any successful sign-in the first-open welcome should not come back. */
export async function rememberAccountChoice(): Promise<void> {
  await setAccountWelcomeDismissed(true)
}
