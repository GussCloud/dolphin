import { describe, expect, it, vi } from 'vitest'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { makePaneKey } from '../../shared/stable-pane-id'
import { hashAgentLaunchToken } from '../../shared/agent-launch-token-hash'
import { admitProviderReattachLaunchIdentity } from '../ipc/pty/pane/launch-authority'
import { BYPASS_PERMISSION_ALLOW_REPLY } from '../agent-hooks/bypass-permission-decision'
import {
  replyToBypassPermissionRequest,
  type BypassPermissionLeftToUserRecord
} from '../agent-hooks/server/server-bypass-permission-reply'
import { DolphinRuntimeService } from './dolphin-runtime'

vi.mock('electron', () => ({
  app: { getPath: vi.fn(() => '/tmp'), isPackaged: false },
  BrowserWindow: { fromId: vi.fn(() => null) },
  ipcMain: { on: vi.fn(), removeListener: vi.fn() },
  webContents: { fromId: vi.fn(() => null) }
}))

const TAB_ID = '11111111-1111-4111-8111-111111111111'
const LEAF_ID = '22222222-2222-4222-8222-222222222222'
const PANE_KEY = makePaneKey(TAB_ID, LEAF_ID)
const INCARNATION_ID = 'daemon-session-incarnation'
const WORKTREE_ID = 'repo-1::/tmp/bypass-reattach'
const LAUNCH_TOKEN = 'spawn-minted-launch-token'

/** Registers a daemon reattach; `daemonHash` is what the daemon's reply carried, if anything. */
function reattach(runtime: DolphinRuntimeService, daemonHash: string | null): void {
  const providerReattachLaunchIdentity = admitProviderReattachLaunchIdentity({
    isReattach: true,
    launchAgent: 'claude',
    ...(daemonHash ? { launchTokenHash: daemonHash } : {}),
    incarnationId: INCARNATION_ID
  })
  runtime.registerPty('pty-agent', WORKTREE_ID, null, {
    tabId: TAB_ID,
    leafId: LEAF_ID,
    incarnationId: INCARNATION_ID,
    ...(providerReattachLaunchIdentity ? { providerReattachLaunchIdentity } : {})
  })
}

/** The live agent after an app restart: a new runtime reattaches the daemon session. */
function reattachedRuntime(): DolphinRuntimeService {
  const runtime = new DolphinRuntimeService(null)
  reattach(runtime, hashAgentLaunchToken(LAUNCH_TOKEN))
  return runtime
}

async function postPermissionRequest(runtime: DolphinRuntimeService, launchToken: string) {
  const res = new ServerResponse(new IncomingMessage(new Socket()))
  const writeHead = vi.spyOn(res, 'writeHead')
  const end = vi.spyOn(res, 'end').mockImplementation(() => res)
  const leftToUser: BypassPermissionLeftToUserRecord[] = []
  const answered = await replyToBypassPermissionRequest({
    resolver: {
      lookupPolicy: () => ({ mode: 'approve-all' }),
      spawnedLaunchForPane: (paneKey) => runtime.getSpawnedAgentLaunchForPaneKey(paneKey),
      audit: () => {},
      auditLeftToUser: (record) => leftToUser.push(record),
      confirmOnDisk: async () => true
    },
    source: 'claude',
    body: {
      payload: {
        hook_event_name: 'PermissionRequest',
        permission_mode: 'bypassPermissions',
        cwd: '/repo/app',
        tool_name: 'Bash',
        tool_input: { command: 'rm -rf $BUILD' }
      }
    },
    event: {
      paneKey: PANE_KEY,
      launchToken,
      worktreeId: WORKTREE_ID,
      connectionId: null,
      hookEventName: 'PermissionRequest',
      payload: { state: 'waiting', prompt: '' }
    },
    clientRelaysDecision: true,
    res
  })
  return { answered, writeHead, end, leftToUser }
}

describe('bypass permission after an app restart reattaches the agent', () => {
  it('keeps the spawn record, so the original token is still auto-approved', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const runtime = reattachedRuntime()

    expect(runtime.getSpawnedAgentLaunchForPaneKey(PANE_KEY)).toEqual({
      worktreeId: WORKTREE_ID,
      launchTokenHash: hashAgentLaunchToken(LAUNCH_TOKEN)
    })
    const { answered, writeHead, end } = await postPermissionRequest(runtime, LAUNCH_TOKEN)
    expect(answered).toBe(true)
    expect(writeHead).toHaveBeenCalledWith(200, expect.anything())
    expect(end).toHaveBeenCalledWith(BYPASS_PERMISSION_ALLOW_REPLY)
  })

  it('still refuses a different token and records why', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const runtime = reattachedRuntime()

    const { answered, writeHead, leftToUser } = await postPermissionRequest(
      runtime,
      'some-other-processes-token'
    )
    expect(answered).toBe(false)
    expect(writeHead).not.toHaveBeenCalled()
    expect(leftToUser).toEqual([
      expect.objectContaining({ reason: 'launch-token-mismatch', paneKey: PANE_KEY })
    ])
  })

  it('drops the restored proof when the agent command finishes', () => {
    const runtime = reattachedRuntime()
    runtime.emitDaemonPtyTransientFact('pty-agent', { kind: 'command-finished', exitCode: 0 })

    expect(runtime.getSpawnedAgentLaunchForPaneKey(PANE_KEY)).toBeNull()
  })

  it('finds no spawn record when the daemon retired the hash before the app restarted', () => {
    // The agent finished while the app was closed; the daemon now omits the hash.
    const runtime = new DolphinRuntimeService(null)
    reattach(runtime, null)

    expect(runtime.getSpawnedAgentLaunchForPaneKey(PANE_KEY)).toBeNull()
  })

  it('drops a restored hash when a later reattach of the same process omits it', () => {
    const runtime = reattachedRuntime()
    reattach(runtime, null)

    expect(runtime.getSpawnedAgentLaunchForPaneKey(PANE_KEY)).toBeNull()
  })

  it('does not grant orchestration launch authority to a restored pane', () => {
    const runtime = reattachedRuntime()
    runtime.registerPreAllocatedHandleForPty('pty-agent', 'term_reattached-agent')

    expect(runtime.getOrchestrationDispatchAuthority('term_reattached-agent')).toMatchObject({
      ptyId: 'pty-agent',
      launchTokenHash: null
    })
  })
})
