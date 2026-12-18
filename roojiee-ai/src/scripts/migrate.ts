import { loadEnv } from '../config/env';
import { connect } from '../db/connect';
import { migrate } from '../db/migrate';
import { demoMigrations } from '../db/migrations/demo';
import { serviceMigrations } from '../db/migrations/service';

(async () => {
  const env = loadEnv();
  const own = connect(env.SERVICE_DATABASE_URL);
  console.log("Roojiee's own database:", (await migrate(own, serviceMigrations, 'roojiee_migrations'))[1]);
  await own.destroy();
  if (env.PROFILE === 'demo') {
    const db = connect(env.DATABASE_URL);
    console.log('Demo shop:', (await migrate(db, demoMigrations, 'demo_migrations'))[1]);
    await db.destroy();
  } else console.log("The store's own database is never migrated from here.");
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
