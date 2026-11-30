import { afterEach, describe, expect, it } from 'vitest'
import { AuthRateLimiter } from './auth-rate-limiter.js'
import {
  SIGNIN_FAILURES_PER_EMAIL,
  SIGNUP_LIMIT_PER_ADDRESS
} from './mobile-account-routes.js'
import { createTestAuthApp, dumpDatabase, TEST_PASSWORD } from './test-fixtures/auth-test-app.js'

type TestApp = Awaited<ReturnType<typeof createTestAuthApp>>
let env: TestApp | undefined

afterEach(() => {
  env?.dispose()
  env = undefined
})

function post(app: TestApp['app'], path: string, body: unknown, address = '203.0.113.7') {
  return app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': address },
    body: JSON.stringify(body)
  })
}

describe('mobile sign-up', () => {
  it('creates an account with no desktop and returns a usable session', async () => {
    env = await createTestAuthApp()
    const res = await post(env.app, '/v1/mobile/auth/signup', {
      email: 'New@Example.com',
      password: 'a long enough password'
    })
    expect(res.status).toBe(201)
    const session = (await res.json()) as { accessToken: string; cloud: { email: string } }
    expect(session.cloud.email).toBe('new@example.com')

    const devices = await env.app.request('/v1/account/devices', {
      headers: { authorization: `Bearer ${session.accessToken}` }
    })
    expect(devices.status).toBe(200)
    expect(await devices.json()).toEqual({ devices: [] })
    expect(dumpDatabase(env.store)).not.toContain('a long enough password')
  })

  it('refuses a taken email, case-insensitively, without creating a second user', async () => {
    env = await createTestAuthApp()
    await env.createUser('usr_1', 'dev@example.com')
    const res = await post(env.app, '/v1/mobile/auth/signup', {
      email: 'DEV@example.com',
      password: 'a long enough password'
    })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'email_taken' })
    expect(env.store.listUsers()).toHaveLength(1)
  })

  it('rejects short passwords and malformed emails', async () => {
    env = await createTestAuthApp()
    expect((await post(env.app, '/v1/mobile/auth/signup', { email: 'x@y.com', password: 'short' })).status).toBe(400)
    expect(
      (await post(env.app, '/v1/mobile/auth/signup', { email: 'not-an-email', password: 'a long enough password' }))
        .status
    ).toBe(400)
  })

  it('limits sign-ups per client address', async () => {
    env = await createTestAuthApp({ rateLimiter: new AuthRateLimiter() })
    for (let i = 0; i < SIGNUP_LIMIT_PER_ADDRESS; i += 1) {
      const res = await post(env.app, '/v1/mobile/auth/signup', {
        email: `user${i}@example.com`,
        password: 'a long enough password'
      })
      expect(res.status).toBe(201)
    }
    const blocked = await post(env.app, '/v1/mobile/auth/signup', {
      email: 'one-more@example.com',
      password: 'a long enough password'
    })
    expect(blocked.status).toBe(429)
    const other = await post(
      env.app,
      '/v1/mobile/auth/signup',
      { email: 'elsewhere@example.com', password: 'a long enough password' },
      '198.51.100.9'
    )
    expect(other.status).toBe(201)
  })
})

describe('mobile sign-in', () => {
  it('signs in an account created anywhere and rejects a wrong password', async () => {
    env = await createTestAuthApp()
    await env.createUser('usr_1', 'dev@example.com')
    const ok = await post(env.app, '/v1/mobile/auth/signin', { email: 'dev@example.com', password: TEST_PASSWORD })
    expect(ok.status).toBe(200)
    expect(((await ok.json()) as { cloud: { userId: string } }).cloud.userId).toBe('usr_1')

    const wrong = await post(env.app, '/v1/mobile/auth/signin', { email: 'dev@example.com', password: 'nope nope nope' })
    expect(wrong.status).toBe(401)
    const unknown = await post(env.app, '/v1/mobile/auth/signin', { email: 'ghost@example.com', password: TEST_PASSWORD })
    expect(unknown.status).toBe(401)
    // Same answer for a wrong password and an unknown email, so the route does not reveal accounts.
    expect(await wrong.json()).toEqual({ error: 'invalid_credentials' })
    expect(await unknown.json()).toEqual({ error: 'invalid_credentials' })
  })

  it('locks an email after repeated failures even from different addresses', async () => {
    env = await createTestAuthApp({ rateLimiter: new AuthRateLimiter() })
    await env.createUser('usr_1', 'dev@example.com')
    for (let i = 0; i < SIGNIN_FAILURES_PER_EMAIL; i += 1) {
      const res = await post(
        env.app,
        '/v1/mobile/auth/signin',
        { email: 'dev@example.com', password: 'wrong password' },
        `192.0.2.${i}`
      )
      expect(res.status).toBe(401)
    }
    const locked = await post(env.app, '/v1/mobile/auth/signin', { email: 'dev@example.com', password: TEST_PASSWORD })
    expect(locked.status).toBe(429)
  })

  it('issues a session the desktop refresh route accepts', async () => {
    env = await createTestAuthApp()
    const signup = await post(env.app, '/v1/mobile/auth/signup', {
      email: 'phone@example.com',
      password: 'a long enough password'
    })
    const { refreshToken } = (await signup.json()) as { refreshToken: string }
    const refreshed = await post(env.app, '/v1/desktop/auth/refresh', { refreshToken })
    expect(refreshed.status).toBe(200)
  })
})
