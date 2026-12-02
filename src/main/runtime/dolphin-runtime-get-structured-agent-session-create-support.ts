// @ts-nocheck -- mechanically split from DolphinRuntimeService; behavior is covered by AST equivalence and characterization tests.
import { DolphinRuntimeWithGetWorktreePs } from './dolphin-runtime-get-worktree-ps'
import { supportsCodexStructuredLocation } from '../codex/codex-structured-location-support'
import { supportsClaudeStructuredLocation } from '../claude/claude-structured-location-support'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/structured-agent-session-registry'
import { resolveStructuredAgentSessionCreateSupport } from '../native-chat/structured-agent-session-create-support'
import {
  resolveCommittedStructuredAgentSessionAdoptionIntent,
  resolveStructuredAgentSessionAdoptionForCreate
} from './structured-agent-session-create-adoption'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host'
import { getLocalProjectWorktreeGitOptions } from '../project-runtime-git-options'
import type { AgentSessionAttachParams } from '../native-chat/agent-session-wire/structured-agent-session-attach'
import { resolveTuiAgentLaunchEnv } from '../../shared/tui-agent-launch-defaults'
import {
  resolveStructuredClaudeAccountHomePath,
  resolveStructuredCodexAccountHomePath
} from './structured-agent-account-home'
import { resolveStructuredLaunchSeedOptions } from '../../shared/native-chat-session-option-defaults'
import { hasPersistedStructuredAgentSessionStore as hasPersistedStructuredAgentSessionStoreOnDisk } from './structured-agent-session-runtime'
import { getProfileUserDataPath } from '../dolphin-profiles/profile-storage-paths'
import { parseWslUncPath } from '../../shared/wsl-paths'
import { parseWorkspaceKey } from '../../shared/workspace-scope'
import type { StructuredAgentSessionOwnCredentials } from '../../shared/structured-agent-session-create'
import {
  assertClaudeApiAdoptionInAccountProfile,
  resolveClaudeApiStructuredCreateAccount,
  type ClaudeApiStructuredAccount
} from '../claude-api/claude-api-structured-session'

export class DolphinRuntimeWithGetStructuredAgentSessionCreateSupport extends DolphinRuntimeWithGetWorktreePs {
  async getStructuredAgentSessionCreateSupport(
    worktreeSelector: string,
    agent: 'claude' | 'codex',
    ownCredentials?: StructuredAgentSessionOwnCredentials
  ): Promise<{ supported: boolean; reason?: 'agent' | 'remote' | 'wsl' }> {
    const location = await this.resolveStructuredAgentSessionLocation(worktreeSelector)
    return resolveStructuredAgentSessionCreateSupport({
      agent,
      ...(ownCredentials ? { ownCredentials } : {}),
      location,
      adapterSupportsCreate:
        agent === 'claude'
          ? supportsClaudeStructuredLocation(location)
          : supportsCodexStructuredLocation(location),
      getSettings: () => this.requireStore().getSettings()
    })
  }

  protected async resolveStructuredAgentSessionLocation(worktreeSelector: string) {
    const target = await this.resolveRuntimeFileTarget(worktreeSelector)
    const repo = this.store?.getRepo(target.worktree.repoId)
    const folderScope = parseWorkspaceKey(target.worktree.id)
    const folderWorkspace = folderScope?.type === 'folder'
    // WSL routing describes *this* machine; no remote or runtime host may inherit
    // it. Both branches key on executionHostId: the target no longer carries a
    // connectionId, which used to spell remote, unresolved and local alike.
    const isLocalHost = target.executionHostId === LOCAL_EXECUTION_HOST_ID
    const configuredWslDistro =
      repo && isLocalHost
        ? (getLocalProjectWorktreeGitOptions(this.requireStore(), repo).wslDistro ?? null)
        : null
    // Folder workspaces have no repo Git options, so a WSL UNC path is the only
    // durable signal that native Windows structured Codex cannot safely use it.
    const wslDistro =
      configuredWslDistro ??
      (folderWorkspace && isLocalHost
        ? (parseWslUncPath(target.worktree.path)?.distro ?? null)
        : null)
    return {
      executionHostId: target.executionHostId,
      wslDistro,
      workspaceId: target.worktree.id,
      workspaceKind: folderWorkspace ? ('folder' as const) : ('git-worktree' as const)
    }
  }

  /** Where a structured chat here would run, when that is a directory on this machine. */
  async resolveStructuredAgentSessionLocalWorkspacePath(worktreeSelector: string) {
    const location = await this.resolveStructuredAgentSessionLocation(worktreeSelector)
    if (location.executionHostId !== LOCAL_EXECUTION_HOST_ID || location.wslDistro) {
      return null
    }
    return (await this.resolveRuntimeFileTarget(worktreeSelector)).worktree.path
  }

