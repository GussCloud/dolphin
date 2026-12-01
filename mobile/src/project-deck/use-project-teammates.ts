import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getCachedWorktrees, setCachedWorktrees } from '../cache/worktree-cache'
import { loadDefaultSessionView } from '../storage/session-view-preferences'
import { loadHosts } from '../transport/host-store'
import { useHostClient } from '../transport/host-client-hooks'
import { worktreeCatalogRead } from '../worktree/worktree-catalog-operations'
import { WORKTREE_PS_FULL_LIMIT } from '../worktree/worktree-catalog-snapshot-client'
import type { Worktree } from '../worktree/workspace-list-types'
import { buildProjectCards, type ProjectCard } from './project-deck-model'

// Why 4s: agent states change by the turn, and this screen is open only while someone watches it.
const REFRESH_MS = 4_000

export type ProjectTeammatesState = {
  card: ProjectCard | null
  loaded: boolean
  now: number
  defaultView: 'chat' | 'terminal'
  hostName: string
}

/** One project's teammates on a host, read from the host's own catalog while the screen is focused. */
export function useProjectTeammates(
  hostId: string,
  projectKey: string
): ProjectTeammatesState & {
  client: ReturnType<typeof useHostClient>['client']
} {
  const { client, state } = useHostClient(hostId)
  const [worktrees, setWorktrees] = useState<Worktree[] | null>(() => cachedWorktreeRows(hostId))
  const [now, setNow] = useState(() => Date.now())
  const [focused, setFocused] = useState(false)
  const [defaultView, setDefaultView] = useState<'chat' | 'terminal'>('terminal')

  const [hostName, setHostName] = useState('')
  useEffect(() => {
    let stale = false
    void loadHosts().then((hosts) => {
      if (!stale) {
        setHostName(hosts.find((host) => host.id === hostId)?.name ?? '')
      }
    })
    return () => {
      stale = true
    }
  }, [hostId])

  useEffect(() => {
    void loadDefaultSessionView().then((view) =>
      setDefaultView(view === 'chat' ? 'chat' : 'terminal')
    )
  }, [])

  const refresh = useCallback(async () => {
    if (!client || state !== 'connected') {
      return
    }
    try {
      const reply = await worktreeCatalogRead.requestSingleFlight(client, hostId, {
        limit: WORKTREE_PS_FULL_LIMIT
      })
      const catalog = worktreeCatalogRead.interpret(reply)
      if (!catalog.accepted) {
        return
      }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: `worktrees` is salvaged, so `?? []` makes it an array; rows are the host screen's Worktree projection and buildProjectCards guards what it reads.
      const rows = (catalog.value.worktrees ?? []) as Worktree[]
      setCachedWorktrees(hostId, rows, { proven: true })
      setWorktrees(rows)
      setNow(Date.now())
    } catch {
      // A failed refresh keeps the last list; the next tick tries again.
    }
  }, [client, hostId, state])

  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      void refresh()
      return () => setFocused(false)
    }, [refresh])
  )

  useEffect(() => {
    if (!focused) {
      return
    }
    const timer = setInterval(() => void refresh(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [focused, refresh])

  const card = useMemo(
    () =>
      worktrees
        ? (buildProjectCards(worktrees, now).find((c) => c.key === projectKey) ?? null)
        : null,
    [now, projectKey, worktrees]
  )
  return { card, loaded: worktrees !== null, now, defaultView, hostName, client }
}

function cachedWorktreeRows(hostId: string): Worktree[] | null {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the cache holds the host screen's own worktree.ps rows for this host; buildProjectCards reads only fields it guards.
  return getCachedWorktrees(hostId) as Worktree[] | null
}
