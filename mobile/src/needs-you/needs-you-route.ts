import type { RouterHref } from '../navigation/route-href'

/** The "Needs you" inbox; `hostId`/`worktreeId` mark the card a push tap came from. */
export function needsYouRoute(hostId?: string, worktreeId?: string | null): RouterHref {
  const params: Record<string, string> = {}
  if (hostId) {
    params.hostId = hostId
  }
  if (hostId && worktreeId) {
    params.worktreeId = worktreeId
  }
  return { pathname: '/needs-you', params }
}
