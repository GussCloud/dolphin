import { useLocalSearchParams } from 'expo-router'
import { MessageSquare, SquareTerminal } from 'lucide-react-native'
import { useMemo } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { MobileAgentIcon } from '../components/MobileAgentIcon'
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
import {
  getMobileSessionTabTitle,
  resolveMobileTerminalTabAgentId
} from './mobile-terminal-tab-agent'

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
  return (
    <View style={styles.bar} testID="session-focus-bar">
      <View style={styles.head}>
        <Text style={styles.headLabel} numberOfLines={1}>
          {t('focusedView')}
        </Text>
        <Pressable
          style={({ pressed }) => [styles.allTabs, pressed && styles.pressed]}
          onPress={() => router.setParams({ focus: '', team: '' })}
          accessibilityRole="button"
          testID="session-focus-all-tabs"
        >
          <Text style={styles.allTabsText}>{t('allTabs')}</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {tabs.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.pills}
            contentContainerStyle={styles.pillsContent}
            keyboardShouldPersistTaps="handled"
          >
            {tabs.map((tab) => {
              const selected = tab.id === props.activeSessionTabId
              const agentId =
                tab.type === 'agent-session'
                  ? tab.agent
                  : tab.type === 'terminal'
                    ? resolveMobileTerminalTabAgentId(tab)
                    : null
              return (
                <Pressable
                  key={tab.id}
                  style={[styles.pill, selected && styles.pillActive]}
                  onPress={() => props.switchSessionTab(tab)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  testID={`session-focus-pill-${tab.id}`}
                >
                  {agentId ? <MobileAgentIcon agentId={agentId} size={12} /> : null}
                  <Text
                    style={[styles.pillText, selected && styles.pillTextActive]}
                    numberOfLines={1}
                  >
                    {getMobileSessionTabTitle(tab)}
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>
        ) : (
          <View style={styles.pills} />
        )}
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
    </View>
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
      <Icon size={12} color={props.selected ? colors.textPrimary : colors.textMuted} />
      <Text style={[styles.segmentText, props.selected && styles.segmentTextActive]}>
        {props.label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headLabel: { flex: 1, color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  allTabs: { paddingHorizontal: spacing.sm, minHeight: 28, justifyContent: 'center' },
  allTabsText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pills: { flex: 1 },
  pillsContent: { gap: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    maxWidth: 160
  },
  pillActive: { backgroundColor: colors.bgRaised, borderColor: colors.textMuted },
  pillText: { color: colors.textSecondary, fontSize: 12, flexShrink: 1 },
  pillTextActive: { color: colors.textPrimary, fontWeight: '600' },
  segment: {
    flexDirection: 'row',
    padding: 2,
    borderRadius: 9,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  segmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 7
  },
  segmentItemActive: { backgroundColor: colors.bgRaised },
  segmentText: { color: colors.textMuted, fontSize: 12 },
  segmentTextActive: { color: colors.textPrimary, fontWeight: '600' }
})
