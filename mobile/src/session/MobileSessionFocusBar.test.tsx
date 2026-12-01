import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MobileSessionTab } from './mobile-session-route-types'

const route = vi.hoisted(() => {
  const params: Record<string, string> = {}
  return { params, setParams: vi.fn() }
})

vi.mock('react-native', () => ({
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: { create: <T,>(styles: T) => styles, hairlineWidth: 1 },
  Text: 'Text',
  View: 'View'
}))
vi.mock('lucide-react-native', () => ({
  MessageSquare: 'MessageSquare',
  SquareTerminal: 'SquareTerminal'
}))
vi.mock('../components/AgentStateDot', () => ({ AgentStateDot: 'AgentStateDot' }))
vi.mock('expo-router', () => ({
  useLocalSearchParams: () => route.params,
  useRouter: () => ({ setParams: route.setParams })
}))
// Chat eligibility has its own suite; here only "this pane can show chat" matters.
vi.mock('./mobile-native-chat-eligibility', () => ({
  canShowMobileNativeChat: (tab: { id: string }) => tab.id !== 'plain'
}))

import { MobileSessionFocusBar, useMobileSessionFocusTeam } from './MobileSessionFocusBar'
import {
  parseMobileSessionFocusTeam,
  resolveMobileSessionFocusTabs
} from './mobile-session-focus-team'

const LEAD = '11111111-1111-4111-8111-111111111111'
const MATE = '22222222-2222-4222-8222-222222222222'
const OTHER = '33333333-3333-4333-8333-333333333333'

function terminal(id: string, tabId: string, leafId: string, title: string): MobileSessionTab {
  return {
    type: 'terminal',
    id,
    parentTabId: tabId,
    leafId,
    title,
    terminal: `pty-${id}`,
    isActive: false
  }
}

const tabs: MobileSessionTab[] = [
  terminal('lead', 'tab-a', LEAD, 'lead'),
  terminal('other', 'tab-b', OTHER, 'unrelated agent'),
  terminal('mate', 'tab-a', MATE, 'reviewer')
]
const team = [`tab-a:${LEAD}`, `tab-a:${MATE}`, `tab-gone:${LEAD}`]

let renderer: ReactTestRenderer | null = null
afterEach(() => {
  act(() => renderer?.unmount())
  renderer = null
  vi.clearAllMocks()
})

function render(overrides: Partial<Parameters<typeof MobileSessionFocusBar>[0]> = {}) {
  const props = {
    team,
    visibleTabs: tabs,
    activeSessionTabId: 'lead',
    switchSessionTab: vi.fn(),
    isTabChatView: vi.fn(() => false),
    toggleTabChatView: vi.fn(),
    nativeChatTranscriptIsLocalReadable: true,
    ...overrides
  }
  act(() => {
    renderer = create(<MobileSessionFocusBar {...props} />)
  })
  const find = (id: string) =>
    renderer!.root.findAll((node) => node.props.testID === id && String(node.type) === 'Pressable')
  return { props, find }
}

describe('focused session team', () => {
  it('reads the team only when the route asked for focus', () => {
    expect(parseMobileSessionFocusTeam('1', 'a:x,b:y')).toEqual(['a:x', 'b:y'])
    expect(parseMobileSessionFocusTeam('', 'a:x')).toBeNull()
    expect(parseMobileSessionFocusTeam('1', '')).toBeNull()
    expect(parseMobileSessionFocusTeam(undefined, undefined)).toBeNull()
  })

  it('keeps the lead first and drops panes that closed', () => {
    expect(resolveMobileSessionFocusTabs(tabs, team).map((tab) => tab.id)).toEqual(['lead', 'mate'])
  })

  it('the hook follows the route params', () => {
    const seen: (string[] | null)[] = []
    function Probe() {
      seen.push(useMobileSessionFocusTeam())
      return null
    }
    Object.assign(route.params, { focus: '1', team: team.join(',') })
    act(() => {
      renderer = create(<Probe />)
    })
    expect(seen.at(-1)).toEqual(team)
  })
})

describe('MobileSessionFocusBar', () => {
  it('shows only the agent team as pills, never the other tabs', () => {
    const { props, find } = render()
    expect(find('session-focus-pill-lead')).toHaveLength(1)
    expect(find('session-focus-pill-mate')).toHaveLength(1)
    expect(find('session-focus-pill-other')).toHaveLength(0)
    act(() => find('session-focus-pill-mate')[0]!.props.onPress())
    expect(props.switchSessionTab).toHaveBeenCalledWith(tabs[2])
  })

  it('switches the open pane between chat and terminal', () => {
    const { props, find } = render()
    act(() => find('session-focus-terminal')[0]!.props.onPress())
    expect(props.toggleTabChatView).not.toHaveBeenCalled()
    act(() => find('session-focus-chat')[0]!.props.onPress())
    expect(props.toggleTabChatView).toHaveBeenCalledWith('lead')
  })

  it('hides the chat switch for a pane that has no chat', () => {
    const { find } = render({
      visibleTabs: [...tabs, terminal('plain', 'tab-c', OTHER, 'shell')],
      activeSessionTabId: 'plain'
    })
    expect(find('session-focus-chat')).toHaveLength(0)
  })

  it('goes back to every tab', () => {
    const { find } = render()
    act(() => find('session-focus-all-tabs')[0]!.props.onPress())
    expect(route.setParams).toHaveBeenCalledWith({ focus: '', team: '' })
  })

  it('marks the lead and shows each teammate state', () => {
    const now = Date.now()
    const working = {
      ...terminal('lead', 'tab-a', LEAD, 'lead'),
      agentStatus: { state: 'working', updatedAt: now, stateStartedAt: now }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the pill reads only state, workingMode, interrupted and updatedAt off agentStatus.
    const visibleTabs = [working, tabs[1]!, tabs[2]!] as MobileSessionTab[]
    const { find } = render({ visibleTabs })
    const lead = find('session-focus-pill-lead')[0]!
    const texts = lead.findAll((node) => String(node.type) === 'Text').map((n) => n.props.children)
    expect(texts).toEqual(['lead', 'lead'])
    expect(lead.findAll((node) => String(node.type) === 'AgentStateDot')[0]!.props.state).toBe(
      'working'
    )
    const mate = find('session-focus-pill-mate')[0]!
    expect(
      mate.findAll((node) => String(node.type) === 'Text').map((n) => n.props.children)
    ).toEqual(['reviewer'])
  })

  it('shows no pills for an agent without a team', () => {
    const { find } = render({ team: [`tab-a:${LEAD}`] })
    expect(find('session-focus-pill-lead')).toHaveLength(0)
    expect(find('session-focus-chat')).toHaveLength(1)
  })
})
