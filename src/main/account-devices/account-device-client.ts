import { z } from 'zod'
import type { DolphinCloudAuthConfig } from '../dolphin-profiles/profile-cloud-auth-config'
import { DolphinCloudRequestError } from '../dolphin-profiles/profile-cloud-client'
import {
  cloudBearerRequestInit,
  extractErrorCode
} from '../dolphin-profiles/profile-cloud-org-members-client'
import type { DolphinCloudSession } from '../dolphin-profiles/profile-cloud-session-store'
import { cancelUnreadResponseBody } from '../lib/unread-response-body'

// Why: the cloud holds a pair-request poll up to 25s; leave room for the response to arrive.
export const PAIR_REQUEST_WAIT_SECONDS = 25
const LONG_POLL_TIMEOUT_MS = (PAIR_REQUEST_WAIT_SECONDS + 10) * 1000

export type AccountDeviceRegistration = {
  relayHostId: string
  hostPublicKeyB64: string
  label: string
  platform: string
}

const PairRequestsResponse = z.object({
  requests: z.array(
    z.object({
      requestId: z.string().min(1).max(128),
      phonePublicKeyB64: z.string().min(1).max(64),
      phoneLabel: z.string().max(80),
      expiresAt: z.number()
    })
  )
})
export type AccountPairRequest = z.infer<typeof PairRequestsResponse>['requests'][number]

export type AccountPairAnswer =
  | { decision: 'approve'; nonceB64: string; sealedOfferB64: string }
  | { decision: 'decline' }

function url(config: DolphinCloudAuthConfig, path: string): string {
  return `${config.apiBaseUrl}${path}`
}

async function ensureOk(response: Response): Promise<void> {
  if (!response.ok) {
    throw new DolphinCloudRequestError(response.status, await extractErrorCode(response))
  }
}

export async function putAccountDevice(
  config: DolphinCloudAuthConfig,
  session: DolphinCloudSession,
  registration: AccountDeviceRegistration
): Promise<void> {
  const response = await fetch(
    url(config, '/v1/account/devices/self'),
    cloudBearerRequestInit('PUT', session.accessToken, registration)
  )
  await ensureOk(response)
  await cancelUnreadResponseBody(response)
}

export async function deleteAccountDevice(
  config: DolphinCloudAuthConfig,
  session: DolphinCloudSession,
  relayHostId: string
): Promise<void> {
  const response = await fetch(
    url(config, `/v1/account/devices/self?relayHostId=${encodeURIComponent(relayHostId)}`),
    cloudBearerRequestInit('DELETE', session.accessToken)
  )
  await ensureOk(response)
  await cancelUnreadResponseBody(response)
}

/** Long-polls the cloud; an empty list just means nothing arrived during the wait. */
export async function waitForAccountPairRequests(
  config: DolphinCloudAuthConfig,
  session: DolphinCloudSession,
  relayHostId: string,
  signal: AbortSignal
): Promise<AccountPairRequest[]> {
  const response = await fetch(
    url(
      config,
      `/v1/account/devices/self/pair-requests?relayHostId=${encodeURIComponent(relayHostId)}&wait=${PAIR_REQUEST_WAIT_SECONDS}`
    ),
    {
      ...cloudBearerRequestInit('GET', session.accessToken),
      signal: AbortSignal.any([signal, AbortSignal.timeout(LONG_POLL_TIMEOUT_MS)])
    }
  )
  await ensureOk(response)
  const parsed = PairRequestsResponse.safeParse(await response.json())
  if (!parsed.success) {
    throw new DolphinCloudRequestError(502, 'invalid_pair_requests')
  }
  return parsed.data.requests
}

export async function answerAccountPairRequest(
  config: DolphinCloudAuthConfig,
  session: DolphinCloudSession,
  args: { requestId: string; relayHostId: string; answer: AccountPairAnswer }
): Promise<void> {
  const response = await fetch(
    url(config, `/v1/account/pair-requests/${encodeURIComponent(args.requestId)}/answer`),
    cloudBearerRequestInit('POST', session.accessToken, {
      ...args.answer,
      relayHostId: args.relayHostId
    })
  )
  await ensureOk(response)
  await cancelUnreadResponseBody(response)
}
