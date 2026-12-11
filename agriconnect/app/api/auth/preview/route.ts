import { cookies } from 'next/headers';
import { previewMode, SESSION_COOKIE, SESSION_SECONDS, workbook } from '@/lib/server/app';
import { getEnv } from '@/lib/server/env';
import { sign } from '@/lib/server/tokens';

/** Local preview only (next dev with AGRICONNECT_PREVIEW=1): signs in as any email without Google. */
export async function GET(req: Request) {
  if (!previewMode()) return new Response('Not found', { status: 404 });
  const env = getEnv();
  const email = (new URL(req.url).searchParams.get('email') ?? '').toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return new Response('Bad email', { status: 400 });
  await workbook().upsertOnSignIn(
    email,
    email.split('@')[0] ?? email,
    env.ADMIN_EMAILS.includes(email),
  );
  (await cookies()).set(SESSION_COOKIE, sign({ email }, env.SESSION_SECRET, SESSION_SECONDS), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
  });
  return Response.redirect(`${env.APP_ORIGIN}/`, 303);
}
