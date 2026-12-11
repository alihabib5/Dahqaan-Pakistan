import { cookies } from 'next/headers';
import {
  LOGIN_COOKIE,
  LoginSchema,
  SESSION_COOKIE,
  SESSION_SECONDS,
  workbook,
} from '@/lib/server/app';
import { getEnv } from '@/lib/server/env';
import { GoogleSignIn } from '@/lib/server/google-oauth';
import { safeReturnTo, sign, verify } from '@/lib/server/tokens';

export async function GET(req: Request) {
  const env = getEnv();
  const jar = await cookies();
  const login = verify(jar.get(LOGIN_COOKIE)?.value, env.SESSION_SECRET, LoginSchema);
  jar.delete(LOGIN_COOKIE);
  const params = new URL(req.url).searchParams;
  const code = params.get('code');
  const fail = () => Response.redirect(`${env.APP_ORIGIN}/sign-in?error=SIGN_IN_FAILED`, 303);
  if (!login || !code || params.get('state') !== login.state) return fail();
  let email = '';
  try {
    const google = new GoogleSignIn(
      env.GOOGLE_CLIENT_ID,
      env.GOOGLE_CLIENT_SECRET,
      `${env.APP_ORIGIN}/api/auth/callback`,
    );
    const id = await google.identity(code, login.verifier, login.nonce);
    email = id.email;
    const user = await workbook().upsertOnSignIn(
      id.email,
      id.name,
      env.ADMIN_EMAILS.includes(id.email),
    );
    await workbook().recordSignIn(
      id.email,
      user.approved ? 'signed in' : 'signed in, waiting for approval',
    );
  } catch {
    if (email)
      await workbook()
        .recordSignIn(email, 'failed')
        .catch(() => undefined);
    return fail();
  }
  jar.set(SESSION_COOKIE, sign({ email }, env.SESSION_SECRET, SESSION_SECONDS), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  });
  return Response.redirect(`${env.APP_ORIGIN}${safeReturnTo(login.returnTo)}`, 303);
}
