import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

import { createAccountPairingOffer } from './main-process-account-devices'

type OfferArgs = { connectionMode?: string; name?: string; rotate?: boolean }

describe('createAccountPairingOffer', () => {
  it('prefers a Relay offer and always rotates the pending device', async () => {
    const createMobilePairingOffer = vi.fn(async (_args: OfferArgs) => ({
      available: true as const,
      pairingUrl: 'dolphin://pair?code=relay',
      endpoint: 'ws://10.0.0.2:6768',
      deviceId: 'dev',
      webClientUrl: null,
      connectionMode: 'automatic' as const
    }))
    await expect(createAccountPairingOffer({ createMobilePairingOffer }, 'Pixel')).resolves.toBe(
      'dolphin://pair?code=relay'
    )
    expect(createMobilePairingOffer).toHaveBeenCalledTimes(1)
    expect(createMobilePairingOffer.mock.calls[0]![0]).toEqual({
      connectionMode: 'automatic',
      name: 'Pixel',
      rotate: true
    })
  })

  it('falls back to a LAN-only offer when Relay cannot mint one', async () => {
    const createMobilePairingOffer = vi.fn(async (args: OfferArgs) =>
      args.connectionMode === 'automatic'
        ? { available: false as const, reason: 'relay_mint_failed' as const, guidance: '' }
        : {
            available: true as const,
            pairingUrl: 'dolphin://pair?code=lan',
            endpoint: 'ws://10.0.0.2:6768',
            deviceId: 'dev',
            webClientUrl: null,
            connectionMode: 'local-only' as const
          }
    )
    await expect(createAccountPairingOffer({ createMobilePairingOffer }, 'Pixel')).resolves.toBe(
      'dolphin://pair?code=lan'
    )
    expect(createMobilePairingOffer.mock.calls[1]![0]).toMatchObject({
      connectionMode: 'local-only',
      rotate: true
    })
  })

  it('returns null when no offer can be made at all', async () => {
    const createMobilePairingOffer = vi.fn(async () => ({
      available: false as const,
      reason: 'network_exposure_failed' as const,
      guidance: ''
    }))
    await expect(
      createAccountPairingOffer({ createMobilePairingOffer }, 'Pixel')
    ).resolves.toBeNull()
  })
})
