import { notificationPaneTab } from './notification-pane-tab'
import { MOBILE_SESSION_TEAM_SEPARATOR } from './mobile-session-route'
import type { MobileSessionTab } from './mobile-session-route-types'

/** The team a session was opened focused on, or null for the classic all-tabs view. */
export function parseMobileSessionFocusTeam(
  focus: string | string[] | undefined,
  team: string | string[] | undefined
): string[] | null {
  if (focus !== '1' || typeof team !== 'string') {
    return null
  }
  const paneKeys = team.split(MOBILE_SESSION_TEAM_SEPARATOR).filter(Boolean)
  return paneKeys.length > 0 ? paneKeys : null
}

/** The open tabs of a focused team, lead first; panes that have since closed drop out. */
export function resolveMobileSessionFocusTabs(
  tabs: readonly MobileSessionTab[],
  paneKeys: readonly string[]
): MobileSessionTab[] {
  const found: MobileSessionTab[] = []
  for (const paneKey of paneKeys) {
    const tab = notificationPaneTab(tabs, paneKey)
    if (tab && !found.includes(tab)) {
      found.push(tab)
    }
  }
  return found
}
