import { previewMode, startSession, workbook } from '@/lib/server/app';
import { getEnv } from '@/lib/server/env';

/** Local preview only (next dev with AGRICONNECT_PREVIEW=1): signs in as any email without Google. */
export async function GET(req: Request) {
  if (!previewMode()) return new Response('Not found', { status: 404 });
  const env = getEnv();
  const email = (new URL(req.url).searchParams.get('email') ?? '').toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return new Response('Bad email', { status: 400 });
  const user = await workbook().upsertOnSignIn(
    email,
    email.split('@')[0] ?? email,
    env.ADMIN_EMAILS.includes(email),
  );
  await startSession(user);
  return Response.redirect(`${env.APP_ORIGIN}/`, 303);
}
