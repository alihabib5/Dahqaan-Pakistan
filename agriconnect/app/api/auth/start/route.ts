import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { LOGIN_COOKIE } from '@/lib/server/app';
import { getEnv } from '@/lib/server/env';
import { GoogleSignIn } from '@/lib/server/google-oauth';
import { allow } from '@/lib/server/rate-limit';
import { safeReturnTo, sign } from '@/lib/server/tokens';

export async function GET(req: Request) {
  const env = getEnv();
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (!allow(`signin:${ip}`, 10))
    return Response.redirect(`${env.APP_ORIGIN}/sign-in?error=RATE_LIMITED`, 303);
  const state = randomBytes(24).toString('base64url');
  const nonce = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const returnTo = safeReturnTo(new URL(req.url).searchParams.get('returnTo'));
  (await cookies()).set(
    LOGIN_COOKIE,
    sign({ state, nonce, verifier, returnTo }, env.SESSION_SECRET, 600),
    {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 600,
    },
  );
  const google = new GoogleSignIn(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    `${env.APP_ORIGIN}/api/auth/callback`,
  );
  return Response.redirect(
    google.url({
      state,
      nonce,
      codeChallenge: createHash('sha256').update(verifier).digest('base64url'),
    }),
    303,
  );
}
