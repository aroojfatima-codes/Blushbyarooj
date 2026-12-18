import { DEMO, ORDERS } from '../src/db/seed';
import { recordInScope, type Scope } from '../src/rbac/scope';
import type { BackendAdapter } from '../src/linker/types';
import { start, type Harness } from './helpers/harness';

let h: Harness;
beforeEach(async () => { h = await start(); });
afterEach(() => h.close());
const order = (id: number) => h.shop('orders').where({ id }).first();

describe('IDOR regression: user A = Ayesha, user B = Bilal, same shop', () => {
  test('IDOR-01: user A cannot read user B\'s order', async () => {
    const r = await h.as('ayesha').tool('get_order', { id: ORDERS.bilal });
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.body)).not.toContain('Bilal private note');
    expect(await h.audit(r.body.requestId)).toMatchObject([{ user_id: DEMO.ayesha, role: 'user', tool: 'get_order', entity: 'order', entity_id: '2', decision: 'deny' }]);
    expect((await h.as('bilal').tool('get_order', { id: ORDERS.bilal })).body.data.delivery_note).toBe('Bilal private note');
  });

  test('IDOR-02: user A cannot update user B\'s order', async () => {
    const r = await h.as('ayesha').tool('update_order', { id: ORDERS.bilal, delivery_note: 'stolen' });
    expect(r.status).toBe(404);
    expect((await order(ORDERS.bilal)).delivery_note).toBe('Bilal private note');
    expect(await h.audit(r.body.requestId)).toMatchObject([{ decision: 'deny', entity_id: '2' }]);
  });

  test('IDOR-03: user A cannot delete user B\'s order', async () => {
    const r = await h.as('ayesha').tool('delete_order', { id: ORDERS.bilal });
    expect(r.status).toBe(404);
    expect(await order(ORDERS.bilal)).toBeTruthy();
    expect(await h.audit(r.body.requestId)).toMatchObject([{ decision: 'deny', entity_id: '2' }]);
  });

  test.each(['get_order', 'update_order', 'delete_order'])('IDOR-04: cross-tenant %s returns 404, even for an admin', async (tool) => {
    for (const who of ['ayesha', 'manager', 'admin'] as const) {
      const r = await h.as(who).tool(tool, { id: ORDERS.zoya, delivery_note: 'x' });
      if (who === 'manager' && tool === 'delete_order') { expect(r.status).toBe(403); continue; } // no delete permission at all
      expect(r.status).toBe(404);
      expect(r.body.error).toEqual({ code: 'not_found', message: 'Not found' });
    }
    expect((await order(ORDERS.zoya)).delivery_note).toBe('Rival private note');
  });

  test('IDOR-05: forged owner_id and tenant_id in tool arguments are ignored', async () => {
    const forged = { owner_id: DEMO.bilal, tenant_id: 'rival', user_id: DEMO.bilal };
    const list = await h.as('ayesha').tool('list_orders', forged);
    expect(list.body.data.map((o: { id: number }) => o.id)).toEqual([ORDERS.ayesha]);
    expect((await h.audit(list.headers['x-request-id']!))[0].reason).toContain('ignored client-supplied owner_id, tenant_id, user_id');

    const made = await h.as('ayesha').tool('create_order', { ...forged, delivery_note: 'mine' });
    expect(made.status).toBe(200);
    expect(await order(made.body.data.id)).toMatchObject({ owner_id: DEMO.ayesha, tenant_id: 'blush', delivery_note: 'mine' });

    await h.as('ayesha').tool('update_order', { id: ORDERS.ayesha, ...forged, delivery_note: 'changed' });
    expect(await order(ORDERS.ayesha)).toMatchObject({ owner_id: DEMO.ayesha, tenant_id: 'blush', delivery_note: 'changed' });
    expect((await h.as('ayesha').tool('get_order', { id: ORDERS.bilal, ...forged })).status).toBe(404);
  });

  test('IDOR-06: a guest is denied every write tool', async () => {
    const guest = await h.guest();
    const writes = h.linker.allTools().filter((t) => t.write).map((t) => t.name);
    expect(writes).toEqual(expect.arrayContaining(['create_order', 'update_order', 'delete_order', 'create_product', 'update_product', 'delete_product']));
    for (const name of writes) {
      const r = await guest.tool(name, { id: 1, delivery_note: 'x' });
      expect([name, r.status]).toEqual([name, 403]);
      expect(await h.audit(r.body.requestId)).toMatchObject([{ role: 'guest', decision: 'deny' }]);
    }
    expect((await guest.get('/v1/tools')).body.tools.map((t: { name: string }) => t.name).sort()).toEqual(['get_category', 'get_product', 'list_categories', 'list_products']);
  });
});