  async resolveStructuredAgentSessionCreateIntent(input: {
    envelope: { sessionId: string; clientOperationId: string }
    worktree: string
    agent: 'claude' | 'codex'
    callerKey?: string
    resumeFrom?: { providerSessionId: string }
    ownCredentials?: StructuredAgentSessionOwnCredentials
  }): Promise<AgentSessionAttachParams> {
    if (input.agent === 'claude' && input.ownCredentials === 'claude-api') {
      // The API account's profile is the chat's home for its whole life; the record keeps the
      // account id so every acquisition reads that account's key and nothing else.
      return this.resolveStructuredAgentSessionIntent(input, ({ workspacePath, location }) =>
        resolveClaudeApiStructuredCreateAccount({
          location,
          workspacePath,
          settings: this.requireStore().getSettings(),
          ...(input.resumeFrom ? { resumeSessionId: input.resumeFrom.providerSessionId } : {})
        })
      )
    }
    if (input.ownCredentials) {
      throw new Error('structured_agent_session_unsupported')
    }
    if (input.agent === 'claude') {
      return this.resolveStructuredAgentSessionIntent(
        input,
        async ({ workspacePath, launchEnv, location }) =>
          // Why: a worktree-pinned account owns the chat's home for its whole life; the record
          // keeps this path and every acquisition re-materializes it.
          (!location.wslDistro &&
            (await this.prepareClaudeWorktreeAccountHomeFn?.({
              worktreeId: location.workspaceId,
              workspacePath
            }))) ||
          resolveStructuredClaudeAccountHomePath({
            launchEnv,
            wslDistro: location.wslDistro,
            getClaudeConfigDirectory: (target) => this.accounts.getClaudeConfigDirectory(target)
          })
      )
    }
    return this.resolveStructuredAgentSessionIntent(
      input,
      ({ workspacePath, launchEnv, location }) =>
        resolveStructuredCodexAccountHomePath({
          launchEnv,
          resolveLaunchHome: this.prepareCodexStructuredLaunchFn,
          workspacePath,
          worktreeId: location.workspaceId
        })
    )
  }

  /**
   * The account home a structured launch for this agent would pin right now,
   * for reads that have no session record to answer from (the model catalog).
   * Same resolver as the create intent above — never a second copy.
   */
  async resolveStructuredAgentAccountHome(
    agent: 'claude' | 'codex'
  ): Promise<{ variable: 'CLAUDE_CONFIG_DIR' | 'CODEX_HOME'; path: string }> {
    const launchEnv = resolveTuiAgentLaunchEnv(
      agent,
      this.requireStore().getSettings().agentDefaultEnv
    )
    if (agent === 'claude') {
      return {
        variable: 'CLAUDE_CONFIG_DIR',
        path: resolveStructuredClaudeAccountHomePath({
          launchEnv,
          wslDistro: null,
          getClaudeConfigDirectory: (target) => this.accounts.getClaudeConfigDirectory(target)
        })
      }
    }
    return {
      variable: 'CODEX_HOME',
      // Read-only resolver, never launch prep: a picker mount or discovery read
      // must not sync homes, start bridges, or clear an account selection.
      // No worktree here, so a worktree pin is not applied to this catalog read.
      path: await resolveStructuredCodexAccountHomePath({
        launchEnv,
        resolveLaunchHome: this.resolveCodexStructuredLaunchHomeFn,
        workspacePath: ''
      })
    }
  }

