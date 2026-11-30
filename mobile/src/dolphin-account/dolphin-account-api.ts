import { z } from 'zod'
import { FORK_CLOUD_ORIGINS } from '../../../src/shared/fork-identity'

// Why a separate origin knob: dev builds point at a local auth service.
export const DOLPHIN_ACCOUNT_ORIGIN =
  process.env.EXPO_PUBLIC_DOLPHIN_AUTH_URL?.trim() || FORK_CLOUD_ORIGINS.auth

const REQUEST_TIMEOUT_MS = 15_000
// The cloud holds a pair-request read up to 25s; leave room for the answer.
export const PAIR_REQUEST_WAIT_SECONDS = 25

export class DolphinAccountHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string
  ) {
    super(`Dolphin account request failed: ${status} ${code}`)
  }
}

const SessionResponse = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number(),
  cloud: z.object({ userId: z.string(), email: z.string() })
})

export type DolphinAccountSession = {
  accessToken: string
  refreshToken: string
  expiresAt: number
  userId: string
  email: string
}

const AccountDeviceSchema = z.object({
  relayHostId: z.string(),
  hostPublicKeyB64: z.string(),
  label: z.string(),
  platform: z.string(),
  lastSeenAt: z.number(),
  online: z.boolean()
})
export type AccountDevice = z.infer<typeof AccountDeviceSchema>

const PairRequestCreated = z.object({ requestId: z.string(), expiresAt: z.number() })
const PairRequestState = z.union([
  z.object({ status: z.literal('approved'), nonceB64: z.string(), sealedOfferB64: z.string() }),
  z.object({ status: z.enum(['pending', 'declined', 'delivered', 'expired']) })
])
export type PairRequestState = z.infer<typeof PairRequestState>

type Fetch = typeof fetch

export type DolphinAccountApi = ReturnType<typeof createDolphinAccountApi>

export function createDolphinAccountApi(options: { origin?: string; fetchImpl?: Fetch } = {}) {
  const origin = options.origin ?? DOLPHIN_ACCOUNT_ORIGIN
  const fetchImpl = options.fetchImpl ?? fetch

  async function request(
    method: 'GET' | 'POST',
    path: string,
    init: { body?: unknown; accessToken?: string; timeoutMs?: number; signal?: AbortSignal } = {}
  ): Promise<unknown> {
    // Why no AbortSignal.timeout/any: Hermes does not ship them.
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? REQUEST_TIMEOUT_MS)
    const forwardAbort = () => controller.abort()
    init.signal?.addEventListener('abort', forwardAbort, { once: true })
    try {
      return await send(controller.signal)
    } finally {
      clearTimeout(timer)
      init.signal?.removeEventListener('abort', forwardAbort)
    }

    async function send(signal: AbortSignal): Promise<unknown> {
      const response = await fetchImpl(`${origin}${path}`, {
        method,
        headers: {
          ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(init.accessToken ? { authorization: `Bearer ${init.accessToken}` } : {})
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        signal
      })
      const body: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const code = z.object({ error: z.string() }).safeParse(body)
        throw new DolphinAccountHttpError(
          response.status,
          code.success ? code.data.error : 'unknown'
        )
      }
      return body
    }
  }

  const toSession = (body: unknown): DolphinAccountSession => {
    const parsed = SessionResponse.parse(body)
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresAt: parsed.expiresAt,
      userId: parsed.cloud.userId,
      email: parsed.cloud.email
    }
  }

  return {
    signUp: async (input: { email: string; password: string }) =>
      toSession(await request('POST', '/v1/mobile/auth/signup', { body: input })),
    signIn: async (input: { email: string; password: string }) =>
      toSession(await request('POST', '/v1/mobile/auth/signin', { body: input })),
    refresh: async (refreshToken: string) =>
      toSession(await request('POST', '/v1/desktop/auth/refresh', { body: { refreshToken } })),
    logout: async (session: Pick<DolphinAccountSession, 'accessToken' | 'refreshToken'>) => {
      await request('POST', '/v1/desktop/auth/logout', {
        accessToken: session.accessToken,
        body: { refreshToken: session.refreshToken }
      })
    },
    listDevices: async (accessToken: string): Promise<AccountDevice[]> => {
      const body = z
        .object({ devices: z.array(AccountDeviceSchema) })
        .parse(await request('GET', '/v1/account/devices', { accessToken }))
      return body.devices
    },
    createPairRequest: async (
      accessToken: string,
      relayHostId: string,
      input: { phonePublicKeyB64: string; phoneLabel: string }
    ) =>
      PairRequestCreated.parse(
        await request(
          'POST',
          `/v1/account/devices/${encodeURIComponent(relayHostId)}/pair-requests`,
          {
            accessToken,
            body: input
          }
        )
      ),
    readPairRequest: async (accessToken: string, requestId: string, signal?: AbortSignal) =>
      PairRequestState.parse(
        await request(
          'GET',
          `/v1/account/pair-requests/${encodeURIComponent(requestId)}?wait=${PAIR_REQUEST_WAIT_SECONDS}`,
          {
            accessToken,
            timeoutMs: (PAIR_REQUEST_WAIT_SECONDS + 10) * 1000,
            ...(signal ? { signal } : {})
          }
        )
      )
  }
}
