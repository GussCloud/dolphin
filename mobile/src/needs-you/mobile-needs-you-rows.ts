import type { RuntimeWorktreeAgentRow } from '../../../src/shared/runtime-types'

export type MobileNeedsYouKind = 'blocked' | 'waiting'

/** One agent the user has to answer, as the phone's "Needs you" inbox renders it. */
export type MobileNeedsYouRow = {
  hostId: string
  worktreeId: string
  paneKey: string
  kind: MobileNeedsYouKind
  /** When the agent entered its current blocked/waiting state. */
  stateStartedAt: number
  workspaceName: string
  projectName: string
  /** Empty for folder workspaces and detached HEADs. */
  branch: string
  /** The question or approval the agent is waiting on; absent when the status carries none. */
  promptText?: string
}

/** The `worktree.ps` agent fields this projection reads. */
export type MobileNeedsYouAgent = Pick<
  RuntimeWorktreeAgentRow,
  | 'paneKey'
  | 'parentPaneKey'
  | 'state'
  | 'prompt'
  | 'lastAssistantMessage'
  | 'toolName'
  | 'toolInput'
  | 'interrupted'
  | 'stateStartedAt'
>

/** The `worktree.ps` row fields this projection reads. */
export type MobileNeedsYouCatalogRow = {
  worktreeId: string
  displayName: string
  repo: string
  branch: string
  isArchived?: boolean
  agents?: readonly MobileNeedsYouAgent[]
}

type UnknownRecord = Readonly<Record<string, unknown>>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function readAgent(value: unknown): MobileNeedsYouAgent | null {
  if (!isRecord(value) || typeof value.paneKey !== 'string') {
    return null
  }
  const { state } = value
  if (state !== 'blocked' && state !== 'waiting') {
    return null
  }
  return {
    paneKey: value.paneKey,
    parentPaneKey: optionalString(value.parentPaneKey),
    state,
    prompt: optionalString(value.prompt) ?? '',
    lastAssistantMessage: optionalString(value.lastAssistantMessage),
    toolName: optionalString(value.toolName),
    toolInput: optionalString(value.toolInput),
    interrupted: value.interrupted === true,
    stateStartedAt: typeof value.stateStartedAt === 'number' ? value.stateStartedAt : 0
  }
}

/**
 * The `worktree.ps` rows this inbox can use, read field by field: the catalog's `worktrees` member
 * stays opaque at the RPC boundary because each screen projects a row differently.
 */
export function readMobileNeedsYouCatalogRows(worktrees: unknown): MobileNeedsYouCatalogRow[] {
  if (!Array.isArray(worktrees)) {
    return []
  }
  return worktrees.flatMap((row: unknown) => {
    if (!isRecord(row) || typeof row.worktreeId !== 'string') {
      return []
    }
    const agents = Array.isArray(row.agents)
      ? row.agents.flatMap((agent: unknown) => readAgent(agent) ?? [])
      : []
    return [
      {
        worktreeId: row.worktreeId,
        displayName: optionalString(row.displayName) ?? row.worktreeId,
        repo: optionalString(row.repo) ?? '',
        branch: optionalString(row.branch) ?? '',
        isArchived: row.isArchived === true,
        agents
      }
    ]
  })
}

const PROMPT_TEXT_MAX_LENGTH = 240

function clip(text: string): string | undefined {
  const flattened = text.replace(/\s+/g, ' ').trim()
  if (!flattened) {
    return undefined
  }
  return flattened.length > PROMPT_TEXT_MAX_LENGTH
    ? `${flattened.slice(0, PROMPT_TEXT_MAX_LENGTH - 1)}…`
    : flattened
}

function promptTextFor(agent: MobileNeedsYouAgent): string | undefined {
  if (agent.state === 'blocked' && agent.toolName) {
    const input = agent.toolInput ? clip(agent.toolInput) : undefined
    return input ? `${agent.toolName}: ${input}` : agent.toolName
  }
  return clip(agent.prompt) ?? clip(agent.lastAssistantMessage ?? '')
}

function isNeedsYouAgent(
  agent: MobileNeedsYouAgent
): agent is MobileNeedsYouAgent & { state: MobileNeedsYouKind } {
  // Why: same rule as the desktop "Needs you" section — top-level agents only, and an interrupted
  // agent is not waiting on an answer.
  return (
    (agent.state === 'blocked' || agent.state === 'waiting') &&
    agent.parentPaneKey === null &&
    !agent.interrupted
  )
}

/**
 * Every top-level agent blocked on a permission or waiting on an answer, across all hosts.
 *
 * Oldest first, as on the desktop: the longest wait is the most costly, and new arrivals append
 * below instead of shifting the card the user is about to tap.
 */
export function buildMobileNeedsYouRows(
  hosts: readonly { hostId: string; worktrees: readonly MobileNeedsYouCatalogRow[] }[]
): MobileNeedsYouRow[] {
  const rows: MobileNeedsYouRow[] = []
  for (const host of hosts) {
    for (const worktree of host.worktrees) {
      if (worktree.isArchived) {
        continue
      }
      for (const agent of worktree.agents ?? []) {
        if (!isNeedsYouAgent(agent)) {
          continue
        }
        const promptText = promptTextFor(agent)
        rows.push({
          hostId: host.hostId,
          worktreeId: worktree.worktreeId,
          paneKey: agent.paneKey,
          kind: agent.state,
          stateStartedAt: agent.stateStartedAt,
          workspaceName: worktree.displayName,
          projectName: worktree.repo,
          branch: worktree.branch.replace(/^refs\/heads\//, ''),
          ...(promptText ? { promptText } : {})
        })
      }
    }
  }
  return rows.sort(
    (a, b) =>
      a.stateStartedAt - b.stateStartedAt ||
      a.hostId.localeCompare(b.hostId) ||
      a.paneKey.localeCompare(b.paneKey)
  )
}

export type MobileNeedsYouSummary = {
  permissions: number
  questions: number
  oldestStartedAt: number | null
}

export function summarizeMobileNeedsYou(rows: readonly MobileNeedsYouRow[]): MobileNeedsYouSummary {
  let permissions = 0
  let oldestStartedAt: number | null = null
  for (const row of rows) {
    if (row.kind === 'blocked') {
      permissions += 1
    }
    oldestStartedAt =
      oldestStartedAt === null ? row.stateStartedAt : Math.min(oldestStartedAt, row.stateStartedAt)
  }
  return { permissions, questions: rows.length - permissions, oldestStartedAt }
}
