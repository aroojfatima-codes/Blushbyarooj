import { AuditLog } from '../audit/AuditLog';
import { AppError, notFound } from '../http/errors';
import type { BackendLinker } from '../linker/BackendLinker';
import { BackendRefused } from '../linker/adapters/rest';
import { filterable, MAX_ROWS, searchable, writableFields, type Tool } from '../linker/toolFactory';
import type { Entity, ListQuery, Row } from '../linker/types';
import { log } from '../log';
import { authorize, type Decision, type Subject } from '../rbac/authorize';
import type { Matrix } from '../rbac/permissions';
import { recordInScope, scopeFor, type Scope } from '../rbac/scope';

export interface ToolResult {
  entity: string;
  kind: Tool['kind'];
  data: Row | Row[];
  /** Fields that were sent but not allowed, so nobody believes they were changed */
  ignored?: string[];
}
type Allowed = Extract<Decision, { allowed: true }>;

/**
 * The only way to reach a backend. Every call goes through the same steps, in this order:
 *   known tool -> authorize -> validate -> scope from session -> scoped query -> object check -> audit -> result
 */
export class ToolExecutor {
  constructor(private readonly linker: BackendLinker, private readonly audit: AuditLog, private readonly matrix: Matrix) {}

  /** Tools this person may use at all */
  allowedTools(subject: Subject): { tool: Tool; reach: 'own' | 'any' }[] {
    return this.linker.allTools().flatMap((tool) => {
      const d = authorize(subject, tool.permission, tool.entity.key, this.matrix);
      return d.allowed && scopeFor(subject, tool.entity, d, this.linker.entity) ? [{ tool, reach: d.reach }] : [];
    });
  }

  find = (name: string) => this.linker.tool(name);
  refuse(s: Subject, tool: string, requestId: string, reason: string) {
    return this.audit.write({ requestId, userId: s.userId, role: s.role, tenantId: s.tenantId, tool, entity: this.find(tool)?.entity.key, decision: 'deny', reason });
  }

  /** With preview, everything is checked and the record is loaded, but nothing is changed */
  async run(subject: Subject, name: string, input: unknown, requestId: string, o: { preview?: boolean } = {}): Promise<ToolResult> {
    const tool = this.linker.tool(name);
    const raw: Row = input && typeof input === 'object' && !Array.isArray(input) ? { ...(input as Row) } : {};
    const e = tool?.entity;
    const note = (decision: 'allow' | 'deny', reason: string, entityId?: unknown) =>
      this.audit.write({
        requestId, userId: subject.userId, role: subject.role, tenantId: subject.tenantId, tool: name, entity: e?.key,
        entityId: entityId === undefined ? undefined : String(entityId), decision, reason: o.preview ? `preview: ${reason}` : reason,
      }).catch((err) => {
        log.error({ err, requestId }, 'audit log is not writable, refusing the action');
        throw new AppError(503, 'unavailable', 'This is not available right now');
      });
    const deny = async (error: AppError, reason: string, id?: unknown): Promise<never> => {
      await note('deny', reason, id);
      throw error;
    };

    if (!tool || !e) return deny(new AppError(404, 'unknown_tool', 'Unknown tool'), 'no such tool');

    // 1. Role
    const decision = authorize(subject, tool.permission, e.key, this.matrix);
    if (!decision.allowed) return deny(new AppError(403, 'forbidden', 'You do not have access to this'), decision.reason);

    // 2. Input. Unknown keys, including a forged owner or tenant, are dropped by the schema.
    const parsed = tool.schema.safeParse(this.normalise(tool, raw));
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      return deny(new AppError(400, 'invalid_arguments', 'Some details are not valid', details), `invalid arguments: ${details.map((x) => x.field || 'body').join(', ')}`);
    }
    const args = parsed.data as Row;
    const forged = Object.keys(raw).filter((k) => [e.ownerField, e.tenantField].includes(k) || /^(owner|user|customer|tenant|org)_?id$/i.test(k)).filter((k) => !(k in args));
    const because = decision.reason + (forged.length ? `; ignored client-supplied ${forged.join(', ')}` : '');

