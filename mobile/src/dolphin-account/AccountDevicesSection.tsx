import { Monitor, Server } from 'lucide-react-native'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { dolphinAccountCatalog } from '../i18n/catalogs/dolphin-account'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, radii, spacing } from '../theme/mobile-theme'
import type { AccountDevice } from './dolphin-account-api'
import { AccountEmptyCard } from './AccountEmptyCard'
import { unpairedAccountDevices } from './account-rules'
import { useDolphinAccountState } from './dolphin-account-state'
import {
  useAccountDevicePairing,
  useAccountDevices,
  type AccountPairingPhase
} from './use-account-devices'

/** Home section for the Dolphin account: its desktops, or the warning that it has none yet. */
export function AccountDevicesSection(props: {
  pairedPublicKeys: readonly string[]
  onPairWithQr: () => void
  onOpenWelcome: () => void
}) {
  const t = useMobileTranslation(dolphinAccountCatalog)
  const account = useDolphinAccountState()
  const signedIn = account.status === 'signed-in'
  const { state, refresh, refreshing } = useAccountDevices(signedIn)
  const { phases, connect } = useAccountDevicePairing()

  if (account.status === 'loading') {
    return null
  }
  if (account.status === 'signed-out') {
    return (
      <View style={styles.wrap}>
        <Pressable
          style={({ pressed }) => [styles.prompt, pressed && styles.pressed]}
          onPress={props.onOpenWelcome}
        >
          <Text style={styles.promptTitle}>{t('accountTitle')}</Text>
          <Text style={styles.promptBody}>{t('signInPromptBody')}</Text>
          <Text style={styles.promptAction}>{t('signInPromptAction')}</Text>
        </Pressable>
      </View>
    )
  }
  if (state.status === 'error') {
    return <Text style={styles.error}>{t('loadDevicesFailed')}</Text>
  }
  if (state.status !== 'ready') {
    return null
  }
  if (state.devices.length === 0) {
    return (
      <AccountEmptyCard
        email={account.email}
        checking={refreshing}
        onCheckNow={() => void refresh()}
        onPairWithQr={props.onPairWithQr}
      />
    )
  }
  const unpaired = unpairedAccountDevices(state.devices, props.pairedPublicKeys)
  if (unpaired.length === 0) {
    return null
  }
  return (
    <View style={styles.wrap}>
      <Text style={styles.sectionTitle}>{t('accountSectionTitle')}</Text>
      {unpaired.map((device) => (
        <AccountDeviceRow
          key={device.relayHostId}
          device={device}
          phase={phases[device.relayHostId] ?? { phase: 'idle' }}
          onConnect={() => connect(device)}
        />
      ))}
    </View>
  )
}

function AccountDeviceRow(props: {
  device: AccountDevice
  phase: AccountPairingPhase
  onConnect: () => void
}) {
  const t = useMobileTranslation(dolphinAccountCatalog)
  const { device, phase } = props
  const Icon = device.platform === 'linux' ? Server : Monitor
  const busy = phase.phase === 'waiting' || phase.phase === 'connecting'
  const status =
    phase.phase === 'waiting'
      ? t('waitingApproval', { device: device.label })
      : phase.phase === 'connecting'
        ? t('connecting')
        : phase.phase === 'failed'
          ? failureText(t, phase, device.label)
          : null
  return (
    <View style={styles.row} testID={`account-device-${device.relayHostId}`}>
      <View style={styles.icon}>
        <Icon size={20} color={colors.textSecondary} />
        <View
          style={[
            styles.dot,
            { backgroundColor: device.online ? colors.statusGreen : colors.textMuted }
          ]}
        />
      </View>
      <View style={styles.main}>
        <Text style={styles.name} numberOfLines={1}>
          {device.label}
        </Text>
        <Text style={[styles.meta, phase.phase === 'failed' && styles.metaError]} numberOfLines={2}>
          {status ?? (device.online ? t('deviceOnline') : t('deviceOffline'))}
        </Text>
      </View>
      <Pressable
        style={({ pressed }) => [
          styles.connect,
          pressed && styles.pressed,
          (!device.online || busy) && styles.disabled
        ]}
        onPress={props.onConnect}
        disabled={!device.online || busy}
        accessibilityRole="button"
        accessibilityLabel={`${t('connect')} ${device.label}`}
      >
        {busy ? <ActivityIndicator size="small" color={colors.bgBase} /> : null}
        <Text style={styles.connectText}>{t('connect')}</Text>
      </Pressable>
    </View>
  )
}

function failureText(
  t: ReturnType<typeof useMobileTranslation<typeof dolphinAccountCatalog.en>>,
  phase: Extract<AccountPairingPhase, { phase: 'failed' }>,
  label: string
): string {
  switch (phase.reason) {
    case 'declined':
      return t('declined', { device: label })
    case 'expired':
      return t('expired')
    case 'invalid-offer':
      return t('invalidOffer')
    case 'error':
      return t('pairFailed', { reason: phase.detail ?? '' })
  }
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.xs
  },
  prompt: {
    backgroundColor: colors.bgPanel,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: 14,
    gap: 4
  },
  promptTitle: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  promptBody: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  promptAction: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
    marginTop: spacing.xs
  },
  error: {
    color: colors.textMuted,
    fontSize: 12,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: spacing.md,
    backgroundColor: colors.bgPanel,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    borderRadius: radii.card
  },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center'
  },
  dot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.bgPanel
  },
  main: { flex: 1, minWidth: 0 },
  name: { color: colors.textPrimary, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  meta: { color: colors.textSecondary, fontSize: 12, lineHeight: 16, marginTop: 2 },
  metaError: { color: colors.statusRed },
  connect: {
    minHeight: 36,
    borderRadius: 9,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surfaceBright,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  connectText: { color: colors.bgBase, fontSize: 13, fontWeight: '600' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.5 }
})
