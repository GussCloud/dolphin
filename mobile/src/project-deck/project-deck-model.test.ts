import { describe, expect, it } from 'vitest'
import type { RuntimeWorktreeAgentRow } from '../../../src/shared/runtime-types'
import type { Worktree } from '../worktree/workspace-list-types'
import {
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
  it('makes one card per repository with teammates ordered by who needs the user', () => {
    const cards = buildProjectCards(
      [
        worktree('cards', 'dolphin', [
          agent('t1:a', { state: 'done', updatedAt: NOW - 2_000 }),
          agent('t1:b', { state: 'working' })
        ]),
        worktree('relay', 'dolphin', [
          agent('t2:a', { state: 'blocked' }),
          agent('t2:sub', { parentPaneKey: 't2:a' })
        ]),
        worktree('main', 'site', [], NOW - 3_600_000)
      ],
      NOW
    )
    expect(cards.map((card) => card.repo)).toEqual(['dolphin', 'site'])
    const dolphin = cards[0]!
    expect(dolphin.worktrees).toHaveLength(2)
    expect(dolphin.teammates.map((t) => [t.paneKey, t.state])).toEqual([
      ['t2:a', 'blocked'],
      ['t1:b', 'working'],
      ['t1:a', 'done']
    ])
    expect([dolphin.needYou, dolphin.running, dolphin.finished]).toEqual([1, 1, 1])
    expect(cards[1]!.teammates).toEqual([])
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
    expect(card!.teammates[0]!.state).toBe('idle')
    expect(card!.running).toBe(0)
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
