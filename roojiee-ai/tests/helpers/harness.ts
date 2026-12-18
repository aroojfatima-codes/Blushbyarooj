import jwt from 'jsonwebtoken';
import type { Knex } from 'knex';
import request from 'supertest';
import { loadEnv } from '../../src/config/env';
import type { Profile } from '../../src/config/profile';
import { connect } from '../../src/db/connect';
import { migrate } from '../../src/db/migrate';
import { demoMigrations } from '../../src/db/migrations/demo';
import { DEMO, seedDemo } from '../../src/db/seed';
import type { LlmClient, Message, ToolSpec } from '../../src/llm/groq';
import { demoProfile } from '../../src/profiles/demo';
import { createService } from '../../src/service';

export const SECRET = 'test-only-secret-test-only-secret-0000';
export const testEnv = (extra: Record<string, string> = {}) =>
  loadEnv({ NODE_ENV: 'test', JWT_SECRET: SECRET, RATE_LIMIT_PER_MINUTE: '10000', CHAT_LIMIT_PER_MINUTE: '10000', ...extra });

type Step = { tool: string; args: unknown } | { tool: string; args: unknown }[] | string;
/** Stands in for Groq. It calls exactly the tools a test tells it to, like a model that has been taken over. */
export class ScriptedLlm implements LlmClient {
  steps: Step[] = [];
  seen: { messages: Message[]; tools: ToolSpec[] }[] = [];
  say(...steps: Step[]) { this.steps = steps; this.seen = []; }
  async complete(messages: Message[], tools: ToolSpec[]) {
    this.seen.push({ messages: structuredClone(messages), tools });
    const step = this.steps.shift() ?? 'Okay.';
    if (typeof step === 'string') return { content: step, toolCalls: [] };
    const calls = Array.isArray(step) ? step : [step];
    return { content: null, toolCalls: calls.map((c, i) => ({ id: `call_${this.seen.length}_${i}`, type: 'function' as const, function: { name: c.tool, arguments: JSON.stringify(c.args) } })) };
  }
  /** What the tools answered, as the model saw it */
  toolAnswers() { return (this.seen.at(-1)?.messages ?? []).filter((m) => m.role === 'tool').map((m) => JSON.parse(m.content as string)); }
}

const ROLE: Record<keyof typeof DEMO, [string, string]> = {
  ayesha: ['blush', 'user'], bilal: ['blush', 'user'], manager: ['blush', 'manager'], admin: ['blush', 'admin'], zoya: ['rival', 'user'], zoyaAdmin: ['rival', 'admin'],
};
export const tokenFor = (who: keyof typeof DEMO) => jwt.sign({ sub: DEMO[who], tid: ROLE[who][0], role: ROLE[who][1] }, SECRET, { expiresIn: '1h' });

export async function start(o: { shop?: Knex; env?: Record<string, string>; change?: (p: Profile) => Profile } = {}) {
  const shop = o.shop ?? connect('sqlite::memory:');
  await migrate(shop, demoMigrations, 'demo_migrations');
  await seedDemo(shop);
  const env = testEnv(o.env);
  const base = demoProfile(env, shop);
  const llm = new ScriptedLlm();
  const db = connect('sqlite::memory:');
  const service = await createService(env, { profile: o.change ? o.change(base) : base, llm, db });
  const call = (token: string | null) => ({
    tool: (name: string, body: object = {}) => {
      const r = request(service.app).post(`/v1/tools/${name}`);
      return (token ? r.set('authorization', `Bearer ${token}`) : r).send(body);
    },
    post: (path: string, body: object = {}) => {
      const r = request(service.app).post(path);
      return (token ? r.set('authorization', `Bearer ${token}`) : r).send(body);
    },
    get: (path: string) => {
      const r = request(service.app).get(path);
      return token ? r.set('authorization', `Bearer ${token}`) : r;
    },
  });
  const as = (who: keyof typeof DEMO) => call(tokenFor(who));
  const guest = async () => call((await request(service.app).post('/v1/session')).body.token);
  const audit = (requestId: string) => db('audit_log').where({ request_id: requestId }).orderBy('seq');
  return { ...service, db, shop, llm, as, guest, anonymous: call(null), audit, auditLog: () => service.audit.verify(), close: async () => { await service.close(); await shop.destroy(); } };
}
export type Harness = Awaited<ReturnType<typeof start>>;
