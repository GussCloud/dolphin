import { Monitor, QrCode, Smartphone } from 'lucide-react-native'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { dolphinAccountCatalog } from '../i18n/catalogs/dolphin-account'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, radii, spacing } from '../theme/mobile-theme'

const STEPS = ['noDevicesStep1', 'noDevicesStep2', 'noDevicesStep3'] as const

/** The account exists but no desktop has signed in with it yet. */
export function AccountEmptyCard(props: {
  email: string
  checking: boolean
  onCheckNow: () => void
  onPairWithQr: () => void
}) {
  const t = useMobileTranslation(dolphinAccountCatalog)
  return (
    <View style={styles.wrap}>
      <View style={styles.card} testID="account-empty-card">
        <View style={styles.visual} accessible={false}>
          <View style={styles.tile}>
            <Smartphone size={18} color={colors.textSecondary} />
          </View>
          <View style={styles.dash} />
          <View style={[styles.tile, styles.tileGhost]}>
            <Monitor size={18} color={colors.textMuted} />
          </View>
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {t('noDevicesTitle')}
        </Text>
        <Text style={styles.body}>{t('noDevicesBody', { email: props.email })}</Text>
        <View style={styles.steps}>
          {STEPS.map((key, index) => (
            <View key={key} style={styles.step}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{index + 1}</Text>
              </View>
              <Text style={styles.stepText}>{t(key)}</Text>
            </View>
          ))}
        </View>
        <Pressable
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          onPress={props.onCheckNow}
          disabled={props.checking}
          accessibilityRole="button"
        >
          {props.checking ? <ActivityIndicator size="small" color={colors.bgBase} /> : null}
          <Text style={styles.primaryText}>{props.checking ? t('checking') : t('checkNow')}</Text>
        </Pressable>
      </View>
      <Pressable style={styles.ghost} onPress={props.onPairWithQr} accessibilityRole="button">
        <QrCode size={15} color={colors.textSecondary} />
        <Text style={styles.ghostText}>{t('preferQr')}</Text>
      </Pressable>
      <Text style={styles.fine}>{t('installHint')}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.bgPanel,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: 18,
    gap: spacing.md
  },
  visual: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center'
  },
  tileGhost: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.textMuted
  },
  dash: { width: 56, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.borderSubtle },
  title: { color: colors.textPrimary, fontSize: 17, fontWeight: '700' },
  body: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  steps: { gap: spacing.sm },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepNum: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepNumText: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  stepText: { color: colors.textPrimary, fontSize: 13, flex: 1 },
  primary: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.surfaceBright,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  primaryText: { color: colors.bgBase, fontSize: 15, fontWeight: '600' },
  ghost: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm
  },
  ghostText: { color: colors.textSecondary, fontSize: 14, fontWeight: '500' },
  fine: { color: colors.textMuted, fontSize: 12, lineHeight: 17, textAlign: 'center' }
})
