import { hashAgentLaunchToken } from '../../shared/agent-launch-token-hash'
import { createOsc133CommandFinishedScanner } from '../../shared/terminal-osc133-command-finished'

/** The sha256 of a session's spawn launch token, retired once the launched command finishes. */
export type SessionLaunchTokenProof = {
  readonly hash: string | null
  observeOutput: (data: string) => void
}

/** The daemon Session that owns a proof; named narrowly so callers need not import Session. */
export type LaunchTokenProofOwner = { readonly incarnationId: string }

// Keyed by the Session instance so the proof lives and dies with that process generation.
const proofBySession = new WeakMap<LaunchTokenProofOwner, SessionLaunchTokenProof>()

/** Keeps only the hash; the raw token never leaves the spawn env. */
export function createSessionLaunchTokenProof(
  env: Record<string, string> | undefined
): SessionLaunchTokenProof {
  let hash = hashAgentLaunchToken(env?.DOLPHIN_AGENT_LAUNCH_TOKEN)
  // Why: the token stays in the shell env, so a command run after the agent exits would inherit it.
  // Same rule as main's retirePtyAgentLaunchAuthority, but here it survives an app restart.
  const commandFinished = createOsc133CommandFinishedScanner(() => {
    hash = null
  })
  return {
    get hash() {
      return hash
    },
    observeOutput: (data) => {
      if (hash !== null) {
        commandFinished.scan(data)
      }
    }
  }
}

export function bindSessionLaunchTokenProof(
  session: LaunchTokenProofOwner,
  proof: SessionLaunchTokenProof
): void {
  proofBySession.set(session, proof)
}

export function getSessionLaunchTokenHash(session: LaunchTokenProofOwner): string | null {
  return proofBySession.get(session)?.hash ?? null
}
