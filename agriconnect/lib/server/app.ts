import 'server-only';
import { cookies, headers } from 'next/headers';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { type Action, can } from '@/lib/shared/access';
import { BRAND_DEFAULTS, type User } from '@/lib/shared/schemas';
import { getEnv, readServiceAccount } from './env';
import { AppError } from './errors';
import { GoogleDrive, type ReceiptStore } from './google-drive';
import { GoogleSheetsClient } from './google-sheets';
import { MemoryDrive } from './memory-drive';
import { MemorySheets } from './memory-sheets';
import { unseal } from './seal';
import { allow } from './rate-limit';
import { passwordMark, sign, verify } from './tokens';
import { Workbook } from './workbook';

export const SESSION_COOKIE = '__Host-ac_session';
export const LOGIN_COOKIE = '__Host-ac_login';
export const SESSION_SECONDS = 7 * 24 * 3600;
const SessionSchema = z.object({ email: z.email(), mark: z.string() });
export const LoginSchema = z.object({
  state: z.string(),
  nonce: z.string(),
  verifier: z.string(),
  returnTo: z.string(),
  /** 'drive' when an admin is connecting Google Drive for receipts, not signing in. */
  purpose: z.enum(['signin', 'drive']).default('signin'),
});

/**
 * Removes a __Host- cookie. Browsers ignore a removal without Secure and Path=/, which a plain
 * cookies().delete() leaves out, so sign-out silently kept the session.
 */
export async function clearCookie(name: string) {
  (await cookies()).set(name, '', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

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

let driveCache: { sealed: string; store: ReceiptStore } | undefined;
/** Where receipts are saved, or null until an admin connects Google Drive in Settings. */
export async function receiptStore(): Promise<ReceiptStore | null> {
  if (previewMode()) {
    const g = globalThis as { agriconnectPreviewDrive?: MemoryDrive };
    return (g.agriconnectPreviewDrive ??= new MemoryDrive());
  }
  const env = getEnv();
  const sealed = await workbook().driveConnection();
  if (driveCache?.sealed === sealed) return driveCache.store;
  const token = sealed ? unseal(sealed, env.SESSION_SECRET) : null;
  if (!token) return null;
  driveCache = {
    sealed,
    store: new GoogleDrive(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, token),
  };
  return driveCache.store;
}

/** The signed-in person, re-read from the Users tab so role and approval changes apply at once. */
export async function currentUser(): Promise<User | null> {
  const secret = getEnv().SESSION_SECRET;
  const s = verify((await cookies()).get(SESSION_COOKIE)?.value, secret, SessionSchema);
  if (!s) return null;
  const match = (users: User[]) =>
    users.find((u) => u.email === s.email && passwordMark(u.passwordHash, secret) === s.mark);
  // This server's copy can be a few seconds old, so look again before refusing a new session.
  return match(await workbook().users()) ?? match(await workbook().users(true)) ?? null;
}

/** The branding from Settings; the defaults when the sheet cannot be read, so public pages still render. */
export async function brand(): Promise<{ orgName: string; tagline: string; contact: string }> {
  try {
    const s = await workbook().settings();
    return { orgName: s.orgName, tagline: s.tagline, contact: s.contact };
  } catch {
    return BRAND_DEFAULTS;
  }
}

/** For pages: sends people to sign in, to the waiting page, or home, as needed. */
export async function requirePage(action: Action): Promise<User> {
  const who = await currentUser();
  if (!who)
    redirect(`/sign-in?returnTo=${encodeURIComponent((await headers()).get('x-pathname') ?? '/')}`);
  if (!who.approved) redirect('/waiting');
  if (who.mustChangePassword) redirect('/account?reason=reset');
  if (!can(who, action)) redirect('/');
  return who;
}

/** Logs why something failed without personal data or secrets: our own error messages name settings, never values. */
export function logFailure(where: string, e: unknown) {
  console.error(
    JSON.stringify({
      level: 'error',
      msg: `${where} failed`,
      reason: e instanceof Error ? e.message : 'unknown',
    }),
  );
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
  opts: { passwordChange?: boolean } = {},
): Promise<Response> {
  return handle(req, async (body) => {
    const who = await currentUser();
    if (!who) throw new AppError('NOT_SIGNED_IN', 'Please sign in again.');
    if (!can(who, need)) throw new AppError('NOT_ALLOWED', 'You do not have permission for this.');
    if (who.mustChangePassword && !opts.passwordChange)
      throw new AppError('NOT_ALLOWED', 'Choose a new password first.');
    if (req.method !== 'GET' && !allow(`w:${who.email}`, 60))
      throw new AppError(
        'RATE_LIMITED',
        'Too many changes in a minute. Wait a moment and try again.',
      );
    return fn(who, body);
  });
}

/** Sign-up and password sign-in: no session yet, so the limits are per address and per email. */
export async function publicRoute(
  req: Request,
  fn: (body: unknown, ip: string) => Promise<unknown>,
): Promise<Response> {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  return handle(req, (body) => fn(body, ip));
}

/** Starts a signed session for someone who has just proved who they are. */
export async function startSession(who: Pick<User, 'email' | 'passwordHash'>) {
  const secret = getEnv().SESSION_SECRET;
  const session = { email: who.email, mark: passwordMark(who.passwordHash, secret) };
  (await cookies()).set(SESSION_COOKIE, sign(session, secret, SESSION_SECONDS), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  });
}

/** Same-origin check on writes (CSRF), JSON body, and one error format that never leaks internals. */
async function handle(req: Request, fn: (body: unknown) => Promise<unknown>): Promise<Response> {
  try {
    const write = req.method !== 'GET';
    if (write && req.headers.get('origin') !== getEnv().APP_ORIGIN)
      throw new AppError('NOT_ALLOWED', 'Request refused.');
    // File uploads read their own form data; everything else is JSON.
    const isJson = req.headers.get('content-type')?.startsWith('application/json') ?? false;
    const body: unknown = write && isJson ? await req.json().catch(() => null) : null;
    const out = await fn(body);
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
