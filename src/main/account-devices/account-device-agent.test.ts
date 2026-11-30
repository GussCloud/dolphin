import nacl from 'tweetnacl'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AccountPairRequestPrompt } from '../../shared/account-device-pairing'
import {
  AccountDeviceAgent,
  type AccountCallResult,
  type AccountDeviceApi,
  type AccountDeviceIdentity
} from './account-device-agent'
import type { AccountPairAnswer, AccountPairRequest } from './account-device-client'

const host = nacl.box.keyPair()
const identity: AccountDeviceIdentity = {
  relayHostId: 'HOSTIDHOSTIDHOST',
  publicKeyB64: Buffer.from(host.publicKey).toString('base64'),
  secretKey: host.secretKey
}

type Harness = {
  agent: AccountDeviceAgent
  answers: { requestId: string; answer: AccountPairAnswer }[]
  registrations: number
  asked: AccountPairRequestPrompt[]
  deliver: (requests: AccountPairRequest[]) => void
}

let running: AccountDeviceAgent | null = null

afterEach(async () => {
  await running?.stop()
  running = null
})

function harness(options: {
  approve?: boolean
  offer?: string | null
  createOffer?: () => Promise<string | null>
  register?: () => AccountCallResult<void>
}): Harness {
  const queue: AccountPairRequest[][] = []
  let wakePoll: (() => void) | null = null
  const result: Omit<Harness, 'agent'> = {
    answers: [],
    registrations: 0,
    asked: [],
    deliver: (requests) => {
      queue.push(requests)
      wakePoll?.()
    }
  }
  const api: AccountDeviceApi = {
    register: async () => {
      result.registrations += 1
      return options.register?.() ?? { status: 'ok', value: undefined }
    },
    waitForRequests: (_relayHostId, signal) =>
      new Promise((resolve) => {
        const take = () => {
          wakePoll = null
          resolve({ status: 'ok', value: queue.shift() ?? [] })
        }
        if (queue.length > 0) {
          take()
          return
        }
        wakePoll = take
        signal.addEventListener('abort', take, { once: true })
      }),
    answer: async (requestId, _relayHostId, answer) => {
      result.answers.push({ requestId, answer })
      return { status: 'ok', value: undefined }
    }
  }
  const agent = new AccountDeviceAgent({
    api,
    identity: () => identity,
    label: () => 'MacBook Pro',
    platform: 'darwin',
    accountEmail: () => 'dev@example.com',
    askUser: async (prompt) => {
      result.asked.push(prompt)
      return options.approve ?? true
    },
    createOffer:
      options.createOffer ??
      (async () => (options.offer === undefined ? 'dolphin://pair?code=abc' : options.offer)),
    sleep: (_ms, signal) =>
      new Promise((resolve) => {
        if (signal.aborted) {
          resolve()
          return
        }
        signal.addEventListener('abort', () => resolve(), { once: true })
      })
  })
  running = agent
  return {
    ...result,
    agent,
    get answers() {
      return result.answers
    },
    get registrations() {
      return result.registrations
    },
    get asked() {
      return result.asked
    }
  }
}

function request(id: string, phone = nacl.box.keyPair()): AccountPairRequest {
  return {
    requestId: id,
    phoneLabel: 'Pixel',
    phonePublicKeyB64: Buffer.from(phone.publicKey).toString('base64'),
    expiresAt: Date.now() + 60_000
  }
}

describe('AccountDeviceAgent', () => {
  it('asks the user and answers with an offer only the asking phone can open', async () => {
    const h = harness({})
    h.agent.start()
    const phone = nacl.box.keyPair()
    h.deliver([request('apr_1', phone)])
    await vi.waitFor(() => expect(h.answers).toHaveLength(1))

    expect(h.asked[0]).toMatchObject({
      requestId: 'apr_1',
      phoneLabel: 'Pixel',
      accountEmail: 'dev@example.com'
    })
    const answer = h.answers[0]!.answer
    if (answer.decision !== 'approve') {
      throw new Error('expected approval')
    }
    const opened = nacl.box.open(
      Buffer.from(answer.sealedOfferB64, 'base64'),
      Buffer.from(answer.nonceB64, 'base64'),
      host.publicKey,
      phone.secretKey
    )
    expect(new TextDecoder().decode(opened!)).toBe('dolphin://pair?code=abc')
    const stranger = nacl.box.keyPair()
    expect(
      nacl.box.open(
        Buffer.from(answer.sealedOfferB64, 'base64'),
        Buffer.from(answer.nonceB64, 'base64'),
        host.publicKey,
        stranger.secretKey
      )
    ).toBeNull()
  })

  it('declines when the user says no, without minting an offer', async () => {
    const createOffer = vi.fn(async () => 'dolphin://pair?code=abc')
    const h = harness({ approve: false, createOffer })
    h.agent.start()
    h.deliver([request('apr_2')])
    await vi.waitFor(() =>
      expect(h.answers).toEqual([{ requestId: 'apr_2', answer: { decision: 'decline' } }])
    )
    expect(createOffer).not.toHaveBeenCalled()
  })

  it('declines when no offer can be made', async () => {
    const h = harness({ offer: null })
    h.agent.start()
    h.deliver([request('apr_3')])
    await vi.waitFor(() =>
      expect(h.answers).toEqual([{ requestId: 'apr_3', answer: { decision: 'decline' } }])
    )
  })

  it('asks once per request even when the cloud lists it again', async () => {
    const h = harness({})
    h.agent.start()
    const same = request('apr_4')
    h.deliver([same])
    await vi.waitFor(() => expect(h.answers).toHaveLength(1))
    h.deliver([same])
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(h.asked).toHaveLength(1)
  })

  it('does not poll while signed out and retries when resumed', async () => {
    let signedIn = false
    const h = harness({
      register: () => (signedIn ? { status: 'ok', value: undefined } : { status: 'signed-out' })
    })
    h.agent.start()
    await vi.waitFor(() => expect(h.registrations).toBe(1))
    h.deliver([request('apr_5')])
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(h.asked).toHaveLength(0)
    signedIn = true
    h.agent.resume()
    await vi.waitFor(() => expect(h.answers).toHaveLength(1))
  })
})
