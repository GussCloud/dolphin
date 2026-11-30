import { createHash } from 'node:crypto'
import nacl from 'tweetnacl'
import { afterEach, describe, expect, it } from 'vitest'
import { DEVICE_ONLINE_WINDOW_MS, MAX_PENDING_PAIR_REQUESTS, PAIR_REQUEST_TTL_MS } from './account-device-routes.js'
import { AccountPairRequestHub } from './account-pair-request-hub.js'
import { createTestAuthApp, dumpDatabase, TEST_PASSWORD } from './test-fixtures/auth-test-app.js'

type TestApp = Awaited<ReturnType<typeof createTestAuthApp>>
let env: TestApp | undefined
let clock = 1_800_000_000_000

afterEach(() => {
  env?.dispose()
  env = undefined
})

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64')
const relayHostIdFor = (publicKey: Uint8Array) => createHash('sha256').update(publicKey).digest('base64url').slice(0, 16)

async function setup() {
  clock = 1_800_000_000_000
  const hub = new AccountPairRequestHub()
  env = await createTestAuthApp({ pairRequestHub: hub, now: () => clock })
  await env.createUser('usr_1', 'dev@example.com')
  await env.createUser('usr_2', 'other@example.com')
  const desktop = await signIn(env, 'dev@example.com')
  const phone = await signIn(env, 'dev@example.com')
  const stranger = await signIn(env, 'other@example.com')
  const hostKeys = nacl.box.keyPair()
  const relayHostId = relayHostIdFor(hostKeys.publicKey)
  return { env, hub, desktop, phone, stranger, hostKeys, relayHostId }
}

async function signIn(app: TestApp, email: string): Promise<string> {
  const res = await app.app.request('/v1/mobile/auth/signin', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: TEST_PASSWORD })
  })
  return ((await res.json()) as { accessToken: string }).accessToken
}

