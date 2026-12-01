import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'

const harness = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  dispatch: vi.fn(),
  activate: vi.fn(async () => null)
}))

vi.mock('react-native', () => ({
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: { create: <T,>(styles: T) => styles },
  Text: 'Text',
  View: 'View'
}))
vi.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }))
vi.mock('lucide-react-native', () => ({
  ChevronLeft: 'ChevronLeft',
  MessageSquare: 'MessageSquare',
  SquareTerminal: 'SquareTerminal'
}))
vi.mock('../components/AgentStateDot', () => ({ AgentStateDot: 'AgentStateDot' }))
vi.mock('../components/MobileAgentIcon', () => ({ MobileAgentIcon: 'MobileAgentIcon' }))
vi.mock('../host-screen/host-screen-operations', () => ({
  worktreeActivate: { request: harness.activate }
}))
// The screen lives inside app/h/_layout.tsx's stack, so useNavigation() hands it that nested
// stack — not the root navigator the home screen sees.
vi.mock('expo-router', () => ({
  useRouter: () => ({ push: harness.push, replace: harness.replace, back: vi.fn() }),
  useNavigation: () => ({
    addListener: () => () => {},
    dispatch: harness.dispatch,
    getState: () => ({
      key: 'host-stack',
      index: 1,
      routes: [
        { key: 'host-index', name: '[hostId]/index', params: { hostId: 'host-1' } },
        {
          key: 'project',
          name: '[hostId]/project/[projectKey]',
          params: { hostId: 'host-1', projectKey: 'repo-dolphin' }
        }
      ]
    })
  })
}))

const worktree = {
  worktreeId: 'wt-1',
  repoId: 'repo-dolphin',
  repo: 'dolphin',
  branch: 'feat/cards',
  displayName: 'Cards de projetos',
  path: '/dev/dolphin/cards',
  liveTerminalCount: 1,
  hasAttachedPty: true,
  preview: '',
  unread: false,
  isPinned: false,
  linkedPR: null
}

vi.mock('./use-project-teammates', () => ({
  useProjectTeammates: () => ({
    card: {
      key: 'repo-dolphin',
      repo: 'dolphin',
      repoId: 'repo-dolphin',
      worktrees: [worktree],
      teammates: [
        {
          key: 'wt-1:tab-1:leaf-1',
          worktree,
          paneKey: 'tab-1:leaf-1',
          agentType: 'claude',
          name: 'lead',
          message: 'Waiting for permission',
          state: 'blocked',
          updatedAt: Date.now()
        }
      ],
      needYou: 1,
      running: 0,
      finished: 0,
      lastActivityAt: Date.now()
    },
    loaded: true,
    now: Date.now(),
    defaultView: 'chat',
    client: { id: 'client' }
  })
}))

import { ProjectTeammatesScreen } from './ProjectTeammatesScreen'

let renderer: ReactTestRenderer | null = null

afterEach(() => {
  act(() => renderer?.unmount())
  renderer = null
  vi.clearAllMocks()
})

describe('ProjectTeammatesScreen', () => {
  it('opens the tapped teammate session on its pane instead of going back to the deck', () => {
    act(() => {
      renderer = create(<ProjectTeammatesScreen hostId="host-1" projectKey="repo-dolphin" />)
    })
    const row = renderer!.root.find((node) => node.props.testID === 'teammate-tab-1:leaf-1')
    act(() => row.props.onPress())

    expect(harness.activate).toHaveBeenCalledWith(
      { id: 'client' },
      { worktree: 'id:wt-1', notifyClients: false, navigation: 'caller' }
    )
    // Pushing /h/host-1 is the host index, i.e. the deck: the bug the beta showed.
    expect(harness.push).not.toHaveBeenCalledWith('/h/host-1')
    expect(harness.push).toHaveBeenCalledTimes(1)
    expect(harness.push).toHaveBeenCalledWith(
      '/h/host-1/session/wt-1?name=Cards%20de%20projetos&paneKey=tab-1%3Aleaf-1'
    )
  })
})
