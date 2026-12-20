import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { AgentStateDot } from '../components/AgentStateDot'
import { needsYouCatalog } from '../i18n/catalogs/needs-you'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, radii, spacing, typography } from '../theme/mobile-theme'
import { formatTimeAgo } from '../worktree/agent-row-display'
import type { MobileNeedsYouRow } from './mobile-needs-you-rows'

/** One agent waiting on the user; "Reply" opens its session, where the prompt card answers it. */
export const NeedsYouCard = memo(function NeedsYouCard({
  row,
  hostName,
  now,
  highlighted,
  onReply
}: {
  row: MobileNeedsYouRow
  hostName: string | undefined
  now: number
  highlighted: boolean
  onReply: (row: MobileNeedsYouRow) => void
}) {
  const t = useMobileTranslation(needsYouCatalog)
  const location = [row.projectName, row.branch, hostName].filter(Boolean).join(' · ')
  return (
    <View style={[styles.card, highlighted && styles.cardHighlighted]}>
      <View style={styles.header}>
        <AgentStateDot state={row.kind} />
        <Text style={styles.workspace} numberOfLines={1}>
          {row.workspaceName}
        </Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {row.kind === 'blocked' ? t('kindPermission') : t('kindNeedsInput')}
          </Text>
        </View>
        <Text style={styles.age}>{formatTimeAgo(row.stateStartedAt, now)}</Text>
      </View>
      {row.promptText ? (
        <Text style={styles.prompt} numberOfLines={3}>
          {row.promptText}
        </Text>
      ) : null}
      <View style={styles.footer}>
        <Text style={styles.location} numberOfLines={1}>
          {location}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('replyTo', { workspace: row.workspaceName })}
          hitSlop={6}
          style={({ pressed }) => [styles.reply, pressed && styles.replyPressed]}
          onPress={() => onReply(row)}
        >
          <Text style={styles.replyText}>{t('reply')}</Text>
        </Pressable>
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel
  },
  cardHighlighted: { borderColor: colors.accentBlue, borderWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  workspace: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600'
  },
  badge: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    borderRadius: radii.row,
    paddingHorizontal: 6,
    paddingVertical: 1
  },
  badgeText: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  age: {
    marginLeft: 'auto',
    color: colors.textMuted,
    fontSize: typography.metaSize,
    fontVariant: ['tabular-nums']
  },
  prompt: {
    color: colors.textPrimary,
    fontSize: typography.bodySize,
    lineHeight: typography.bodySize + 6
  },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  location: {
    flex: 1,
    color: colors.textMuted,
    fontFamily: typography.monoFamily,
    fontSize: 11
  },
  reply: {
    minHeight: 44,
    minWidth: 96,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.button,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentBlue
  },
  replyPressed: { opacity: 0.7 },
  replyText: { color: colors.onAccent, fontSize: typography.bodySize, fontWeight: '600' }
})
