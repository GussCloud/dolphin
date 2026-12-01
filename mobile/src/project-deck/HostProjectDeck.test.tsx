import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-native', () => ({
  Pressable: 'Pressable',
  RefreshControl: 'RefreshControl',
  ScrollView: 'ScrollView',
  StyleSheet: { create: <T,>(styles: T) => styles },
  Text: 'Text',
  View: 'View'
}))
vi.mock('../components/NewWorkspaceFab', () => ({ FAB_SIZE: 56 }))
vi.mock('./ProjectDeck', () => ({ ProjectDeck: 'ProjectDeck' }))
vi.mock('./ProjectDeckCard', () => ({ ProjectDeckCard: 'ProjectDeckCard' }))

import type { Worktree } from '../worktree/workspace-list-types'
import { HostProjectDeck } from './HostProjectDeck'

function worktree(id: string, repo: string): Worktree {
  return {
    worktreeId: id,
    repoId: `repo-${repo}`,
    repo,
    branch: `feat/${id}`,
    displayName: id,
    path: `/dev/${repo}/${id}`,
    liveTerminalCount: 0,
    hasAttachedPty: false,
    preview: '',
    unread: false,
    isPinned: false,
    linkedPR: null
  }
}

let renderer: ReactTestRenderer | null = null
afterEach(() => {
  act(() => renderer?.unmount())
  renderer = null
})

function note(worktrees: Worktree[], unfiltered: Worktree[], hideSleeping = false): unknown {
  act(() => {
    renderer = create(
      <HostProjectDeck
        worktrees={worktrees}
        unfilteredWorktrees={unfiltered}
        hostName="MacBook Pro"
        hideSleeping={hideSleeping}
        repoFilterCount={0}
        onToggleHideSleeping={() => {}}
        onOpenRepoFilter={() => {}}
        now={0}
        bottomInset={0}
        refreshing={false}
        onRefresh={() => {}}
        repoColors={new Map()}
        repoIcons={new Map()}
        onOpenProject={() => {}}
      />
    )
  })
  return renderer!.root.find((node) => node.props.testID === 'deck-filter-note').props.children
}

describe('HostProjectDeck filters', () => {
  it('says how many projects the filters hide, counting projects rather than workspaces', () => {
    const all = [worktree('cards', 'dolphin'), worktree('old', 'dolphin'), worktree('home', 'site')]
    expect(note([all[0]!], all, true)).toBe('1 project hidden by filters')
    expect(note(all, all)).toBe('Same filters as the list')
  })

  it('marks the chips the list has on', () => {
    note([], [], true)
    const chip = renderer!.root.find(
      (node) => node.props.testID === 'deck-filter-sleeping' && String(node.type) === 'Pressable'
    )
    expect(chip.props.accessibilityState).toEqual({ selected: true })
    const repos = renderer!.root.find(
      (node) => node.props.testID === 'deck-filter-repos' && String(node.type) === 'Pressable'
    )
    expect(repos.props.accessibilityState).toEqual({ selected: false })
  })
})
