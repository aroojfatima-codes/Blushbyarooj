import type { Knex } from 'knex';
import { AuditLog } from './audit/AuditLog';
import { Sessions } from './auth/session';
import { ToolExecutor } from './chat/executor';
import { Orchestrator } from './chat/orchestrator';
import { ChatStore } from './chat/store';
import type { Env } from './config/env';
import type { Profile } from './config/profile';
import { migrate } from './db/migrate';
import { serviceMigrations } from './db/migrations/service';
import { createApp } from './http/app';
import { BackendLinker } from './linker/BackendLinker';
import type { LlmClient } from './llm/groq';
import { MATRIX } from './rbac/permissions';

/** Puts the parts together. The server and the tests both start here. */
export async function createService(env: Env, o: { profile: Profile; llm: LlmClient; db: Knex }) {
  await migrate(o.db, serviceMigrations, 'roojiee_migrations');
  const linker = new BackendLinker(o.profile.backends);
  const health = await linker.link();
  const audit = new AuditLog(o.db);
  const store = new ChatStore(o.db);
  const exec = new ToolExecutor(linker, audit, o.profile.matrix ?? MATRIX);
  const sessions = new Sessions(env, o.profile.identify, o.profile.guestTenant);
  const chat = new Orchestrator(o.profile, o.llm, exec, store, env.CONFIRM_WRITES);
  const app = createApp({ env, linker, sessions, exec, chat, store, audit });
  return { app, linker, audit, store, exec, sessions, health, close: async () => { await linker.close(); await o.db.destroy(); } };
}
