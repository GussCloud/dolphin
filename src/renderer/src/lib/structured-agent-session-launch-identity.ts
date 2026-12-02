import type { AgentSessionHandleProvider } from '../../../shared/agent-session-provider-handle'
import type {
  StructuredAgentSessionOwnCredentials,
  StructuredAgentSessionResumeSource
} from '../../../shared/structured-agent-session-create'

// Why keyed by agent: one worktree can hold a Claude and a Codex launch at once.
// Why keyed by conversation: a resume must not coalesce onto an unrelated blank launch.
export function structuredLaunchIdentity(
  worktreeId: string,
  agent: AgentSessionHandleProvider,
  resumeFrom?: StructuredAgentSessionResumeSource,
  ownCredentials?: StructuredAgentSessionOwnCredentials
): string {
  // Why the credential names the lane: a `claude-api` chat must never join a plan Claude launch.
  const lane = ownCredentials ?? agent
  return resumeFrom
    ? `${lane}:${worktreeId}:resume:${resumeFrom.providerSessionId}`
    : `${lane}:${worktreeId}`
}
