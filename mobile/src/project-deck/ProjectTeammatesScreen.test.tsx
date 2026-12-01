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
  ChevronDown: 'ChevronDown',
  ChevronLeft: 'ChevronLeft',
  ChevronRight: 'ChevronRight',
  MessageSquare: 'MessageSquare',
  SquareTerminal: 'SquareTerminal'
}))
vi.mock('../components/AgentStateDot', () => ({ AgentStateDot: 'AgentStateDot' }))
vi.mock('../components/MobileAgentIcon', () => ({ MobileAgentIcon: 'MobileAgentIcon' }))
vi.mock('../components/MobileRepoIcon', () => ({ MobileRepoIcon: 'MobileRepoIcon' }))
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

function row(paneKey: string, name: string, state: string) {
  return {
    key: `wt-1:${paneKey}`,
    worktree,
    paneKey,
    agentType: 'claude',
    name,
    message: '',
    state,
    updatedAt: Date.now()
  }
}

vi.mock('./use-project-teammates', () => ({
  useProjectTeammates: () => ({
    card: {
      key: 'repo-dolphin',
      repo: 'dolphin',
      repoId: 'repo-dolphin',
      worktrees: [worktree],
      agents: [
        {
          ...row('tab-1:leaf-1', 'lead', 'working'),
          team: [row('tab-1:leaf-2', 'reviewer', 'blocked'), row('tab-1:leaf-3', 'tests', 'done')]
        },
        { ...row('tab-2:leaf-1', 'solo', 'done'), team: [] }
      ],
      teammateCount: 2,
      needYou: 1,
      running: 0,
      finished: 0,
      lastActivityAt: Date.now()
    },
    loaded: true,
    now: Date.now(),
    defaultView: 'chat',
    hostName: 'MacBook Pro',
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

function render(): ReactTestRenderer {
  act(() => {
    renderer = create(<ProjectTeammatesScreen hostId="host-1" projectKey="repo-dolphin" />)
  })
  return renderer!
}

const byTestId = (tree: ReactTestRenderer, id: string) =>
  tree.root.findAll((node) => node.props.testID === id && typeof node.type === 'string')

describe('ProjectTeammatesScreen', () => {
  it('heads the screen with the host, then the project and its agent and teammate counts', () => {
    const tree = render()
    const texts = tree.root
      .findAll((node) => String(node.type) === 'Text')
      .map((node) => [node.props.children].flat().join(''))
    expect(texts.slice(0, 3)).toEqual([
      'MacBook Pro',
      'dolphin',
      '2 agents · 2 teammates in teams · 1 workspace'
    ])
  })

  it('lists agents and keeps their teammates folded under the lead until asked', () => {
    const tree = render()
    expect(byTestId(tree, 'agent-tab-1:leaf-1')).toHaveLength(1)
    expect(byTestId(tree, 'agent-tab-2:leaf-1')).toHaveLength(1)
    expect(byTestId(tree, 'agent-tab-1:leaf-2')).toHaveLength(0)
    expect(byTestId(tree, 'team-toggle-tab-2:leaf-1')).toHaveLength(0)

    act(() => byTestId(tree, 'team-toggle-tab-1:leaf-1')[0]!.props.onPress())
    expect(byTestId(tree, 'agent-tab-1:leaf-2')).toHaveLength(1)
    expect(byTestId(tree, 'agent-tab-1:leaf-3')).toHaveLength(1)

    act(() => byTestId(tree, 'team-toggle-tab-1:leaf-1')[0]!.props.onPress())
    expect(byTestId(tree, 'agent-tab-1:leaf-2')).toHaveLength(0)
  })

  it('opens the tapped agent session focused on it and its team instead of going back to the deck', () => {
    const tree = render()
    act(() => byTestId(tree, 'agent-tab-1:leaf-1')[0]!.props.onPress())

    expect(harness.activate).toHaveBeenCalledWith(
      { id: 'client' },
      { worktree: 'id:wt-1', notifyClients: false, navigation: 'caller' }
    )
    // Pushing /h/host-1 is the host index, i.e. the deck: the bug the beta showed.
    expect(harness.push).not.toHaveBeenCalledWith('/h/host-1')
    expect(harness.push).toHaveBeenCalledTimes(1)
    expect(harness.push).toHaveBeenCalledWith(
      '/h/host-1/session/wt-1?name=Cards%20de%20projetos&paneKey=tab-1%3Aleaf-1&focus=1&team=tab-1%3Aleaf-1%2Ctab-1%3Aleaf-2%2Ctab-1%3Aleaf-3'
    )
  })

  it('opens a teammate focused on it, with its lead team to switch between', () => {
    const tree = render()
    act(() => byTestId(tree, 'team-toggle-tab-1:leaf-1')[0]!.props.onPress())
    act(() => byTestId(tree, 'agent-tab-1:leaf-2')[0]!.props.onPress())
    expect(harness.push).toHaveBeenCalledWith(
      '/h/host-1/session/wt-1?name=Cards%20de%20projetos&paneKey=tab-1%3Aleaf-2&focus=1&team=tab-1%3Aleaf-1%2Ctab-1%3Aleaf-2%2Ctab-1%3Aleaf-3'
    )
  })
})
