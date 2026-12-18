import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const ROOT = path.join(__dirname, '../..');
if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.join(ROOT, '.env'), quiet: true });
  // Next to the shop, both must trust the same sign-in and read the same database, so empty settings are taken from there
  const shop = path.join(ROOT, '../backend/.env');
  if (process.env.PROFILE === 'store' && fs.existsSync(shop)) {
    const theirs = dotenv.parse(fs.readFileSync(shop));
    for (const key of ['JWT_SECRET', 'MONGODB_URI']) if (!process.env[key] && theirs[key]) process.env[key] = theirs[key];
  }
}

const list = z.string().transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));
const flag = z.enum(['true', 'false']).transform((v) => v === 'true');
const blank = (v: unknown) => (v === '' ? undefined : v);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().default(5050),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
  CORS_ORIGINS: list.default(['http://localhost:3000']),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  PROFILE: z.enum(['demo', 'store']).default('demo'),
  /** Roojiee's own database: audit log, conversations and actions waiting for a yes */
  SERVICE_DATABASE_URL: z.string().default('sqlite:./data/roojiee.sqlite'),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET needs at least 16 characters'),
  JWT_ALGORITHM: z.enum(['HS256', 'HS384', 'HS512']).default('HS256'),
  JWT_ISSUER: z.preprocess(blank, z.string().optional()),
  JWT_AUDIENCE: z.preprocess(blank, z.string().optional()),

  GROQ_API_KEY: z.preprocess(blank, z.string().optional()),
  GROQ_MODELS: list.default(['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']),
  GROQ_BASE_URL: z.url().default('https://api.groq.com/openai/v1'),
  GROQ_TIMEOUT_MS: z.coerce.number().int().default(30000),

  LINK_INTERVAL_MS: z.coerce.number().int().min(0).default(60000),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().default(120),
  CHAT_LIMIT_PER_MINUTE: z.coerce.number().int().default(15),
  CONFIRM_WRITES: flag.default(true),

  // demo profile
  DATABASE_URL: z.string().default('sqlite:./data/demo.sqlite'),
  // store profile
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/arooj_brand'),
  MONGO_MODELS_DIR: z.preprocess(blank, z.string().optional()),
  STORE_API_URL: z.url().default('http://localhost:5000'),
});

export type Env = z.output<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    // Names and reasons only: values may be secrets
    throw new Error(`Check roojiee-ai/.env:\n${parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.JWT_SECRET.length < 32) {
    throw new Error('In production JWT_SECRET needs at least 32 characters');
  }
  return parsed.data;
}
