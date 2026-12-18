import type { RawField, Row } from './types';

/** Returned when a value cannot belong to the column, so the query can match nothing */
export const IMPOSSIBLE = Symbol('impossible');

/** Turns a checked value into the column's own type. It never passes objects through, which stops operator injection. */
export function coerce(field: RawField, value: unknown): unknown {
  if (value === null) return null;
  if (field.type === 'json') return value;
  if (typeof value === 'object' && !Array.isArray(value)) return IMPOSSIBLE;
  switch (field.type) {
    case 'integer': return /^-?\d{1,15}$/.test(String(value)) ? Number(value) : IMPOSSIBLE;
    case 'number': return value !== '' && Number.isFinite(Number(value)) ? Number(value) : IMPOSSIBLE;
    case 'uuid': return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(value)) ? String(value).toLowerCase() : IMPOSSIBLE;
    case 'objectId': return /^[0-9a-f]{24}$/i.test(String(value)) ? String(value).toLowerCase() : IMPOSSIBLE;
    case 'boolean': return Boolean(value);
    default: return value;
  }
}

/** Driver types (ObjectId, Date, Decimal) become plain JSON, so every later check compares like with like */
export function plain(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'object') {
    const v = value as { toHexString?: () => string; toJSON?: () => unknown; constructor?: { name?: string } };
    if (typeof v.toHexString === 'function') return v.toHexString();
    if (v.constructor?.name === 'Decimal128' || v.constructor?.name === 'Decimal') return Number(String(value));
    if (Buffer.isBuffer(value)) return undefined;
    return Object.fromEntries(Object.entries(value).map(([k, x]) => [k, plain(x)]));
  }
  return value;
}
export const plainRow = (row: unknown): Row => plain(row) as Row;
