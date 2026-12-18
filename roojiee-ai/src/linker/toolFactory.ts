import { z } from 'zod';
import type { Entity, RawField } from './types';
import { plural } from './EntityRegistry';
import { isRole, type Role } from '../rbac/permissions';

export interface Tool {
  name: string;
  kind: 'list' | 'get' | 'create' | 'update' | 'delete' | 'action';
  /** The permission action this tool needs: read, create, update, delete or the custom action's name */
  permission: string;
  write: boolean;
  entity: Entity;
  description: string;
  schema: z.ZodObject;
  parameters: Record<string, unknown>;
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;
export const MAX_ROWS = 20;

/** An ID is only accepted in the exact format of the column */
export const idSchema = (field: RawField): z.ZodType => {
  switch (field.type) {
    case 'integer': case 'number': return z.int().positive();
    case 'uuid': return z.uuid();
    case 'objectId': return z.string().regex(OBJECT_ID, 'Not a valid ID');
    default: return z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Not a valid ID');
  }
};

const valueSchema = (f: RawField): z.ZodType => {
  if (f.enumValues?.length) return z.enum(f.enumValues as [string, ...string[]]);
  switch (f.type) {
    case 'integer': return z.int();
    case 'number': return z.number();
    case 'boolean': return z.boolean();
    case 'date': return z.iso.datetime({ offset: true }).or(z.iso.date());
    case 'uuid': case 'objectId': return idSchema(f);
    case 'json': return z.record(z.string(), z.unknown());
    case 'text': return z.string().max(4000);
    default: return z.string().max(500);
  }
};

const isServerOwned = (e: Entity, f: RawField) =>
  f.primary || f.name === e.ownerField?.split('.')[0] || f.name === e.tenantField || /^(created|updated|deleted)_?at$/i.test(f.name) || f.name === '__v';

export const isVisible = (e: Entity, name: string) =>
  !e.hidden.has(name) && (!e.expose || e.expose.some((p) => p === name || p.startsWith(`${name}.`)));

/** Owner and tenant columns are never writable or filterable: they come from the session */
export const filterable = (e: Entity) =>
  e.fields.filter((f) => isVisible(e, f.name) && !e.hidden.has(f.name) && f.name !== e.ownerField && f.name !== e.tenantField && f.type !== 'json');
export const searchable = (e: Entity) =>
  filterable(e).filter((f) => (f.type === 'string' || f.type === 'text') && !/image|avatar|url/i.test(f.name)).map((f) => f.name);

export const writableFields = (e: Entity, role: Role, reach: 'own' | 'any'): RawField[] => {
  const base = e.fields.filter((f) => !isServerOwned(e, f) && !e.hidden.has(f.name));
  const listed = e.writable[role];
  if (listed) return base.filter((f) => listed.includes(f.name));
  // Power over other people is never writable by accident
  return reach === 'any' ? base.filter((f) => !/^(roles?|is_?(admin|staff|superuser|owner)|permissions?|scopes?)$/i.test(f.name)) : [];
};

const describe = (e: Entity) => e.key.replace(/_/g, ' ');

function makeTool(entity: Entity, kind: Tool['kind'], name: string, permission: string, schema: z.ZodObject, text: string): Tool {
  const { $schema: _drop, ...parameters } = z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>;
  return { name, kind, permission, write: !['list', 'get'].includes(kind), entity, schema, parameters: { ...parameters, additionalProperties: false }, description: [text, entity.notes].filter(Boolean).join(' ') };
}

/** One Zod-validated tool per entity and operation. Write fields are narrowed again for the caller's role. */
export function toolsFor(entity: Entity): Tool[] {
  const e = entity;
  const label = describe(e);
  const id = idSchema(e.pk).describe(`The ${label}'s ID, taken from an earlier result. Never guess it.`);
  const out: Tool[] = [];

  if (e.ops.includes('list')) {
    const shape: Record<string, z.ZodType> = {};
    const search = searchable(e);
    if (search.length) shape.search = z.string().min(1).max(80).optional().describe(`A few plain words to look for in: ${search.join(', ')}`);
    for (const f of filterable(e)) {
      if (f.primary) continue;
      if (f.enumValues?.length || f.type === 'boolean' || f.references) shape[f.name] = valueSchema(f).optional();
      else if ((f.type === 'integer' || f.type === 'number') && !f.array) {
        shape[`min_${f.name}`] = z.number().optional();
        shape[`max_${f.name}`] = z.number().optional();
      }
    }
    const sortable = filterable(e).filter((f) => !f.array && ['integer', 'number', 'date'].includes(f.type)).map((f) => f.name);
    if (sortable.length) {
      shape.sort_by = z.enum(sortable as [string, ...string[]]).optional();
      shape.sort_order = z.enum(['asc', 'desc']).optional();
    }
    shape.limit = z.int().min(1).max(MAX_ROWS).optional();
    const whose = e.visibility === 'public' ? '' : ' Only records the signed-in person may see are returned, so never ask for a user ID.';
    out.push(makeTool(e, 'list', `list_${plural(e.key)}`, 'read', z.object(shape), `Find ${plural(label)}.${whose}`));
  }
  if (e.ops.includes('get')) out.push(makeTool(e, 'get', `get_${e.key}`, 'read', z.object({ id }), `Read one ${label} by ID.`));

  const body = (partial: boolean) => {
    const shape: Record<string, z.ZodType> = {};
    for (const f of writableFields(e, 'admin', 'any')) {
      let v = f.array ? z.array(valueSchema(f)).max(50) : valueSchema(f);
      // A field can be required for one role and locked for another, so "required" is checked by the executor
      if (partial || f.nullable || f.hasDefault || Object.keys(e.writable).length) v = v.optional();
      shape[f.name] = v;
    }
    return shape;
  };
  if (e.ops.includes('create')) out.push(makeTool(e, 'create', `create_${e.key}`, 'create', z.object(body(false)), `Create a ${label}. Its owner is always the signed-in person.`));
  if (e.ops.includes('update')) out.push(makeTool(e, 'update', `update_${e.key}`, 'update', z.object({ id, ...body(true) }), `Change fields of one ${label}.`));
  if (e.ops.includes('delete')) out.push(makeTool(e, 'delete', `delete_${e.key}`, 'delete', z.object({ id }), `Delete one ${label}.`));
  for (const a of e.actions) out.push(makeTool(e, 'action', `${a.name}_${e.key}`, a.name, z.object({ id }), a.description ?? `${a.name} one ${label}.`));
  return out;
}

/** What the model is shown: the same tool, without fields that this role cannot write */
export function parametersForRole(tool: Tool, role: string, reach: 'own' | 'any'): Record<string, unknown> {
  if (tool.kind !== 'create' && tool.kind !== 'update') return tool.parameters;
  if (!isRole(role)) return tool.parameters;
  const allowed = new Set(['id', ...writableFields(tool.entity, role, reach).map((f) => f.name)]);
  const p = tool.parameters as { properties?: Record<string, unknown>; required?: string[] };
  return {
    ...p,
    properties: Object.fromEntries(Object.entries(p.properties ?? {}).filter(([k]) => allowed.has(k))),
    required: (p.required ?? []).filter((k) => allowed.has(k)),
  };
}
