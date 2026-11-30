import nacl from 'tweetnacl'
import { describe, expect, it, vi } from 'vitest'

vi.mock('expo-crypto', async () => {
  const { randomBytes } = await import('node:crypto')
  return { getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)) }
})

import { encodePairingOffer } from '../../../src/shared/pairing'
import { requestAccountPairingOffer, type AccountPairingDeps } from './account-device-pairing'
import type { PairRequestState } from './dolphin-account-api'

const host = nacl.box.keyPair()
const hostPublicKeyB64 = Buffer.from(host.publicKey).toString('base64')
const device = { relayHostId: 'HOSTIDHOSTIDHOST', hostPublicKeyB64 }

function pairingUrl(publicKeyB64 = hostPublicKeyB64): string {
  return encodePairingOffer({
    v: 2,
    endpoint: 'ws://192.168.1.20:6768',
    deviceToken: 'a'.repeat(48),
    publicKeyB64,
    pairedDeviceId: 'dev-1',
    scope: 'mobile'
  })
}

function sealFor(
  phonePublicKeyB64: string,
  url: string,
  secretKey = host.secretKey
): PairRequestState {
  const nonce = nacl.randomBytes(nacl.box.nonceLength)
  const sealed = nacl.box(
    new TextEncoder().encode(url),
    nonce,
    Buffer.from(phonePublicKeyB64, 'base64'),
    secretKey
  )
  return {
    status: 'approved',
    nonceB64: Buffer.from(nonce).toString('base64'),
    sealedOfferB64: Buffer.from(sealed).toString('base64')
  }
}

function deps(answer: (phonePublicKeyB64: string) => PairRequestState[]): AccountPairingDeps & {
  created: { phoneLabel: string }[]
} {
  let phoneKey = ''
  let queue: PairRequestState[] = []
  const created: { phoneLabel: string }[] = []
  return {
    created,
    createPairRequest: async (_relayHostId, input) => {
      phoneKey = input.phonePublicKeyB64
      created.push({ phoneLabel: input.phoneLabel })
      queue = answer(phoneKey)
      return { requestId: 'apr_1', expiresAt: Date.now() + 60_000 }
    },
    readPairRequest: async () => queue.shift() ?? { status: 'pending' }
  }
}

describe('requestAccountPairingOffer', () => {
  it('opens the offer sealed by the listed desktop after the user allows it', async () => {
    const d = deps((phone) => [{ status: 'pending' }, sealFor(phone, pairingUrl())])
    const outcome = await requestAccountPairingOffer({
      device,
      phoneLabel: ' iPhone de teste ',
      signal: new AbortController().signal,
      deps: d
    })
    expect(outcome.status).toBe('paired')
    expect(outcome.status === 'paired' && outcome.offer.publicKeyB64).toBe(hostPublicKeyB64)
    expect(d.created).toEqual([{ phoneLabel: 'iPhone de teste' }])
  })

  it('rejects an answer not sealed by the listed desktop', async () => {
    const impostor = nacl.box.keyPair()
    const d = deps((phone) => [sealFor(phone, pairingUrl(), impostor.secretKey)])
    const outcome = await requestAccountPairingOffer({
      device,
      phoneLabel: 'iPhone',
      signal: new AbortController().signal,
      deps: d
    })
    expect(outcome).toEqual({ status: 'invalid-offer' })
  })

  it('rejects an offer that pins a different desktop key', async () => {
    const other = Buffer.from(nacl.box.keyPair().publicKey).toString('base64')
    const d = deps((phone) => [sealFor(phone, pairingUrl(other))])
    const outcome = await requestAccountPairingOffer({
      device,
      phoneLabel: 'iPhone',
      signal: new AbortController().signal,
      deps: d
    })
    expect(outcome).toEqual({ status: 'invalid-offer' })
  })

  it('reports a declined or expired request', async () => {
    const declined = await requestAccountPairingOffer({
      device,
      phoneLabel: 'iPhone',
      signal: new AbortController().signal,
      deps: deps(() => [{ status: 'declined' }])
    })
    expect(declined).toEqual({ status: 'declined' })
    const expired = await requestAccountPairingOffer({
      device,
      phoneLabel: 'iPhone',
      signal: new AbortController().signal,
      deps: deps(() => [{ status: 'expired' }])
    })
    expect(expired).toEqual({ status: 'expired' })
  })
})
