import { createHash, timingSafeEqual } from 'node:crypto'

const AGENT_LAUNCH_TOKEN_MAX_LENGTH = 128
const AGENT_LAUNCH_TOKEN_HASH_PATTERN = /^[0-9a-f]{64}$/

/** Hex sha256 of a bounded launch token; null for anything that could not be a minted token. */
export function hashAgentLaunchToken(token: unknown): string | null {
  if (typeof token !== 'string') {
    return null
  }
  const trimmed = token.trim()
  if (trimmed.length === 0 || trimmed.length > AGENT_LAUNCH_TOKEN_MAX_LENGTH) {
    return null
  }
  return createHash('sha256').update(trimmed).digest('hex')
}

export function isAgentLaunchTokenHash(value: unknown): value is string {
  return typeof value === 'string' && AGENT_LAUNCH_TOKEN_HASH_PATTERN.test(value)
}

/** Constant-time check that `token` hashes to `expectedHash`. */
export function agentLaunchTokenMatchesHash(token: unknown, expectedHash: string): boolean {
  const actual = hashAgentLaunchToken(token)
  if (actual === null || !isAgentLaunchTokenHash(expectedHash)) {
    return false
  }
  return timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expectedHash, 'hex'))
}
