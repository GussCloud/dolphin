import { SessionOutputPlane } from './session-output-plane'
import { TerminalShellRecoveryBarrier } from './terminal-shell-recovery-barrier'
import type { SubprocessHandle } from './session-subprocess-handle'

/** The session's ordered output pipeline: the recovery barrier feeding the
 *  output plane. Built together because the barrier's owner is what the
 *  plane's snapshots publish, and the plane's emit is the barrier's sink. */
export function createSessionOutputPipeline(opts: {
  cols: number
  rows: number
  scrollback?: number | undefined
  wslDistro?: string | undefined
  historySeedChunks?: readonly string[] | undefined
  subprocess: SubprocessHandle
  isAlive: () => boolean
  observeOutput?: ((data: string) => void) | undefined
}): { output: SessionOutputPlane; recoveryBarrier: TerminalShellRecoveryBarrier } {
  // Why destructure: a closure over opts would retain historySeedChunks for the session's lifetime.
  const { subprocess, isAlive, observeOutput } = opts
  let barrier: TerminalShellRecoveryBarrier | null = null
  const output = new SessionOutputPlane({
    cols: opts.cols,
    rows: opts.rows,
    scrollback: opts.scrollback,
    wslDistro: opts.wslDistro,
    historySeedChunks: opts.historySeedChunks,
    getTerminalOwner: () => barrier?.getOwner()
  })
  const recoveryBarrier = new TerminalShellRecoveryBarrier({
    confirmShellForeground: async () => (await subprocess.confirmShellForeground?.()) ?? false,
    release: (emission) => {
      try {
        observeOutput?.(emission.data)
      } catch {
        // An observer failure must never cost the terminal its output.
      }
      output.emit(emission)
    },
    isAlive
  })
  barrier = recoveryBarrier
  return { output, recoveryBarrier }
}