function call(app: TestApp, token: string, method: string, path: string, body?: unknown) {
  return app.app.request(path, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
}

async function register(s: Awaited<ReturnType<typeof setup>>, label = 'MacBook Pro') {
  return call(s.env, s.desktop, 'PUT', '/v1/account/devices/self', {
    relayHostId: s.relayHostId,
    hostPublicKeyB64: b64(s.hostKeys.publicKey),
    label,
    platform: 'darwin'
  })
}

describe('account devices', () => {
  it('lists a registered desktop to a phone on the same account only', async () => {
    const s = await setup()
    expect((await register(s)).status).toBe(200)
    const mine = (await (await call(s.env, s.phone, 'GET', '/v1/account/devices')).json()) as {
      devices: { relayHostId: string; label: string; online: boolean; hostPublicKeyB64: string }[]
    }
    expect(mine.devices).toEqual([
      expect.objectContaining({ relayHostId: s.relayHostId, label: 'MacBook Pro', online: true, hostPublicKeyB64: b64(s.hostKeys.publicKey) })
    ])
    const theirs = await (await call(s.env, s.stranger, 'GET', '/v1/account/devices')).json()
    expect(theirs).toEqual({ devices: [] })
  })

  it('refuses a host id that does not belong to the public key', async () => {
    const s = await setup()
    const res = await call(s.env, s.desktop, 'PUT', '/v1/account/devices/self', {
      relayHostId: 'AAAAAAAAAAAAAAAA',
      hostPublicKeyB64: b64(s.hostKeys.publicKey),
      label: 'MacBook Pro',
      platform: 'darwin'
    })
    expect(res.status).toBe(400)
  })

  it('goes offline after the heartbeat window and disappears after sign-out', async () => {
    const s = await setup()
    await register(s)
    clock += DEVICE_ONLINE_WINDOW_MS + 1
    const stale = (await (await call(s.env, s.phone, 'GET', '/v1/account/devices')).json()) as { devices: { online: boolean }[] }
    expect(stale.devices[0]?.online).toBe(false)
    expect((await call(s.env, s.desktop, 'DELETE', `/v1/account/devices/self?relayHostId=${s.relayHostId}`)).status).toBe(200)
    expect(await (await call(s.env, s.phone, 'GET', '/v1/account/devices')).json()).toEqual({ devices: [] })
  })

  it('requires a session', async () => {
    const s = await setup()
    expect((await s.env.app.request('/v1/account/devices')).status).toBe(401)
  })
})

describe('pairing through the account', () => {
  it('delivers an offer sealed by the desktop to the phone, once, without the server reading it', async () => {
    const s = await setup()
    await register(s)
    const phoneKeys = nacl.box.keyPair()
    const created = await call(s.env, s.phone, 'POST', `/v1/account/devices/${s.relayHostId}/pair-requests`, {
      phonePublicKeyB64: b64(phoneKeys.publicKey),
      phoneLabel: 'iPhone'
    })
    expect(created.status).toBe(201)
    const { requestId } = (await created.json()) as { requestId: string }

    const pending = (await (
      await call(s.env, s.desktop, 'GET', `/v1/account/devices/self/pair-requests?relayHostId=${s.relayHostId}`)
    ).json()) as { requests: { requestId: string; phonePublicKeyB64: string; phoneLabel: string }[] }
    expect(pending.requests).toEqual([expect.objectContaining({ requestId, phoneLabel: 'iPhone' })])

    const offer = 'dolphin://pair?code=secret-device-token'
    const nonce = nacl.randomBytes(nacl.box.nonceLength)
    const sealed = nacl.box(
      new TextEncoder().encode(offer),
      nonce,
      Buffer.from(pending.requests[0]!.phonePublicKeyB64, 'base64'),
      s.hostKeys.secretKey
    )
    const answer = await call(s.env, s.desktop, 'POST', `/v1/account/pair-requests/${requestId}/answer`, {
      decision: 'approve',
      relayHostId: s.relayHostId,
      nonceB64: b64(nonce),
      sealedOfferB64: b64(sealed)
    })
    expect(answer.status).toBe(200)
    expect(dumpDatabase(s.env.store)).not.toContain('secret-device-token')

    const read = (await (await call(s.env, s.phone, 'GET', `/v1/account/pair-requests/${requestId}`)).json()) as {
      status: string
      nonceB64: string
      sealedOfferB64: string
    }
    expect(read.status).toBe('approved')
    const opened = nacl.box.open(
      Buffer.from(read.sealedOfferB64, 'base64'),
      Buffer.from(read.nonceB64, 'base64'),
      s.hostKeys.publicKey,
      phoneKeys.secretKey
    )
    expect(new TextDecoder().decode(opened!)).toBe(offer)

    const again = await (await call(s.env, s.phone, 'GET', `/v1/account/pair-requests/${requestId}`)).json()
    expect(again).toEqual({ status: 'delivered' })
    expect(dumpDatabase(s.env.store)).not.toContain(read.sealedOfferB64)
  })

  it('wakes a waiting desktop as soon as a phone asks', async () => {
    const s = await setup()
    await register(s)
    const waiting = call(s.env, s.desktop, 'GET', `/v1/account/devices/self/pair-requests?relayHostId=${s.relayHostId}&wait=20`)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(s.hub.waiterCount()).toBe(1)
    await call(s.env, s.phone, 'POST', `/v1/account/devices/${s.relayHostId}/pair-requests`, {
      phonePublicKeyB64: b64(nacl.box.keyPair().publicKey),
      phoneLabel: 'Pixel'
    })
    const body = (await (await waiting).json()) as { requests: unknown[] }
    expect(body.requests).toHaveLength(1)
    expect(s.hub.waiterCount()).toBe(0)
  })

  it('reports a declined request and an expired one', async () => {
    const s = await setup()
    await register(s)
    const ask = async () =>
      ((await (
        await call(s.env, s.phone, 'POST', `/v1/account/devices/${s.relayHostId}/pair-requests`, {
          phonePublicKeyB64: b64(nacl.box.keyPair().publicKey),
          phoneLabel: 'iPhone'
        })
      ).json()) as { requestId: string }).requestId
    const declinedId = await ask()
    await call(s.env, s.desktop, 'POST', `/v1/account/pair-requests/${declinedId}/answer`, {
      decision: 'decline',
      relayHostId: s.relayHostId
    })
    expect(await (await call(s.env, s.phone, 'GET', `/v1/account/pair-requests/${declinedId}`)).json()).toEqual({
      status: 'declined'
    })

    const expiredId = await ask()
    clock += PAIR_REQUEST_TTL_MS + 1
    expect(await (await call(s.env, s.phone, 'GET', `/v1/account/pair-requests/${expiredId}`)).json()).toEqual({
      status: 'expired'
    })
    const late = await call(s.env, s.desktop, 'POST', `/v1/account/pair-requests/${expiredId}/answer`, {
      decision: 'decline',
      relayHostId: s.relayHostId
    })
    expect(late.status).toBe(409)
  })

  it('keeps requests inside the account and caps how many can wait', async () => {
    const s = await setup()
    await register(s)
    const strangerAsk = await call(s.env, s.stranger, 'POST', `/v1/account/devices/${s.relayHostId}/pair-requests`, {
      phonePublicKeyB64: b64(nacl.box.keyPair().publicKey),
      phoneLabel: 'Intruder'
    })
    expect(strangerAsk.status).toBe(404)

    for (let i = 0; i < MAX_PENDING_PAIR_REQUESTS; i += 1) {
      await call(s.env, s.phone, 'POST', `/v1/account/devices/${s.relayHostId}/pair-requests`, {
        phonePublicKeyB64: b64(nacl.box.keyPair().publicKey),
        phoneLabel: `Phone ${i}`
      })
    }
    const over = await call(s.env, s.phone, 'POST', `/v1/account/devices/${s.relayHostId}/pair-requests`, {
      phonePublicKeyB64: b64(nacl.box.keyPair().publicKey),
      phoneLabel: 'One too many'
    })
    expect(over.status).toBe(429)
  })
})
