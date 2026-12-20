// Why two shapes: APNs nests Dolphin's fields under `dolphin` beside `aps`, while FCM
// carries them flat in `data` as strings. Both reach JS as the notification's
// `content.data`, so the reader accepts either and coerces the numeric fields.
export type DolphinPushPayload = {
  readonly kind?: 'alert' | 'dismiss'
  readonly hostFingerprint: string
  readonly notificationId?: string
  readonly notificationSeq?: number
  readonly notificationEpoch?: string
  readonly paneKey?: string
  readonly worktreeId?: string
  /** Gateway-forwarded agent state; `needs-input` means the agent waits on the user. */
  readonly agentState?: 'needs-input' | 'finished'
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function readSeq(value: unknown): number | undefined {
  const raw = typeof value === 'number' ? value : Number(readString(value))
  return Number.isFinite(raw) ? raw : undefined
}

export function readDolphinPushPayload(data: unknown): DolphinPushPayload | null {
  if (!data || typeof data !== 'object') {
    return null
  }
  const nested = (data as { dolphin?: unknown }).dolphin
  const record = (nested && typeof nested === 'object' ? nested : data) as Record<string, unknown>
  // The fingerprint is what makes this a gateway push; locally scheduled data never has one.
  const hostFingerprint = readString(record.hostFingerprint)
  if (!hostFingerprint) {
    return null
  }
  return {
    hostFingerprint,
    ...(record.kind === 'dismiss' || record.kind === 'alert' ? { kind: record.kind } : {}),
    notificationId: readString(record.notificationId),
    notificationSeq: readSeq(record.notificationSeq),
    notificationEpoch: readString(record.notificationEpoch),
    paneKey: readString(record.paneKey),
    worktreeId: readString(record.worktreeId),
    ...(record.agentState === 'needs-input' || record.agentState === 'finished'
      ? { agentState: record.agentState }
      : {})
  }
}
