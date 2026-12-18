import type { Knex } from 'knex';
import type { Scope } from '../../rbac/scope';
import type { BackendAdapter, CrudOp, Entity, FieldType, ListQuery, RawEntity, RawField, Row } from '../types';
import { coerce, IMPOSSIBLE, plainRow } from '../values';

const ALL: CrudOp[] = ['list', 'get', 'create', 'update', 'delete'];

const sqlType = (raw: string): FieldType => {
  const t = raw.toLowerCase();
  if (/^tinyint\(1\)|^bool/.test(t)) return 'boolean';
  if (/uuid/.test(t)) return 'uuid';
  if (/int|serial/.test(t)) return 'integer';
  if (/numeric|decimal|real|double|float|money/.test(t)) return 'number';
  if (/json/.test(t)) return 'json';
  if (/date|time/.test(t)) return 'date';
  return /text|clob/.test(t) ? 'text' : 'string';
};
const quoted = (s: string) => [...s.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1]!.replace(/''/g, "'"));

/** Postgres, MySQL and SQLite. Every value is a bound parameter, every name is quoted and comes from the schema. */
export class KnexAdapter implements BackendAdapter {
  readonly kind: string;
  private readonly client: 'pg' | 'mysql' | 'sqlite';

  constructor(private readonly db: Knex) {
    const c = String(db.client.config.client);
    this.client = /pg|postgres|cockroach/.test(c) ? 'pg' : /mysql|maria/.test(c) ? 'mysql' : 'sqlite';
    this.kind = `sql:${this.client}`;
  }

  // ---------- introspection ----------
  async introspect(): Promise<RawEntity[]> {
    const tables = this.client === 'sqlite' ? await this.sqlite() : this.client === 'pg' ? await this.postgres() : await this.mysql();
    return [...tables].map(([source, fields]) => ({ source, fields, ops: ALL }));
  }

  private async sqlite() {
    const out = new Map<string, RawField[]>();
    const tables: { name: string; sql: string }[] = await this.db('sqlite_master').select('name', 'sql').where({ type: 'table' }).whereNot('name', 'like', 'sqlite_%').orderBy('name');
    for (const { name, sql } of tables) {
      const cols: Row[] = await this.db.raw('select * from pragma_table_info(?)', [name]);
      const fks: Row[] = await this.db.raw('select * from pragma_foreign_key_list(?)', [name]);
      const idx: Row[] = await this.db.raw('select ii.name as col from pragma_index_list(?) il, pragma_index_info(il.name) ii', [name]);
      const indexed = new Set(idx.map((i) => i.col));
      out.set(name, cols.map((c) => {
        const col = String(c.name);
        const fk = fks.find((f) => f.from === col);
        const check = new RegExp(`[\`"\\[]?${col.replace(/\W/g, '\\$&')}[\`"\\]]?\\s+in\\s*\\(([^)]*)\\)`, 'i').exec(sql ?? '');
        return {
          name: col, type: String(c.type).toLowerCase() === 'char(36)' ? 'uuid' : sqlType(String(c.type)), nullable: !c.notnull && !c.pk, primary: Number(c.pk) > 0,
          hasDefault: c.dflt_value !== null || Number(c.pk) > 0, indexed: indexed.has(col) || Number(c.pk) > 0,
          enumValues: check ? quoted(check[1]!) : undefined,
          references: fk ? { source: String(fk.table), field: String(fk.to ?? 'id') } : undefined,
        } satisfies RawField;
      }));
    }
    return out;
  }

  private async postgres() {
    const { rows: cols } = await this.db.raw(`
      select c.table_name, c.column_name, c.data_type, c.udt_name, c.is_nullable, c.column_default, c.is_identity
      from information_schema.columns c
      join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
      where c.table_schema = current_schema() order by c.table_name, c.ordinal_position`);
    const { rows: cons } = await this.db.raw(`
      select rel.relname as tbl, con.contype, pg_get_constraintdef(con.oid) as def, frel.relname as ftbl,
        array(select a.attname::text from unnest(con.conkey) k join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k) as cols,
        array(select a.attname::text from unnest(con.confkey) k join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k) as fcols
      from pg_constraint con join pg_class rel on rel.oid = con.conrelid left join pg_class frel on frel.oid = con.confrelid
      join pg_namespace n on n.oid = rel.relnamespace where n.nspname = current_schema()`);
    const { rows: enums } = await this.db.raw('select t.typname, e.enumlabel from pg_type t join pg_enum e on e.enumtypid = t.oid order by e.enumsortorder');
    const { rows: idx } = await this.db.raw(`
      select rel.relname as tbl, a.attname as col from pg_index i join pg_class rel on rel.oid = i.indrelid
      join pg_namespace n on n.oid = rel.relnamespace join pg_attribute a on a.attrelid = rel.oid and a.attnum = any(i.indkey) where n.nspname = current_schema()`);
    const indexed = new Set(idx.map((i: Row) => `${i.tbl}.${i.col}`));
    const out = new Map<string, RawField[]>();
    for (const c of cols as Record<string, string>[]) {
      const mine = (type: string) => cons.filter((k: Row) => k.tbl === c.table_name && k.contype === type && (k.cols as string[]).includes(c.column_name!));
      const fk = mine('f').find((k: Row) => (k.cols as string[]).length === 1);
      const check = mine('c').find((k: Row) => (k.cols as string[]).length === 1 && /= ANY|\bIN\b/i.test(String(k.def)));
      const labels = enums.filter((e: Row) => e.typname === c.udt_name).map((e: Row) => e.enumlabel as string);
      const array = c.data_type === 'ARRAY';
      const f: RawField = {
        name: c.column_name!, type: sqlType(array ? c.udt_name!.slice(1) : c.data_type!), nullable: c.is_nullable === 'YES', primary: mine('p').length > 0, array: array || undefined,
        hasDefault: c.column_default !== null || c.is_identity === 'YES', indexed: indexed.has(`${c.table_name}.${c.column_name}`),
        enumValues: labels.length ? labels : check ? quoted(String(check.def)) : undefined,
        references: fk ? { source: String(fk.ftbl), field: (fk.fcols as string[])[0]! } : undefined,
      };
      out.set(c.table_name!, [...(out.get(c.table_name!) ?? []), f]);
    }
    return out;
  }

