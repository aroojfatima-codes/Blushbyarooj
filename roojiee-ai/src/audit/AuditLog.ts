import { createHash } from 'node:crypto';
import type { Knex } from 'knex';
import { dialect } from '../db/connect';

export interface AuditEntry {
  requestId: string;
  userId: string;
  role: string;
  tenantId: string;
  tool: string;
  entity?: string;
  entityId?: string;
  decision: 'allow' | 'deny';
  reason: string;
}
const START = '0'.repeat(64);
const digest = (r: Record<string, unknown>) =>
  createHash('sha256').update(JSON.stringify([r.seq, r.at, r.request_id, r.user_id, r.role, r.tenant_id, r.tool, r.entity ?? null, r.entity_id ?? null, r.decision, r.reason, r.prev_hash])).digest('hex');

/**
 * Append-only record of every authorization decision. Triggers stop changes and deletes, and each row
 * carries the hash of the row before it, so an edit made behind the database's back is also found.
 */
export class AuditLog {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private readonly db: Knex) {}

  /** Rejects when the row cannot be saved. Callers must then refuse the action: no record, no access. */
  write(e: AuditEntry): Promise<void> {
    const job = this.queue.then(() => this.append(e));
    this.queue = job.catch(() => undefined);
    return job;
  }

  private async append(e: AuditEntry) {
    await this.db.transaction(async (trx) => {
      const kind = dialect(this.db);
      if (kind === 'pg') await trx.raw('lock table audit_log in exclusive mode'); // several copies of the service may write
      const last = trx('audit_log').select('seq', 'hash').orderBy('seq', 'desc').first();
      const prev = await (kind === 'mysql' ? last.forUpdate() : last);
      const row = {
        seq: (prev?.seq ?? 0) + 1, at: new Date().toISOString(), request_id: e.requestId, user_id: e.userId.slice(0, 80), role: e.role, tenant_id: e.tenantId.slice(0, 80),
        tool: e.tool.slice(0, 120), entity: e.entity ?? null, entity_id: e.entityId?.slice(0, 80) ?? null, decision: e.decision, reason: e.reason.slice(0, 500), prev_hash: prev?.hash ?? START,
      };
      await trx('audit_log').insert({ ...row, hash: digest(row) });
    });
  }

  async verify(): Promise<{ ok: boolean; rows: number; brokenAt?: number }> {
    let prev = START, seq = 0;
    for (;;) {
      const rows = await this.db('audit_log').where('seq', '>', seq).orderBy('seq').limit(1000);
      if (!rows.length) return { ok: true, rows: seq };
      for (const r of rows) {
        if (r.seq !== seq + 1 || r.prev_hash !== prev || r.hash !== digest(r)) return { ok: false, rows: seq, brokenAt: seq + 1 };
        prev = r.hash; seq = r.seq;
      }
    }
  }

  recent(tenantId: string, limit: number) {
    return this.db('audit_log').where({ tenant_id: tenantId }).orderBy('seq', 'desc').limit(limit);
  }
}
