import type { Knex } from 'knex';

/** A small two-tenant shop to try the linker on, and to attack in the tests. Integer order IDs are easy to guess on purpose. */
const shop: Knex.Migration = {
  async up(db) {
    await db.schema.createTable('tenants', (t) => {
      t.string('id', 40).primary();
      t.string('name', 80).notNullable();
    });
    await db.schema.createTable('users', (t) => {
      t.uuid('id').primary();
      t.string('tenant_id', 40).notNullable().references('id').inTable('tenants').index();
      t.string('name', 80).notNullable();
      t.string('email', 120).notNullable().unique();
      t.string('password_hash', 120).notNullable();
      t.enu('role', ['admin', 'manager', 'user']).notNullable().defaultTo('user');
    });
    await db.schema.createTable('categories', (t) => {
      t.increments('id');
      t.string('tenant_id', 40).notNullable().references('id').inTable('tenants').index();
      t.string('name', 60).notNullable();
    });
    await db.schema.createTable('products', (t) => {
      t.increments('id');
      t.string('tenant_id', 40).notNullable().references('id').inTable('tenants').index();
      t.integer('category_id').unsigned().notNullable().references('id').inTable('categories').index();
      t.string('title', 120).notNullable();
      t.text('description').notNullable();
      t.integer('price').notNullable();
      t.integer('stock').notNullable().defaultTo(0);
    });
    await db.schema.createTable('orders', (t) => {
      t.increments('id');
      t.string('tenant_id', 40).notNullable().references('id').inTable('tenants');
      t.uuid('owner_id').notNullable().references('id').inTable('users');
      t.enu('status', ['pending', 'packing', 'shipped', 'delivered', 'cancelled']).notNullable().defaultTo('pending');
      t.integer('total').notNullable().defaultTo(0);
      t.string('delivery_note', 300);
      t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
      t.index(['tenant_id', 'owner_id']);
    });
    await db.schema.createTable('order_items', (t) => {
      t.increments('id');
      t.integer('order_id').unsigned().notNullable().references('id').inTable('orders').onDelete('CASCADE').index();
      t.integer('product_id').unsigned().notNullable().references('id').inTable('products');
      t.integer('quantity').notNullable();
      t.integer('price').notNullable();
    });
  },
  async down(db) {
    for (const t of ['order_items', 'orders', 'products', 'categories', 'users', 'tenants']) await db.schema.dropTableIfExists(t);
  },
};
export const demoMigrations = { '001_demo_shop': shop };
