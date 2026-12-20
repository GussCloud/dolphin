import { describe, expect, it } from 'vitest'
import type { RuntimeWorktreeAgentRow } from '../../../src/shared/runtime-types'
import {
  buildMobileNeedsYouRows,
  readMobileNeedsYouCatalogRows,
  summarizeMobileNeedsYou,
  type MobileNeedsYouCatalogRow
} from './mobile-needs-you-rows'

function agent(overrides: Partial<RuntimeWorktreeAgentRow>): RuntimeWorktreeAgentRow {
  return {
    paneKey: 'tab-1:1',
    parentPaneKey: null,
    state: 'waiting',
    agentType: 'claude',
    prompt: '',
    taskTitle: null,
    displayName: null,
    lastAssistantMessage: null,
    toolName: null,
    toolInput: null,
    interrupted: false,
    stateStartedAt: 1_000,
    updatedAt: 1_000,
    ...overrides
  }
}

function worktree(overrides: Partial<MobileNeedsYouCatalogRow>): MobileNeedsYouCatalogRow {
  return {
    worktreeId: 'repo::/w/api',
    displayName: 'api-gateway',
    repo: 'dolphin',
    branch: 'refs/heads/feat/rate-limit',
    agents: [],
    ...overrides
  }
}

describe('buildMobileNeedsYouRows', () => {
  it('lists blocked and waiting top-level agents across hosts, oldest first', () => {
    const rows = buildMobileNeedsYouRows([
      {
        hostId: 'mac',
        worktrees: [
          worktree({
            agents: [
              agent({
                paneKey: 'p-new',
                state: 'blocked',
                toolName: 'Bash',
                toolInput: 'pnpm test\n  --filter api',
                stateStartedAt: 3_000
              }),
              agent({ paneKey: 'p-working', state: 'working', stateStartedAt: 1 })
            ]
          })
        ]
      },
      {
        hostId: 'ssh-box',
        worktrees: [
          worktree({
            worktreeId: 'repo::/w/billing',
            displayName: 'billing-sync',
            branch: '',
            agents: [agent({ paneKey: 'p-old', prompt: 'Keep retry or use a queue?' })]
          })
        ]
      }
    ])

    expect(rows).toEqual([
      {
        hostId: 'ssh-box',
        worktreeId: 'repo::/w/billing',
        paneKey: 'p-old',
        kind: 'waiting',
        stateStartedAt: 1_000,
        workspaceName: 'billing-sync',
        projectName: 'dolphin',
        branch: '',
        promptText: 'Keep retry or use a queue?'
      },
      {
        hostId: 'mac',
        worktreeId: 'repo::/w/api',
        paneKey: 'p-new',
        kind: 'blocked',
        stateStartedAt: 3_000,
        workspaceName: 'api-gateway',
        projectName: 'dolphin',
        branch: 'feat/rate-limit',
        promptText: 'Bash: pnpm test --filter api'
      }
    ])
  })

  it('skips subagents, interrupted agents and archived workspaces like the desktop section', () => {
    const rows = buildMobileNeedsYouRows([
      {
        hostId: 'mac',
        worktrees: [
          worktree({
            agents: [
              agent({ paneKey: 'sub', parentPaneKey: 'lead' }),
              agent({ paneKey: 'stopped', interrupted: true })
            ]
          }),
          worktree({ worktreeId: 'archived', isArchived: true, agents: [agent({})] })
        ]
      }
    ])

    expect(rows).toEqual([])
  })

  it('omits the prompt text when the status carries none', () => {
    const [row] = buildMobileNeedsYouRows([
      { hostId: 'mac', worktrees: [worktree({ agents: [agent({ prompt: '   ' })] })] }
    ])

    expect(row).not.toHaveProperty('promptText')
  })

  it('treats a row from an older host without agents as nothing pending', () => {
    expect(
      buildMobileNeedsYouRows([{ hostId: 'mac', worktrees: [worktree({ agents: undefined })] }])
    ).toEqual([])
  })
})

describe('summarizeMobileNeedsYou', () => {
  it('counts permissions and questions and keeps the oldest start', () => {
    const rows = buildMobileNeedsYouRows([
      {
        hostId: 'mac',
        worktrees: [
          worktree({
            agents: [
              agent({ paneKey: 'a', state: 'blocked', stateStartedAt: 5 }),
              agent({ paneKey: 'b', stateStartedAt: 2 }),
              agent({ paneKey: 'c', stateStartedAt: 9 })
            ]
          })
        ]
      }
    ])

    expect(summarizeMobileNeedsYou(rows)).toEqual({
      permissions: 1,
      questions: 2,
      oldestStartedAt: 2
    })
    expect(summarizeMobileNeedsYou([])).toEqual({
      permissions: 0,
      questions: 0,
      oldestStartedAt: null
    })
  })
})

describe('readMobileNeedsYouCatalogRows', () => {
  it('keeps only rows and attention agents it can read, without trusting the payload shape', () => {
    expect(
      readMobileNeedsYouCatalogRows([
        null,
        { displayName: 'no id' },
        {
          worktreeId: 'w1',
          displayName: 'api',
          repo: 'dolphin',
          branch: 'main',
          agents: [
            {
              paneKey: 'p1',
              parentPaneKey: null,
              state: 'blocked',
              toolName: 'Bash',
              stateStartedAt: 7
            },
            { paneKey: 'p2', state: 'working' },
            'garbage'
          ]
        }
      ])
    ).toEqual([
      {
        worktreeId: 'w1',
        displayName: 'api',
        repo: 'dolphin',
        branch: 'main',
        isArchived: false,
        agents: [
          {
            paneKey: 'p1',
            parentPaneKey: null,
            state: 'blocked',
            prompt: '',
            lastAssistantMessage: null,
            toolName: 'Bash',
            toolInput: null,
            interrupted: false,
            stateStartedAt: 7
          }
        ]
      }
    ])
    expect(readMobileNeedsYouCatalogRows(undefined)).toEqual([])
  })
})
