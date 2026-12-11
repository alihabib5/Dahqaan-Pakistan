export type SendResult<T> =
  { ok: true; data: T } | { ok: false; message: string; fields: Record<string, string> };

/** Calls the app's own API. The server checks everything again; this only shows its answer. */
export async function send<T = unknown>(
  method: 'POST' | 'PUT',
  url: string,
  body?: unknown,
): Promise<SendResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
    const json = (await res.json().catch(() => null)) as {
      error?: { message?: string; fields?: Record<string, string> };
    } | null;
    if (res.ok) return { ok: true, data: json as T };
    if (res.status === 401)
      window.location.assign(`/sign-in?returnTo=${encodeURIComponent(window.location.pathname)}`);
    return {
      ok: false,
      message: json?.error?.message ?? 'Something went wrong. Try again.',
      fields: json?.error?.fields ?? {},
    };
  } catch {
    return { ok: false, message: 'No connection. Nothing was saved; try again.', fields: {} };
  }
}

/** Uploads one receipt; the answer is its Drive link. */
export async function uploadReceipt(file: File): Promise<SendResult<{ link: string }>> {
  const form = new FormData();
  form.set('file', file);
  try {
    const res = await fetch('/api/receipts', { method: 'POST', body: form });
    const json = (await res.json().catch(() => null)) as {
      link?: string;
      error?: { message?: string; fields?: Record<string, string> };
    } | null;
    if (res.ok && json?.link) return { ok: true, data: { link: json.link } };
    return {
      ok: false,
      message: json?.error?.message ?? 'The receipt did not upload. Try again.',
      fields: json?.error?.fields ?? {},
    };
  } catch {
    return { ok: false, message: 'No connection. The receipt did not upload.', fields: {} };
  }
}

/** A text field's value from a form ('' when missing). */
export const text = (f: FormData, name: string) => {
  const v = f.get(name);
  return typeof v === 'string' ? v : '';
};
