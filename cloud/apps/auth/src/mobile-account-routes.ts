import { randomUUID } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { z } from 'zod'
import { AuthRateLimiter, clientAddress } from './auth-rate-limiter.js'
import type { AuthConfig } from './config.js'
import { hashPassword, verifyPassword } from './secrets.js'
import { issueSession } from './session-service.js'
import type { AuthStore } from './store.js'

const MINUTE = 60_000
export const SIGNUP_LIMIT_PER_ADDRESS = 5
export const SIGNIN_LIMIT_PER_ADDRESS = 30
export const SIGNIN_FAILURES_PER_EMAIL = 10

const Email = z.string().trim().toLowerCase().email().max(254)
const SignupBody = z.object({
  email: Email,
  password: z.string().min(12).max(1024),
  displayName: z.string().trim().min(1).max(80).optional()
})
const SigninBody = z.object({ email: Email, password: z.string().min(1).max(1024) })

/**
 * Account creation and sign-in for the phone. Unlike the desktop flow there is no browser
 * redirect: the app posts credentials and gets the same session shape the desktop stores.
 */
export function mobileAccountRoutes(deps: {
  store: AuthStore
  config: AuthConfig
  limiter?: AuthRateLimiter
  now?: () => number
}) {
  const { store, config } = deps
  const limiter = deps.limiter ?? new AuthRateLimiter()
  const now = deps.now ?? Date.now
  const app = new Hono()

  app.post('/v1/mobile/auth/signup', async (c) => {
    const at = now()
    if (!limiter.take(`signup:${clientAddress(c)}`, SIGNUP_LIMIT_PER_ADDRESS, 60 * MINUTE, at)) {
      return c.json({ error: 'rate_limited' }, 429)
    }
    const parsed = SignupBody.safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request', fields: parsed.error.issues.map((i) => i.path.join('.')) }, 400)
    }
    const input = parsed.data
    const passwordHash = await hashPassword(input.password)
    const userId = `usr_${randomUUID().replaceAll('-', '')}`
    const created = store.transaction(() => {
      if (store.findUserByEmail(input.email)) {
        return false
      }
      store.createUser({
        id: userId,
        email: input.email,
        passwordHash,
        ...(input.displayName ? { displayName: input.displayName } : {})
      })
      return true
    })
    const user = created ? store.findUser(userId) : undefined
    if (!user) {
      return c.json({ error: 'email_taken' }, 409)
    }
    return c.json(issueSession(store, config, user, at), 201)
  })

  app.post('/v1/mobile/auth/signin', async (c) => {
    const at = now()
    if (!limiter.take(`signin:${clientAddress(c)}`, SIGNIN_LIMIT_PER_ADDRESS, 15 * MINUTE, at)) {
      return c.json({ error: 'rate_limited' }, 429)
    }
    const parsed = SigninBody.safeParse(await readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' }, 400)
    }
    const failureKey = `signin-failures:${parsed.data.email}`
    if (limiter.isBlocked(failureKey, SIGNIN_FAILURES_PER_EMAIL, at)) {
      return c.json({ error: 'rate_limited' }, 429)
    }
    const user = store.findUserByEmail(parsed.data.email)
    // Why verify even without a user: equal work either way, so timing does not reveal which emails exist.
    const valid = await verifyPassword(parsed.data.password, user?.password_hash ?? UNKNOWN_USER_HASH)
    if (!user || !valid) {
      limiter.take(failureKey, SIGNIN_FAILURES_PER_EMAIL, 15 * MINUTE, at)
      return c.json({ error: 'invalid_credentials' }, 401)
    }
    limiter.reset(failureKey)
    return c.json(issueSession(store, config, user, at))
  })

  return app
}

// A well-formed scrypt record that no password matches.
const UNKNOWN_USER_HASH = `scrypt$${Buffer.alloc(16).toString('base64url')}$${Buffer.alloc(64).toString('base64url')}`

async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    return null
  }
}
