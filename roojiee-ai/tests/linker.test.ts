import { connect } from '../src/db/connect';
import { migrate } from '../src/db/migrate';
import { demoMigrations } from '../src/db/migrations/demo';
import { KnexAdapter } from '../src/linker/adapters/knex';
import { BackendLinker } from '../src/linker/BackendLinker';
import { plural, singular } from '../src/linker/EntityRegistry';
import type { BackendAdapter } from '../src/linker/types';
import { start, type Harness } from './helpers/harness';

let h: Harness;
beforeEach(async () => { h = await start(); });
afterEach(() => h.close());

test('on startup every table becomes an entity with its own tools', () => {
  expect(h.health.status).toBe('linked');
  expect(h.health.entities.map((e) => [e.name, e.visibility, e.scopedBy]).sort()).toEqual([
    ['category', 'public', 'tenant_id'], ['order', 'owned', 'owner_id + tenant_id'], ['order_item', 'owned', 'its order'],
    ['product', 'public', 'tenant_id'], ['user', 'owned', 'id + tenant_id'],
  ]);
  expect(h.health.entities.find((e) => e.name === 'order')!.tools).toEqual(['list_orders', 'get_order', 'create_order', 'update_order', 'delete_order']);
  expect(h.health.skipped).toEqual([{ backend: 'shop', source: 'tenants', reason: 'has no tenant column, so access to it cannot be limited' }]);
});

test('columns, keys, relations, indexes and choices are read from the database', () => {
  const order = h.linker.entity('order', 'shop')!;
  const f = (name: string) => order.fields.find((x) => x.name === name)!;
  expect(f('id')).toMatchObject({ type: 'integer', primary: true });
  expect(f('owner_id')).toMatchObject({ type: 'uuid', nullable: false, indexed: true, references: { source: 'users', field: 'id' } });
  expect(f('status').enumValues).toEqual(['pending', 'packing', 'shipped', 'delivered', 'cancelled']);
  expect(h.linker.entity('order_item', 'shop')!.relations).toEqual(expect.arrayContaining([{ field: 'order_id', entity: 'order' }, { field: 'product_id', entity: 'product' }]));
});

test('tool schemas never offer owner, tenant or secret fields', () => {
  for (const t of h.linker.allTools()) {
    const props = Object.keys((t.parameters.properties ?? {}) as object);
    expect(props.filter((p) => /owner|tenant|password|hash/.test(p))).toEqual([]);
    expect(t.parameters.additionalProperties).toBe(false);
  }
  expect(h.linker.tool('get_order')!.schema.safeParse({ id: '1; drop table x' }).success).toBe(false);
});

test('role and admin fields cannot be written unless a policy lists them', async () => {
  await h.shop.schema.createTable('staff', (t) => { t.increments('id'); t.string('tenant_id').notNullable(); t.string('name').notNullable(); t.string('role'); t.boolean('is_admin'); });
  await h.linker.link();
  expect(Object.keys(h.linker.tool('update_staff')!.parameters.properties as object)).toEqual(['id', 'name']);
});

test('a new column and a new table appear without a restart', async () => {
  const before = h.linker.health!.fingerprint;
  expect((await h.linker.link()).drift).toBe(false);
  await h.shop.schema.alterTable('orders', (t) => { t.string('gift_message', 100); });
  await h.shop.schema.createTable('invoices', (t) => { t.increments('id'); t.string('tenant_id').notNullable(); t.uuid('owner_id').notNullable(); t.integer('amount'); });
  const after = await h.linker.link();
  expect(after).toMatchObject({ drift: true, status: 'linked' });
  expect(after.fingerprint).not.toBe(before);
  expect(after.changes).toEqual(expect.arrayContaining(['+ shop:order.gift_message:string', '+ shop:invoice']));
  expect(h.linker.tool('list_invoices')).toBeTruthy();
  // Linked, but closed to everyone except admins until someone adds a permission
  expect((await h.as('ayesha').tool('list_invoices')).status).toBe(403);
  expect((await h.as('admin').tool('list_invoices')).status).toBe(200);
});

test('losing the owner column closes the entity instead of opening it', async () => {
  await h.shop.raw('drop index orders_tenant_id_owner_id_index');
  await h.shop.schema.alterTable('orders', (t) => { t.renameColumn('owner_id', 'placed_by_ref'); });
  await h.linker.link();
  // The foreign key still points to users, so the linker follows the new name and the limit stays
  expect(h.linker.entity('order', 'shop')!.ownerField).toBe('placed_by_ref');
  expect((await h.as('ayesha').tool('list_orders')).body.data).toHaveLength(1);
  await h.shop.schema.alterTable('orders', (t) => { t.renameColumn('tenant_id', 'region'); });
  const health = await h.linker.link();
  expect(health.entities.map((e) => e.name)).not.toContain('order');
  expect(health.skipped.map((s) => s.source)).toContain('orders');
  expect((await h.as('admin').tool('list_orders')).status).toBe(404);
});

test('a policy that names a missing column fails closed', async () => {
  const db = connect('sqlite::memory:');
  await migrate(db, demoMigrations, 'm');
  const linker = new BackendLinker([{ name: 'x', adapter: new KnexAdapter(db), policy: { entities: { orders: { owner: 'no_such_column' } } } }]);
  const health = await linker.link();
  expect(health.skipped).toContainEqual({ backend: 'x', source: 'orders', reason: 'policy needs the field "no_such_column", which is missing' });
  expect(linker.tool('list_orders')).toBeUndefined();
  await linker.close();
});

test('one backend going down removes only its own tools, and they return later', async () => {
  let up = false;
  const flaky = { kind: 'test', close: async () => undefined, introspect: async () => { if (!up) throw new Error('connection refused'); return [{ source: 'stores', ops: ['list'], fields: [{ name: 'id', type: 'integer', nullable: false, primary: true }] }]; } } as unknown as BackendAdapter;
  await h.close();
  h = await start({ change: (p) => ({ ...p, backends: [...p.backends, { name: 'other', adapter: flaky, policy: { singleTenant: 'blush' } }] }) });
  expect(h.health).toMatchObject({ status: 'degraded', backends: [{ name: 'shop', status: 'up' }, { name: 'other', status: 'down', error: 'connection refused' }] });
  expect(h.linker.tool('list_orders')).toBeTruthy();
  up = true;
  expect(await h.linker.link()).toMatchObject({ status: 'linked', drift: true });
  expect(h.linker.tool('list_stores')).toBeTruthy();
});

test('calls that overlap share one run', async () => {
  expect(h.linker.link()).toBe(h.linker.link());
  await h.linker.link();
});

test.each([['orders', 'order'], ['categories', 'category'], ['addresses', 'address'], ['boxes', 'box'], ['status', 'status'], ['order_items', 'order_item']])('%s is named %s', (many, one) => {
  expect(singular(many)).toBe(one);
  if (many !== 'status') expect(plural(one)).toBe(many);
});
