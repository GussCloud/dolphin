import { ipcRenderer } from 'electron'
import type { MobileRelayStatusDetail } from '../../shared/mobile-relay-status'
import type { MobilePairingConnectionMode } from '../../shared/mobile-pairing-connection-mode'
import type { RuntimePairingReach } from '../../shared/runtime-pairing-reach'
import type { MobileRelayMintFailure } from '../../shared/mobile-relay-mint-failure'
import {
  ACCOUNT_DEVICE_ANSWER_CHANNEL,
  ACCOUNT_DEVICE_LIST_PENDING_CHANNEL,
  ACCOUNT_DEVICE_PAIR_REQUEST_CHANNEL,
  ACCOUNT_DEVICE_PAIR_REQUEST_CLOSED_CHANNEL,
  type AccountPairRequestAnswer,
  type AccountPairRequestPrompt
} from '../../shared/account-device-pairing'
import type { PreloadApi } from '../api-types'

export const mobileApi = {
  listNetworkInterfaces: (): Promise<{
    interfaces: { name: string; address: string; hasDefaultRoute?: boolean }[]
  }> => ipcRenderer.invoke('mobile:listNetworkInterfaces'),

  getPairingQR: (args?: {
    address?: string
    connectionMode?: MobilePairingConnectionMode
    rotate?: boolean
  }): Promise<
    | {
        available: false
        reason?: string
        guidance?: string
        relayFailure?: MobileRelayMintFailure
      }
    | {
        available: true
        qrDataUrl: string | null
        /** Natural bitmap width and height in pixels. */
        qrSize: number | null
        qrError?: 'encoding_failed'
        pairingUrl: string
        /** Null when no direct address was advertised — the QR pairs over Relay alone. */
        endpoint: string | null
        deviceId: string
        connectionMode: MobilePairingConnectionMode
      }
  > => ipcRenderer.invoke('mobile:getPairingQR', args),

  getWindowsFirewallStatus: (args?: { address?: string }) =>
    ipcRenderer.invoke('mobile:getWindowsFirewallStatus', args),

  repairWindowsFirewall: () => ipcRenderer.invoke('mobile:repairWindowsFirewall'),

  openWindowsNetworkSettings: () => ipcRenderer.invoke('mobile:openWindowsNetworkSettings'),

  getRuntimePairingUrl: (args?: {
    address?: string
    rotate?: boolean
    // Why: the widen is one-way and host-wide, so main must gate it on the reach the user picked, not
    // on how the typed address happens to look (a Custom loopback may front an SSH tunnel).
    reach?: RuntimePairingReach
  }): Promise<
    | { available: false; reason?: 'network_exposure_failed'; guidance?: string }
    | {
        available: true
        pairingUrl: string
        webClientUrl: string | null
        endpoint: string
        deviceId: string
      }
  > => ipcRenderer.invoke('mobile:getRuntimePairingUrl', args),

  listDevices: (): Promise<{
    devices: { deviceId: string; name: string; pairedAt: number; lastSeenAt: number }[]
  }> => ipcRenderer.invoke('mobile:listDevices'),

  revokeDevice: (args: { deviceId: string }): Promise<{ revoked: boolean }> =>
    ipcRenderer.invoke('mobile:revokeDevice', args),

  listRuntimeAccessGrants: () => ipcRenderer.invoke('mobile:listRuntimeAccessGrants'),

  revokeRuntimeAccess: (args: { deviceId: string }): Promise<{ revoked: boolean }> =>
    ipcRenderer.invoke('mobile:revokeRuntimeAccess', args),

  isWebSocketReady: (): Promise<{ ready: boolean; endpoint: string | null }> =>
    ipcRenderer.invoke('mobile:isWebSocketReady'),

  getRelayStatus: (): Promise<MobileRelayStatusDetail> =>
    ipcRenderer.invoke('mobile:getRelayStatus'),

  onRelayStatusChanged: (callback: (detail: MobileRelayStatusDetail) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, detail: MobileRelayStatusDetail) =>
      callback(detail)
    ipcRenderer.on('mobile:relayStatusChanged', listener)
    return () => ipcRenderer.removeListener('mobile:relayStatusChanged', listener)
  },

  consumePendingUnpairedDeviceAuthFailure: (): Promise<boolean> =>
    ipcRenderer.invoke('mobile:consumePendingUnpairedDeviceAuthFailure'),

  /** Fires (throttled, once per session) when an unpaired phone repeatedly fails direct-transport auth. */
  onUnpairedDeviceAuthFailure: (callback: () => void): (() => void) => {
    const listener = () => callback()
    ipcRenderer.on('mobile:unpairedDeviceAuthFailure', listener)
    return () => ipcRenderer.removeListener('mobile:unpairedDeviceAuthFailure', listener)
  },

  onAccountPairRequest: (callback: (prompt: AccountPairRequestPrompt) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, prompt: AccountPairRequestPrompt) =>
      callback(prompt)
    ipcRenderer.on(ACCOUNT_DEVICE_PAIR_REQUEST_CHANNEL, listener)
    return () => ipcRenderer.removeListener(ACCOUNT_DEVICE_PAIR_REQUEST_CHANNEL, listener)
  },

  onAccountPairRequestClosed: (callback: (args: { requestId: string }) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, args: { requestId: string }) =>
      callback(args)
    ipcRenderer.on(ACCOUNT_DEVICE_PAIR_REQUEST_CLOSED_CHANNEL, listener)
    return () => ipcRenderer.removeListener(ACCOUNT_DEVICE_PAIR_REQUEST_CLOSED_CHANNEL, listener)
  },

  answerAccountPairRequest: (answer: AccountPairRequestAnswer): Promise<boolean> =>
    ipcRenderer.invoke(ACCOUNT_DEVICE_ANSWER_CHANNEL, answer),

  listPendingAccountPairRequests: (): Promise<AccountPairRequestPrompt[]> =>
    ipcRenderer.invoke(ACCOUNT_DEVICE_LIST_PENDING_CHANNEL)
} satisfies PreloadApi['mobile']
