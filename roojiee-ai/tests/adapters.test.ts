import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildSchema, graphql } from 'graphql';
import mongoose from 'mongoose';
import { DataTypes, Sequelize } from 'sequelize';
import type { Profile } from '../src/config/profile';
import { connect } from '../src/db/connect';
import { migrate } from '../src/db/migrate';
import { serviceMigrations } from '../src/db/migrations/service';
import { AuditLog } from '../src/audit/AuditLog';
import { DEMO, ORDERS } from '../src/db/seed';
import { GraphqlAdapter } from '../src/linker/adapters/graphql';
import { MongoAdapter } from '../src/linker/adapters/mongo';
import { PrismaAdapter, SequelizeAdapter, type PrismaLike } from '../src/linker/adapters/orm';
import { RestAdapter } from '../src/linker/adapters/rest';
import type { BackendPolicy } from '../src/linker/EntityRegistry';
import type { BackendAdapter } from '../src/linker/types';
import { start, type Harness } from './helpers/harness';

/** The driver's error class comes from outside Jest, so the message is compared and not the type */
const refusal = (p: PromiseLike<unknown>) => p.then(() => 'it was allowed', (e: { message: string }) => e.message);
const A = DEMO.ayesha, B = DEMO.bilal;
const swap = (adapter: BackendAdapter, policy: BackendPolicy = {}) => (p: Profile): Profile => ({ ...p, backends: [{ name: 'x', adapter, policy }] });

/** Every backend has to pass the same attacks. "mine" belongs to Ayesha, "theirs" to Bilal, "foreign" to another shop. */
async function attack(h: Harness, id: { mine: unknown; theirs: unknown; foreign?: unknown }, read: (x: unknown) => Promise<{ note?: unknown } | null | undefined>) {
  const me = h.as('ayesha');
  expect((await me.tool('get_order', { id: id.mine })).body.data.note).toBe('mine');
  expect((await me.tool('get_order', { id: id.theirs })).status).toBe(404);
  expect((await me.tool('update_order', { id: id.theirs, note: 'stolen' })).status).toBe(404);
  expect((await me.tool('delete_order', { id: id.theirs })).status).toBe(404);
  expect((await read(id.theirs))?.note).toBe('theirs');
  if (id.foreign !== undefined) for (const tool of ['get_order', 'update_order', 'delete_order']) expect((await h.as('admin').tool(tool, { id: id.foreign, note: 'x' })).status).toBe(404);
  const list = await me.tool('list_orders', { owner_id: B, ownerId: B, search: 'e' });
  expect(list.body.data.map((o: { note: string }) => o.note)).toEqual(['mine']);
  expect((await me.tool('update_order', { id: id.mine, note: 'changed', ownerId: B, owner_id: B })).body.data.note).toBe('changed');
  const made = await me.tool('create_order', { note: 'created', ownerId: B, owner_id: B });
  expect(made.body.data.note).toBe('created');
  expect((await h.as('bilal').tool('list_orders')).body.data).toHaveLength(1);
  expect((await me.tool('delete_order', { id: id.mine })).status).toBe(200);
  expect(await read(id.mine)).toBeFalsy();
}
const listen = async (handler: (req: IncomingMessage, body: string) => Promise<[number, unknown]>) => {
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; }).on('end', () => { handler(req, body).then(([s, j]) => res.writeHead(s, { 'content-type': 'application/json' }).end(JSON.stringify(j))); });
  });
  await new Promise<void>((r) => { server.listen(0, r); });
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
};
const stop = (s: Server) => new Promise((r) => { s.close(r); s.closeAllConnections(); });

