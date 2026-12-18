import { createHash } from 'node:crypto';
import type { Entity, RawEntity, RawField } from './types';

/** Optional corrections for what cannot be read from a schema. Unlisted entities get the safe defaults. */
export interface EntityPolicy {
  /** Readable by everyone who has the permission, such as a product catalogue */
  public?: boolean;
  owner?: string;
  tenant?: string;
  via?: { fk: string; parent: string };
  hide?: string[];
  /** When set, only these fields (dotted paths allowed) ever leave the server */
  expose?: string[];
  /** Fields each role may write. Roles with reach "own" can write nothing unless it is listed here */
  writable?: Partial<Record<string, string[]>>;
  notes?: string;
  /** Leave the entity out completely */
  skip?: boolean;
  /** Limit the operations and actions that become tools */
  only?: string[];
  name?: string;
}
export interface BackendPolicy {
  /** Every record in this backend belongs to this one tenant */
  singleTenant?: string;
  readOnly?: boolean;
  entities?: Record<string, EntityPolicy>;
  /** Tables that link code must never see */
  ignore?: RegExp;
}
export interface Skipped {
  backend: string;
  source: string;
  reason: string;
}

const OWNER_NAMES = ['owner_id', 'ownerid', 'user_id', 'userid', 'customer_id', 'customerid', 'account_id', 'owner', 'user', 'customer', 'created_by'];
const TENANT_NAMES = ['tenant_id', 'tenantid', 'org_id', 'orgid', 'organization_id', 'organizationid', 'workspace_id', 'workspaceid'];
/** Never shown, whatever the policy says */
const SECRET = /pass(word|wd)?|secret|token|hash|salt|api_?key|private|(^|_)otp($|_)|pin_?code|cvv|card_?number|iban|ssn|cnic|session|intent/i;
const IDENTITY = /^(users?|accounts?|members?|customers?)$/i;
const INTERNAL = /^(knex_|_prisma|sequelizemeta|sqlite_|pg_|audit_log|\w*_?migrations(_lock)?$|conversations$|pending_actions$)/i;

const snake = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase().replace(/^_+|_+$/g, '');
export const singular = (word: string) =>
  word.replace(/ies$/, 'y').replace(/(ss|sh|ch|x|z)es$/, '$1').replace(/([^su])s$/, '$1');
export const plural = (word: string) =>
  /[^aeiou]y$/.test(word) ? word.replace(/y$/, 'ies') : /(s|sh|ch|x|z)$/.test(word) ? `${word}es` : `${word}s`;

const byName = (fields: RawField[], names: string[]) => {
  for (const n of names) {
    const hit = fields.find((f) => f.name.toLowerCase() === n && !f.array && f.type !== 'json');
    if (hit) return hit.name;
  }
  return undefined;
};

export class EntityRegistry {
  private constructor(
    private readonly map: Map<string, Entity>,
    readonly skipped: Skipped[],
    readonly fingerprint: string,
  ) {}

  static empty() {
    return new EntityRegistry(new Map(), [], '');
  }

