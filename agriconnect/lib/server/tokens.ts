import { createHmac, timingSafeEqual } from 'node:crypto';

/** A signed, expiring value for a cookie: base64url(JSON).base64url(HMAC-SHA256). Not encrypted, so it holds nothing secret. */
export function sign(
  payload: object,
  secret: string,
  ttlSeconds: number,
  now = Date.now(),
): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(now / 1000) + ttlSeconds }),
  ).toString('base64url');
  return `${body}.${mac(body, secret)}`;
}

export function verify<T>(
  token: string | undefined,
  secret: string,
  schema: { safeParse(x: unknown): { success: true; data: T } | { success: false } },
  now = Date.now(),
): T | null {
  const [body, sig] = token?.split('.') ?? [];
  if (!body || !sig) return null;
  const expected = Buffer.from(mac(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { exp?: unknown };
    if (typeof data.exp !== 'number' || data.exp * 1000 <= now) return null;
    const r = schema.safeParse(data);
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** Ties a session to the password it began with: changing, resetting or dropping the password ends it. */
export const passwordMark = (passwordHash: string, secret: string) =>
  mac(`password-mark:${passwordHash}`, secret).slice(0, 22);

const mac = (body: string, secret: string) =>
  createHmac('sha256', secret).update(body).digest('base64url');

/** Only same-site paths, so a crafted link cannot send people elsewhere after sign-in. */
export const safeReturnTo = (v: string | null | undefined) =>
  v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : '/';