    // 3. Scope, from the verified session only
    const scope = scopeFor(subject, e, decision, this.linker.entity);
    if (!scope) return deny(notFound(), 'no safe ownership filter for this record type', args.id);
    const db = this.linker.adapter(e.backend);

    // 4. Load the record inside the scope, then check the loaded record itself
    const load = async (id: unknown): Promise<Row> => {
      const row = await db.get(e, id, scope);
      if (!row) return deny(notFound(), 'not found inside the caller\'s own scope', id);
      if (!(await this.owns(e, row, scope))) return deny(notFound(), 'object-level check failed', id);
      return row;
    };

    try {
      switch (tool.kind) {
        case 'list': {
          const rows = await db.list(e, this.query(e, args), scope);
          const mine: Row[] = [];
          for (const r of rows) if (await this.owns(e, r, scope)) mine.push(r);
          if (mine.length < rows.length) await note('deny', `object-level check removed ${rows.length - mine.length} record(s)`);
          await note('allow', `${because}; ${mine.length} record(s)`);
          return { entity: e.key, kind: tool.kind, data: mine.slice(0, Number(args.limit ?? 10)).map((r) => present(e, r)) };
        }
        case 'get': {
          const row = await load(args.id);
          await note('allow', because, args.id);
          return { entity: e.key, kind: tool.kind, data: present(e, row) };
        }
        case 'create': {
          const { data, ignored } = this.body(tool, subject, decision, args, raw);
          const missing = writableFields(e, subject.role, decision.reach).filter((f) => !f.nullable && !f.hasDefault && data[f.name] === undefined).map((f) => f.name);
          if (missing.length) return deny(new AppError(400, 'invalid_arguments', `Still needed: ${missing.join(', ')}`), `missing ${missing.join(', ')}`);
          await this.references(subject, e, data, deny);
          if (e.ownerField && !e.via) data[e.ownerField] = subject.userId;
          if (e.tenantField) data[e.tenantField] = subject.tenantId;
          await note('allow', because);
          if (o.preview) return { entity: e.key, kind: tool.kind, data: present(e, data), ignored };
          return { entity: e.key, kind: tool.kind, data: present(e, await db.create(e, data, scope)), ignored };
        }
        case 'update': {
          const before = await load(args.id);
          const { data, ignored } = this.body(tool, subject, decision, args, raw);
          if (!Object.keys(data).length) return deny(new AppError(400, 'nothing_to_change', ignored?.length ? `You cannot change: ${ignored.join(', ')}` : 'Nothing to change'), 'no writable field was sent', args.id);
          await this.references(subject, e, data, deny);
          await note('allow', `${because}; fields ${Object.keys(data).join(', ')}`, args.id);
          if (o.preview) return { entity: e.key, kind: tool.kind, data: present(e, { ...before, ...data }), ignored };
          // The same scope is in this WHERE too, so a change of owner in between cannot slip through
          const after = await db.update(e, args.id, data, scope);
          if (!after) return deny(notFound(), 'record left the scope before the change', args.id);
          return { entity: e.key, kind: tool.kind, data: present(e, after), ignored };
        }
        case 'delete': {
          const before = await load(args.id);
          await note('allow', because, args.id);
          if (!o.preview && !(await db.remove(e, args.id, scope))) return deny(notFound(), 'record left the scope before the delete', args.id);
          return { entity: e.key, kind: tool.kind, data: present(e, before) };
        }
        case 'action': {
          const before = await load(args.id);
          await note('allow', because, args.id);
          if (o.preview) return { entity: e.key, kind: tool.kind, data: present(e, before) };
          const after = await db.act!(e, tool.permission, args.id, scope);
          if (!after) return deny(notFound(), 'the linked service refused the action', args.id);
          return { entity: e.key, kind: tool.kind, data: present(e, { ...before, ...after }) };
        }
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err instanceof BackendRefused) throw new AppError(409, 'refused', err.message);
      log.error({ err, requestId, tool: name }, 'backend call failed');
      // The schema may have changed under us: look again now instead of waiting for the next check
      this.linker.link().catch(() => undefined);
      const bad = /constraint|violates|duplicate|not null|foreign key/i.test((err as Error).message);
      throw bad ? new AppError(400, 'not_accepted', 'The details were not accepted') : new AppError(503, 'unavailable', 'This is not available right now');
    }
  }

  /** Models often send "12" for 12 and null for "nothing" */
  private normalise(tool: Tool, raw: Row): Row {
    const props = (tool.parameters.properties ?? {}) as Record<string, { type?: string }>;
    const out: Row = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v === null || v === '') continue;
      const type = props[k]?.type;
      out[k] = (type === 'integer' || type === 'number') && typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v)
        : type === 'boolean' && (v === 'true' || v === 'false') ? v === 'true' : typeof v === 'string' ? v.trim() : v;
    }
    return out;
  }

  private query(e: Entity, args: Row): ListQuery {
    const q: ListQuery = { equals: {}, ranges: [], limit: Math.min(Number(args.limit ?? 10), MAX_ROWS) };
    for (const f of filterable(e)) {
      if (args[f.name] !== undefined) q.equals[f.name] = args[f.name];
      const min = args[`min_${f.name}`] as number | undefined, max = args[`max_${f.name}`] as number | undefined;
      if (min !== undefined || max !== undefined) q.ranges.push({ field: f.name, min, max });
    }
    if (typeof args.search === 'string') {
      const words = args.search.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1).slice(0, 5);
      if (words.length) q.search = { words, fields: searchable(e) };
    }
    if (typeof args.sort_by === 'string') q.sort = { field: args.sort_by, dir: args.sort_order === 'asc' ? 'asc' : 'desc' };
    return q;
  }

  /** Only the fields this role may write. Everything else is dropped and reported. */
  private body(tool: Tool, subject: Subject, d: Allowed, args: Row, raw: Row) {
    const allowed = new Set(writableFields(tool.entity, subject.role, d.reach).map((f) => f.name));
    const data = Object.fromEntries(Object.entries(args).filter(([k]) => k !== 'id' && allowed.has(k)));
    const ignored = Object.keys(raw).filter((k) => k !== 'id' && !(k in data));
    return { data, ignored: ignored.length ? ignored : undefined };
  }

  /** A write must not point at somebody else's record either, such as an order item in another person's order */
  private async references(subject: Subject, e: Entity, data: Row, deny: (err: AppError, reason: string, id?: unknown) => Promise<never>) {
    for (const rel of e.relations) {
      const id = data[rel.field];
      if (id === undefined || id === null) continue;
      const target = this.linker.entity(rel.entity, e.backend);
      const d = target && authorize(subject, 'read', target.key, this.matrix);
      const scope = target && d?.allowed ? scopeFor(subject, target, d, this.linker.entity) : null;
      const row = scope && (await this.linker.adapter(e.backend).get(target!, id, scope));
      if (!row || !(await this.owns(target!, row, scope!))) await deny(notFound(), `${rel.field} points to a record outside the caller's scope`, id);
    }
  }

  private async owns(e: Entity, row: Row, scope: Scope): Promise<boolean> {
    if (!scope.via) return recordInScope(row, scope);
    const { fk, parent, scope: up } = scope.via;
    const owner = await this.linker.adapter(e.backend).get(parent, row[fk], up);
    return Boolean(owner && recordInScope(owner, up));
  }
}

/** Removes hidden fields, the owner and tenant columns, and anything that looks like a secret at any depth */
export function present(e: Entity, row: Row): Row {
  const secret = /pass(word|wd)|secret|token|hash|api_?key/i;
  const strip = (v: unknown, path: string): unknown => {
    if (Array.isArray(v)) return v.map((x) => strip(x, path));
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).filter(([k]) => {
      const at = path ? `${path}.${k}` : k;
      return !e.hidden.has(at) && !secret.test(k) && (!e.expose || k === e.pk.name || e.expose.some((p) => p === at || p.startsWith(`${at}.`) || at.startsWith(`${p}.`)));
    }).map(([k, x]) => [k, strip(x, path ? `${path}.${k}` : k)]));
  };
  const out = strip(row, '') as Row;
  if (e.ownerField && e.ownerField !== e.pk.name) delete out[e.ownerField];
  if (e.tenantField) delete out[e.tenantField];
  return out;
}
