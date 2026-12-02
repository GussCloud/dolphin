import { describe, expect, it } from 'vitest'
import { CreateParams, CreateSupportParams } from './structured-agent-session-schemas'
import { structuredAgentSessionCreateIntentFingerprint } from './structured-agent-session-create'
import { structuredAgentSessionCreateParams } from '../../../../shared/structured-agent-session-create'

const SESSION_ID = 'claude_11111111_2222_3333_4444_555555555555'

function params(ownCredentials?: 'claude-api') {
  return structuredAgentSessionCreateParams({
    sessionId: SESSION_ID,
    worktree: 'id:repo-1::/repo/dolphin',
    agent: 'claude',
    ...(ownCredentials ? { ownCredentials } : {}),
    randomUuid: () => '00000000-0000-4000-8000-000000000001',
    now: 1_800_000_000_000
  })
}

describe('agentSession.create with own credentials', () => {
  it('fingerprints the credential the way the host recomputes it', () => {
    const api = params('claude-api')
    const plain = params()
    expect(structuredAgentSessionCreateIntentFingerprint(api)).toBe(api.envelope.payloadFingerprint)
    expect(structuredAgentSessionCreateIntentFingerprint(plain)).toBe(
      plain.envelope.payloadFingerprint
    )
    // A retry of an API create can never replay as, or be answered by, a plan create.
    expect(api.envelope.payloadFingerprint).not.toBe(plain.envelope.payloadFingerprint)
  })

  it('accepts own credentials only on a Claude chat', () => {
    expect(CreateParams.safeParse(params('claude-api')).success).toBe(true)
    expect(CreateParams.safeParse({ ...params('claude-api'), agent: 'codex' }).success).toBe(false)
    expect(
      CreateSupportParams.safeParse({
        worktree: 'id:wt',
        agent: 'claude',
        ownCredentials: 'claude-api'
      }).success
    ).toBe(true)
  })

  it('refuses any other credential value instead of ignoring it', () => {
    expect(CreateParams.safeParse({ ...params(), ownCredentials: 'deepseek' }).success).toBe(false)
  })
})
