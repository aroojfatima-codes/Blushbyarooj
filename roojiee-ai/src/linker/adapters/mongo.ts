import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import ownMongoose, { type Mongoose, type Schema } from 'mongoose';
import type { Scope } from '../../rbac/scope';
import type { BackendAdapter, CrudOp, Entity, FieldType, ListQuery, RawEntity, RawField, Row } from '../types';
import { coerce, IMPOSSIBLE, plainRow } from '../values';

const ALL: CrudOp[] = ['list', 'get', 'create', 'update', 'delete'];
const TYPES: Record<string, FieldType> = { String: 'string', Number: 'number', Boolean: 'boolean', Date: 'date', ObjectId: 'objectId', ObjectID: 'objectId', Decimal128: 'number', UUID: 'uuid' };
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
type Filter = Record<string, unknown>;

/**
 * MongoDB. With a folder of Mongoose models the schema comes from the app's own code.
 * Without one it is worked out from the documents themselves.
 */
export class MongoAdapter implements BackendAdapter {
  readonly kind = 'mongodb';
  /** The app's own copy of mongoose. Only its schemas are read: it never opens a connection. */
  private readonly models?: Mongoose;
  private readonly conn;

  constructor(uri: string, modelsDir?: string) {
    const dir = modelsDir && fs.existsSync(modelsDir) ? path.resolve(modelsDir) : undefined;
    if (dir) {
      const load = createRequire(path.join(dir, 'index.js'));
      this.models = load('mongoose') as Mongoose;
      this.models.set('autoIndex', false).set('autoCreate', false);
      for (const f of fs.readdirSync(dir).filter((x) => /\.(c?js)$/.test(x))) load(path.join(dir, f));
    }
    // All traffic uses this service's own, current driver, whatever version the app has
    this.conn = ownMongoose.createConnection(uri, { serverSelectionTimeoutMS: 5000, autoIndex: false, autoCreate: false });
    this.conn.asPromise().catch(() => undefined); // reported by introspect()
  }

  private async db() {
    if (this.conn.readyState !== 1) {
      await Promise.race([
        this.conn.asPromise(),
        new Promise((_, no) => { setTimeout(() => no(new Error('MongoDB did not answer')), 6000).unref(); }),
      ]);
    }
    return this.conn.db!;
  }

  // ---------- introspection ----------
  async introspect(): Promise<RawEntity[]> {
    const db = await this.db();
    await db.command({ ping: 1 });
    if (this.models) {
      const models = Object.values(this.models.models);
      const source = new Map(models.map((m) => [m.modelName, m.collection.collectionName]));
      return models.map((m) => ({ source: m.collection.collectionName, fields: this.fromSchema(m.schema, source), ops: ALL }));
    }
    const list = await db.listCollections({}, { nameOnly: true }).toArray();
    const out: RawEntity[] = [];
    for (const { name } of list.filter((c) => !c.name.startsWith('system.'))) {
      const docs = await db.collection(name).find({}).sort({ _id: -1 }).limit(50).toArray();
      if (docs.length) out.push({ source: name, fields: this.fromDocs(docs as Row[], new Set(list.map((c) => c.name))), ops: ALL });
    }
    return out.sort((a, b) => a.source.localeCompare(b.source));
  }

  private fromSchema(schema: Schema, source: Map<string, string>): RawField[] {
    const fields = new Map<string, RawField>();
    schema.eachPath((full, type) => {
      const t = type as unknown as { instance: string; isRequired?: boolean; defaultValue?: unknown; enumValues?: string[]; options: { ref?: string; type?: unknown; enum?: string[] }; caster?: { instance?: string; enumValues?: string[]; options?: { ref?: string } }; schema?: Schema };
      const name = full.split('.')[0]!;
      if (full.includes('.')) {
        fields.set(name, { name, type: 'json', nullable: true });
        return;
      }
      const array = t.instance === 'Array';
      const inner = array ? t.caster : t;
      const ref = inner?.options?.ref;
      const enums = (array ? t.caster?.enumValues : t.enumValues) ?? [];
      fields.set(name, {
        name, type: t.schema ? 'json' : TYPES[inner?.instance ?? ''] ?? 'json', array: array || undefined, primary: name === '_id',
        nullable: !t.isRequired && name !== '_id', hasDefault: t.defaultValue !== undefined || name === '_id', enumValues: enums.length ? [...enums] : undefined,
        references: typeof ref === 'string' && source.has(ref) ? { source: source.get(ref)!, field: '_id' } : undefined,
      });
    });
    return [...fields.values()];
  }

  private fromDocs(docs: Row[], names: Set<string>): RawField[] {
    const fields = new Map<string, RawField>();
    const typeOf = (v: unknown): FieldType =>
      v instanceof Date ? 'date' : typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : typeof v === 'string' ? 'string' : v && typeof v === 'object' && 'toHexString' in v ? 'objectId' : 'json';
    for (const doc of docs) {
      for (const [name, value] of Object.entries(doc)) {
        if (value === null || value === undefined) continue;
        const array = Array.isArray(value);
        if (array && !value.length) continue;
        const type = typeOf(array ? value[0] : value);
        const old = fields.get(name);
        if (old && old.type !== type) old.type = 'json';
        if (old) continue;
        const guess = [...names].find((n) => type === 'objectId' && name !== '_id' && n.replace(/s$/, '') === name.replace(/_?id$/i, '').toLowerCase());
        fields.set(name, { name, type, array: array || undefined, primary: name === '_id', nullable: name !== '_id', hasDefault: name === '_id', references: guess ? { source: guess, field: '_id' } : undefined });
      }
    }
    return [...fields.values()];
  }

