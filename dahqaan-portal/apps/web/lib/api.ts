import 'server-only';
import { ErrorBodySchema, type ErrorBody } from '@dahqaan/shared';
import { cookies } from 'next/headers';
import type { z } from 'zod';

export type ApiResult<T> =
  { ok: true; data: T } | { ok: false; status: number; error: ErrorBody['error'] | null };

/**
 * Server-side GET to the API, forwarding the visitor's cookies. Responses are parsed with the
 * shared schema, so a contract change fails loudly instead of rendering wrong data.
 */
export async function apiGet<T extends z.ZodType>(
  path: string,
  schema: T,
): Promise<ApiResult<z.output<T>>> {
  // On Vercel this is the "api" service binding, injected at runtime; locally it comes from .env.local.
  const origin = process.env.API_ORIGIN?.replace(/\/$/, '');
  if (!origin) throw new Error('API_ORIGIN is not set');
  const cookieHeader = (await cookies()).toString();
  try {
    const res = await fetch(`${origin}/api/v1${path}`, {
      headers: { cookie: cookieHeader },
      cache: 'no-store',
    });
    const body: unknown = await res.json();
    if (!res.ok)
      return {
        ok: false,
        status: res.status,
        error: ErrorBodySchema.safeParse(body).data?.error ?? null,
      };
    return { ok: true, data: schema.parse(body) };
  } catch {
    return { ok: false, status: 503, error: null };
  }
}
