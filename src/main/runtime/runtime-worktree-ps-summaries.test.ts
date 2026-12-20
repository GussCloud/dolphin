import { describe, expect, it } from 'vitest'
import { buildRuntimeWorktreePsSummaries } from './runtime-worktree-ps-summaries'
import type { ResolvedWorktree } from './runtime-worktree-path-identity'
import type { RuntimeStore } from './runtime-store-contract'
import type { FolderWorkspace } from '../../shared/folder-workspace-types'

describe('buildRuntimeWorktreePsSummaries', () => {
  it('preserves persisted host ownership over the resolved row fallback', () => {
    const worktree = {
      id: 'repo-1::/workspace/app',
      repoId: 'repo-1',
      hostId: 'ssh:resolved-host',
      path: '/workspace/app',
      branch: 'feature',
      isArchived: false,
      isMainWorktree: false,
      parentWorktreeId: null,
      childWorktreeIds: [],
      lineage: null,
      lastActivityAt: 0
    } as unknown as ResolvedWorktree
    const store = {
      getRepos: () => [],
      getWorktreeMeta: () => ({ hostId: 'ssh:persisted-host' }),
      getAllWorktreeMeta: () => ({}),
      getFolderWorkspaces: () => [],
      getProjectGroups: () => []
    } as unknown as RuntimeStore

    const summary = buildRuntimeWorktreePsSummaries({
      store,
      resolvedWorktrees: [worktree],
      platformByRepoId: new Map()
    }).get(worktree.id)

    expect(summary?.hostId).toBe('ssh:persisted-host')
  })

  it('marks automation, CLI and detached-HEAD rows for the mobile sidebar filters', () => {
    const base = {
      repoId: 'repo-1',
      isArchived: false,
      isMainWorktree: false,
      parentWorktreeId: null,
      childWorktreeIds: [],
      lineage: null,
      lastActivityAt: 0
    }
    const rows = [
      {
        ...base,
        id: 'repo-1::/w/auto',
        path: '/w/auto',
        branch: 'auto/deps',
        head: 'a'.repeat(40),
        automationProvenance: { kind: 'created-by-automation' }
      },
      {
        ...base,
        id: 'repo-1::/w/cli',
        path: '/w/cli',
        branch: 'refs/heads/spike',
        head: 'b'.repeat(40),
        cliProvenance: { kind: 'created-by-cli', createdAt: 1, callerTerminalHandle: 'term-1' }
      },
      { ...base, id: 'repo-1::/w/detached', path: '/w/detached', branch: '', head: 'c'.repeat(40) }
    ] as unknown as ResolvedWorktree[]
    const store = {
      getRepos: () => [],
      getWorktreeMeta: () => undefined,
      getAllWorktreeMeta: () => ({}),
      getFolderWorkspaces: () => [],
      getProjectGroups: () => []
    } as unknown as RuntimeStore

    const summaries = buildRuntimeWorktreePsSummaries({
      store,
      resolvedWorktrees: rows,
      platformByRepoId: new Map()
    })

    const auto = summaries.get('repo-1::/w/auto')
    expect(auto?.createdByAutomation).toBe(true)
    expect(auto?.createdByCli).toBeUndefined()
    expect(auto?.head).toBeUndefined()
    const cli = summaries.get('repo-1::/w/cli')
    expect(cli?.createdByCli).toBe(true)
    // The marker carries no provenance detail such as the caller's terminal handle.
    expect(JSON.stringify(cli)).not.toContain('term-1')
    expect(summaries.get('repo-1::/w/detached')?.head).toBe('c'.repeat(40))
  })

  it('never marks a folder workspace, which has no branch, as a detached HEAD', () => {
    const folderWorkspace: FolderWorkspace = {
      id: 'folder-1',
      projectGroupId: null,
      kind: 'multi-project',
      name: 'Notes',
      folderPath: '/w/notes',
      linkedTask: null,
      comment: '',
      isArchived: false,
      isUnread: false,
      isPinned: false,
      sortOrder: 0,
      lastActivityAt: 0,
      createdAt: 0,
      updatedAt: 0
    }
    const store = {
      getRepos: () => [],
      getWorktreeMeta: () => undefined,
      getAllWorktreeMeta: () => ({}),
      getFolderWorkspaces: () => [folderWorkspace],
      getProjectGroups: () => []
    } as unknown as RuntimeStore

    const [summary] = buildRuntimeWorktreePsSummaries({
      store,
      resolvedWorktrees: [],
      platformByRepoId: new Map()
    }).values()

    expect(summary?.workspaceKind).toBe('folder-workspace')
    expect(summary?.head).toBeUndefined()
    expect(summary?.createdByAutomation).toBeUndefined()
    expect(summary?.createdByCli).toBeUndefined()
  })
})
