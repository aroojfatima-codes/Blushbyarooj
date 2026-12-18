import type { Entity, Row } from '../linker/types';
import type { Decision, Subject } from './authorize';

declare const brand: unique symbol;
/**
 * The ownership filter that every query must carry. The brand is not exported, so no other file
 * can make one: adapters can only receive a Scope that came from a verified session.
 */
export interface Scope {
  readonly [brand]: true;
  readonly userId: string;
  readonly tenantId: string;
  readonly token?: string;
  readonly owner?: { field: string; value: string };
  readonly tenant?: { field: string; value: string };
  readonly via?: { fk: string; parent: Entity; scope: Scope };
  readonly reach: 'own' | 'any';
}

/** Returns null when no safe filter can be built. The caller must then treat the record as not found. */
export function scopeFor(
  subject: Subject,
  entity: Entity,
  decision: Extract<Decision, { allowed: true }>,
  lookup: (key: string, backend: string) => Entity | undefined,
): Scope | null {
  const base = { userId: subject.userId, tenantId: subject.tenantId, token: subject.token, reach: decision.reach };

  if (entity.via) {
    const parent = lookup(entity.via.parent, entity.backend);
    const scope = parent && !parent.via ? scopeFor(subject, parent, decision, lookup) : null;
    return parent && scope ? ({ ...base, via: { fk: entity.via.fk, parent, scope } } as Scope) : null;
  }

  // 1. Tenant: always, for every role
  let tenant: Scope['tenant'];
  if (entity.tenantField) tenant = { field: entity.tenantField, value: subject.tenantId };
  else if (!entity.singleTenant || entity.singleTenant !== subject.tenantId) return null;

  // 2. Owner: whenever the permission says "own"
  if (decision.reach === 'any') return { ...base, tenant } as Scope;
  if (!entity.ownerField) return null;
  return { ...base, tenant, owner: { field: entity.ownerField, value: subject.userId } } as Scope;
}

const valueAt = (row: Row, path: string): unknown =>
  path.split('.').reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Row)[k] : undefined), row);

export const idText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  // Linked services sometimes return the owner as an object
  if (typeof value === 'object' && !('toHexString' in value)) {
    const inner = (value as Row)._id ?? (value as Row).id;
    return inner === undefined ? '' : String(inner);
  }
  return String(value);
};

/**
 * Object-level permission check (OLPC). Runs on the loaded record, separately from the WHERE clause,
 * so one mistake in an adapter is not enough to leak a record.
 */
export function recordInScope(row: Row, scope: Scope): boolean {
  if (scope.via) return true; // the parent is loaded and checked by the executor
  const same = (rule?: { field: string; value: string }) => {
    if (!rule) return true;
    const actual = idText(valueAt(row, rule.field));
    return actual !== '' && actual === rule.value;
  };
  return same(scope.tenant) && same(scope.owner);
}
