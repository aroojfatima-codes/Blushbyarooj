import { loadEnv } from '../config/env';
import { BackendLinker } from '../linker/BackendLinker';
import { loadProfile } from '../profiles';

/** Shows what the linker finds, without starting the server */
(async () => {
  const linker = new BackendLinker(loadProfile(loadEnv()).backends);
  const h = await linker.link();
  console.table(h.backends);
  console.table(h.entities.map((e) => ({ ...e, tools: e.tools.join(', ') })));
  if (h.skipped.length) console.table(h.skipped);
  console.log('Status:', h.status, ' Fingerprint:', h.fingerprint);
  await linker.close();
  process.exitCode = h.status === 'linked' ? 0 : 1;
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
