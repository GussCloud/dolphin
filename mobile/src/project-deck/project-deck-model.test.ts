import { describe, expect, it } from 'vitest'
import type { RuntimeWorktreeAgentRow } from '../../../src/shared/runtime-types'
import type { Worktree } from '../worktree/workspace-list-types'
import {
  agentTeamPaneKeys,
  buildProjectCards,
  reconcileDeckOrder,
  rotateDeckBack,
  rotateDeckForward
} from './project-deck-model'

const NOW = 1_800_000_000_000

function agent(
  paneKey: string,
  overrides: Partial<RuntimeWorktreeAgentRow> = {}
): RuntimeWorktreeAgentRow {
  return {
    paneKey,
    parentPaneKey: null,
    state: 'working',
    agentType: 'claude',
    prompt: '',
    taskTitle: null,
    displayName: null,
    lastAssistantMessage: 'Fixing the deck spring',
    toolName: null,
    toolInput: null,
    interrupted: false,
    stateStartedAt: NOW - 60_000,
    updatedAt: NOW - 1_000,
    ...overrides
  }
}

function worktree(
  id: string,
  repo: string,
  agents: RuntimeWorktreeAgentRow[],
  lastActivityAt = NOW - 5_000
): Worktree {
  return {
    worktreeId: id,
    repoId: `repo-${repo}`,
    repo,
    branch: `feat/${id}`,
    displayName: id,
    path: `/dev/${repo}/${id}`,
    liveTerminalCount: 1,
    hasAttachedPty: true,
    preview: '',
    unread: false,
    isPinned: false,
    linkedPR: null,
    lastActivityAt,
    agents
  }
}

describe('buildProjectCards', () => {
  it('makes one card per repository and keeps teammates under the agent that spawned them', () => {
    const cards = buildProjectCards(
      [
        worktree('cards', 'dolphin', [
          agent('t1:a', { state: 'done', updatedAt: NOW - 2_000 }),
          agent('t1:b', { state: 'working' })
        ]),
        worktree('relay', 'dolphin', [
          agent('t2:lead', { state: 'working', updatedAt: NOW - 3_000 }),
          agent('t2:mate', { parentPaneKey: 't2:lead', state: 'blocked' }),
          agent('t2:grand', { parentPaneKey: 't2:mate', state: 'done' })
        ]),
        worktree('main', 'site', [], NOW - 3_600_000)
      ],
      NOW
    )
    expect(cards.map((card) => card.repo)).toEqual(['dolphin', 'site'])
    const dolphin = cards[0]!
    expect(dolphin.worktrees).toHaveLength(2)
    // Three agents; the lead whose teammate is blocked ranks first although it is itself working.
    expect(dolphin.agents.map((a) => [a.paneKey, a.state, a.team.map((m) => m.paneKey)])).toEqual([
      ['t2:lead', 'working', ['t2:mate', 't2:grand']],
      ['t1:b', 'working', []],
      ['t1:a', 'done', []]
    ])
    expect(dolphin.teammateCount).toBe(2)
    expect([dolphin.needYou, dolphin.running, dolphin.finished]).toEqual([1, 2, 2])
    expect(agentTeamPaneKeys(dolphin.agents[0]!)).toEqual(['t2:lead', 't2:mate', 't2:grand'])
    expect(cards[1]!.agents).toEqual([])
  })

  it('decays a stale working agent to idle, matching the sidebar', () => {
    const [card] = buildProjectCards(
      [
        worktree('old', 'dolphin', [
          agent('t:a', { state: 'working', updatedAt: NOW - 31 * 60_000 })
        ])
      ],
      NOW
    )
    expect(card!.agents[0]!.state).toBe('idle')
    expect(card!.running).toBe(0)
  })

  it('keeps every agent visible when spawn metadata loops', () => {
    const [card] = buildProjectCards(
      [
        worktree('loop', 'dolphin', [
          agent('t:a', { parentPaneKey: 't:b' }),
          agent('t:b', { parentPaneKey: 't:a' })
        ])
      ],
      NOW
    )
    expect(card!.agents.map((a) => a.paneKey).sort()).toEqual(['t:a', 't:b'])
  })

  it('skips archived workspaces', () => {
    expect(
      buildProjectCards([{ ...worktree('gone', 'dolphin', []), isArchived: true }], NOW)
    ).toEqual([])
  })
})

describe('deck order', () => {
  it('sends the top card to the back and brings it back', () => {
    const order = ['a', 'b', 'c']
    expect(rotateDeckForward(order)).toEqual(['b', 'c', 'a'])
    expect(rotateDeckBack(rotateDeckForward(order))).toEqual(order)
    expect(rotateDeckForward(['solo'])).toEqual(['solo'])
  })

  it('keeps the user place across refreshes and appends new projects', () => {
    expect(reconcileDeckOrder(['b', 'c', 'a'], ['a', 'b', 'c', 'd'])).toEqual(['b', 'c', 'a', 'd'])
    expect(reconcileDeckOrder(['b', 'c', 'a'], ['a', 'c'])).toEqual(['c', 'a'])
  })
})
