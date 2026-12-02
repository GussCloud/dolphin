import { describe, expect, it } from 'vitest'
import { claudeInitializationAuthError } from './claude-structured-init-proof'

describe('claudeInitializationAuthError', () => {
  it('admits an API-key session, which reports a key and no OAuth token', () => {
    // Captured from Claude Code 2.1.334 (SDK 0.3.251 initializationResult()).
    expect(
      claudeInitializationAuthError({
        account: {
          tokenSource: 'none',
          apiKeySource: 'ANTHROPIC_API_KEY',
          apiProvider: 'firstParty'
        }
      })
    ).toBeNull()
  })

  it('refuses a session with neither an OAuth token nor an API key', () => {
    for (const account of [
      { tokenSource: 'none', apiKeySource: 'none', apiProvider: 'firstParty' },
      { tokenSource: 'none', apiProvider: 'firstParty' }
    ]) {
      expect(claudeInitializationAuthError({ account })?.message).toMatch(/not signed in/)
    }
  })

  it('admits an OAuth session', () => {
    expect(claudeInitializationAuthError({ account: { tokenSource: 'claude.ai' } })).toBeNull()
  })
})
