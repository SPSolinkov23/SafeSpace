import type { ErrorCode } from '@safespace/shared';

export type ClientErrorCode = ErrorCode | 'network';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ClientErrorCode,
    public details?: Record<string, unknown>,
  ) {
    super(code);
  }
}

/** Calls the API through the Next.js proxy (/api/* → server). Errors carry a code to translate. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? (init.body !== undefined ? 'POST' : 'GET');
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(init.body ?? {}),
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: ErrorCode }).error ?? 'server_error', (data as { details?: Record<string, unknown> }).details);
  return data as T;
}

export function errorCode(err: unknown): ClientErrorCode {
  return err instanceof ApiError ? err.code : 'server_error';
}
