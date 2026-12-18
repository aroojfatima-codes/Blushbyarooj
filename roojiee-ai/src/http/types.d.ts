import type { Subject } from '../rbac/authorize';

declare global {
  namespace Express {
    interface Request {
      id: string;
      subject?: Subject;
    }
  }
}
export {};
