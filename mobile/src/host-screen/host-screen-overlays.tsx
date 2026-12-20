import { openExternalLink } from '../platform/external-link'
import { Pressable, Text, View } from 'react-native'
import { Check, Moon } from 'lucide-react-native'
import { buildWorktreeNavigationActions } from '../agent-history/worktree-navigation-actions'
import { ActionSheetContent } from '../components/ActionSheetModal'
import { BottomDrawer } from '../components/BottomDrawer'
import { ConfirmModal } from '../components/ConfirmModal'
import { NewWorktreeModalController } from '../components/NewWorktreeModalController'
import { PickerModal } from '../components/PickerModal'
import { colors } from '../theme/mobile-theme'
import { hostNewWorktreeSessionRoute } from '../host-route-action-state'
import { getWorktreeRowIdentity } from '../worktree/worktree-host-row-identity'
import {
  workspaceGroupOptions,
  workspaceSortOptions
} from '../worktree/workspace-list-picker-options'
import { isWorktreePinned } from '../worktree/workspace-list-sections'
import { hostScreenStyles as styles } from './host-screen-styles'
import type { HostScreenController } from './use-host-screen-controller'
import { hostScreenCatalog } from '../i18n/catalogs/host-screen'
import { worktreeCatalog } from '../i18n/catalogs/worktree'
import { useMobileTranslation } from '../i18n/use-mobile-translation'

