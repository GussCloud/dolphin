import { DEEPSEEK_PROVIDER_ENV_KEY } from './deepseek-claude-provider'
import { deletePlatformEnvKeys } from './platform-env-key-deletion'
import type { TuiAgent } from './tui-agent'

/** The Claude Code CLI billed to a per-account Anthropic API key, inside that account's profile. */
export const CLAUDE_API_TUI_AGENTS = [
  'claude-api',
  'claude-api-agent-teams'
] as const satisfies readonly TuiAgent[]

export type ClaudeApiTuiAgent = (typeof CLAUDE_API_TUI_AGENTS)[number]

export function isClaudeApiTuiAgent(agent: unknown): agent is ClaudeApiTuiAgent {
  return agent === 'claude-api' || agent === 'claude-api-agent-teams'
}

/** Same marker key as DeepSeek: one pane runs one provider. */
export const CLAUDE_API_PROVIDER_ENV_KEY = DEEPSEEK_PROVIDER_ENV_KEY
export const CLAUDE_API_PROVIDER_ENV_VALUE = 'anthropic-api'
/** Non-secret: which API account a pane (resume, relaunch, teammate) is billed to. */
export const CLAUDE_API_ACCOUNT_ENV_KEY = 'DOLPHIN_CLAUDE_API_ACCOUNT'

/**
 * Env that would send the CLI to another credential, endpoint or cloud provider, so it never
 * reaches an API-key launch. ANTHROPIC_API_KEY is absent: the launch sets its own.
 */
export const CLAUDE_API_CONFLICTING_ENV_KEYS: readonly string[] = [
  'ANTHROPIC_AUTH_TOKEN',
  'CLAUDE_CODE_OAUTH_TOKEN',
  'ANTHROPIC_BASE_URL',
  'ANTHROPIC_CUSTOM_HEADERS',
  'ANTHROPIC_UNIX_SOCKET',
  'AWS_BEARER_TOKEN_BEDROCK',
  'ANTHROPIC_BEDROCK_BASE_URL',
  'ANTHROPIC_VERTEX_BASE_URL',
  'ANTHROPIC_VERTEX_PROJECT_ID',
  'ANTHROPIC_FOUNDRY_API_KEY',
  'ANTHROPIC_FOUNDRY_BASE_URL',
  'ANTHROPIC_FOUNDRY_RESOURCE',
  'CLAUDE_CODE_USE_BEDROCK',
  'CLAUDE_CODE_USE_VERTEX',
  'CLAUDE_CODE_USE_FOUNDRY',
  'CLAUDE_CODE_SKIP_BEDROCK_AUTH',
  'CLAUDE_CODE_SKIP_VERTEX_AUTH',
  'CLAUDE_CODE_SKIP_FOUNDRY_AUTH',
  // Why: another provider's model ids (Dolphin started from a DeepSeek pane) would reach
  // api.anthropic.com; generation passes --model and panes use the account profile's settings.
  'ANTHROPIC_MODEL',
  'ANTHROPIC_DEFAULT_OPUS_MODEL',
  'ANTHROPIC_DEFAULT_SONNET_MODEL',
  'ANTHROPIC_DEFAULT_HAIKU_MODEL',
  'ANTHROPIC_SMALL_FAST_MODEL',
  'CLAUDE_CODE_SUBAGENT_MODEL'
]

/**
 * Dolphin's own env an API chat's child must not inherit: the routing that would send the key to
 * another endpoint or cloud (`CLAUDE_API_CONFLICTING_ENV_KEYS`), and `CLAUDE_CODE_ENTRYPOINT`,
 * which a Dolphin started from a Claude Code shell inherits as `cli` and some API organizations
 * refuse; dropped, the SDK applies its own identity. Dolphin never sets either.
 */
export const CLAUDE_API_WITHOUT_INHERITED_ENV_KEYS: readonly string[] = [
  ...CLAUDE_API_CONFLICTING_ENV_KEYS,
  'CLAUDE_CODE_ENTRYPOINT'
]

/** A copy of `env` without `CLAUDE_API_CONFLICTING_ENV_KEYS` (case-insensitive on Windows). */
export function withoutClaudeApiConflictingEnv(
  env: Record<string, string>,
  platform: NodeJS.Platform = process.platform
): Record<string, string> {
  const next = { ...env }
  deletePlatformEnvKeys(next, CLAUDE_API_CONFLICTING_ENV_KEYS, platform)
  return next
}

export function isClaudeApiProviderEnv(
  env: Record<string, string | undefined> | undefined
): boolean {
  return env?.[CLAUDE_API_PROVIDER_ENV_KEY] === CLAUDE_API_PROVIDER_ENV_VALUE
}

export function readClaudeApiAccountEnv(
  env: Record<string, string | undefined> | undefined
): string | null {
  return env?.[CLAUDE_API_ACCOUNT_ENV_KEY]?.trim() || null
}

/** The env an API-key Claude Code process needs; `configDir` is the account profile dir. */
export function buildClaudeApiClaudeEnv(args: {
  apiKey: string
  accountId: string
  configDir: string
}): Record<string, string> {
  return {
    CLAUDE_CONFIG_DIR: args.configDir,
    [CLAUDE_API_PROVIDER_ENV_KEY]: CLAUDE_API_PROVIDER_ENV_VALUE,
    [CLAUDE_API_ACCOUNT_ENV_KEY]: args.accountId,
    ANTHROPIC_API_KEY: args.apiKey
  }
}

/**
 * The env an API-key Agent Team carries: only the non-secret marker and the leader's account, so
 * each teammate spawn reads that account's key fresh. The key itself never enters a team env.
 */
export function buildClaudeApiTeamEnv(accountId: string): Record<string, string> {
  return {
    [CLAUDE_API_PROVIDER_ENV_KEY]: CLAUDE_API_PROVIDER_ENV_VALUE,
    [CLAUDE_API_ACCOUNT_ENV_KEY]: accountId
  }
}
