import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AccountPairRequestPrompt } from '../../shared/account-device-pairing'
import {
  AccountPairRequestPrompts,
  type AccountPairPromptSink
} from './account-pair-request-prompts'

afterEach(() => {
  vi.useRealTimers()
})

function prompt(requestId: string, expiresAt = Date.now() + 60_000): AccountPairRequestPrompt {
  return { requestId, phoneLabel: 'Pixel', accountEmail: null, expiresAt }
}

function sink(): AccountPairPromptSink & { shown: string[]; closed: string[] } {
  const shown: string[] = []
  const closed: string[] = []
  return {
    shown,
    closed,
    show: (p) => {
      shown.push(p.requestId)
      return true
    },
    close: (requestId) => closed.push(requestId)
  }
}

describe('AccountPairRequestPrompts', () => {
  it('resolves with the user answer and closes the prompt', async () => {
    const window = sink()
    const prompts = new AccountPairRequestPrompts(() => window)
    const answer = prompts.ask(prompt('apr_1'))
    expect(prompts.listPending().map((p) => p.requestId)).toEqual(['apr_1'])
    expect(prompts.answer('apr_1', true)).toBe(true)
    await expect(answer).resolves.toBe(true)
    expect(window.closed).toEqual(['apr_1'])
    expect(prompts.answer('apr_1', true)).toBe(false)
  })

  it('never approves without a window', async () => {
    const prompts = new AccountPairRequestPrompts(() => null)
    await expect(prompts.ask(prompt('apr_2'))).resolves.toBe(false)
  })

  it('declines once the request expires unanswered', async () => {
    vi.useFakeTimers()
    const window = sink()
    const prompts = new AccountPairRequestPrompts(() => window)
    const answer = prompts.ask(prompt('apr_3', Date.now() + 5_000))
    vi.advanceTimersByTime(5_000)
    await expect(answer).resolves.toBe(false)
    expect(window.closed).toEqual(['apr_3'])
  })

  it('declines everything still open on dispose (sign-out)', async () => {
    const prompts = new AccountPairRequestPrompts(() => sink())
    const first = prompts.ask(prompt('apr_4'))
    const second = prompts.ask(prompt('apr_5'))
    prompts.dispose()
    await expect(first).resolves.toBe(false)
    await expect(second).resolves.toBe(false)
  })
})
