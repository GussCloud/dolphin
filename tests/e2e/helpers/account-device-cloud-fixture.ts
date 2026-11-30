import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { z } from 'zod'

const RegistrationSchema = z.object({
  relayHostId: z.string(),
  hostPublicKeyB64: z.string(),
  label: z.string(),
  platform: z.string()
})
export type AccountDeviceCloudRegistration = z.infer<typeof RegistrationSchema>

const AnswerBodySchema = z.object({
  decision: z.enum(['approve', 'decline']),
  relayHostId: z.string(),
  nonceB64: z.string().optional(),
  sealedOfferB64: z.string().optional()
})
export type AccountDeviceCloudAnswer = { requestId: string; body: z.infer<typeof AnswerBodySchema> }

type QueuedRequest = {
  requestId: string
  phonePublicKeyB64: string
  phoneLabel: string
  expiresAt: number
}

/** A stand-in for cloud/apps/auth's account-device routes, recording what the desktop sends. */
export type AccountDeviceCloudFixture = {
  origin: string
  registrations: AccountDeviceCloudRegistration[]
  answers: AccountDeviceCloudAnswer[]
  queueRequest: (request: Omit<QueuedRequest, 'expiresAt'>) => void
  stop: () => Promise<void>
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk))
  }
  const text = Buffer.concat(chunks).toString('utf8')
  return text ? JSON.parse(text) : null
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}

export async function startAccountDeviceCloudFixture(): Promise<AccountDeviceCloudFixture> {
  const registrations: AccountDeviceCloudRegistration[] = []
  const answers: AccountDeviceCloudAnswer[] = []
  const queue: QueuedRequest[] = []
  const handedOut = new Set<string>()

  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (req.method === 'PUT' && url.pathname === '/v1/account/devices/self') {
      const registration = RegistrationSchema.safeParse(await readBody(req))
      if (!registration.success) {
        json(res, 400, { error: 'invalid_request' })
        return
      }
      registrations.push(registration.data)
      json(res, 200, {})
      return
    }
    if (req.method === 'GET' && url.pathname === '/v1/account/devices/self/pair-requests') {
      const pending = queue.filter((request) => !handedOut.has(request.requestId))
      if (pending.length === 0) {
        // Short hold keeps the desktop's long-poll loop cheap without slowing the test down.
        await new Promise((resolve) => setTimeout(resolve, 250))
      }
      for (const request of pending) {
        handedOut.add(request.requestId)
      }
      json(res, 200, { requests: pending })
      return
    }
    const answer = /^\/v1\/account\/pair-requests\/([^/]+)\/answer$/.exec(url.pathname)
    if (req.method === 'POST' && answer) {
      const body = AnswerBodySchema.safeParse(await readBody(req))
      if (!body.success) {
        json(res, 400, { error: 'invalid_request' })
        return
      }
      answers.push({ requestId: decodeURIComponent(answer[1] ?? ''), body: body.data })
      json(res, 200, {})
      return
    }
    json(res, 404, { error: 'not_found' })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Account device cloud fixture did not bind a TCP port')
  }
  return {
    origin: `http://127.0.0.1:${address.port}`,
    registrations,
    answers,
    queueRequest: (request) => queue.push({ ...request, expiresAt: Date.now() + 5 * 60_000 }),
    stop: () => new Promise((resolve) => server.close(() => resolve()))
  }
}
