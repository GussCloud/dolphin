/** Wakes long-polls when a pair request changes; auth runs as one process, so memory is enough. */
export class AccountPairRequestHub {
  private readonly waiters = new Map<string, Set<() => void>>()

  static hostKey(userId: string, relayHostId: string): string {
    return `host:${userId}:${relayHostId}`
  }

  static requestKey(userId: string, requestId: string): string {
    return `request:${userId}:${requestId}`
  }

  /** Resolves on notify, timeout or abort, whichever comes first; never rejects. */
  wait(key: string, timeoutMs: number, signal?: AbortSignal): Promise<void> {
    if (timeoutMs <= 0 || signal?.aborted) {
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      const set = this.waiters.get(key) ?? new Set<() => void>()
      this.waiters.set(key, set)
      const done = (): void => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', done)
        set.delete(done)
        if (set.size === 0 && this.waiters.get(key) === set) {
          this.waiters.delete(key)
        }
        resolve()
      }
      const timer = setTimeout(done, timeoutMs)
      signal?.addEventListener('abort', done, { once: true })
      set.add(done)
    })
  }

  notify(key: string): void {
    for (const wake of [...(this.waiters.get(key) ?? [])]) {
      wake()
    }
  }

  waiterCount(): number {
    let count = 0
    for (const set of this.waiters.values()) {
      count += set.size
    }
    return count
  }
}
