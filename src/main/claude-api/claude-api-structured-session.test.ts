import { describe, expect, it, vi } from 'vitest'
import type {
  AgentSessionExecutionLocation,
  AgentSessionRecord
} from '../../shared/agent-session-record'
import { CLAUDE_API_CONFLICTING_ENV_KEYS } from '../../shared/claude-api-provider'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host'
import type { ClaudeManagedAccount } from '../../shared/managed-account-types'
import type { AgentSessionJournalIdentity } from '../../shared/agent-session-journal-types'
import { agentSessionRecordFixture } from '../../shared/agent-session-record.test-fixture'
import { createClaudeStructuredLaunchResolver } from '../claude/claude-structured-launch-resolution'
import { createClaudeModelCatalogProbe } from '../claude/claude-model-catalog-probe'
import type { discoverModelsLocal } from '../text-generation/commit-message-model-discovery'
import { isAgentSessionPreSpawnError } from '../native-chat/agent-session-wire/structured-agent-session-adapter'
import type { ClaudeManagedAccountGateSettings } from '../native-chat/claude-structured-managed-account-support'
import { resolveStructuredAgentSessionCreateSupport } from '../native-chat/structured-agent-session-create-support'
import {
  CLAUDE_API_MISSING_KEY_MESSAGE,
  CLAUDE_API_SSH_UNSUPPORTED_MESSAGE,
  CLAUDE_API_WSL_UNSUPPORTED_MESSAGE,
  type ClaudeApiLaunchDeps
} from './claude-api-launch'
import {
  CLAUDE_API_ACCOUNT_GONE_MESSAGE,
  CLAUDE_API_NO_ACCOUNT_MESSAGE
} from './claude-api-launch-account'
import {
  CLAUDE_API_CHAT_PROFILE_MOVED_MESSAGE,
  CLAUDE_API_RESUME_OUTSIDE_ACCOUNT_MESSAGE,
  assertClaudeApiAdoptionInAccountProfile,
  prepareClaudeApiStructuredLaunchEnvForRecord,
  resolveClaudeApiStructuredCreateAccount
} from './claude-api-structured-session'

vi.mock('electron', () => ({ app: { getPath: () => '/user-data' } }))

const KEY = 'sk-ant-fake-key-for-tests-0123456789'

function apiAccount(id: string): ClaudeManagedAccount {
  return {
    id,
    email: '',
    authMethod: 'api-key',
    managedAuthPath: `/managed/${id}`,
    managedAuthRuntime: 'host',
    createdAt: 1,
    updatedAt: 1,
    lastAuthenticatedAt: 1
  }
}

const PLAN: ClaudeManagedAccount = {
  ...apiAccount('plan1'),
  email: 'plan@example.com',
  authMethod: 'subscription-oauth'
}

const LOCAL: AgentSessionExecutionLocation = {
  executionHostId: LOCAL_EXECUTION_HOST_ID,
  wslDistro: null,
  workspaceId: 'workspace-1',
  workspaceKind: 'git-worktree'
}

function launchDeps(overrides: Partial<ClaudeApiLaunchDeps> = {}): ClaudeApiLaunchDeps {
  return {
    readApiKey: () => KEY,
    configDirFor: (account) => `/profiles/${account.id}/config`,
    holdsSession: () => false,
    worktreeSource: () => null,
    prepareProfile: vi.fn(async () => undefined),
    ...overrides
  }
}

function apiRecord(overrides: Partial<AgentSessionRecord> = {}): AgentSessionRecord {
  return {
    ...agentSessionRecordFixture(),
    accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: '/profiles/api1/config' },
    claudeApiAccountId: 'api1',
    ...overrides
  }
}

