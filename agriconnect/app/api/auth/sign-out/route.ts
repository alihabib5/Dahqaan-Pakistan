import { cookies } from 'next/headers';
import { SESSION_COOKIE } from '@/lib/server/app';
import { getEnv } from '@/lib/server/env';

export async function POST(req: Request) {
  const env = getEnv();
  if (req.headers.get('origin') !== env.APP_ORIGIN) return new Response(null, { status: 403 });
  (await cookies()).delete(SESSION_COOKIE);
  return Response.redirect(`${env.APP_ORIGIN}/sign-in`, 303);
}
