import { useRouter } from 'expo-router'
import { ChevronLeft, MessageSquare, SquareTerminal } from 'lucide-react-native'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AgentStateDot } from '../components/AgentStateDot'
import { MobileAgentIcon } from '../components/MobileAgentIcon'
import { worktreeActivate } from '../host-screen/host-screen-operations'
import { projectDeckCatalog } from '../i18n/catalogs/project-deck'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { mobileSessionPath } from '../session/mobile-session-route'
import { colors, spacing, typography } from '../theme/mobile-theme'
import { agentStateLabel, formatTimeAgo } from '../worktree/agent-row-display'
import { isAttentionState, isRunningState, type ProjectTeammate } from './project-deck-model'
import { useProjectTeammates } from './use-project-teammates'

/** A project's agents in the states the sidebar shows; tapping one opens its session on that agent. */
export function ProjectTeammatesScreen(props: { hostId: string; projectKey: string }) {
  const t = useMobileTranslation(projectDeckCatalog)
  const router = useRouter()
  const { card, loaded, now, defaultView, client } = useProjectTeammates(
    props.hostId,
    props.projectKey
  )

  function open(mate: ProjectTeammate): void {
    if (client) {
      void worktreeActivate
        .request(client, {
          worktree: `id:${mate.worktree.worktreeId}`,
          notifyClients: false,
          navigation: 'caller'
        })
        .catch(() => null)
    }
    // Why a plain push: this screen is already inside the host stack. useOpenMobileSession is for
    // callers outside it — it pushes the host index first, which from here lands on the deck.
    router.push(
      mobileSessionPath({
        hostId: props.hostId,
        worktreeId: mate.worktree.worktreeId,
        name: mate.worktree.displayName || mate.worktree.repo,
        paneKey: mate.paneKey
      })
    )
  }

  const groups = card
    ? ([
        ['needYou', card.teammates.filter((m) => isAttentionState(m.state))],
        ['running', card.teammates.filter((m) => isRunningState(m.state))],
        [
          'finished',
          card.teammates.filter((m) => !isAttentionState(m.state) && !isRunningState(m.state))
        ]
      ] as const)
    : []

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable
          style={styles.back}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t('back')}
        >
          <ChevronLeft size={20} color={colors.textSecondary} />
        </Pressable>
        <View style={styles.titleWrap}>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {card?.repo ?? ''}
          </Text>
          {card ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {t('workspaces', { count: card.worktrees.length })}
            </Text>
          ) : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {!loaded ? <Text style={styles.empty}>{t('loading')}</Text> : null}
        {loaded && !card ? <Text style={styles.empty}>{t('projectGone')}</Text> : null}
        {card ? (
          <View style={styles.summary}>
            <Chip color={colors.statusRed} value={card.needYou} label={t('needYou')} />
            <Chip color={colors.agentWorking} value={card.running} label={t('running')} />
            <Chip color={colors.agentDone} value={card.finished} label={t('finished')} />
          </View>
        ) : null}
        {card && card.teammates.length === 0 ? (
          <Text style={styles.empty}>{t('noTeammates')}</Text>
        ) : null}
        {groups.map(([key, mates]) =>
          mates.length === 0 ? null : (
            <View key={key}>
              <Text style={styles.group}>
                {t(key)} <Text style={styles.groupCount}>{mates.length}</Text>
              </Text>
              {mates.map((mate) => (
                <TeammateRow
                  key={mate.key}
                  mate={mate}
                  now={now}
                  view={defaultView}
                  viewLabel={defaultView === 'chat' ? t('opensChat') : t('opensTerminal')}
                  onPress={() => open(mate)}
                />
              ))}
            </View>
          )
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function TeammateRow(props: {
  mate: ProjectTeammate
  now: number
  view: 'chat' | 'terminal'
  viewLabel: string
  onPress: () => void
}) {
  const { mate } = props
  const attention = isAttentionState(mate.state)
  const ViewIcon = props.view === 'chat' ? MessageSquare : SquareTerminal
  return (
    <Pressable
      style={({ pressed }) => [
        styles.row,
        attention && styles.rowAttention,
        pressed && styles.rowPressed
      ]}
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${mate.name}, ${agentStateLabel(mate.state)}`}
      testID={`teammate-${mate.paneKey}`}
    >
      <View style={styles.agent}>
        {mate.agentType ? <MobileAgentIcon agentId={mate.agentType} size={18} /> : null}
        <View style={styles.agentState}>
          <AgentStateDot state={mate.state} />
        </View>
      </View>
      <View style={styles.main}>
        <View style={styles.rowTop}>
          <Text style={styles.name} numberOfLines={1}>
            {mate.name}
          </Text>
          <Text style={styles.time}>{formatTimeAgo(mate.updatedAt, props.now)}</Text>
        </View>
        <Text style={styles.message} numberOfLines={2}>
          {mate.message}
        </Text>
        <View style={styles.rowFoot}>
          <Text style={[styles.state, attention && styles.stateAttention]}>
            {agentStateLabel(mate.state)}
          </Text>
          <Text style={styles.branch} numberOfLines={1}>
            {mate.worktree.branch}
          </Text>
          <View style={styles.opens}>
            <ViewIcon size={11} color={colors.textMuted} />
            <Text style={styles.opensText}>{props.viewLabel}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  )
}

function Chip(props: { color: string; value: number; label: string }) {
  return (
    <View style={styles.chip}>
      <View style={[styles.chipDot, { backgroundColor: props.color }]} />
      <Text style={styles.chipValue}>{props.value}</Text>
      <Text style={styles.chipLabel}>{props.label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgBase },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    minHeight: 52
  },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  titleWrap: { flex: 1, minWidth: 0 },
  title: { color: colors.textPrimary, fontSize: 18, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: 12 },
  content: { paddingBottom: spacing.xl * 3 },
  empty: { color: colors.textMuted, fontSize: 13, padding: spacing.xl },
  summary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipValue: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums']
  },
  chipLabel: { color: colors.textSecondary, fontSize: 12 },
  group: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.xl,
    paddingTop: 18,
    paddingBottom: 6
  },
  groupCount: { fontWeight: '500' },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingLeft: 18,
    paddingRight: spacing.xl,
    borderLeftWidth: 2,
    borderLeftColor: 'transparent'
  },
  rowAttention: { borderLeftColor: colors.statusRed },
  rowPressed: { backgroundColor: colors.bgPanel },
  agent: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center'
  },
  agentState: {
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
  opensText: { color: colors.textMuted, fontSize: 11 }
})
