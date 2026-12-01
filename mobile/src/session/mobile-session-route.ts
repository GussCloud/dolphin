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

/** The session path for a push from inside the host stack, where the host route is already
 *  mounted; from outside it (home, notifications) use mobileSessionRouteTarget instead. */
export function mobileSessionPath({
  hostId,
  worktreeId,
  name,
  paneKey
}: MobileSessionRouteParams): string {
  const pane = paneKey ? `&paneKey=${encodeURIComponent(paneKey)}` : ''
  return `/h/${encodeURIComponent(hostId)}/session/${encodeURIComponent(worktreeId)}?name=${encodeURIComponent(name ?? '')}${pane}`
}
