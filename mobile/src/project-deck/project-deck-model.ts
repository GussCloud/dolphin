import type { RuntimeWorktreeAgentRow } from '../../../src/shared/runtime-types'
import {
  agentDisplayLabel,
  agentDotState,
  agentRowIdentity,
  type AgentDotState
} from '../worktree/agent-row-display'
import { buildAgentRowLineageTree } from '../worktree/agent-row-lineage'
import type { Worktree } from '../worktree/workspace-list-types'

/** One agent pane in a project's workspaces. */
export type ProjectAgentRow = {
  key: string
  worktree: Worktree
  paneKey: string
  agentType: string | null
  name: string
  message: string
  state: AgentDotState
  updatedAt: number
}

/** A top-level agent and the teammates it spawned (panes whose `parentPaneKey` leads to it). */
export type ProjectAgent = ProjectAgentRow & { team: ProjectAgentRow[] }

export type ProjectCard = {
  key: string
  repo: string
  repoId: string
  worktrees: Worktree[]
  agents: ProjectAgent[]
  teammateCount: number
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

function agentRowFor(
  worktree: Worktree,
  row: RuntimeWorktreeAgentRow,
  now: number
): ProjectAgentRow {
  return {
    key: `${worktree.worktreeId}:${row.paneKey}`,
    worktree,
    paneKey: row.paneKey,
    agentType: agentRowIdentity(row),
    name:
      row.displayName?.trim() || row.taskTitle?.trim() || worktree.displayName || worktree.branch,
    message: agentDisplayLabel(row, now),
    state: agentDotState(row, now),
    updatedAt: row.updatedAt
  }
}

const byAttentionThenRecent = (a: ProjectAgentRow, b: ProjectAgentRow): number =>
  STATE_RANK[a.state] - STATE_RANK[b.state] || b.updatedAt - a.updatedAt

export function sortAgentRows<T extends ProjectAgentRow>(rows: T[]): T[] {
  return [...rows].sort(byAttentionThenRecent)
}

/** The most urgent state in an agent's team, itself included: a lead whose teammate waits ranks with it. */
export function agentUrgency(agent: ProjectAgent): number {
  return Math.min(STATE_RANK[agent.state], ...agent.team.map((row) => STATE_RANK[row.state]))
}

/** Every pane a root spawned, at any depth, in spawn order. Cycle-guarded by the lineage tree. */
function teamOf(root: RuntimeWorktreeAgentRow, children: Map<string, RuntimeWorktreeAgentRow[]>) {
  const team: RuntimeWorktreeAgentRow[] = []
  const seen = new Set<string>([root.paneKey])
  const walk = (paneKey: string): void => {
    for (const child of children.get(paneKey) ?? []) {
      if (!seen.has(child.paneKey)) {
        seen.add(child.paneKey)
        team.push(child)
        walk(child.paneKey)
      }
    }
  }
  walk(root.paneKey)
  return team
}

/** The card a workspace belongs to: its repository, or the folder itself for folder workspaces. */
export function projectKeyOf(worktree: Worktree): string {
  return worktree.repoId || `repo:${worktree.repo}`
}

/**
 * One card per repository (folder workspaces count as their own project), most recently active
 * first. Top-level panes are the project's agents; panes a lead spawned are its teammates and stay
 * under it. In-process subagents are neither: they live inside their parent's session.
 */
export function buildProjectCards(worktrees: Worktree[], now: number): ProjectCard[] {
  const byRepo = new Map<string, ProjectCard>()
  for (const worktree of worktrees) {
    if (worktree.isArchived) {
      continue
    }
    const key = projectKeyOf(worktree)
    const card =
      byRepo.get(key) ??
      ({
        key,
        repo: worktree.repo,
        repoId: worktree.repoId,
        worktrees: [],
        agents: [],
        teammateCount: 0,
        needYou: 0,
        running: 0,
        finished: 0,
        lastActivityAt: 0
      } satisfies ProjectCard)
    byRepo.set(key, card)
    card.worktrees.push(worktree)
    card.lastActivityAt = Math.max(card.lastActivityAt, worktree.lastActivityAt ?? 0)
    const { rootRows, childrenByParentPaneKey } = buildAgentRowLineageTree(worktree.agents ?? [])
    for (const root of rootRows) {
      const team = sortAgentRows(
        teamOf(root, childrenByParentPaneKey).map((row) => agentRowFor(worktree, row, now))
      )
      const agent: ProjectAgent = { ...agentRowFor(worktree, root, now), team }
      card.agents.push(agent)
      card.teammateCount += team.length
      for (const row of [agent, ...team]) {
        card.lastActivityAt = Math.max(card.lastActivityAt, row.updatedAt)
        if (isAttentionState(row.state)) {
          card.needYou += 1
        } else if (isRunningState(row.state)) {
          card.running += 1
        } else {
          card.finished += 1
        }
      }
    }
  }
  const cards = [...byRepo.values()]
  for (const card of cards) {
    card.agents.sort((a, b) => agentUrgency(a) - agentUrgency(b) || b.updatedAt - a.updatedAt)
  }
  return cards.sort((a, b) => b.lastActivityAt - a.lastActivityAt || a.repo.localeCompare(b.repo))
}

/** The panes a focused session can switch between: the lead first, then its teammates. */
export function agentTeamPaneKeys(agent: ProjectAgent): string[] {
  return [agent.paneKey, ...agent.team.map((row) => row.paneKey)]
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
