import type { Scope } from '../../rbac/scope';
import type { BackendAdapter, CrudOp, Entity, FieldType, ListQuery, RawAction, RawEntity, RawField, Row } from '../types';
import { plainRow } from '../values';

interface JsonSchema { $ref?: string; type?: string; format?: string; enum?: string[]; items?: JsonSchema; properties?: Record<string, JsonSchema>; required?: string[]; readOnly?: boolean; allOf?: JsonSchema[] }
interface Operation { summary?: string; requestBody?: { content?: Record<string, { schema?: JsonSchema }> }; responses?: Record<string, { content?: Record<string, { schema?: JsonSchema }> }> }
export interface OpenApi { servers?: { url: string }[]; paths: Record<string, Record<string, Operation>>; components?: { schemas?: Record<string, JsonSchema> } }

export interface RestOptions {
  baseUrl: string;
  /** Where the OpenAPI 3 document lives, or the document itself */
  spec: string | OpenApi;
  /** The property that holds the result, for APIs that answer { data: ... } */
  unwrap?: string;
  timeoutMs?: number;
}
interface Route { list?: string; get?: string; create?: string; update?: [string, string]; delete?: string; actions: Record<string, [string, string]> }

/**
 * Any HTTP API with an OpenAPI 3 document. An API has no WHERE clause, so two things protect it:
 * the caller's own token is passed on, and each record is loaded and checked before it is returned or changed.
 */
export class RestAdapter implements BackendAdapter {
  readonly kind = 'rest:openapi';
  private routes = new Map<string, Route>();
  constructor(private readonly o: RestOptions) {}

