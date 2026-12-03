import { agentLaunchTokenMatchesHash } from '../../../shared/agent-launch-token-hash'
import type { ServerResponse } from 'node:http'
import type { AgentHookEventPayload } from '../../../shared/agent-hook-listener/listener-event'
import { parseAgentHookJson } from '../../../shared/agent-hook-listener/request-body'
import type { AgentHookSource } from '../../../shared/agent-hook-relay'
import type { AgentPermissionPolicy } from '../../../shared/agent-permission-policy'
import {
  BYPASS_PERMISSION_ALLOW_REPLY,
  decideBypassPermission,
  type BypassPermissionApproval
} from '../bypass-permission-decision'
import { confirmBypassRemovalOnDisk } from '../bypass-removal-disk-check'

export type BypassPermissionAuditRecord = Omit<BypassPermissionApproval, 'diskChecks'> & {
  time: string
  worktreeId: string
  paneKey: string
}

/** The hash of the launch token Dolphin minted when it spawned a pane; never derived from hook posts. */
export type SpawnedAgentLaunch = { worktreeId: string; launchTokenHash: string }

type SpawnedLaunchMismatch =
  | 'missing-launch-identity'
  | 'no-spawn-record'
  | 'launch-token-mismatch'
  | 'worktree-mismatch'

/** Why a Dolphin-launched pane's prompt was not auto-answered; written to the approvals audit log. */
export type BypassPermissionLeftToUserRecord = {
  time: string
  reason: SpawnedLaunchMismatch
  worktreeId: string | null
  paneKey: string
  toolName: string | null
}

/** Main-process access the hook server needs to answer a permission prompt. */
export type BypassPermissionResolver = {
  lookupPolicy: (worktreeId: string) => AgentPermissionPolicy | null
  spawnedLaunchForPane: (paneKey: string) => SpawnedAgentLaunch | null
  audit: (record: BypassPermissionAuditRecord) => void
  auditLeftToUser?: (record: BypassPermissionLeftToUserRecord) => void
  homeDir?: string
  /** Overridable for tests; defaults to realpath checks on this host. */
  confirmOnDisk?: typeof confirmBypassRemovalOnDisk
}

function readHookPayload(body: unknown): unknown {
  if (typeof body !== 'object' || body === null || !('payload' in body)) {
    return null
  }
  return typeof body.payload === 'string' ? parseAgentHookJson(body.payload) : body.payload
}

/** The spawn record, when the post carries exactly the token and worktree the pane was spawned with. */
function verifySpawnedLaunch(
  resolver: BypassPermissionResolver,
  event: AgentHookEventPayload
): { spawned: SpawnedAgentLaunch } | { mismatch: SpawnedLaunchMismatch } {
  const launchToken = event.launchToken?.trim()
  if (!launchToken || !event.worktreeId) {
    return { mismatch: 'missing-launch-identity' }
  }
  // Why the spawn record: any process holding the hook token can post another pane's key and
  // rewrite that pane's hook commitment; only the token minted at spawn binds to the pane.
  const spawned = resolver.spawnedLaunchForPane(event.paneKey)
  if (!spawned) {
    return { mismatch: 'no-spawn-record' }
  }
  // Floor: the token proves "this pane's process tree", not "this process". A same-user process
  // can still read another process's env (e.g. Linux /proc/<pid>/environ) and replay its token.
  if (!agentLaunchTokenMatchesHash(launchToken, spawned.launchTokenHash)) {
    return { mismatch: 'launch-token-mismatch' }
  }
  return spawned.worktreeId === event.worktreeId ? { spawned } : { mismatch: 'worktree-mismatch' }
}

function readPayloadString(body: unknown, key: string): string | null {
  const payload = readHookPayload(body)
  if (typeof payload !== 'object' || payload === null) {
    return null
  }
  const record: Record<string, unknown> = { ...payload }
  const value = record[key]
  return typeof value === 'string' ? value.slice(0, 128) : null
}

function auditLeftToUser(
  resolver: BypassPermissionResolver,
  event: AgentHookEventPayload,
  body: unknown,
  reason: SpawnedLaunchMismatch
): void {
  try {
    // Noise filter only, never trust: log only bypass prompts in workspaces that have a policy.
    if (
      readPayloadString(body, 'permission_mode') !== 'bypassPermissions' ||
      !event.worktreeId ||
      !resolver.lookupPolicy(event.worktreeId)
    ) {
      return
    }
    resolver.auditLeftToUser?.({
      time: new Date().toISOString(),
      reason,
      worktreeId: event.worktreeId ?? null,
      paneKey: event.paneKey,
      toolName: readPayloadString(body, 'tool_name')
    })
  } catch (error) {
    console.warn('[agent-hooks] bypass permission left-to-user audit failed', error)
  }
}

/**
 * Replies to an approvable PermissionRequest and resolves true; false leaves the request to the
 * normal status path. Any failure resolves false (fail open to the user's prompt).
 */
export async function replyToBypassPermissionRequest(args: {
  resolver: BypassPermissionResolver | null
  source: AgentHookSource
  body: unknown
  event: AgentHookEventPayload
  /** The hook prints our response; an older or Windows hook would drop the answer. */
  clientRelaysDecision: boolean
  res: ServerResponse
}): Promise<boolean> {
  const { resolver, event } = args
  if (
    !resolver ||
    !args.clientRelaysDecision ||
    event.hookEventName !== 'PermissionRequest' ||
    event.connectionId !== null
  ) {
    return false
  }
  try {
    const verified = verifySpawnedLaunch(resolver, event)
    if ('mismatch' in verified) {
      // Why log: a Dolphin-launched pane with no matching spawn record otherwise falls back silently.
      if (event.launchToken) {
        console.warn(
          `[agent-hooks] bypass permission left to the user (${verified.mismatch}): ${event.paneKey}`
        )
        auditLeftToUser(resolver, event, args.body, verified.mismatch)
      }
      return false
    }
    const { spawned } = verified
    const approval = decideBypassPermission({
      source: args.source,
      payload: readHookPayload(args.body),
      policy: resolver.lookupPolicy(spawned.worktreeId),
      homeDir: resolver.homeDir
    })
    const confirmOnDisk = resolver.confirmOnDisk ?? confirmBypassRemovalOnDisk
    if (
      !approval ||
      !(await confirmOnDisk(approval.diskChecks, approval.cwd, { homeDir: resolver.homeDir }))
    ) {
      return false
    }
    args.res.writeHead(200, { 'Content-Type': 'application/json' })
    args.res.end(BYPASS_PERMISSION_ALLOW_REPLY)
    const { diskChecks: _diskChecks, ...audited } = approval
    try {
      resolver.audit({
        ...audited,
        time: new Date().toISOString(),
        worktreeId: spawned.worktreeId,
        paneKey: event.paneKey
      })
    } catch (error) {
      console.warn('[agent-hooks] bypass permission audit failed', error)
    }
    return true
  } catch (error) {
    console.warn('[agent-hooks] bypass permission decision failed', error)
    return false
  }
}
