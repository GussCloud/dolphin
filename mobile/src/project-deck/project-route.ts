/** The teammates screen for one project card on a host. */
export function projectRoute(hostId: string, projectKey: string): string {
  return `/h/${encodeURIComponent(hostId)}/project/${encodeURIComponent(projectKey)}`
}