const IDENTITY: AgentSessionJournalIdentity = {
  sessionId: 'session-alpha-1',
  workspaceId: 'workspace-1',
  hostId: LOCAL_EXECUTION_HOST_ID,
  agent: 'claude',
  providerHandle: { kind: 'claude', sessionId: 'provider-session-alpha-1', leafUuid: null }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** The active host account is the API account: plain structured Claude is refused there. */
const API_ACTIVE_GATE: ClaudeManagedAccountGateSettings = {
  claudeManagedAccounts: [apiAccount('api1'), PLAN],
  activeClaudeManagedAccountId: 'api1',
  activeClaudeManagedAccountIdsByRuntime: { host: 'api1', wsl: {} }
}

const AMBIENT_ENV = {
  PATH: '/usr/bin',
  HOME: '/home/user',
  ANTHROPIC_API_KEY: 'sk-ant-ambient-other-key',
  ANTHROPIC_AUTH_TOKEN: 'plan-oauth-token',
  CLAUDE_CODE_OAUTH_TOKEN: 'plan-oauth-token',
  ANTHROPIC_BASE_URL: 'https://proxy.example',
  CLAUDE_CODE_USE_BEDROCK: '1'
}

function resolverFor(
  value: AgentSessionRecord,
  options: {
    settings?: Parameters<typeof prepareClaudeApiStructuredLaunchEnvForRecord>[1]
    deps?: ClaudeApiLaunchDeps
    withApiEnv?: boolean
  } = {}
) {
  const settings = options.settings ?? { claudeManagedAccounts: [apiAccount('api1'), PLAN] }
  return createClaudeStructuredLaunchResolver({
    store: { getRecord: () => value },
    resolveWorkspacePath: async (id) => `/repos/${id}`,
    resolveCommand: () => '/usr/local/bin/claude',
    resolveInheritedEnv: async () => ({ ...AMBIENT_ENV }),
    // The plan's overlay must never reach an API chat.
    resolveEnv: () => ({ PLAN_ONLY_SETTING: '1' }),
    resolveAuthPolicy: () => ({ stripAuthEnv: false }),
    readManagedAccountGate: () => API_ACTIVE_GATE,
    hasTranscript: async () => false,
    ...(options.withApiEnv === false
      ? {}
      : {
          prepareClaudeApiLaunchEnv: (record) =>
            prepareClaudeApiStructuredLaunchEnvForRecord(
              record,
              settings,
              options.deps ?? launchDeps()
            ),
          resolveClaudeApiEnv: () => ({ API_AGENT_SETTING: '1', ANTHROPIC_BASE_URL: 'https://x' })
        })
  })
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected a rejection')
}

describe('claude-api structured launch', () => {
  it("runs in the account's profile with its key and none of the plan's or ambient auth", async () => {
    const launch = await resolverFor(apiRecord())({
      identity: IDENTITY
    })
    expect(launch.claudeConfigDir).toBe('/profiles/api1/config')
    expect(launch.env).toMatchObject({
      CLAUDE_CONFIG_DIR: '/profiles/api1/config',
      ANTHROPIC_API_KEY: KEY,
      DOLPHIN_CLAUDE_PROVIDER: 'anthropic-api',
      DOLPHIN_CLAUDE_API_ACCOUNT: 'api1',
      API_AGENT_SETTING: '1'
    })
    for (const key of [
      'ANTHROPIC_AUTH_TOKEN',
      'CLAUDE_CODE_OAUTH_TOKEN',
      'ANTHROPIC_BASE_URL',
      'CLAUDE_CODE_USE_BEDROCK',
      'PLAN_ONLY_SETTING',
      // Dolphin never picks the billing marker; the SDK names itself.
      'CLAUDE_CODE_ENTRYPOINT'
    ]) {
      expect(launch.env).not.toHaveProperty(key)
    }
  })

  it('drops an inherited CLAUDE_CODE_ENTRYPOINT for an API chat only, never setting one', async () => {
    const inherited = { ...AMBIENT_ENV, CLAUDE_CODE_ENTRYPOINT: 'cli' }
    const api = await createClaudeStructuredLaunchResolver({
      store: { getRecord: () => apiRecord() },
      resolveWorkspacePath: async (id) => `/repos/${id}`,
      resolveCommand: () => '/usr/local/bin/claude',
      resolveInheritedEnv: async () => ({ ...inherited }),
      resolveAuthPolicy: () => ({ stripAuthEnv: false }),
      hasTranscript: async () => false,
      prepareClaudeApiLaunchEnv: (record) =>
        prepareClaudeApiStructuredLaunchEnvForRecord(
          record,
          { claudeManagedAccounts: [apiAccount('api1')] },
          launchDeps()
        )
    })({ identity: IDENTITY })
    expect(api.env).not.toHaveProperty('CLAUDE_CODE_ENTRYPOINT')
    expect(api.withoutInheritedEnvKeys).toEqual([
      ...CLAUDE_API_CONFLICTING_ENV_KEYS,
      'CLAUDE_CODE_ENTRYPOINT'
    ])

    const { claudeApiAccountId: _account, ...plain } = apiRecord({
      accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: '/home/user/.claude' }
    })
    const plan = await createClaudeStructuredLaunchResolver({
      store: { getRecord: () => plain },
      resolveWorkspacePath: async (id) => `/repos/${id}`,
      resolveCommand: () => '/usr/local/bin/claude',
      resolveInheritedEnv: async () => ({ ...inherited }),
      resolveAuthPolicy: () => ({ stripAuthEnv: false }),
      hasTranscript: async () => false
    })({ identity: IDENTITY })
    expect(plan.env?.CLAUDE_CODE_ENTRYPOINT).toBe('cli')
    expect(plan).not.toHaveProperty('withoutInheritedEnvKeys')
    expect(api.ownCredentials).toBe(true)
    expect(plan).not.toHaveProperty('ownCredentials')
  })

  it('refuses before spawning when the account has no key', async () => {
    const error = await rejection(
      resolverFor(apiRecord(), { deps: launchDeps({ readApiKey: () => null }) })({
        identity: IDENTITY
      })
    )
    expect(isAgentSessionPreSpawnError(error)).toBe(true)
    expect(messageOf(error)).toBe(CLAUDE_API_MISSING_KEY_MESSAGE)
  })

  it('refuses a resume whose account was removed instead of billing another one', async () => {
    const error = await rejection(
      resolverFor(apiRecord(), {
        settings: { claudeManagedAccounts: [apiAccount('api2'), PLAN] }
      })({ identity: IDENTITY })
    )
    expect(isAgentSessionPreSpawnError(error)).toBe(true)
    expect(messageOf(error)).toBe(CLAUDE_API_ACCOUNT_GONE_MESSAGE)
  })

  it('refuses when the account no longer owns the pinned profile', async () => {
    const error = await rejection(
      resolverFor(apiRecord({ accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: '/old' } }))({
        identity: IDENTITY
      })
    )
    expect(messageOf(error)).toBe(CLAUDE_API_CHAT_PROFILE_MOVED_MESSAGE)
  })

  it('refuses when this process cannot prepare API accounts', async () => {
    const error = await rejection(
      resolverFor(apiRecord(), { withApiEnv: false })({
        identity: IDENTITY
      })
    )
    expect(isAgentSessionPreSpawnError(error)).toBe(true)
  })

  it('still refuses a plain Claude chat while an API account is the active host account', async () => {
    const { claudeApiAccountId: _account, ...plain } = apiRecord({
      accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: '/home/user/.claude' }
    })
    const error = await rejection(
      resolverFor(plain)({
        identity: IDENTITY
      })
    )
    expect(isAgentSessionPreSpawnError(error)).toBe(true)
    expect(messageOf(error)).toMatch(/not offered under the active managed Claude account/)
  })
})

