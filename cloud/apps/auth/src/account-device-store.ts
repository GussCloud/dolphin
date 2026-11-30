import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'

export type AccountDeviceRow = {
  user_id: string
  relay_host_id: string
  host_public_key_b64: string
  label: string
  platform: string
  last_seen_at: number
  created_at: number
}

export type PairRequestStatus = 'pending' | 'approved' | 'declined' | 'delivered'

export type PairRequestRow = {
  id: string
  user_id: string
  relay_host_id: string
  phone_public_key_b64: string
  phone_label: string
  status: PairRequestStatus
  nonce_b64: string | null
  sealed_offer_b64: string | null
  created_at: number
  expires_at: number
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS account_devices (
  user_id TEXT NOT NULL,
  relay_host_id TEXT NOT NULL,
  host_public_key_b64 TEXT NOT NULL,
  label TEXT NOT NULL,
  platform TEXT NOT NULL,
  last_seen_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, relay_host_id)
);
CREATE TABLE IF NOT EXISTS account_pair_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  relay_host_id TEXT NOT NULL,
  phone_public_key_b64 TEXT NOT NULL,
  phone_label TEXT NOT NULL,
  status TEXT NOT NULL,
  nonce_b64 TEXT,
  sealed_offer_b64 TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS account_pair_requests_host
  ON account_pair_requests (user_id, relay_host_id, status);
`

/** Desktops signed into an account, and phones asking one of them for a pairing offer. */
export class AccountDeviceStore {
  constructor(private readonly db: DatabaseSync) {
    db.exec(SCHEMA)
  }

  upsertDevice(row: Omit<AccountDeviceRow, 'created_at'>): void {
    this.db
      .prepare(
        `INSERT INTO account_devices (user_id, relay_host_id, host_public_key_b64, label, platform,
         last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (user_id, relay_host_id) DO UPDATE SET host_public_key_b64 = excluded.host_public_key_b64,
         label = excluded.label, platform = excluded.platform, last_seen_at = excluded.last_seen_at`
      )
      .run(
        row.user_id,
        row.relay_host_id,
        row.host_public_key_b64,
        row.label,
        row.platform,
        row.last_seen_at,
        row.last_seen_at
      )
  }

  touchDevice(userId: string, relayHostId: string, now: number): boolean {
    return (
      this.db
        .prepare('UPDATE account_devices SET last_seen_at = ? WHERE user_id = ? AND relay_host_id = ?')
        .run(now, userId, relayHostId).changes > 0
    )
  }

  removeDevice(userId: string, relayHostId: string): void {
    this.db.prepare('DELETE FROM account_devices WHERE user_id = ? AND relay_host_id = ?').run(userId, relayHostId)
    this.db
      .prepare(`DELETE FROM account_pair_requests WHERE user_id = ? AND relay_host_id = ?`)
      .run(userId, relayHostId)
  }

  findDevice(userId: string, relayHostId: string): AccountDeviceRow | undefined {
    return this.db
      .prepare('SELECT * FROM account_devices WHERE user_id = ? AND relay_host_id = ?')
      .get(userId, relayHostId) as AccountDeviceRow | undefined
  }

  listDevices(userId: string): AccountDeviceRow[] {
    return this.db
      .prepare('SELECT * FROM account_devices WHERE user_id = ? ORDER BY last_seen_at DESC')
      .all(userId) as AccountDeviceRow[]
  }

  countDevices(userId: string): number {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM account_devices WHERE user_id = ?').get(userId) as {
      n: number
    }
    return row.n
  }

  createPairRequest(input: {
    userId: string
    relayHostId: string
    phonePublicKeyB64: string
    phoneLabel: string
    now: number
    ttlMs: number
  }): PairRequestRow {
    const row: PairRequestRow = {
      id: `apr_${randomUUID().replaceAll('-', '')}`,
      user_id: input.userId,
      relay_host_id: input.relayHostId,
      phone_public_key_b64: input.phonePublicKeyB64,
      phone_label: input.phoneLabel,
      status: 'pending',
      nonce_b64: null,
      sealed_offer_b64: null,
      created_at: input.now,
      expires_at: input.now + input.ttlMs
    }
    this.db
      .prepare(
        `INSERT INTO account_pair_requests (id, user_id, relay_host_id, phone_public_key_b64, phone_label,
         status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(row.id, row.user_id, row.relay_host_id, row.phone_public_key_b64, row.phone_label, row.created_at, row.expires_at)
    return row
  }

  countPendingPairRequests(userId: string, now: number): number {
    const row = this.db
      .prepare(`SELECT COUNT(*) AS n FROM account_pair_requests WHERE user_id = ? AND status = 'pending' AND expires_at > ?`)
      .get(userId, now) as { n: number }
    return row.n
  }

  listPendingForHost(userId: string, relayHostId: string, now: number): PairRequestRow[] {
    return this.db
      .prepare(
        `SELECT * FROM account_pair_requests WHERE user_id = ? AND relay_host_id = ? AND status = 'pending'
         AND expires_at > ? ORDER BY created_at`
      )
      .all(userId, relayHostId, now) as PairRequestRow[]
  }

  findPairRequest(id: string, userId: string): PairRequestRow | undefined {
    return this.db
      .prepare('SELECT * FROM account_pair_requests WHERE id = ? AND user_id = ?')
      .get(id, userId) as PairRequestRow | undefined
  }

  /** Only a still-pending, unexpired request for this host can be answered, and only once. */
  answerPairRequest(input: {
    id: string
    userId: string
    relayHostId: string
    now: number
    answer: { decision: 'approve'; nonceB64: string; sealedOfferB64: string } | { decision: 'decline' }
  }): boolean {
    const answer = input.answer
    const approved = answer.decision === 'approve'
    return (
      this.db
        .prepare(
          `UPDATE account_pair_requests SET status = ?, nonce_b64 = ?, sealed_offer_b64 = ?
           WHERE id = ? AND user_id = ? AND relay_host_id = ? AND status = 'pending' AND expires_at > ?`
        )
        .run(
          approved ? 'approved' : 'declined',
          answer.decision === 'approve' ? answer.nonceB64 : null,
          answer.decision === 'approve' ? answer.sealedOfferB64 : null,
          input.id,
          input.userId,
          input.relayHostId,
          input.now
        ).changes > 0
    )
  }

  /** Hands the sealed offer to the phone once; the stored copy is dropped in the same statement. */
  takeApprovedOffer(id: string, userId: string): PairRequestRow | undefined {
    // Why no transaction: node:sqlite is synchronous, so nothing runs between the read and the clear.
    const row = this.db
      .prepare(`SELECT * FROM account_pair_requests WHERE id = ? AND user_id = ? AND status = 'approved'`)
      .get(id, userId) as PairRequestRow | undefined
    if (!row) {
      return undefined
    }
    this.db
      .prepare(
        `UPDATE account_pair_requests SET status = 'delivered', nonce_b64 = NULL, sealed_offer_b64 = NULL
         WHERE id = ?`
      )
      .run(id)
    return row
  }

  prune(now: number, keepAnsweredMs: number): void {
    this.db.prepare('DELETE FROM account_pair_requests WHERE expires_at + ? < ?').run(keepAnsweredMs, now)
  }
}
