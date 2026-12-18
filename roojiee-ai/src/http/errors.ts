export class AppError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: unknown) {
    super(message);
  }
}
/** One answer for "does not exist" and "is not yours", so nobody can tell which it was */
export const notFound = () => new AppError(404, 'not_found', 'Not found');
