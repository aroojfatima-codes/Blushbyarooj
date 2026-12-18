import type { Scope } from '../rbac/scope';

export type FieldType = 'string' | 'text' | 'integer' | 'number' | 'boolean' | 'date' | 'uuid' | 'objectId' | 'json';
export type CrudOp = 'list' | 'get' | 'create' | 'update' | 'delete';
export type Row = Record<string, unknown>;

/** What an adapter reports. Nothing here is trusted or exposed until the registry has applied the policies. */
export interface RawField {
  name: string;
  type: FieldType;
  nullable: boolean;
  primary?: boolean;
  array?: boolean;
  enumValues?: string[];
  hasDefault?: boolean;
  indexed?: boolean;
  references?: { source: string; field: string };
}
export interface RawAction {
  name: string;
  description?: string;
}
export interface RawEntity {
  /** Table, collection, path or type name in the backend */
  source: string;
  fields: RawField[];
  ops: CrudOp[];
  actions?: RawAction[];
}

export interface Entity {
  key: string;
  backend: string;
  source: string;
  fields: RawField[];
  pk: RawField;
  ops: CrudOp[];
  actions: RawAction[];
  /** public: anyone with the permission may read it. owned: each record belongs to a user. tenant: shared inside a tenant */
  visibility: 'public' | 'owned' | 'tenant';
  ownerField?: string;
  tenantField?: string;
  /** Set when the whole backend belongs to one tenant, so records carry no tenant column */
  singleTenant?: string;
  /** For child tables such as order_items: ownership is decided by the parent record */
  via?: { fk: string; parent: string };
  hidden: Set<string>;
  expose?: string[];
  writable: Record<string, string[]>;
  notes?: string;
  relations: { field: string; entity: string }[];
}

export interface ListQuery {
  equals: Row;
  ranges: { field: string; min?: number | string; max?: number | string }[];
  search?: { words: string[]; fields: string[] };
  sort?: { field: string; dir: 'asc' | 'desc' };
  limit: number;
}

/**
 * Every data method requires a Scope. Only rbac/scope.ts can create one, and only from a verified
 * session, so a query without WHERE owner AND tenant does not compile.
 */
export interface BackendAdapter {
  readonly kind: string;
  introspect(): Promise<RawEntity[]>;
  list(entity: Entity, query: ListQuery, scope: Scope): Promise<Row[]>;
  get(entity: Entity, id: unknown, scope: Scope): Promise<Row | null>;
  create(entity: Entity, data: Row, scope: Scope): Promise<Row>;
  update(entity: Entity, id: unknown, data: Row, scope: Scope): Promise<Row | null>;
  remove(entity: Entity, id: unknown, scope: Scope): Promise<boolean>;
  act?(entity: Entity, action: string, id: unknown, scope: Scope): Promise<Row | null>;
  close(): Promise<void>;
}
