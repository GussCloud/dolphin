import type { Context } from 'hono'

type Window = { count: number; resetAt: number }

const MAX_TRACKED_KEYS = 50_000

/** Fixed-window counters for the public account endpoints; per process, which matches one auth instance. */
export class AuthRateLimiter {
  private readonly windows = new Map<string, Window>()

  /** Returns false once `key` has used `limit` attempts inside the current window. */
  take(key: string, limit: number, windowMs: number, now: number): boolean {
    const current = this.windows.get(key)
    if (!current || current.resetAt <= now) {
      if (this.windows.size >= MAX_TRACKED_KEYS) {
        this.prune(now)
      }
      this.windows.set(key, { count: 1, resetAt: now + windowMs })
      return true
    }
    if (current.count >= limit) {
      return false
    }
    current.count += 1
    return true
  }

  /** Read-only check, for limits that only count failures. */
  isBlocked(key: string, limit: number, now: number): boolean {
    const current = this.windows.get(key)
    return current !== undefined && current.resetAt > now && current.count >= limit
  }

  reset(key: string): void {
    this.windows.delete(key)
  }

  private prune(now: number): void {
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) {
        this.windows.delete(key)
      }
    }
    // Why: a flood of distinct live keys must not grow memory without bound.
    if (this.windows.size >= MAX_TRACKED_KEYS) {
      this.windows.clear()
    }
  }
}

/** Caddy overwrites X-Forwarded-For from untrusted clients, so its first entry is the real peer. */
export function clientAddress(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || 'direct'
}
