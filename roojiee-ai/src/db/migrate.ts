import type { Knex } from 'knex';

/** Migrations are plain objects, so they run the same from TypeScript, from dist/ and in tests */
export const migrate = (db: Knex, set: Record<string, Knex.Migration>, tableName: string) =>
  db.migrate.latest({
    tableName,
    migrationSource: {
      getMigrations: async () => Object.keys(set),
      getMigrationName: (name: string) => name,
      getMigration: async (name: string) => set[name]!,
    },
  });
