import { createHmac, randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { Env } from '../config/env';
import { AppError } from '../http/errors';
import type { Subject } from '../rbac/authorize';

/** Turns verified claims into a person. Returns null when the account no longer exists. */
export type Identify = (claims: JwtPayload) => Promise<Omit<Subject, 'token'> | null>;

export class Sessions {
  private readonly guestKey: string;
  constructor(private readonly env: Env, private readonly identify: Identify, private readonly guestTenant: string) {
    // A different key, so a guest pass can never be read as a customer's token, here or in the shop
    this.guestKey = createHmac('sha256', env.JWT_SECRET).update('roojiee-guest-v1').digest('hex');
  }

  issueGuest() {
    const token = jwt.sign({ sub: `guest_${randomUUID()}` }, this.guestKey, { algorithm: 'HS256', audience: 'roojiee-guest', expiresIn: '12h' });
    return { token, expiresInSeconds: 12 * 3600 };
  }

  async verify(token: string): Promise<Subject> {
    const ended = new AppError(401, 'unauthorized', 'Please sign in again');
    try {
      const guest = jwt.verify(token, this.guestKey, { algorithms: ['HS256'], audience: 'roojiee-guest' }) as JwtPayload;
      return { userId: String(guest.sub), tenantId: this.guestTenant, role: 'guest' };
    } catch { /* not a guest pass */ }
    let claims: JwtPayload;
    try {
      // The algorithm is pinned, so "alg: none" and swapped algorithms are refused
      const out = jwt.verify(token, this.env.JWT_SECRET, { algorithms: [this.env.JWT_ALGORITHM], issuer: this.env.JWT_ISSUER, audience: this.env.JWT_AUDIENCE });
      if (typeof out === 'string') throw ended;
      claims = out;
    } catch {
      throw ended;
    }
    const who = await this.identify(claims);
    if (!who) throw ended;
    return { ...who, token };
  }

  middleware = async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) throw new AppError(401, 'unauthorized', 'A session is needed. Guests can get one from POST /v1/session');
    req.subject = await this.verify(header.slice(7));
    next();
  };
}
