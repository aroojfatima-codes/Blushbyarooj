import type { Scope } from '../../rbac/scope';
import type { BackendAdapter, CrudOp, Entity, FieldType, ListQuery, RawEntity, Row } from '../types';
import { coerce, IMPOSSIBLE, plainRow } from '../values';

const ALL: CrudOp[] = ['list', 'get', 'create', 'update', 'delete'];
type Where = Record<string | symbol, unknown>;
interface Dialect { gte: string | symbol; lte: string | symbol; and: string | symbol; or: string | symbol; in: string | symbol; contains(word: string): unknown }

/** Builds the same scoped filter for any ORM that takes a "where" object. Null means nothing can match. */
abstract class OrmAdapter implements BackendAdapter {
  abstract readonly kind: string;
  protected abstract readonly d: Dialect;
  abstract introspect(): Promise<RawEntity[]>;
  protected abstract find(source: string, where: Where, o: { limit: number; sort?: ListQuery['sort'] }): Promise<unknown[]>;
  protected abstract insert(source: string, data: Row): Promise<unknown>;
  protected abstract change(source: string, where: Where, data: Row): Promise<number>;
  protected abstract destroy(source: string, where: Where): Promise<number>;
  abstract close(): Promise<void>;

  private rule(e: Entity, field: string, value: unknown): Where | null {
    const f = e.fields.find((x) => x.name === field);
    const v = f ? coerce(f, value) : IMPOSSIBLE;
    return v === IMPOSSIBLE ? null : { [field]: v };
  }
  private async scoped(e: Entity, scope: Scope): Promise<Where[] | null> {
    if (scope.via) {
      const up = await this.scoped(scope.via.parent, scope.via.scope);
      if (!up) return null;
      const pk = scope.via.parent.pk.name;
      const parents = (await this.find(scope.via.parent.source, { [this.d.and]: up }, { limit: 1000 })).map(plainRow);
      return [{ [scope.via.fk]: { [this.d.in]: parents.map((p) => p[pk]) } }];
    }
    const rules = [scope.tenant, scope.owner].filter((r) => r !== undefined).map((r) => this.rule(e, r.field, r.value));
    return rules.includes(null) ? null : (rules as Where[]);
  }
  private async one(e: Entity, id: unknown, scope: Scope): Promise<Where | null> {
    const rules = await this.scoped(e, scope), key = this.rule(e, e.pk.name, id);
    return rules && key ? { [this.d.and]: [key, ...rules] } : null;
  }

  async list(e: Entity, q: ListQuery, scope: Scope): Promise<Row[]> {
    const parts = await this.scoped(e, scope);
    if (!parts) return [];
    for (const [k, v] of Object.entries(q.equals)) {
      const r = this.rule(e, k, v);
      if (!r) return [];
      parts.push(r);
    }
    for (const r of q.ranges) parts.push({ [r.field]: { ...(r.min !== undefined && { [this.d.gte]: r.min }), ...(r.max !== undefined && { [this.d.lte]: r.max }) } });
    for (const w of q.search?.words ?? []) parts.push({ [this.d.or]: q.search!.fields.map((f) => ({ [f]: this.d.contains(w) })) });
    return (await this.find(e.source, { [this.d.and]: parts }, { limit: q.limit, sort: q.sort })).map(plainRow);
  }
  async get(e: Entity, id: unknown, scope: Scope): Promise<Row | null> {
    const where = await this.one(e, id, scope);
    const [row] = where ? await this.find(e.source, where, { limit: 1 }) : [];
    return row ? plainRow(row) : null;
  }
  async create(e: Entity, data: Row, _scope: Scope) { return plainRow(await this.insert(e.source, data)); }
  async update(e: Entity, id: unknown, data: Row, scope: Scope) {
    const where = await this.one(e, id, scope);
    if (!where) return null;
    await this.change(e.source, where, data);
    return this.get(e, id, scope);
  }
  async remove(e: Entity, id: unknown, scope: Scope) {
    const where = await this.one(e, id, scope);
    return Boolean(where && (await this.destroy(e.source, where)));
  }
}

// ---------- Prisma ----------
interface PrismaField { name: string; kind: string; type: string; isRequired?: boolean; isList?: boolean; isId?: boolean; hasDefaultValue?: boolean; relationFromFields?: string[]; relationToFields?: string[] }
interface PrismaDelegate {
  findMany(a: object): Promise<unknown[]>; create(a: object): Promise<unknown>;
  updateMany(a: object): Promise<{ count: number }>; deleteMany(a: object): Promise<{ count: number }>;
}
export interface PrismaLike { _runtimeDataModel: { models: Record<string, { fields: PrismaField[] }>; enums: Record<string, { values: { name: string }[] }> }; $disconnect(): Promise<void> }
const PRISMA: Record<string, FieldType> = { String: 'string', Int: 'integer', BigInt: 'integer', Float: 'number', Decimal: 'number', Boolean: 'boolean', DateTime: 'date', Json: 'json' };

