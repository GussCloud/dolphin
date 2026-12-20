import { useCallback, useState } from 'react'
import { Alert, StyleSheet } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useOpenMobileAccounts } from '../accounts/use-open-mobile-accounts'
import { getProvenCachedWorktrees } from '../cache/worktree-cache'
import { ActionSheetModal } from '../components/ActionSheetModal'
import { ConfirmModal } from '../components/ConfirmModal'
import { desktopUpdateConfirmMessage } from '../desktop-update/desktop-update-offer'
import { getHostListActionSheetActions } from '../host-list-action-sheet-actions'
import { hostNewWorktreeRoute } from '../host-route-action-state'
import { hostRouteWithNotice } from '../host-route-notice'
import { useResponsiveLayout } from '../layout/responsive-layout'
import { triggerMediumImpact } from '../platform/haptics'
import { useOpenMobileSession } from '../session/use-open-mobile-session'
import type { TaskProvider } from '../tasks/mobile-task-providers'
import { useOpenMobileTasks } from '../tasks/use-open-mobile-tasks'
import { colors } from '../theme/mobile-theme'
import {
  useDisconnectHostClient,
  useForceReconnect,
  useForgetHostClient
} from '../transport/client-context'
import { hostEndpointLabel } from '../transport/host-endpoint-label'
import { resolveHomeHostConnectionState } from '../transport/home-host-auto-connect'
import { removeHostAndCloseClient } from '../transport/host-removal-lifecycle'
import { loadHostCatalog } from '../transport/host-store'
import type { HostCatalogEntry, HostProfile } from '../transport/types'
import { useOpenMobileHostEdit } from '../transport/use-open-mobile-host-edit'
import type { HomeWorktreeSummary } from '../worktree/home-worktree-info'
import { isResumeTargetConfirmedMissing, type HomeResumeCard } from '../worktree/home-resume-card'
import { AccountDevicesSection } from '../dolphin-account/AccountDevicesSection'
import { useDolphinAccountState } from '../dolphin-account/dolphin-account-state'
import { useAccountWelcomeGate } from '../dolphin-account/use-account-welcome-gate'
import { MobileHomeEmptyWithAccount } from './MobileHomeEmptyWithAccount'
import { MobileHomeHostList } from './MobileHomeHostList'
import { MobileHomeListFooter } from './MobileHomeListFooter'
import { MobileHomeTopBar } from './MobileHomeTopBar'
import { MobileHomeNeedsYouCard } from '../needs-you/MobileHomeNeedsYouCard'
import { needsYouRoute } from '../needs-you/needs-you-route'
import { useMobileHomeData } from './use-mobile-home-data'
import { homeCatalog } from '../i18n/catalogs/home'
import { useMobileTranslation } from '../i18n/use-mobile-translation'

