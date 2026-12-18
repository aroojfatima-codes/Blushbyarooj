import pino from 'pino';

const level = process.env.NODE_ENV === 'test' ? 'silent' : process.env.LOG_LEVEL || 'info';
const pretty = process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test' && process.stdout.isTTY;

export const log = pino({
  level,
  redact: { paths: ['*.token', '*.authorization', 'req.headers.authorization', '*.password', '*.apiKey'], censor: '[hidden]' },
  ...(pretty ? { transport: { target: 'pino-pretty', options: { ignore: 'pid,hostname', translateTime: 'HH:MM:ss' } } } : {}),
});
