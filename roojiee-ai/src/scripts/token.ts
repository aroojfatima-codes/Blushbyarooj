import jwt from 'jsonwebtoken';
import { loadEnv } from '../config/env';
import { DEMO } from '../db/seed';

/** Development only: makes a token for a demo person, as the shop's sign-in would */
const env = loadEnv();
const who = process.argv[2] as keyof typeof DEMO;
if (env.NODE_ENV === 'production' || env.PROFILE !== 'demo') {
  console.error('Tokens can only be made here for the demo profile in development.');
  process.exitCode = 1;
} else if (!DEMO[who]) {
  console.error(`Choose one of: ${Object.keys(DEMO).join(', ')}`);
  process.exitCode = 1;
} else {
  const role = who === 'manager' ? 'manager' : who.toLowerCase().includes('admin') ? 'admin' : 'user';
  console.log(jwt.sign({ sub: DEMO[who], tid: who.startsWith('zoya') ? 'rival' : 'blush', role }, env.JWT_SECRET, { algorithm: env.JWT_ALGORITHM, expiresIn: '2h', ...(env.JWT_ISSUER && { issuer: env.JWT_ISSUER }), ...(env.JWT_AUDIENCE && { audience: env.JWT_AUDIENCE }) }));
}
