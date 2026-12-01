import { ChevronDown, ChevronRight, MessageSquare, SquareTerminal } from 'lucide-react-native'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { AgentStateDot } from '../components/AgentStateDot'
import { MobileAgentIcon } from '../components/MobileAgentIcon'
import { projectDeckCatalog } from '../i18n/catalogs/project-deck'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, spacing, typography } from '../theme/mobile-theme'
import { agentStateLabel, formatTimeAgo } from '../worktree/agent-row-display'
import { isAttentionState, type ProjectAgent, type ProjectAgentRow } from './project-deck-model'

type RowProps = {
  now: number
  view: 'chat' | 'terminal'
  onOpen: (row: ProjectAgentRow) => void
}

/** One top-level agent; its teammates stay folded under it instead of opening as tabs. */
export function ProjectAgentBlock(
  props: RowProps & { agent: ProjectAgent; expanded: boolean; onToggleTeam: () => void }
) {
  const t = useMobileTranslation(projectDeckCatalog)
  const { agent } = props
  const teamNeedYou = agent.team.filter((row) => isAttentionState(row.state)).length
  const Chevron = props.expanded ? ChevronDown : ChevronRight
  return (
    <View>
      <AgentRow {...props} row={agent} lead={agent.team.length > 0} />
      {agent.team.length > 0 ? (
        <Pressable
          style={({ pressed }) => [styles.teamToggle, pressed && styles.pressed]}
          onPress={props.onToggleTeam}
          accessibilityRole="button"
          accessibilityState={{ expanded: props.expanded }}
          testID={`team-toggle-${agent.paneKey}`}
        >
          <Chevron size={14} color={colors.textMuted} />
          <Text style={styles.teamLabel}>{t('teamToggle', { count: agent.team.length })}</Text>
          {teamNeedYou > 0 ? (
            <Text style={styles.teamNeed}>{t('teamNeedYou', { count: teamNeedYou })}</Text>
          ) : null}
          <View style={styles.teamDots}>
            {agent.team.slice(0, 6).map((row) => (
              <AgentStateDot key={row.key} state={row.state} />
            ))}
          </View>
        </Pressable>
      ) : null}
      {props.expanded
        ? agent.team.map((row) => <AgentRow key={row.key} {...props} row={row} nested />)
        : null}
    </View>
  )
}

function AgentRow(props: RowProps & { row: ProjectAgentRow; lead?: boolean; nested?: boolean }) {
  const t = useMobileTranslation(projectDeckCatalog)
  const { row } = props
  const attention = isAttentionState(row.state)
  const ViewIcon = props.view === 'chat' ? MessageSquare : SquareTerminal
  return (
    <Pressable
      style={({ pressed }) => [
        styles.row,
        props.nested && styles.rowNested,
        attention && styles.rowAttention,
        pressed && styles.pressed
      ]}
      onPress={() => props.onOpen(row)}
      accessibilityRole="button"
      accessibilityLabel={`${row.name}, ${agentStateLabel(row.state)}`}
      testID={`agent-${row.paneKey}`}
    >
      <View style={[styles.icon, props.nested && styles.iconNested]}>
        {row.agentType ? (
          <MobileAgentIcon agentId={row.agentType} size={props.nested ? 14 : 18} />
        ) : null}
        <View style={styles.iconState}>
          <AgentStateDot state={row.state} />
        </View>
      </View>
      <View style={styles.main}>
        <View style={styles.rowTop}>
          <Text style={styles.name} numberOfLines={1}>
            {row.name}
          </Text>
          {props.lead ? <Text style={styles.leadBadge}>{t('lead')}</Text> : null}
          <Text style={styles.time}>{formatTimeAgo(row.updatedAt, props.now)}</Text>
        </View>
        <Text style={styles.message} numberOfLines={props.nested ? 1 : 2}>
          {row.message}
        </Text>
        <View style={styles.rowFoot}>
          <Text style={[styles.state, attention && styles.stateAttention]}>
            {agentStateLabel(row.state)}
          </Text>
          {props.nested ? null : (
            <Text style={styles.branch} numberOfLines={1}>
              {row.worktree.branch}
            </Text>
          )}
          <View style={styles.opens}>
            <ViewIcon size={11} color={colors.textMuted} />
            <Text style={styles.opensText}>
              {props.view === 'chat' ? t('opensChat') : t('opensTerminal')}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingLeft: 18,
    paddingRight: spacing.xl,
    borderLeftWidth: 2,
    borderLeftColor: 'transparent'
  },
  rowNested: { paddingLeft: 18 + 36 + spacing.md, paddingVertical: 10 },
  rowAttention: { borderLeftColor: colors.statusRed },
  pressed: { backgroundColor: colors.bgPanel },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center'
  },
  iconNested: { width: 28, height: 28, borderRadius: 8 },
  iconState: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.bgBase,
    alignItems: 'center',
    justifyContent: 'center'
  },
  main: { flex: 1, minWidth: 0 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { color: colors.textPrimary, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  leadBadge: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  time: { marginLeft: 'auto', color: colors.textMuted, fontSize: 11 },
  message: { color: colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 3 },
  rowFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, minWidth: 0 },
  state: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  stateAttention: { color: colors.statusRed },
  branch: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: typography.monoFamily,
    flexShrink: 1
  },
  opens: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 },
  opensText: { color: colors.textMuted, fontSize: 11 },
  teamToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingLeft: 18 + 36 + spacing.md - 4,
    paddingRight: spacing.xl
  },
  teamLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  teamNeed: { color: colors.statusRed, fontSize: 12 },
  teamDots: { marginLeft: 'auto', flexDirection: 'row', gap: 4 }
})
