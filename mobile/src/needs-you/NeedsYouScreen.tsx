import { CheckCircle2, ChevronLeft } from 'lucide-react-native'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useNow } from '../hooks/use-now'
import { needsYouCatalog } from '../i18n/catalogs/needs-you'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useOpenHostStackRoute } from '../navigation/use-open-host-stack-route'
import { mobileSessionRouteTarget } from '../session/mobile-session-route'
import { colors, spacing, typography } from '../theme/mobile-theme'
import type { MobileNeedsYouKind, MobileNeedsYouRow } from './mobile-needs-you-rows'
import { NeedsYouCard } from './NeedsYouCard'
import { useNeedsYouCatalogs } from './use-needs-you-catalogs'

type KindFilter = 'all' | MobileNeedsYouKind

// Ages are minute-grained, so a 30s tick is enough (the desktop section uses the same).
const AGE_TICK_MS = 30_000

function rowKey(row: MobileNeedsYouRow): string {
  return `${row.hostId}\u0000${row.paneKey}`
}

/** Every agent waiting on the user across paired hosts; a "needs input" push lands here. */
export function NeedsYouScreen({
  focusHostId,
  focusWorktreeId,
  onBack
}: {
  focusHostId?: string
  focusWorktreeId?: string
  onBack: () => void
}) {
  const t = useMobileTranslation(needsYouCatalog)
  const insets = useSafeAreaInsets()
  const { rows, hostNameById, unreachableHostNames, loaded, hostCount } = useNeedsYouCatalogs()
  const [filter, setFilter] = useState<KindFilter>('all')
  const now = useNow(AGE_TICK_MS)
  const openHostStackRoute = useOpenHostStackRoute()

  const visibleRows = useMemo(
    () => (filter === 'all' ? rows : rows.filter((row) => row.kind === filter)),
    [filter, rows]
  )
  const permissionCount = useMemo(() => rows.filter((row) => row.kind === 'blocked').length, [rows])

  const onReply = useCallback(
    (row: MobileNeedsYouRow) => {
      openHostStackRoute(
        row.hostId,
        mobileSessionRouteTarget({
          hostId: row.hostId,
          worktreeId: row.worktreeId,
          paneKey: row.paneKey
        })
      )
    },
    [openHostStackRoute]
  )

  const chips: { key: KindFilter; label: string; count: number }[] = [
    { key: 'all', label: t('filterAll'), count: rows.length },
    { key: 'blocked', label: t('filterPermissions'), count: permissionCount },
    { key: 'waiting', label: t('filterQuestions'), count: rows.length - permissionCount }
  ]

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.topRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          hitSlop={4}
          style={styles.backButton}
          onPress={onBack}
        >
          <ChevronLeft size={22} color={colors.textSecondary} />
        </Pressable>
        <Text style={styles.heading} accessibilityRole="header">
          {t('title')}
        </Text>
        {rows.length > 0 ? (
          <View style={styles.countBadge}>
            <Text style={styles.countText}>{rows.length}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.subtitle}>{t('subtitle')}</Text>

      <View style={styles.chips} accessibilityRole="tablist" accessibilityLabel={t('filtersLabel')}>
        {chips.map((chip) => {
          const selected = filter === chip.key
          return (
            <Pressable
              key={chip.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => setFilter(chip.key)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {chip.label} {chip.count}
              </Text>
            </Pressable>
          )
        })}
      </View>

      {unreachableHostNames.length > 0 ? (
        <Text style={styles.notice}>
          {t('unreachable', { hosts: unreachableHostNames.join(', ') })}
        </Text>
      ) : null}

      <FlatList
        data={visibleRows}
        keyExtractor={rowKey}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: insets.bottom + spacing.xl },
          visibleRows.length === 0 && styles.listEmpty
        ]}
        ItemSeparatorComponent={Separator}
        renderItem={({ item }) => (
          <NeedsYouCard
            row={item}
            hostName={hostNameById.get(item.hostId)}
            now={now}
            highlighted={item.hostId === focusHostId && item.worktreeId === focusWorktreeId}
            onReply={onReply}
          />
        )}
        ListEmptyComponent={
          hostCount === 0 && loaded ? (
            <EmptyState title={t('noHosts')} />
          ) : !loaded ? (
            <View style={styles.empty}>
              <ActivityIndicator color={colors.textSecondary} />
              <Text style={styles.emptyBody}>{t('connecting')}</Text>
            </View>
          ) : (
            <EmptyState title={t('emptyTitle')} body={t('emptyBody')} />
          )
        }
      />
    </View>
  )
}

function Separator() {
  return <View style={styles.separator} />
}

function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <View style={styles.empty}>
      <CheckCircle2 size={36} color={colors.agentDone} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgBase },
  topRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm
  },
  heading: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  countBadge: {
    marginLeft: spacing.sm,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgRaised
  },
  countText: { color: colors.textPrimary, fontSize: typography.metaSize, fontWeight: '600' },
  subtitle: {
    color: colors.textMuted,
    fontSize: typography.metaSize,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xs
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: 18,
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel
  },
  chipSelected: { backgroundColor: colors.textPrimary, borderColor: colors.textPrimary },
  chipText: { color: colors.textPrimary, fontSize: 13, fontWeight: '600' },
  chipTextSelected: { color: colors.bgBase },
  notice: {
    color: colors.textSecondary,
    fontSize: typography.metaSize,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm
  },
  listContent: { paddingHorizontal: spacing.lg },
  listEmpty: { flexGrow: 1 },
  separator: { height: spacing.md },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl * 2
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center'
  },
  emptyBody: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 280
  }
})
