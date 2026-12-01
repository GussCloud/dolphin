import { StyleSheet, Text, View } from 'react-native'
import type { MobileRenderableRepoIcon } from '../host-screen/host-screen-reply-schema'
import { AgentStateDot } from '../components/AgentStateDot'
import { MobileAgentIcon } from '../components/MobileAgentIcon'
import { MobileRepoIcon } from '../components/MobileRepoIcon'
import { projectDeckCatalog } from '../i18n/catalogs/project-deck'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, radii, spacing, typography } from '../theme/mobile-theme'
import { formatAgentTypeLabel } from '../../../src/shared/agent-type-label'
import { agentStateLabel, formatTimeAgo } from '../worktree/agent-row-display'
import { isAttentionState, type ProjectCard } from './project-deck-model'

const AGENT_COLORS = {
  attention: colors.statusRed,
  running: colors.agentWorking,
  finished: colors.agentDone
} as const

/** One project in the deck: who needs the user, who is running, and its first agents with their team size. */
export function ProjectDeckCard(props: {
  card: ProjectCard
  color: string
  repoIcon: MobileRenderableRepoIcon | null
  hostName: string
  now: number
}) {
  const t = useMobileTranslation(projectDeckCatalog)
  const { card } = props
  const faces = card.agents.flatMap((agent) => [agent, ...agent.team]).slice(0, 5)
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.repoIcon}>
          <MobileRepoIcon repoIcon={props.repoIcon} size={22} color={props.color} />
        </View>
        <View style={styles.title}>
          <Text style={styles.name} numberOfLines={1}>
            {card.repo}
          </Text>
          {props.hostName ? (
            <Text style={styles.sub} numberOfLines={1}>
              {props.hostName}
            </Text>
          ) : null}
        </View>
        <Text style={styles.countChip} numberOfLines={1}>
          {t('workspaces', { count: card.worktrees.length })}
        </Text>
      </View>
      <View style={styles.tally}>
        <Stat value={card.needYou} label={t('statNeedYou')} color={AGENT_COLORS.attention} />
        <Stat value={card.running} label={t('running')} color={AGENT_COLORS.running} />
        <Stat value={card.finished} label={t('finished')} color={AGENT_COLORS.finished} />
      </View>
      <Text style={styles.label}>
        {t('agentsLabel')} · {card.agents.length}
        {card.teammateCount > 0 ? ` · ${t('teammatesCount', { count: card.teammateCount })}` : ''}
      </Text>
      {card.agents.length === 0 ? (
        <Text style={styles.empty}>{t('noTeammates')}</Text>
      ) : (
        <View style={styles.rows}>
          {card.agents.slice(0, 3).map((mate) => (
            <View key={mate.key} style={styles.row}>
              <View style={styles.ind}>
                <AgentStateDot state={mate.state} />
              </View>
              <View style={styles.rowMain}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {mate.name}
                  {mate.agentType ? ` · ${formatAgentTypeLabel(mate.agentType)}` : ''}
                  {mate.team.length > 0 ? (
                    <Text style={styles.rowTeam}>
                      {' '}
                      · {t('teamOf', { count: mate.team.length })}
                    </Text>
                  ) : null}
                </Text>
                <Text style={styles.rowMeta} numberOfLines={1}>
                  {mate.worktree.branch}
                </Text>
              </View>
              <Text
                style={[styles.rowState, isAttentionState(mate.state) && styles.attention]}
                numberOfLines={1}
              >
                {agentStateLabel(mate.state)}
              </Text>
            </View>
          ))}
        </View>
      )}
      <View style={styles.foot}>
        <View style={styles.faces}>
          {faces.map((row, index) => (
            <View key={row.key} style={[styles.face, index > 0 && styles.faceStacked]}>
              {row.agentType ? <MobileAgentIcon agentId={row.agentType} size={12} /> : null}
            </View>
          ))}
        </View>
        <Text style={styles.ago}>
          {card.lastActivityAt > 0 ? formatTimeAgo(card.lastActivityAt, props.now) : ''}
        </Text>
        <View style={styles.open}>
          <Text style={styles.openText}>{t('open')}</Text>
        </View>
      </View>
    </View>
  )
}

function Stat(props: { value: number; label: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{props.value}</Text>
      <View style={styles.statLabelRow}>
        <View style={[styles.statDot, { backgroundColor: props.color }]} />
        <Text style={styles.statLabel} numberOfLines={1}>
          {props.label}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { flex: 1, padding: spacing.lg, gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  repoIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: { flex: 1, minWidth: 0 },
  name: { color: colors.textPrimary, fontSize: 18, fontWeight: '700' },
  sub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  countChip: {
    color: colors.textSecondary,
    fontSize: 11,
    backgroundColor: colors.bgRaised,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontVariant: ['tabular-nums']
  },
  tally: { flexDirection: 'row', gap: spacing.sm },
  stat: {
    flex: 1,
    backgroundColor: colors.bgBase,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: spacing.sm,
    paddingHorizontal: 10
  },
  statValue: {
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '600',
    fontVariant: ['tabular-nums']
  },
  statLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statDot: { width: 6, height: 6, borderRadius: 3 },
  statLabel: { color: colors.textSecondary, fontSize: 11, flexShrink: 1 },
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: -6
  },
  empty: { color: colors.textMuted, fontSize: 13 },
  rows: { marginHorizontal: -spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 9,
    paddingHorizontal: spacing.lg
  },
  ind: { width: 20, alignItems: 'center' },
  rowMain: { flex: 1, minWidth: 0 },
  rowName: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  rowTeam: { color: colors.textMuted, fontSize: 12, fontWeight: '500' },
  rowMeta: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: typography.monoFamily,
    marginTop: 2
  },
  rowState: { color: colors.textSecondary, fontSize: 11, maxWidth: 110 },
  attention: { color: AGENT_COLORS.attention },
  foot: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'center'
  },
  faces: { flexDirection: 'row' },
  face: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: colors.bgRaised,
    borderWidth: 2,
    borderColor: colors.bgPanel,
    alignItems: 'center',
    justifyContent: 'center'
  },
  faceStacked: { marginLeft: -6 },
  ago: { color: colors.textMuted, fontSize: 12, marginLeft: spacing.sm, marginRight: 'auto' },
  open: {
    minHeight: 36,
    borderRadius: radii.button + 3,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.bgRaised,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    justifyContent: 'center'
  },
  openText: { color: colors.textPrimary, fontSize: 13, fontWeight: '600' }
})
