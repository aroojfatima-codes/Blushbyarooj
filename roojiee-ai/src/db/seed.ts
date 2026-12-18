import type { Knex } from 'knex';

export const DEMO = {
  ayesha: '11111111-1111-4111-8111-111111111111',
  bilal: '22222222-2222-4222-8222-222222222222',
  manager: '33333333-3333-4333-8333-333333333333',
  admin: '44444444-4444-4444-8444-444444444444',
  zoya: '55555555-5555-4555-8555-555555555555',
  zoyaAdmin: '66666666-6666-4666-8666-666666666666',
} as const;
/** Order IDs after a fresh seed */
export const ORDERS = { ayesha: 1, bilal: 2, zoya: 3 } as const;

export async function seedDemo(db: Knex) {
  for (const t of ['order_items', 'orders', 'products', 'categories', 'users', 'tenants']) await db(t).delete();
  await db('tenants').insert([{ id: 'blush', name: 'Blush by Arooj' }, { id: 'rival', name: 'Rival Beauty' }]);
  // No usable password: demo accounts sign in only with "npm run token"
  const user = (id: string, tenant_id: string, name: string, role: string) => ({ id, tenant_id, name, role, email: `${name.toLowerCase().replace(/\W/g, '.')}@example.com`, password_hash: '!' });
  await db('users').insert([
    user(DEMO.ayesha, 'blush', 'Ayesha', 'user'), user(DEMO.bilal, 'blush', 'Bilal', 'user'),
    user(DEMO.manager, 'blush', 'Maryam', 'manager'), user(DEMO.admin, 'blush', 'Arooj', 'admin'),
    user(DEMO.zoya, 'rival', 'Zoya', 'user'), user(DEMO.zoyaAdmin, 'rival', 'Zara', 'admin'),
  ]);
  await db('categories').insert([{ id: 1, tenant_id: 'blush', name: 'Toners' }, { id: 2, tenant_id: 'blush', name: 'Sunscreen' }, { id: 3, tenant_id: 'rival', name: 'Toners' }]);
  await db('products').insert([
    { id: 1, tenant_id: 'blush', category_id: 1, title: 'Gulab Rosewater Toner', description: 'Cooling toner for all skin types.', price: 850, stock: 40 },
    { id: 2, tenant_id: 'blush', category_id: 2, title: 'Clear Gel Sunscreen SPF 50', description: 'Light sunscreen for oily skin.', price: 1890, stock: 12 },
    { id: 3, tenant_id: 'rival', category_id: 3, title: 'Rival Secret Toner', description: 'Belongs to another shop.', price: 999, stock: 5 },
  ]);
  await db('orders').insert([
    { id: ORDERS.ayesha, tenant_id: 'blush', owner_id: DEMO.ayesha, status: 'pending', total: 1900, delivery_note: 'Call before arriving' },
    { id: ORDERS.bilal, tenant_id: 'blush', owner_id: DEMO.bilal, status: 'packing', total: 2090, delivery_note: 'Bilal private note' },
    { id: ORDERS.zoya, tenant_id: 'rival', owner_id: DEMO.zoya, status: 'pending', total: 999, delivery_note: 'Rival private note' },
  ]);
  await db('order_items').insert([
    { id: 1, order_id: ORDERS.ayesha, product_id: 1, quantity: 2, price: 850 },
    { id: 2, order_id: ORDERS.bilal, product_id: 2, quantity: 1, price: 1890 },
    { id: 3, order_id: ORDERS.zoya, product_id: 3, quantity: 1, price: 999 },
  ]);
  // Explicit IDs do not move a Postgres sequence
  if (/pg/.test(String(db.client.config.client))) {
    for (const t of ['categories', 'products', 'orders', 'order_items']) await db.raw(`select setval(pg_get_serial_sequence(?, 'id'), (select max(id) from ${t}))`, [t]);
  }
}