export function HostScreenOverlays({ controller }: { controller: HostScreenController }) {
  const {
    actions,
    catalog,
    client,
    existingWorktreePaths,
    hostCapabilities,
    hostId,
    settings,
    showNewWorktree,
    state
  } = controller
  const actionTarget = state.actionTarget
  const t = useMobileTranslation(hostScreenCatalog)
  const tWorktree = useMobileTranslation(worktreeCatalog)

  return (
    <>
      <PickerModal
        visible={state.showSortPicker}
        title={t('sortByTitle')}
        options={workspaceSortOptions(tWorktree)}
        selected={state.sortMode}
        onSelect={settings.handleSortChange}
        onClose={() => state.setShowSortPicker(false)}
      />

      <PickerModal
        visible={state.showGroupPicker}
        title={t('groupByTitle')}
        options={workspaceGroupOptions(tWorktree)}
        selected={state.groupMode}
        onSelect={settings.handleGroupChange}
        onClose={() => state.setShowGroupPicker(false)}
      />

      <BottomDrawer visible={state.showFilterModal} onClose={() => state.setShowFilterModal(false)}>
        <View style={styles.filterModalHeader}>
          <Text style={styles.filterModalTitle}>{t('filter')}</Text>
          {settings.activeFilterCount > 0 && (
            <Pressable onPress={settings.clearFilters}>
              <Text style={styles.clearFiltersText}>{t('clearFilters')}</Text>
            </Pressable>
          )}
        </View>

        <Text style={styles.filterSectionLabel}>{t('filterWorkspacesSection')}</Text>
        <View style={styles.filterGroup}>
          <Pressable style={styles.filterRow} onPress={settings.toggleHideSleeping}>
            <Text style={styles.filterRowText}>{t('hideSleeping')}</Text>
            {state.filters.hideSleeping && <Check size={14} color={colors.textPrimary} />}
          </Pressable>
          <View style={styles.filterSeparator} />
          <Pressable style={styles.filterRow} onPress={settings.toggleHideDefaultBranch}>
            <Text style={styles.filterRowText}>{t('hideDefaultBranch')}</Text>
            {state.filters.hideDefaultBranch && <Check size={14} color={colors.textPrimary} />}
          </Pressable>
          <View style={styles.filterSeparator} />
          <Pressable style={styles.filterRow} onPress={settings.toggleHideAutomationGenerated}>
            <Text style={styles.filterRowText}>{t('hideAutomationGenerated')}</Text>
            {state.filters.hideAutomationGenerated && (
              <Check size={14} color={colors.textPrimary} />
            )}
          </Pressable>
          <View style={styles.filterSeparator} />
          <Pressable style={styles.filterRow} onPress={settings.toggleHideCliCreated}>
            <Text style={styles.filterRowText}>{t('hideCliCreated')}</Text>
            {state.filters.hideCliCreated && <Check size={14} color={colors.textPrimary} />}
          </Pressable>
          <View style={styles.filterSeparator} />
          <Pressable style={styles.filterRow} onPress={settings.toggleHideDetachedHead}>
            <Text style={styles.filterRowText}>{t('hideDetachedHead')}</Text>
            {state.filters.hideDetachedHead && <Check size={14} color={colors.textPrimary} />}
          </Pressable>
        </View>

        {controller.sectionsResult.uniqueRepos.length > 1 && (
          <>
            <Text style={styles.filterSectionLabel}>{t('filterRepositoriesSection')}</Text>
            <View style={styles.filterGroup}>
              {controller.sectionsResult.uniqueRepos.map((repo, i) => (
                <View key={repo.id}>
                  {i > 0 && <View style={styles.filterSeparator} />}
                  <Pressable
                    style={styles.filterRow}
                    onPress={() => settings.toggleRepoFilter(repo.id)}
                  >
                    <View style={[styles.filterRepoDot, { backgroundColor: repo.color }]} />
                    <Text style={styles.filterRowText} numberOfLines={1}>
                      {repo.name}
                    </Text>
                    {state.filters.filterRepoIds.has(repo.id) && (
                      <Check size={14} color={colors.textPrimary} />
                    )}
                  </Pressable>
                </View>
              ))}
            </View>
          </>
        )}
      </BottomDrawer>

      {/* Worktree long-press action sheet (inline confirm to avoid double-Modal lag) */}
      <BottomDrawer
        visible={actionTarget != null}
        onClose={() => {
          state.setConfirmDelete(null)
          state.setActionTarget(null)
        }}
      >
        {state.confirmDelete ? (
          <View>
            <View style={styles.confirmContent}>
              <Text style={styles.confirmTitle}>{t('deleteWorktreeTitle')}</Text>
              <Text style={styles.confirmMessage}>
                {t('deleteWorktreeMessage', {
                  name: state.confirmDelete.displayName || state.confirmDelete.repo,
                  branch: state.confirmDelete.branch
                })}
              </Text>
            </View>
            <View style={styles.confirmButtons}>
              <Pressable
                style={({ pressed }) => [
                  styles.confirmBtn,
                  styles.confirmBtnCancel,
                  pressed && styles.confirmBtnPressed
                ]}
                onPress={() => state.setConfirmDelete(null)}
              >
                <Text style={styles.confirmBtnCancelText}>{t('cancel')}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.confirmBtn,
                  styles.confirmBtnDestructive,
                  pressed && styles.confirmBtnPressed
                ]}
                onPress={() => {
                  if (state.confirmDelete) {
                    void actions.handleDeleteWorktree(state.confirmDelete)
                  }
                  state.setConfirmDelete(null)
                  state.setActionTarget(null)
                }}
              >
                <Text style={styles.confirmBtnDestructiveText}>{t('delete')}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <ActionSheetContent
            title={actionTarget ? actionTarget.displayName || actionTarget.repo : undefined}
            message={actionTarget?.branch}
            actions={
              actionTarget
                ? [
                    ...buildWorktreeNavigationActions({
                      hostId,
                      worktreeId: actionTarget.worktreeId,
                      worktreeName: actionTarget.displayName || actionTarget.repo,
                      hostCapabilities,
                      navigate: actions.navigateFromHostList,
                      onDone: () => state.setActionTarget(null)
                    }),
                    {
                      label: t('sleep'),
                      icon: Moon,
                      onPress: () => {
                        if (client) {
                          state.setSleptIds((prev) =>
                            new Set(prev).add(getWorktreeRowIdentity(actionTarget))
                          )
                          void client
                            .sendRequest('worktree.sleep', {
                              worktree: `id:${actionTarget.worktreeId}`
                            })
                            .catch(() => null)
                        }
                        state.setActionTarget(null)
                      }
                    },
                    {
                      label: isWorktreePinned(actionTarget, state.pinnedIds)
                        ? t('unpin')
                        : t('pin'),
                      onPress: () => {
                        actions.togglePin(actionTarget.worktreeId)
                        state.setActionTarget(null)
                      }
                    },
                    {
                      label: t('delete'),
                      destructive: true,
                      onPress: () => state.setConfirmDelete(actionTarget)
                    }
                  ]
                : []
            }
          />
        )}
      </BottomDrawer>

      {/* Host remove confirmation */}
      <ConfirmModal
        visible={state.confirmRemoveHost}
        title={t('removeHostTitle')}
        message={t('removeHostMessage', { name: state.hostName })}
        confirmLabel={t('remove')}
        destructive
        onConfirm={() => void actions.handleRemoveHost()}
        onCancel={() => state.setConfirmRemoveHost(false)}
      />

      <NewWorktreeModalController
        ref={state.newWorktreeModalRef}
        routeVisible={showNewWorktree}
        client={client}
        hostId={hostId}
        existingWorktreePaths={existingWorktreePaths}
        existingWorktrees={state.worktrees}
        // The seam, not react-native's `Linking`: this screen is in the tasks page closure, and
        // inside the shell's WebView `openURL` resolves without opening anything.
        openExternalUrl={openExternalLink}
        onVisibleChange={(visible) => {
          state.newWorktreeModalVisibleRef.current = visible
        }}
        onCreated={(worktreeId, worktreeName, warning) => {
          void catalog.fetchWorktrees({ allowDuringModal: true })
          actions.navigateFromHostList(
            hostNewWorktreeSessionRoute(hostId, worktreeId, worktreeName, warning)
          )
        }}
        onRouteVisibleChange={actions.setShowNewWorktreeVisible}
      />
    </>
  )
}