  static build(backends: { name: string; raw: RawEntity[]; policy: BackendPolicy }[]): EntityRegistry {
    const map = new Map<string, Entity>();
    const skipped: Skipped[] = [];

    for (const { name: backend, raw, policy } of backends) {
      const nameOf = (source: string) => policy.entities?.[source]?.name ?? singular(snake(source));
      const identity = raw.find((r) => IDENTITY.test(r.source));
      const candidates: Entity[] = [];

      for (const r of raw) {
        const p = policy.entities?.[r.source] ?? {};
        const skip = (reason: string) => skipped.push({ backend, source: r.source, reason });
        if (INTERNAL.test(r.source) || policy.ignore?.test(r.source)) continue;
        if (p.skip) { skip('left out by policy'); continue; }
        const keys = r.fields.filter((f) => f.primary);
        const pk = keys[0];
        if (!pk || keys.length > 1) { skip(keys.length ? 'has a compound primary key' : 'has no primary key'); continue; }

        const isIdentity = r === identity;
        const toUsers = identity ? r.fields.filter((f) => f.references?.source === identity.source) : [];
        const ownerField = p.owner ?? (isIdentity ? pk.name : byName(r.fields, OWNER_NAMES) ?? (toUsers.length === 1 ? toUsers[0]!.name : undefined));
        const tenantField = p.tenant ?? byName(r.fields, TENANT_NAMES);

        // A policy that names a column the database no longer has must fail closed
        const wanted = [p.owner, p.tenant, p.via?.fk].filter(Boolean).map((f) => f!.split('.')[0]);
        const gone = wanted.find((f) => !r.fields.some((x) => x.name === f));
        if (gone) { skip(`policy needs the field "${gone}", which is missing`); continue; }

        const hidden = new Set([...r.fields.filter((f) => SECRET.test(f.name)).map((f) => f.name), ...(p.hide ?? [])]);
        const allow = (x: string) => !p.only || p.only.includes(x);
        candidates.push({
          key: nameOf(r.source), backend, source: r.source, fields: r.fields, pk,
          ops: r.ops.filter((o) => allow(o) && (!policy.readOnly || o === 'list' || o === 'get')),
          actions: (r.actions ?? []).filter((x) => allow(x.name)),
          visibility: p.public ? 'public' : ownerField || p.via ? 'owned' : 'tenant',
          ownerField, tenantField, singleTenant: tenantField ? undefined : policy.singleTenant, via: p.via,
          hidden, expose: p.expose, writable: (p.writable ?? {}) as Record<string, string[]>, notes: p.notes,
          relations: r.fields.filter((f) => f.references).map((f) => ({ field: f.name, entity: nameOf(f.references!.source) })),
        });
      }

      // Child tables such as order_items inherit ownership from the one owned table they point to
      for (const e of candidates) {
        if (!e.via && e.visibility !== 'public' && !e.ownerField) {
          const parents = e.relations.filter((rel) => candidates.some((c) => c.key === rel.entity && c.visibility === 'owned' && !c.via && !IDENTITY.test(c.source)));
          if (parents.length === 1) {
            e.via = { fk: parents[0]!.field, parent: parents[0]!.entity };
            e.visibility = 'owned';
          }
        }
        if (!e.via && !e.tenantField && !e.singleTenant) {
          skipped.push({ backend, source: e.source, reason: 'has no tenant column, so access to it cannot be limited' });
          continue;
        }
        if (!e.ops.length && !e.actions.length) continue;
        map.set(`${backend}:${e.key}`, e);
      }
    }

    const shape = [...map.values()].map(({ hidden, ...e }) => ({ ...e, hidden: [...hidden].sort() })).sort((a, b) => `${a.backend}${a.key}`.localeCompare(`${b.backend}${b.key}`));
    return new EntityRegistry(map, skipped, createHash('sha256').update(JSON.stringify(shape)).digest('hex').slice(0, 16));
  }

  all(): Entity[] {
    return [...this.map.values()];
  }
  find = (key: string, backend: string): Entity | undefined => this.map.get(`${backend}:${key}`);

  /** Human-readable difference from another registry, for the drift log */
  diff(before: EntityRegistry): string[] {
    const out: string[] = [];
    for (const [k, e] of this.map) {
      const old = before.map.get(k);
      if (!old) { out.push(`+ ${k}`); continue; }
      const names = (x: Entity) => new Set(x.fields.map((f) => `${f.name}:${f.type}`));
      const now = names(e), was = names(old);
      for (const f of now) if (!was.has(f)) out.push(`+ ${k}.${f}`);
      for (const f of was) if (!now.has(f)) out.push(`- ${k}.${f}`);
    }
    for (const k of before.map.keys()) if (!this.map.has(k)) out.push(`- ${k}`);
    return out;
  }
}
