import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { usePrimeHosts } from '../transport/client-context'
import { selectConnectableHostProfiles } from '../transport/host-catalog-selection'
import { loadHostCatalog } from '../transport/host-store'
import type { RpcClient } from '../transport/rpc-client'
import type { HostProfile } from '../transport/types'
import { useAllHostClients } from '../transport/use-all-host-clients'
import { worktreeCatalogRead } from '../worktree/worktree-catalog-operations'
import { WORKTREE_PS_FULL_LIMIT } from '../worktree/worktree-catalog-snapshot-client'
import {
  buildMobileNeedsYouRows,
  readMobileNeedsYouCatalogRows,
  type MobileNeedsYouCatalogRow,
  type MobileNeedsYouRow
} from './mobile-needs-you-rows'

// Same cadence as the host screen's worktree poll; requests are single-flight per host.
const NEEDS_YOU_REFRESH_MS = 3000

type HostCatalogState = { worktrees: readonly MobileNeedsYouCatalogRow[] }

export type NeedsYouCatalogs = {
  rows: MobileNeedsYouRow[]
  hostNameById: ReadonlyMap<string, string>
  /** Hosts out of contact: their cards are the last known state, not proof the agent still waits. */
  unreachableHostNames: string[]
  /** True once every connected host answered at least once, or no host is paired. */
  loaded: boolean
  hostCount: number
}

function readHost(
  client: RpcClient,
  hostId: string,
  onRows: (hostId: string, state: HostCatalogState) => void
): void {
  void worktreeCatalogRead
    .requestSingleFlight(client, hostId, { limit: WORKTREE_PS_FULL_LIMIT })
    .then((reply) => {
      const catalog = worktreeCatalogRead.interpret(reply)
      if (catalog.accepted) {
        onRows(hostId, { worktrees: readMobileNeedsYouCatalogRows(catalog.value.worktrees) })
      }
    })
    .catch(() => {
      // Keep the last proven rows; the next tick retries.
    })
}

/** Every paired host's agents waiting on the user, polled while the inbox is focused. */
export function useNeedsYouCatalogs(): NeedsYouCatalogs {
  const [hosts, setHosts] = useState<HostProfile[]>([])
  const [hostsLoaded, setHostsLoaded] = useState(false)
  const [catalogs, setCatalogs] = useState<Record<string, HostCatalogState>>({})
  const hostIds = useMemo(() => hosts.map((host) => host.id), [hosts])
  const clients = useAllHostClients(hostIds, {
    autoConnectHostIds: hostIds,
    closeUnusedOnRelease: true
  })
  const primeHosts = usePrimeHosts()
  const clientsRef = useRef(clients)
  useEffect(() => {
    clientsRef.current = clients
  }, [clients])

  useFocusEffect(
    useCallback(() => {
      let stale = false
      void loadHostCatalog()
        .then((catalog) => {
          if (!stale) {
            setHosts(selectConnectableHostProfiles(catalog))
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!stale) {
            setHostsLoaded(true)
          }
        })
      return () => {
        stale = true
      }
    }, [])
  )

  useEffect(() => {
    if (hosts.length > 0) {
      primeHosts(hosts)
    }
  }, [hosts, primeHosts])

  const readConnectedHosts = useCallback(
    (onRows: (hostId: string, s: HostCatalogState) => void) => {
      for (const entry of clientsRef.current) {
        if (entry.state === 'connected') {
          readHost(entry.client, entry.hostId, onRows)
        }
      }
    },
    []
  )

  // A host that just connected is read at once instead of waiting for the next tick.
  const connectedKey = clients
    .filter((entry) => entry.state === 'connected')
    .map((entry) => entry.hostId)
    .join(',')

  useFocusEffect(
    useCallback(() => {
      let stale = false
      const onRows = (hostId: string, state: HostCatalogState): void => {
        if (!stale) {
          setCatalogs((previous) => ({ ...previous, [hostId]: state }))
        }
      }
      readConnectedHosts(onRows)
      const interval = setInterval(() => {
        if (AppState.currentState === 'active') {
          readConnectedHosts(onRows)
        }
      }, NEEDS_YOU_REFRESH_MS)
      return () => {
        stale = true
        clearInterval(interval)
      }
    }, [readConnectedHosts, connectedKey])
  )

  return useMemo(() => {
    const trackedHostIds = new Set(hostIds)
    const rows = buildMobileNeedsYouRows(
      Object.entries(catalogs)
        .filter(([hostId]) => trackedHostIds.has(hostId))
        .map(([hostId, state]) => ({ hostId, worktrees: state.worktrees }))
    )
    const hostNameById = new Map(hosts.map((host) => [host.id, host.name]))
    const connected = new Set(
      clients.filter((entry) => entry.state === 'connected').map((entry) => entry.hostId)
    )
    const unreachableHostNames = hosts
      .filter((host) => !connected.has(host.id) && catalogs[host.id])
      .map((host) => host.name)
    // Nothing connected and nothing read yet means still connecting, not an empty inbox.
    const loaded =
      hostsLoaded &&
      (hosts.length === 0 ||
        Object.keys(catalogs).length > 0 ||
        (connected.size > 0 && [...connected].every((hostId) => catalogs[hostId] !== undefined)))
    return { rows, hostNameById, unreachableHostNames, loaded, hostCount: hosts.length }
  }, [catalogs, clients, hostIds, hosts, hostsLoaded])
}
