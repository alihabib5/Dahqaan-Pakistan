import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { currentUser, LOGIN_COOKIE } from '@/lib/server/app';
import { can } from '@/lib/shared/access';
import { getEnv } from '@/lib/server/env';
import { GoogleSignIn } from '@/lib/server/google-oauth';
import { sign } from '@/lib/server/tokens';

/** An admin grants the app a folder in their Google Drive for receipts. Comes back through /api/auth/callback. */
export async function GET() {
  const env = getEnv();
  if (!can(await currentUser(), 'settings.edit'))
    return Response.redirect(`${env.APP_ORIGIN}/settings?drive=refused`, 303);
  const state = randomBytes(24).toString('base64url');
  const nonce = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  (await cookies()).set(
    LOGIN_COOKIE,
    sign(
      { state, nonce, verifier, returnTo: '/settings', purpose: 'drive' },
      env.SESSION_SECRET,
      600,
    ),
    { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600 },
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
      drive: true,
    }),
    303,
  );
}
