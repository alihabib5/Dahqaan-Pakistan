import 'server-only';
import { MeDtoSchema, type MeDto } from '@dahqaan/shared';
import { redirect } from 'next/navigation';
import { apiGet } from './api';

/** The signed-in person, or null when signed out. Throws when the API is down so the error page shows. */
export async function getMe(): Promise<MeDto | null> {
  const res = await apiGet('/me', MeDtoSchema);
  if (res.ok) return res.data;
  if (res.status === 401) return null;
  throw new Error('The portal server is not responding.');
}

/** For pages inside the portal: sends people to the step they still need. */
export async function requirePortalAccess(returnTo: string): Promise<MeDto> {
  const me = await getMe();
  if (!me) redirect(`/sign-in?returnTo=${encodeURIComponent(returnTo)}`);
  if (me.user.status !== 'approved') redirect('/pending');
  return me;
}
