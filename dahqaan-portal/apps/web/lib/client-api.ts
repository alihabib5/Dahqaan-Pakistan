import type { ErrorBody } from '@dahqaan/shared';

/** Browser-side change request: same origin, with the session's CSRF token. */
export async function send(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  csrfToken: string,
  body?: unknown,
): Promise<{ ok: true; data: unknown } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        'X-CSRF-Token': csrfToken,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const json: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: json };
    const err = (json as ErrorBody | null)?.error;
    // A field problem says exactly what to fix; otherwise the reference helps support find the log line.
    const field = err?.fields ? Object.values(err.fields)[0]?.[0] : undefined;
    return {
      ok: false,
      message:
        field ??
        (err ? `${err.message} (ref ${err.requestId})` : 'Something went wrong. Please try again.'),
    };
  } catch {
    return {
      ok: false,
      message: 'Could not reach the server. Check your connection and try again.',
    };
  }
}

/** Public form post (sign-in, sign-up): no session yet, so only the browser's Origin header guards it. */
export async function postPublic(
  path: string,
  body: unknown,
): Promise<{ ok: true; data: unknown } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/v1${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: json };
    const err = (json as ErrorBody | null)?.error;
    const field = err?.fields ? Object.values(err.fields)[0]?.[0] : undefined;
    return {
      ok: false,
      message: field ?? err?.message ?? 'Something went wrong. Please try again.',
    };
  } catch {
    return {
      ok: false,
      message: 'Could not reach the server. Check your connection and try again.',
    };
  }
}
