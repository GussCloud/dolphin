import { useRouter } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { worktreeActivate } from '../host-screen/host-screen-operations'
import { projectDeckCatalog } from '../i18n/catalogs/project-deck'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { mobileSessionPath } from '../session/mobile-session-route'
import { MobileRepoIcon } from '../components/MobileRepoIcon'
import { colors, spacing } from '../theme/mobile-theme'
import { repoColor } from '../worktree/repo-color'
import { ProjectAgentBlock } from './ProjectAgentRows'
import { agentTeamPaneKeys, type ProjectAgent, type ProjectAgentRow } from './project-deck-model'
import { useProjectTeammates } from './use-project-teammates'

/** A project's agents, each with its team folded under it; tapping one opens a session focused on it. */
export function ProjectTeammatesScreen(props: { hostId: string; projectKey: string }) {
  const t = useMobileTranslation(projectDeckCatalog)
  const router = useRouter()
  const { card, loaded, now, defaultView, hostName, client } = useProjectTeammates(
    props.hostId,
    props.projectKey
  )
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())

  function toggleTeam(agent: ProjectAgent): void {
    setExpanded((current) => {
      const next = new Set(current)
      if (!next.delete(agent.key)) {
        next.add(agent.key)
      }
      return next
    })
  }

  function open(row: ProjectAgentRow, lead: ProjectAgent): void {
    if (client) {
      void worktreeActivate
        .request(client, {
          worktree: `id:${row.worktree.worktreeId}`,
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
        worktreeId: row.worktree.worktreeId,
        name: row.worktree.displayName || row.worktree.repo,
        paneKey: row.paneKey,
        focusTeam: agentTeamPaneKeys(lead)
      })
    )
  }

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
          <Text style={styles.hostTitle} numberOfLines={1}>
            {hostName}
          </Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {!loaded ? <Text style={styles.empty}>{t('loading')}</Text> : null}
        {loaded && !card ? <Text style={styles.empty}>{t('projectGone')}</Text> : null}
        {card ? (
          <View style={styles.head}>
            <View style={styles.repoIcon}>
              <MobileRepoIcon repoIcon={null} size={22} color={repoColor(card.repo)} />
            </View>
            <View style={styles.titleWrap}>
              <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                {card.repo}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {[
                  t('agentsCount', { count: card.agents.length }),
                  card.teammateCount > 0
                    ? t('teammatesInTeam', { count: card.teammateCount })
                    : null,
                  t('workspaces', { count: card.worktrees.length })
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          </View>
        ) : null}
        {card ? (
          <View style={styles.summary}>
            <Chip color={colors.statusRed} value={card.needYou} label={t('summaryNeedYou')} />
            <Chip color={colors.agentWorking} value={card.running} label={t('summaryRunning')} />
            <Chip color={colors.agentDone} value={card.finished} label={t('summaryFinished')} />
          </View>
        ) : null}
        {card && card.agents.length === 0 ? (
          <Text style={styles.empty}>{t('noTeammates')}</Text>
        ) : null}
        {card && card.agents.length > 0 ? (
          <Text style={styles.group}>
            {t('agentsLabel')} <Text style={styles.groupCount}>{card.agents.length}</Text>
          </Text>
        ) : null}
        {card?.agents.map((agent) => (
          <ProjectAgentBlock
            key={agent.key}
            agent={agent}
            now={now}
            view={defaultView}
            expanded={expanded.has(agent.key)}
            onToggleTeam={() => toggleTeam(agent)}
            onOpen={(row) => open(row, agent)}
          />
        ))}
      </ScrollView>
    </SafeAreaView>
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
  hostTitle: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md
  },
  repoIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: { color: colors.textPrimary, fontSize: 20, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: 12, marginTop: 1 },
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
  groupCount: { fontWeight: '500' }
})
