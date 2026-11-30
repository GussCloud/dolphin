import { describe, expect, it } from 'vitest'
import { accountErrorKey, shouldShowAccountWelcome, unpairedAccountDevices } from './account-rules'
import { DolphinAccountHttpError, type AccountDevice } from './dolphin-account-api'

function device(hostPublicKeyB64: string): AccountDevice {
  return {
    relayHostId: hostPublicKeyB64.slice(0, 16),
    hostPublicKeyB64,
    label: 'Mac',
    platform: 'darwin',
    lastSeenAt: 0,
    online: true
  }
}

describe('shouldShowAccountWelcome', () => {
  it('asks only on a first open with nothing set up', () => {
    expect(
      shouldShowAccountWelcome({
        account: { status: 'signed-out' },
        dismissed: false,
        pairedHostCount: 0
      })
    ).toBe(true)
  })

  it('never interrupts people who already paired by QR, chose QR, or are signed in', () => {
    expect(
      shouldShowAccountWelcome({
        account: { status: 'signed-out' },
        dismissed: false,
        pairedHostCount: 1
      })
    ).toBe(false)
    expect(
      shouldShowAccountWelcome({
        account: { status: 'signed-out' },
        dismissed: true,
        pairedHostCount: 0
      })
    ).toBe(false)
    expect(
      shouldShowAccountWelcome({
        account: { status: 'signed-in', email: 'a@b.c', userId: 'u' },
        dismissed: false,
        pairedHostCount: 0
      })
    ).toBe(false)
    expect(
      shouldShowAccountWelcome({
        account: { status: 'loading' },
        dismissed: false,
        pairedHostCount: 0
      })
    ).toBe(false)
  })
})

describe('unpairedAccountDevices', () => {
  it('hides desktops this phone already paired with, matched by their pinned key', () => {
    const paired = device('A'.repeat(43) + '=')
    const fresh = device('B'.repeat(43) + '=')
    expect(unpairedAccountDevices([paired, fresh], [paired.hostPublicKeyB64])).toEqual([fresh])
  })
})

describe('accountErrorKey', () => {
  it('maps server answers to what the user can do about them', () => {
    expect(accountErrorKey(new DolphinAccountHttpError(409, 'email_taken'))).toBe('errorEmailTaken')
    expect(accountErrorKey(new DolphinAccountHttpError(401, 'invalid_credentials'))).toBe(
      'errorInvalidCredentials'
    )
    expect(accountErrorKey(new DolphinAccountHttpError(429, 'rate_limited'))).toBe(
      'errorRateLimited'
    )
    expect(accountErrorKey(new DolphinAccountHttpError(400, 'invalid_request'))).toBe(
      'errorInvalidInput'
    )
    expect(accountErrorKey(new TypeError('Network request failed'))).toBe('errorNetwork')
  })
})
