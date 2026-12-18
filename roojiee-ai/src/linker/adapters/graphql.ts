import type { Scope } from '../../rbac/scope';
import type { BackendAdapter, CrudOp, Entity, FieldType, ListQuery, RawEntity, RawField, Row } from '../types';
import { plainRow } from '../values';

interface TypeRef { kind: string; name: string | null; ofType?: TypeRef | null }
interface GqlField { name: string; args: { name: string; type: TypeRef }[]; type: TypeRef }
interface GqlType { kind: string; name: string; fields?: GqlField[] | null; enumValues?: { name: string }[] | null }
const REF = 'kind name ofType { kind name ofType { kind name ofType { kind name } } }';
const QUERY = `{ __schema { queryType { name } mutationType { name } types { kind name enumValues { name } fields { name args { name type { ${REF} } } type { ${REF} } } } } }`;
const SCALAR: Record<string, FieldType> = { ID: 'string', String: 'string', Int: 'integer', Float: 'number', Boolean: 'boolean', DateTime: 'date', Date: 'date', UUID: 'uuid' };
const unwrap = (t: TypeRef): { name: string; list: boolean; required: boolean } => {
  let list = false, at: TypeRef = t;
  while (at.ofType) { if (at.kind === 'LIST') list = true; at = at.ofType; }
  return { name: at.name ?? '', list, required: t.kind === 'NON_NULL' };
};
const print = (t: TypeRef): string => (t.kind === 'NON_NULL' ? `${print(t.ofType!)}!` : t.kind === 'LIST' ? `[${print(t.ofType!)}]` : t.name!);
interface Route { list?: GqlField; get?: GqlField; create?: GqlField; update?: GqlField; delete?: GqlField; select: string }

/**
 * Any GraphQL service, found through its introspection query:
 *   order(id) and orders(...) to read, createOrder(input), updateOrder(id, input) and deleteOrder(id) to write.
 * Protected like the REST link: the caller's token is passed on and every loaded record is checked.
 */
export class GraphqlAdapter implements BackendAdapter {
  readonly kind = 'graphql';
  private routes = new Map<string, Route>();
  constructor(private readonly url: string) {}

  private async run(query: string, variables: Row, scope?: Scope): Promise<Row> {
    const res = await fetch(this.url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json', ...(scope?.token && { authorization: `Bearer ${scope.token}` }) }, body: JSON.stringify({ query, variables }),
    });
    const json = (await res.json()) as { data?: Row; errors?: { message: string }[] };
    if (!json.data) throw new Error(json.errors?.[0]?.message ?? `GraphQL answered ${res.status}`);
    return json.data;
  }

  async introspect(): Promise<RawEntity[]> {
    const { types, queryType, mutationType } = (await this.run(QUERY, {})).__schema as { types: GqlType[]; queryType: { name: string }; mutationType?: { name: string } };
    const typeOf = new Map(types.map((t) => [t.name, t]));
    const queries = typeOf.get(queryType.name)?.fields ?? [];
    const changes = typeOf.get(mutationType?.name ?? '')?.fields ?? [];
    const routes = new Map<string, Route>();
    const out: RawEntity[] = [];
    for (const t of types.filter((x) => x.kind === 'OBJECT' && !x.name.startsWith('__') && ![queryType.name, mutationType?.name].includes(x.name))) {
      const returns = (f: GqlField) => unwrap(f.type).name === t.name;
      const hasId = (f?: GqlField) => f?.args.some((a) => a.name === 'id');
      const route: Route = {
        list: queries.find((f) => returns(f) && unwrap(f.type).list), get: queries.find((f) => returns(f) && !unwrap(f.type).list && hasId(f)), select: '',
        create: changes.find((f) => f.name === `create${t.name}`), update: changes.find((f) => f.name === `update${t.name}` && hasId(f)), delete: changes.find((f) => f.name === `delete${t.name}` && hasId(f)),
      };
      if (!route.list && !route.get) continue;
      const pick: string[] = [];
      const fields = (t.fields ?? []).filter((f) => !f.args.length).flatMap((f): RawField[] => {
        const u = unwrap(f.type), target = typeOf.get(u.name);
        const base = { name: f.name, nullable: !u.required, array: u.list || undefined, primary: f.name === 'id' };
        if (target?.kind === 'OBJECT') {
          if (u.list || !target.fields?.some((x) => x.name === 'id')) return [];
          pick.push(`${f.name} { id }`);
          return [{ ...base, type: 'string', references: { source: target.name, field: 'id' } }];
        }
        pick.push(f.name);
        return [{ ...base, type: SCALAR[u.name] ?? 'string', enumValues: target?.enumValues?.map((v) => v.name), hasDefault: f.name === 'id' }];
      });
      route.select = `{ ${pick.join(' ')} }`;
      routes.set(t.name, route);
      const ops = (['list', 'get', 'create', 'update', 'delete'] as CrudOp[]).filter((o) => route[o] && (route.get || o === 'list' || o === 'create'));
      out.push({ source: t.name, fields, ops });
    }
    this.routes = routes;
    return out;
  }

  private async call(kind: 'query' | 'mutation', f: GqlField, values: Row, select: string, scope: Scope): Promise<unknown> {
    const args = f.args.filter((a) => values[a.name] !== undefined);
    const head = args.length ? `(${args.map((a) => `$${a.name}: ${print(a.type)}`).join(', ')})` : '';
    const use = args.length ? `(${args.map((a) => `${a.name}: $${a.name}`).join(', ')})` : '';
    const data = await this.run(`${kind} ${head} { ${f.name}${use} ${select} }`, Object.fromEntries(args.map((a) => [a.name, values[a.name]])), scope);
    return data[f.name];
  }
  private route = (e: Entity) => this.routes.get(e.source)!;
  private input = (f: GqlField, data: Row) => (f.args.some((a) => a.name === 'input') ? { input: data } : data);
  private row = (v: unknown) => (v && typeof v === 'object' ? plainRow(v) : null);

  async list(e: Entity, q: ListQuery, scope: Scope) {
    const r = this.route(e);
    const rows = await this.call('query', r.list!, { ...q.equals, limit: q.limit, first: q.limit }, r.select, scope);
    return Array.isArray(rows) ? rows.slice(0, 200).map(plainRow) : [];
  }
  async get(e: Entity, id: unknown, scope: Scope) {
    const r = this.route(e);
    return this.row(await this.call('query', r.get!, { id }, r.select, scope));
  }
  async create(e: Entity, data: Row, scope: Scope) {
    const r = this.route(e);
    return this.row(await this.call('mutation', r.create!, this.input(r.create!, data), r.select, scope)) ?? {};
  }
  async update(e: Entity, id: unknown, data: Row, scope: Scope) {
    const r = this.route(e);
    return this.row(await this.call('mutation', r.update!, { id, ...this.input(r.update!, data) }, r.select, scope));
  }
  async remove(e: Entity, id: unknown, scope: Scope) {
    const f = this.route(e).delete!;
    return Boolean(await this.call('mutation', f, { id }, unwrap(f.type).name === e.source ? '{ id }' : '', scope));
  }
  async close() { /* nothing is kept open */ }
}
