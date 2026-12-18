import { authorize, type Subject } from '../src/rbac/authorize';
import { MATRIX, ROLES, type Matrix, type Role } from '../src/rbac/permissions';
import { start, type Harness } from './helpers/harness';

/** Written out by hand on purpose: changing the matrix by accident must break a test */
const A = 'any', O = 'own', X = '-';
const EXPECTED: Record<string, Record<Role, string>> = {
  'product:read': { admin: A, manager: A, user: A, guest: A },
  'product:create': { admin: A, manager: A, user: X, guest: X },
  'product:update': { admin: A, manager: A, user: X, guest: X },
  'product:delete': { admin: A, manager: X, user: X, guest: X },
  'category:read': { admin: A, manager: A, user: A, guest: A },
  'category:create': { admin: A, manager: X, user: X, guest: X },
  'category:update': { admin: A, manager: X, user: X, guest: X },
  'category:delete': { admin: A, manager: X, user: X, guest: X },
  'order:read': { admin: A, manager: A, user: O, guest: X },
  'order:create': { admin: A, manager: X, user: O, guest: X },
  'order:update': { admin: A, manager: A, user: O, guest: X },
  'order:delete': { admin: A, manager: X, user: O, guest: X },
  'order:cancel': { admin: A, manager: A, user: O, guest: X },
  'order_item:read': { admin: A, manager: A, user: O, guest: X },
  'order_item:create': { admin: A, manager: X, user: X, guest: X },
  'order_item:update': { admin: A, manager: X, user: X, guest: X },
  'order_item:delete': { admin: A, manager: X, user: X, guest: X },
  'user:read': { admin: A, manager: O, user: O, guest: X },
  'user:create': { admin: A, manager: X, user: X, guest: X },
  'user:update': { admin: A, manager: X, user: X, guest: X },
  'user:delete': { admin: A, manager: X, user: X, guest: X },
  'audit:read': { admin: A, manager: X, user: X, guest: X },
  'link:update': { admin: A, manager: X, user: X, guest: X },
};
const who = (role: Role): Subject => ({ userId: 'u', tenantId: 't', role });
const cells = Object.entries(EXPECTED).flatMap(([perm, row]) => ROLES.map((role) => [role, perm, row[role]] as const));

test.each(cells)('matrix: %s %s = %s', (role, permission, expected) => {
  const [resource, action] = permission.split(':') as [string, string];
  const d = authorize(who(role), action, resource);
  expect(d.allowed ? d.reach : X).toBe(expected);
});

test('anything unknown is denied', () => {
  for (const role of ['manager', 'user', 'guest'] as const) expect(authorize(who(role), 'read', 'salary').allowed).toBe(false);
  expect(authorize(who('superuser' as Role), 'read', 'product').allowed).toBe(false);
  expect(authorize(who('user'), 'read', 'product', { ...MATRIX, user: [] } as Matrix).allowed).toBe(false);
  expect(authorize(who('constructor' as Role), 'read', 'product').allowed).toBe(false);
});

describe('over HTTP', () => {
  let h: Harness;
  beforeAll(async () => { h = await start(); });
  afterAll(() => h.close());
  const people = { admin: 'admin', manager: 'manager', user: 'ayesha' } as const;

  test('"any" reaches the whole shop and "own" does not', async () => {
    expect((await h.as('manager').tool('list_orders')).body.data).toHaveLength(2);
    expect((await h.as('admin').tool('list_orders')).body.data).toHaveLength(2);
    expect((await h.as('ayesha').tool('list_orders')).body.data).toHaveLength(1);
    expect((await h.as('ayesha').tool('list_users')).body.data.map((u: { name: string }) => u.name)).toEqual(['Ayesha']);
  });

  test.each(ROLES)('%s gets 403 for exactly the tools the matrix does not give', async (role) => {
    const me = role === 'guest' ? await h.guest() : h.as(people[role]);
    for (const tool of h.linker.allTools()) {
      const expected = EXPECTED[`${tool.entity.key}:${tool.permission}`]?.[role] ?? (role === 'admin' ? A : X);
      // ID 424242 does not exist, so an allowed call never ends in 200 by accident and changes nothing
      const { status } = await me.tool(tool.name, tool.kind === 'list' ? {} : { id: 424242 });
      expect([tool.name, status === 403]).toEqual([tool.name, expected === X]);
    }
  });

  test('admin pages are for admins', async () => {
    expect((await h.as('admin').get('/v1/admin/link')).body.status).toBe('linked');
    expect((await h.as('admin').get('/v1/admin/audit')).status).toBe(200);
    for (const me of [h.as('ayesha'), h.as('manager'), await h.guest()]) {
      expect((await me.get('/v1/admin/link')).status).toBe(403);
      expect((await me.post('/v1/admin/link')).status).toBe(403);
      expect((await me.get('/v1/admin/audit')).status).toBe(403);
    }
    const rows = (await h.as('zoyaAdmin').get('/v1/admin/audit')).body.rows;
    expect(rows.every((r: { tenant_id: string }) => r.tenant_id === 'rival')).toBe(true);
  });
});
