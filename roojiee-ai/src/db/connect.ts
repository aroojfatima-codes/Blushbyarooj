import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';

/** sqlite:./file.sqlite, sqlite::memory:, postgres://... or mysql://... */
export function connect(url: string): Knex {
  if (url.startsWith('sqlite:')) {
    const file = url.slice('sqlite:'.length);
    const filename = file === ':memory:' ? file : path.resolve(__dirname, '../..', file);
    if (file !== ':memory:') fs.mkdirSync(path.dirname(filename), { recursive: true });
    return knex({
      client: 'better-sqlite3', connection: { filename }, useNullAsDefault: true,
      pool: { min: 1, max: 1, afterCreate: (c: { pragma(s: string): void }, done: (e: Error | null) => void) => { c.pragma('foreign_keys = ON'); if (file !== ':memory:') c.pragma('journal_mode = WAL'); done(null); } },
    });
  }
  if (/^postgres(ql)?:/.test(url)) return knex({ client: 'pg', connection: url, pool: { min: 0, max: 10 } });
  if (/^mysql:/.test(url)) return knex({ client: 'mysql2', connection: url, pool: { min: 0, max: 10 } });
  throw new Error('A database URL must start with sqlite:, postgres: or mysql:');
}
export const dialect = (db: Knex): 'sqlite' | 'pg' | 'mysql' => {
  const c = String(db.client.config.client);
  return /pg/.test(c) ? 'pg' : /mysql/.test(c) ? 'mysql' : 'sqlite';
};
