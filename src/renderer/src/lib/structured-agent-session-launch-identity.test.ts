import { describe, expect, it } from 'vitest'
import { structuredLaunchIdentity } from './structured-agent-session-launch-identity'

describe('structured launch identity', () => {
  it('never lets a claude-api launch join a plan Claude launch in the same workspace', () => {
    expect(structuredLaunchIdentity('wt-1', 'claude', undefined, 'claude-api')).not.toBe(
      structuredLaunchIdentity('wt-1', 'claude')
    )
    const resume = { providerSessionId: 'provider-1' }
    expect(structuredLaunchIdentity('wt-1', 'claude', resume, 'claude-api')).not.toBe(
      structuredLaunchIdentity('wt-1', 'claude', resume)
    )
  })
})
