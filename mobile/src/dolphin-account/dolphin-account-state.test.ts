import { describe, expect, it, vi } from 'vitest'

vi.mock('./dolphin-account-session-store', () => ({
  readStoredAccountSession: vi.fn(),
  writeStoredAccountSession: vi.fn(),
  clearStoredAccountSession: vi.fn(),
  setAccountWelcomeDismissed: vi.fn()
}))

import {
  DolphinAccountHttpError,
  type DolphinAccountApi,
  type DolphinAccountSession
} from './dolphin-account-api'
import { DolphinAccountStore } from './dolphin-account-state'

const NOW = 1_800_000_000_000

function session(overrides: Partial<DolphinAccountSession> = {}): DolphinAccountSession {
  return {
    accessToken: 'at_1',
    refreshToken: 'rt_1',
    expiresAt: NOW + 3_600_000,
    userId: 'usr_1',
    email: 'voce@exemplo.com',
    ...overrides
  }
}

function setup(stored: DolphinAccountSession | null, api: Partial<DolphinAccountApi> = {}) {
  const storage = {
    value: stored,
    read: vi.fn(async () => storage.value),
    write: vi.fn(async (next: DolphinAccountSession) => {
      storage.value = next
    }),
    clear: vi.fn(async () => {
      storage.value = null
    })
  }
  const fullApi = {
    signUp: vi.fn(async () => session({ accessToken: 'at_new' })),
    signIn: vi.fn(async () => session()),
    refresh: vi.fn(async () => session({ accessToken: 'at_2', refreshToken: 'rt_2' })),
    logout: vi.fn(async () => undefined),
    listDevices: vi.fn(async () => []),
    createPairRequest: vi.fn(),
    readPairRequest: vi.fn(),
    ...api
  } satisfies DolphinAccountApi
  return { store: new DolphinAccountStore(fullApi, storage, () => NOW), storage, api: fullApi }
}

describe('DolphinAccountStore', () => {
  it('starts signed out without a stored session and signs up without any desktop', async () => {
    const { store, storage } = setup(null)
    await store.load()
    expect(store.getState()).toEqual({ status: 'signed-out' })
    await store.signUp({ email: 'voce@exemplo.com', password: 'a long enough password' })
    expect(store.getState()).toMatchObject({ status: 'signed-in', email: 'voce@exemplo.com' })
    expect(storage.value?.accessToken).toBe('at_new')
  })

  it('refreshes once on 401 and retries the call with the new token', async () => {
    const { store, api } = setup(session())
    const call = vi.fn(async (token: string) => {
      if (token === 'at_1') {
        throw new DolphinAccountHttpError(401, 'unauthorized')
      }
      return token
    })
    await expect(store.withAccessToken(call)).resolves.toBe('at_2')
    expect(api.refresh).toHaveBeenCalledTimes(1)
  })

  it('refreshes before a token that is about to expire', async () => {
    const { store, api } = setup(session({ expiresAt: NOW + 10_000 }))
    await expect(store.withAccessToken(async (token) => token)).resolves.toBe('at_2')
    expect(api.refresh).toHaveBeenCalledTimes(1)
  })

  it('signs out when the server refuses the refresh token', async () => {
    const { store, storage } = setup(session({ expiresAt: NOW }), {
      refresh: vi.fn(async () => {
        throw new DolphinAccountHttpError(401, 'invalid_grant')
      })
    })
    await expect(store.withAccessToken(async (token) => token)).rejects.toMatchObject({
      status: 401
    })
    expect(store.getState()).toEqual({ status: 'signed-out' })
    expect(storage.value).toBeNull()
  })

  it('keeps the session through a network failure during refresh', async () => {
    const { store } = setup(session({ expiresAt: NOW }), {
      refresh: vi.fn(async () => {
        throw new TypeError('Network request failed')
      })
    })
    await expect(store.withAccessToken(async (token) => token)).rejects.toThrow(
      'Network request failed'
    )
    expect(store.getState()).toMatchObject({ status: 'signed-in' })
  })

  it('signs out locally even when the server cannot be reached', async () => {
    const { store, storage } = setup(session(), {
      logout: vi.fn(async () => {
        throw new TypeError('Network request failed')
      })
    })
    await store.load()
    await store.signOut()
    expect(store.getState()).toEqual({ status: 'signed-out' })
    expect(storage.value).toBeNull()
  })
})
