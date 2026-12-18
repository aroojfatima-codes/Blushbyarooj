import type { Knex } from 'knex';
import { dialect } from '../connect';

/** Roojiee's own tables. Kept apart from the linked backend, which is never migrated by this service. */
const tables: Knex.Migration = {
  async up(db) {
    await db.schema.createTable('audit_log', (t) => {
      t.integer('seq').primary();
      t.string('at', 30).notNullable();
      t.string('request_id', 40).notNullable().index();
      t.string('user_id', 80).notNullable();
      t.string('role', 20).notNullable();
      t.string('tenant_id', 80).notNullable().index();
      t.string('tool', 120).notNullable();
      t.string('entity', 120);
      t.string('entity_id', 80);
      t.string('decision', 10).notNullable();
      t.string('reason', 500).notNullable();
      t.string('prev_hash', 64).notNullable();
      t.string('hash', 64).notNullable().unique();
    });
    await db.schema.createTable('conversations', (t) => {
      t.string('id', 36).primary();
      t.string('user_id', 80).notNullable();
      t.string('tenant_id', 80).notNullable();
      t.text('messages', 'mediumtext').notNullable();
      t.bigInteger('updated_at').notNullable().index();
    });
    await db.schema.createTable('pending_actions', (t) => {
      t.string('id', 36).primary();
      t.string('user_id', 80).notNullable();
      t.string('tenant_id', 80).notNullable();
      t.string('conversation_id', 36).notNullable();
      t.string('tool', 120).notNullable();
      t.text('args').notNullable();
      t.string('summary', 500).notNullable();
      t.bigInteger('expires_at').notNullable();
      t.bigInteger('used_at');
    });
  },
  async down(db) {
    for (const t of ['pending_actions', 'conversations', 'audit_log']) await db.schema.dropTableIfExists(t);
  },
};

/** The database itself refuses to change or delete an audit row */
const immutable: Knex.Migration = {
  async up(db) {
    const message = 'audit_log is append-only';
    if (dialect(db) === 'pg') {
      await db.raw(`create function audit_log_locked() returns trigger language plpgsql as $$ begin raise exception '${message}'; end $$`);
      await db.raw('create trigger audit_log_no_change before update or delete on audit_log for each row execute function audit_log_locked()');
      await db.raw('create trigger audit_log_no_truncate before truncate on audit_log for each statement execute function audit_log_locked()');
      return;
    }
    for (const verb of ['update', 'delete']) {
      await db.raw(dialect(db) === 'mysql'
        ? `create trigger audit_log_no_${verb} before ${verb} on audit_log for each row signal sqlstate '45000' set message_text = '${message}'`
        : `create trigger audit_log_no_${verb} before ${verb} on audit_log begin select raise(abort, '${message}'); end`);
    }
  },
  async down(db) {
    if (dialect(db) === 'pg') await db.raw('drop function if exists audit_log_locked() cascade');
    else for (const verb of ['update', 'delete']) await db.raw(`drop trigger if exists audit_log_no_${verb}`);
  },
};

export const serviceMigrations = { '001_service_tables': tables, '002_audit_is_append_only': immutable };