  // ---------- data ----------
  private value(e: Entity, field: string, value: unknown): unknown {
    const f = e.fields.find((x) => x.name === field);
    const v = f ? coerce(f, value) : IMPOSSIBLE;
    if (v === IMPOSSIBLE || f?.type !== 'objectId' || v === null) return v;
    return new ownMongoose.mongo.ObjectId(String(v));
  }

  /** { owner: sessionUserId, tenant: sessionTenantId }. Returns null when nothing can match. */
  private async scoped(e: Entity, scope: Scope): Promise<Filter[] | null> {
    if (scope.via) {
      const up = await this.scoped(scope.via.parent, scope.via.scope);
      if (!up) return null;
      const parents = await (await this.db()).collection(scope.via.parent.source).find(this.and(up)).project({ _id: 1 }).limit(1000).toArray();
      return [{ [scope.via.fk]: { $in: parents.map((x) => x._id) } }];
    }
    const out: Filter[] = [];
    for (const rule of [scope.tenant, scope.owner]) {
      if (!rule) continue;
      const v = this.value(e, rule.field, rule.value);
      if (v === IMPOSSIBLE) return null;
      out.push({ [rule.field]: { $eq: v } });
    }
    return out;
  }
  private and = (parts: Filter[]): Filter => (parts.length ? { $and: parts } : {});

  private async one(e: Entity, id: unknown, scope: Scope): Promise<Filter | null> {
    const rules = await this.scoped(e, scope);
    const key = this.value(e, e.pk.name, id);
    return rules && key !== IMPOSSIBLE ? this.and([{ [e.pk.name]: { $eq: key } }, ...rules]) : null;
  }

  async list(e: Entity, q: ListQuery, scope: Scope): Promise<Row[]> {
    const parts = await this.scoped(e, scope);
    if (!parts) return [];
    for (const [k, raw] of Object.entries(q.equals)) {
      const v = this.value(e, k, raw);
      if (v === IMPOSSIBLE) return [];
      parts.push({ [k]: { $eq: v } });
    }
    for (const r of q.ranges) parts.push({ [r.field]: { ...(r.min !== undefined && { $gte: r.min }), ...(r.max !== undefined && { $lte: r.max }) } });
    for (const word of q.search?.words ?? []) parts.push({ $or: q.search!.fields.map((f) => ({ [f]: { $regex: escape(word), $options: 'i' } })) });
    const cursor = (await this.db()).collection(e.source).find(this.and(parts));
    if (q.sort) cursor.sort({ [q.sort.field]: q.sort.dir === 'asc' ? 1 : -1 });
    return (await cursor.limit(q.limit).toArray()).map(plainRow);
  }

  async get(e: Entity, id: unknown, scope: Scope): Promise<Row | null> {
    const filter = await this.one(e, id, scope);
    const doc = filter && (await (await this.db()).collection(e.source).findOne(filter));
    return doc ? plainRow(doc) : null;
  }

  private typed = (e: Entity, data: Row): Row => Object.fromEntries(Object.entries(data).map(([k, v]) => {
    const f = e.fields.find((x) => x.name === k);
    const one = (x: unknown) => (f?.type === 'date' && x ? new Date(String(x)) : this.value(e, k, x));
    return [k, Array.isArray(v) ? v.map(one) : one(v)];
  }));

  async create(e: Entity, data: Row, _scope: Scope): Promise<Row> {
    const doc = this.typed(e, data);
    const { insertedId } = await (await this.db()).collection(e.source).insertOne(doc);
    return plainRow({ ...doc, _id: insertedId });
  }

  async update(e: Entity, id: unknown, data: Row, scope: Scope): Promise<Row | null> {
    const filter = await this.one(e, id, scope);
    if (!filter) return null;
    await (await this.db()).collection(e.source).updateOne(filter, { $set: this.typed(e, data) });
    return this.get(e, id, scope);
  }

  async remove(e: Entity, id: unknown, scope: Scope): Promise<boolean> {
    const filter = await this.one(e, id, scope);
    return Boolean(filter && (await (await this.db()).collection(e.source).deleteOne(filter)).deletedCount);
  }

  /** For sign-in only: reads a few named fields of one account, by an ID taken from a verified token */
  async account(collection: string, id: string, fields: string[]): Promise<Row | null> {
    if (!/^[a-f0-9]{24}$/i.test(id)) return null;
    const doc = await (await this.db()).collection(collection).findOne({ _id: new ownMongoose.mongo.ObjectId(id) }, { projection: Object.fromEntries(fields.map((f) => [f, 1])) });
    return doc ? plainRow(doc) : null;
  }

  close = () => this.conn.close();
}
