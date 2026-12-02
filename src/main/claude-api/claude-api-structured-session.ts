import type {
  AgentSessionExecutionLocation,
  AgentSessionRecord
} from '../../shared/agent-session-record'
import { CLAUDE_API_ACCOUNT_ENV_KEY } from '../../shared/claude-api-provider'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host'
import {
  prepareClaudeApiLaunch,
  type ClaudeApiLaunchDeps,
  type ClaudeApiLaunchRequest
} from './claude-api-launch'

type ClaudeApiStructuredSettings = ClaudeApiLaunchRequest['settings']

export const CLAUDE_API_CHAT_PROFILE_MOVED_MESSAGE =
  "This chat's API account now uses a different profile, so its conversation cannot continue there. Start a new chat."

/** The API account a structured `claude-api` chat bills, and the profile it runs in. */
export type ClaudeApiStructuredAccount = { accountId: string; configDir: string }

function launchTarget(location: AgentSessionExecutionLocation): {
  connectionId: string | null
  target: ClaudeApiLaunchRequest['target']
} {
  return {
    // Why any non-local host counts: the key may not leave this machine, whatever carries it.
    connectionId:
      location.executionHostId === LOCAL_EXECUTION_HOST_ID ? null : location.executionHostId,
    target: location.wslDistro ? { runtime: 'wsl', wslDistro: location.wslDistro } : {}
  }
}

/**
 * The account a new chat bills, by the PTY launch's order minus the pane step: the profile holding
 * an adopted transcript, the workspace pin, the default, the single account. Reads the key so a
 * chat with no usable key is refused before anything is created; the key itself is dropped here.
 */
export async function resolveClaudeApiStructuredCreateAccount(
  input: {
    location: AgentSessionExecutionLocation
    workspacePath: string
    settings: ClaudeApiStructuredSettings
    resumeSessionId?: string
  },
  deps?: ClaudeApiLaunchDeps
): Promise<ClaudeApiStructuredAccount> {
  const env = await prepareClaudeApiLaunch(
    {
      ...launchTarget(input.location),
      settings: input.settings,
      launchEnv: undefined,
      command: undefined,
      ...(input.resumeSessionId ? { resumeSessionId: input.resumeSessionId } : {}),
      launch: { worktreeId: input.location.workspaceId, workspacePath: input.workspacePath }
    },
    deps
  )
  return { accountId: env[CLAUDE_API_ACCOUNT_ENV_KEY]!, configDir: env.CLAUDE_CONFIG_DIR! }
}

/**
 * The env one acquisition of an existing chat needs: always the account the record pinned (the
 * pane step of the PTY order), never a re-resolved one, so a resume bills the budget it started on.
 * Throws when the account is gone, has no key, or no longer owns the pinned profile.
 */
export async function prepareClaudeApiStructuredLaunchEnv(
  input: {
    account: ClaudeApiStructuredAccount
    location: AgentSessionExecutionLocation
    settings: ClaudeApiStructuredSettings
  },
  deps?: ClaudeApiLaunchDeps
): Promise<Record<string, string>> {
  const env = await prepareClaudeApiLaunch(
    {
      ...launchTarget(input.location),
      settings: input.settings,
      launchEnv: { [CLAUDE_API_ACCOUNT_ENV_KEY]: input.account.accountId },
      command: undefined,
      launch: { worktreeId: input.location.workspaceId }
    },
    deps
  )
  if (env.CLAUDE_CONFIG_DIR !== input.account.configDir) {
    throw new Error(CLAUDE_API_CHAT_PROFILE_MOVED_MESSAGE)
  }
  return env
}

/** `prepareClaudeApiStructuredLaunchEnv` for a stored chat; refuses a record that names no account. */
export function prepareClaudeApiStructuredLaunchEnvForRecord(
  record: Pick<AgentSessionRecord, 'claudeApiAccountId' | 'accountHome' | 'location'>,
  settings: ClaudeApiStructuredSettings,
  deps?: ClaudeApiLaunchDeps
): Promise<Record<string, string>> {
  if (!record.claudeApiAccountId || record.accountHome.variable !== 'CLAUDE_CONFIG_DIR') {
    return Promise.reject(new Error('This chat is not billed to a Claude API account.'))
  }
  return prepareClaudeApiStructuredLaunchEnv(
    {
      account: { accountId: record.claudeApiAccountId, configDir: record.accountHome.path },
      location: record.location,
      settings
    },
    deps
  )
}

export const CLAUDE_API_RESUME_OUTSIDE_ACCOUNT_MESSAGE =
  'This conversation was not saved by a Claude API account, so it cannot continue on one.'

/** An adopted transcript must live in the account's own profile; any other home bills another login. */
export function assertClaudeApiAdoptionInAccountProfile(
  adoptedAccountHomePath: string,
  account: ClaudeApiStructuredAccount
): void {
  if (adoptedAccountHomePath !== account.configDir) {
    throw new Error(CLAUDE_API_RESUME_OUTSIDE_ACCOUNT_MESSAGE)
  }
}
