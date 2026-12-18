import type { Knex } from 'knex';
import type { Env } from '../config/env';
import type { Profile } from '../config/profile';
import { connect } from '../db/connect';
import { KnexAdapter } from '../linker/adapters/knex';
import { isRole } from '../rbac/permissions';

/** Two shops in one SQL database, to try the linker and to attack in the tests */
export function demoProfile(env: Pick<Env, 'DATABASE_URL'>, db: Knex = connect(env.DATABASE_URL)): Profile {
  return {
    name: 'demo', assistant: 'Roojiee AI', role: 'the friendly assistant of a skincare shop.', business: 'the shop', timeZone: 'Asia/Karachi', facts: [], guestTenant: 'blush',
    backends: [{
      name: 'shop', adapter: new KnexAdapter(db),
      policy: {
        entities: {
          // Found automatically: orders by owner_id + tenant_id, order_items through their order
          products: { public: true },
          categories: { public: true },
          orders: { writable: { user: ['delivery_note'], manager: ['status', 'delivery_note'], admin: ['status', 'delivery_note', 'total'] } },
          users: { hide: ['email'], writable: { admin: ['name'] } },
        },
      },
    }],
    // The shop's own sign-in puts these claims in its token
    identify: async (c) => (typeof c.sub === 'string' && typeof c.tid === 'string' && isRole(c.role) && c.role !== 'guest'
      ? { userId: c.sub, tenantId: c.tid, orgId: typeof c.org === 'string' ? c.org : undefined, role: c.role } : null),
  };
}
