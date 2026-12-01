import { useLocalSearchParams } from 'expo-router'
import { MessageSquare, SquareTerminal } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { AgentStateDot } from '../components/AgentStateDot'
import { projectDeckCatalog } from '../i18n/catalogs/project-deck'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useRouteHandoff } from '../navigation/route-handoff'
import { colors, spacing } from '../theme/mobile-theme'
import { canShowMobileNativeChat } from './mobile-native-chat-eligibility'
import {
  parseMobileSessionFocusTeam,
  resolveMobileSessionFocusTabs
} from './mobile-session-focus-team'
import type { MobileSessionTab } from './mobile-session-route-types'
import { getMobileSessionTabTitle } from './mobile-terminal-tab-agent'
import { notificationPaneTab } from './notification-pane-tab'
import { agentDotState, type AgentDotState } from '../worktree/agent-row-display'

export type MobileSessionFocusProps = {
  visibleTabs: MobileSessionTab[]
  activeSessionTabId: string | null
  switchSessionTab: (tab: MobileSessionTab) => void
  isTabChatView: (tabId: string) => boolean
  toggleTabChatView: (tabId: string) => void
  nativeChatTranscriptIsLocalReadable: boolean
}

/** The team the route asked to focus on, or null when the session shows every tab. */
export function useMobileSessionFocusTeam(): string[] | null {
  const { focus, team } = useLocalSearchParams<{ focus?: string; team?: string }>()
  return useMemo(() => parseMobileSessionFocusTeam(focus, team), [focus, team])
}

/**
 * Replaces the tab strip when a session was opened on one agent: only that agent's team, a
 * Chat/Terminal switch for the open pane, and a way back to every tab.
 */
export function MobileSessionFocusBar(props: MobileSessionFocusProps & { team: string[] }) {
  const t = useMobileTranslation(projectDeckCatalog)
  const router = useRouteHandoff()
  const tabs = resolveMobileSessionFocusTabs(props.visibleTabs, props.team)
  const active = props.visibleTabs.find((tab) => tab.id === props.activeSessionTabId) ?? null
  const canChat =
    active !== null && canShowMobileNativeChat(active, props.nativeChatTranscriptIsLocalReadable)
  const isChat = active !== null && canChat && props.isTabChatView(active.id)
  const setView = (chat: boolean) => {
    if (active && chat !== isChat) {
      props.toggleTabChatView(active.id)
    }
  }
  const lead = notificationPaneTab(props.visibleTabs, props.team[0] ?? '')
  // Why: the dots decay stale states like the sidebar; tabs change with each status update.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => setNow(Date.now()), [props.visibleTabs])
  return (
    <View style={styles.bar} testID="session-focus-bar">
      <View style={styles.head}>
        <Text style={styles.headLabel} numberOfLines={1}>
          {t('focusedView')}
        </Text>
        <Pressable
          onPress={() => router.setParams({ focus: '', team: '' })}
          accessibilityRole="button"
          hitSlop={8}
          testID="session-focus-all-tabs"
        >
          <Text style={styles.allTabsText}>{t('allTabs')}</Text>
        </Pressable>
      </View>
      {tabs.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillsContent}
          keyboardShouldPersistTaps="handled"
          accessibilityRole="tablist"
        >
          {tabs.map((tab) => {
            const selected = tab.id === props.activeSessionTabId
            const state = tabAgentState(tab, now)
            return (
              <Pressable
                key={tab.id}
                style={({ pressed }) => [
                  styles.pill,
                  selected && styles.pillActive,
                  pressed && styles.pressed
                ]}
                onPress={() => props.switchSessionTab(tab)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                testID={`session-focus-pill-${tab.id}`}
              >
                {state ? <AgentStateDot state={state} /> : null}
                <Text
                  style={[styles.pillText, selected && styles.pillTextActive]}
                  numberOfLines={1}
                >
                  {getMobileSessionTabTitle(tab)}
                </Text>
                {tab === lead ? <Text style={styles.leadTag}>{t('lead')}</Text> : null}
              </Pressable>
            )
          })}
        </ScrollView>
      ) : null}
      {canChat ? (
        <View style={styles.segment} accessibilityRole="tablist">
          <Segment
            selected={isChat}
            label={t('chat')}
            icon={MessageSquare}
            onPress={() => setView(true)}
            testID="session-focus-chat"
          />
          <Segment
            selected={!isChat}
            label={t('terminal')}
            icon={SquareTerminal}
            onPress={() => setView(false)}
            testID="session-focus-terminal"
          />
        </View>
      ) : null}
    </View>
  )
}

/** The pill's state dot: the same reading of a pane's agent status the sidebar uses. */
function tabAgentState(tab: MobileSessionTab, now: number): AgentDotState | null {
  const status = tab.type === 'terminal' ? tab.agentStatus : null
  if (!status) {
    return null
  }
  return agentDotState(
    {
      state: status.state,
      workingMode: status.workingMode,
      interrupted: status.interrupted === true,
      updatedAt: status.updatedAt
    },
    now
  )
}

function Segment(props: {
  selected: boolean
  label: string
  icon: typeof MessageSquare
  onPress: () => void
  testID: string
}) {
  const Icon = props.icon
  return (
    <Pressable
      style={[styles.segmentItem, props.selected && styles.segmentItemActive]}
      onPress={props.onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: props.selected }}
      testID={props.testID}
    >
      <Icon size={14} color={props.selected ? colors.textPrimary : colors.textMuted} />
      <Text style={[styles.segmentText, props.selected && styles.segmentTextActive]}>
        {props.label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bar: { paddingBottom: spacing.sm, gap: spacing.sm },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl
  },
  headLabel: { flexShrink: 1, color: colors.textMuted, fontSize: 11 },
  allTabsText: { color: colors.textSecondary, fontSize: 11, textDecorationLine: 'underline' },
  pressed: { transform: [{ scale: 0.96 }] },
  pillsContent: { gap: 6, paddingHorizontal: spacing.lg },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  pillActive: { backgroundColor: colors.bgRaised, borderColor: colors.textMuted },
  pillText: { color: colors.textSecondary, fontSize: 12, maxWidth: 140 },
  pillTextActive: { color: colors.textPrimary },
  leadTag: { color: colors.textMuted, fontSize: 10 },
  segment: {
    flexDirection: 'row',
    gap: 2,
    marginHorizontal: spacing.lg,
    padding: 3,
    borderRadius: 10,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 32,
    borderRadius: 7
  },
  segmentItemActive: { backgroundColor: colors.bgRaised },
  segmentText: { color: colors.textMuted, fontSize: 13, fontWeight: '500' },
  segmentTextActive: { color: colors.textPrimary }
})
