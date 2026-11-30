/** A phone on the signed-in Dolphin account asking this desktop for a pairing offer. */
export type AccountPairRequestPrompt = {
  requestId: string
  phoneLabel: string
  accountEmail: string | null
  /** Epoch ms after which the cloud refuses an answer. */
  expiresAt: number
}

export type AccountPairRequestAnswer = {
  requestId: string
  approve: boolean
}

export const ACCOUNT_DEVICE_PAIR_REQUEST_CHANNEL = 'accountDevices:pairRequest'
export const ACCOUNT_DEVICE_PAIR_REQUEST_CLOSED_CHANNEL = 'accountDevices:pairRequestClosed'
export const ACCOUNT_DEVICE_ANSWER_CHANNEL = 'accountDevices:answerPairRequest'
export const ACCOUNT_DEVICE_LIST_PENDING_CHANNEL = 'accountDevices:listPendingPairRequests'