describe('claude-api structured create', () => {
  const settings = { claudeManagedAccounts: [apiAccount('api1'), apiAccount('api2'), PLAN] }

  it('bills the default API account and pins its profile', async () => {
    await expect(
      resolveClaudeApiStructuredCreateAccount(
        {
          location: LOCAL,
          workspacePath: '/repos/workspace-1',
          settings: { ...settings, claudeApiDefaultAccountId: 'api2' }
        },
        launchDeps()
      )
    ).resolves.toEqual({ accountId: 'api2', configDir: '/profiles/api2/config' })
  })

  it('bills the account whose profile holds an adopted transcript', async () => {
    await expect(
      resolveClaudeApiStructuredCreateAccount(
        {
          location: LOCAL,
          workspacePath: '/repos/workspace-1',
          settings: { ...settings, claudeApiDefaultAccountId: 'api1' },
          resumeSessionId: 'provider-session'
        },
        launchDeps({ holdsSession: (dir) => dir === '/profiles/api2/config' })
      )
    ).resolves.toEqual({ accountId: 'api2', configDir: '/profiles/api2/config' })
  })

  it('refuses with no API account, no key, SSH or WSL', async () => {
    const base = { location: LOCAL, workspacePath: '/repos/workspace-1' }
    await expect(
      resolveClaudeApiStructuredCreateAccount(
        { ...base, settings: { claudeManagedAccounts: [PLAN] } },
        launchDeps()
      )
    ).rejects.toThrow(CLAUDE_API_NO_ACCOUNT_MESSAGE)
    await expect(
      resolveClaudeApiStructuredCreateAccount(
        { ...base, settings: { claudeManagedAccounts: [apiAccount('api1')] } },
        launchDeps({ readApiKey: () => '' })
      )
    ).rejects.toThrow(CLAUDE_API_MISSING_KEY_MESSAGE)
    await expect(
      resolveClaudeApiStructuredCreateAccount(
        {
          ...base,
          location: { ...LOCAL, executionHostId: 'ssh:box' },
          settings: { claudeManagedAccounts: [apiAccount('api1')] }
        },
        launchDeps()
      )
    ).rejects.toThrow(CLAUDE_API_SSH_UNSUPPORTED_MESSAGE)
    await expect(
      resolveClaudeApiStructuredCreateAccount(
        {
          ...base,
          location: { ...LOCAL, wslDistro: 'Ubuntu' },
          settings: { claudeManagedAccounts: [apiAccount('api1')] }
        },
        launchDeps()
      )
    ).rejects.toThrow(CLAUDE_API_WSL_UNSUPPORTED_MESSAGE)
  })

  it('refuses to adopt a transcript stored outside the account profile', () => {
    expect(() =>
      assertClaudeApiAdoptionInAccountProfile('/home/user/.claude', {
        accountId: 'api1',
        configDir: '/profiles/api1/config'
      })
    ).toThrow(CLAUDE_API_RESUME_OUTSIDE_ACCOUNT_MESSAGE)
  })
})