  private async mysql() {
    const [cols] = await this.db.raw(`
      select c.table_name as tbl, c.column_name as col, c.column_type as type, c.is_nullable as nullable, c.column_key as k, c.column_default as dflt, c.extra as extra,
        u.referenced_table_name as rt, u.referenced_column_name as rc
      from information_schema.columns c
      join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
      left join information_schema.key_column_usage u on u.table_schema = c.table_schema and u.table_name = c.table_name and u.column_name = c.column_name and u.referenced_table_name is not null
      where c.table_schema = database() order by c.table_name, c.ordinal_position`);
    const out = new Map<string, RawField[]>();
    for (const c of cols as Record<string, string | null>[]) {
      const f: RawField = {
        name: c.col!, type: c.type === 'char(36)' ? 'uuid' : sqlType(c.type!), nullable: c.nullable === 'YES', primary: c.k === 'PRI', hasDefault: c.dflt !== null || /auto_increment/.test(c.extra ?? ''),
        indexed: Boolean(c.k), enumValues: c.type!.startsWith('enum(') ? quoted(c.type!) : undefined, references: c.rt ? { source: c.rt, field: c.rc! } : undefined,
      };
      const list = out.get(c.tbl!) ?? [];
      if (!list.some((x) => x.name === f.name)) list.push(f);
      out.set(c.tbl!, list);
    }
    return out;
  }

  // ---------- data ----------
  private where(qb: Knex.QueryBuilder, e: Entity, field: string, value: unknown, op = '=') {
    const f = e.fields.find((x) => x.name === field);
    const v = f ? coerce(f, value) : IMPOSSIBLE;
    if (v === IMPOSSIBLE) qb.whereRaw('1 = 0');
    else qb.where(`${e.source}.${field}`, op, v as Knex.Value);
  }

  /** WHERE owner_id = :sessionUserId AND tenant_id = :sessionTenantId */
  private scoped(qb: Knex.QueryBuilder, e: Entity, scope: Scope): Knex.QueryBuilder {
    if (scope.via) {
      const { fk, parent, scope: up } = scope.via;
      const inner = this.scoped(this.db(parent.source).select(`${parent.source}.${parent.pk.name}`), parent, up);
      return qb.whereIn(`${e.source}.${fk}`, inner);
    }
    if (scope.tenant) this.where(qb, e, scope.tenant.field, scope.tenant.value);
    if (scope.owner) this.where(qb, e, scope.owner.field, scope.owner.value);
    return qb;
  }

  async list(e: Entity, q: ListQuery, scope: Scope): Promise<Row[]> {
    const qb = this.scoped(this.db(e.source).select(`${e.source}.*`), e, scope);
    for (const [field, value] of Object.entries(q.equals)) this.where(qb, e, field, value);
    for (const r of q.ranges) {
      if (r.min !== undefined) this.where(qb, e, r.field, r.min, '>=');
      if (r.max !== undefined) this.where(qb, e, r.field, r.max, '<=');
    }
    for (const word of q.search?.words ?? []) {
      const like = `%${word.toLowerCase().replace(/[!%_]/g, '!$&')}%`;
      qb.where((any) => { for (const f of q.search!.fields) any.orWhereRaw("lower(??) like ? escape '!'", [`${e.source}.${f}`, like]); });
    }
    if (q.sort) qb.orderBy(`${e.source}.${q.sort.field}`, q.sort.dir);
    return (await qb.orderBy(`${e.source}.${e.pk.name}`).limit(q.limit)).map(plainRow);
  }

  async get(e: Entity, id: unknown, scope: Scope): Promise<Row | null> {
    const qb = this.scoped(this.db(e.source).select(`${e.source}.*`), e, scope);
    this.where(qb, e, e.pk.name, id);
    const row = await qb.first();
    return row ? plainRow(row) : null;
  }

  private values = (e: Entity, data: Row): Row =>
    Object.fromEntries(Object.entries(data).map(([k, v]) => [k, e.fields.find((f) => f.name === k)?.type === 'json' && v !== null ? JSON.stringify(v) : v]));

  async create(e: Entity, data: Row, scope: Scope): Promise<Row> {
    const pk = e.pk.name;
    if (this.client === 'mysql') {
      const [id] = await this.db(e.source).insert(this.values(e, data));
      return (await this.get(e, data[pk] ?? id, scope))!;
    }
    const [row] = await this.db(e.source).insert(this.values(e, data)).returning('*');
    return plainRow(row);
  }

  async update(e: Entity, id: unknown, data: Row, scope: Scope): Promise<Row | null> {
    const qb = this.scoped(this.db(e.source), e, scope);
    this.where(qb, e, e.pk.name, id);
    await qb.update(this.values(e, data));
    return this.get(e, id, scope);
  }

  async remove(e: Entity, id: unknown, scope: Scope): Promise<boolean> {
    const qb = this.scoped(this.db(e.source), e, scope);
    this.where(qb, e, e.pk.name, id);
    return (await qb.delete()) > 0;
  }

  close = () => this.db.destroy();
}
