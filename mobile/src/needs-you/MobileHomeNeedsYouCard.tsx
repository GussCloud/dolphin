import { ChevronRight, MessageSquare } from 'lucide-react-native'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useNow } from '../hooks/use-now'
import { needsYouCatalog } from '../i18n/catalogs/needs-you'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, radii, spacing } from '../theme/mobile-theme'
import { formatTimeAgo } from '../worktree/agent-row-display'
import type { MobileNeedsYouSummary } from './mobile-needs-you-rows'

/** Home entry to the "Needs you" inbox, shown only while at least one agent waits. */
export function MobileHomeNeedsYouCard({
  summary,
  onOpen
}: {
  summary: MobileNeedsYouSummary
  onOpen: () => void
}) {
  const now = useNow(30_000)
  const t = useMobileTranslation(needsYouCatalog)
  const total = summary.permissions + summary.questions
  const parts = [
    summary.permissions > 0 ? t('permissionCount', { count: summary.permissions }) : null,
    summary.questions > 0 ? t('questionCount', { count: summary.questions }) : null,
    summary.oldestStartedAt !== null
      ? t('homeCardOldest', { age: formatTimeAgo(summary.oldestStartedAt, now) })
      : null
  ].filter((part): part is string => part !== null)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('openNeedsYou')}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={onOpen}
    >
      <View style={styles.icon}>
        <MessageSquare size={18} color={colors.textSecondary} />
        <View style={styles.dot} />
      </View>
      <View style={styles.main}>
        <Text style={styles.title}>{t('homeCardTitle')}</Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {parts.join(' · ')}
        </Text>
      </View>
      <View style={styles.count}>
        <Text style={styles.countText}>{total}</Text>
      </View>
      <ChevronRight size={16} color={colors.textMuted} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgPanel,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.card,
    minHeight: 72,
    paddingHorizontal: spacing.md,
    paddingVertical: 12
  },
  cardPressed: { backgroundColor: colors.bgRaised },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14
  },
  dot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.statusRed
  },
  main: { flex: 1, minWidth: 0 },
  title: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  subtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 3 },
  count: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: spacing.sm,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.statusRed,
    marginHorizontal: spacing.sm
  },
  countText: { color: colors.onAccent, fontSize: 12, fontWeight: '700' }
})
