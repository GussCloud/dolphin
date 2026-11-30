import { useRouter } from 'expo-router'
import { ChevronLeft, Monitor, Server } from 'lucide-react-native'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { dolphinAccountCatalog } from '../i18n/catalogs/dolphin-account'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, radii, spacing } from '../theme/mobile-theme'
import { dolphinAccount, useDolphinAccountState } from './dolphin-account-state'
import { useAccountDevices } from './use-account-devices'

/** Settings › Dolphin account: who is signed in, the account's desktops, and sign-out. */
export function DolphinAccountScreen() {
  const t = useMobileTranslation(dolphinAccountCatalog)
  const router = useRouter()
  const account = useDolphinAccountState()
  const signedIn = account.status === 'signed-in'
  const { state } = useAccountDevices(signedIn)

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
        <Text style={styles.topTitle} accessibilityRole="header">
          {t('accountTitle')}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {account.status === 'signed-in' ? (
          <>
            <View style={styles.who}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{account.email.slice(0, 2).toUpperCase()}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.email} numberOfLines={1}>
                  {account.email}
                </Text>
                <Text style={styles.plan}>{t('freePlan')}</Text>
              </View>
            </View>
            <Text style={styles.section}>{t('accountDevices')}</Text>
            <View style={styles.group}>
              {state.status === 'ready' && state.devices.length > 0 ? (
                state.devices.map((device, index) => {
                  const Icon = device.platform === 'linux' ? Server : Monitor
                  return (
                    <View
                      key={device.relayHostId}
                      style={[styles.row, index > 0 && styles.rowBorder]}
                    >
                      <Icon size={16} color={colors.textSecondary} />
                      <Text style={styles.rowLabel} numberOfLines={1}>
                        {device.label}
                      </Text>
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: device.online ? colors.statusGreen : colors.textMuted }
                        ]}
                      />
                      <Text style={styles.rowValue}>
                        {device.online ? t('deviceOnline') : t('deviceOffline')}
                      </Text>
                    </View>
                  )
                })
              ) : (
                <Text style={styles.empty}>{t('noAccountDevices')}</Text>
              )}
            </View>
            <Pressable
              style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}
              onPress={() => {
                void dolphinAccount.signOut().then(() => router.replace('/account-welcome'))
              }}
              accessibilityRole="button"
            >
              <Text style={styles.signOutText}>{t('signOut')}</Text>
            </Pressable>
          </>
        ) : (
          <View style={styles.group}>
            <Text style={styles.empty}>{t('signedOutBody')}</Text>
            <Pressable
              style={styles.signIn}
              onPress={() => router.push('/account-welcome')}
              accessibilityRole="button"
            >
              <Text style={styles.signInText}>{t('signInPromptAction')}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgBase },
  flex: { flex: 1, minWidth: 0 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    minHeight: 52
  },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  topTitle: { color: colors.textPrimary, fontSize: 16, fontWeight: '600' },
  content: { padding: spacing.lg, gap: spacing.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: spacing.sm },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.bgRaised,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarText: { color: colors.textPrimary, fontSize: 18, fontWeight: '600' },
  email: { color: colors.textPrimary, fontSize: 18, fontWeight: '700' },
  plan: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  section: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginTop: spacing.sm
  },
  group: {
    backgroundColor: colors.bgPanel,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    overflow: 'hidden'
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: 14,
    minHeight: 50
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  rowLabel: { color: colors.textPrimary, fontSize: 15, flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rowValue: { color: colors.textMuted, fontSize: 13 },
  empty: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, padding: 14 },
  signOut: {
    marginTop: spacing.lg,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel,
    alignItems: 'center',
    justifyContent: 'center'
  },
  signOutText: { color: colors.statusRed, fontSize: 15, fontWeight: '600' },
  signIn: {
    margin: 14,
    marginTop: 0,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: colors.surfaceBright,
    alignItems: 'center',
    justifyContent: 'center'
  },
  signInText: { color: colors.bgBase, fontSize: 15, fontWeight: '600' },
  pressed: { transform: [{ scale: 0.98 }] }
})
