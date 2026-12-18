/** The role and permission matrix. Anything not written here is denied. */
export const ROLES = ['admin', 'manager', 'user', 'guest'] as const;
export type Role = (typeof ROLES)[number];
export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

/**
 * resource:action:reach
 *   own = only records that belong to the caller
 *   any = every record inside the caller's own tenant (never another tenant, not even for an admin)
 */
export type Permission = `${string}:${string}:${'own' | 'any'}`;
export type Matrix = Record<Role, readonly Permission[]>;

export const MATRIX: Matrix = {
  admin: ['*:*:any'],
  manager: [
    'product:read:any', 'product:create:any', 'product:update:any',
    'category:read:any',
    'order:read:any', 'order:update:any', 'order:cancel:any',
    'order_item:read:any',
    'user:read:own',
  ],
  user: [
    'product:read:any', 'category:read:any',
    'order:read:own', 'order:create:own', 'order:update:own', 'order:delete:own', 'order:cancel:own',
    'order_item:read:own',
    'user:read:own',
  ],
  guest: ['product:read:any', 'category:read:any'],
};
