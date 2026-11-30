import type { AccountPairRequestPrompt } from '../../shared/account-device-pairing'

type Pending = { prompt: AccountPairRequestPrompt; resolve: (approved: boolean) => void; timer: NodeJS.Timeout }

export type AccountPairPromptSink = {
  show: (prompt: AccountPairRequestPrompt) => boolean
  close: (requestId: string) => void
}

/**
 * Holds account pair requests until the user answers in the window. No window, no answer, or an
 * expired request all resolve as "not allowed": a phone is never let in by default.
 */
export class AccountPairRequestPrompts {
  private readonly pending = new Map<string, Pending>()

  constructor(
    private readonly sink: () => AccountPairPromptSink | null,
    private readonly now: () => number = Date.now
  ) {}

  ask(prompt: AccountPairRequestPrompt): Promise<boolean> {
    const sink = this.sink()
    if (!sink || this.pending.has(prompt.requestId)) {
      return Promise.resolve(false)
    }
    return new Promise((resolve) => {
      const remaining = Math.max(prompt.expiresAt - this.now(), 0)
      const timer = setTimeout(() => this.settle(prompt.requestId, false), remaining)
      this.pending.set(prompt.requestId, { prompt, resolve, timer })
      if (!sink.show(prompt)) {
        this.settle(prompt.requestId, false)
      }
    })
  }

  /** Answers from the renderer; returns false for an unknown or already settled request. */
  answer(requestId: string, approve: boolean): boolean {
    return this.settle(requestId, approve === true)
  }

  /** Re-shows unanswered prompts, e.g. after the window reloads. */
  listPending(): AccountPairRequestPrompt[] {
    return [...this.pending.values()].map((entry) => entry.prompt)
  }

  dispose(): void {
    for (const requestId of [...this.pending.keys()]) {
      this.settle(requestId, false)
    }
  }

  private settle(requestId: string, approved: boolean): boolean {
    const entry = this.pending.get(requestId)
    if (!entry) {
      return false
    }
    this.pending.delete(requestId)
    clearTimeout(entry.timer)
    this.sink()?.close(requestId)
    entry.resolve(approved)
    return true
  }
}
