import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../http/errors';
import { MATRIX, type Matrix, type Role } from './permissions';

/** Who is asking. Built only from a verified token (auth/session.ts), never from a request body or the model. */
export interface Subject {
  userId: string;
  tenantId: string;
  orgId?: string;
  role: Role;
  /** The caller's own token, passed on to linked web services so they apply their own checks too */
  token?: string;
}

export type Decision =
  | { allowed: true; reach: 'own' | 'any'; reason: string }
  | { allowed: false; reason: string };

/** Deny by default. The widest matching permission wins. */
export function authorize(subject: Subject, action: string, resource: string, matrix: Matrix = MATRIX): Decision {
  let found: 'own' | 'any' | undefined;
  for (const permission of Object.hasOwn(matrix, subject.role) ? matrix[subject.role] : []) {
    const [res, act, reach] = permission.split(':');
    if ((res !== '*' && res !== resource) || (act !== '*' && act !== action)) continue;
    if (reach === 'any') return { allowed: true, reach, reason: `granted by ${permission}` };
    if (reach === 'own') found = reach;
  }
  return found
    ? { allowed: true, reach: found, reason: `granted by ${resource}:${action}:own` }
    : { allowed: false, reason: `role ${subject.role} has no ${resource}:${action} permission` };
}

/** The same check as Express middleware, for plain routes */
export const requirePermission = (action: string, resource: string) => (req: Request, _res: Response, next: NextFunction) => {
  const decision = req.subject ? authorize(req.subject, action, resource) : null;
  next(decision?.allowed ? undefined : new AppError(403, 'forbidden', 'You do not have access to this'));
};