describe('PostgreSQL (real engine, through the pg driver)', () => {
  let pg: ChildProcess, url: string;
  beforeAll(async () => {
    pg = spawn(process.execPath, [path.join(__dirname, 'helpers/pg.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] });
    url = await new Promise<string>((ok, no) => {
      pg.stdout!.on('data', (d) => { const m = /ready (\S+)/.exec(String(d)); if (m) ok(`postgres://postgres:postgres@${m[1]}/postgres?sslmode=disable`); });
      pg.on('exit', () => no(new Error('the test database did not start')));
    });
  });
  afterAll(() => { pg.kill(); });
  const one = () => {
    const db = connect(url);
    Object.assign(db.client.pool, { max: 1 });
    return db;
  };

  test('the demo shop links, and the IDOR cases hold', async () => {
    const h = await start({ shop: one() });
    expect(h.health.backends[0]).toMatchObject({ kind: 'sql:pg', status: 'up' });
    expect(h.health.entities.map((e) => `${e.name}: ${e.scopedBy}`).sort()).toEqual(['category: tenant_id', 'order: owner_id + tenant_id', 'order_item: its order', 'product: tenant_id', 'user: id + tenant_id']);
    expect(h.linker.entity('order', 'shop')!.fields.find((f) => f.name === 'status')!.enumValues).toContain('shipped');
    const me = h.as('ayesha');
    expect((await me.tool('get_order', { id: ORDERS.ayesha })).status).toBe(200);
    for (const t of ['get_order', 'update_order', 'delete_order']) for (const id of [ORDERS.bilal, ORDERS.zoya]) expect((await me.tool(t, { id, delivery_note: 'x' })).status).toBe(404);
    expect((await me.tool('get_order_item', { id: 2 })).status).toBe(404);
    expect((await me.tool('list_products', { search: 'TONER', max_price: 900 })).body.data).toHaveLength(1);
    const made = await me.tool('create_order', { owner_id: B, delivery_note: 'n' });
    expect(await h.shop('orders').where({ id: made.body.data.id }).first()).toMatchObject({ owner_id: A, tenant_id: 'blush' });
    await h.close();
  });

  test('the audit table is append-only here too', async () => {
    const db = one();
    await migrate(db, serviceMigrations, 'roojiee_migrations');
    const audit = new AuditLog(db);
    await audit.write({ requestId: 'r', userId: 'u', role: 'user', tenantId: 't', tool: 'x', decision: 'deny', reason: 'test' });
    expect(await refusal(db('audit_log').update({ reason: 'x' }))).toContain('append-only');
    expect(await refusal(db.raw('truncate audit_log'))).toContain('append-only');
    expect(await audit.verify()).toEqual({ ok: true, rows: 1 });
    await db.destroy();
  });

  test('Sequelize models', async () => {
    const sq = new Sequelize(url, { logging: false, pool: { max: 1 } });
    const Order = sq.define('Parcel', { id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true }, owner_id: { type: DataTypes.UUID, allowNull: false }, tenant_id: { type: DataTypes.STRING, allowNull: false }, note: DataTypes.STRING }, { tableName: 'sq_orders', timestamps: false });
    await sq.sync();
    await Order.bulkCreate([{ owner_id: A, tenant_id: 'blush', note: 'mine' }, { owner_id: B, tenant_id: 'blush', note: 'theirs' }, { owner_id: DEMO.zoya, tenant_id: 'rival', note: 'foreign' }]);
    const h = await start({ change: swap(new SequelizeAdapter(sq as never), { entities: { sq_orders: { name: 'order', writable: { user: ['note'] } } } }) });
    await attack(h, { mine: 1, theirs: 2, foreign: 3 }, async (id) => (await Order.findByPk(id as number))?.get({ plain: true }));
    await h.close();
  });
});

describe('web services', () => {
  type Rec = { id: number; note: string; owner_id: string; tenant_id: string };
  const fresh = (): Rec[] => [{ id: 1, note: 'mine', owner_id: A, tenant_id: 'blush' }, { id: 2, note: 'theirs', owner_id: B, tenant_id: 'blush' }, { id: 3, note: 'foreign', owner_id: DEMO.zoya, tenant_id: 'rival' }];

  test('REST through OpenAPI, with a service that checks nothing itself', async () => {
    let rows = fresh();
    const shape = { type: 'object', required: ['id', 'owner_id', 'tenant_id'], properties: { id: { type: 'integer', readOnly: true }, note: { type: 'string' }, owner_id: { type: 'string' }, tenant_id: { type: 'string' } } };
    const out = (schema: object) => ({ responses: { 200: { content: { 'application/json': { schema: { type: 'object', properties: { data: schema } } } } } } });
    const one = { $ref: '#/components/schemas/Order' };
    const spec = { servers: [{ url: '/api' }], components: { schemas: { Order: shape } }, paths: { '/orders': { get: out({ type: 'array', items: one }), post: out(one) }, '/orders/{id}': { get: out(one), patch: out(one), delete: out(one) }, '/orders/{id}/cancel': { parameters: [], put: { summary: 'Cancel an order.', ...out(one) } } } };
    const tokens = new Set<string | undefined>();
    const { server, url } = await listen(async (req, body) => {
      if (req.url === '/openapi.json') return [200, spec];
      tokens.add(req.headers.authorization);
      const [, id, action] = /^\/api\/orders(?:\/(\d+))?(?:\/(\w+))?/.exec(req.url!)!;
      const row = rows.find((r) => r.id === Number(id));
      if (id && !row) return [404, {}];
      if (action) return row!.note === 'late' ? [409, { message: 'Already shipped' }] : [200, { data: Object.assign(row!, { note: 'cancelled' }) }];
      if (req.method === 'GET') return [200, { data: row ?? rows }];
      if (req.method === 'POST') { const r = { id: rows.length + 1, ...JSON.parse(body) }; rows.push(r); return [200, { data: r }]; }
      if (req.method === 'DELETE') { rows = rows.filter((r) => r !== row); return [200, { data: row }]; }
      return [200, { data: Object.assign(row!, JSON.parse(body)) }];
    });
    const h = await start({ change: swap(new RestAdapter({ baseUrl: url, spec: '/openapi.json', unwrap: 'data' }), { entities: { orders: { writable: { user: ['note'] } } } }) });
    expect(h.health.entities[0]!.tools).toEqual(['list_orders', 'get_order', 'create_order', 'update_order', 'delete_order', 'cancel_order']);
    expect((await h.as('ayesha').tool('cancel_order', { id: 2 })).status).toBe(404);
    expect(rows[1]!.note).toBe('theirs');
    await attack(h, { mine: 1, theirs: 2, foreign: 3 }, async (id) => rows.find((r) => r.id === id));
    expect((await h.as('bilal').tool('cancel_order', { id: 2 })).body.data.note).toBe('cancelled');
    rows[0]!.note = 'late';
    const late = await h.as(rows[0]!.owner_id === A ? 'ayesha' : 'bilal').tool('cancel_order', { id: rows[0]!.id });
    expect([late.status, late.body.error.message]).toEqual([409, 'Already shipped']);
    expect([...tokens].every((t) => t?.startsWith('Bearer '))).toBe(true); // the caller's own token travels with the call
    await h.close();
    await stop(server);
  });

  test('GraphQL through introspection, with a service that checks nothing itself', async () => {
    let rows = fresh();
    const schema = buildSchema(`type Order { id: ID! note: String owner_id: String! tenant_id: String! }
      input OrderInput { note: String owner_id: String tenant_id: String }
      type Query { order(id: ID!): Order orders(limit: Int): [Order!]! }
      type Mutation { createOrder(input: OrderInput!): Order updateOrder(id: ID!, input: OrderInput!): Order deleteOrder(id: ID!): Boolean }`);
    const find = ({ id }: { id: string }) => rows.find((r) => r.id === Number(id));
    const rootValue = {
      order: find, orders: () => rows,
      createOrder: ({ input }: { input: Rec }) => { const r = { ...input, id: 9 }; rows.push(r); return r; },
      updateOrder: ({ id, input }: { id: string; input: Rec }) => Object.assign(find({ id })!, input),
      deleteOrder: ({ id }: { id: string }) => { rows = rows.filter((r) => r !== find({ id })); return true; },
    };
    const { server, url } = await listen(async (_req, body) => { const { query, variables } = JSON.parse(body); return [200, await graphql({ schema, source: query, rootValue, variableValues: variables })]; });
    const h = await start({ change: swap(new GraphqlAdapter(url), { entities: { Order: { writable: { user: ['note'] } } } }) });
    await attack(h, { mine: '1', theirs: '2', foreign: '3' }, async (id) => rows.find((r) => r.id === Number(id)));
    await h.close();
    await stop(server);
  });
});

test('Prisma: the generated filter always carries owner and tenant (stand-in client)', async () => {
  type Where = { AND: Record<string, unknown>[] };
  const calls: [string, Where][] = [];
  const rows = [{ id: 1, note: 'mine', ownerId: A, tenantId: 'blush' }, { id: 2, note: 'theirs', ownerId: B, tenantId: 'blush' }];
  const match = (w: Where) => rows.filter((r) => w.AND.every((part) => Object.entries(part).every(([k, v]) => k === 'OR' || typeof v === 'object' || r[k as keyof typeof r] === v)));
  const f = (name: string, type: string, x = {}) => ({ name, kind: 'scalar', type, isRequired: true, ...x });
  const client = {
    _runtimeDataModel: { enums: {}, models: { Order: { fields: [f('id', 'Int', { isId: true, hasDefaultValue: true }), f('note', 'String', { isRequired: false }), f('ownerId', 'String'), f('tenantId', 'String')] } } },
    $disconnect: async () => undefined,
    order: {
      findMany: async ({ where }: { where: Where }) => { calls.push(['findMany', where]); return match(where).map((r) => ({ ...r })); },
      create: async ({ data }: { data: object }) => { const r = { id: 5, ...data } as (typeof rows)[0]; rows.push(r); return r; },
      updateMany: async ({ where, data }: { where: Where; data: object }) => { calls.push(['updateMany', where]); const m = match(where); m.forEach((r) => Object.assign(r, data)); return { count: m.length }; },
      deleteMany: async ({ where }: { where: Where }) => { calls.push(['deleteMany', where]); const m = match(where); m.forEach((r) => rows.splice(rows.indexOf(r), 1)); return { count: m.length }; },
    },
  };
  const h = await start({ change: swap(new PrismaAdapter(client as unknown as PrismaLike), { entities: { Order: { writable: { user: ['note'] } } } }) });
  await attack(h, { mine: 1, theirs: 2 }, async (id) => rows.find((r) => r.id === id));
  for (const [, where] of calls) expect(where.AND).toEqual(expect.arrayContaining([{ tenantId: 'blush' }, expect.objectContaining({ ownerId: expect.any(String) })]));
  await h.close();
});

// Needs a real MongoDB: MONGO_TEST_URL=mongodb://127.0.0.1:27017/roojiee_test npm test
(process.env.MONGO_TEST_URL ? describe : describe.skip)('MongoDB', () => {
  test('schema from the documents, and the same attacks', async () => {
    const url = process.env.MONGO_TEST_URL!;
    const conn = await mongoose.createConnection(url).asPromise();
    const col = conn.collection('orders');
    await col.deleteMany({});
    const oid = () => new mongoose.Types.ObjectId();
    const mine = oid(), theirs = oid(), foreign = oid();
    await col.insertMany([{ _id: mine, owner_id: A, tenant_id: 'blush', note: 'mine' }, { _id: theirs, owner_id: B, tenant_id: 'blush', note: 'theirs' }, { _id: foreign, owner_id: DEMO.zoya, tenant_id: 'rival', note: 'foreign' }]);
    const h = await start({ change: swap(new MongoAdapter(url), { entities: { orders: { writable: { user: ['note'] } } } }) });
    expect((await h.as('ayesha').tool('get_order', { id: { $ne: null } })).status).toBe(400);
    expect((await h.as('ayesha').tool('list_orders', { search: '.*' })).status).toBe(200);
    await attack(h, { mine: mine.toHexString(), theirs: theirs.toHexString(), foreign: foreign.toHexString() }, async (id) => (await col.findOne({ _id: new mongoose.Types.ObjectId(id as string) })) as { note?: unknown } | null);
    await h.close();
    await conn.close();
  });
});
