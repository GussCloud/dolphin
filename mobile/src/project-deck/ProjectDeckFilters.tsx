import { Pressable, StyleSheet, Text, View } from 'react-native'
import { projectDeckCatalog } from '../i18n/catalogs/project-deck'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, spacing } from '../theme/mobile-theme'

/** The list's own filters, surfaced above the deck so a missing card is never a mystery. */
export function ProjectDeckFilters(props: {
  hideSleeping: boolean
  repoFilterCount: number
  hiddenProjectCount: number
  onToggleHideSleeping: () => void
  onOpenRepoFilter: () => void
}) {
  const t = useMobileTranslation(projectDeckCatalog)
  return (
    <View style={styles.row} accessibilityRole="toolbar">
      <FilterChip
        pressed={props.hideSleeping}
        label={t('filterHideSleeping')}
        onPress={props.onToggleHideSleeping}
        testID="deck-filter-sleeping"
      />
      <FilterChip
        pressed={props.repoFilterCount > 0}
        label={
          props.repoFilterCount > 0
            ? t('filterReposCount', { count: props.repoFilterCount })
            : t('filterReposAll')
        }
        onPress={props.onOpenRepoFilter}
        testID="deck-filter-repos"
      />
      <Text style={styles.note} numberOfLines={1} testID="deck-filter-note">
        {props.hiddenProjectCount > 0
          ? t('filterHiddenProjects', { count: props.hiddenProjectCount })
          : t('filterSameAsList')}
      </Text>
    </View>
  )
}

function FilterChip(props: {
  pressed: boolean
  label: string
  onPress: () => void
  testID: string
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.chip,
        props.pressed && styles.chipOn,
        pressed && styles.chipPressed
      ]}
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: props.pressed }}
      testID={props.testID}
    >
      <Text style={[styles.chipText, props.pressed && styles.chipTextOn]}>{props.label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.xl,
    paddingTop: 10
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  chipOn: { backgroundColor: colors.surfaceBright, borderColor: colors.surfaceBright },
  chipPressed: { transform: [{ scale: 0.96 }] },
  chipText: { color: colors.textSecondary, fontSize: 12 },
  chipTextOn: { color: colors.bgBase },
  note: { color: colors.textMuted, fontSize: 11, flexShrink: 1 }
})
