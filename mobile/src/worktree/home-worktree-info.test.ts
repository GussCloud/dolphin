import { describe, expect, it } from 'vitest'
import {
  HOME_WORKTREE_COUNTS_LIVE_MAX_AGE_MS,
  homeHostWorktreeSummary,
  homeNeedsYouSummary,
  markHomeWorktreeCatalogUnavailable,
  type HostWorktreeInfo
} from './home-worktree-info'

describe('markHomeWorktreeCatalogUnavailable', () => {
  it('marks a host unavailable when no catalog has loaded', () => {
    expect(markHomeWorktreeCatalogUnavailable(undefined, 'host-1')).toEqual({
      hostId: 'host-1',
      totalWorktrees: 0,
      activeCount: 0,
      lastActiveWorktree: null,
      catalogUnavailable: true
    })
  })

  it('marks cached counts unavailable without discarding the cached snapshot', () => {
    const current: HostWorktreeInfo = {
      hostId: 'host-1',
      totalWorktrees: 3,
      activeCount: 1,
      lastActiveWorktree: {
        worktreeId: 'worktree-1',
        repo: 'dolphin',
        branch: 'feature',
        displayName: 'Feature',
        liveTerminalCount: 1
      }
    }

    expect(markHomeWorktreeCatalogUnavailable(current, 'host-1')).toEqual({
      ...current,
      catalogUnavailable: true,
      staleCounts: true
    })
  })

  it('reuses an already unavailable snapshot to avoid repeated render churn', () => {
    const current: HostWorktreeInfo = {
      hostId: 'host-1',
      totalWorktrees: 0,
      activeCount: 0,
      lastActiveWorktree: null,
      catalogUnavailable: true
    }

    expect(markHomeWorktreeCatalogUnavailable(current, 'host-1')).toBe(current)
  })
})

describe('homeHostWorktreeSummary', () => {
  const provenAt = 1_700_000_000_000
  const loaded: HostWorktreeInfo = {
    hostId: 'host-1',
    totalWorktrees: 12,
    activeCount: 2,
    lastActiveWorktree: null,
    countsProvenAt: provenAt
  }

  it('summarizes a freshly loaded catalog', () => {
    expect(homeHostWorktreeSummary(loaded, provenAt)).toBe('12 worktrees · 2 active')
    expect(
      homeHostWorktreeSummary({ ...loaded, totalWorktrees: 1, activeCount: 0 }, provenAt)
    ).toBe('1 worktree')
  })

  it('keeps showing the last proven counts after a failed refresh', () => {
    const afterFailure = markHomeWorktreeCatalogUnavailable(loaded, 'host-1')

    expect(homeHostWorktreeSummary(afterFailure, provenAt + 30_000)).toBe(
      'Last known: 12 worktrees · 2 active'
    )
  })

  it('keeps the last proven counts however long ago the refresh failed', () => {
    const afterFailure = markHomeWorktreeCatalogUnavailable(loaded, 'host-1')

    // A session that stays connected past the live window then hits one failed refresh is the
    // headline case: the counts are history, not nothing.
    expect(
      homeHostWorktreeSummary(afterFailure, provenAt + HOME_WORKTREE_COUNTS_LIVE_MAX_AGE_MS + 1)
    ).toBe('Last known: 12 worktrees · 2 active')
    expect(homeHostWorktreeSummary(afterFailure, provenAt + 3 * 86_400_000)).toBe(
      'Last known: 12 worktrees · 2 active'
    )
  })

  it('stops calling aged-out counts live even while a refresh is only pending', () => {
    // A snapshot rehydrated from a previous app session describes a host we have not reached yet.
    expect(homeHostWorktreeSummary(loaded, provenAt + HOME_WORKTREE_COUNTS_LIVE_MAX_AGE_MS)).toBe(
      '12 worktrees · 2 active'
    )
    expect(
      homeHostWorktreeSummary(loaded, provenAt + HOME_WORKTREE_COUNTS_LIVE_MAX_AGE_MS + 1)
    ).toBe('Last known: 12 worktrees · 2 active')
    expect(homeHostWorktreeSummary(loaded, provenAt + 3 * 86_400_000)).toBe(
      'Last known: 12 worktrees · 2 active'
    )
  })

  it('treats counts persisted before age stamping as no longer live', () => {
    const preUpgrade: HostWorktreeInfo = { ...loaded, countsProvenAt: undefined }

    expect(homeHostWorktreeSummary(preUpgrade, provenAt)).toBe(
      'Last known: 12 worktrees · 2 active'
    )
    expect(
      homeHostWorktreeSummary(markHomeWorktreeCatalogUnavailable(preUpgrade, 'host-1'), provenAt)
    ).toBe('Last known: 12 worktrees · 2 active')
  })

  it('reports unavailable only when no catalog ever loaded', () => {
    expect(homeHostWorktreeSummary(markHomeWorktreeCatalogUnavailable(undefined, 'host-1'))).toBe(
      'Worktree list unavailable'
    )
    expect(homeHostWorktreeSummary(undefined)).toBeNull()
  })
})

describe('homeNeedsYouSummary', () => {
  const now = 1_000_000
  const row = (hostId: string, kind: 'blocked' | 'waiting', stateStartedAt: number) => ({
    hostId,
    worktreeId: `${hostId}-wt`,
    paneKey: `${hostId}-pane`,
    kind,
    stateStartedAt,
    workspaceName: 'Feature',
    projectName: 'dolphin',
    branch: 'feature'
  })
  const info = (hostId: string, extra: Partial<HostWorktreeInfo>): HostWorktreeInfo => ({
    hostId,
    totalWorktrees: 1,
    activeCount: 1,
    lastActiveWorktree: null,
    countsProvenAt: now,
    ...extra
  })

  it('counts only hosts with a live catalog', () => {
    const summary = homeNeedsYouSummary(
      {
        live: info('live', { needsYou: [row('live', 'blocked', 50), row('live', 'waiting', 80)] }),
        stale: info('stale', { staleCounts: true, needsYou: [row('stale', 'blocked', 10)] }),
        old: info('old', {
          countsProvenAt: now - HOME_WORKTREE_COUNTS_LIVE_MAX_AGE_MS - 1,
          needsYou: [row('old', 'waiting', 10)]
        })
      },
      ['live', 'stale', 'old'],
      now
    )
    expect(summary).toEqual({ permissions: 1, questions: 1, oldestStartedAt: 50 })
  })

  it('hides the card when nothing waits', () => {
    expect(homeNeedsYouSummary({ a: info('a', { needsYou: [] }) }, ['a'], now)).toBeNull()
  })
})
