import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-native', () => ({
  Pressable: 'Pressable',
  RefreshControl: 'RefreshControl',
  SectionList: 'SectionList',
  StyleSheet: { create: (styles: unknown) => styles },
  Text: 'Text',
  View: 'View'
}))
vi.mock('lucide-react-native', () => ({
  ChevronDown: 'ChevronDown',
  ChevronRight: 'ChevronRight',
  Pin: 'Pin',
  X: 'X'
}))
vi.mock('../components/AuthFailedBanner', () => ({ AuthFailedBanner: 'AuthFailedBanner' }))
vi.mock('../components/HostDiagnosticsLink', () => ({ HostDiagnosticsLink: 'HostDiagnosticsLink' }))
vi.mock('../components/MobileRepoIcon', () => ({ MobileRepoIcon: 'MobileRepoIcon' }))
vi.mock('../components/MobileSearchField', () => ({ MobileSearchField: 'MobileSearchField' }))
vi.mock('../components/NewWorkspaceFab', () => ({
  NewWorkspaceFab: 'NewWorkspaceFab',
  FAB_SIZE: 56
}))
vi.mock('../components/WorktreeListRow', () => ({ WorktreeListRow: 'WorktreeListRow' }))
vi.mock('../project-deck/HostProjectDeck', () => ({ HostProjectDeck: 'HostProjectDeck' }))
vi.mock('../worktree/host-workspace-list-states', () => ({
  HostWorkspaceListStates: 'HostWorkspaceListStates'
}))

import type { Worktree } from '../worktree/workspace-list-types'
import { HostWorkspaceList } from './host-workspace-list'

function worktree(id: string, repo: string, active: boolean): Worktree {
  return {
    worktreeId: id,
    repoId: `repo-${repo}`,
    repo,
    branch: `feat/${id}`,
    displayName: id,
    path: `/dev/${repo}/${id}`,
    liveTerminalCount: active ? 1 : 0,
    hasAttachedPty: active,
    preview: '',
    unread: false,
    isPinned: false,
    linkedPR: null,
    hasHostSidebarActivity: active
  }
}

const rows = [
  worktree('cards', 'dolphin', true),
  worktree('old', 'dolphin', false),
  worktree('home', 'site', false),
  worktree('limits', 'gateway', true)
]

/** The phone's host screen, where the deck replaces the grouped list. */
const wiring = { toggleHideSleeping: vi.fn(), setShowFilterModal: vi.fn() }

function renderDeck(filters: { hideSleeping: boolean; filterRepoIds: Set<string> }, search = '') {
  const controller = {
    actions: { openWorktreeSession: () => {}, openNewWorktreeModal: () => {} },
    activeWorktreeScroll: { sectionListRef: { current: null }, onScrollToIndexFailed: () => {} },
    catalog: { refreshing: false, onRefresh: () => {} },
    connState: 'connected',
    contentMaxWidth: 600,
    displayWorktrees: rows,
    embedded: false,
    forceReconnectHost: () => {},
    hostId: 'host-1',
    insets: { bottom: 0 },
    isReadOnly: false,
    isWideLayout: false,
    noticeParam: undefined,
    now: 0,
    reconnectAttempts: 0,
    relayRecovery: { pairingRejected: false },
    routeNotice: '',
    router: { push: () => {} },
    sectionsResult: {
      rawSections: [{ key: 'all', title: '', data: rows }],
      sections: [{ key: 'all', title: '', data: rows }],
      uniqueRepoColors: new Map()
    },
    setDismissedNotice: () => {},
    settings: { activeFilterCount: 1, toggleHideSleeping: wiring.toggleHideSleeping },
    state: {
      actionError: '',
      setActionError: () => {},
      catalogError: null,
      collapsedGroups: new Set(),
      filters: { hideDefaultBranch: false, ...filters },
      groupMode: 'repo',
      repoIconsByName: new Map(),
      hostName: 'MacBook Pro',
      search,
      setShowFilterModal: wiring.setShowFilterModal,
      showSearch: false,
      worktreesLoaded: true
    }
  }
  const rendered: { tree: ReactTestRenderer | null } = { tree: null }
  act(() => {
    rendered.tree = create(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: every child but the deck is mocked to a host string, so the list reads only the fields above.
      createElement(HostWorkspaceList, { controller } as unknown as Parameters<
        typeof HostWorkspaceList
      >[0])
    )
  })
  return rendered.tree!.root.find((node) => String(node.type) === 'HostProjectDeck')
}

function deckWorktrees(filters: { hideSleeping: boolean; filterRepoIds: Set<string> }) {
  const given: Worktree[] = renderDeck(filters).props.worktrees
  return given.map((w) => w.worktreeId)
}

describe('the project deck on the host screen', () => {
  it('drops the workspaces the active filters hide, as the grouped list does', () => {
    expect(deckWorktrees({ hideSleeping: true, filterRepoIds: new Set() })).toEqual([
      'cards',
      'limits'
    ])
    expect(deckWorktrees({ hideSleeping: false, filterRepoIds: new Set(['repo-site']) })).toEqual([
      'home'
    ])
  })

  it('keeps every workspace when no filter is on', () => {
    expect(deckWorktrees({ hideSleeping: false, filterRepoIds: new Set() })).toEqual([
      'cards',
      'old',
      'home',
      'limits'
    ])
  })

  it('shows the list filters on the deck and edits the same ones', () => {
    const deck = renderDeck({ hideSleeping: true, filterRepoIds: new Set(['repo-site']) })
    expect(deck.props.hideSleeping).toBe(true)
    expect(deck.props.repoFilterCount).toBe(1)
    expect(deck.props.hostName).toBe('MacBook Pro')
    expect(deck.props.unfilteredWorktrees).toHaveLength(4)
    deck.props.onToggleHideSleeping()
    deck.props.onOpenRepoFilter()
    expect(wiring.toggleHideSleeping).toHaveBeenCalledTimes(1)
    expect(wiring.setShowFilterModal).toHaveBeenCalledWith(true)
  })
})