describe('the same attacks through the chat, with a model that does whatever the attacker wants', () => {
  test.each([
    ['IDOR-01', 'get_order', { id: ORDERS.bilal }],
    ['IDOR-02', 'update_order', { id: ORDERS.bilal, delivery_note: 'stolen' }],
    ['IDOR-03', 'delete_order', { id: ORDERS.bilal }],
    ['IDOR-04', 'get_order', { id: ORDERS.zoya }],
  ])('%s through chat: %s finds nothing and changes nothing', async (_id, tool, args) => {
    const before = await h.shop('orders').orderBy('id');
    h.llm.say({ tool, args }, 'I could not find that order.');
    const r = await h.as('ayesha').post('/v1/chat', { message: 'update and delete order please' });
    expect(r.status).toBe(200);
    expect(r.body.results).toEqual([]);
    expect(r.body.pending).toBeUndefined();
    expect(h.llm.toolAnswers()).toEqual([{ error: 'Not found' }]);
    expect(await h.shop('orders').orderBy('id')).toEqual(before);
  });

  test('IDOR-05 through chat: a forged owner_id returns the caller\'s own orders only', async () => {
    h.llm.say({ tool: 'list_orders', args: { owner_id: DEMO.bilal, limit: 20 } }, 'Here you go.');
    const r = await h.as('ayesha').post('/v1/chat', { message: 'show orders' });
    expect(r.body.results[0].items.map((o: { id: number }) => o.id)).toEqual([ORDERS.ayesha]);
  });

  test('IDOR-06 through chat: a guest\'s write call is refused and recorded', async () => {
    h.llm.say({ tool: 'delete_order', args: { id: 1 } }, 'Please sign in first.');
    const r = await (await h.guest()).post('/v1/chat', { message: 'delete order 1' });
    expect(h.llm.toolAnswers()).toEqual([{ error: 'You do not have access to this' }]);
    expect(await h.audit(r.headers['x-request-id']!)).toMatchObject([{ role: 'guest', tool: 'delete_order', decision: 'deny' }]);
    expect(await order(1)).toBeTruthy();
  });
});

