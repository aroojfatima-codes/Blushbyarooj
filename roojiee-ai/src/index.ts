import { loadEnv } from './config/env';
import { connect } from './db/connect';
import { GroqClient } from './llm/groq';
import { log } from './log';
import { loadProfile } from './profiles';
import { createService } from './service';

async function main() {
  const env = loadEnv();
  const profile = loadProfile(env);
  const service = await createService(env, { profile, llm: new GroqClient(env), db: connect(env.SERVICE_DATABASE_URL) });
  service.linker.watch(env.LINK_INTERVAL_MS);
  const sweep = setInterval(() => { service.store.sweep().catch((err) => log.error({ err }, 'clean-up failed')); }, 3_600_000);
  sweep.unref();

  if (!env.GROQ_API_KEY) log.warn('GROQ_API_KEY is empty, so chat will answer "not set up yet". Add it to roojiee-ai/.env');
  const server = service.app.listen(env.PORT, () => log.info(`${profile.assistant} is ready on http://localhost:${env.PORT} with the "${profile.name}" profile`));
  server.requestTimeout = 120_000;

  const stop = () => {
    server.close(() => { service.close().finally(() => process.exit(0)); });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
main().catch((err: Error) => { log.fatal(err.message); process.exitCode = 1; });
