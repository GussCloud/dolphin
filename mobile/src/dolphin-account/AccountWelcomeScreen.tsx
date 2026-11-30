import { useRouter } from 'expo-router'
import { Monitor, QrCode, Wifi } from 'lucide-react-native'
import { useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DolphinLogo } from '../components/DolphinLogo'
import { dolphinAccountCatalog } from '../i18n/catalogs/dolphin-account'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, radii, spacing } from '../theme/mobile-theme'
import { accountErrorKey, type AccountErrorKey } from './account-rules'
import { setAccountWelcomeDismissed } from './dolphin-account-session-store'
import { dolphinAccount, rememberAccountChoice } from './dolphin-account-state'

type Mode = 'create' | 'signin'

/** First open without an account: create one for free, sign in, or keep pairing by QR. */
export function AccountWelcomeScreen() {
  const t = useMobileTranslation(dolphinAccountCatalog)
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('create')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AccountErrorKey | null>(null)

  async function submit(): Promise<void> {
    if (busy) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      const input = { email: email.trim(), password }
      await (mode === 'create' ? dolphinAccount.signUp(input) : dolphinAccount.signIn(input))
      await rememberAccountChoice()
      router.replace('/')
    } catch (caught) {
      setError(accountErrorKey(caught))
    } finally {
      setBusy(false)
    }
  }

  function pairWithQr(): void {
    void setAccountWelcomeDismissed(true)
    router.replace('/pair-scan')
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <DolphinLogo size={40} />
            <Text style={styles.title} accessibilityRole="header">
              {t('welcomeTitle')}
            </Text>
            <Text style={styles.body}>{t('welcomeBody')}</Text>
          </View>
          <View style={styles.panel}>
            <Benefit
              icon={<Monitor size={16} color={colors.textSecondary} />}
              title={t('benefitDevicesTitle')}
              body={t('benefitDevicesBody')}
            />
            <View style={styles.divider} />
            <Benefit
              icon={<Wifi size={16} color={colors.textSecondary} />}
              title={t('benefitReachTitle')}
              body={t('benefitReachBody')}
            />
          </View>
          <View style={styles.tabs} accessibilityRole="tablist">
            {(['create', 'signin'] as const).map((value) => (
              <Pressable
                key={value}
                style={[styles.tab, mode === value && styles.tabActive]}
                onPress={() => {
                  setMode(value)
                  setError(null)
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === value }}
              >
                <Text style={[styles.tabText, mode === value && styles.tabTextActive]}>
                  {value === 'create' ? t('createAccountTab') : t('signInTab')}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.form}>
            <Text style={styles.label}>{t('emailLabel')}</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={t('emailLabel')}
            />
            <Text style={styles.label}>{t('passwordLabel')}</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
              textContentType={mode === 'create' ? 'newPassword' : 'password'}
              onSubmitEditing={() => void submit()}
              accessibilityLabel={t('passwordLabel')}
            />
            {mode === 'create' ? <Text style={styles.hint}>{t('passwordHint')}</Text> : null}
            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {t(error)}
              </Text>
            ) : null}
            <Pressable
              style={({ pressed }) => [
                styles.primary,
                pressed && styles.pressed,
                busy && styles.busy
              ]}
              onPress={() => void submit()}
              disabled={busy}
              accessibilityRole="button"
            >
              {busy ? <ActivityIndicator size="small" color={colors.bgBase} /> : null}
              <Text style={styles.primaryText}>
                {mode === 'create' ? t('createAccount') : t('signIn')}
              </Text>
            </Pressable>
          </View>
          <Pressable style={styles.ghost} onPress={pairWithQr} accessibilityRole="button">
            <QrCode size={15} color={colors.textSecondary} />
            <Text style={styles.ghostText}>{t('pairWithoutAccount')}</Text>
          </Pressable>
          <Text style={styles.fine}>{t('qrStillWorks')}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function Benefit(props: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <View style={styles.benefit}>
      <View style={styles.tile}>{props.icon}</View>
      <View style={styles.flex}>
        <Text style={styles.benefitTitle}>{props.title}</Text>
        <Text style={styles.benefitBody}>{props.body}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgBase },
  flex: { flex: 1 },
  content: { padding: spacing.xl, gap: 20 },
  hero: { gap: spacing.md, paddingTop: spacing.xl },
  title: { color: colors.textPrimary, fontSize: 26, lineHeight: 30, fontWeight: '700' },
  body: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },
  panel: {
    backgroundColor: colors.bgPanel,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    paddingVertical: 6
  },
  divider: { height: 1, backgroundColor: colors.borderSubtle },
  benefit: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: 14, paddingVertical: 10 },
  tile: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center'
  },
  benefitTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  benefitBody: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  tabs: {
    flexDirection: 'row',
    padding: 3,
    gap: 2,
    backgroundColor: colors.bgPanel,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 10
  },
  tab: { flex: 1, height: 34, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: colors.bgRaised },
  tabText: { color: colors.textMuted, fontSize: 13, fontWeight: '500' },
  tabTextActive: { color: colors.textPrimary },
  form: { gap: spacing.sm },
  label: { color: colors.textSecondary, fontSize: 12 },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel,
    paddingHorizontal: 14,
    color: colors.textPrimary,
    fontSize: 16
  },
  hint: { color: colors.textMuted, fontSize: 12 },
  error: { color: colors.statusRed, fontSize: 13, lineHeight: 18 },
  primary: {
    marginTop: spacing.sm,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.surfaceBright,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm
  },
  pressed: { transform: [{ scale: 0.98 }] },
  busy: { opacity: 0.7 },
  primaryText: { color: colors.bgBase, fontSize: 15, fontWeight: '600' },
  ghost: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm
  },
  ghostText: { color: colors.textSecondary, fontSize: 14, fontWeight: '500' },
  fine: { color: colors.textMuted, fontSize: 12, textAlign: 'center' }
})
