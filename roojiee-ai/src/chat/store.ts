import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { notFound } from '../http/errors';
import type { Message } from '../llm/groq';
import type { Subject } from '../rbac/authorize';

const TURNS = 8;
const CHARS = 24000;
export const PENDING_MINUTES = 5;
export interface Pending { id: string; tool: string; args: Record<string, unknown>; summary: string; conversationId: string; expiresAt: number }

/** Keeps whole turns only, so a tool result is never separated from its call */
export function trim(messages: Message[]): Message[] {
  const starts = messages.flatMap((m, i) => (m.role === 'user' ? [i] : []));
  let from = starts.at(-TURNS) ?? 0;
  for (const s of starts.filter((x) => x >= from)) {
    from = s;
    if (JSON.stringify(messages.slice(s)).length <= CHARS) break;
  }
  return messages.slice(from);
}

/** Conversations and waiting actions follow the same rule as every other record: yours, or 404 */
export class ChatStore {
  constructor(private readonly db: Knex) {}
  private mine = (s: Subject) => ({ user_id: s.userId, tenant_id: s.tenantId });

  async load(s: Subject, id?: string): Promise<{ id: string; messages: Message[] }> {
    if (!id) {
      const fresh = randomUUID();
      await this.db('conversations').insert({ id: fresh, ...this.mine(s), messages: '[]', updated_at: Date.now() });
      return { id: fresh, messages: [] };
    }
    const row = await this.db('conversations').where({ id, ...this.mine(s) }).first();
    if (!row) throw notFound();
    return { id, messages: JSON.parse(row.messages) as Message[] };
  }
  async save(s: Subject, id: string, messages: Message[]) {
    await this.db('conversations').where({ id, ...this.mine(s) }).update({ messages: JSON.stringify(trim(messages)), updated_at: Date.now() });
  }
  async forget(s: Subject, id: string) {
    if (!(await this.db('conversations').where({ id, ...this.mine(s) }).delete())) throw notFound();
    await this.db('pending_actions').where({ conversation_id: id, ...this.mine(s) }).delete();
  }

  async hold(s: Subject, conversationId: string, tool: string, args: unknown, summary: string): Promise<Pending> {
    const p = { id: randomUUID(), expiresAt: Date.now() + PENDING_MINUTES * 60_000 };
    await this.db('pending_actions').insert({ id: p.id, ...this.mine(s), conversation_id: conversationId, tool, args: JSON.stringify(args), summary: summary.slice(0, 500), expires_at: p.expiresAt });
    return { ...p, tool, args: args as Record<string, unknown>, summary, conversationId };
  }
  /** Marks the action as used in the same step that reads it, so two quick clicks run it once */
  async take(s: Subject, id: string): Promise<Pending> {
    const now = Date.now();
    const hit = await this.db('pending_actions').where({ id, ...this.mine(s) }).whereNull('used_at').where('expires_at', '>', now).update({ used_at: now });
    if (!hit) throw notFound();
    const r = await this.db('pending_actions').where({ id, ...this.mine(s) }).first();
    return { id, tool: r.tool, args: JSON.parse(r.args), summary: r.summary, conversationId: r.conversation_id, expiresAt: Number(r.expires_at) };
  }
  /** Old chats are deleted, so customer details are not kept for longer than needed */
  async sweep(days = 30) {
    await this.db('conversations').where('updated_at', '<', Date.now() - days * 86_400_000).delete();
    await this.db('pending_actions').where('expires_at', '<', Date.now() - 86_400_000).delete();
  }
}
