import { Hono, type Context } from 'hono'
import { z } from 'zod'
import type { AccountDeviceRow, PairRequestRow } from './account-device-store.js'
import { AccountPairRequestHub } from './account-pair-request-hub.js'
import type { AuthedHandler } from './azure-devops-link-routes.js'
import { relayHostIdForPublicKey } from './relay-token.js'
import type { AuthStore } from './store.js'

export const DEVICE_ONLINE_WINDOW_MS = 3 * 60_000
export const PAIR_REQUEST_TTL_MS = 5 * 60_000
export const MAX_PENDING_PAIR_REQUESTS = 5
export const MAX_DEVICES_PER_ACCOUNT = 50
const MAX_WAIT_SECONDS = 25

const RelayHostId = z.string().regex(/^[A-Za-z0-9_-]{16}$/)
// Curve25519 public keys and 24-byte nonces, standard base64 as tweetnacl-util produces it.
const PublicKeyB64 = z.string().regex(/^[A-Za-z0-9+/]{43}=$/)
const NonceB64 = z.string().regex(/^[A-Za-z0-9+/]{32}$/)
const Label = z.string().trim().min(1).max(80)

const RegisterBody = z.object({
  relayHostId: RelayHostId,
  hostPublicKeyB64: PublicKeyB64,
  label: Label,
  platform: z.string().trim().min(1).max(16)
})
const PairRequestBody = z.object({ phonePublicKeyB64: PublicKeyB64, phoneLabel: Label })
const AnswerBody = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('approve'),
    relayHostId: RelayHostId,
    nonceB64: NonceB64,
    sealedOfferB64: z.string().min(1).max(16_384)
  }),
  z.object({ decision: z.literal('decline'), relayHostId: RelayHostId })
])

/**
 * Desktops register themselves on the account; a phone on the same account lists them and asks one
 * for a pairing offer. The desktop seals the offer to the phone's key, so this service never reads it.
 */
