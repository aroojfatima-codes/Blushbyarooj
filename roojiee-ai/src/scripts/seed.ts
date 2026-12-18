import { loadEnv } from '../config/env';
import { connect } from '../db/connect';
import { migrate } from '../db/migrate';
import { demoMigrations } from '../db/migrations/demo';
import { seedDemo } from '../db/seed';

(async () => {
  const env = loadEnv();
  if (env.PROFILE !== 'demo') throw new Error('Seeding replaces all data, so it only runs with PROFILE=demo. For the shop, use "npm run seed" in the backend folder.');
  const db = connect(env.DATABASE_URL);
  await migrate(db, demoMigrations, 'demo_migrations');
  await seedDemo(db);
  await db.destroy();
  console.log('Demo data is ready: two shops, six people, three orders. Get a token with: npm run token -- ayesha');
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
