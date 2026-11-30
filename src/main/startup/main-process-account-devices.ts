import { ipcMain } from 'electron'
import { z } from 'zod'
import {
  ACCOUNT_DEVICE_ANSWER_CHANNEL,
  ACCOUNT_DEVICE_LIST_PENDING_CHANNEL,
  ACCOUNT_DEVICE_PAIR_REQUEST_CHANNEL,
  ACCOUNT_DEVICE_PAIR_REQUEST_CLOSED_CHANNEL,
  type AccountPairRequestAnswer
} from '../../shared/account-device-pairing'
import {
  startAccountDeviceService,
  type AccountDeviceService
} from '../account-devices/account-device-service'
import { AccountPairRequestPrompts } from '../account-devices/account-pair-request-prompts'
import type { DolphinCloudAuthConfig } from '../dolphin-profiles/profile-cloud-auth-config'
import type { DolphinRuntimeRpcServer } from '../runtime/runtime-rpc'
import { getProfileUserDataPath } from '../dolphin-profiles/profile-storage-paths'
import { mainProcessState as state } from './main-process-state'

function liveWindow() {
  const win = state.mainWindow
  return win && !win.isDestroyed() ? win : null
}

/** Offer for a phone that asked through the account: Relay first, LAN-only when Relay cannot mint. */
export async function createAccountPairingOffer(
  runtimeRpc: Pick<DolphinRuntimeRpcServer, 'createMobilePairingOffer'>,
  phoneLabel: string
): Promise<string | null> {
  // Why rotate: the pending QR device must never be shared with a second phone.
  const automatic = await runtimeRpc.createMobilePairingOffer({
    connectionMode: 'automatic',
    name: phoneLabel,
    rotate: true
  })
  if (automatic.available) {
    return automatic.pairingUrl
  }
  const local = await runtimeRpc.createMobilePairingOffer({
    connectionMode: 'local-only',
    name: phoneLabel,
    rotate: true
  })
  return local.available ? local.pairingUrl : null
}

// Why started after the relay: an approved account phone gets a Relay-backed offer when one can be minted.
export function startAccountDevicePairing(
  config: DolphinCloudAuthConfig,
  runtimeRpc: DolphinRuntimeRpcServer
): AccountDeviceService {
  const args = { config, runtimeRpc, userDataPath: getProfileUserDataPath() }
  const prompts = new AccountPairRequestPrompts(() => {
    if (!liveWindow()) {
      return null
    }
    return {
      show: (prompt) => {
        const win = liveWindow()
        win?.webContents.send(ACCOUNT_DEVICE_PAIR_REQUEST_CHANNEL, prompt)
        return win !== null
      },
      close: (requestId) =>
        liveWindow()?.webContents.send(ACCOUNT_DEVICE_PAIR_REQUEST_CLOSED_CHANNEL, { requestId })
    }
  })
  ipcMain.handle(ACCOUNT_DEVICE_ANSWER_CHANNEL, (_event, raw: unknown) => {
    const answer = parseAnswer(raw)
    return answer ? prompts.answer(answer.requestId, answer.approve) : false
  })
  ipcMain.handle(ACCOUNT_DEVICE_LIST_PENDING_CHANNEL, () => prompts.listPending())
  return startAccountDeviceService({
    config: args.config,
    userDataPath: args.userDataPath,
    getKeypair: () => args.runtimeRpc.getE2EEKeypair(),
    prompts,
    createOffer: (phoneLabel) => createAccountPairingOffer(args.runtimeRpc, phoneLabel)
  })
}

// Why parse: the renderer is outside the trust boundary, and only a literal true may approve.
const AnswerSchema = z.object({ requestId: z.string().min(1).max(128), approve: z.unknown() })

function parseAnswer(raw: unknown): AccountPairRequestAnswer | null {
  const parsed = AnswerSchema.safeParse(raw)
  return parsed.success
    ? { requestId: parsed.data.requestId, approve: parsed.data.approve === true }
    : null
}
