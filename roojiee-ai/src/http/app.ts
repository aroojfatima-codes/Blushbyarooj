import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import type { AuditLog } from '../audit/AuditLog';
import type { Sessions } from '../auth/session';
import type { ToolExecutor } from '../chat/executor';
import type { Orchestrator } from '../chat/orchestrator';
import type { ChatStore } from '../chat/store';
import type { Env } from '../config/env';
import type { BackendLinker } from '../linker/BackendLinker';
import { parametersForRole } from '../linker/toolFactory';
import { log } from '../log';
import { requirePermission, type Subject } from '../rbac/authorize';
import { AppError, notFound } from './errors';

export interface AppParts { env: Env; linker: BackendLinker; sessions: Sessions; exec: ToolExecutor; chat: Orchestrator; store: ChatStore; audit: AuditLog }

const chatBody = z.strictObject({ message: z.string().min(1).max(4000), conversationId: z.uuid().optional() });
const uuid = z.uuid();
const pathId = (req: Request): string => {
  const r = uuid.safeParse(req.params.id);
  if (!r.success) throw notFound();
  return r.data;
};

export function createApp(p: AppParts) {
  const app = express();
  const me = (req: Request): Subject => req.subject!;
  app.disable('x-powered-by');
  app.set('trust proxy', p.env.TRUST_PROXY);
  app.use((req, res, next) => {
    req.id = randomUUID(); // never taken from the client, because it goes into the audit log
    res.setHeader('x-request-id', req.id);
    const start = Date.now();
    res.on('finish', () => log.info({ requestId: req.id, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - start }, 'request'));
    next();
  });
  app.use(helmet());
  app.use(cors({ origin: p.env.CORS_ORIGINS, methods: ['GET', 'POST', 'DELETE'], allowedHeaders: ['authorization', 'content-type'], maxAge: 600 }));

  const limit = (max: number, key?: (req: Request) => string) => rateLimit({
    windowMs: 60_000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: key,
    handler: (_req, _res, next) => next(new AppError(429, 'too_many_requests', 'Too many messages. Please wait a minute')),
  });
  app.use(limit(p.env.RATE_LIMIT_PER_MINUTE));
  app.use(express.json({ limit: '16kb' }));

  app.get('/health', (_req, res) => { res.json({ ok: true }); });
  app.get('/health/ready', (_req, res) => {
    // Names of tables and tools are for admins only
    const status = p.linker.health?.status ?? 'down';
    res.status(status === 'down' ? 503 : 200).json({ status, linkedAt: p.linker.health?.linkedAt });
  });
  app.post('/v1/session', limit(10), (_req, res) => { res.status(201).json(p.sessions.issueGuest()); });

  app.use('/v1', p.sessions.middleware);
  // Guest passes are free, so guests are counted by address and members by account
  const perPerson = limit(p.env.CHAT_LIMIT_PER_MINUTE, (req) => (me(req).role === 'guest' ? ipKeyGenerator(req.ip ?? '') : me(req).userId));

  app.get('/v1/tools', (req, res) => {
    res.json({ role: me(req).role, tools: p.exec.allowedTools(me(req)).map(({ tool, reach }) => ({ name: tool.name, description: tool.description, reach, parameters: parametersForRole(tool, me(req).role, reach) })) });
  });
  /** The same door the model uses, for your own screens and for tests */
  app.post('/v1/tools/:name', async (req, res) => { res.json(await p.exec.run(me(req), String(req.params.name), req.body, req.id)); });

  app.post('/v1/chat', perPerson, async (req, res) => {
    const body = chatBody.safeParse(req.body);
    if (!body.success) throw new AppError(400, 'invalid_message', 'Please send a message of up to 4,000 characters');
    res.json(await p.chat.chat(me(req), body.data.message, body.data.conversationId, req.id));
  });
  app.get('/v1/conversations/:id', async (req, res) => { res.json({ messages: await p.chat.history(me(req), pathId(req)) }); });
  app.delete('/v1/conversations/:id', async (req, res) => { await p.store.forget(me(req), pathId(req)); res.status(204).end(); });
  app.post('/v1/actions/:id/confirm', async (req, res) => { res.json(await p.chat.confirm(me(req), pathId(req), req.id)); });
  app.post('/v1/actions/:id/decline', async (req, res) => { res.json(await p.chat.decline(me(req), pathId(req))); });

  app.get('/v1/admin/link', requirePermission('read', 'link'), (_req, res) => { res.json(p.linker.health); });
  app.post('/v1/admin/link', requirePermission('update', 'link'), async (_req, res) => { res.json(await p.linker.link()); });
  app.get('/v1/admin/audit', requirePermission('read', 'audit'), async (req, res) => { res.json({ rows: await p.audit.recent(me(req).tenantId, 100) }); });

  app.use((_req, _res, next) => next(notFound()));
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const parse = err as { type?: string; status?: number };
    const e = err instanceof AppError ? err
      : parse.type === 'entity.too.large' ? new AppError(413, 'too_large', 'That message is too long')
        : parse.type === 'entity.parse.failed' ? new AppError(400, 'invalid_json', 'The request is not valid JSON')
          : new AppError(500, 'server_error', 'Something went wrong');
    if (e.status >= 500 && !(err instanceof AppError)) log.error({ err, requestId: req.id }, 'unexpected error');
    res.status(e.status).json({ error: { code: e.code, message: e.message, ...(e.details !== undefined && { details: e.details }) }, requestId: req.id });
  });
  return app;
}
