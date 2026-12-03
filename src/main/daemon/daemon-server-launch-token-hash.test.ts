import './mock-descendant-sweep'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DaemonServer } from './daemon-server'
import { TerminalHost } from './terminal-host'
import { DaemonClient } from './client'
import { getDaemonSocketPath } from './daemon-spawner'
import type { SubprocessHandle } from './session-subprocess-handle'

const COMMAND_FINISHED = '\x1b]133;D;0\x07'
let emitOutput: (data: string) => void = () => {}

function createMockSubprocess(): SubprocessHandle {
  let onExit: ((code: number) => void) | null = null
  return {
    pid: 55555,
    getForegroundProcess: vi.fn(() => null),
    write: vi.fn(),
    resize: vi.fn(),
    kill: vi.fn(() => setTimeout(() => onExit?.(0), 5)),
    terminateOwnedTree: () => 'unavailable' as const,
    forceKill: vi.fn(() => onExit?.(137)),
    signal: vi.fn(),
    onData: (cb) => {
      emitOutput = cb
    },
    onExit(cb) {
      onExit = cb
    },
    dispose: vi.fn()
  }
}

describe('daemon create/attach launch token hash', () => {
  let dir: string
  let server: DaemonServer
  let client: DaemonClient

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'daemon-launch-hash-test-'))
    const socketPath = getDaemonSocketPath(dir)
    const tokenPath = join(dir, 'test.token')
    server = new DaemonServer({ socketPath, tokenPath, spawnSubprocess: createMockSubprocess })
    await server.start()
    client = new DaemonClient({ socketPath, tokenPath })
    await client.ensureConnected()
  })

  afterEach(async () => {
    client?.disconnect()
    await server?.shutdown()
    rmSync(dir, { recursive: true, force: true })
  })

  it('returns only the hash of the spawn launch token, on create and on reattach', async () => {
    const launchToken = 'raw-launch-token-for-daemon'
    const launchTokenHash = createHash('sha256').update(launchToken).digest('hex')

    const first = await client.request('createOrAttach', {
      sessionId: 'tokened-agent-session',
      cols: 80,
      rows: 24,
      env: { DOLPHIN_AGENT_LAUNCH_TOKEN: launchToken },
      launchAgent: 'claude'
    })
    const second = await client.request('createOrAttach', {
      sessionId: 'tokened-agent-session',
      cols: 80,
      rows: 24
    })

    expect(first).toMatchObject({ isNew: true, launchTokenHash })
    expect(second).toMatchObject({ isNew: false, launchAgent: 'claude', launchTokenHash })
    expect(JSON.stringify([first, second])).not.toContain(launchToken)
  })

  it('omits the hash for a session spawned without a launch token', async () => {
    const result = await client.request('createOrAttach', {
      sessionId: 'tokenless-session',
      cols: 80,
      rows: 24
    })

    expect(result).not.toHaveProperty('launchTokenHash')
  })
})

describe('daemon launch token hash retirement', () => {
  const launchToken = 'raw-launch-token-for-retirement'
  const launchTokenHash = createHash('sha256').update(launchToken).digest('hex')
  let host: TerminalHost

  beforeEach(() => {
    host = new TerminalHost({ spawnSubprocess: createMockSubprocess })
  })

  afterEach(async () => {
    await host.dispose()
  })

  const streamClient = () => ({ onData: vi.fn(), onExit: vi.fn() })
  const createAgentSession = () =>
    host.createOrAttach({
      sessionId: 'agent-session',
      cols: 80,
      rows: 24,
      env: { DOLPHIN_AGENT_LAUNCH_TOKEN: launchToken },
      launchAgent: 'claude',
      streamClient: streamClient()
    })
  const reattach = () =>
    host.createOrAttach({
      sessionId: 'agent-session',
      cols: 80,
      rows: 24,
      streamClient: streamClient()
    })

  it('keeps the hash while the launched command is still running', async () => {
    await createAgentSession()
    emitOutput('agent output without a command boundary')

    expect(await reattach()).toMatchObject({ isNew: false, launchTokenHash })
  })

  it('drops the hash when the command finishes while a client is attached', async () => {
    await createAgentSession()
    emitOutput(`bye${COMMAND_FINISHED}$ `)

    expect(await reattach()).not.toHaveProperty('launchTokenHash')
  })

  it('drops the hash when the command finishes with no client attached', async () => {
    const created = await createAgentSession()
    host.detach('agent-session', created.attachToken)
    // Split across chunks, as a real PTY read can deliver it.
    emitOutput(COMMAND_FINISHED.slice(0, 5))
    emitOutput(COMMAND_FINISHED.slice(5))

    const reattached = await reattach()
    expect(reattached).toMatchObject({ isNew: false, launchAgent: 'claude' })
    expect(reattached).not.toHaveProperty('launchTokenHash')
  })
})
