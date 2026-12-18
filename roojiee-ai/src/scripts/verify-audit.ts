import { AuditLog } from '../audit/AuditLog';
import { loadEnv } from '../config/env';
import { connect } from '../db/connect';

(async () => {
  const db = connect(loadEnv().SERVICE_DATABASE_URL);
  const r = await new AuditLog(db).verify();
  console.log(r.ok ? `The audit log is intact: ${r.rows} rows.` : `The audit log was changed at row ${r.brokenAt}.`);
  await db.destroy();
  process.exitCode = r.ok ? 0 : 2;
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
