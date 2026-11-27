import type { NextFunction, Request, Response } from 'express';
import type { ErrorCode } from '@safespace/shared';
import { z } from 'zod';

/** Errors carry a machine-readable code; the browser translates it. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    public details?: Record<string, unknown>,
  ) {
    super(code);
  }
}

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new HttpError(400, 'validation', {
      fields: result.error.issues.map((i) => i.path.join('.')).filter(Boolean),
    });
  }
  return result.data;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    if (err.status === 429 && err.details?.retryAfter) res.setHeader('Retry-After', String(err.details.retryAfter));
    res.status(err.status).json({ error: err.code, details: err.details });
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'validation' });
    return;
  }
  console.error('[http] unhandled error', err);
  res.status(500).json({ error: 'server_error' });
}

export const uuidParam = z.string().uuid();