export function accountDeviceRoutes(deps: {
  store: AuthStore
  authed: AuthedHandler
  hub?: AccountPairRequestHub
  now?: () => number
}) {
  const { store, authed } = deps
  const devices = store.accountDevices
  const hub = deps.hub ?? new AccountPairRequestHub()
  const now = deps.now ?? Date.now
  const app = new Hono()

  app.put(
    '/v1/account/devices/self',
    authed(async (c, user) => {
      const body = RegisterBody.safeParse(await readJson(c))
      if (!body.success || relayHostIdForPublicKey(body.data.hostPublicKeyB64) !== body.data.relayHostId) {
        return c.json({ error: 'invalid_request' }, 400)
      }
      const known = devices.findDevice(user.id, body.data.relayHostId)
      if (!known && devices.countDevices(user.id) >= MAX_DEVICES_PER_ACCOUNT) {
        return c.json({ error: 'too_many_devices' }, 409)
      }
      const at = now()
      devices.upsertDevice({
        user_id: user.id,
        relay_host_id: body.data.relayHostId,
        host_public_key_b64: body.data.hostPublicKeyB64,
        label: body.data.label,
        platform: body.data.platform,
        last_seen_at: at
      })
      return c.json({ device: presentDevice(devices.findDevice(user.id, body.data.relayHostId)!, at) })
    })
  )

  app.delete(
    '/v1/account/devices/self',
    authed((c, user) => {
      const relayHostId = RelayHostId.safeParse(c.req.query('relayHostId'))
      if (!relayHostId.success) {
        return c.json({ error: 'invalid_request' }, 400)
      }
      devices.removeDevice(user.id, relayHostId.data)
      return c.json({})
    })
  )

  app.get(
    '/v1/account/devices',
    authed((c, user) => {
      const at = now()
      return c.json({ devices: devices.listDevices(user.id).map((row) => presentDevice(row, at)) })
    })
  )

  app.post(
    '/v1/account/devices/:relayHostId/pair-requests',
    authed(async (c, user) => {
      const relayHostId = RelayHostId.safeParse(c.req.param('relayHostId'))
      const body = PairRequestBody.safeParse(await readJson(c))
      if (!relayHostId.success || !body.success) {
        return c.json({ error: 'invalid_request' }, 400)
      }
      if (!devices.findDevice(user.id, relayHostId.data)) {
        return c.json({ error: 'unknown_device' }, 404)
      }
      const at = now()
      if (devices.countPendingPairRequests(user.id, at) >= MAX_PENDING_PAIR_REQUESTS) {
        return c.json({ error: 'too_many_requests' }, 429)
      }
      const request = devices.createPairRequest({
        userId: user.id,
        relayHostId: relayHostId.data,
        phonePublicKeyB64: body.data.phonePublicKeyB64,
        phoneLabel: body.data.phoneLabel,
        now: at,
        ttlMs: PAIR_REQUEST_TTL_MS
      })
      hub.notify(AccountPairRequestHub.hostKey(user.id, relayHostId.data))
      return c.json({ requestId: request.id, expiresAt: request.expires_at }, 201)
    })
  )

  app.get(
    '/v1/account/devices/self/pair-requests',
    authed(async (c, user) => {
      const relayHostId = RelayHostId.safeParse(c.req.query('relayHostId'))
      if (!relayHostId.success) {
        return c.json({ error: 'invalid_request' }, 400)
      }
      // Why: a desktop that is waiting for requests is online; the long-poll doubles as its heartbeat.
      if (!devices.touchDevice(user.id, relayHostId.data, now())) {
        return c.json({ error: 'unknown_device' }, 404)
      }
      let pending = devices.listPendingForHost(user.id, relayHostId.data, now())
      if (pending.length === 0) {
        await hub.wait(AccountPairRequestHub.hostKey(user.id, relayHostId.data), waitMs(c), c.req.raw.signal)
        pending = devices.listPendingForHost(user.id, relayHostId.data, now())
      }
      return c.json({ requests: pending.map(presentHostRequest) })
    })
  )

  app.post(
    '/v1/account/pair-requests/:requestId/answer',
    authed(async (c, user) => {
      const body = AnswerBody.safeParse(await readJson(c))
      if (!body.success) {
        return c.json({ error: 'invalid_request' }, 400)
      }
      const requestId = c.req.param('requestId') ?? ''
      const answered = devices.answerPairRequest({
        id: requestId,
        userId: user.id,
        relayHostId: body.data.relayHostId,
        now: now(),
        answer: body.data
      })
      if (!answered) {
        return c.json({ error: 'not_pending' }, 409)
      }
      hub.notify(AccountPairRequestHub.requestKey(user.id, requestId))
      return c.json({})
    })
  )

  app.get(
    '/v1/account/pair-requests/:requestId',
    authed(async (c, user) => {
      const requestId = c.req.param('requestId') ?? ''
      let row = devices.findPairRequest(requestId, user.id)
      if (!row) {
        return c.json({ error: 'not_found' }, 404)
      }
      if (row.status === 'pending' && row.expires_at > now()) {
        await hub.wait(AccountPairRequestHub.requestKey(user.id, requestId), waitMs(c), c.req.raw.signal)
        row = devices.findPairRequest(requestId, user.id) ?? row
      }
      return c.json(presentPhoneRequest(row, devices, user.id, now()))
    })
  )

  return app
}

function presentDevice(row: AccountDeviceRow, at: number) {
  return {
    relayHostId: row.relay_host_id,
    hostPublicKeyB64: row.host_public_key_b64,
    label: row.label,
    platform: row.platform,
    lastSeenAt: row.last_seen_at,
    online: at - row.last_seen_at < DEVICE_ONLINE_WINDOW_MS
  }
}

function presentHostRequest(row: PairRequestRow) {
  return {
    requestId: row.id,
    phonePublicKeyB64: row.phone_public_key_b64,
    phoneLabel: row.phone_label,
    createdAt: row.created_at,
    expiresAt: row.expires_at
  }
}

function presentPhoneRequest(
  row: PairRequestRow,
  devices: AuthStore['accountDevices'],
  userId: string,
  at: number
) {
  if (row.status === 'approved') {
    const taken = devices.takeApprovedOffer(row.id, userId)
    if (taken?.nonce_b64 && taken.sealed_offer_b64) {
      return { status: 'approved' as const, nonceB64: taken.nonce_b64, sealedOfferB64: taken.sealed_offer_b64 }
    }
    return { status: 'delivered' as const }
  }
  if (row.status === 'pending' && row.expires_at <= at) {
    return { status: 'expired' as const }
  }
  return { status: row.status }
}

function waitMs(c: Context): number {
  const seconds = Number(c.req.query('wait') ?? '0')
  return Number.isFinite(seconds) ? Math.min(Math.max(seconds, 0), MAX_WAIT_SECONDS) * 1000 : 0
}

async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    return null
  }
}