export function MobileHomeScreen() {
  const t = useMobileTranslation(homeCatalog)
  const data = useMobileHomeData()
  const insets = useSafeAreaInsets()
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const openMobileHostEdit = useOpenMobileHostEdit()
  const openMobileTasks = useOpenMobileTasks()
  const openMobileSession = useOpenMobileSession()
  const openMobileAccounts = useOpenMobileAccounts()
  const disconnectHostClient = useDisconnectHostClient()
  const forgetHostClient = useForgetHostClient()
  const forceReconnectHost = useForceReconnect()
  const [actionTarget, setActionTarget] = useState<HostProfile | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<{ id: string; name: string } | null>(null)
  const [confirmUpdate, setConfirmUpdate] = useState<HostCatalogEntry | null>(null)
  const account = useDolphinAccountState()
  useAccountWelcomeGate(account)
  const openWelcome = useCallback(() => data.router.push('/account-welcome'), [data.router])

  const openResume = useCallback(
    (card: HomeResumeCard) => {
      if (
        isResumeTargetConfirmedMissing(
          card,
          getProvenCachedWorktrees(card.hostId) as HomeWorktreeSummary[] | null
        )
      ) {
        data.router.push(hostRouteWithNotice(card.hostId, 'worktree-missing'))
        return
      }
      openMobileSession({
        hostId: card.hostId,
        worktreeId: card.worktree.worktreeId,
        name: card.worktree.displayName || card.worktree.repo
      })
    },
    [data.router, openMobileSession]
  )

  const openTasks = useCallback(
    (provider?: TaskProvider) => {
      if (data.primaryHost) {
        openMobileTasks(data.primaryHost.id, provider)
      }
    },
    [data.primaryHost, openMobileTasks]
  )

  function openHost(host: HostCatalogEntry): void {
    if (host.credentialStatus === 'missing') {
      data.router.push('/pair-scan')
    } else if (host.credentialStatus === 'temporarily-unavailable') {
      void loadHostCatalog()
        .then(data.setHostCatalog)
        .catch(() => Alert.alert(t('checkPairingErrorTitle'), t('pleaseTryAgain')))
    } else {
      data.router.push(`/h/${host.id}`)
    }
  }

  function openHostActions(host: HostCatalogEntry): void {
    if (host.profile) {
      setActionTarget(host.profile)
    } else {
      setConfirmRemove(host)
    }
  }

  async function handleRemove(): Promise<void> {
    if (!confirmRemove) {
      return
    }
    const host = confirmRemove
    try {
      await removeHostAndCloseClient(host.id, forgetHostClient)
      setConfirmRemove(null)
      data.setHostCatalog(await loadHostCatalog())
    } catch {
      setConfirmRemove(host)
      Alert.alert(t('removeHostErrorTitle'), t('pleaseTryAgain'))
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <MobileHomeTopBar onOpenSettings={() => data.router.push('/settings')} />
      {data.hostCatalog.length === 0 ? (
        <MobileHomeEmptyWithAccount
          bottomInset={insets.bottom}
          contentMaxWidth={contentMaxWidth}
          isWideLayout={isWideLayout}
          onPairDesktop={() => data.router.push('/pair-scan')}
          onOpenWelcome={openWelcome}
        />
      ) : (
        <MobileHomeHostList
          autoConnectHostIds={data.autoConnectHostIds}
          bottomInset={insets.bottom}
          contentMaxWidth={contentMaxWidth}
          headerAccessory={
            data.needsYou ? (
              <MobileHomeNeedsYouCard
                summary={data.needsYou}
                onOpen={() => data.router.push(needsYouRoute())}
              />
            ) : null
          }
          footer={
            <>
              <AccountDevicesSection
                pairedPublicKeys={data.hostCatalog.map((host) => host.publicKeyB64)}
                onPairWithQr={() => data.router.push('/pair-scan')}
                onOpenWelcome={openWelcome}
              />
              <MobileHomeListFooter
                accountsHosts={data.accountsHosts}
                connectedHosts={data.connectedHosts}
                primaryHost={data.primaryHost}
                primaryTaskProviders={data.primaryTaskProviders}
                resumeCard={data.resumeCard}
                onCreateWorkspace={(hostId) => data.router.push(hostNewWorktreeRoute(hostId))}
                onOpenAccounts={openMobileAccounts}
                onOpenResume={openResume}
                onOpenTasks={openTasks}
                onPairDesktop={() => data.router.push('/pair-scan')}
              />
            </>
          }
          hostAttempts={data.hostAttempts}
          hostLastConnected={data.hostLastConnected}
          hostConnections={data.hostConnections}
          hosts={data.sortedHostCatalog}
          hostStates={data.hostStates}
          isWideLayout={isWideLayout}
          stats={data.stats}
          worktreeInfo={data.worktreeInfo}
          onOpen={openHost}
          onLongPress={(host) => {
            triggerMediumImpact()
            openHostActions(host)
          }}
          onOpenActions={openHostActions}
          desktopUpdates={data.desktopUpdates}
          desktopUpdateRuns={data.desktopUpdateRuns.runs}
          onPressUpdate={setConfirmUpdate}
        />
      )}
      <ActionSheetModal
        visible={actionTarget != null}
        title={actionTarget?.name}
        message={actionTarget ? hostEndpointLabel(actionTarget.endpoint) : undefined}
        actions={getHostListActionSheetActions({
          host: actionTarget,
          state: actionTarget
            ? resolveHomeHostConnectionState(
                actionTarget.id,
                data.hostStates[actionTarget.id],
                data.autoConnectHostIds
              )
            : 'disconnected',
          hasEverConnected: actionTarget
            ? (data.hostLastConnected[actionTarget.id] ?? null) != null
            : false,
          onDismiss: () => setActionTarget(null),
          onReconnect: (hostId) => void forceReconnectHost?.(hostId),
          onDisconnect: disconnectHostClient,
          onDiagnostics: (hostId) =>
            data.router.push({ pathname: '/connection-log', params: { hostId } }),
          onEdit: openMobileHostEdit,
          onRemove: (host) => setConfirmRemove(host)
        })}
        onClose={() => setActionTarget(null)}
      />
      <ConfirmModal
        visible={confirmRemove != null}
        title={t('removeHostTitle')}
        message={t('removeHostMessage', { name: confirmRemove?.name ?? '' })}
        confirmLabel={t('remove')}
        destructive
        onConfirm={() => void handleRemove()}
        onCancel={() => setConfirmRemove(null)}
      />
      <ConfirmModal
        visible={confirmUpdate != null}
        title={t('updateDesktopTitle')}
        message={
          confirmUpdate
            ? desktopUpdateConfirmMessage(
                confirmUpdate.name,
                data.desktopUpdates[confirmUpdate.id] ?? null,
                data.desktopUpdateRuns.runs[confirmUpdate.id] ?? null
              )
            : undefined
        }
        confirmLabel={t('update')}
        onConfirm={() => {
          if (confirmUpdate) {
            data.desktopUpdateRuns.start(confirmUpdate.id)
          }
          setConfirmUpdate(null)
        }}
        onCancel={() => setConfirmUpdate(null)}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgBase }
})
