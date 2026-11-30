import nacl from 'tweetnacl'
import { test, expect } from './helpers/dolphin-app'
import { waitForSessionReady } from './helpers/store'
import {
  startAccountDeviceCloudFixture,
  type AccountDeviceCloudFixture
} from './helpers/account-device-cloud-fixture'

let cloud: AccountDeviceCloudFixture | null = null

test.use({
  // oxlint-disable-next-line no-empty-pattern -- The server starts in beforeAll before this test fixture runs.
  dolphinAppExtraEnv: async ({}, provideEnv) => {
    if (!cloud) {
      throw new Error('Account device cloud fixture unavailable')
    }
    await provideEnv({
      DOLPHIN_CLOUD_API_URL: cloud.origin,
      DOLPHIN_CLOUD_CLIENT_ID: 'account-devices-e2e-client',
      DOLPHIN_CLOUD_DEV_AUTH: '1',
      DOLPHIN_CLOUD_ALLOW_PLAINTEXT_SESSION: '1',
      DOLPHIN_RELAY_URL: cloud.origin
    })
  }
})

test.beforeAll(async () => {
  cloud = await startAccountDeviceCloudFixture()
})

test.afterAll(async () => {
  await cloud?.stop()
  cloud = null
})

function requireCloud(): AccountDeviceCloudFixture {
  if (!cloud) {
    throw new Error('Account device cloud fixture unavailable')
  }
  return cloud
}

test.describe('Pairing a phone through the Dolphin account', () => {
  test('registers the desktop, asks before pairing, and seals the offer to the phone', async ({
    appPage
  }) => {
    const fixture = requireCloud()
    await waitForSessionReady(appPage)
    const auth = await appPage.evaluate(() => window.api.dolphinProfiles.connectCurrent())
    expect(auth.status).toBe('connected')

    await expect.poll(() => fixture.registrations.length, { timeout: 20_000 }).toBeGreaterThan(0)
    const registration = fixture.registrations[0]!
    expect(registration.relayHostId).toMatch(/^[A-Za-z0-9_-]{16}$/)

    const phone = nacl.box.keyPair()
    fixture.queueRequest({
      requestId: 'apr_e2e_allow',
      phonePublicKeyB64: Buffer.from(phone.publicKey).toString('base64'),
      phoneLabel: 'Pixel de teste'
    })
    const dialog = appPage.getByTestId('account-device-pair-dialog')
    await expect(dialog).toBeVisible({ timeout: 20_000 })
    await expect(appPage.getByTestId('account-device-pair-phone')).toHaveText('Pixel de teste')
    await dialog.getByRole('button', { name: 'Allow' }).click()
    await expect(dialog).toBeHidden()

    await expect.poll(() => fixture.answers.length, { timeout: 30_000 }).toBe(1)
    const allowed = fixture.answers[0]!
    expect(allowed).toMatchObject({ requestId: 'apr_e2e_allow', body: { decision: 'approve' } })
    const opened = nacl.box.open(
      Buffer.from(allowed.body.sealedOfferB64 ?? '', 'base64'),
      Buffer.from(allowed.body.nonceB64 ?? '', 'base64'),
      Buffer.from(registration.hostPublicKeyB64, 'base64'),
      phone.secretKey
    )
    expect(opened).not.toBeNull()
    expect(new TextDecoder().decode(opened!)).toMatch(/^dolphin:\/\/pair\?code=/)

    fixture.queueRequest({
      requestId: 'apr_e2e_decline',
      phonePublicKeyB64: Buffer.from(nacl.box.keyPair().publicKey).toString('base64'),
      phoneLabel: 'Desconhecido'
    })
    await expect(dialog).toBeVisible({ timeout: 20_000 })
    await dialog.getByRole('button', { name: 'Decline' }).click()
    await expect.poll(() => fixture.answers.length, { timeout: 20_000 }).toBe(2)
    expect(fixture.answers[1]).toEqual({
      requestId: 'apr_e2e_decline',
      body: { decision: 'decline', relayHostId: registration.relayHostId }
    })
  })
})
