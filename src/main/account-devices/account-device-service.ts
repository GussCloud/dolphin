import { hostname } from 'node:os'
import type { DolphinCloudAuthConfig } from '../dolphin-profiles/profile-cloud-auth-config'
import {
  runOrgMemberCall,
  type OrgCallResult
} from '../dolphin-profiles/profile-cloud-org-members-service'
import { onDolphinCloudSignedIn } from '../dolphin-profiles/profile-cloud-sign-in-events'
import { onDolphinCloudSigningOut } from '../dolphin-profiles/profile-cloud-sign-out-events'
import type { DolphinCloudSession } from '../dolphin-profiles/profile-cloud-session-store'
import {
  ensureActiveDolphinProfile,
  type ActiveDolphinProfileState
} from '../dolphin-profiles/profile-index-store'
import type { E2EEKeypair } from '../runtime/e2ee-keypair'
import { deriveRelayHostId } from '../runtime/relay/relay-http-client'
import {
  answerAccountPairRequest,
  deleteAccountDevice,
  putAccountDevice,
  waitForAccountPairRequests
} from './account-device-client'
import {
  AccountDeviceAgent,
  type AccountCallResult,
  type AccountDeviceApi,
  type AccountDeviceIdentity
} from './account-device-agent'
import type { AccountPairRequestPrompts } from './account-pair-request-prompts'

export type AccountDeviceServiceDeps = {
  config: DolphinCloudAuthConfig
  userDataPath: string
  getKeypair: () => E2EEKeypair | null
  prompts: AccountPairRequestPrompts
  createOffer: (phoneLabel: string) => Promise<string | null>
}

export type AccountDeviceService = { stop: () => Promise<void> }

export function mapAccountCallResult<T>(result: OrgCallResult<T>): AccountCallResult<T> {
  switch (result.status) {
    case 'ok':
      return { status: 'ok', value: result.value }
    case 'reconnect-required':
      return { status: 'signed-out' }
    case 'request-error':
      return result.error.statusCode === 404 ? { status: 'missing' } : { status: 'failed' }
    case 'failed':
      return { status: 'failed' }
  }
}

export function startAccountDeviceService(deps: AccountDeviceServiceDeps): AccountDeviceService {
  // Why pinned like work presence: until relaunch this process must not act as another profile.
  const processProfileId = ensureActiveDolphinProfile(deps.userDataPath).profile.id
  const processProfile = (): ActiveDolphinProfileState | null => {
    const active = ensureActiveDolphinProfile(deps.userDataPath)
    return active.profile.id === processProfileId ? active : null
  }
  const call = async <T>(
    work: (session: DolphinCloudSession) => Promise<T>
  ): Promise<AccountCallResult<T>> => {
    const profile = processProfile()
    if (!profile?.profile.cloud) {
      return { status: 'signed-out' }
    }
    return mapAccountCallResult(
      await runOrgMemberCall(deps.config, profile, deps.userDataPath, work)
    )
  }
  const identity = (): AccountDeviceIdentity | null => {
    const keypair = deps.getKeypair()
    return keypair
      ? {
          relayHostId: deriveRelayHostId(keypair.publicKey),
          publicKeyB64: keypair.publicKeyB64,
          secretKey: keypair.secretKey
        }
      : null
  }
  const api: AccountDeviceApi = {
    register: (registration) =>
      call((session) => putAccountDevice(deps.config, session, registration)),
    waitForRequests: (relayHostId, signal) =>
      call((session) => waitForAccountPairRequests(deps.config, session, relayHostId, signal)),
    answer: (requestId, relayHostId, answer) =>
      call((session) =>
        answerAccountPairRequest(deps.config, session, { requestId, relayHostId, answer })
      )
  }
  const agent = new AccountDeviceAgent({
    api,
    identity,
    label: () => safeHostname(),
    platform: process.platform,
    accountEmail: () => processProfile()?.profile.cloud?.email ?? null,
    askUser: (prompt) => deps.prompts.ask(prompt),
    createOffer: deps.createOffer
  })
  const unsubscribeSignIn = onDolphinCloudSignedIn(() => agent.resume())
  // Why before the session is revoked: the delete needs the token that is about to go away.
  const unsubscribeSigningOut = onDolphinCloudSigningOut(async (session) => {
    const current = identity()
    deps.prompts.dispose()
    if (current) {
      await deleteAccountDevice(deps.config, session, current.relayHostId).catch(() => undefined)
    }
  })
  agent.start()
  return {
    stop: async () => {
      unsubscribeSignIn()
      unsubscribeSigningOut()
      deps.prompts.dispose()
      await agent.stop()
    }
  }
}

function safeHostname(): string {
  try {
    return hostname().trim()
  } catch {
    return ''
  }
}
