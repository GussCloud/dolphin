import nacl from 'tweetnacl'

/**
 * Encrypts a pairing offer to the phone that asked for it, authenticated by this desktop's E2EE key.
 * The phone opens it with the host key it read from the account, so the cloud relays it blind.
 */
export function sealPairingOfferForPhone(args: {
  pairingUrl: string
  phonePublicKeyB64: string
  hostSecretKey: Uint8Array
}): { nonceB64: string; sealedOfferB64: string } | null {
  const phoneKey = Buffer.from(args.phonePublicKeyB64, 'base64')
  if (phoneKey.length !== nacl.box.publicKeyLength) {
    return null
  }
  const nonce = nacl.randomBytes(nacl.box.nonceLength)
  const sealed = nacl.box(
    new TextEncoder().encode(args.pairingUrl),
    nonce,
    phoneKey,
    args.hostSecretKey
  )
  return {
    nonceB64: Buffer.from(nonce).toString('base64'),
    sealedOfferB64: Buffer.from(sealed).toString('base64')
  }
}