  private async http(method: string, url: string, scope?: Scope, body?: unknown): Promise<{ status: number; json: unknown }> {
    const res = await fetch(new URL(url, this.o.baseUrl), {
      method, redirect: 'error', signal: AbortSignal.timeout(this.o.timeoutMs ?? 10000),
      headers: { accept: 'application/json', ...(body !== undefined && { 'content-type': 'application/json' }), ...(scope?.token && { authorization: `Bearer ${scope.token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  }

  async introspect(): Promise<RawEntity[]> {
    let doc = this.o.spec as OpenApi;
    if (typeof this.o.spec === 'string') {
      const { status, json } = await this.http('GET', this.o.spec);
      if (status !== 200) throw new Error(`OpenAPI document answered ${status}`);
      doc = json as OpenApi;
    }
    if (!doc?.paths) throw new Error('That is not an OpenAPI document');
    const prefix = new URL(doc.servers?.[0]?.url ?? '/', this.o.baseUrl).pathname.replace(/\/$/, '');
    const ref = (s?: JsonSchema): JsonSchema | undefined => {
      if (!s) return undefined;
      if (s.$ref) return ref(doc.components?.schemas?.[s.$ref.split('/').pop()!]);
      return s.allOf ? { type: 'object', properties: Object.assign({}, ...s.allOf.map((x) => ref(x)?.properties)) } : s;
    };
    const ok = (op?: Operation) => ref(Object.entries(op?.responses ?? {}).find(([c]) => c.startsWith('2'))?.[1].content?.['application/json']?.schema);
    const inner = (s?: JsonSchema) => (this.o.unwrap && s?.properties?.[this.o.unwrap] ? ref(s.properties[this.o.unwrap]) : s);

    const routes = new Map<string, Route>();
    const shapes = new Map<string, JsonSchema>();
    const notes = new Map<string, RawAction[]>();
    for (const [path, methods] of Object.entries(doc.paths)) {
      const m = /^((?:\/[\w-]+)*)\/([\w-]+)(?:\/\{[^}]+\}(?:\/([\w-]+))?)?$/.exec(path);
      if (!m) continue;
      const source = m[2]!, hasId = path.includes('{'), action = m[3];
      const route = routes.get(source) ?? { actions: {} };
      const full = prefix + path;
      for (const [method, op] of Object.entries(methods)) {
        const M = method.toUpperCase();
        if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(M)) continue; // "parameters" and "summary" sit next to the methods
        if (action && M !== 'GET') {
          route.actions[action] = [M, full];
          notes.set(source, [...(notes.get(source) ?? []), { name: action.replace(/-/g, '_'), description: op.summary }]);
        } else if (!action && M === 'GET') {
          const shape = inner(ok(op));
          if (hasId) { route.get = full; if (shape) shapes.set(source, shape); } else { route.list = full; if (shape?.items && !shapes.has(source)) shapes.set(source, ref(shape.items)!); }
        } else if (!action && M === 'POST' && !hasId) route.create = full;
        else if (!action && (M === 'PATCH' || (M === 'PUT' && !route.update)) && hasId) route.update = [M, full];
        else if (!action && M === 'DELETE' && hasId) route.delete = full;
      }
      routes.set(source, route);
    }
    this.routes = routes;

    const type = (s: JsonSchema): FieldType => {
      if (s.format === 'uuid') return 'uuid';
      if (s.format === 'objectid') return 'objectId';
      if (s.format?.startsWith('date')) return 'date';
      return ({ integer: 'integer', number: 'number', boolean: 'boolean', string: 'string' } as Record<string, FieldType>)[s.type ?? ''] ?? 'json';
    };
    return [...shapes].map(([source, shape]) => {
      const r = routes.get(source)!;
      const ops: CrudOp[] = [];
      if (r.list) ops.push('list');
      if (r.get) ops.push('get');
      // Changing a record needs a way to load it first, for the ownership check
      if (r.create) ops.push('create');
      if (r.get && r.update) ops.push('update');
      if (r.get && r.delete) ops.push('delete');
      const fields = Object.entries(shape.properties ?? {}).map(([name, s0]): RawField => {
        const s = ref(s0)!;
        const item = s.type === 'array' ? ref(s.items) ?? {} : s;
        return { name, type: type(item), array: s.type === 'array' || undefined, enumValues: item.enum, primary: name === 'id' || name === '_id', nullable: !shape.required?.includes(name), hasDefault: s.readOnly };
      });
      return { source, fields, ops, actions: r.get ? notes.get(source) : [] };
    });
  }

  private route = (e: Entity) => this.routes.get(e.source)!;
  private fill = (path: string, id: unknown) => path.replace(/\{[^}]+\}/, encodeURIComponent(String(id)));
  private body(json: unknown): unknown {
    const u = this.o.unwrap;
    return u && json && typeof json === 'object' && u in json ? (json as Row)[u] : json;
  }
  private check({ status, json }: { status: number; json: unknown }): Row | null {
    if ([401, 403, 404].includes(status)) return null; // all look the same to the caller
    if (status >= 400) {
      const message = (json as { message?: unknown } | null)?.message;
      throw new BackendRefused(status, typeof message === 'string' ? message.slice(0, 200) : 'The service refused this');
    }
    const row = this.body(json);
    return row && typeof row === 'object' ? plainRow(row) : {};
  }

  async list(e: Entity, q: ListQuery, scope: Scope): Promise<Row[]> {
    const url = new URL(this.route(e).list!, this.o.baseUrl);
    for (const [k, v] of Object.entries(q.equals)) url.searchParams.set(k, String(v));
    url.searchParams.set('limit', String(q.limit));
    const rows = this.check(await this.http('GET', url.pathname + url.search, scope));
    return Array.isArray(rows) ? (rows as Row[]).slice(0, 200) : [];
  }
  async get(e: Entity, id: unknown, scope: Scope) {
    return this.check(await this.http('GET', this.fill(this.route(e).get!, id), scope));
  }
  async create(e: Entity, data: Row, scope: Scope) {
    return this.check(await this.http('POST', this.route(e).create!, scope, data)) ?? {};
  }
  async update(e: Entity, id: unknown, data: Row, scope: Scope) {
    const [method, path] = this.route(e).update!;
    return this.check(await this.http(method, this.fill(path, id), scope, data));
  }
  async remove(e: Entity, id: unknown, scope: Scope) {
    return this.check(await this.http('DELETE', this.fill(this.route(e).delete!, id), scope)) !== null;
  }
  async act(e: Entity, action: string, id: unknown, scope: Scope) {
    const [method, path] = this.route(e).actions[action] ?? this.route(e).actions[action.replace(/_/g, '-')]!;
    return this.check(await this.http(method, this.fill(path, id), scope, {}));
  }
  async close() { /* nothing is kept open */ }
}

/** The linked service said no for a business reason, such as "already shipped". Safe to show to the owner. */
export class BackendRefused extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
