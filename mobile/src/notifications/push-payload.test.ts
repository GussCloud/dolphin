import { describe, expect, it } from 'vitest'
import { readDolphinPushPayload } from './push-payload'

describe('readDolphinPushPayload agentState', () => {
  const base = { hostFingerprint: 'fp-1', worktreeId: 'repo::/tmp/w' }

  it.each(['needs-input', 'finished'] as const)('keeps a known %s state', (agentState) => {
    expect(readDolphinPushPayload({ ...base, agentState })?.agentState).toBe(agentState)
  })

  it.each([null, 'paused', 7])('drops an unknown state %s', (agentState) => {
    const payload = readDolphinPushPayload({ ...base, agentState })
    expect(payload).not.toBeNull()
    expect(payload?.agentState).toBeUndefined()
  })
})
