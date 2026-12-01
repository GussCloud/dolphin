import type { HostStackRouteTarget } from '../navigation/host-stack-navigation'

export type MobileSessionRouteParams = {
  hostId: string
  worktreeId: string
  paneKey?: string
  name?: string
}

/** Identities stay raw — the navigator owns the params, so pre-encoding a
 *  workspace id would reach the session screen still escaped. */
export function mobileSessionRouteTarget({
  hostId,
  worktreeId,
  name,
  paneKey
}: MobileSessionRouteParams): HostStackRouteTarget {
  return {
    name: '[hostId]/session/[worktreeId]',
    params: { hostId, worktreeId, ...(name ? { name } : {}), ...(paneKey ? { paneKey } : {}) }
  }
}

/** Panes of one agent's team; the session opens focused on `paneKey` and switches only among them. */
export const MOBILE_SESSION_TEAM_SEPARATOR = ','

/** The session path for a push from inside the host stack, where the host route is already
 *  mounted; from outside it (home, notifications) use mobileSessionRouteTarget instead. */
export function mobileSessionPath({
  hostId,
  worktreeId,
  name,
  paneKey,
  focusTeam
}: MobileSessionRouteParams & { focusTeam?: readonly string[] }): string {
  const pane = paneKey ? `&paneKey=${encodeURIComponent(paneKey)}` : ''
  const focus = focusTeam
    ? `&focus=1&team=${encodeURIComponent(focusTeam.join(MOBILE_SESSION_TEAM_SEPARATOR))}`
    : ''
  return `/h/${encodeURIComponent(hostId)}/session/${encodeURIComponent(worktreeId)}?name=${encodeURIComponent(name ?? '')}${pane}${focus}`
}
