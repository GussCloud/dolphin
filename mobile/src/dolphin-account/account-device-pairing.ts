import nacl from 'tweetnacl'
import { generateKeyPair } from '../transport/e2ee'
import { decodePairingUrl } from '../transport/pairing'
import type { PairingOffer } from '../transport/types'
import type { AccountDevice, PairRequestState } from './dolphin-account-api'

export type AccountPairingOutcome =
  | { status: 'paired'; offer: PairingOffer }
  | { status: 'declined' }
  | { status: 'expired' }
  | { status: 'invalid-offer' }

export type AccountPairingDeps = {
  createPairRequest: (
    relayHostId: string,
    input: { phonePublicKeyB64: string; phoneLabel: string }
  ) => Promise<{ requestId: string; expiresAt: number }>
  readPairRequest: (requestId: string, signal: AbortSignal) => Promise<PairRequestState>
  keyPair?: () => { publicKey: Uint8Array; secretKey: Uint8Array }
  now?: () => number
}

/**
 * Asks a desktop on the account for a pairing offer and opens the sealed answer. The offer then goes
 * through the same pairing path as a scanned QR code, so nothing downstream knows how it arrived.
 */
export async function requestAccountPairingOffer(args: {
  device: Pick<AccountDevice, 'relayHostId' | 'hostPublicKeyB64'>
  phoneLabel: string
  signal: AbortSignal
  deps: AccountPairingDeps
}): Promise<AccountPairingOutcome> {
  const now = args.deps.now ?? Date.now
  const keys = (args.deps.keyPair ?? generateKeyPair)()
  const created = await args.deps.createPairRequest(args.device.relayHostId, {
    phonePublicKeyB64: toBase64(keys.publicKey),
    phoneLabel: args.phoneLabel.trim().slice(0, 80) || 'Phone'
  })
  while (!args.signal.aborted) {
    const state = await args.deps.readPairRequest(created.requestId, args.signal)
    if (state.status === 'approved') {
      return openOffer(state, args.device.hostPublicKeyB64, keys.secretKey)
    }
    if (state.status === 'declined') {
      return { status: 'declined' }
    }
    // Why: a 'delivered' read means an earlier response was lost; the phone must ask again.
    if (state.status !== 'pending' || now() > created.expiresAt) {
      return { status: 'expired' }
    }
  }
  return { status: 'expired' }
}

function openOffer(
  state: Extract<PairRequestState, { status: 'approved' }>,
  hostPublicKeyB64: string,
  phoneSecretKey: Uint8Array
): AccountPairingOutcome {
  // Why the account's host key: only the desktop holding it could have sealed this box.
  const opened = nacl.box.open(
    fromBase64(state.sealedOfferB64),
    fromBase64(state.nonceB64),
    fromBase64(hostPublicKeyB64),
    phoneSecretKey
  )
  if (!opened) {
    return { status: 'invalid-offer' }
  }
  const offer = decodePairingUrl(new TextDecoder().decode(opened))
  // Why compare keys: the offer must pin the same desktop the account listed.
  if (!offer || offer.publicKeyB64 !== hostPublicKeyB64) {
    return { status: 'invalid-offer' }
  }
  return { status: 'paired', offer }
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}