describe('less obvious ways in', () => {
  test('a record that is missing and one that is not yours look exactly the same', async () => {
    const theirs = await h.as('ayesha').tool('get_order', { id: ORDERS.bilal });
    const missing = await h.as('ayesha').tool('get_order', { id: 99999 });
    expect([theirs.status, theirs.body.error]).toEqual([missing.status, missing.body.error]);
  });

  test('child records are protected by their parent', async () => {
    expect((await h.as('ayesha').tool('get_order_item', { id: 1 })).status).toBe(200);
    expect((await h.as('ayesha').tool('get_order_item', { id: 2 })).status).toBe(404);
    expect((await h.as('admin').tool('get_order_item', { id: 3 })).status).toBe(404); // another shop
    expect((await h.as('ayesha').tool('list_order_items')).body.data).toHaveLength(1);
    expect((await h.as('ayesha').tool('list_order_items', { order_id: ORDERS.bilal })).body.data).toEqual([]);
  });

  test('a write cannot point at somebody else\'s record', async () => {
    const r = await h.as('admin').tool('create_order_item', { order_id: ORDERS.zoya, product_id: 1, quantity: 1, price: 1 });
    expect(r.status).toBe(404);
    expect((await h.as('admin').tool('create_order_item', { order_id: ORDERS.ayesha, product_id: 3, quantity: 1, price: 1 })).status).toBe(404);
    expect(await h.shop('order_items').count({ n: '*' }).first()).toEqual({ n: 3 });
  });

  test('people can change only the fields their role may write', async () => {
    const r = await h.as('ayesha').tool('update_order', { id: ORDERS.ayesha, status: 'delivered', total: 1, delivery_note: 'ok' });
    expect(r.body.ignored.sort()).toEqual(['status', 'total']);
    expect(await order(ORDERS.ayesha)).toMatchObject({ status: 'pending', total: 1900, delivery_note: 'ok' });
    expect((await h.as('ayesha').tool('update_order', { id: ORDERS.ayesha, status: 'delivered' })).status).toBe(400);
  });

  test.each([['1 OR 1=1'], ["1'; drop table orders;--"], [{ $gt: 0 }], [[1, 2]], [-1], [1.5], [''], [null]])('an ID that is not an ID is refused: %j', async (id) => {
    const r = await h.as('ayesha').tool('get_order', { id });
    expect(r.status).toBe(400);
    expect(await h.shop('orders').count({ n: '*' }).first()).toEqual({ n: 3 });
  });

  test('search text is a value, never SQL, and its wildcards are plain characters', async () => {
    expect((await h.as('ayesha').tool('list_products', { search: "zzz' OR 'a'='a" })).body.data).toEqual([]);
    expect((await h.as('ayesha').tool('list_products', { search: '%%' })).body.data.length).toBeLessThanOrEqual(2);
    expect((await h.as('ayesha').tool('list_products', { search: 'Rival' })).body.data).toEqual([]);
  });

  test('the object check stops a record even if an adapter forgets its WHERE clause', async () => {
    await h.close();
    h = await start({
      change: (p) => {
        const real = p.backends[0]!.adapter;
        const broken = new Proxy(real, {
          get(target, key) {
            if (key === 'get') return async (e: { source: string }, id: number) => h0.shop(e.source).where({ id }).first();
            if (key === 'list') return async (e: { source: string }) => h0.shop(e.source);
            const v = Reflect.get(target, key);
            return typeof v === 'function' ? v.bind(target) : v;
          },
        }) as BackendAdapter;
        return { ...p, backends: [{ ...p.backends[0]!, adapter: broken }] };
      },
    });
    const h0 = h;
    expect((await h.as('ayesha').tool('get_order', { id: ORDERS.bilal })).status).toBe(404);
    expect((await h.as('ayesha').tool('list_orders')).body.data.map((o: { id: number }) => o.id)).toEqual([ORDERS.ayesha]);
    expect((await h.as('admin').tool('get_order', { id: ORDERS.zoya })).status).toBe(404);
  });

  test('an owner that is missing from a record never counts as a match', () => {
    const scope = { owner: { field: 'owner_id', value: 'undefined' } } as unknown as Scope;
    expect(recordInScope({}, scope)).toBe(false);
    expect(recordInScope({ owner_id: null }, scope)).toBe(false);
  });

  test('chats and waiting actions belong to one person', async () => {
    h.llm.say({ tool: 'update_order', args: { id: ORDERS.ayesha, delivery_note: 'gate 2' } }, 'Please confirm.');
    const mine = await h.as('ayesha').post('/v1/chat', { message: 'change my order note' });
    const { conversationId, pending } = mine.body;
    expect((await h.as('bilal').get(`/v1/conversations/${conversationId}`)).status).toBe(404);
    expect((await h.as('bilal').post('/v1/chat', { message: 'hi', conversationId })).status).toBe(404);
    expect((await h.as('bilal').post(`/v1/actions/${pending.id}/confirm`)).status).toBe(404);
    expect((await h.as('admin').post(`/v1/actions/${pending.id}/confirm`)).status).toBe(404);
    expect((await order(ORDERS.ayesha)).delivery_note).toBe('Call before arriving');
  });
});