describe('claude-api structured create support', () => {
  function support(ownCredentials?: 'claude-api', agent: 'claude' | 'codex' = 'claude') {
    return resolveStructuredAgentSessionCreateSupport({
      agent,
      ...(ownCredentials ? { ownCredentials } : {}),
      location: LOCAL,
      adapterSupportsCreate: true,
      getSettings: () => API_ACTIVE_GATE
    })
  }

  it('admits an API chat where a plain Claude chat is refused', () => {
    expect(support()).toEqual({ supported: false, reason: 'wsl' })
    expect(support('claude-api')).toEqual({ supported: true })
  })

  it('never admits own credentials on a Codex chat', () => {
    expect(support('claude-api', 'codex')).toEqual({ supported: false, reason: 'agent' })
  })
})

describe('claude-api model catalog', () => {
  it("lists an API chat's models under its account, not the plan login", async () => {
    let listedEnv: NodeJS.ProcessEnv | undefined
    const discover = vi.fn<typeof discoverModelsLocal>(async (input) => {
      listedEnv = input.env
      return {
        success: true,
        capability: {
          id: 'claude',
          label: 'Claude',
          modelSource: 'dynamic',
          defaultModelId: 'sonnet',
          models: []
        },
        models: [{ id: 'sonnet', label: 'Sonnet', isDefault: true }],
        defaultModelId: 'sonnet',
        catalogOrigin: 'probe'
      }
    })
    const probe = createClaudeModelCatalogProbe({
      resolveCommand: () => '/usr/local/bin/claude',
      resolveInheritedEnv: async () => ({ ...AMBIENT_ENV }),
      resolveAuthPolicy: () => ({ stripAuthEnv: false }),
      prepareClaudeApiLaunchEnv: (record) =>
        prepareClaudeApiStructuredLaunchEnvForRecord(
          record,
          { claudeManagedAccounts: [apiAccount('api1')] },
          launchDeps()
        ),
      discover
    })
    await probe('/profiles/api1/config', apiRecord())
    expect(listedEnv).toMatchObject({
      CLAUDE_CONFIG_DIR: '/profiles/api1/config',
      ANTHROPIC_API_KEY: KEY
    })
    expect(listedEnv).not.toHaveProperty('ANTHROPIC_AUTH_TOKEN')
    expect(listedEnv).not.toHaveProperty('CLAUDE_CODE_OAUTH_TOKEN')
  })
})