  protected async resolveStructuredAgentSessionIntent(
    input: {
      envelope: { sessionId: string; clientOperationId: string }
      worktree: string
      agent: 'claude' | 'codex'
      callerKey?: string
      resumeFrom?: { providerSessionId: string }
      ownCredentials?: StructuredAgentSessionOwnCredentials
    },
    resolveAccountHomePath: (context: {
      workspacePath: string
      launchEnv: NodeJS.ProcessEnv
      location: {
        executionHostId: string
        wslDistro: string | null
        workspaceId: string
        workspaceKind: 'folder' | 'git-worktree'
      }
    }) => string | ClaudeApiStructuredAccount | Promise<string | ClaudeApiStructuredAccount>
  ): Promise<AgentSessionAttachParams> {
    const support = await this.getStructuredAgentSessionCreateSupport(
      input.worktree,
      input.agent,
      input.ownCredentials
    )
    if (!support.supported) {
      throw new Error('structured_agent_session_unsupported')
    }
    const settings = this.requireStore().getSettings()
    const launchEnv = resolveTuiAgentLaunchEnv(input.agent, settings.agentDefaultEnv)
    const options = resolveStructuredLaunchSeedOptions(
      settings.nativeChatSessionOptions,
      input.agent
    )
    const location = await this.resolveStructuredAgentSessionLocation(input.worktree)
    const workspacePath = (await this.resolveRuntimeFileTarget(input.worktree)).worktree.path
    const host = getStructuredAgentSessionHost()
    const committedReplay = resolveCommittedStructuredAgentSessionAdoptionIntent({
      host,
      ...input,
      location,
      ...(options ? { options } : {})
    })
    if (committedReplay) {
      return committedReplay
    }
    const selectedAccountHome = await resolveAccountHomePath({
      workspacePath,
      launchEnv,
      location
    })
    const claudeApiAccount = typeof selectedAccountHome === 'string' ? null : selectedAccountHome
    const selectedAccountHomePath = claudeApiAccount
      ? claudeApiAccount.configDir
      : selectedAccountHome
    // Adopting pins the account home to wherever the conversation actually lives, which is not
    // necessarily the one a fresh create would pick: Codex resolves its rollout under
    // `accountHome.path`, and Claude reads its transcript under `<home>/projects`. Resuming under
    // the wrong home finds nothing and lands the user in a blank chat wearing the old chat's name.
    const adoption = input.resumeFrom
      ? await resolveStructuredAgentSessionAdoptionForCreate({
          host,
          settings,
          agent: input.agent,
          providerSessionId: input.resumeFrom.providerSessionId,
          selfSessionId: input.envelope.sessionId,
          selectedAccountHomePath
        })
      : null
    if (claudeApiAccount && adoption) {
      assertClaudeApiAdoptionInAccountProfile(adoption.accountHomePath, claudeApiAccount)
    }
    return {
      envelope: {
        sessionId: input.envelope.sessionId,
        clientOperationId: input.envelope.clientOperationId,
        expectedRuntimeFence: null,
        payloadFingerprint: ''
      },
      location,
      provider: input.agent,
      agent: input.agent,
      accountHome: {
        variable: input.agent === 'claude' ? 'CLAUDE_CONFIG_DIR' : 'CODEX_HOME',
        path: adoption ? adoption.accountHomePath : selectedAccountHomePath
      },
      ...(claudeApiAccount ? { claudeApiAccountId: claudeApiAccount.accountId } : {}),
      ...(options ? { options } : {}),
      ...(input.resumeFrom && adoption
        ? {
            // `adopt` is what makes the reservation seed the handle chain. Presence of
            // `providerHandle` alone must not: `agentSession.ensure` already passes one today
            // without adopting anything.
            adopt: {
              providerHandle:
                input.agent === 'claude'
                  ? {
                      kind: 'claude' as const,
                      sessionId: input.resumeFrom.providerSessionId,
                      leafUuid: null
                    }
                  : { kind: 'codex' as const, threadId: input.resumeFrom.providerSessionId },
              transcriptPath: adoption.transcriptPath
            }
          }
        : {}),
      runtimeKind: 'native'
    }
  }

  restoreStructuredAgentSessionTabs(): Promise<void> {
    this.structuredAgentSessionTabRestorePromise ??=
      this.restoreStructuredAgentSessionTabsOnce().catch((error) => {
        this.structuredAgentSessionTabRestorePromise = null
        throw error
      })
    return this.structuredAgentSessionTabRestorePromise
  }

  prepareStructuredAgentSessionStartupRestoration(): Promise<void> {
    this.structuredAgentSessionStartupRestorePromise ??=
      this.prepareStructuredAgentSessionStartupRestorationOnce().catch((error) => {
        this.structuredAgentSessionStartupRestorePromise = null
        throw error
      })
    return this.structuredAgentSessionStartupRestorePromise
  }

  protected async prepareStructuredAgentSessionStartupRestorationOnce(): Promise<void> {
    if (!this.hasPersistedStructuredAgentSessionStore()) {
      return
    }
    // Durable agent records must exist before daemon inventory can be reconciled against them.
    await this.ensureStructuredAgentSessionHost()
    await this.refreshMobileSessionPtyRecords()
    await getStructuredAgentSessionHost()?.reconcileRestartLeases()
  }

  protected hasPersistedStructuredAgentSessionStore(): boolean {
    return hasPersistedStructuredAgentSessionStoreOnDisk(getProfileUserDataPath())
  }
}