/** Pass your app's own PrismaClient: new PrismaAdapter(prisma) */
export class PrismaAdapter extends OrmAdapter {
  readonly kind = 'prisma';
  protected readonly d: Dialect;
  constructor(private readonly client: PrismaLike, o: { insensitive?: boolean } = {}) {
    super();
    // Only Postgres and MongoDB know the "insensitive" mode
    this.d = { gte: 'gte', lte: 'lte', and: 'AND', or: 'OR', in: 'in', contains: (w) => ({ contains: w, ...(o.insensitive && { mode: 'insensitive' }) }) };
  }
  async introspect(): Promise<RawEntity[]> {
    const { models, enums } = this.client._runtimeDataModel;
    return Object.entries(models).map(([source, { fields }]) => ({
      source, ops: ALL,
      fields: fields.filter((f) => f.kind !== 'object' && f.kind !== 'unsupported').map((f) => {
        const rel = fields.find((r) => r.relationFromFields?.includes(f.name));
        return {
          name: f.name, type: PRISMA[f.type] ?? 'string', nullable: !f.isRequired, primary: f.isId, array: f.isList || undefined, hasDefault: f.hasDefaultValue,
          enumValues: f.kind === 'enum' ? enums[f.type]?.values.map((v) => v.name) : undefined, references: rel ? { source: rel.type, field: rel.relationToFields?.[0] ?? 'id' } : undefined,
        };
      }),
    }));
  }
  private model = (s: string) => (this.client as unknown as Record<string, PrismaDelegate>)[s[0]!.toLowerCase() + s.slice(1)]!;
  protected find(s: string, where: Where, o: { limit: number; sort?: ListQuery['sort'] }) {
    return this.model(s).findMany({ where, take: o.limit, ...(o.sort && { orderBy: { [o.sort.field]: o.sort.dir } }) });
  }
  protected insert(s: string, data: Row) { return this.model(s).create({ data }); }
  protected async change(s: string, where: Where, data: Row) { return (await this.model(s).updateMany({ where, data })).count; }
  protected async destroy(s: string, where: Where) { return (await this.model(s).deleteMany({ where })).count; }
  close() { return this.client.$disconnect(); }
}

// ---------- Sequelize ----------
interface SequelizeModel {
  getAttributes(): Record<string, { type: { key?: string; toString(): string; values?: string[] }; allowNull?: boolean; primaryKey?: boolean; defaultValue?: unknown; autoIncrement?: boolean; references?: { model: string | { tableName: string }; key?: string } | string }>;
  getTableName(): string | { tableName: string };
  findAll(o: object): Promise<{ get(o: object): unknown }[]>; create(d: object): Promise<{ get(o: object): unknown }>;
  update(d: object, o: object): Promise<[number, ...unknown[]]>; destroy(o: object): Promise<number>;
}
export interface SequelizeLike { models: Record<string, unknown>; authenticate(): Promise<void>; close(): Promise<void>; getDialect(): string }
const op = (n: string) => Symbol.for(n);

/** Pass your app's own Sequelize instance after its models are defined: new SequelizeAdapter(sequelize) */
export class SequelizeAdapter extends OrmAdapter {
  readonly kind = 'sequelize';
  protected readonly d: Dialect;
  constructor(private readonly sq: SequelizeLike) {
    super();
    const like = op(sq.getDialect() === 'postgres' ? 'iLike' : 'like');
    this.d = { gte: op('gte'), lte: op('lte'), and: op('and'), or: op('or'), in: op('in'), contains: (w) => ({ [like]: `%${w.replace(/[\\%_]/g, '\\$&')}%` }) };
  }
  private tables() {
    return new Map(Object.values(this.sq.models as Record<string, SequelizeModel>).map((m) => {
      const t = m.getTableName();
      return [typeof t === 'string' ? t : t.tableName, m] as const;
    }));
  }
  async introspect(): Promise<RawEntity[]> {
    await this.sq.authenticate();
    const type = (key = ''): FieldType => {
      if (/UUID/.test(key)) return 'uuid';
      if (/INT/.test(key)) return 'integer';
      if (/DECIMAL|FLOAT|DOUBLE|REAL|NUMBER/.test(key)) return 'number';
      if (/BOOL/.test(key)) return 'boolean';
      if (/DATE|TIME/.test(key)) return 'date';
      if (/JSON/.test(key)) return 'json';
      return key === 'TEXT' ? 'text' : 'string';
    };
    return [...this.tables()].map(([source, m]) => ({
      source, ops: ALL,
      fields: Object.entries(m.getAttributes()).map(([name, a]) => {
        const r = a.references, target = typeof r === 'object' ? (typeof r.model === 'string' ? r.model : r.model.tableName) : r;
        return {
          name, type: type(a.type.key), nullable: a.allowNull !== false && !a.primaryKey, primary: a.primaryKey, enumValues: a.type.values,
          hasDefault: a.defaultValue !== undefined || a.autoIncrement, references: target ? { source: target, field: (typeof r === 'object' && r.key) || 'id' } : undefined,
        };
      }),
    }));
  }
  private model = (s: string) => this.tables().get(s)!;
  protected async find(s: string, where: Where, o: { limit: number; sort?: ListQuery['sort'] }) {
    const rows = await this.model(s).findAll({ where, limit: o.limit, ...(o.sort && { order: [[o.sort.field, o.sort.dir.toUpperCase()]] }) });
    return rows.map((r) => r.get({ plain: true }));
  }
  protected async insert(s: string, data: Row) { return (await this.model(s).create(data)).get({ plain: true }); }
  protected async change(s: string, where: Where, data: Row) { return (await this.model(s).update(data, { where }))[0]; }
  protected destroy(s: string, where: Where) { return this.model(s).destroy({ where }); }
  close() { return this.sq.close(); }
}
