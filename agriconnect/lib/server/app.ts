import 'server-only';
import { cookies, headers } from 'next/headers';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { type Action, can } from '@/lib/shared/access';
import type { User } from '@/lib/shared/schemas';
import { getEnv, readServiceAccount } from './env';
import { AppError } from './errors';
import { GoogleSheetsClient } from './google-sheets';
import { MemorySheets } from './memory-sheets';
import { allow } from './rate-limit';
import { verify } from './tokens';
import { Workbook } from './workbook';

export const SESSION_COOKIE = '__Host-ac_session';
export const LOGIN_COOKIE = '__Host-ac_login';
export const SESSION_SECONDS = 7 * 24 * 3600;
const SessionSchema = z.object({ email: z.email() });
export const LoginSchema = z.object({
  state: z.string(),
  nonce: z.string(),
  verifier: z.string(),
  returnTo: z.string(),
});

/** Local preview only: an in-memory sheet and a stand-in sign-in. Never on in production. */
export const previewMode = () =>
  process.env.NODE_ENV === 'development' && process.env.AGRICONNECT_PREVIEW === '1';

let wb: Workbook | undefined;
export function workbook(): Workbook {
  if (!wb) {
    const env = getEnv();
    // Next dev loads pages and API routes as separate module copies; the preview sheet must be shared.
    const g = globalThis as { agriconnectPreviewSheet?: MemorySheets };
    wb = new Workbook(
      previewMode()
        ? (g.agriconnectPreviewSheet ??= new MemorySheets())
        : new GoogleSheetsClient(readServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_KEY), env.SHEET_ID),
    );
  }
  return wb;
}

/** The signed-in person, re-read from the Users tab so role and approval changes apply at once. */
export async function currentUser(): Promise<User | null> {
  const s = verify(
    (await cookies()).get(SESSION_COOKIE)?.value,
    getEnv().SESSION_SECRET,
    SessionSchema,
  );
  if (!s) return null;
  return (await workbook().users()).find((u) => u.email === s.email) ?? null;
}

/** For pages: sends people to sign in, to the waiting page, or home, as needed. */
export async function requirePage(action: Action): Promise<User> {
  const who = await currentUser();
  if (!who)
    redirect(`/sign-in?returnTo=${encodeURIComponent((await headers()).get('x-pathname') ?? '/')}`);
  if (!who.approved) redirect('/waiting');
  if (!can(who, action)) redirect('/');
  return who;
}

const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const errorResponse = (e: AppError) =>
  json(e.status, { error: { code: e.code, message: e.message, fields: e.fields ?? {} } });

/**
 * Every API route runs through here: same-origin check on writes (CSRF), sign-in and permission
 * check (deny by default), a write limit, and one error format that never leaks internals.
 */
export async function route(
  req: Request,
  need: Action,
  fn: (who: User, body: unknown) => Promise<unknown>,
): Promise<Response> {
  try {
    const write = req.method !== 'GET';
    if (write && req.headers.get('origin') !== getEnv().APP_ORIGIN)
      throw new AppError('NOT_ALLOWED', 'Request refused.');
    const who = await currentUser();
    if (!who) throw new AppError('NOT_SIGNED_IN', 'Please sign in again.');
    if (!can(who, need)) throw new AppError('NOT_ALLOWED', 'You do not have permission for this.');
    if (write && !allow(`w:${who.email}`, 60))
      throw new AppError(
        'RATE_LIMITED',
        'Too many changes in a minute. Wait a moment and try again.',
      );
    const body: unknown = write ? await req.json().catch(() => null) : null;
    const out = await fn(who, body);
    return out instanceof Response ? out : json(200, out ?? { ok: true });
  } catch (e) {
    if (e instanceof AppError) return errorResponse(e);
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'unexpected error',
        path: new URL(req.url).pathname,
        error: e instanceof Error ? e.name : 'unknown',
      }),
    );
    return json(500, {
      error: {
        code: 'INTERNAL',
        message: 'Something went wrong. Nothing was changed; try again.',
        fields: {},
      },
    });
  }
}
