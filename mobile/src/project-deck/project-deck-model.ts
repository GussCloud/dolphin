import type { RuntimeWorktreeAgentRow } from '../../../src/shared/runtime-types'
import {
  agentDisplayLabel,
  agentDotState,
  agentRowIdentity,
  type AgentDotState
} from '../worktree/agent-row-display'
import type { Worktree } from '../worktree/workspace-list-types'

/** One agent pane in a project's workspaces, as the teammates list shows it. */
export type ProjectTeammate = {
  key: string
  worktree: Worktree
  paneKey: string
  agentType: string | null
  name: string
  message: string
  state: AgentDotState
  updatedAt: number
}

export type ProjectCard = {
  key: string
  repo: string
  repoId: string
  worktrees: Worktree[]
  teammates: ProjectTeammate[]
  needYou: number
  running: number
  finished: number
  lastActivityAt: number
}

const ATTENTION: ReadonlySet<AgentDotState> = new Set(['blocked', 'waiting', 'interrupted'])
const RUNNING: ReadonlySet<AgentDotState> = new Set(['working', 'monitoring'])
// Attention first, then running, then finished, so the list reads "what needs me" top-down.
const STATE_RANK: Record<AgentDotState, number> = {
  blocked: 0,
  waiting: 1,
  interrupted: 2,
  working: 3,
  monitoring: 4,
  done: 5,
  idle: 6
}

export function isAttentionState(state: AgentDotState): boolean {
  return ATTENTION.has(state)
}

export function isRunningState(state: AgentDotState): boolean {
  return RUNNING.has(state)
}

function teammateFor(
  worktree: Worktree,
  row: RuntimeWorktreeAgentRow,
  now: number
): ProjectTeammate {
  const agentType = agentRowIdentity(row)
  return {
    key: `${worktree.worktreeId}:${row.paneKey}`,
    worktree,
    paneKey: row.paneKey,
    agentType,
    name:
      row.displayName?.trim() || row.taskTitle?.trim() || worktree.displayName || worktree.branch,
    message: agentDisplayLabel(row, now),
    state: agentDotState(row, now),
    updatedAt: row.updatedAt
  }
}

export function sortTeammates(teammates: ProjectTeammate[]): ProjectTeammate[] {
  return [...teammates].sort(
    (a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || b.updatedAt - a.updatedAt
  )
}

/**
 * One card per repository (folder workspaces count as their own project), most recently active
 * first. Only top-level agents become teammates; subagents stay inside their parent's session.
 */
export function buildProjectCards(worktrees: Worktree[], now: number): ProjectCard[] {
  const byRepo = new Map<string, ProjectCard>()
  for (const worktree of worktrees) {
    if (worktree.isArchived) {
      continue
    }
    const key = worktree.repoId || `repo:${worktree.repo}`
    const card =
      byRepo.get(key) ??
      ({
        key,
        repo: worktree.repo,
        repoId: worktree.repoId,
        worktrees: [],
        teammates: [],
        needYou: 0,
        running: 0,
        finished: 0,
        lastActivityAt: 0
      } satisfies ProjectCard)
    byRepo.set(key, card)
    card.worktrees.push(worktree)
    card.lastActivityAt = Math.max(card.lastActivityAt, worktree.lastActivityAt ?? 0)
    for (const row of worktree.agents ?? []) {
      if (row.parentPaneKey) {
        continue
      }
      const teammate = teammateFor(worktree, row, now)
      card.teammates.push(teammate)
      card.lastActivityAt = Math.max(card.lastActivityAt, teammate.updatedAt)
    }
  }
  const cards = [...byRepo.values()]
  for (const card of cards) {
    card.teammates = sortTeammates(card.teammates)
    card.needYou = card.teammates.filter((t) => isAttentionState(t.state)).length
    card.running = card.teammates.filter((t) => isRunningState(t.state)).length
    card.finished = card.teammates.length - card.needYou - card.running
  }
  return cards.sort((a, b) => b.lastActivityAt - a.lastActivityAt || a.repo.localeCompare(b.repo))
}

/** Swipe right: the top card goes to the back of the deck. */
export function rotateDeckForward<T>(order: readonly T[]): T[] {
  return order.length < 2 ? [...order] : [...order.slice(1), order[0]!]
}

/** Swipe left: the card that went to the back returns to the top. */
export function rotateDeckBack<T>(order: readonly T[]): T[] {
  return order.length < 2 ? [...order] : [order[order.length - 1]!, ...order.slice(0, -1)]
}

/** Keeps the user's place when the catalog refreshes: same top card if it still exists. */
export function reconcileDeckOrder(previous: readonly string[], keys: readonly string[]): string[] {
  const present = new Set(keys)
  const kept = previous.filter((key) => present.has(key))
  const added = keys.filter((key) => !kept.includes(key))
  return [...kept, ...added]
}
